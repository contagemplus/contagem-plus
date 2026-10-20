import { db } from '../storage';
import {
  StakeSpeakingProgram,
  StakeSpeakingAssignment,
  StakeScheduleStatus,
  StakeScheduleTopic,
  Unit,
} from '../types';
import { CONTAGEM_STAKE_ID } from './stakes';
import {
  getGestaoPresidencyAndCouncil,
  seedDefaultStakeCallings,
} from './stake-leadership-callings';
import { getStakeSpeakerOptions } from './stake-leadership';

export const MONTH_NAMES_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

function id(prefix: string) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Retorna os 4º domingos de cada mês de um ano.
 */
export function getFourthSundays(year: number): string[] {
  const result: string[] = [];
  for (let month = 1; month <= 12; month++) {
    result.push(getFourthSundayDate(year, month));
  }
  return result;
}

/**
 * Calcula a data exata (YYYY-MM-DD) do 4º Domingo de um mês e ano específicos.
 * O mês é 1-indexado (1 = Janeiro, 12 = Dezembro).
 */
export function getFourthSundayDate(year: number, month: number): string {
  const monthIndex = month - 1;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  let count = 0;
  for (let day = 1; day <= daysInMonth; day++) {
    const d = new Date(year, monthIndex, day);
    if (d.getDay() === 0) {
      count++;
      if (count === 4) {
        const yyyy = d.getFullYear();
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const dd = String(d.getDate()).padStart(2, '0');
        return `${yyyy}-${mm}-${dd}`;
      }
    }
  }
  // Fallback seguro caso atípico
  return `${year}-${String(month).padStart(2, '0')}-28`;
}

/**
 * Formata uma data no padrão amigável PT-BR (ex: "25 de outubro" ou "25 de outubro de 2026").
 */
export function formatFourthSundayDatePtBR(dateIso: string, includeYear = false): string {
  if (!dateIso) return '';
  const parts = dateIso.split('-');
  if (parts.length !== 3) return dateIso;
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10);
  const day = parseInt(parts[2], 10);
  if (isNaN(day) || isNaN(month) || isNaN(year)) return dateIso;

  const monthName = MONTH_NAMES_PT[month - 1] || '';
  if (includeYear) {
    return `${day} de ${monthName.toLowerCase()} de ${year}`;
  }
  return `${day} de ${monthName.toLowerCase()}`;
}

/**
 * Define o tipo de particularidade pré-definida de um mês:
 * - Mês 4 e Mês 10: Conferência Geral (sem discursos em nenhuma ala)
 * - Mês 5 e Mês 11: Conferência da Estaca (sem discursos em nenhuma ala)
 * - Outros meses: Normal
 */
export function getDefaultMonthSpecialType(
  month: number
): 'none' | 'general_conference' | 'stake_conference' {
  if (month === 4 || month === 10) return 'general_conference';
  if (month === 5 || month === 11) return 'stake_conference';
  return 'none';
}

export function getDefaultSpecialTypeDescription(
  specialType: 'none' | 'general_conference' | 'stake_conference' | 'custom'
): string {
  switch (specialType) {
    case 'general_conference':
      return 'Mês de Conferência Geral — Sem discursos de 4º domingo nas unidades.';
    case 'stake_conference':
      return 'Mês de Conferência da Estaca — Sem discursos de 4º domingo nas unidades.';
    case 'custom':
      return 'Particularidade definida pela liderança da Estaca.';
    default:
      return '';
  }
}

/**
 * Opção de orador elegível originado da página Liderança da Estaca
 */
export interface StakeLeadershipSpeakerOption {
  id: string;
  name: string;
  role: string;
  organization: string;
  unitName?: string;
}

/**
 * Busca todos os líderes definidos na página "Liderança da Estaca",
 * incluindo Presidência da Estaca, Sumo Conselho e Organizações Auxiliares.
 */
export function getStakeLeadershipSpeakers(
  stakeId: string = CONTAGEM_STAKE_ID
): StakeLeadershipSpeakerOption[] {
  const result: StakeLeadershipSpeakerOption[] = [];
  const seenNames = new Set<string>();

  const addLeader = (
    id: string,
    name?: string,
    role?: string,
    organization?: string,
    unitName?: string
  ) => {
    if (!name || !name.trim()) return;
    const cleanName = name.trim();
    const key = cleanName.toLowerCase();
    if (seenNames.has(key)) return;
    seenNames.add(key);

    result.push({
      id: id || `speaker_${cleanName}`,
      name: cleanName,
      role: role || 'Líder da Estaca',
      organization: organization || 'Liderança da Estaca',
      unitName,
    });
  };

  try {
    // 1. Presidência da Estaca e Sumo Conselho (Gestão)
    const { presidencyGroup, highCouncilGroup } = getGestaoPresidencyAndCouncil(stakeId);

    // Presidência direta
    for (const c of presidencyGroup.directCallings) {
      if (c.memberName) {
        addLeader(c.memberId || c.id, c.memberName, c.title, 'Presidência da Estaca', c.memberUnitName);
      }
    }
    // Secretários da Presidência
    for (const sub of presidencyGroup.subgroups) {
      for (const c of sub.callings) {
        if (c.memberName) {
          addLeader(c.memberId || c.id, c.memberName, c.title, 'Presidência da Estaca', c.memberUnitName);
        }
      }
    }

    // Sumo Conselheiros
    for (const c of highCouncilGroup.directCallings) {
      if (c.memberName) {
        addLeader(c.memberId || c.id, c.memberName, c.title, 'Sumo Conselho', c.memberUnitName);
      }
    }

    // 2. Chamados das Organizações da Estaca
    let callings = db.getStakeLeadershipCallings
      ? db.getStakeLeadershipCallings(stakeId)
      : [];
    if (!callings || callings.length === 0) {
      callings = seedDefaultStakeCallings(stakeId);
    }
    for (const c of callings) {
      if (c.memberName) {
        addLeader(
          c.memberId || c.id,
          c.memberName,
          c.title,
          c.organization || 'Organizações da Estaca',
          c.memberUnitName
        );
      }
    }

    // 3. Usuários com acesso à Estaca
    const accounts = db.getUserAccounts().filter(
      (a) => a.accessArea === 'estaca' && (!a.stakeId || a.stakeId === stakeId) && a.status !== 'inactive'
    );
    for (const acc of accounts) {
      if (acc.memberName) {
        addLeader(
          acc.memberId || acc.id,
          acc.memberName,
          acc.callingTitle || 'Líder da Estaca',
          'Gestão da Estaca',
          acc.memberUnitName
        );
      }
    }

    // 4. Fallback com líderes administrativos conhecidos
    const speakerOpts = getStakeSpeakerOptions(stakeId);
    for (const opt of speakerOpts) {
      addLeader(opt.id, opt.name, opt.role, 'Liderança da Estaca', opt.unitName);
    }
  } catch (err) {
    console.warn('Erro ao carregar oradores da liderança da estaca:', err);
  }

  // Ordena por organização (Presidência -> Sumo Conselho -> Demais) e nome
  return result.sort((a, b) => {
    const orgWeight = (org: string) => {
      if (org === 'Presidência da Estaca') return 1;
      if (org === 'Sumo Conselho') return 2;
      return 3;
    };
    const diff = orgWeight(a.organization) - orgWeight(b.organization);
    if (diff !== 0) return diff;
    return a.name.localeCompare(b.name, 'pt-BR');
  });
}

/**
 * Item de designação por unidade para a programação de um mês
 */
export interface UnitSpeakingAssignmentItem {
  unitId: string;
  unitName: string;
  speakerLeaderId?: string;
  speakerName: string; // "a definir" se vazio
  speakerRole?: string;
  isWardConference: boolean;
  notes?: string;
}

/**
 * Programação mensal completa de oradores de 4º Domingo
 */
export interface MonthSpeakingSchedule {
  stakeId: string;
  year: number;
  month: number; // 1-12
  monthName: string;
  date: string; // YYYY-MM-DD do 4º Domingo
  formattedDate: string; // ex: "25 de outubro"
  formattedDateWithYear: string; // ex: "25 de outubro de 2026"
  programId: string;
  status: StakeScheduleStatus;
  specialType: 'none' | 'general_conference' | 'stake_conference' | 'custom';
  specialDescription?: string;
  topics: StakeScheduleTopic[];
  generalNotes?: string;
  assignments: UnitSpeakingAssignmentItem[];
}

function getScheduleStorageKey(stakeId: string, year: number, month: number): string {
  return `contagem_speaking_schedule_${stakeId}_${year}_${month}`;
}

/**
 * Retorna as unidades ativas da Estaca para a escala.
 */
export function getStakeScheduleUnits(stakeId: string = CONTAGEM_STAKE_ID): Unit[] {
  const units = db.getUnitsByStake(stakeId).filter((u) => u.active !== false);
  if (units.length > 0) return units;

  // Fallback caso ainda não haja unidades carregadas no escopo
  const allUnits = db.getUnits().filter((u) => u.active !== false);
  if (allUnits.length > 0) return allUnits;

  // Fallback canônico da Estaca Contagem
  return [
    { id: 'u1', name: 'Ala Barreiro', stakeId, active: true },
    { id: 'u2', name: 'Ala Eldorado', stakeId, active: true },
    { id: 'u3', name: 'Ala Industrial', stakeId, active: true },
    { id: 'u4', name: 'Ala Jardim Riacho', stakeId, active: true },
    { id: 'u5', name: 'Ala Novo Eldorado', stakeId, active: true },
    { id: 'u6', name: 'Ala Riacho', stakeId, active: true },
    { id: 'u7', name: 'Ramo Ibirité', stakeId, active: true },
  ];
}

/**
 * Obtém ou constrói a programação de um mês específico (1-12).
 * Pré-configura automaticamente Conferência Geral (meses 4 e 10) e
 * Conferência da Estaca (meses 5 e 11).
 */
export function getMonthSpeakingSchedule(
  stakeId: string = CONTAGEM_STAKE_ID,
  year: number,
  month: number
): MonthSpeakingSchedule {
  const dateIso = getFourthSundayDate(year, month);
  const monthName = MONTH_NAMES_PT[month - 1] || `Mês ${month}`;
  const formattedDate = formatFourthSundayDatePtBR(dateIso, false);
  const formattedDateWithYear = formatFourthSundayDatePtBR(dateIso, true);
  const defaultSpecialType = getDefaultMonthSpecialType(month);
  const defaultProgramId = `speaking_${stakeId}_${year}_${String(month).padStart(2, '0')}`;

  const units = getStakeScheduleUnits(stakeId);

  // 1. Tenta carregar do localStorage (cache local do navegador)
  if (typeof window !== 'undefined') {
    try {
      const cached = localStorage.getItem(getScheduleStorageKey(stakeId, year, month));
      if (cached) {
        const parsed = JSON.parse(cached) as MonthSpeakingSchedule;
        if (parsed && parsed.year === year && parsed.month === month) {
          // Garante que todas as unidades estejam representadas
          const existingUnitMap = new Map(parsed.assignments.map((a) => [a.unitId, a]));
          const mergedAssignments: UnitSpeakingAssignmentItem[] = units.map((u) => {
            const existing = existingUnitMap.get(u.id);
            if (existing) {
              return { ...existing, unitName: u.name };
            }
            return {
              unitId: u.id,
              unitName: u.name,
              speakerName: '',
              isWardConference: false,
            };
          });

          return {
            ...parsed,
            date: parsed.date || dateIso,
            formattedDate: formatFourthSundayDatePtBR(parsed.date || dateIso, false),
            formattedDateWithYear: formatFourthSundayDatePtBR(parsed.date || dateIso, true),
            assignments: mergedAssignments,
          };
        }
      }
    } catch {
      // Ignora erro de JSON corrompido
    }
  }

  // 2. Tenta carregar do db
  const programs = db.getStakeSpeakingPrograms(stakeId);
  const program =
    programs.find((p) => p.date === dateIso) ||
    programs.find((p) => p.id === defaultProgramId);

  if (program) {
    const rawAssignments = db.getStakeSpeakingAssignments(program.id);
    const assignmentMap = new Map(rawAssignments.map((a) => [a.responsibleUnitId, a]));

    const assignments: UnitSpeakingAssignmentItem[] = units.map((u) => {
      const a = assignmentMap.get(u.id);
      return {
        unitId: u.id,
        unitName: u.name,
        speakerLeaderId: a?.speakerLeaderId,
        speakerName: a?.speakerName || '',
        speakerRole: a?.speakerRole,
        isWardConference: Boolean(a?.isWardConference),
        notes: a?.assignmentNotes,
      };
    });

    const specialType =
      program.specialType ||
      (defaultSpecialType !== 'none' ? defaultSpecialType : 'none');

    return {
      stakeId,
      year,
      month,
      monthName,
      date: program.date || dateIso,
      formattedDate,
      formattedDateWithYear,
      programId: program.id,
      status: program.status,
      specialType,
      specialDescription:
        program.specialDescription || getDefaultSpecialTypeDescription(specialType),
      topics: program.topics || [],
      generalNotes: program.generalNotes,
      assignments,
    };
  }

  // 3. Constrói estado padrão pré-definido
  const initialAssignments: UnitSpeakingAssignmentItem[] = units.map((u) => ({
    unitId: u.id,
    unitName: u.name,
    speakerName: '',
    isWardConference: false,
  }));

  return {
    stakeId,
    year,
    month,
    monthName,
    date: dateIso,
    formattedDate,
    formattedDateWithYear,
    programId: defaultProgramId,
    status: 'published',
    specialType: defaultSpecialType,
    specialDescription: getDefaultSpecialTypeDescription(defaultSpecialType),
    topics: [],
    generalNotes: '',
    assignments: initialAssignments,
  };
}

/**
 * Salva a programação de um mês no db e no localStorage, notificando ouvintes.
 */
export function saveMonthSpeakingSchedule(
  stakeId: string = CONTAGEM_STAKE_ID,
  schedule: MonthSpeakingSchedule
): void {
  const now = new Date().toISOString();
  const programId = schedule.programId || `speaking_${stakeId}_${schedule.year}_${String(schedule.month).padStart(2, '0')}`;

  const program: StakeSpeakingProgram = {
    id: programId,
    stakeId,
    date: schedule.date,
    status: schedule.status || 'published',
    topics: schedule.topics || [],
    generalNotes: schedule.generalNotes,
    specialType: schedule.specialType,
    specialDescription: schedule.specialDescription,
    createdAt: now,
    updatedAt: now,
    publishedAt: now,
  };

  db.saveStakeSpeakingProgram(program);

  // Remove atribuições antigas para evitar duplicidade
  if (db.deleteStakeSpeakingAssignmentsForProgram) {
    db.deleteStakeSpeakingAssignmentsForProgram(programId);
  }

  // Salva cada designação de unidade
  schedule.assignments.forEach((assign) => {
    const assignment: StakeSpeakingAssignment = {
      id: `assign_${programId}_${assign.unitId}`,
      programId,
      responsibleUnitId: assign.unitId,
      speakerLeaderId: assign.speakerLeaderId,
      speakerName: assign.speakerName?.trim() || undefined,
      speakerRole: assign.speakerRole,
      assignmentNotes: assign.notes,
      status: assign.speakerName?.trim() ? 'scheduled' : 'scheduled',
      isWardConference: Boolean(assign.isWardConference),
      createdAt: now,
      updatedAt: now,
    };
    db.saveStakeSpeakingAssignment(assignment);
  });

  // Salva no localStorage para sincronização imediata
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(
        getScheduleStorageKey(stakeId, schedule.year, schedule.month),
        JSON.stringify(schedule)
      );
    } catch (err) {
      console.warn('Erro ao salvar escala no localStorage:', err);
    }
  }

  // Dispara atualização reativa no app
  if (typeof db.notify === 'function') {
    db.notify();
  }
}

/**
 * Retorna as programações dos meses conforme o modo de filtro selecionado:
 * - 'next_2_months': O mês atual do dispositivo e o próximo mês (com suporte à transição de ano ex: Dez -> Jan)
 * - 'all_year': Todos os 12 meses do ano selecionado
 * - 'by_month': Apenas o mês específico selecionado
 */
export function getSpeakingSchedulesForFilter(
  stakeId: string = CONTAGEM_STAKE_ID,
  filterMode: 'next_2_months' | 'all_year' | 'by_month',
  options?: { year?: number; month?: number }
): MonthSpeakingSchedule[] {
  const now = new Date();
  const currentDeviceYear = now.getFullYear();
  const currentDeviceMonth = now.getMonth() + 1; // 1-12

  if (filterMode === 'next_2_months') {
    // Mês atual do dispositivo
    const m1 = currentDeviceMonth;
    const y1 = currentDeviceYear;

    // Próximo mês com transição segura de ano (ex: Dezembro 2026 -> Janeiro 2027)
    let m2 = m1 + 1;
    let y2 = y1;
    if (m2 > 12) {
      m2 = 1;
      y2 = y1 + 1;
    }

    return [
      getMonthSpeakingSchedule(stakeId, y1, m1),
      getMonthSpeakingSchedule(stakeId, y2, m2),
    ];
  }

  if (filterMode === 'all_year') {
    const targetYear = options?.year ?? currentDeviceYear;
    const result: MonthSpeakingSchedule[] = [];
    for (let m = 1; m <= 12; m++) {
      result.push(getMonthSpeakingSchedule(stakeId, targetYear, m));
    }
    return result;
  }

  // 'by_month'
  const targetYear = options?.year ?? currentDeviceYear;
  const targetMonth = options?.month ?? currentDeviceMonth;
  return [getMonthSpeakingSchedule(stakeId, targetYear, targetMonth)];
}

// -------------------------------------------------------------
// Funções Legadas mantidas para compatibilidade com outros módulos
// -------------------------------------------------------------

export function getStakeSpeakingScheduleOverview(stakeId: string) {
  const programs = db.getStakeSpeakingPrograms(stakeId);
  const upcomingPrograms = programs
    .filter((p) => p.status === 'published' || p.status === 'draft')
    .sort((a, b) => a.date.localeCompare(b.date));
  return {
    upcomingPrograms,
    completedPrograms: programs.filter((p) => p.status === 'completed'),
    canceledPrograms: programs.filter((p) => p.status === 'canceled'),
    nextProgram: upcomingPrograms[0],
    nextMonthPrograms: upcomingPrograms.slice(0, 4),
    metrics: {
      upcoming: upcomingPrograms.length,
      completed: programs.filter((p) => p.status === 'completed').length,
    },
  };
}

export function createStakeSpeakingProgram(
  stakeId: string,
  input: Partial<StakeSpeakingProgram>
) {
  const now = new Date().toISOString();
  const program: StakeSpeakingProgram = {
    id: id('schedule'),
    stakeId,
    date: input.date!,
    status: input.status || 'draft',
    topics: input.topics || [],
    generalNotes: input.generalNotes,
    specialType: input.specialType || 'none',
    specialDescription: input.specialDescription,
    createdAt: now,
    updatedAt: now,
  };
  db.saveStakeSpeakingProgram(program);
  return program;
}

export function updateStakeSpeakingProgram(
  stakeId: string,
  programId: string,
  patch: Partial<StakeSpeakingProgram>
) {
  const current = db.getStakeSpeakingProgram(programId);
  if (!current || current.stakeId !== stakeId)
    throw new Error('Programação não encontrada.');
  const updated = { ...current, ...patch, updatedAt: new Date().toISOString() };
  db.saveStakeSpeakingProgram(updated);
  return updated;
}

export function publishStakeSpeakingProgram(stakeId: string, programId: string) {
  return updateStakeSpeakingProgram(stakeId, programId, {
    status: 'published',
    publishedAt: new Date().toISOString(),
  });
}

export function completeStakeSpeakingProgram(stakeId: string, programId: string) {
  return updateStakeSpeakingProgram(stakeId, programId, {
    status: 'completed',
  });
}

export function cancelStakeSpeakingProgram(stakeId: string, programId: string) {
  return updateStakeSpeakingProgram(stakeId, programId, {
    status: 'canceled',
  });
}

export function getStakeSpeakingScheduleDetails(stakeId: string, programId: string) {
  const program = db.getStakeSpeakingProgram(programId);
  if (!program || program.stakeId !== stakeId) return null;
  return { program, assignments: db.getStakeSpeakingAssignments(programId) };
}

export function addStakeSpeakingTopic(
  stakeId: string,
  programId: string,
  topic: { id?: string; title: string; link?: string; notes?: string }
) {
  const program = db.getStakeSpeakingProgram(programId);
  if (!program || program.stakeId !== stakeId)
    throw new Error('Programação não encontrada.');
  const newTopic: StakeScheduleTopic = {
    id: topic.id || id('topic'),
    title: topic.title,
    link: topic.link,
    notes: topic.notes,
  };
  return updateStakeSpeakingProgram(stakeId, programId, {
    topics: [...(program.topics || []), newTopic],
  });
}

export function createStakeSpeakingAssignment(
  input: Omit<StakeSpeakingAssignment, 'id' | 'createdAt' | 'updatedAt'>
) {
  const now = new Date().toISOString();
  const assignment: StakeSpeakingAssignment = {
    ...input,
    id: id('assignment'),
    createdAt: now,
    updatedAt: now,
  };
  db.saveStakeSpeakingAssignment(assignment);
  return assignment;
}

export function getUnitGroupsForSchedule(unitId: string) {
  return db.getActiveGroupsForUnit(unitId);
}

export function addStakeSpeakingAssignmentForStake(
  stakeId: string,
  input: Omit<StakeSpeakingAssignment, 'id' | 'createdAt' | 'updatedAt'>
) {
  const unit = db.getUnit(input.responsibleUnitId);
  if (!unit || unit.stakeId !== stakeId)
    throw new Error('Unidade fora do escopo da Estaca.');
  if (input.groupId) {
    const group = db.getGroup(input.groupId);
    if (
      !group ||
      group.responsibleUnitId !== input.responsibleUnitId ||
      group.status !== 'active'
    ) {
      throw new Error('Grupo inválido para esta designação.');
    }
  }
  const existing = db
    .getStakeSpeakingAssignments(input.programId)
    .find(
      (a) =>
        a.responsibleUnitId === input.responsibleUnitId &&
        (a.groupId || null) === (input.groupId || null) &&
        a.status !== 'canceled'
    );
  if (existing) throw new Error('Já existe uma designação para esta reunião.');
  return createStakeSpeakingAssignment(input);
}
