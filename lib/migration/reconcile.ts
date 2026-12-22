import type {
  MigrationReconciliationReport,
  SanitizedMigrationBundle,
  SqlQueryable,
} from './types';

async function countByStake(
  tx: SqlQueryable,
  table: string,
  stakeUuid: string,
  idColumn = 'stake_id'
): Promise<number> {
  const res = await tx.query<{ c: number }>(
    `select count(*)::int as c from public.${table} where ${idColumn} = $1;`,
    [stakeUuid]
  );
  return Number(res.rows[0]?.c ?? 0);
}

export async function reconcileMigrationInTransaction(
  tx: SqlQueryable,
  stakeUuid: string,
  bundle: SanitizedMigrationBundle
): Promise<MigrationReconciliationReport> {
  const sourceFamilyMembers = bundle.families.reduce(
    (sum, f) => sum + (f.members?.length || 0),
    0
  );
  const sourceHistoryEntries = bundle.members.reduce(
    (sum, m) => sum + (m.unitHistory?.length || 0),
    0
  );
  const sourceWelcomeTemplates = Object.keys(bundle.welcomeTemplates || {}).length;
  const sourceGuideOverrides = bundle.guideOverrides?.length || 0;
  const sourceMissionMeetings = bundle.missionaryMeetings?.length || 0;
  const sourceMissionActions = bundle.missionaryActions?.length || 0;
  const sourceCouncilMeetings = bundle.councilMeetings?.length || 0;
  const sourceSpeakingPrograms = bundle.speakingPrograms?.length || 0;

  const counts: Record<string, { source: number; target: number }> = {
    stakes: { source: 1, target: await countByStake(tx, 'stakes', stakeUuid, 'id') },
    units: { source: bundle.units.length, target: await countByStake(tx, 'units', stakeUuid) },
    unit_profiles: {
      source: bundle.unitProfiles.length,
      target: await countByStake(tx, 'unit_profiles', stakeUuid),
    },
    unit_groups: {
      source: bundle.groups.length,
      target: await countByStake(tx, 'unit_groups', stakeUuid),
    },
    members: {
      source: bundle.members.length,
      target: await countByStake(tx, 'members', stakeUuid),
    },
    member_unit_history: {
      source: sourceHistoryEntries,
      target: await countByStake(tx, 'member_unit_history', stakeUuid),
    },
    unit_families: {
      source: bundle.families.length,
      target: await countByStake(tx, 'unit_families', stakeUuid),
    },
    unit_family_members: {
      source: sourceFamilyMembers,
      target: await countByStake(tx, 'unit_family_members', stakeUuid),
    },
    unit_callings: {
      source: bundle.unitCallings.length,
      target: await countByStake(tx, 'unit_callings', stakeUuid),
    },
    attendance_sessions: {
      source: bundle.sessions.length,
      target: await countByStake(tx, 'attendance_sessions', stakeUuid),
    },
    attendance_records: {
      source: bundle.records.length,
      target: await countByStake(tx, 'attendance_records', stakeUuid),
    },
    sacramental_minutes: {
      source: bundle.sacramentalMinutes.length,
      target: await countByStake(tx, 'sacramental_minutes', stakeUuid),
    },
    welcome_member_templates: {
      source: sourceWelcomeTemplates,
      target: await countByStake(tx, 'welcome_member_templates', stakeUuid),
    },
    stake_guide_overrides: {
      source: sourceGuideOverrides,
      target: await countByStake(tx, 'stake_guide_overrides', stakeUuid),
    },
    missionary_coordination_meetings: {
      source: sourceMissionMeetings,
      target: await countByStake(tx, 'missionary_coordination_meetings', stakeUuid),
    },
    missionary_coordination_actions: {
      source: sourceMissionActions,
      target: await countByStake(tx, 'missionary_coordination_actions', stakeUuid),
    },
    stake_council_meetings: {
      source: sourceCouncilMeetings,
      target: await countByStake(tx, 'stake_council_meetings', stakeUuid),
    },
    stake_speaking_programs: {
      source: sourceSpeakingPrograms,
      target: await countByStake(tx, 'stake_speaking_programs', stakeUuid),
    },
  };

  const mismatches: string[] = [];
  for (const [entity, pair] of Object.entries(counts)) {
    if (pair.source !== pair.target) {
      mismatches.push(`Contagem divergente em ${entity}: origem=${pair.source}, destino=${pair.target}`);
    }
  }

  // Totais agregados
  const srcTotals = {
    totalPresent: bundle.records.filter((r) => r.present).length,
    totalAbsent: bundle.records.filter((r) => !r.present).length,
    totalVisitors: bundle.sessions.reduce((sum, s) => sum + Number(s.visitorsCount || 0), 0),
    totalNoMeeting: bundle.sessions.filter((s) => s.status === 'no_meeting').length,
    totalRosterSnapshotItems: bundle.sessions.reduce(
      (sum, s) => sum + (s.rosterSnapshot?.length || 0),
      0
    ),
  };

  const recTotalsRes = await tx.query<{ present_count: number; absent_count: number }>(
    `select
       coalesce(count(*) filter (where present = true), 0)::int as present_count,
       coalesce(count(*) filter (where present = false), 0)::int as absent_count
     from public.attendance_records
     where stake_id = $1;`,
    [stakeUuid]
  );
  const sessTotalsRes = await tx.query<{
    visitors: number;
    no_meeting: number;
    roster_items: number;
  }>(
    `select
       coalesce(sum(visitors_count), 0)::int as visitors,
       coalesce(count(*) filter (where status = 'no_meeting'), 0)::int as no_meeting,
       coalesce(sum(coalesce(array_length(roster_snapshot, 1), 0)), 0)::int as roster_items
     from public.attendance_sessions
     where stake_id = $1;`,
    [stakeUuid]
  );

  const totals = {
    totalPresent: {
      source: srcTotals.totalPresent,
      target: Number(recTotalsRes.rows[0]?.present_count ?? 0),
    },
    totalAbsent: {
      source: srcTotals.totalAbsent,
      target: Number(recTotalsRes.rows[0]?.absent_count ?? 0),
    },
    totalVisitors: {
      source: srcTotals.totalVisitors,
      target: Number(sessTotalsRes.rows[0]?.visitors ?? 0),
    },
    totalNoMeeting: {
      source: srcTotals.totalNoMeeting,
      target: Number(sessTotalsRes.rows[0]?.no_meeting ?? 0),
    },
    totalRosterSnapshotItems: {
      source: srcTotals.totalRosterSnapshotItems,
      target: Number(sessTotalsRes.rows[0]?.roster_items ?? 0),
    },
  };

  for (const [metric, pair] of Object.entries(totals)) {
    if (pair.source !== pair.target) {
      mismatches.push(`Total divergente em ${metric}: origem=${pair.source}, destino=${pair.target}`);
    }
  }

  // Amostras deterministicas
  let memberNameSnapshotMatched = true;
  if (bundle.records.length > 0) {
    const sample = bundle.records[0];
    const r = await tx.query<{ member_name_snapshot: string }>(
      `select member_name_snapshot from public.attendance_records where stake_id = $1 and legacy_id = $2 limit 1;`,
      [stakeUuid, sample.id]
    );
    memberNameSnapshotMatched = r.rows[0]?.member_name_snapshot === sample.memberNameSnapshot;
    if (!memberNameSnapshotMatched) {
      mismatches.push(`Amostra member_name_snapshot divergente para registro ${sample.id}`);
    }
  }

  const memberWithBirth = bundle.members.find((m) => Boolean(m.birthDate));
  let birthDateMatched = true;
  if (memberWithBirth) {
    const r = await tx.query<{ birth_date: string | Date | null }>(
      `select birth_date from public.members where stake_id = $1 and legacy_id = $2 limit 1;`,
      [stakeUuid, memberWithBirth.id]
    );
    const got = r.rows[0]?.birth_date;
    const gotIso = got instanceof Date ? got.toISOString().slice(0, 10) : String(got || '').slice(0, 10);
    birthDateMatched = gotIso === memberWithBirth.birthDate;
    if (!birthDateMatched) {
      mismatches.push(`Amostra birth_date divergente para membro ${memberWithBirth.id}`);
    }
  }

  const unitHistoryMatched = counts.member_unit_history.source === counts.member_unit_history.target;

  let sacramentalContentMatched = true;
  if (bundle.sacramentalMinutes.length > 0) {
    const sampleMin = bundle.sacramentalMinutes[0];
    const r = await tx.query<{ content: Record<string, unknown> }>(
      `select content from public.sacramental_minutes where stake_id = $1 and legacy_id = $2 limit 1;`,
      [stakeUuid, sampleMin.id]
    );
    sacramentalContentMatched = Boolean(r.rows[0]?.content && typeof r.rows[0].content === 'object');
    if (!sacramentalContentMatched) {
      mismatches.push(`Amostra sacramental_minutes.content ausente para ata ${sampleMin.id}`);
    }
  }

  const pwdCols = await tx.query<{ c: number }>(
    `select count(*)::int as c from information_schema.columns
     where table_schema = 'public' and column_name ~* '(password|passwd|pwd_hash|secret_hash)';`
  );
  const zeroLegacyPasswordColumns = Number(pwdCols.rows[0]?.c ?? 0) === 0;
  if (!zeroLegacyPasswordColumns) {
    mismatches.push('Colunas proibidas de senha/hash detectadas no esquema public.*');
  }

  return {
    matched: mismatches.length === 0,
    mismatches,
    counts,
    totals,
    sampleChecks: {
      memberNameSnapshotMatched,
      birthDateMatched,
      unitHistoryMatched,
      sacramentalContentMatched,
      zeroLegacyPasswordColumns,
    },
  };
}
