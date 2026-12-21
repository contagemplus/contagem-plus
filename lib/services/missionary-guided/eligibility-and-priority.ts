import type {
  CovenantProgressPatch,
  Member,
  MemberCovenantProgress,
  MissionaryCoordinationAction,
  OneTimeCovenantMilestoneKey,
} from '../../types';
import { calculateAge, parseMemberBirthData } from '../../utils';
import type {
  GuidedEligiblePerson,
  PersonAgeGroup,
  PersonEligibilityInfo,
  PersonLanguageProfile,
  ResponsibleSuggestionContext,
} from './types';

/**
 * Calcula a elegibilidade doutrinária conforme Manual Geral 15, 26.4.2 e 38.2.9:
 * - Batismos vicários e Sacerdócio Aarônico: a partir de janeiro do ano em que completa 12 anos.
 * - Seminário: jovens de 14 a 18 anos (ensino médio).
 * - Instituto de Religião: jovens adultos (solteiros e casados) de 18 a 35 anos.
 * - Sacerdócio de Melquisedeque: homens adultos com 18 anos ou mais.
 */
export function resolvePersonEligibility(
  member: Pick<Member, 'gender' | 'birthDate' | 'birthDay' | 'birthMonth' | 'birthYear' | 'ageRange'>,
  referenceDate: Date = new Date()
): PersonEligibilityInfo {
  const isMale = member.gender === 'M';
  const parsed = parseMemberBirthData(member);
  const exactAge = calculateAge(member);

  let ageGroup: PersonAgeGroup = 'adult';
  let eligibleForTempleBaptistry = true;
  let eligibleForSeminary = false;
  let eligibleForInstitute = false;

  if (parsed.year) {
    const turningAgeThisYear = referenceDate.getFullYear() - parsed.year;
    const effectiveAge = exactAge ?? turningAgeThisYear;
    if (turningAgeThisYear < 12) {
      ageGroup = 'child';
      eligibleForTempleBaptistry = false;
    } else if (effectiveAge < 18) {
      ageGroup = 'youth';
      eligibleForTempleBaptistry = true;
    } else {
      ageGroup = 'adult';
      eligibleForTempleBaptistry = true;
    }

    eligibleForSeminary = turningAgeThisYear >= 14 && turningAgeThisYear <= 18;
    eligibleForInstitute = effectiveAge >= 18 && effectiveAge <= 35;
  } else if (member.ageRange === '0-8' || member.ageRange === '9-11') {
    ageGroup = 'child';
    eligibleForTempleBaptistry = false;
  } else if (member.ageRange === '12-17') {
    ageGroup = 'youth';
    eligibleForTempleBaptistry = true;
    eligibleForSeminary = true;
  } else if (member.ageRange === '18-30') {
    ageGroup = 'adult';
    eligibleForTempleBaptistry = true;
    eligibleForInstitute = true;
  } else {
    ageGroup = 'adult';
    eligibleForTempleBaptistry = true;
  }

  return {
    ageGroup,
    eligibleForTempleBaptistry,
    eligibleForAaronicPriesthood: isMale && eligibleForTempleBaptistry,
    eligibleForMelchizedekPriesthood: isMale && ageGroup === 'adult',
    eligibleForSeminary,
    eligibleForInstitute,
  };
}

export function resolvePersonLanguage(
  person?: Pick<GuidedEligiblePerson, 'gender' | 'ageGroup'>
): PersonLanguageProfile {
  const isFemale = person?.gender === 'F';
  const isMale = person?.gender === 'M';
  const isChild = person?.ageGroup === 'child';
  const isYouth = person?.ageGroup === 'youth';
  const isAdult = !isChild && !isYouth;

  const memberArticleNoun = isChild
    ? 'A criança'
    : isYouth
      ? isFemale
        ? 'A jovem'
        : isMale
          ? 'O jovem'
          : 'O jovem'
      : isFemale
        ? 'A irmã'
        : isMale
          ? 'O irmão'
          : 'O membro';

  const newMemberArticleNoun = isFemale ? 'A nova membra' : 'O novo membro';
  const friendTitle = isFemale ? 'Amiga da Igreja' : 'Amigo da Igreja';

  const ministeringTitle =
    isFemale && isAdult
      ? 'Duplas de Ministradoras e Ministradores'
      : isMale || isYouth || isChild
        ? 'Dupla de Ministradores'
        : 'Dupla de Ministração';

  const ministeringPhrase =
    isFemale && isAdult
      ? 'dupla de Ministradoras e uma dupla de Ministradores'
      : isMale || isYouth || isChild
        ? 'dupla de Ministradores'
        : 'dupla de ministração';

  const ministeringResponsibleLabel = isChild
    ? 'Resp.: Primária e Quórum de Élderes'
    : isYouth
      ? isFemale
        ? 'Resp.: Moças e Quórum de Élderes'
        : 'Resp.: Rapazes e Quórum de Élderes'
      : isFemale
        ? 'Resp.: Sociedade de Socorro e Quórum de Élderes'
        : isMale
          ? 'Resp.: Quórum de Élderes'
          : 'Resp.: Quórum de Élderes ou Sociedade de Socorro';

  const ministeringNamesPlaceholder =
    isFemale && isAdult
      ? 'Ex.: Irmãs Ana e Clara / Irmãos João e Pedro'
      : 'Ex.: Irmão João e Irmão Pedro';

  const youthPeerPhrase = isFemale
    ? 'uma moça da ala'
    : isMale
      ? 'um rapaz da ala'
      : 'um jovem da ala';

  const organizationLabel = isChild
    ? 'Primária'
    : isYouth
      ? isFemale
        ? 'Moças'
        : isMale
          ? 'Rapazes'
          : 'Rapazes e Moças'
      : isFemale
        ? 'Sociedade de Socorro'
        : isMale
          ? 'Quórum de Élderes'
          : 'Organização responsável';

  return {
    isFemale,
    isMale,
    isAdult,
    isYouth,
    isChild,
    memberArticleNoun,
    newMemberArticleNoun,
    friendTitle,
    ministeringTitle,
    ministeringPhrase,
    ministeringResponsibleLabel,
    ministeringNamesPlaceholder,
    youthPeerPhrase,
    organizationLabel,
  };
}

/**
 * Resolve o responsável organizacional correto conforme gênero, faixa etária e contexto doutrinário.
 * Evita atribuir Moças a rapazes, Quórum de Élderes a irmãs ou crianças, etc.
 */
export function resolveSuggestedResponsible(
  person: Pick<GuidedEligiblePerson, 'gender' | 'ageGroup'>,
  context: ResponsibleSuggestionContext = 'default'
): string {
  const isFemale = person.gender === 'F';
  const isMale = person.gender === 'M';

  if (context === 'missionaries') {
    return 'Missionários de Tempo Integral';
  }
  if (context === 'bishopric' || context === 'priesthood_aaronic') {
    return 'Bispado (Agendamento / Entrevista)';
  }
  if (context === 'priesthood_melchizedek') {
    return 'Presidência do Quórum de Élderes';
  }
  if (context === 'seminary') {
    return 'Liderança do Seminário';
  }
  if (context === 'institute') {
    return 'Representante do Instituto';
  }
  if (context === 'ministering' && isFemale && person.ageGroup !== 'youth' && person.ageGroup !== 'child') {
    return 'Sociedade de Socorro e Quórum de Élderes';
  }
  if (context === 'endowment') {
    if (isFemale) return 'Presidência da Sociedade de Socorro';
    if (isMale) return 'Presidência do Quórum de Élderes';
    return 'Líder de Missão da Ala';
  }
  if (person.ageGroup === 'child') {
    return 'Presidência da Primária';
  }
  if (person.ageGroup === 'youth') {
    if (isFemale) return 'Presidência das Moças';
    if (isMale) return 'Liderança dos Rapazes / Quórum do Sacerdócio Aarônico';
    return 'Líder de Missão da Ala';
  }
  if (isFemale) {
    return 'Presidência da Sociedade de Socorro';
  }
  if (isMale) {
    return 'Presidência do Quórum de Élderes';
  }
  return 'Líder de Missão da Ala';
}

/**
 * Mescla o progresso salvo do membro com o patch da reunião atual,
 * removendo da visualização e do cadastro qualquer campo marcado para limpeza ('' ou null).
 */
export function resolveEffectiveCovenantProgress(
  base?: MemberCovenantProgress,
  patch?: CovenantProgressPatch
): MemberCovenantProgress {
  const merged: Record<string, unknown> = { ...(base || {}) };
  if (patch) {
    for (const [k, v] of Object.entries(patch)) {
      if (v === '' || v === null || (Array.isArray(v) && v.length === 0)) {
        delete merged[k];
      } else if (v !== undefined) {
        merged[k] = v;
      }
    }
  }
  return merged as MemberCovenantProgress;
}

/**
 * Ordena pessoas colocando no topo quem possui ações "Não realizadas" pendentes,
 * seguido por demais pendências/prioridades da semana.
 */
export function sortEligiblePeopleByPriority<
  T extends Pick<
    GuidedEligiblePerson,
    | 'id'
    | 'fullName'
    | 'category'
    | 'monthsSinceBaptism'
    | 'friendInfo'
    | 'lastDiscussionSummary'
    | 'isFirst30Days'
    | 'recentSacramentWindow'
    | 'recentSacramentCount'
    | 'attendanceNotes'
    | 'eligibleForTempleBaptistry'
    | 'eligibleForAaronicPriesthood'
    | 'eligibleForMelchizedekPriesthood'
    | 'eligibleForSeminary'
    | 'eligibleForInstitute'
    | 'ageGroup'
    | 'covenantProgress'
  >
>(
  people: T[],
  pendingActionsByPerson: Record<string, MissionaryCoordinationAction[]> = {},
  effectiveProgressByPerson: Record<string, MemberCovenantProgress> = {}
): T[] {
  const getTier = (person: T): number => {
    const acts = pendingActionsByPerson[person.id] || [];
    if (acts.some(a => a.status === 'not_completed' || (a.status as string) === 'nao_realizada')) {
      return 3;
    }
    const openCount = acts.filter(a => a.status !== 'completed' && a.status !== 'cancelled').length;
    if (
      openCount > 0 ||
      isPersonWeeklyPriority(
        person as GuidedEligiblePerson,
        openCount,
        effectiveProgressByPerson[person.id] || person.covenantProgress
      )
    ) {
      return 2;
    }
    return 1;
  };

  return [...people].sort((a, b) => {
    const tierDiff = getTier(b) - getTier(a);
    if (tierDiff !== 0) return tierDiff;
    if (a.category === 'novo_membro' && b.category === 'novo_membro') {
      return (a.monthsSinceBaptism ?? 99) - (b.monthsSinceBaptism ?? 99);
    }
    return a.fullName.localeCompare(b.fullName, 'pt-BR');
  });
}

/**
 * Valores de conclusão das etapas realizadas apenas uma vez no Caminho do Convênio.
 * Após finalizadas em uma reunião, permanecem visíveis porém bloqueadas em reuniões futuras.
 * Etapas contínuas/renováveis (Recomendação do Templo, Ministração, Chamados, Seminário e Instituto)
 * nunca são bloqueadas aqui.
 */
export const ONE_TIME_MILESTONE_COMPLETED_VALUES: Record<OneTimeCovenantMilestoneKey, string> = {
  postBaptismLessonsStatus: 'concluidas',
  churchAccount: 'ativa',
  tithingOrientationStatus: 'orientado',
  familySearchAccount: 'conectada',
  ordinanceCardStatus: 'pronto',
  firstTempleTripStatus: 'realizada',
  endowmentStatus: 'investidura_realizada',
  aaronicPriesthoodStatus: 'ordenado',
  melchizedekPriesthoodStatus: 'ordenado_elder',
};

/**
 * Verifica se um marco persistente já foi concluído em reunião anterior e é de execução única.
 */
export function getOneTimeMilestoneLock(
  savedProgress: MemberCovenantProgress | undefined,
  field?: keyof MemberCovenantProgress
): {
  isLocked: boolean;
  completedValue?: string;
  completedDate?: string;
} {
  if (!field || !savedProgress) {
    return { isLocked: false };
  }
  const completedValue =
    ONE_TIME_MILESTONE_COMPLETED_VALUES[field as OneTimeCovenantMilestoneKey];
  if (!completedValue) {
    return { isLocked: false };
  }
  if (savedProgress[field] !== completedValue) {
    return { isLocked: false };
  }
  return {
    isLocked: true,
    completedValue,
    completedDate:
      savedProgress.milestoneCompletedAt?.[field as OneTimeCovenantMilestoneKey],
  };
}

/**
 * Hidrata o progresso persistente no Caminho do Convênio combinando dados salvos no membro
 * com informações já registradas na unidade (Sacerdócio Aarônico e chamados ativos) e datas históricas.
 */
export function hydrateMemberCovenantProgress(
  member: Pick<
    Member,
    'gender' | 'hasAaronicPriesthood' | 'aaronicPriesthoodDate' | 'covenantProgress'
  >,
  hasActiveCallings = false,
  historicalCompletedDates?: Partial<Record<OneTimeCovenantMilestoneKey, string>>
): MemberCovenantProgress {
  const progress: MemberCovenantProgress = {
    ...(member.covenantProgress || {}),
  };
  const completedAt: Partial<Record<OneTimeCovenantMilestoneKey, string>> = {
    ...(member.covenantProgress?.milestoneCompletedAt || {}),
  };

  if (member.gender === 'M' && member.hasAaronicPriesthood) {
    if (!progress.aaronicPriesthoodStatus) {
      progress.aaronicPriesthoodStatus = 'ordenado';
    }
    if (member.aaronicPriesthoodDate && !completedAt.aaronicPriesthoodStatus) {
      completedAt.aaronicPriesthoodStatus = member.aaronicPriesthoodDate;
    }
  }

  if (hasActiveCallings && !progress.callingProgressStatus) {
    progress.callingProgressStatus = 'chamado_ativo';
  }

  for (const [k, completedVal] of Object.entries(ONE_TIME_MILESTONE_COMPLETED_VALUES) as Array<
    [OneTimeCovenantMilestoneKey, string]
  >) {
    if (progress[k] === completedVal && !completedAt[k] && historicalCompletedDates?.[k]) {
      completedAt[k] = historicalCompletedDates[k];
    }
  }

  if (Object.keys(completedAt).length > 0) {
    progress.milestoneCompletedAt = completedAt;
  }

  return progress;
}

/**
 * Calcula quantos marcos aplicáveis no Caminho do Convênio já foram concluídos pelo recém-batizado.
 */
export function computeConvertMilestoneStats(
  person: Pick<
    GuidedEligiblePerson,
    | 'eligibleForTempleBaptistry'
    | 'eligibleForAaronicPriesthood'
    | 'eligibleForMelchizedekPriesthood'
    | 'eligibleForSeminary'
    | 'eligibleForInstitute'
    | 'monthsSinceBaptism'
    | 'ageGroup'
    | 'covenantProgress'
  >,
  progressOverride?: MemberCovenantProgress
): { completedCount: number; totalCount: number } {
  const p = progressOverride || person.covenantProgress || {};
  const checks: boolean[] = [
    p.ministeringStatus === 'em_contato',
    p.postBaptismLessonsStatus === 'concluidas',
    p.churchAccount === 'ativa',
    p.tithingOrientationStatus === 'orientado',
    p.familySearchAccount === 'conectada',
    p.callingProgressStatus === 'chamado_ativo' || p.callingProgressStatus === 'atribuicao_pontual',
  ];

  if (person.eligibleForTempleBaptistry !== false) {
    checks.push(
      p.templeRecommendStatus === 'emitida',
      p.ordinanceCardStatus === 'pronto',
      p.firstTempleTripStatus === 'realizada'
    );
  }

  if (person.eligibleForAaronicPriesthood) {
    checks.push(p.aaronicPriesthoodStatus === 'ordenado');
  }

  if (person.eligibleForMelchizedekPriesthood) {
    checks.push(p.melchizedekPriesthoodStatus === 'ordenado_elder');
  }

  if (person.eligibleForSeminary && p.seminaryStatus !== 'nao_se_aplica') {
    checks.push(p.seminaryStatus === 'frequentando');
  }

  if (person.eligibleForInstitute && p.instituteStatus !== 'nao_se_aplica') {
    checks.push(p.instituteStatus === 'frequentando');
  }

  if ((person.monthsSinceBaptism ?? 0) >= 12 && person.ageGroup === 'adult') {
    checks.push(p.endowmentStatus === 'investidura_realizada');
  }

  return {
    completedCount: checks.filter(Boolean).length,
    totalCount: checks.length,
  };
}

/**
 * Indica se a pessoa merece prioridade imediata nesta coordenação semanal (reunião de 15–30 min).
 */
export function isPersonWeeklyPriority(
  person: GuidedEligiblePerson,
  pendingActionsCount = 0,
  progressOverride?: MemberCovenantProgress
): boolean {
  if (pendingActionsCount > 0) return true;

  if (person.category === 'amigo') {
    return (
      Boolean(person.friendInfo?.targetBaptismDate) ||
      (Boolean(person.friendInfo?.beingTaughtByMissionaries) && !person.lastDiscussionSummary)
    );
  }

  if (person.category === 'novo_membro') {
    const stats = computeConvertMilestoneStats(person, progressOverride);
    const hasMissingSacramental =
      (person.recentSacramentWindow ?? 0) > 0 && (person.recentSacramentCount ?? 0) === 0;
    return Boolean(person.isFirst30Days && stats.completedCount < stats.totalCount) || hasMissingSacramental;
  }

  return Boolean(
    person.attendanceNotes?.includes('Retornou') || person.attendanceNotes?.includes('Queda')
  );
}
