import type { SupabaseClient } from '@supabase/supabase-js';
import { db } from '@/lib/storage';
import {
  registerStorageMutationHandler,
  setMutationBusSuspended,
  type StorageMutationEvent,
} from '@/lib/storage/mutation-bus';
import { normalizeAddressJson, normalizeIsoDate } from '@/lib/repositories/mappers';
import { SYNC_UPDATED_EVENT, sanitizeOutboxPayload } from '@/lib/sync/outbox-store';
import type { StorageLike } from '@/lib/sync/types';
import { generateId } from '@/lib/utils/id';
import { formatBrazilianPersonName } from '@/lib/utils/name-formatting';
import type {
  AttendanceSession,
  MissionaryCoordinationAction,
  SacramentalMeetingRecord,
  StakeConference,
  StakeCouncilMeeting,
  StakeSpeakingAssignment,
  UnitCalling,
  UnitConference,
} from '@/lib/types';
import { createSupabaseBrowserClient } from './browser';

export const REMOTE_MUTATION_QUEUE_PREFIX = 'contagem_remote_mutations_v1:';
export const CONFERENCE_ATTENDANCE_SYNCED_EVENT = 'contagem_conference_attendance_synced';
const CONFERENCE_VISITORS_KEY = '__conference_visitors__';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value.trim());
}

/**
 * Converte IDs legados/prefixados (ex.: "m_123", "fam_abc") em UUID RFC 4122 determinístico
 * sem depender de módulos Node (compatível com browsers, Android Chrome e iOS Safari).
 * UUIDs válidos são sempre preservados exatamente (em minúsculas).
 */
export function toSupabaseUuid(rawId: string): string {
  const trimmed = rawId.trim();
  if (isValidUuid(trimmed)) {
    return trimmed.toLowerCase();
  }
  const input = `contagem-plus:${trimmed}`;
  // FNV-1a estendido com 4 sementes distintas para gerar 128 bits determinísticos
  const seeds = [0x811c9dc5, 0x9e3779b1, 0x85ebca6b, 0xc2b2ae35];
  const words = seeds.map((seed, sIdx) => {
    let h = seed >>> 0;
    for (let i = 0; i < input.length; i += 1) {
      h ^= input.charCodeAt(i) + sIdx * 31;
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    h ^= h >>> 16;
    h = Math.imul(h, 0x7feb352d) >>> 0;
    h ^= h >>> 15;
    h = Math.imul(h, 0x846ca68b) >>> 0;
    h ^= h >>> 16;
    return h >>> 0;
  });

  const hex = words.map((w) => w.toString(16).padStart(8, '0')).join('');
  // Marca versão 5 (0x50) e variante RFC 4122 (0x80..0xbf)
  const timeHi = `5${hex.slice(13, 16)}`;
  const variantNibble = ((parseInt(hex.slice(16, 17), 16) & 0x3) | 0x8).toString(16);
  const clockSeq = `${variantNibble}${hex.slice(17, 20)}`;
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${timeHi}-${clockSeq}-${hex.slice(20, 32)}`;
}

export interface RemoteMutationQueueItem {
  id: string;
  userId: string;
  stakeId: string;
  idempotencyKey: string;
  event: StorageMutationEvent;
  status: 'pending' | 'failed';
  attempts: number;
  createdAt: string;
  updatedAt: string;
  lastError?: string;
}

export interface RemoteMutationQueueSummary {
  pendingCount: number;
  failedCount: number;
  total: number;
}

export interface RemoteFlushResult {
  processed: number;
  synced: number;
  retriedLater: number;
  failed: number;
}

interface BridgeContext {
  userId: string;
  stakeId: string;
  client?: SupabaseClient;
  storage?: StorageLike;
}

let activeContext: BridgeContext | null = null;
let flushPromise: Promise<RemoteFlushResult> | null = null;
const lastConfirmedSessionVersionByScope = new Map<string, number>();

function resolveStorage(explicit?: StorageLike): StorageLike | null {
  if (explicit) return explicit;
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

function getQueueKey(userId: string): string {
  return `${REMOTE_MUTATION_QUEUE_PREFIX}${userId.trim()}`;
}

function emitSyncUpdated(userId: string): void {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent(SYNC_UPDATED_EVENT, { detail: { userId } }));
  }
}

function notifyStorageError(message: string): void {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(
      new CustomEvent('contagem_storage_error', {
        detail: { message },
      })
    );
  }
}

function readQueue(userId: string, explicitStorage?: StorageLike): RemoteMutationQueueItem[] {
  const storage = resolveStorage(explicitStorage);
  if (!storage || !userId.trim()) return [];
  const raw = storage.getItem(getQueueKey(userId));
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is RemoteMutationQueueItem =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof item.id === 'string' &&
        item.userId === userId.trim() &&
        Boolean(item.event)
    );
  } catch {
    return [];
  }
}

function writeQueue(
  userId: string,
  items: RemoteMutationQueueItem[],
  explicitStorage?: StorageLike
): void {
  const storage = resolveStorage(explicitStorage);
  if (!storage || !userId.trim()) return;
  const key = getQueueKey(userId);
  if (items.length === 0) {
    storage.removeItem(key);
  } else {
    const sanitized = items.map((item) => ({
      ...item,
      event: sanitizeOutboxPayload(item.event),
    }));
    storage.setItem(key, JSON.stringify(sanitized));
  }
  emitSyncUpdated(userId);
}

export function getRemoteMutationQueueSummary(
  userId: string,
  explicitStorage?: StorageLike
): RemoteMutationQueueSummary {
  const items = readQueue(userId, explicitStorage);
  let pendingCount = 0;
  let failedCount = 0;
  for (const item of items) {
    if (item.status === 'failed') failedCount += 1;
    else pendingCount += 1;
  }
  return { pendingCount, failedCount, total: items.length };
}

export function getPendingConferenceBatchCount(
  explicitUserId?: string,
  conferenceId?: string,
  explicitStorage?: StorageLike
): number {
  const userId = explicitUserId || activeContext?.userId;
  if (!userId) return 0;
  const items = readQueue(userId, explicitStorage ?? activeContext?.storage);
  return items.filter(
    (item) =>
      item.event.type === 'record_conference_attendance_batch' &&
      (!conferenceId || item.event.conferenceId === conferenceId)
  ).length;
}

function isOnline(): boolean {
  if (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean') {
    return navigator.onLine;
  }
  return true;
}

function classifyError(error: unknown): { transient: boolean; userMessage: string } {
  if (error instanceof TypeError) {
    return {
      transient: true,
      userMessage: 'Sem conexão com o servidor. Alteração salva localmente para sincronizar depois.',
    };
  }

  const errObj = (error && typeof error === 'object' ? error : {}) as {
    code?: string;
    status?: number;
    message?: string;
  };
  const code = errObj.code || '';
  const status = errObj.status;
  const msg = (errObj.message || '').toLowerCase();

  if (
    status === 0 ||
    status === 408 ||
    status === 429 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('load failed')
  ) {
    return {
      transient: true,
      userMessage: 'Falha temporária de rede. Alteração preservada para nova tentativa.',
    };
  }

  if (code === '42501' || status === 403 || msg.includes('row-level security')) {
    return {
      transient: false,
      userMessage: 'Você não possui permissão para salvar esta alteração no servidor.',
    };
  }

  if (code === '40001' || status === 409 || msg.includes('occ_conflict')) {
    return {
      transient: false,
      userMessage:
        'Já existe uma frequência salva ou atualizada para este domingo por outro usuário. Atualize a página para ver os dados mais recentes antes de editar.',
    };
  }

  if (code === '22023' || code === '23514' || status === 400) {
    return {
      transient: false,
      userMessage: 'Alguns campos não atenderam às regras do servidor e não foram sincronizados.',
    };
  }

  return {
    transient: false,
    userMessage: 'Não foi possível sincronizar uma alteração com o servidor.',
  };
}

function mapActionStatusToDb(
  status: MissionaryCoordinationAction['status']
): 'pendente' | 'em_andamento' | 'concluido' | 'cancelado' {
  if (status === 'in_progress') return 'em_andamento';
  if (status === 'completed' || status === 'reviewed') return 'concluido';
  if (status === 'cancelled') return 'cancelado';
  return 'pendente';
}

function mapCouncilStatusToDb(
  status: StakeCouncilMeeting['status']
): 'agendada' | 'realizada' | 'cancelada' {
  if (status === 'completed') return 'realizada';
  if (status === 'canceled') return 'cancelada';
  return 'agendada';
}

function mapSpeakingAssignmentStatusToDb(
  status: StakeSpeakingAssignment['status']
): 'pending' | 'confirmed' | 'completed' | 'replaced' {
  if (status === 'completed') return 'completed';
  if (status === 'canceled') return 'replaced';
  return 'pending';
}

function mapStakeConferenceStatusToDb(
  status: StakeConference['status']
): 'draft' | 'active' | 'completed' | 'archived' {
  if (status === 'scheduled') return 'active';
  if (status === 'completed') return 'completed';
  if (status === 'canceled') return 'archived';
  return 'draft';
}

function optionalUuid(raw?: string | null): string | null {
  if (!raw || !raw.trim()) return null;
  return toSupabaseUuid(raw);
}

function sanitizeMinuteContent(record: SacramentalMeetingRecord): Record<string, unknown> {
  const copy = { ...record } as Record<string, unknown>;
  delete copy.id;
  delete copy.unitId;
  delete copy.groupId;
  delete copy.date;
  delete copy._version;
  delete copy.createdAt;
  delete copy.updatedAt;
  return copy;
}

function extractUnitConferencePayload(conference: UnitConference): Record<string, unknown> {
  return {
    time: conference.time,
    customLocation: conference.customLocation,
    customOnlineUrl: conference.customOnlineUrl,
    notes: conference.notes,
  };
}

function ensureNoError(error: { code?: string; status?: number; message?: string } | null): void {
  if (error) {
    throw error;
  }
}

async function applyMutationToSupabase(
  client: SupabaseClient,
  stakeId: string,
  item: RemoteMutationQueueItem
): Promise<void> {
  const resolvedStakeId = toSupabaseUuid(stakeId);
  const { event } = item;

  switch (event.type) {
    case 'save_stake': {
      const { error } = await client.from('stakes').upsert(
        {
          id: toSupabaseUuid(event.stake.id),
          name: event.stake.name,
          status: event.stake.status,
        },
        { onConflict: 'id' }
      );
      ensureNoError(error);
      return;
    }

    case 'save_unit': {
      const { error } = await client.from('units').upsert(
        {
          id: toSupabaseUuid(event.unit.id),
          stake_id: optionalUuid(event.unit.stakeId) || resolvedStakeId,
          name: event.unit.name,
          active: event.unit.active !== false,
        },
        { onConflict: 'id' }
      );
      ensureNoError(error);
      return;
    }

    case 'save_unit_profile': {
      const p = event.profile;
      const { error } = await client.from('unit_profiles').upsert(
        {
          unit_id: toSupabaseUuid(p.unitId),
          stake_id: resolvedStakeId,
          unit_type: p.unitType,
          parent_unit_name: p.parentUnitName || null,
          location: p.location || {},
          sacrament_meeting: p.sacramentMeeting || {},
          missionary_coordination: p.missionaryCoordination || {},
          other_meetings: Array.isArray(p.otherMeetings) ? p.otherMeetings : [],
          social_links: p.socialLinks || {},
        },
        { onConflict: 'unit_id' }
      );
      ensureNoError(error);
      return;
    }

    case 'save_group': {
      const g = event.group;
      const { error } = await client.from('unit_groups').upsert(
        {
          id: toSupabaseUuid(g.id),
          stake_id: resolvedStakeId,
          responsible_unit_id: toSupabaseUuid(g.responsibleUnitId),
          name: g.name,
          day_of_week: g.dayOfWeek || null,
          meeting_time: g.time || null,
          location: g.location || null,
          location_details: g.locationDetails || null,
          online_url: g.onlineUrl || null,
          status: g.status,
          inactivated_at: g.inactivatedAt || null,
        },
        { onConflict: 'id' }
      );
      ensureNoError(error);
      return;
    }

    case 'save_member': {
      const m = event.member;
      const memberId = toSupabaseUuid(m.id);
      const unitId = toSupabaseUuid(m.unitId);

      // Atualização cirúrgica na Coordenação Missionária Guiada: evita .upsert (que exige INSERT)
      // e não envia colunas pessoais/cadastrais protegidas pelo trigger trg_members_guard_missionary_update.
      if (event.missionaryFieldsOnly && !event.isNew) {
        const { error } = await client
          .from('members')
          .update({
            friend_info: m.friendInfo || null,
            has_aaronic_priesthood: Boolean(m.hasAaronicPriesthood),
            aaronic_priesthood_date: normalizeIsoDate(m.aaronicPriesthoodDate) || null,
            covenant_progress: m.covenantProgress || null,
          })
          .eq('id', memberId)
          .eq('stake_id', resolvedStakeId)
          .eq('unit_id', unitId);
        ensureNoError(error);
        return;
      }

      const memberStatus =
        m.memberStatus || (m.isFriendOfChurch ? 'amigo_da_igreja' : 'membro');

      const { error } = await client.from('members').upsert(
        {
          id: memberId,
          stake_id: resolvedStakeId,
          unit_id: unitId,
          assigned_group_id: optionalUuid(m.assignedGroupId),
          full_name: formatBrazilianPersonName(m.fullName),
          gender: m.gender,
          birth_date: normalizeIsoDate(m.birthDate) || null,
          birth_day: m.birthDay ?? null,
          birth_month: m.birthMonth ?? null,
          birth_year: m.birthYear ?? null,
          age_range: m.ageRange || null,
          address: normalizeAddressJson(m.address),
          adult_organization_manual: m.adultOrganizationManual || null,
          attendance_group: m.attendanceGroup || null,
          phone: m.phone || null,
          contact_availability: m.contactAvailability || null,
          participates_in_attendance: m.participatesInAttendance !== false,
          is_friend_of_church: Boolean(m.isFriendOfChurch),
          baptism_date: normalizeIsoDate(m.baptismDate) || null,
          member_status: memberStatus,
          friend_info: m.friendInfo || null,
          ministration_notes: m.ministrationNotes ?? null,
          has_aaronic_priesthood: Boolean(m.hasAaronicPriesthood),
          aaronic_priesthood_date: normalizeIsoDate(m.aaronicPriesthoodDate) || null,
          covenant_progress: m.covenantProgress || null,
        },
        { onConflict: 'id' }
      );
      ensureNoError(error);

      const transferred =
        Boolean(event.previousUnitId) &&
        toSupabaseUuid(event.previousUnitId!) !== unitId;
      if (event.isNew || transferred) {
        const today = new Date().toISOString().slice(0, 10);
        if (transferred && event.previousUnitId) {
          await client
            .from('member_unit_history')
            .update({ end_date: today })
            .eq('member_id', memberId)
            .eq('unit_id', toSupabaseUuid(event.previousUnitId))
            .is('end_date', null);
        }

        const existingHist = await client
          .from('member_unit_history')
          .select('id')
          .eq('member_id', memberId)
          .eq('unit_id', unitId)
          .is('end_date', null)
          .maybeSingle();

        if (!existingHist.data) {
          await client.from('member_unit_history').insert({
            stake_id: resolvedStakeId,
            member_id: memberId,
            unit_id: unitId,
            start_date: today,
          });
        }
      }
      return;
    }

    case 'save_family': {
      const f = event.family;
      const familyId = toSupabaseUuid(f.id);
      const unitId = toSupabaseUuid(f.unitId);

      const { error: famErr } = await client.from('unit_families').upsert(
        {
          id: familyId,
          stake_id: resolvedStakeId,
          unit_id: unitId,
          leader_member_id: optionalUuid(f.leaderMemberId),
          name: f.name,
        },
        { onConflict: 'id' }
      );
      ensureNoError(famErr);

      const memberRows = f.members.map((link) => ({
        family_id: familyId,
        member_id: toSupabaseUuid(link.memberId),
        stake_id: resolvedStakeId,
        unit_id: unitId,
        role: link.role,
      }));

      const { error: delErr } = await client
        .from('unit_family_members')
        .delete()
        .eq('family_id', familyId);
      ensureNoError(delErr);

      if (memberRows.length > 0) {
        const { error: insErr } = await client
          .from('unit_family_members')
          .upsert(memberRows, { onConflict: 'family_id,member_id' });
        ensureNoError(insErr);
      }
      return;
    }

    case 'delete_family': {
      const { error } = await client
        .from('unit_families')
        .delete()
        .eq('id', toSupabaseUuid(event.id));
      ensureNoError(error);
      return;
    }

    case 'save_unit_calling': {
      const c: UnitCalling = event.calling;
      const isUnitScope = event.scope === 'unit';
      const { error } = await client.from('unit_callings').upsert(
        {
          id: toSupabaseUuid(c.id),
          stake_id: resolvedStakeId,
          unit_id: isUnitScope ? toSupabaseUuid(c.unitId) : null,
          member_id: optionalUuid(c.memberId),
          scope: event.scope,
          organization: c.organization,
          subtopic: c.subtopic || null,
          title: c.title,
          member_name: c.memberName || null,
          member_unit_id: optionalUuid(c.memberUnitId),
          member_unit_name: c.memberUnitName || null,
          date_assigned: normalizeIsoDate(c.dateAssigned) || null,
          display_order: c.order ?? 0,
          is_custom: Boolean(c.isCustom),
          same_as_bispo: Boolean(c.sameAsBispo),
          designation: c.designation || null,
        },
        { onConflict: 'id' }
      );
      ensureNoError(error);
      return;
    }

    case 'delete_unit_calling': {
      const { error } = await client
        .from('unit_callings')
        .delete()
        .eq('id', toSupabaseUuid(event.id));
      ensureNoError(error);
      return;
    }

    case 'save_session': {
      const s: AttendanceSession = event.session;
      const unitId = toSupabaseUuid(s.unitId);
      const groupId = optionalUuid(s.groupId);
      const sessionDate = normalizeIsoDate(s.sessionDate) || s.sessionDate;
      const scopeKey = `${resolvedStakeId}:${unitId}:${sessionDate}:${groupId || ''}`;
      const expectedVersion =
        (typeof s._version === 'number' && s._version >= 1 ? s._version : undefined) ??
        lastConfirmedSessionVersionByScope.get(scopeKey) ??
        null;

      const pRecords = event.records.map((r) => ({
        member_id: toSupabaseUuid(r.memberId),
        present: Boolean(r.present),
        member_name_snapshot: r.memberNameSnapshot,
        member_gender_snapshot: r.memberGenderSnapshot || null,
        attendance_group_snapshot: r.attendanceGroupSnapshot || null,
      }));

      const { data: rpcResult, error: rpcErr } = await client.rpc(
        'save_attendance_session_atomic',
        {
          p_stake_id: resolvedStakeId,
          p_unit_id: unitId,
          p_session_date: sessionDate,
          p_records: pRecords,
          p_group_id: groupId,
          p_visitors_count: Math.max(0, Number(s.visitorsCount || 0)),
          p_numeric_count: s.numericCount ?? null,
          p_online_count: s.onlineCount ?? null,
          p_status: s.status || 'completed',
          p_notes: s.notes ?? null,
          p_expected_version: expectedVersion,
          p_idempotency_key: item.idempotencyKey,
          p_retroactive_permission_id: event.retroactivePermissionId
            ? toSupabaseUuid(event.retroactivePermissionId)
            : null,
          p_allow_empty_records: pRecords.length === 0,
        }
      );
      ensureNoError(rpcErr);

      const returnedVersion =
        rpcResult && typeof rpcResult === 'object' && 'version' in rpcResult
          ? Number((rpcResult as { version?: number }).version)
          : NaN;
      if (Number.isFinite(returnedVersion) && returnedVersion >= 1) {
        lastConfirmedSessionVersionByScope.set(scopeKey, returnedVersion);
        db.updateSessionRemoteVersion(s.unitId, s.sessionDate, s.groupId, returnedVersion);
      }

      const sessionId =
        rpcResult && typeof rpcResult === 'object' && 'session_id' in rpcResult
          ? String((rpcResult as { session_id: string }).session_id)
          : null;

      if (sessionId) {
        const metadataPatch: Record<string, unknown> = {
          no_sacrament: Boolean(s.noSacrament),
          is_stake_conference: Boolean(s.isStakeConference),
          justification_reason: s.justificationReason || null,
          call_list_count_at_meeting: s.callListCountAtMeeting ?? null,
          roster_snapshot: Array.isArray(s.rosterSnapshot)
            ? s.rosterSnapshot.map((id) => toSupabaseUuid(id))
            : [],
          identified_visitor_ids: Array.isArray(s.identifiedVisitorIds)
            ? s.identifiedVisitorIds.map((id) => toSupabaseUuid(id))
            : [],
        };
        const { error: patchErr } = await client
          .from('attendance_sessions')
          .update(metadataPatch)
          .eq('id', sessionId);
        ensureNoError(patchErr);
      }
      return;
    }

    case 'delete_session': {
      const { error } = await client
        .from('attendance_sessions')
        .delete()
        .eq('id', toSupabaseUuid(event.id));
      ensureNoError(error);
      return;
    }

    case 'save_sacramental_minute': {
      const r = event.record;
      const minuteId = toSupabaseUuid(r.id);
      const unitId = toSupabaseUuid(r.unitId);
      const groupId = optionalUuid(r.groupId);
      const meetingDate = normalizeIsoDate(r.date) || r.date;
      const content = sanitizeMinuteContent(r);

      const { data: existing, error: lookupErr } = await client
        .from('sacramental_minutes')
        .select('id, version')
        .eq('id', minuteId)
        .maybeSingle();
      ensureNoError(lookupErr);

      if (existing) {
        const { error: rpcErr } = await client.rpc('save_sacramental_minute_atomic', {
          p_stake_id: resolvedStakeId,
          p_unit_id: unitId,
          p_meeting_date: meetingDate,
          p_content: content,
          p_group_id: groupId,
          p_minute_id: existing.id,
          p_expected_version: existing.version,
          p_idempotency_key: item.idempotencyKey,
        });
        ensureNoError(rpcErr);
      } else {
        const { error: insErr } = await client.from('sacramental_minutes').upsert(
          {
            id: minuteId,
            stake_id: resolvedStakeId,
            unit_id: unitId,
            group_id: groupId,
            meeting_date: meetingDate,
            content,
          },
          { onConflict: 'id' }
        );
        ensureNoError(insErr);
      }
      return;
    }

    case 'delete_sacramental_minute': {
      const { error } = await client
        .from('sacramental_minutes')
        .delete()
        .eq('id', toSupabaseUuid(event.id));
      ensureNoError(error);
      return;
    }

    case 'save_welcome_templates': {
      const { error } = await client.from('welcome_member_templates').upsert(
        {
          unit_id: toSupabaseUuid(event.templates.unitId),
          stake_id: resolvedStakeId,
          templates: event.templates,
        },
        { onConflict: 'unit_id' }
      );
      ensureNoError(error);
      return;
    }

    case 'save_stake_indicator_settings': {
      const { error } = await client.from('stake_indicator_settings').upsert(
        {
          stake_id: optionalUuid(event.settings.stakeId) || resolvedStakeId,
          settings: {
            activityMeetingsWindow: event.settings.activityMeetingsWindow,
          },
        },
        { onConflict: 'stake_id' }
      );
      ensureNoError(error);
      return;
    }

    case 'save_unit_conference': {
      const c = event.conference;
      const { error } = await client.from('unit_conferences').upsert(
        {
          id: toSupabaseUuid(c.id),
          stake_id: optionalUuid(c.stakeId) || resolvedStakeId,
          unit_id: toSupabaseUuid(c.unitId),
          conference_date: normalizeIsoDate(c.date) || c.date,
          payload: extractUnitConferencePayload(c),
        },
        { onConflict: 'id' }
      );
      ensureNoError(error);
      return;
    }

    case 'delete_unit_conference': {
      const { error } = await client
        .from('unit_conferences')
        .delete()
        .eq('id', toSupabaseUuid(event.id));
      ensureNoError(error);
      return;
    }

    case 'save_missionary_status': {
      const s = event.item;
      const { error } = await client.from('missionary_coordination_status').upsert(
        {
          stake_id: optionalUuid(s.stakeId) || resolvedStakeId,
          unit_id: toSupabaseUuid(s.unitId),
          year: s.year,
          month: s.month,
          week1: s.week1 === 'completed',
          week2: s.week2 === 'completed',
          week3: s.week3 === 'completed',
          week4: s.week4 === 'completed',
          week5: s.week5 === 'completed',
          week6: s.week6 === 'completed',
        },
        { onConflict: 'unit_id,year,month' }
      );
      ensureNoError(error);
      return;
    }

    case 'save_missionary_meeting': {
      const m = event.item;
      const { error } = await client.from('missionary_coordination_meetings').upsert(
        {
          id: toSupabaseUuid(m.id),
          stake_id: optionalUuid(m.stakeId) || resolvedStakeId,
          unit_id: toSupabaseUuid(m.unitId),
          meeting_date: normalizeIsoDate(m.date) || m.date,
          month: m.month,
          week_number: m.weekNumber,
          format: m.format,
          is_draft: Boolean(m.isDraft),
          participants: Array.isArray(m.participants) ? m.participants : [],
          reviewed_action_updates: Array.isArray(m.reviewedActionUpdates)
            ? m.reviewedActionUpdates
            : [],
          discussions: Array.isArray(m.discussions) ? m.discussions : [],
          general_topics: m.generalTopics || {},
          new_action_item_ids: Array.isArray(m.newActionItemIds)
            ? m.newActionItemIds.map((id) => toSupabaseUuid(id))
            : [],
          summary_snapshot: m.summarySnapshot || null,
          created_by_user_id: optionalUuid(m.createdByUserId),
        },
        { onConflict: 'id' }
      );
      ensureNoError(error);
      return;
    }

    case 'delete_missionary_meeting': {
      const { error } = await client
        .from('missionary_coordination_meetings')
        .delete()
        .eq('id', toSupabaseUuid(event.id));
      ensureNoError(error);
      return;
    }

    case 'save_missionary_action': {
      const a = event.item;
      const { error } = await client.from('missionary_coordination_actions').upsert(
        {
          id: toSupabaseUuid(a.id),
          stake_id: optionalUuid(a.stakeId) || resolvedStakeId,
          unit_id: toSupabaseUuid(a.unitId),
          meeting_id: optionalUuid(a.meetingId),
          what: a.what,
          who: a.who || null,
          who_id: a.whoId || null,
          how: a.how || null,
          when_text: a.when || null,
          due_date: normalizeIsoDate(a.dueDate) || null,
          who_follows_up: a.whoFollowsUp || null,
          related_person_id: a.relatedPersonId || null,
          related_category: a.relatedCategory || 'geral',
          status: mapActionStatusToDb(a.status),
          outcome: a.outcome || null,
        },
        { onConflict: 'id' }
      );
      ensureNoError(error);
      return;
    }

    case 'delete_missionary_action': {
      const { error } = await client
        .from('missionary_coordination_actions')
        .delete()
        .eq('id', toSupabaseUuid(event.id));
      ensureNoError(error);
      return;
    }

    case 'save_stake_council_meeting': {
      const m = event.meeting;
      const { error } = await client.from('stake_council_meetings').upsert(
        {
          id: toSupabaseUuid(m.id),
          stake_id: optionalUuid(m.stakeId) || resolvedStakeId,
          meeting_date: normalizeIsoDate(m.date) || m.date,
          meeting_time: m.time || null,
          location: m.location || null,
          online_url: m.onlineUrl || null,
          meeting_format:
            m.meetingFormat === 'online'
              ? 'online'
              : m.meetingFormat === 'in_person'
                ? 'presencial'
                : null,
          status: mapCouncilStatusToDb(m.status),
          attendee_member_ids: Array.isArray(m.attendeeMemberIds)
            ? m.attendeeMemberIds.map((id) => toSupabaseUuid(id))
            : [],
          minute_topics: Array.isArray(m.minuteTopics) ? m.minuteTopics : [],
          callings_sustained: Array.isArray(m.callingsSustained) ? m.callingsSustained : [],
          callings_released: Array.isArray(m.callingsReleased) ? m.callingsReleased : [],
          presided_by: m.presidedBy || null,
          conducted_by: m.conductedBy || null,
        },
        { onConflict: 'id' }
      );
      ensureNoError(error);
      return;
    }

    case 'delete_stake_council_meeting': {
      const { error } = await client
        .from('stake_council_meetings')
        .delete()
        .eq('id', toSupabaseUuid(event.id));
      ensureNoError(error);
      return;
    }

    case 'save_stake_council_schedule': {
      const { error } = await client.from('stake_council_schedules').upsert(
        {
          stake_id: optionalUuid(event.schedule.stakeId) || resolvedStakeId,
          items: Array.isArray(event.schedule.items) ? event.schedule.items : [],
          default_online_url: event.schedule.defaultOnlineUrl || null,
        },
        { onConflict: 'stake_id' }
      );
      ensureNoError(error);
      return;
    }

    case 'save_stake_speaking_program': {
      const p = event.program;
      const dateIso = normalizeIsoDate(p.date) || p.date;
      const yearNum = Number(dateIso.slice(0, 4)) || new Date().getFullYear();
      const monthNum = Number(dateIso.slice(5, 7)) || 1;
      const status = p.status === 'canceled' ? 'completed' : p.status;
      const { error } = await client.from('stake_speaking_programs').upsert(
        {
          id: toSupabaseUuid(p.id),
          stake_id: optionalUuid(p.stakeId) || resolvedStakeId,
          program_date: dateIso,
          program_year: Math.min(2200, Math.max(2000, yearNum)),
          program_month: Math.min(12, Math.max(1, monthNum)),
          status,
          topics: Array.isArray(p.topics) ? p.topics : [],
          special_type: p.specialType || null,
          published_at: p.publishedAt || null,
        },
        { onConflict: 'id' }
      );
      ensureNoError(error);
      return;
    }

    case 'save_stake_speaking_assignment': {
      const a = event.assignment;
      const { error } = await client.from('stake_speaking_assignments').upsert(
        {
          id: toSupabaseUuid(a.id),
          stake_id: resolvedStakeId,
          program_id: toSupabaseUuid(a.programId),
          responsible_unit_id: optionalUuid(a.responsibleUnitId),
          group_id: optionalUuid(a.groupId),
          speaker_leader_id: a.speakerLeaderId || null,
          speaker_member_id: optionalUuid(a.speakerMemberId),
          speaker_name: a.speakerName || null,
          status: mapSpeakingAssignmentStatusToDb(a.status),
          is_ward_conference: Boolean(a.isWardConference),
        },
        { onConflict: 'id' }
      );
      ensureNoError(error);
      return;
    }

    case 'delete_stake_speaking_assignments_for_program': {
      const { error } = await client
        .from('stake_speaking_assignments')
        .delete()
        .eq('program_id', toSupabaseUuid(event.programId));
      ensureNoError(error);
      return;
    }

    case 'save_stake_organization': {
      const o = event.org;
      const { error } = await client.from('stake_organizations').upsert(
        {
          id: toSupabaseUuid(o.id),
          stake_id: optionalUuid(o.stakeId) || resolvedStakeId,
          name: o.name,
          org_type: String(o.type),
          status: o.status,
          display_order: o.displayOrder ?? 0,
        },
        { onConflict: 'id' }
      );
      ensureNoError(error);
      return;
    }

    case 'save_stake_calling': {
      const c = event.calling;
      const { error } = await client.from('stake_callings').upsert(
        {
          id: toSupabaseUuid(c.id),
          stake_id: optionalUuid(c.stakeId) || resolvedStakeId,
          organization_id: optionalUuid(c.organizationId),
          member_id: optionalUuid(c.memberId),
          title: c.title,
          status: c.status,
          sustained_at: normalizeIsoDate(c.sustainedAt) || null,
          released_at: normalizeIsoDate(c.releasedAt) || null,
          notes: c.notes || null,
        },
        { onConflict: 'id' }
      );
      ensureNoError(error);
      return;
    }

    case 'save_stake_sumo_profile': {
      const p = event.profile;
      const reportNum = p.reportSunday ? Number.parseInt(p.reportSunday, 10) : NaN;
      const { error } = await client.from('stake_sumo_profiles').upsert(
        {
          id: toSupabaseUuid(p.id),
          stake_id: optionalUuid(p.stakeId) || resolvedStakeId,
          member_id: optionalUuid(p.memberId),
          unit_id: optionalUuid(p.unitId),
          responsibilities: Array.isArray(p.responsibilities) ? p.responsibilities : [],
          is_auditor: Boolean(p.isAuditor),
          report_sunday:
            Number.isFinite(reportNum) && reportNum >= 1 && reportNum <= 5 ? reportNum : null,
          support_date: normalizeIsoDate(p.supportDate) || null,
          quorum_type: p.quorumType || null,
          stake_leader_id: p.stakeLeaderId || null,
        },
        { onConflict: 'id' }
      );
      ensureNoError(error);
      return;
    }

    case 'save_stake_assignment': {
      const a = event.assignment;
      const { error } = await client.from('stake_assignments').upsert(
        {
          id: toSupabaseUuid(a.id),
          stake_id: optionalUuid(a.stakeId) || resolvedStakeId,
          member_id: optionalUuid(a.memberId),
          title: a.title,
          responsibility_type: a.responsibilityType || null,
          related_unit_ids: Array.isArray(a.relatedUnitIds)
            ? a.relatedUnitIds.map((id) => toSupabaseUuid(id))
            : [],
          related_organization_id: optionalUuid(a.relatedOrganizationId),
          start_date: normalizeIsoDate(a.startDate) || null,
          end_date: normalizeIsoDate(a.endDate) || null,
          status: a.status === 'completed' ? 'inactive' : 'active',
        },
        { onConflict: 'id' }
      );
      ensureNoError(error);
      return;
    }

    case 'save_stake_conference': {
      const c = event.conference;
      const { error } = await client.from('stake_conferences').upsert(
        {
          id: toSupabaseUuid(c.id),
          stake_id: optionalUuid(c.stakeId) || resolvedStakeId,
          title: c.title,
          conference_year: Math.min(2200, Math.max(2000, c.year)),
          conference_month: Math.min(12, Math.max(1, c.month ?? 5)),
          semester: c.semester === 'first' ? 1 : c.semester === 'second' ? 2 : null,
          unit_colors: c.unitColors || {},
          status: mapStakeConferenceStatusToDb(c.status),
        },
        { onConflict: 'id' }
      );
      ensureNoError(error);
      return;
    }

    case 'delete_stake_conference': {
      const { error } = await client
        .from('stake_conferences')
        .delete()
        .eq('id', toSupabaseUuid(event.id));
      ensureNoError(error);
      return;
    }

    case 'save_stake_conference_session': {
      const s = event.session;
      const payload = { ...s } as Record<string, unknown>;
      delete payload.id;
      delete payload.conferenceId;
      delete payload.type;
      delete payload.title;
      delete payload.date;
      delete payload.startTime;
      delete payload.createdAt;
      delete payload.updatedAt;
      const { error } = await client.from('stake_conference_sessions').upsert(
        {
          id: toSupabaseUuid(s.id),
          stake_id: resolvedStakeId,
          conference_id: toSupabaseUuid(s.conferenceId),
          session_type: s.type,
          title: s.title,
          session_date: normalizeIsoDate(s.date) || s.date,
          start_time: s.startTime || null,
          payload,
        },
        { onConflict: 'id' }
      );
      ensureNoError(error);
      return;
    }

    case 'delete_stake_conference_session': {
      const { error } = await client
        .from('stake_conference_sessions')
        .delete()
        .eq('id', toSupabaseUuid(event.sessionId));
      ensureNoError(error);
      return;
    }

    case 'save_conference_assignment': {
      const a = event.assignment;
      const { error } = await client.from('conference_assignments').upsert(
        {
          id: toSupabaseUuid(a.id),
          stake_id: resolvedStakeId,
          conference_id: toSupabaseUuid(a.conferenceId),
          unit_id: optionalUuid(a.unitId),
          payload: { ...a },
        },
        { onConflict: 'id' }
      );
      ensureNoError(error);
      return;
    }

    case 'delete_conference_assignment': {
      const { error } = await client
        .from('conference_assignments')
        .delete()
        .eq('id', toSupabaseUuid(event.assignmentId));
      ensureNoError(error);
      return;
    }

    case 'save_conference_attendance': {
      const a = event.attendance;
      const isVisitors = !a.unitId || a.unitId === CONFERENCE_VISITORS_KEY;
      const { error } = await client.from('conference_attendances').upsert(
        {
          id: toSupabaseUuid(a.id),
          stake_id: resolvedStakeId,
          conference_id: toSupabaseUuid(a.conferenceId),
          unit_id: isVisitors ? null : optionalUuid(a.unitId),
          payload: { ...a },
        },
        { onConflict: 'id' }
      );
      ensureNoError(error);
      return;
    }

    case 'save_stake_conference_transmission': {
      const { error } = await client
        .from('stake_conferences')
        .update({
          transmissions: event.transmissions,
        })
        .eq('id', toSupabaseUuid(event.conferenceId))
        .eq('stake_id', resolvedStakeId);
      ensureNoError(error);
      return;
    }

    case 'record_conference_attendance_batch': {
      const rpcEntries = event.entries.map((entry) => {
        const isVisitors = !entry.unitId || entry.unitId === CONFERENCE_VISITORS_KEY;
        return {
          client_operation_id: toSupabaseUuid(entry.clientOperationId),
          unit_id: isVisitors ? CONFERENCE_VISITORS_KEY : toSupabaseUuid(entry.unitId),
          is_visitors: isVisitors,
          delta: entry.delta,
        };
      });

      const { data, error } = await client.rpc('record_conference_attendance_batch', {
        p_stake_id: resolvedStakeId,
        p_conference_id: toSupabaseUuid(event.conferenceId),
        p_session_id: toSupabaseUuid(event.sessionId),
        p_batch_operation_id: toSupabaseUuid(event.batchOperationId),
        p_recorded_by_name: event.recordedByName || '',
        p_sector_label: event.sectorLabel || null,
        p_entries: rpcEntries,
      });
      ensureNoError(error);

      if (data && typeof data === 'object') {
        const payload = data as {
          conference_id?: string;
          session_id?: string;
          batch_operation_id?: string;
          inserted_count?: number;
          replayed_count?: number;
          idempotent_replay?: boolean;
          sunday_synced_units?: number;
          totals?: Array<{ attendance_id?: string; unit_id?: string; quantity?: number }>;
        };

        if (Array.isArray(payload.totals)) {
          const nowIso = new Date().toISOString();
          setMutationBusSuspended(true);
          try {
            const existing = db.getConferenceAttendances(event.conferenceId);
            for (const row of payload.totals) {
              const targetUnitId = row.unit_id || CONFERENCE_VISITORS_KEY;
              const qty = Number(row.quantity || 0);
              const match = existing.find(
                (a) => a.sessionId === event.sessionId && a.unitId === targetUnitId
              );
              db.saveConferenceAttendance({
                id: match?.id || row.attendance_id || toSupabaseUuid(`conf_att:${event.conferenceId}:${event.sessionId}:${targetUnitId}`),
                conferenceId: event.conferenceId,
                sessionId: event.sessionId,
                unitId: targetUnitId,
                quantity: qty,
                recordedBy: event.recordedByName || match?.recordedBy,
                recordedAt: nowIso,
                createdAt: match?.createdAt || nowIso,
                updatedAt: nowIso,
              });
            }
          } finally {
            setMutationBusSuspended(false);
          }
        }

        if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
          window.dispatchEvent(
            new CustomEvent(CONFERENCE_ATTENDANCE_SYNCED_EVENT, {
              detail: {
                conferenceId: event.conferenceId,
                sessionId: event.sessionId,
                ...payload,
              },
            })
          );
        }
      }
      return;
    }
  }
}

export async function flushRemoteMutationQueue(
  explicitUserId?: string,
  options?: {
    client?: SupabaseClient;
    storage?: StorageLike;
    includeFailed?: boolean;
  }
): Promise<RemoteFlushResult> {
  const userId = explicitUserId || activeContext?.userId;
  if (!userId) {
    return { processed: 0, synced: 0, retriedLater: 0, failed: 0 };
  }
  if (flushPromise) {
    return flushPromise;
  }

  const run = async (): Promise<RemoteFlushResult> => {
    const storage = options?.storage ?? activeContext?.storage;
    const queue = readQueue(userId, storage);
    if (queue.length === 0) {
      return { processed: 0, synced: 0, retriedLater: 0, failed: 0 };
    }

    if (!isOnline()) {
      return {
        processed: 0,
        synced: 0,
        retriedLater: queue.filter((q) => q.status === 'pending').length,
        failed: queue.filter((q) => q.status === 'failed').length,
      };
    }

    const client = options?.client ?? activeContext?.client ?? createSupabaseBrowserClient();
    const remaining: RemoteMutationQueueItem[] = [];
    let processed = 0;
    let synced = 0;
    let retriedLater = 0;
    let failed = 0;
    let stopForNetwork = false;

    for (const item of queue) {
      if (stopForNetwork || (item.status === 'failed' && !options?.includeFailed)) {
        remaining.push(item);
        if (item.status === 'failed') failed += 1;
        else retriedLater += 1;
        continue;
      }

      processed += 1;
      try {
        await applyMutationToSupabase(client, item.stakeId, item);
        synced += 1;
      } catch (err) {
        const classified = classifyError(err);
        const now = new Date().toISOString();
        if (classified.transient) {
          remaining.push({
            ...item,
            status: 'pending',
            attempts: item.attempts + 1,
            updatedAt: now,
            lastError: classified.userMessage,
          });
          retriedLater += 1;
          stopForNetwork = true;
          notifyStorageError(classified.userMessage);
        } else {
          remaining.push({
            ...item,
            status: 'failed',
            attempts: item.attempts + 1,
            updatedAt: now,
            lastError: classified.userMessage,
          });
          failed += 1;
          notifyStorageError(classified.userMessage);
        }
      }
    }

    writeQueue(userId, remaining, storage);
    return { processed, synced, retriedLater, failed };
  };

  flushPromise = run().finally(() => {
    flushPromise = null;
  });
  return flushPromise;
}

// Fila em memória para preservar campos sensíveis (ex.: ministrationNotes) somente durante envio online imediato,
// sem jamais persistir esses campos no localStorage de fila offline.
let livePendingChain: Promise<void> = Promise.resolve();

function handleStorageMutation(event: StorageMutationEvent): void {
  const ctx = activeContext;
  if (!ctx) return;

  const now = new Date().toISOString();
  const queueItem: RemoteMutationQueueItem = {
    id: generateId(),
    userId: ctx.userId,
    stakeId: ctx.stakeId,
    idempotencyKey: generateId(),
    event,
    status: 'pending',
    attempts: 0,
    createdAt: now,
    updatedAt: now,
  };

  // Se estiver offline, persiste já sanitizado (sem ministrationNotes) para envio posterior
  if (!isOnline()) {
    const existing = readQueue(ctx.userId, ctx.storage);
    existing.push(queueItem);
    writeQueue(ctx.userId, existing, ctx.storage);
    return;
  }

  // Envio online estritamente FIFO (garante que save_member finalize antes de save_session)
  livePendingChain = livePendingChain
    .then(async () => {
      const currentCtx = activeContext;
      if (!currentCtx || currentCtx.userId !== ctx.userId) {
        return;
      }
      const existing = readQueue(ctx.userId, currentCtx.storage);
      if (existing.some((q) => q.status === 'pending')) {
        // Garante ordenação FIFO estrita antes de enviar novos eventos
        await flushRemoteMutationQueue(ctx.userId, {
          client: currentCtx.client,
          storage: currentCtx.storage,
        });
      }

      const client = currentCtx.client ?? createSupabaseBrowserClient();
      try {
        await applyMutationToSupabase(client, ctx.stakeId, queueItem);
      } catch (err) {
        const classified = classifyError(err);
        const latestQueue = readQueue(ctx.userId, currentCtx.storage);
        latestQueue.push({
          ...queueItem,
          status: classified.transient ? 'pending' : 'failed',
          attempts: 1,
          updatedAt: new Date().toISOString(),
          lastError: classified.userMessage,
        });
        writeQueue(ctx.userId, latestQueue, currentCtx.storage);
        notifyStorageError(classified.userMessage);
      }
    })
    .catch(() => {
      // Protege a cadeia FIFO contra exceções não tratadas
    });
}

export function initSupabaseRemoteSyncBridge(
  context: { userId: string; stakeId: string },
  options?: { client?: SupabaseClient; storage?: StorageLike }
): void {
  if (!context.userId || !context.stakeId) return;
  activeContext = {
    userId: context.userId,
    stakeId: context.stakeId,
    client: options?.client,
    storage: options?.storage,
  };
  registerStorageMutationHandler(handleStorageMutation);

  if (isOnline()) {
    const summary = getRemoteMutationQueueSummary(context.userId, options?.storage);
    if (summary.pendingCount > 0) {
      void flushRemoteMutationQueue(context.userId, options);
    }
  }
}

export function stopSupabaseRemoteSyncBridge(): void {
  activeContext = null;
  lastConfirmedSessionVersionByScope.clear();
  registerStorageMutationHandler(null);
}

/** Aguarda apenas para testes determinísticos da cadeia FIFO em memória. */
export function waitForRemoteSyncIdleForTest(): Promise<void> {
  return livePendingChain;
}
