import { normalizeAddressJson, normalizeIsoDate } from '@/lib/repositories/mappers';
import { reconcileMigrationInTransaction } from './reconcile';
import { parseAndValidateMigrationBundle } from './sanitize-and-validate';
import {
  MigrationValidationError,
  ReconciliationMismatchError,
  type MigrationBundleInput,
  type MigrationRunResult,
  type SqlExecutor,
} from './types';

function mapCouncilStatus(status: string | undefined): 'agendada' | 'realizada' | 'cancelada' {
  if (status === 'completed' || status === 'realizada') return 'realizada';
  if (status === 'canceled' || status === 'cancelada') return 'cancelada';
  return 'agendada';
}

function mapCouncilFormat(format: string | undefined): 'presencial' | 'online' | 'hibrida' | null {
  if (format === 'in_person' || format === 'presencial') return 'presencial';
  if (format === 'online') return 'online';
  if (format === 'hibrida') return 'hibrida';
  return null;
}

function mapMissionActionStatus(
  status: string | undefined
): 'pendente' | 'em_andamento' | 'concluido' | 'cancelado' {
  if (status === 'concluido' || status === 'completed' || status === 'done') return 'concluido';
  if (status === 'em_andamento' || status === 'in_progress') return 'em_andamento';
  if (status === 'cancelado' || status === 'canceled') return 'cancelado';
  return 'pendente';
}

function mapMissionCategory(
  category: string | undefined
): 'amigo' | 'novo_membro' | 'retornando' | 'geral' {
  if (category === 'amigo' || category === 'novo_membro' || category === 'retornando') {
    return category;
  }
  return 'geral';
}

class DryRunRollbackSignal extends Error {
  readonly result: MigrationRunResult;

  constructor(result: MigrationRunResult) {
    super('DRY_RUN_ROLLBACK');
    this.name = 'DryRunRollbackSignal';
    this.result = result;
  }
}

export async function runTransactionalMigration(
  executor: SqlExecutor,
  rawInput: string | MigrationBundleInput | Record<string, unknown>,
  options?: { dryRun?: boolean; injectFailureAtStep?: string }
): Promise<MigrationRunResult> {
  const { report: validation, bundle } = parseAndValidateMigrationBundle(rawInput);
  if (!validation.valid || !bundle) {
    throw new MigrationValidationError(validation);
  }

  const dryRun = Boolean(options?.dryRun);
  const maybeFail = (step: string) => {
    if (options?.injectFailureAtStep === step) {
      throw new Error(`Falha simulada controlada na etapa "${step}"`);
    }
  };

  try {
    return await executor.transaction(async (tx) => {
    const unitMap = new Map<string, string>();
    const groupMap = new Map<string, string>();
    const memberMap = new Map<string, string>();
    const sessionMap = new Map<string, string>();

    // 1. Stakes
    const stakeRes = await tx.query<{ id: string }>(
      `insert into public.stakes (legacy_id, name, status)
       values ($1, $2, $3)
       on conflict (legacy_id) do update set
         name = excluded.name,
         status = excluded.status
       returning id;`,
      [bundle.stake.id, bundle.stake.name, bundle.stake.status]
    );
    const stakeUuid = stakeRes.rows[0].id;
    maybeFail('stakes');

    // 2. Configuracoes e overrides de guias (DEC-05)
    await tx.query(
      `insert into public.stake_indicator_settings (stake_id, settings)
       values ($1, $2::jsonb)
       on conflict (stake_id) do update set
         settings = excluded.settings;`,
      [stakeUuid, JSON.stringify(bundle.indicatorSettings || {})]
    );

    for (const override of bundle.guideOverrides || []) {
      await tx.query(
        `insert into public.stake_guide_overrides (stake_id, guide_type, content)
         values ($1, $2, $3::jsonb)
         on conflict (stake_id, guide_type) do update set
           content = excluded.content;`,
        [stakeUuid, override.guideType, JSON.stringify(override.content || {})]
      );
    }

    // 3. Units
    for (const unit of bundle.units) {
      const res = await tx.query<{ id: string }>(
        `insert into public.units (stake_id, legacy_id, name, active)
         values ($1, $2, $3, $4)
         on conflict (stake_id, legacy_id) do update set
           name = excluded.name,
           active = excluded.active
         returning id;`,
        [stakeUuid, unit.id, unit.name, unit.active !== false]
      );
      unitMap.set(unit.id, res.rows[0].id);
    }
    maybeFail('units');

    // 4. Unit profiles, groups e welcome templates
    for (const profile of bundle.unitProfiles) {
      const unitUuid = unitMap.get(profile.unitId);
      if (!unitUuid) continue;
      await tx.query(
        `insert into public.unit_profiles (
           unit_id, stake_id, unit_type, parent_unit_name, location,
           sacrament_meeting, missionary_coordination, other_meetings, social_links
         )
         values ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7::jsonb, $8::jsonb, $9::jsonb)
         on conflict (unit_id) do update set
           unit_type = excluded.unit_type,
           parent_unit_name = excluded.parent_unit_name,
           location = excluded.location,
           sacrament_meeting = excluded.sacrament_meeting,
           missionary_coordination = excluded.missionary_coordination,
           other_meetings = excluded.other_meetings,
           social_links = excluded.social_links;`,
        [
          unitUuid,
          stakeUuid,
          profile.unitType || 'ala',
          profile.parentUnitName || null,
          JSON.stringify(profile.location || {}),
          JSON.stringify(profile.sacramentMeeting || {}),
          JSON.stringify(profile.missionaryCoordination || {}),
          JSON.stringify(profile.otherMeetings || []),
          JSON.stringify(profile.socialLinks || {}),
        ]
      );
    }

    for (const group of bundle.groups) {
      const unitUuid = unitMap.get(group.responsibleUnitId);
      if (!unitUuid) continue;
      const res = await tx.query<{ id: string }>(
        `insert into public.unit_groups (
           stake_id, responsible_unit_id, legacy_id, name, day_of_week,
           meeting_time, location, location_details, online_url, status, inactivated_at
         )
         values ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10, $11)
         on conflict (responsible_unit_id, legacy_id) do update set
           name = excluded.name,
           day_of_week = excluded.day_of_week,
           meeting_time = excluded.meeting_time,
           location = excluded.location,
           location_details = excluded.location_details,
           online_url = excluded.online_url,
           status = excluded.status,
           inactivated_at = excluded.inactivated_at
         returning id;`,
        [
          stakeUuid,
          unitUuid,
          group.id,
          group.name,
          group.dayOfWeek || null,
          group.time || null,
          group.location || null,
          JSON.stringify(group.locationDetails || {}),
          group.onlineUrl || null,
          group.status === 'inactive' ? 'inactive' : 'active',
          group.inactivatedAt || null,
        ]
      );
      groupMap.set(group.id, res.rows[0].id);
    }

    for (const [legacyUnitId, tpl] of Object.entries(bundle.welcomeTemplates || {})) {
      const unitUuid = unitMap.get(legacyUnitId);
      if (!unitUuid) continue;
      await tx.query(
        `insert into public.welcome_member_templates (unit_id, stake_id, templates)
         values ($1, $2, $3::jsonb)
         on conflict (unit_id) do update set
           templates = excluded.templates;`,
        [unitUuid, stakeUuid, JSON.stringify(tpl)]
      );
    }
    maybeFail('unit_groups');

    // 5. Members e historico de unidade
    for (const member of bundle.members) {
      const unitUuid = unitMap.get(member.unitId)!;
      const assignedGroupUuid = member.assignedGroupId
        ? groupMap.get(member.assignedGroupId) || null
        : null;
      const res = await tx.query<{ id: string }>(
        `insert into public.members (
           stake_id, unit_id, assigned_group_id, legacy_id, full_name, gender,
           birth_date, birth_day, birth_month, birth_year, age_range, address,
           adult_organization_manual, attendance_group, phone, contact_availability,
           participates_in_attendance, is_friend_of_church, baptism_date, member_status,
           friend_info, ministration_notes, has_aaronic_priesthood, aaronic_priesthood_date,
           covenant_progress
         )
         values (
           $1, $2, $3, $4, $5, $6,
           $7::date, $8, $9, $10, $11, $12::jsonb,
           $13, $14, $15, $16,
           $17, $18, $19::date, $20,
           $21::jsonb, $22, $23, $24::date,
           $25::jsonb
         )
         on conflict (stake_id, legacy_id) do update set
           unit_id = excluded.unit_id,
           assigned_group_id = excluded.assigned_group_id,
           full_name = excluded.full_name,
           gender = excluded.gender,
           birth_date = excluded.birth_date,
           address = excluded.address,
           phone = excluded.phone,
           participates_in_attendance = excluded.participates_in_attendance,
           member_status = excluded.member_status,
           ministration_notes = excluded.ministration_notes,
           covenant_progress = excluded.covenant_progress
         returning id;`,
        [
          stakeUuid,
          unitUuid,
          assignedGroupUuid,
          member.id,
          member.fullName,
          member.gender,
          normalizeIsoDate(member.birthDate),
          member.birthDay ?? null,
          member.birthMonth ?? null,
          member.birthYear ?? null,
          member.ageRange || null,
          JSON.stringify(normalizeAddressJson(member.address)),
          member.adultOrganizationManual || null,
          member.attendanceGroup || null,
          member.phone || null,
          member.contactAvailability || null,
          member.participatesInAttendance !== false,
          Boolean(member.isFriendOfChurch),
          normalizeIsoDate(member.baptismDate),
          member.memberStatus || 'membro',
          member.friendInfo ? JSON.stringify(member.friendInfo) : null,
          member.ministrationNotes || null,
          Boolean(member.hasAaronicPriesthood),
          normalizeIsoDate(member.aaronicPriesthoodDate),
          member.covenantProgress ? JSON.stringify(member.covenantProgress) : null,
        ]
      );
      memberMap.set(member.id, res.rows[0].id);
    }

    for (const member of bundle.members) {
      const memberUuid = memberMap.get(member.id)!;
      for (const h of member.unitHistory || []) {
        const histUnitUuid = unitMap.get(h.unitId);
        if (!histUnitUuid) continue;
        const startDate = normalizeIsoDate(h.startDate);
        if (!startDate) continue;
        const endDate = normalizeIsoDate(h.endDate);
        await tx.query(
          `insert into public.member_unit_history (stake_id, member_id, unit_id, start_date, end_date, notes)
           select $1, $2, $3, $4::date, $5::date, $6
           where not exists (
             select 1 from public.member_unit_history
             where member_id = $2 and unit_id = $3 and start_date = $4::date
           );`,
          [stakeUuid, memberUuid, histUnitUuid, startDate, endDate, h.notes || null]
        );
      }
    }
    maybeFail('members');

    // 6. Families e Unit callings
    for (const family of bundle.families) {
      const unitUuid = unitMap.get(family.unitId)!;
      const leaderUuid = family.leaderMemberId ? memberMap.get(family.leaderMemberId) || null : null;
      const res = await tx.query<{ id: string }>(
        `insert into public.unit_families (stake_id, unit_id, leader_member_id, legacy_id, name)
         values ($1, $2, $3, $4, $5)
         on conflict (unit_id, legacy_id) do update set
           leader_member_id = excluded.leader_member_id,
           name = excluded.name
         returning id;`,
        [stakeUuid, unitUuid, leaderUuid, family.id, family.name]
      );
      const familyUuid = res.rows[0].id;
      for (const link of family.members || []) {
        const memberUuid = memberMap.get(link.memberId);
        if (!memberUuid) continue;
        await tx.query(
          `insert into public.unit_family_members (family_id, member_id, stake_id, unit_id, role)
           values ($1, $2, $3, $4, $5)
           on conflict (family_id, member_id) do update set
             role = excluded.role;`,
          [familyUuid, memberUuid, stakeUuid, unitUuid, link.role]
        );
      }
    }

    for (const calling of bundle.unitCallings) {
      const unitUuid = unitMap.get(calling.unitId)!;
      const memberUuid = calling.memberId ? memberMap.get(calling.memberId) || null : null;
      const memberUnitUuid = calling.memberUnitId ? unitMap.get(calling.memberUnitId) || null : null;
      await tx.query(
        `insert into public.unit_callings (
           stake_id, unit_id, member_id, legacy_id, scope, organization, subtopic,
           title, member_name, member_unit_id, member_unit_name, date_assigned,
           display_order, is_custom, same_as_bispo, designation
         )
         values ($1, $2, $3, $4, 'unit', $5, $6, $7, $8, $9, $10, $11::date, $12, $13, $14, $15)
         on conflict (stake_id, legacy_id) do update set
           member_id = excluded.member_id,
           title = excluded.title,
           member_name = excluded.member_name,
           date_assigned = excluded.date_assigned;`,
        [
          stakeUuid,
          unitUuid,
          memberUuid,
          calling.id,
          calling.organization,
          calling.subtopic || null,
          calling.title,
          calling.memberName || null,
          memberUnitUuid,
          calling.memberUnitName || null,
          normalizeIsoDate(calling.dateAssigned),
          calling.order ?? 0,
          Boolean(calling.isCustom),
          Boolean(calling.sameAsBispo),
          calling.designation || null,
        ]
      );
    }

    // 7. Attendance sessions (traduzindo roster_snapshot e identified_visitor_ids para UUID)
    for (const session of bundle.sessions) {
      const unitUuid = unitMap.get(session.unitId)!;
      const groupUuid = session.groupId ? groupMap.get(session.groupId) || null : null;
      const rosterUuids = (session.rosterSnapshot || [])
        .map((lid) => memberMap.get(lid))
        .filter((x): x is string => Boolean(x));
      const visitorUuids = (session.identifiedVisitorIds || [])
        .map((lid) => memberMap.get(lid))
        .filter((x): x is string => Boolean(x));

      const res = await tx.query<{ id: string }>(
        `insert into public.attendance_sessions (
           stake_id, unit_id, group_id, legacy_id, session_date, visitors_count,
           identified_visitor_ids, numeric_count, online_count, no_sacrament,
           is_stake_conference, status, justification_reason, notes,
           call_list_count_at_meeting, roster_snapshot
         )
         values (
           $1, $2, $3, $4, $5::date, $6,
           $7::uuid[], $8, $9, $10,
           $11, $12, $13, $14,
           $15, $16::uuid[]
         )
         on conflict (unit_id, legacy_id) do update set
           visitors_count = excluded.visitors_count,
           identified_visitor_ids = excluded.identified_visitor_ids,
           numeric_count = excluded.numeric_count,
           online_count = excluded.online_count,
           status = excluded.status,
           notes = excluded.notes,
           roster_snapshot = excluded.roster_snapshot
         returning id;`,
        [
          stakeUuid,
          unitUuid,
          groupUuid,
          session.id,
          session.sessionDate,
          session.visitorsCount ?? 0,
          visitorUuids,
          session.numericCount ?? null,
          session.onlineCount ?? null,
          Boolean(session.noSacrament),
          Boolean(session.isStakeConference),
          session.status || 'completed',
          session.justificationReason || null,
          session.notes || null,
          session.callListCountAtMeeting ?? null,
          rosterUuids,
        ]
      );
      sessionMap.set(session.id, res.rows[0].id);
    }
    maybeFail('attendance_sessions');

    // 8. Attendance records
    maybeFail('attendance_records');
    for (const record of bundle.records) {
      const sessionUuid = sessionMap.get(record.sessionId)!;
      const memberUuid = memberMap.get(record.memberId)!;
      const srcSession = bundle.sessions.find((s) => s.id === record.sessionId)!;
      const unitUuid = unitMap.get(srcSession.unitId)!;

      await tx.query(
        `insert into public.attendance_records (
           stake_id, unit_id, session_id, member_id, legacy_id, present,
           member_name_snapshot, member_gender_snapshot, member_birth_year_snapshot,
           member_birth_month_snapshot, member_adult_organization_snapshot,
           attendance_group_snapshot
         )
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
         on conflict (session_id, member_id) do update set
           present = excluded.present,
           member_name_snapshot = excluded.member_name_snapshot,
           attendance_group_snapshot = excluded.attendance_group_snapshot;`,
        [
          stakeUuid,
          unitUuid,
          sessionUuid,
          memberUuid,
          record.id,
          Boolean(record.present),
          record.memberNameSnapshot,
          record.memberGenderSnapshot || null,
          record.memberBirthYearSnapshot ?? null,
          record.memberBirthMonthSnapshot ?? null,
          record.memberAdultOrganizationSnapshot || null,
          record.attendanceGroupSnapshot || null,
        ]
      );
    }

    // 9. Atas sacramentais
    for (const min of bundle.sacramentalMinutes) {
      const unitUuid = unitMap.get(min.unitId)!;
      const groupUuid = min.groupId ? groupMap.get(min.groupId) || null : null;
      await tx.query(
        `insert into public.sacramental_minutes (stake_id, unit_id, group_id, legacy_id, meeting_date, content)
         values ($1, $2, $3, $4, $5::date, $6::jsonb)
         on conflict (unit_id, legacy_id) do update set
           meeting_date = excluded.meeting_date,
           content = excluded.content;`,
        [
          stakeUuid,
          unitUuid,
          groupUuid,
          min.id,
          normalizeIsoDate(min.date) || min.date,
          JSON.stringify(min),
        ]
      );
    }
    maybeFail('sacramental_minutes');

    // 10. Onda 1 secundaria (DEC-05)
    for (const st of bundle.missionaryStatus || []) {
      const unitUuid = unitMap.get(st.unitId);
      if (!unitUuid) continue;
      await tx.query(
        `insert into public.missionary_coordination_status (
           stake_id, unit_id, month, year, week1, week2, week3, week4, week5, week6
         )
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         on conflict (unit_id, year, month) do update set
           week1 = excluded.week1, week2 = excluded.week2, week3 = excluded.week3,
           week4 = excluded.week4, week5 = excluded.week5, week6 = excluded.week6;`,
        [
          stakeUuid,
          unitUuid,
          st.month,
          st.year,
          Boolean(st.week1),
          Boolean(st.week2),
          Boolean(st.week3),
          Boolean(st.week4),
          Boolean(st.week5),
          Boolean(st.week6),
        ]
      );
    }

    const missionMeetingMap = new Map<string, string>();
    for (const mm of bundle.missionaryMeetings || []) {
      const unitUuid = unitMap.get(mm.unitId);
      if (!unitUuid) continue;
      const res = await tx.query<{ id: string }>(
        `insert into public.missionary_coordination_meetings (
           stake_id, unit_id, legacy_id, meeting_date, month, week_number, format, is_draft
         )
         values ($1, $2, $3, $4::date, $5, $6, $7, $8)
         on conflict (unit_id, legacy_id) do update set
           meeting_date = excluded.meeting_date,
           is_draft = excluded.is_draft
         returning id;`,
        [
          stakeUuid,
          unitUuid,
          mm.id,
          normalizeIsoDate(mm.date) || mm.date,
          mm.month,
          mm.weekNumber,
          mm.format === 'online' ? 'online' : 'presencial',
          Boolean(mm.isDraft),
        ]
      );
      missionMeetingMap.set(mm.id, res.rows[0].id);
    }

    for (const act of bundle.missionaryActions || []) {
      const unitUuid = unitMap.get(act.unitId);
      if (!unitUuid) continue;
      const meetingUuid = act.meetingId ? missionMeetingMap.get(act.meetingId) || null : null;
      await tx.query(
        `insert into public.missionary_coordination_actions (
           stake_id, unit_id, meeting_id, legacy_id, what, who, due_date, related_category, status, outcome
         )
         values ($1, $2, $3, $4, $5, $6, $7::date, $8, $9, $10)
         on conflict (unit_id, legacy_id) do update set
           what = excluded.what,
           status = excluded.status,
           outcome = excluded.outcome;`,
        [
          stakeUuid,
          unitUuid,
          meetingUuid,
          act.id,
          act.what,
          act.who || null,
          normalizeIsoDate(act.dueDate),
          mapMissionCategory(act.relatedCategory),
          mapMissionActionStatus(act.status),
          act.outcome || null,
        ]
      );
    }

    for (const cm of bundle.councilMeetings || []) {
      await tx.query(
        `insert into public.stake_council_meetings (
           stake_id, legacy_id, meeting_date, meeting_time, location, online_url, meeting_format, status
         )
         values ($1, $2, $3::date, $4, $5, $6, $7, $8)
         on conflict (stake_id, legacy_id) do update set
           status = excluded.status;`,
        [
          stakeUuid,
          cm.id,
          normalizeIsoDate(cm.date) || cm.date,
          cm.time || null,
          cm.location || null,
          cm.onlineUrl || null,
          mapCouncilFormat(cm.meetingFormat),
          mapCouncilStatus(cm.status),
        ]
      );
    }

    for (const sp of bundle.speakingPrograms || []) {
      const progDate = normalizeIsoDate(sp.date);
      if (!progDate) continue;
      const progYear = Number(progDate.slice(0, 4));
      const progMonth = Number(progDate.slice(5, 7));
      await tx.query(
        `insert into public.stake_speaking_programs (
           stake_id, legacy_id, program_date, program_year, program_month, status
         )
         values ($1, $2, $3::date, $4, $5, $6)
         on conflict (stake_id, legacy_id) do update set
           status = excluded.status;`,
        [
          stakeUuid,
          sp.id,
          progDate,
          progYear,
          progMonth,
          sp.status === 'published' ? 'published' : sp.status === 'completed' ? 'completed' : 'draft',
        ]
      );
    }

    // 11. Reconciliacao obrigatoria ANTES do COMMIT (tolerancia zero)
    const reconciliation = await reconcileMigrationInTransaction(tx, stakeUuid, bundle);
    if (!reconciliation.matched) {
      throw new ReconciliationMismatchError(reconciliation);
    }

    const result: MigrationRunResult = {
      dryRun,
      validation,
      reconciliation,
      stakeUuid,
      idMaps: {
        units: Object.fromEntries(unitMap.entries()),
        groups: Object.fromEntries(groupMap.entries()),
        members: Object.fromEntries(memberMap.entries()),
        sessions: Object.fromEntries(sessionMap.entries()),
      },
    };

    if (dryRun) {
      throw new DryRunRollbackSignal(result);
    }

    return result;
    });
  } catch (err) {
    if (err instanceof DryRunRollbackSignal) {
      return err.result;
    }
    throw err;
  }
}
