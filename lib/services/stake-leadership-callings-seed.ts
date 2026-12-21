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
