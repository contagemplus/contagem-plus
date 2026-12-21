import type {
  CovenantProgressPatch,
  MemberCovenantProgress,
  MissionaryCoordinationAction,
  MissionaryGeneralTopics,
  MissionaryMeetingParticipant,
  MissionaryPersonDiscussion,
} from '../../types';
import { db } from '../../storage';
import { calculateMemberStatus, getNewMemberDurationText } from '../../analytics/member-status';
import { calculateAge, formatAge } from '../../utils';
import { computeRecentSacramentWindow } from './recent-attendance';
import {
  resolveEffectiveCovenantProgress,
  resolvePersonEligibility,
  resolvePersonLanguage,
} from './eligibility-and-priority';
import { formatBrazilianDate, parseMultiSelectAnswer } from './suggestions-and-dates';
import {
  formatCovenantMilestoneSummary,
  formatMissionaryActionStatusLabel,
  formatMissionaryQuestionLabel,
} from './formatting';
import type { WhatsAppActionRef, WhatsAppPersonMeta } from './types';


function mapAnswerValueToWhatsAppShort(
  questionKey: string,
  val: string,
  isFemale: boolean
): string | null {
  switch (questionKey) {
    case 'amizades': {
      switch (val) {
        case 'Vínculo forte com membros':
          return 'Vínculo forte na ala';
        case 'Amizades em desenvolvimento':
          return 'Amizades em desenvolvimento';
        case 'Precisa de acolhimento e amizades':
        case 'Precisa de apoio e acolhimento':
          return 'Precisa de acolhimento';
        case 'Designar família para acompanhar':
        case 'Designar família anfitriã':
          return 'Designar família para acompanhar';
        case 'Bem integrado e frequente':
        case 'Bem integrado e assíduo':
          return isFemale ? 'Bem integrada e frequente' : 'Bem integrado e frequente';
        case 'Fazendo amizades na ala':
          return 'Fazendo amizades';
        case 'Frequência dominical irregular':
          return 'Frequência irregular';
        default:
          return val;
      }
    }
    case 'presenca': {
      switch (val) {
        case 'Frequente na Sacramental':
          return 'Frequente';
        case 'Participa ocasionalmente':
          return 'Participa ocasionalmente';
        case 'Não tem comparecido':
          return 'Não tem comparecido';
        case 'Precisa de carona / transporte':
          return 'Precisa de carona';
        case 'Convidado para este domingo':
          return isFemale ? 'Convidada para domingo' : 'Convidado para domingo';
        default:
          return val;
      }
    }
    case 'licoes_membro': {
      switch (val) {
        case 'Membro sempre presente nas lições':
          return 'Membro presente nas lições';
        case 'Sem membro presente recentemente':
          return 'Sem membro nas lições';
        case 'Escalar membro para a próxima lição':
          return 'Membro na próxima lição';
        case 'Alinhar horário com os missionários':
          return 'Alinhar horário das lições';
        default:
          return val;
      }
    }
    case 'convites': {
      switch (val) {
        case 'Convidar para Reunião Sacramental':
          return 'Sacramental';
        case 'Convidar para atividade da ala':
        case 'Convidar para atividade social da ala':
          return 'Atividade da ala';
        case 'Almoço ou lanche no lar de membros':
          return 'Almoço/lanche no lar';
        case 'Convidado para Sacramental':
          return isFemale ? 'Convidada p/ Sacramental' : 'Convidado p/ Sacramental';
        case 'Convidado para atividade da ala':
        case 'Convidado para atividade social':
          return isFemale ? 'Convidada p/ atividade da ala' : 'Convidado p/ atividade da ala';
        case 'Apoiar estudo do Vem, e Segue-Me no lar':
          return 'Vem, e Segue-Me no lar';
        case 'Reuniu-se recentemente':
          return 'Reuniu-se recentemente';
        case 'Sem convite no momento':
          return null;
        default:
          return val;
      }
    }
    case 'batismo_preparacao': {
      switch (val) {
        case 'Preparando-se com data batismal':
          return 'Preparando com data batismal';
        case 'Progredindo nas lições':
          return 'Progredindo nas lições';
        case 'Superando dúvidas ou desafios':
          return 'Superando dúvidas/desafios';
        case 'Apenas visitando no momento':
          return 'Apenas visitando';
        default:
          return val;
      }
    }
    case 'acolhimento': {
      switch (val) {
        case 'Acolhido calorosamente':
          return isFemale ? 'Acolhida na ala' : 'Acolhido na ala';
        case 'Amizades ativas na ala':
          return 'Amizades ativas na ala';
        case 'Necessita de reaproximação com a ala':
          return 'Precisa de reaproximação';
        case 'Visita de amizade no lar':
          return 'Visita no lar';
        case 'Ouvir necessidades e interesses com carinho':
          return 'Ouvir necessidades com carinho';
        default:
          return val;
      }
    }
    case 'contato': {
      switch (val) {
        case 'Contato positivo e receptivo':
          return isFemale ? 'Receptiva' : 'Receptivo';
        case 'Aproximação gradual e respeitosa':
          return 'Aproximação gradual';
        case 'Aguardar momento oportuno':
          return 'Aguardar momento oportuno';
        case 'Apoio pontual em necessidade específica':
          return 'Apoio em necessidade específica';
        default:
          return val;
      }
    }
    case 'apoio_missionario': {
      switch (val) {
        case 'Visita conjunta com os missionários':
          return 'Visita conjunta';
        case 'Mensagem acolhedora com os élderes/sisters':
          return 'Mensagem acolhedora';
        case 'Apenas liderança local no momento':
          return null;
        default:
          return val;
      }
    }
    default:
      return val;
  }
}

function mapActionTopicToWhatsAppBucket(topicKey?: string): string | null {
  const k = (topicKey || '').trim().toLowerCase();
  switch (k) {
    case 'amizades':
    case 'integracao':
      return 'amizades';
    case 'acolhimento':
      return 'acolhimento';
    case 'participacao':
    case 'presenca':
      return 'presenca';
    case 'licoes':
    case 'licoes_membro':
      return 'licoes_membro';
    case 'licoes_pos_batismo':
      return 'postBaptismLessonsStatus';
    case 'convites':
    case 'nutricao_espiritual':
      return 'convites';
    case 'batismo_preparacao':
    case 'duvidas_desafios':
      return 'batismo_preparacao';
    case 'contato':
      return 'contato';
    case 'apoio_missionario':
    case 'visitas':
      return 'apoio_missionario';
    case 'ministracao':
    case 'ministradores':
      return 'ministeringStatus';
    case 'templo':
    case 'conta_igreja':
    case 'dizimo':
    case 'familysearch':
    case 'cartao_ordenanca':
    case 'recomendacao_templo':
    case 'first_temple_trip':
    case 'investidura':
      return 'thf';
    case 'sacerdocio':
    case 'sacerdocio_aaronico':
      return 'aaronicPriesthoodStatus';
    case 'sacerdocio_melquisedeque':
      return 'melchizedekPriesthoodStatus';
    case 'servico':
    case 'chamados':
      return 'callingProgressStatus';
    case 'seminario':
      return 'seminaryStatus';
    case 'instituto':
      return 'instituteStatus';
    default:
      return null;
  }
}

/**
 * Monta metadados leves dos membros de uma unidade (idade, tempo de membro, gênero e presença recente)
 * para uso ao copiar o resumo de WhatsApp em reuniões salvas.
 */
export function buildWhatsAppPeopleMetaForUnit(unitId: string): WhatsAppPersonMeta[] {
  const members = db.getMembers(unitId);
  let recentSacramentWindow = 0;
  let recentPresenceCount = new Map<string, number>();

  try {
    ({ recentSacramentWindow, recentPresenceCountByMember: recentPresenceCount } =
      computeRecentSacramentWindow(unitId, 4));
  } catch {
    // Segue sem janela sacramental se houver falha pontual
  }

  return members.map(m => {
    const elig = resolvePersonEligibility(m);
    const exactAge = calculateAge(m);
    const formattedAge = exactAge !== null ? formatAge(exactAge) : null;
    const ageText = formattedAge || (m.ageRange ? `${m.ageRange} anos` : undefined);
    const status = calculateMemberStatus(m);
    const category: 'amigo' | 'novo_membro' | 'retornando' =
      m.isFriendOfChurch || status === 'amigo_da_igreja'
        ? 'amigo'
        : status === 'novo_membro'
          ? 'novo_membro'
          : 'retornando';

    return {
      id: m.id,
      fullName: m.fullName,
      category,
      gender: m.gender,
      ageGroup: elig.ageGroup,
      ageText,
      durationText: category === 'novo_membro' ? getNewMemberDurationText(m) || undefined : undefined,
      ...(recentSacramentWindow > 0
        ? {
            recentSacramentCount: recentPresenceCount.get(m.id) || 0,
            recentSacramentWindow,
          }
        : {}),
      friendInfo: m.friendInfo,
    };
  });
}

/**
 * Gera resumo prático e conciso para WhatsApp contendo apenas os pontos abordados na reunião,
 * as designações combinadas (com responsável, sem prazos, sem dados de local/horário/participantes
 * e omitindo observações individuais privadas).
 */
export function buildGuidedMeetingWhatsAppSummary(params: {
  unitName: string;
  date: string;
  time?: string; // mantido opcional por compatibilidade, não exibido no texto
  presentCount?: number; // mantido opcional por compatibilidade, não exibido no texto
  discussions?: MissionaryPersonDiscussion[];
  eligiblePeople?: WhatsAppPersonMeta[];
  newActions: WhatsAppActionRef[];
  generalTopics?: MissionaryGeneralTopics;
  generalNotes?: string;
  wardCouncilDetail?: string;
  stakeSupportDetail?: string;
}): string {
  const formattedDate = formatBrazilianDate(params.date);

  const peopleById = new Map<string, WhatsAppPersonMeta>();
  const peopleByName = new Map<string, WhatsAppPersonMeta>();
  for (const p of params.eligiblePeople || []) {
    peopleById.set(p.id, p);
    peopleByName.set(p.fullName.trim().toLowerCase(), p);
  }

  type PersonEntry = {
    key: string;
    name: string;
    category: 'amigo' | 'novo_membro' | 'retornando';
    meta?: WhatsAppPersonMeta;
    disc?: MissionaryPersonDiscussion;
    actions: WhatsAppActionRef[];
  };

  const entriesMap = new Map<string, PersonEntry>();
  const ensureEntry = (
    id: string | undefined,
    name: string,
    fallbackCategory: 'amigo' | 'novo_membro' | 'retornando'
  ): PersonEntry => {
    const cleanName = name.trim();
    const meta =
      (id ? peopleById.get(id) : undefined) || peopleByName.get(cleanName.toLowerCase());
    const key = meta?.id || id || cleanName.toLowerCase();
    const existing = entriesMap.get(key);
    if (existing) return existing;
    const created: PersonEntry = {
      key,
      name: meta?.fullName || cleanName,
      category: meta?.category || fallbackCategory,
      meta,
      actions: [],
    };
    entriesMap.set(key, created);
    return created;
  };

  for (const disc of params.discussions || []) {
    const hasAnswers = Object.values(disc.answers || {}).some(v => Boolean(v && v.trim()));
    const hasPatch = Boolean(
      disc.covenantProgressPatch &&
        Object.entries(disc.covenantProgressPatch).some(([, v]) => {
          if (Array.isArray(v)) return v.length > 0;
          return v !== undefined && v !== null && String(v).trim() !== '';
        })
    );
    const hasFriendUpdates = Boolean(
      disc.friendUpdates &&
        (disc.friendUpdates.beingTaughtByMissionaries !== undefined ||
          disc.friendUpdates.targetBaptismDate !== undefined)
    );
    if (!hasAnswers && !hasPatch && !hasFriendUpdates) continue;

    const entry = ensureEntry(disc.personId, disc.personName, disc.category);
    entry.disc = disc;
  }

  const standalonePersonActions: WhatsAppActionRef[] = [];
  const generalActions: WhatsAppActionRef[] = [];

  for (const act of params.newActions) {
    if (act.relatedCategory === 'geral' || (!act.relatedPersonId && !act.relatedPersonName?.trim())) {
      generalActions.push(act);
      continue;
    }

    const matchedById = act.relatedPersonId
      ? entriesMap.get(act.relatedPersonId) || peopleById.get(act.relatedPersonId)
      : undefined;
    const matchedByName = act.relatedPersonName
      ? peopleByName.get(act.relatedPersonName.trim().toLowerCase()) ||
        Array.from(entriesMap.values()).find(
          e => e.name.trim().toLowerCase() === act.relatedPersonName!.trim().toLowerCase()
        )
      : undefined;

    const resolvedCategory =
      (matchedById && 'category' in matchedById ? matchedById.category : undefined) ||
      (matchedByName && 'category' in matchedByName ? matchedByName.category : undefined) ||
      act.relatedCategory;

    if (resolvedCategory) {
      const entry = ensureEntry(
        act.relatedPersonId,
        act.relatedPersonName || (matchedById && 'name' in matchedById ? matchedById.name : matchedById?.fullName) || 'Membro',
        resolvedCategory
      );
      entry.actions.push(act);
    } else if (act.relatedPersonName?.trim()) {
      standalonePersonActions.push(act);
    } else {
      generalActions.push(act);
    }
  }

  const formatPersonBlock = (entry: PersonEntry): string[] => {
    const meta = entry.meta;
    const disc = entry.disc;
    const isFemale = meta?.gender === 'F';
    const lang = resolvePersonLanguage(
      meta ? { gender: meta.gender, ageGroup: meta.ageGroup } : undefined
    );

    const headerMetaParts: string[] = [];
    if (entry.category === 'novo_membro' && meta?.durationText?.trim()) {
      headerMetaParts.push(meta.durationText.trim());
    }
    if (meta?.ageText?.trim()) {
      headerMetaParts.push(meta.ageText.trim());
    }
    const headerSuffix = headerMetaParts.length > 0 ? ` — ${headerMetaParts.join(' · ')}` : '';

    type BulletLine = { bucket?: string; label?: string; text: string; whoList: string[] };
    const bullets: BulletLine[] = [];

    // Contexto rápido para Amigos da Igreja abordados na reunião
    if (entry.category === 'amigo') {
      if (meta?.recentSacramentWindow && meta.recentSacramentWindow > 0) {
        bullets.push({
          text: `Sacramental: ${meta.recentSacramentCount ?? 0}/${meta.recentSacramentWindow}`,
          whoList: [],
        });
      }
      const effectiveTaught =
        disc?.friendUpdates?.beingTaughtByMissionaries ?? meta?.friendInfo?.beingTaughtByMissionaries;
      if (effectiveTaught) {
        bullets.push({
          text: isFemale ? 'Sendo ensinada pelos missionários' : 'Sendo ensinado pelos missionários',
          whoList: [],
        });
      }
      const effectiveBaptismDate =
        disc?.friendUpdates?.targetBaptismDate !== undefined
          ? disc.friendUpdates.targetBaptismDate
          : meta?.friendInfo?.targetBaptismDate;
      if (effectiveBaptismDate && effectiveBaptismDate.trim()) {
        bullets.push({
          text: `Meta batismal: ${formatBrazilianDate(effectiveBaptismDate.trim())}`,
          whoList: [],
        });
      }
    }

    // Respostas marcadas na reunião atual
    const answerOrder: Array<{ key: string; label: string }> = [
      { key: 'amizades', label: entry.category === 'novo_membro' ? 'Amizade' : 'Amizades' },
      { key: 'acolhimento', label: 'Acolhimento' },
      { key: 'presenca', label: 'Reuniões' },
      { key: 'licoes_membro', label: 'Ensino' },
      { key: 'convites', label: 'Convites' },
      { key: 'contato', label: 'Contato' },
      { key: 'apoio_missionario', label: 'Missionários' },
      { key: 'batismo_preparacao', label: 'Batismo' },
    ];

    for (const def of answerOrder) {
      const raw = disc?.answers?.[def.key];
      if (!raw || !raw.trim()) continue;
      const parts = parseMultiSelectAnswer(raw)
        .map(v => mapAnswerValueToWhatsAppShort(def.key, v, isFemale))
        .filter((v): v is string => Boolean(v));
      if (parts.length > 0) {
        bullets.push({
          bucket: def.key,
          label: def.label,
          text: `${def.label}: ${parts.join(', ')}`,
          whoList: [],
        });
      }
    }

    // Marcos alterados/marcados nesta reunião (apenas covenantProgressPatch não vazios)
    const patch = disc?.covenantProgressPatch;
    if (patch) {
      if (patch.ministeringStatus && typeof patch.ministeringStatus === 'string') {
        const minLabel = meta?.gender ? lang.ministeringTitle.replace(/^Duplas? de /, '') : 'Ministração';
        const namesSuffix =
          typeof patch.ministeringNames === 'string' && patch.ministeringNames.trim()
            ? ` — ${patch.ministeringNames.trim()}`
            : '';
        const statusPhrase =
          patch.ministeringStatus === 'sem_dupla'
            ? 'Sem dupla designada'
            : patch.ministeringStatus === 'designada_sem_contato'
              ? 'Dupla designada'
              : 'Dupla em contato';
        bullets.push({
          bucket: 'ministeringStatus',
          label: minLabel,
          text: `${minLabel}: ${statusPhrase}${namesSuffix}`,
          whoList: [],
        });
      }

      if (patch.postBaptismLessonsStatus && typeof patch.postBaptismLessonsStatus === 'string') {
        const phrase =
          patch.postBaptismLessonsStatus === 'concluidas'
            ? '4 lições pós-batismo concluídas'
            : patch.postBaptismLessonsStatus === 'em_andamento'
              ? 'Lições pós-batismo em andamento'
              : 'Iniciar 4 lições pós-batismo';
        bullets.push({
          bucket: 'postBaptismLessonsStatus',
          label: 'Ensino',
          text: `Ensino: ${phrase}`,
          whoList: [],
        });
      }

      // Agrupa itens de Conta da Igreja, Dízimo, FamilySearch e Templo na mesma linha compacta
      const thfParts: string[] = [];
      if (patch.churchAccount && typeof patch.churchAccount === 'string') {
        thfParts.push(
          patch.churchAccount === 'ativa'
            ? 'Conta da Igreja ativa'
            : patch.churchAccount === 'aguardando_nrm'
              ? 'Aguardando NRM'
              : 'Criar Conta da Igreja'
        );
      }
      if (patch.tithingOrientationStatus && typeof patch.tithingOrientationStatus === 'string') {
        thfParts.push(
          patch.tithingOrientationStatus === 'orientado'
            ? isFemale
              ? 'Orientada sobre dízimo'
              : 'Orientado sobre dízimo'
            : patch.tithingOrientationStatus === 'orientacao_agendada'
              ? 'Orientação do dízimo agendada'
              : 'Orientar sobre dízimo'
        );
      }
      if (patch.familySearchAccount && typeof patch.familySearchAccount === 'string') {
        thfParts.push(
          patch.familySearchAccount === 'conectada'
            ? 'FamilySearch conectado'
            : patch.familySearchAccount === 'apoio_agendado'
              ? 'Apoio FamilySearch agendado'
              : 'Criar FamilySearch'
        );
      }
      if (patch.templeRecommendStatus && typeof patch.templeRecommendStatus === 'string') {
        thfParts.push(
          patch.templeRecommendStatus === 'emitida'
            ? 'Recomendação ativa'
            : patch.templeRecommendStatus === 'entrevista_agendada'
              ? 'Recomendação com entrevista agendada'
              : 'Recomendação (aguardando entrevista)'
        );
      }
      if (patch.ordinanceCardStatus && typeof patch.ordinanceCardStatus === 'string') {
        thfParts.push(
          patch.ordinanceCardStatus === 'pronto' ? 'Cartão emitido' : 'Cartão em preparação'
        );
      }
      if (patch.firstTempleTripStatus && typeof patch.firstTempleTripStatus === 'string') {
        thfParts.push(
          patch.firstTempleTripStatus === 'realizada'
            ? '1ª ida ao templo realizada'
            : patch.firstTempleTripStatus === 'agendada'
              ? '1ª ida ao templo marcada'
              : 'Planejar 1ª ida ao templo'
        );
      }
      if (patch.endowmentStatus && typeof patch.endowmentStatus === 'string') {
        thfParts.push(
          patch.endowmentStatus === 'investidura_realizada'
            ? 'Investidura realizada'
            : patch.endowmentStatus === 'entrevista_encaminhada'
              ? 'Entrevista p/ investidura encaminhada'
              : patch.endowmentStatus === 'em_curso'
                ? 'Curso do templo em andamento'
                : 'Convidar p/ curso do templo'
        );
      }
      if (thfParts.length > 0) {
        bullets.push({
          bucket: 'thf',
          label: 'THF',
          text: `THF: ${thfParts.join(', ')}`,
          whoList: [],
        });
      }

      if (patch.aaronicPriesthoodStatus && typeof patch.aaronicPriesthoodStatus === 'string') {
        const phrase =
          patch.aaronicPriesthoodStatus === 'ordenado'
            ? 'Ordenado'
            : patch.aaronicPriesthoodStatus === 'entrevistado'
              ? 'Aguardando ordenação'
              : patch.aaronicPriesthoodStatus === 'entrevista_agendada'
                ? 'Entrevista agendada'
                : 'Aguardando entrevista';
        bullets.push({
          bucket: 'aaronicPriesthoodStatus',
          label: 'Sacerdócio Aarônico',
          text: `Sacerdócio Aarônico: ${phrase}`,
          whoList: [],
        });
      }

      if (patch.melchizedekPriesthoodStatus && typeof patch.melchizedekPriesthoodStatus === 'string') {
        const phrase =
          patch.melchizedekPriesthoodStatus === 'ordenado_elder'
            ? 'Ordenado Élder'
            : patch.melchizedekPriesthoodStatus === 'entrevistado_bispo'
              ? 'Encaminhado à Estaca'
              : patch.melchizedekPriesthoodStatus === 'em_preparacao'
                ? 'Em preparação'
                : 'Aguardar Aarônico';
        bullets.push({
          bucket: 'melchizedekPriesthoodStatus',
          label: 'Sacerdócio de Melquisedeque',
          text: `Sacerdócio de Melquisedeque: ${phrase}`,
          whoList: [],
        });
      }

      if (patch.callingProgressStatus && typeof patch.callingProgressStatus === 'string') {
        const detailSuffix =
          patch.callingProgressStatus === 'atribuicao_pontual' &&
          typeof patch.callingAssignmentDetail === 'string' &&
          patch.callingAssignmentDetail.trim()
            ? ` (${patch.callingAssignmentDetail.trim()})`
            : '';
        const phrase =
          patch.callingProgressStatus === 'chamado_ativo'
            ? 'Chamado ativo'
            : patch.callingProgressStatus === 'atribuicao_pontual'
              ? `Designação oferecida${detailSuffix}`
              : patch.callingProgressStatus === 'sugerir_bispado'
                ? 'Sugerir ao bispado'
                : 'Aguardar momento oportuno';
        bullets.push({
          bucket: 'callingProgressStatus',
          label: 'Chamado',
          text: `Chamado: ${phrase}`,
          whoList: [],
        });
      }

      if (
        patch.seminaryStatus &&
        typeof patch.seminaryStatus === 'string' &&
        patch.seminaryStatus !== 'nao_se_aplica'
      ) {
        const phrase =
          patch.seminaryStatus === 'frequentando'
            ? 'Frequentando'
            : patch.seminaryStatus === 'matriculado_aguardando'
              ? isFemale
                ? 'Matriculada'
                : 'Matriculado'
              : 'Convidar';
        bullets.push({
          bucket: 'seminaryStatus',
          label: 'Seminário',
          text: `Seminário: ${phrase}`,
          whoList: [],
        });
      }

      if (
        patch.instituteStatus &&
        typeof patch.instituteStatus === 'string' &&
        patch.instituteStatus !== 'nao_se_aplica'
      ) {
        const phrase =
          patch.instituteStatus === 'frequentando'
            ? 'Frequentando'
            : patch.instituteStatus === 'inscrito'
              ? isFemale
                ? 'Inscrita'
                : 'Inscrito'
              : 'Convidar';
        bullets.push({
          bucket: 'instituteStatus',
          label: 'Instituto',
          text: `Instituto: ${phrase}`,
          whoList: [],
        });
      }

      if (Array.isArray(patch.wardFriends) && patch.wardFriends.length > 0) {
        const names = patch.wardFriends.map(f => f?.name?.trim()).filter(Boolean);
        if (names.length > 0) {
          bullets.push({
            text: `Amizade na Igreja: ${names.join(', ')}`,
            whoList: [],
          });
        }
      }
    }

    // Mescla responsáveis das designações com a linha correspondente ou adiciona bala própria
    const extraActionLines: string[] = [];
    for (const act of entry.actions) {
      const bucket = mapActionTopicToWhatsAppBucket(act.topicKey);
      const matchedBullet = bucket ? bullets.find(b => b.bucket === bucket) : undefined;
      const cleanWho = (act.who || '').trim();
      if (matchedBullet) {
        if (cleanWho && !matchedBullet.text.includes(cleanWho) && !matchedBullet.whoList.includes(cleanWho)) {
          matchedBullet.whoList.push(cleanWho);
        }
      } else {
        extraActionLines.push(`• ${act.what}${cleanWho ? ` — ${cleanWho}` : ''}`);
      }
    }

    const renderedBullets = bullets.map(b => {
      const whoSuffix = b.whoList.length > 0 ? ` — ${b.whoList.join(', ')}` : '';
      return `• ${b.text}${whoSuffix}`;
    });
    const bodyLines = [...renderedBullets, ...extraActionLines];

    if (bodyLines.length === 0) return [];
    return [`*${entry.name}*${headerSuffix}`, ...bodyLines];
  };

  const lines: string[] = [`*COORDENAÇÃO MISSIONÁRIA — ${params.unitName} · ${formattedDate}*`];

  const categories: Array<{ key: 'amigo' | 'novo_membro' | 'retornando'; title: string }> = [
    { key: 'amigo', title: '*AMIGOS DA IGREJA*' },
    { key: 'novo_membro', title: '*RECÉM-CONVERSOS*' },
    { key: 'retornando', title: '*MEMBROS RETORNANDO*' },
  ];

  for (const cat of categories) {
    const blocks: string[][] = [];
    for (const entry of entriesMap.values()) {
      if (entry.category !== cat.key) continue;
      const block = formatPersonBlock(entry);
      if (block.length > 0) {
        blocks.push(block);
      }
    }
    if (blocks.length > 0) {
      lines.push('');
      lines.push(cat.title);
      blocks.forEach((blk, idx) => {
        if (idx > 0) lines.push('');
        lines.push(...blk);
      });
    }
  }

  if (standalonePersonActions.length > 0) {
    lines.push('');
    lines.push('*DESIGNAÇÕES*');
    for (const act of standalonePersonActions) {
      lines.push(
        `• *${act.relatedPersonName}:* ${act.what}${act.who?.trim() ? ` — ${act.who.trim()}` : ''}`
      );
    }
  }

  // Alinhamentos (somente itens marcados como 'sim' na Etapa 6 + designações gerais)
  const alignments: string[] = [];
  const gt = params.generalTopics || {};
  if (gt.visitingOpportunities === 'sim') {
    alignments.push(
      `*Visitação e Convites* — ${gt.visitingOpportunitiesDetail?.trim() || 'Oportunidades identificadas'}`
    );
  }
  if (gt.youthInvolvement === 'sim') {
    alignments.push(
      `*Participação dos Jovens* — ${gt.youthInvolvementDetail?.trim() || 'Ações planejadas com os jovens'}`
    );
  }
  const resolvedWardCouncil =
    gt.wardCouncilMatters === 'sim'
      ? gt.wardCouncilMattersDetail?.trim() || 'Pauta encaminhada ao Conselho da Ala'
      : params.wardCouncilDetail?.trim();
  if (resolvedWardCouncil) {
    alignments.push(`*Conselho da Ala* — ${resolvedWardCouncil}`);
  }
  const resolvedStakeSupport =
    gt.stakeSupportNeeded === 'sim'
      ? gt.stakeSupportNeededDetail?.trim() || 'Apoio solicitado à Estaca'
      : params.stakeSupportDetail?.trim();
  if (resolvedStakeSupport) {
    alignments.push(`*Apoio da Estaca* — ${resolvedStakeSupport}`);
  }
  if (gt.fiveNamesInitiative === 'em_andamento') {
    alignments.push('*Iniciativa dos 5 Nomes* — Em andamento para visitação');
  }
  for (const act of generalActions) {
    alignments.push(`• ${act.what}${act.who?.trim() ? ` — ${act.who.trim()}` : ''}`);
  }

  if (alignments.length > 0) {
    lines.push('');
    lines.push('*ALINHAMENTOS*');
    lines.push(...alignments);
  }

  if (params.generalNotes?.trim()) {
    lines.push('');
    lines.push('*ANOTAÇÕES GERAIS*');
    lines.push(params.generalNotes.trim());
  }

  if (lines.length === 1) {
    lines.push('');
    lines.push('Nenhuma pauta ou designação registrada nesta reunião.');
  }

  return lines.join('\n');
}

