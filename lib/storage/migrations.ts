import type { AttendanceRecord, AttendanceSession, User } from '../types';
import { seedDemoData } from '../demo-data';
import { migrateLegacyUnitsToContagem } from '../services/stakes';

export function migrateDbData<T>(parsedInput: T): { data: T; migrated: boolean } {
  const parsed = parsedInput as Record<string, any>;
  let migrated = false;
  const isRemoteSupabase = parsed._remoteBackend === 'supabase';
  const needsSeededCollections = !isRemoteSupabase && (!parsed.unitProfiles || !Array.isArray(parsed.groups));
  const demoData = needsSeededCollections ? seedDemoData() : undefined;

  if (!parsed.unitProfiles) {
    parsed.unitProfiles = demoData?.unitProfiles ?? [];
    migrated = true;
  }
  if (!Array.isArray(parsed.groups)) {
    parsed.groups = demoData?.groups ?? [];
    migrated = true;
  }
  if (!Array.isArray(parsed.stakeOrganizations)) {
    parsed.stakeOrganizations = demoData?.stakeOrganizations ?? [];
    migrated = true;
  }
  if (!Array.isArray(parsed.stakeCallings)) {
    parsed.stakeCallings = demoData?.stakeCallings ?? [];
    migrated = true;
  }
  if (!Array.isArray(parsed.stakeAssignments)) {
    parsed.stakeAssignments = demoData?.stakeAssignments ?? [];
    migrated = true;
  }
  if (!Array.isArray(parsed.stakeCouncilMeetings)) {
    parsed.stakeCouncilMeetings = demoData?.stakeCouncilMeetings ?? [];
    migrated = true;
  }
  if (!Array.isArray(parsed.stakeCouncilSchedules)) {
    parsed.stakeCouncilSchedules = [];
    migrated = true;
  }
  if (!Array.isArray(parsed.missionaryCoordinationMeetings)) {
    parsed.missionaryCoordinationMeetings = [];
    migrated = true;
  }
  if (!Array.isArray(parsed.missionaryCoordinationStatuses)) {
    parsed.missionaryCoordinationStatuses = [];
    migrated = true;
  }
  if (!Array.isArray(parsed.missionaryActions)) {
    parsed.missionaryActions = [];
    migrated = true;
  }
  if (!Array.isArray(parsed.unitCallings)) {
    parsed.unitCallings = [];
    migrated = true;
  }
  if (!Array.isArray(parsed.stakeLeadershipCallings)) {
    parsed.stakeLeadershipCallings = [];
    migrated = true;
  }
  if (!Array.isArray(parsed.userAccounts)) {
    parsed.userAccounts = [];
    migrated = true;
  }
  if (!Array.isArray(parsed.userInvites)) {
    parsed.userInvites = [];
    migrated = true;
  }
  if (!Array.isArray(parsed.passwordResetTokens)) {
    parsed.passwordResetTokens = [];
    migrated = true;
  }
  if (!Array.isArray(parsed.families)) {
    parsed.families = demoData?.families ?? [];
    migrated = true;
  }
  if (!Array.isArray(parsed.unitConferences)) {
    parsed.unitConferences = demoData?.unitConferences ?? [];
    migrated = true;
  }
  if (!Array.isArray(parsed.conferenceConfirmationForms)) {
    parsed.conferenceConfirmationForms = [];
    migrated = true;
  }
  if (!Array.isArray(parsed.conferenceConfirmationResponses)) {
    parsed.conferenceConfirmationResponses = [];
    migrated = true;
  }

  if (!Array.isArray(parsed.users) || parsed.users.length === 0) {
    if (isRemoteSupabase) {
      parsed.users = [];
      migrated = true;
    } else {
      parsed.users = demoData?.users ?? seedDemoData().users;
      migrated = true;
    }
  } else if (!isRemoteSupabase) {
    const hasBarreiro = (parsed.users as User[]).some((u) => u.username === 'barreiro');
    const hasEstaca = (parsed.users as User[]).some((u) => u.username === 'estaca');
    if (!hasBarreiro || !hasEstaca) {
      const defaultUsers = seedDemoData().users;
      for (const du of defaultUsers) {
        if (!(parsed.users as User[]).some((u) => u.username === du.username)) {
          (parsed.users as User[]).push(du);
        }
      }
      migrated = true;
    }
  }

  if (!isRemoteSupabase && migrateLegacyUnitsToContagem(parsed as any)) {
    migrated = true;
  }

  // Corrige conversos legados com data de nascimento incompatível com a data de batismo
  if (Array.isArray(parsed.members)) {
    for (const m of parsed.members) {
      if (m.baptismDate && m.birthDate) {
        const birthYear = parseInt(m.birthDate.split('-')[0], 10);
        const baptismYear = parseInt(m.baptismDate.split('-')[0], 10);
        if (!isNaN(birthYear) && !isNaN(baptismYear) && baptismYear - birthYear < 8) {
          const parts = m.birthDate.split('-');
          const newYear = baptismYear - 24;
          m.birthDate = `${newYear}-${parts[1] || '05'}-${parts[2] || '15'}`;
          m.birthYear = newYear;
          migrated = true;
        }
      }
    }
  }

  // Autorreparo: sessões sincronizadas da Conferência da Estaca não mantêm noSacrament=true ou lista nominal residual
  if (Array.isArray(parsed.sessions)) {
    const repairedConferenceSessionIds = new Set<string>();
    for (const s of parsed.sessions as AttendanceSession[]) {
      const isConf = Boolean(
        s.isStakeConference ||
          s.id?.startsWith('s_conf_') ||
          s.notes?.includes('Conferência da Estaca')
      );
      const hasCount = (s.numericCount || 0) > 0 || (s.onlineCount || 0) > 0;
      if (!isConf || s.status !== 'completed' || !hasCount) continue;

      const hasStaleRecords =
        Array.isArray(parsed.records) &&
        parsed.records.some((r: AttendanceRecord) => r.sessionId === s.id);
      if (
        s.noSacrament === true ||
        !s.isStakeConference ||
        s.justificationReason !== undefined ||
        (s.visitorsCount || 0) > 0 ||
        Boolean(s.rosterSnapshot?.length) ||
        s.callListCountAtMeeting !== undefined ||
        hasStaleRecords
      ) {
        s.noSacrament = false;
        s.isStakeConference = true;
        s.justificationReason = undefined;
        s.visitorsCount = 0;
        s.rosterSnapshot = undefined;
        s.callListCountAtMeeting = undefined;
        if (hasStaleRecords) {
          repairedConferenceSessionIds.add(s.id);
        }
        migrated = true;
      }
    }
    if (repairedConferenceSessionIds.size > 0 && Array.isArray(parsed.records)) {
      parsed.records = parsed.records.filter(
        (r: AttendanceRecord) => !repairedConferenceSessionIds.has(r.sessionId)
      );
    }
  }

  return { data: parsed as T, migrated };
}
