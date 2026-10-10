import { db } from '../storage';
import { Unit, UnitProfile, Member, User } from '../types';
import { getStakeHomeSummary, type StakeHomeSummary } from './stake-home';

export interface UnitGestaoItem {
  id: string;
  name: string;
  active: boolean;
  unitType: 'ala' | 'ramo' | 'indefinido';
  leaderTitle: string;
  leaderName: string;
  leaderPhone: string;
  sacramentTime: string;
  sacramentLocation: string;
  memberCount: number;
  groupsCount: number;
  lastSundayStatus: 'lancado' | 'pendente';
  lastSundayPresent: number;
}

export interface GestaoOverviewData {
  stake: {
    id: string;
    name: string;
    status: 'active' | 'inactive';
  };
  kpis: {
    totalUnits: number;
    activeUnits: number;
    inactiveUnits: number;
    totalGroups: number;
    totalMembers: number;
    targetSundayDate: string;
    targetSundayDisplay: string;
    launchedCount: number;
    pendingCount: number;
    launchPercentage: number;
    totalPresentLastSunday: number;
    totalPresentPreviousSunday: number;
    trend: 'up' | 'down' | 'neutral';
    differenceText: string;
  };
  units: UnitGestaoItem[];
  demographics: {
    totalMen: number;
    totalWomen: number;
    countChildren: number; // 0-11
    countYouth: number; // 12-17
    countYSA: number; // 18-30
    countAdults: number; // 31+
    countRecentConverts: number;
    countFriendsOfChurch: number;
  };
  leadershipModule: {
    highCouncilCount: number;
    highCouncilProfilesCount: number;
    missionaryMeetingsCount: number;
    speakingProgramsCount: number;
  };
  users: Array<{
    id: string;
    username: string;
    role: string;
    unitId?: string;
    unitName?: string;
  }>;
  dbStats: {
    membersCount: number;
    sessionsCount: number;
    recordsCount: number;
    unitProfilesCount: number;
    organizationsCount: number;
    callingsCount: number;
  };
}

export function getStakeGestaoOverview(stakeId: string): GestaoOverviewData {
  const stake = db.getStake(stakeId) ?? {
    id: stakeId,
    name: 'Estaca Contagem',
    status: 'active' as const,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

// 1. Unidades da Estaca
  const allUnits: Unit[] = db.getUnitsByStake(stakeId);
  const activeUnits: Unit[] = allUnits.filter((u: Unit) => u.active !== false);
  const inactiveUnits: Unit[] = allUnits.filter((u: Unit) => u.active === false);

  // 2. Resumo de presença e último domingo
  let homeSummary: StakeHomeSummary | null = null;
  try {
    homeSummary = getStakeHomeSummary(stakeId, { units: activeUnits });
  } catch (err) {
    console.error('Error fetching home summary for gestao:', err);
  }

  // 3. Montar dados detalhados das unidades
  let totalGroupsCount = 0;
  const unitItems: UnitGestaoItem[] = allUnits.map((unit: Unit) => {
    const profile = db.getUnitProfile(unit.id);
    const members = db.getMembers(unit.id);
    const groups = db.getGroupsForUnit(unit.id).filter(g => g.status === 'active');
    totalGroupsCount += groups.length;

    // Identificar líder principal (Bispo ou Presidente de Ramo)
    let leaderTitle = 'Líder';
    let leaderName = 'Não cadastrado';
    let leaderPhone = '';

    if (profile?.leadership) {
      for (const group of profile.leadership) {
        for (const pos of group.positions) {
          const lower = pos.title.toLowerCase();
          if (lower.includes('bispo') || lower.includes('presidente do ramo') || lower.includes('presidente de ramo')) {
            leaderTitle = pos.title;
            leaderName = pos.name || 'Em aberto';
            leaderPhone = pos.phone || '';
            break;
          }
        }
      }
    }

    // Status do último domingo
    const unitFreqStatus = homeSummary?.units.find(u => u.unitId === unit.id);
    const isLaunched = unitFreqStatus?.status === 'lancado';

    // Participação consolidada no último domingo
    let lastSundayPresent = 0;
    if (homeSummary?.targetSundayDate) {
      const cons = db.getConsolidatedAttendanceForDate(unit.id, homeSummary.targetSundayDate);
      if (cons) {
        lastSundayPresent = (cons.uniquePresentMemberIds?.length || 0) + (cons.totalVisitors || 0) + (cons.totalOnline || 0);
      }
    }

    const typeStr: 'ala' | 'ramo' | 'indefinido' = 
      profile?.unitType === 'ala' ? 'ala' :
      profile?.unitType === 'ramo' ? 'ramo' :
      unit.name.toLowerCase().startsWith('ala ') ? 'ala' :
      unit.name.toLowerCase().startsWith('ramo ') ? 'ramo' : 'indefinido';

    return {
      id: unit.id,
      name: unit.name,
      active: unit.active !== false,
      unitType: typeStr,
      leaderTitle,
      leaderName,
      leaderPhone,
      sacramentTime: profile?.sacramentMeeting?.time || 'Não informado',
      sacramentLocation: profile?.sacramentMeeting?.location || profile?.location?.addressLine1 || 'Não informado',
      memberCount: members.length,
      groupsCount: groups.length,
      lastSundayStatus: isLaunched ? 'lancado' : 'pendente',
      lastSundayPresent,
    };
  });

  // 4. Demografia geral de membros da Estaca
  const allMembers = db.getMembers();
  let totalMen = 0;
  let totalWomen = 0;
  let countChildren = 0;
  let countYouth = 0;
  let countYSA = 0;
  let countAdults = 0;
  let countRecentConverts = 0;
  let countFriendsOfChurch = 0;

  const currentYear = new Date().getFullYear();

  for (const m of allMembers) {
    if (m.gender === 'M') totalMen++;
    else if (m.gender === 'F') totalWomen++;

    if (m.isFriendOfChurch) countFriendsOfChurch++;

    // Idade aproximada
    let age = 30; // fallback
    if (m.birthYear) {
      age = currentYear - m.birthYear;
    } else if (m.birthDate) {
      const birthY = parseInt(m.birthDate.split('-')[0], 10);
      if (!isNaN(birthY)) age = currentYear - birthY;
    }

    if (age <= 11) countChildren++;
    else if (age <= 17) countYouth++;
    else if (age <= 30) countYSA++;
    else countAdults++;

    // Converso recente
    if (m.baptismDate) {
      const bYear = parseInt(m.baptismDate.split('-')[0], 10);
      if (!isNaN(bYear) && currentYear - bYear <= 1) {
        countRecentConverts++;
      }
    }
  }

  // 5. Usuários do sistema
  const rawUsers = db.getUsers();
  const usersList = rawUsers.map(u => {
    let unitName = undefined;
    if (u.unitId) {
      const uEntity = db.getUnit(u.unitId);
      unitName = uEntity?.name || u.unitId;
    }
    return {
      id: u.id,
      username: u.username,
      role: u.role,
      unitId: u.unitId,
      unitName: unitName || (u.role === 'estaca' ? 'Estaca Contagem' : 'Geral'),
    };
  });

  // 6. Estatísticas da base bruta (dbStats)
  const rawDb = db.getRawData();
  const dbStats = {
    membersCount: rawDb.members?.length || 0,
    sessionsCount: rawDb.sessions?.length || 0,
    recordsCount: rawDb.records?.length || 0,
    unitProfilesCount: rawDb.unitProfiles?.length || 0,
    organizationsCount: rawDb.stakeOrganizations?.length || 0,
    callingsCount: rawDb.stakeCallings?.length || 0,
  };

  // 7. Dados do Sumo Conselho e Organizações
  const sumoProfiles = db.getStakeSumoProfiles(stakeId);
  const missionaryMeetings = db.getMissionaryCoordinationMeetings(stakeId);
  const speakingPrograms = rawDb.stakeSpeakingPrograms || [];

  const totalLaunched = homeSummary?.launchedUnitsCount || 0;
  const totalActUnits = activeUnits.length || 1;
  const launchPct = Math.round((totalLaunched / totalActUnits) * 100);

  return {
    stake: {
      id: stake.id,
      name: stake.name,
      status: stake.status || 'active',
    },
    kpis: {
      totalUnits: allUnits.length,
      activeUnits: activeUnits.length,
      inactiveUnits: inactiveUnits.length,
      totalGroups: totalGroupsCount,
      totalMembers: allMembers.length,
      targetSundayDate: homeSummary?.targetSundayDate || '',
      targetSundayDisplay: homeSummary?.targetSundayDisplay || 'Domingo passado',
      launchedCount: totalLaunched,
      pendingCount: Math.max(0, activeUnits.length - totalLaunched),
      launchPercentage: launchPct,
      totalPresentLastSunday: homeSummary?.participation?.currentTotal || 0,
      totalPresentPreviousSunday: homeSummary?.participation?.previousTotal || 0,
      trend: homeSummary?.participation?.trend || 'neutral',
      differenceText: homeSummary?.participation?.differenceText || '0',
    },
    units: unitItems,
    demographics: {
      totalMen,
      totalWomen,
      countChildren,
      countYouth,
      countYSA,
      countAdults,
      countRecentConverts,
      countFriendsOfChurch,
    },
    leadershipModule: {
      highCouncilCount: 12,
      highCouncilProfilesCount: sumoProfiles.length,
      missionaryMeetingsCount: missionaryMeetings.length,
      speakingProgramsCount: speakingPrograms.length,
    },
    users: usersList,
    dbStats,
  };
}
