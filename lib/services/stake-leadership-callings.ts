import { UnitCalling, Member, UserAccount } from '../types';
import { db } from '../storage';
import { CONTAGEM_STAKE_ID } from './stakes';
import { CallingTemplateItem } from './callings';
import { ensureDefaultLeaderAccounts } from './account-management';

/**
 * Catálogo canônico de chamados da Estaca.
 * Chamados com isCustom = true correspondem aos marcados como (chamado personalizado)
 * e são os únicos que os líderes da Estaca podem excluir além dos criados manualmente.
 */
export const OFFICIAL_STAKE_CALLING_TEMPLATES: CallingTemplateItem[] = [
  // 1. Patriarca
  { topic: 'Patriarca', title: 'Patriarca' },

  // 2. Sociedade de Socorro
  { topic: 'Sociedade de Socorro', title: 'Presidente' },
  { topic: 'Sociedade de Socorro', title: 'Primeira Conselheira' },
  { topic: 'Sociedade de Socorro', title: 'Segunda Conselheira' },
  { topic: 'Sociedade de Socorro', subtopic: 'Secretárias', title: 'Secretária' },
  { topic: 'Sociedade de Socorro', subtopic: 'Secretárias', title: 'Secretária Adjunta', isCustom: true },
  { topic: 'Sociedade de Socorro', subtopic: 'Serviço', title: 'Especialista de Armazenamento', isCustom: true },
  { topic: 'Sociedade de Socorro', subtopic: 'Serviço', title: 'Líder de Atividades', isCustom: true },

  // 3. Rapazes da Estaca
  { topic: 'Rapazes da Estaca', title: 'Presidente' },
  { topic: 'Rapazes da Estaca', title: 'Primeiro Conselheiro' },
  { topic: 'Rapazes da Estaca', title: 'Segundo Conselheiro' },
  { topic: 'Rapazes da Estaca', subtopic: 'Secretários', title: 'Secretário' },
  { topic: 'Rapazes da Estaca', subtopic: 'Secretários', title: 'Secretário Adjunto', isCustom: true },

  // 4. Moças da Estaca
  { topic: 'Moças da Estaca', title: 'Presidente' },
  { topic: 'Moças da Estaca', title: 'Primeira Conselheira' },
  { topic: 'Moças da Estaca', title: 'Segunda Conselheira' },
  { topic: 'Moças da Estaca', title: 'Secretária' },
  { topic: 'Moças da Estaca', title: 'Secretária', isCustom: true },

  // 5. Escola Dominical
  { topic: 'Escola Dominical', title: 'Coordenadora de Ensino', isCustom: true },

  // 6. Primária da Estaca
  { topic: 'Primária da Estaca', title: 'Presidente' },
  { topic: 'Primária da Estaca', title: 'Primeira Conselheira' },
  { topic: 'Primária da Estaca', title: 'Segunda Conselheira' },
  { topic: 'Primária da Estaca', title: 'Secretária' },
  { topic: 'Primária da Estaca', title: 'Líder de Música' },

  // 7. Jovens Adultos Solteiros
  { topic: 'Jovens Adultos Solteiros', title: 'Consultor dos Jovens Adultos Solteiros' },
  { topic: 'Jovens Adultos Solteiros', title: 'Líder do Comitê' },
  { topic: 'Jovens Adultos Solteiros', title: 'Líder do Comitê' },

  // 8. Templo e História da Família
  { topic: 'Templo e História da Família', title: 'Consultor de Templo e História da Família' },
  { topic: 'Templo e História da Família', title: 'Consultor de Templo e História da Família' },

  // 9. Auditoria
  { topic: 'Auditoria', title: 'Encarregado do Comitê de Auditoria' },
  { topic: 'Auditoria', title: 'Auditor' },

  // 10. Comunicação da Igreja
  { topic: 'Comunicação da Igreja', title: 'Diretor de Comunicação' },
  { topic: 'Comunicação da Igreja', title: 'Especialista de Comunicações' },
  { topic: 'Comunicação da Igreja', title: 'Diretor assistente de comunicação' },
  { topic: 'Comunicação da Igreja', title: 'Especialista da comunidade', isCustom: true },
  { topic: 'Comunicação da Igreja', title: 'Especialista como fotógrafo/videógrafo', isCustom: true },
  { topic: 'Comunicação da Igreja', title: 'Especialista de relações governamentais', isCustom: true },
  { topic: 'Comunicação da Igreja', title: 'Especialista de contato militar', isCustom: true },

  // 11. História
  { topic: 'História', title: 'Especialista em História' },

  // 12. Música
  { topic: 'Música', title: 'Coordenador de música' },
  { topic: 'Música', title: 'Especialista de Música' },
  { topic: 'Música', title: 'Pianista', isCustom: true },

  // 13. Para o Vigor da Juventude
  { topic: 'Para o Vigor da Juventude', title: 'Representante do FSY' },

  // 14. Seminário e Instituto
  { topic: 'Seminário e Instituto', title: 'Professor do Instituto' },
  { topic: 'Seminário e Instituto', title: 'Supervisor do Seminário' },
  { topic: 'Seminário e Instituto', title: 'Professor do Seminário' },

  // 15. Atividades e Esportes
  { topic: 'Atividades e Esportes', title: 'Especialista de Atividades e Esportes' },

  // 16. Bem-Estar e Autossuficiência
  { topic: 'Bem-Estar e Autossuficiência', title: 'Especialista de Bem-Estar e Autossuficiência' },

  // 17. Instalações
  { topic: 'Instalações', title: 'Representante de Propriedades e Instalações' },

  // 18. Início do Serviço Militar
  { topic: 'Início do Serviço Militar', title: 'Especialista de Início do Serviço Militar' },

  // 19. Tecnologia
  { topic: 'Tecnologia', title: 'Especialista de Tecnologia' },

  // 20. Chamados Adicionais
  { topic: 'Chamados Adicionais', title: 'Chamado Personalizado', isCustom: true },
];

export const STAKE_ORGANIZATION_ICONS: Record<string, string> = {
  'Presidência da Estaca': 'shield',
  'Sumo Conselho': 'supervisor_account',
  'Patriarca': 'military_tech',
  'Sociedade de Socorro': 'volunteer_activism',
  'Rapazes da Estaca': 'diversity_3',
  'Moças da Estaca': 'diversity_1',
  'Escola Dominical': 'menu_book',
  'Primária da Estaca': 'child_care',
  'Jovens Adultos Solteiros': 'school',
  'Templo e História da Família': 'account_balance',
  'Auditoria': 'verified_user',
  'Comunicação da Igreja': 'campaign',
  'História': 'history_edu',
  'Música': 'music_note',
  'Para o Vigor da Juventude': 'emoji_events',
  'Seminário e Instituto': 'school',
  'Atividades e Esportes': 'sports_soccer',
  'Bem-Estar e Autossuficiência': 'health_and_safety',
  'Instalações': 'domain',
  'Início do Serviço Militar': 'shield',
  'Tecnologia': 'devices',
  'Chamados Adicionais': 'star',
};

export function getStakeOrganizationIcon(topic: string): string {
  return STAKE_ORGANIZATION_ICONS[topic] || 'groups';
}

export interface StakeCallingSubgroup {
  subtopic: string;
  callings: UnitCalling[];
}

export interface StakeCallingGroupHierarchical {
  topic: string;
  isGestaoTopic?: boolean;
  directCallings: UnitCalling[];
  subgroups: StakeCallingSubgroup[];
  totalCallings: number;
  assignedCallings: number;
  vacantCallings: number;
}

/**
 * Cria a lista inicial padrão de chamados para a Estaca.
 */
export function seedDefaultStakeCallings(stakeId: string = CONTAGEM_STAKE_ID): UnitCalling[] {
  const now = new Date().toISOString();
  let indexCounter = 0;

  return OFFICIAL_STAKE_CALLING_TEMPLATES.map((tpl) => {
    indexCounter++;
    return {
      id: `sc_${stakeId}_${indexCounter}_${Date.now() + indexCounter}`,
      unitId: stakeId,
      organization: tpl.topic,
      subtopic: tpl.subtopic,
      title: tpl.title,
      order: indexCounter,
      isCustom: tpl.isCustom ?? false,
      createdAt: now,
      updatedAt: now,
    };
  });
}

/**
 * Obtém os líderes da Presidência da Estaca e Sumo Conselho diretamente da página de Gestão (contas de usuário).
 */
export function getGestaoPresidencyAndCouncil(stakeId: string = CONTAGEM_STAKE_ID): {
  presidencyGroup: StakeCallingGroupHierarchical;
  highCouncilGroup: StakeCallingGroupHierarchical;
} {
  ensureDefaultLeaderAccounts();
  const allAccounts = db.getUserAccounts().filter(
    (a) => a.accessArea === 'estaca' && (!a.stakeId || a.stakeId === stakeId) && a.status !== 'inactive'
  );

  const units = db.getUnits();
  const unitMap = new Map<string, string>();
  for (const u of units) {
    unitMap.set(u.id, u.name);
  }

  // 1. PRESIDÊNCIA DA ESTACA
  // Procura Presidente, Primeiro Conselheiro, Segundo Conselheiro
  const findAccountByTitle = (titlePredicate: (title: string) => boolean) => {
    return allAccounts.find((a) => titlePredicate(a.callingTitle?.trim().toLowerCase() || ''));
  };

  const presidentAcc = findAccountByTitle(
    (t) => t.includes('presidente da estaca') || (t.includes('presidente') && !t.includes('conselheiro'))
  );
  const firstCounselorAcc = findAccountByTitle(
    (t) => t.includes('primeiro conselheiro') || t.includes('1º conselheiro') || t.includes('1o conselheiro')
  );
  const secondCounselorAcc = findAccountByTitle(
    (t) => t.includes('segundo conselheiro') || t.includes('2º conselheiro') || t.includes('2o conselheiro')
  );

  // Secretários
  const secretaryAccounts = allAccounts.filter((a) => {
    const t = a.callingTitle?.trim().toLowerCase() || '';
    return t.includes('secret') && !t.includes('sumo') && !t.includes('bispo');
  });

  const presidencyDirectCallings: UnitCalling[] = [
    {
      id: presidentAcc ? `gestao_${presidentAcc.id}` : `gestao_pres_estaca_placeholder`,
      unitId: stakeId,
      organization: 'Presidência da Estaca',
      title: 'Presidente da Estaca',
      memberId: presidentAcc?.memberId,
      memberName: presidentAcc?.memberName,
      memberUnitId: presidentAcc?.memberUnitId,
      memberUnitName: presidentAcc ? (presidentAcc.memberUnitName || (presidentAcc.memberUnitId ? unitMap.get(presidentAcc.memberUnitId) : undefined)) : undefined,
      dateAssigned: presidentAcc?.supportDate,
      order: 1,
      isCustom: false,
      createdAt: presidentAcc?.createdAt || new Date().toISOString(),
      updatedAt: presidentAcc?.updatedAt || new Date().toISOString(),
    },
    {
      id: firstCounselorAcc ? `gestao_${firstCounselorAcc.id}` : `gestao_1cons_placeholder`,
      unitId: stakeId,
      organization: 'Presidência da Estaca',
      title: 'Primeiro Conselheiro',
      memberId: firstCounselorAcc?.memberId,
      memberName: firstCounselorAcc?.memberName,
      memberUnitId: firstCounselorAcc?.memberUnitId,
      memberUnitName: firstCounselorAcc ? (firstCounselorAcc.memberUnitName || (firstCounselorAcc.memberUnitId ? unitMap.get(firstCounselorAcc.memberUnitId) : undefined)) : undefined,
      dateAssigned: firstCounselorAcc?.supportDate,
      order: 2,
      isCustom: false,
      createdAt: firstCounselorAcc?.createdAt || new Date().toISOString(),
      updatedAt: firstCounselorAcc?.updatedAt || new Date().toISOString(),
    },
    {
      id: secondCounselorAcc ? `gestao_${secondCounselorAcc.id}` : `gestao_2cons_placeholder`,
      unitId: stakeId,
      organization: 'Presidência da Estaca',
      title: 'Segundo Conselheiro',
      memberId: secondCounselorAcc?.memberId,
      memberName: secondCounselorAcc?.memberName,
      memberUnitId: secondCounselorAcc?.memberUnitId,
      memberUnitName: secondCounselorAcc ? (secondCounselorAcc.memberUnitName || (secondCounselorAcc.memberUnitId ? unitMap.get(secondCounselorAcc.memberUnitId) : undefined)) : undefined,
      dateAssigned: secondCounselorAcc?.supportDate,
      order: 3,
      isCustom: false,
      createdAt: secondCounselorAcc?.createdAt || new Date().toISOString(),
      updatedAt: secondCounselorAcc?.updatedAt || new Date().toISOString(),
    },
  ];

  const secretaryCallings: UnitCalling[] = [];
  if (secretaryAccounts.length > 0) {
    secretaryAccounts.forEach((acc, i) => {
      secretaryCallings.push({
        id: `gestao_${acc.id}`,
        unitId: stakeId,
        organization: 'Presidência da Estaca',
        subtopic: 'Secretários',
        title: acc.callingTitle || 'Secretário da Estaca',
        memberId: acc.memberId,
        memberName: acc.memberName,
        memberUnitId: acc.memberUnitId,
        memberUnitName: acc.memberUnitName || (acc.memberUnitId ? unitMap.get(acc.memberUnitId) : undefined),
        dateAssigned: acc.supportDate,
        order: 10 + i,
        isCustom: false,
        createdAt: acc.createdAt,
        updatedAt: acc.updatedAt,
      });
    });
  } else {
    secretaryCallings.push({
      id: 'gestao_sec_placeholder',
      unitId: stakeId,
      organization: 'Presidência da Estaca',
      subtopic: 'Secretários',
      title: 'Secretário da Estaca',
      order: 10,
      isCustom: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  }

  const presidencyTotal = presidencyDirectCallings.length + secretaryCallings.length;
  const presidencyAssigned =
    presidencyDirectCallings.filter((c) => Boolean(c.memberName?.trim())).length +
    secretaryCallings.filter((c) => Boolean(c.memberName?.trim())).length;

  const presidencyGroup: StakeCallingGroupHierarchical = {
    topic: 'Presidência da Estaca',
    isGestaoTopic: true,
    directCallings: presidencyDirectCallings,
    subgroups: [
      {
        subtopic: 'Secretários',
        callings: secretaryCallings,
      },
    ],
    totalCallings: presidencyTotal,
    assignedCallings: presidencyAssigned,
    vacantCallings: presidencyTotal - presidencyAssigned,
  };

  // 2. SUMO CONSELHO
  // Puxa contas com chamado 'Sumo Conselheiro'
  const highCouncilAccounts = allAccounts.filter((a) => {
    const t = a.callingTitle?.trim().toLowerCase() || '';
    return t === 'sumo conselheiro' || t.includes('sumo conselho');
  });

  // São 12 cargos de Sumo Conselheiro na Igreja
  const TOTAL_HIGH_COUNCIL_SLOTS = 12;
  const highCouncilCallings: UnitCalling[] = [];

  for (let slot = 0; slot < TOTAL_HIGH_COUNCIL_SLOTS; slot++) {
    const acc = highCouncilAccounts[slot];
    if (acc) {
      // Serializa as responsabilidades (ex: VA1, RT4, Obra Missionária)
      const resps = acc.highCouncilDetails?.responsibilities || [];
      const respString = resps.join(', ');

      highCouncilCallings.push({
        id: `gestao_${acc.id}`,
        unitId: stakeId,
        organization: 'Sumo Conselho',
        title: 'Sumo Conselheiro',
        memberId: acc.memberId,
        memberName: acc.memberName,
        memberUnitId: acc.memberUnitId,
        memberUnitName: acc.memberUnitName || (acc.memberUnitId ? unitMap.get(acc.memberUnitId) : undefined),
        dateAssigned: acc.supportDate,
        order: slot + 1,
        isCustom: false,
        // Guardamos as responsabilidades no subtopic ou extra
        subtopic: respString || undefined,
        createdAt: acc.createdAt,
        updatedAt: acc.updatedAt,
      });
    } else {
      highCouncilCallings.push({
        id: `gestao_hc_slot_${slot + 1}`,
        unitId: stakeId,
        organization: 'Sumo Conselho',
        title: 'Sumo Conselheiro',
        order: slot + 1,
        isCustom: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    }
  }

  const hcAssigned = highCouncilCallings.filter((c) => Boolean(c.memberName?.trim())).length;
  const highCouncilGroup: StakeCallingGroupHierarchical = {
    topic: 'Sumo Conselho',
    isGestaoTopic: true,
    directCallings: highCouncilCallings,
    subgroups: [],
    totalCallings: highCouncilCallings.length,
    assignedCallings: hcAssigned,
    vacantCallings: highCouncilCallings.length - hcAssigned,
  };

  return { presidencyGroup, highCouncilGroup };
}

/**
 * Agrupa chamados da Estaca combinando Presidência e Sumo Conselho da Gestão
 * com os chamados auxiliares e gerais da Estaca.
 */
export function groupStakeCallingsHierarchical(
  stakeCallings: UnitCalling[],
  stakeId: string = CONTAGEM_STAKE_ID
): StakeCallingGroupHierarchical[] {
  const { presidencyGroup, highCouncilGroup } = getGestaoPresidencyAndCouncil(stakeId);

  // Mapeamento canônico da ordem dos tópicos oficiais
  const topicOrderMap = new Map<string, number>();
  topicOrderMap.set('Presidência da Estaca', 0);
  topicOrderMap.set('Sumo Conselho', 1);

  let tIdx = 2;
  for (const tpl of OFFICIAL_STAKE_CALLING_TEMPLATES) {
    if (!topicOrderMap.has(tpl.topic)) {
      topicOrderMap.set(tpl.topic, tIdx++);
    }
  }

  // Agrupa os chamados restantes por organização/tópico
  const topicMap = new Map<string, { direct: UnitCalling[]; subs: Map<string, UnitCalling[]> }>();

  for (const c of stakeCallings) {
    // Ignora chamados que seriam de Presidência ou Sumo se já gerenciados pela Gestão
    if (c.organization === 'Presidência da Estaca' || c.organization === 'Sumo Conselho') {
      continue;
    }

    const topic = c.organization || 'Chamados Adicionais';
    if (!topicMap.has(topic)) {
      topicMap.set(topic, { direct: [], subs: new Map() });
    }
    const entry = topicMap.get(topic)!;

    if (c.subtopic && c.subtopic.trim()) {
      const subName = c.subtopic.trim();
      if (!entry.subs.has(subName)) {
        entry.subs.set(subName, []);
      }
      entry.subs.get(subName)!.push(c);
    } else {
      entry.direct.push(c);
    }
  }

  // Garante que tópicos oficiais que possam não ter chamados salvos ainda apareçam se estiverem no template
  for (const tpl of OFFICIAL_STAKE_CALLING_TEMPLATES) {
    if (!topicMap.has(tpl.topic)) {
      topicMap.set(tpl.topic, { direct: [], subs: new Map() });
    }
  }

  const sortedTopics = Array.from(topicMap.keys()).sort((a, b) => {
    const orderA = topicOrderMap.has(a) ? topicOrderMap.get(a)! : 999;
    const orderB = topicOrderMap.has(b) ? topicOrderMap.get(b)! : 999;
    return orderA - orderB;
  });

  const auxiliaryGroups: StakeCallingGroupHierarchical[] = sortedTopics.map((topic) => {
    const entry = topicMap.get(topic)!;
    entry.direct.sort((a, b) => (a.order ?? 999) - (b.order ?? 999));

    const subgroups: StakeCallingSubgroup[] = [];
    let topicTotal = entry.direct.length;
    let topicAssigned = entry.direct.filter((c) => Boolean(c.memberName?.trim())).length;

    for (const [subName, subCallings] of entry.subs.entries()) {
      subCallings.sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
      topicTotal += subCallings.length;
      topicAssigned += subCallings.filter((c) => Boolean(c.memberName?.trim())).length;

      subgroups.push({
        subtopic: subName,
        callings: subCallings,
      });
    }

    return {
      topic,
      isGestaoTopic: false,
      directCallings: entry.direct,
      subgroups,
      totalCallings: topicTotal,
      assignedCallings: topicAssigned,
      vacantCallings: topicTotal - topicAssigned,
    };
  });

  return [presidencyGroup, highCouncilGroup, ...auxiliaryGroups];
}

export interface UnitStakeMemberCalling {
  id: string;
  callingTitle: string;
  topic: string;
  subtopic?: string;
  memberId?: string;
  memberName: string;
  memberUnitId: string;
  memberUnitName: string;
  responsibilities?: string[];
  dateAssigned?: string;
}

/**
 * Retorna todos os membros de uma determinada unidade que possuem um chamado na Estaca.
 * Combina líderes registrados na Gestão (Presidência, Sumo Conselho, Secretários)
 * e líderes das organizações da Estaca (Patriarca, Sociedade de Socorro, etc.).
 */
export function getUnitStakeCallings(unitId: string, stakeId: string = CONTAGEM_STAKE_ID): UnitStakeMemberCalling[] {
  const result: UnitStakeMemberCalling[] = [];
  const seenMemberTitles = new Set<string>();

  const units = db.getUnits();
  const targetUnit = units.find((u) => u.id === unitId);
  const targetUnitName = targetUnit?.name?.trim().toLowerCase();

  // 1. Consulta líderes registrados na Gestão
  const accounts = db.getUserAccounts().filter(
    (a) => a.accessArea === 'estaca' && (!a.stakeId || a.stakeId === stakeId) && a.status !== 'inactive'
  );

  for (const acc of accounts) {
    const isMatchingUnit =
      acc.memberUnitId === unitId ||
      (targetUnitName && acc.memberUnitName?.trim().toLowerCase() === targetUnitName);

    if (isMatchingUnit && acc.memberName?.trim()) {
      const title = acc.callingTitle || 'Liderança da Estaca';
      const key = `${acc.memberId || acc.memberName}:::${title}`;
      if (!seenMemberTitles.has(key)) {
        seenMemberTitles.add(key);

        let topic = 'Presidência da Estaca';
        if (title.toLowerCase().includes('sumo')) {
          topic = 'Sumo Conselho';
        } else if (title.toLowerCase().includes('secret')) {
          topic = 'Presidência da Estaca (Secretaria)';
        }

        result.push({
          id: `gestao_${acc.id}`,
          callingTitle: title,
          topic,
          memberId: acc.memberId,
          memberName: acc.memberName,
          memberUnitId: unitId,
          memberUnitName: targetUnit?.name || acc.memberUnitName || 'Unidade',
          responsibilities: acc.highCouncilDetails?.responsibilities,
          dateAssigned: acc.supportDate,
        });
      }
    }
  }

  // 2. Consulta chamados da Estaca registrados
  const stakeCallings = db.getStakeLeadershipCallings ? db.getStakeLeadershipCallings(stakeId) : [];
  const allMembers = db.getMembers();
  const membersMap = new Map<string, Member>();
  for (const m of allMembers) {
    membersMap.set(m.id, m);
  }

  for (const sc of stakeCallings) {
    if (!sc.memberName?.trim()) continue;

    let isMatch = sc.memberUnitId === unitId;
    if (!isMatch && sc.memberId && membersMap.has(sc.memberId)) {
      isMatch = membersMap.get(sc.memberId)!.unitId === unitId;
    }

    if (isMatch) {
      const key = `${sc.memberId || sc.memberName}:::${sc.title}`;
      if (!seenMemberTitles.has(key)) {
        seenMemberTitles.add(key);
        result.push({
          id: `stake_${sc.id}`,
          callingTitle: sc.title,
          topic: sc.organization,
          subtopic: sc.subtopic,
          memberId: sc.memberId,
          memberName: sc.memberName,
          memberUnitId: unitId,
          memberUnitName: targetUnit?.name || sc.memberUnitName || 'Unidade',
          dateAssigned: sc.dateAssigned,
        });
      }
    }
  }

  return result;
}
