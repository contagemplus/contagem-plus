import type { UnitCalling } from '../types';
import type { CallingTemplateItem } from './callings';
import { CONTAGEM_STAKE_ID } from './stakes';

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
  { topic: 'Escola Dominical', title: 'Presidente' },
  { topic: 'Escola Dominical', title: 'Primeiro Conselheiro' },
  { topic: 'Escola Dominical', title: 'Segundo Conselheiro' },
  { topic: 'Escola Dominical', title: 'Secretário' },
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

  // 19. Missionários de Serviço da Igreja
  { topic: 'Missionários de Serviço da Igreja', title: 'Missionário de Serviço da Igreja da Estaca' },

  // 20. Tecnologia
  { topic: 'Tecnologia', title: 'Especialista de Tecnologia' },

  // 20. Chamados Adicionais
  { topic: 'Chamados Adicionais', title: 'Chamado Personalizado', isCustom: true },
];

function normalizeStakeCallingTemplateKey(
  organization: string,
  subtopic: string | undefined,
  title: string
): string {
  const norm = (value?: string) =>
    (value || '')
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[–—-]/g, '-')
      .replace(/\s+/g, ' ');
  return `${norm(organization)}:::${norm(subtopic)}:::${norm(title)}`;
}

/**
 * Retorna apenas os chamados oficiais NÃO personalizados (`!isCustom`) que estão faltando
 * na lista atual de liderança da Estaca, preservando o `indexCounter` e IDs determinísticos.
 */
export function mergeMissingOfficialStakeCallings(
  stakeId: string,
  existingCallings: readonly UnitCalling[]
): UnitCalling[] {
  const now = new Date().toISOString();
  const remainingExistingCount = new Map<string, number>();
  const existingIds = new Set<string>();

  for (const calling of existingCallings) {
    existingIds.add(calling.id);
    const key = normalizeStakeCallingTemplateKey(
      calling.organization,
      calling.subtopic,
      calling.title
    );
    remainingExistingCount.set(key, (remainingExistingCount.get(key) || 0) + 1);
  }

  const missing: UnitCalling[] = [];
  let indexCounter = 0;

  for (const tpl of OFFICIAL_STAKE_CALLING_TEMPLATES) {
    indexCounter++;
    if (tpl.isCustom) {
      continue;
    }

    const id = `sc_tpl_${stakeId}_${indexCounter}`;
    const key = normalizeStakeCallingTemplateKey(tpl.topic, tpl.subtopic, tpl.title);
    const count = remainingExistingCount.get(key) || 0;
    if (count > 0) {
      remainingExistingCount.set(key, count - 1);
      continue;
    }

    if (existingIds.has(id)) {
      continue;
    }

    missing.push({
      id,
      unitId: stakeId,
      organization: tpl.topic,
      subtopic: tpl.subtopic,
      title: tpl.title,
      order: indexCounter,
      isCustom: false,
      createdAt: now,
      updatedAt: now,
    });
  }

  return missing;
}

/**
 * Reconcilia a flag `isCustom` dos chamados oficiais FIXOS da Estaca (`!tpl.isCustom`).
 * Garante que vagas oficiais corrompidas com `isCustom: true` ou `undefined` voltem
 * a `isCustom: false` sem afetar templates personalizados nem vagas extras criadas
 * manualmente.
 */
export function reconcileOfficialStakeCallingsFlags(
  callings: readonly UnitCalling[]
): { callings: UnitCalling[]; changed: boolean } {
  const requiredSlotsByKey = new Map<string, number>();
  for (const tpl of OFFICIAL_STAKE_CALLING_TEMPLATES) {
    if (tpl.isCustom) continue;
    const key = normalizeStakeCallingTemplateKey(tpl.topic, tpl.subtopic, tpl.title);
    requiredSlotsByKey.set(key, (requiredSlotsByKey.get(key) || 0) + (tpl.defaultCount || 1));
  }

  const indexesByKey = new Map<string, number[]>();
  callings.forEach((calling, idx) => {
    const key = normalizeStakeCallingTemplateKey(
      calling.organization,
      calling.subtopic,
      calling.title
    );
    if (!requiredSlotsByKey.has(key)) return;
    const list = indexesByKey.get(key) || [];
    list.push(idx);
    indexesByKey.set(key, list);
  });

  const result = [...callings];
  let changed = false;

  for (const [key, requiredSlots] of requiredSlotsByKey.entries()) {
    const indexes = indexesByKey.get(key);
    if (!indexes || indexes.length === 0) continue;

    let fixedCount = 0;
    const candidates: number[] = [];
    for (const idx of indexes) {
      if (result[idx].isCustom === false) {
        fixedCount++;
      } else {
        candidates.push(idx);
      }
    }

    if (fixedCount >= requiredSlots || candidates.length === 0) continue;

    candidates.sort((aIdx, bIdx) => {
      const a = result[aIdx];
      const b = result[bIdx];
      const aUndef = a.isCustom === undefined ? 0 : 1;
      const bUndef = b.isCustom === undefined ? 0 : 1;
      if (aUndef !== bUndef) return aUndef - bUndef;
      const aFilled = a.memberName?.trim() ? 0 : 1;
      const bFilled = b.memberName?.trim() ? 0 : 1;
      if (aFilled !== bFilled) return aFilled - bFilled;
      const aCreated = a.createdAt || '';
      const bCreated = b.createdAt || '';
      if (aCreated !== bCreated) return aCreated.localeCompare(bCreated);
      const aOrder = a.order ?? 999999;
      const bOrder = b.order ?? 999999;
      if (aOrder !== bOrder) return aOrder - bOrder;
      return aIdx - bIdx;
    });

    const toPromote = requiredSlots - fixedCount;
    for (let i = 0; i < Math.min(toPromote, candidates.length); i++) {
      const idx = candidates[i];
      result[idx] = { ...result[idx], isCustom: false };
      changed = true;
    }
  }

  return { callings: result, changed };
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
      id: `sc_tpl_${stakeId}_${indexCounter}`,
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
