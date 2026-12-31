import { UnitCalling, UnitProfile, Member, LeadershipGroup, LeadershipPosition, Unit, UserAccount, StakeSumoProfile } from '../types';
import { normalizarTelefoneBrasil, isFakeOrPlaceholderPhone } from '../utils/phone';
import { formatLocalDate } from '../utils/local-date';

export interface CallingTemplateItem {
  topic: string;
  subtopic?: string;
  title: string;
  isCustom?: boolean;
  defaultCount?: number;
  sameAsBispo?: boolean;
}

/**
 * Catálogo canônico e completo de tópicos, subtópicos e chamados da Igreja.
 * Chamados com isCustom = true correspondem aos marcados como (Chamado Personalizado)
 * e são os únicos que os líderes podem excluir além dos criados por eles mesmos.
 */
export const OFFICIAL_CALLING_TEMPLATES: CallingTemplateItem[] = [
  // 0. Membros do Sumo
  { topic: 'Membros do Sumo', title: 'UNIDADE' },
  { topic: 'Membros do Sumo', title: 'QUÓRUM DE ÉLDERES' },

  // 1. Bispado e Secretários
  { topic: 'Bispado e Secretários', title: 'Bispo' },
  { topic: 'Bispado e Secretários', title: 'Primeiro Conselheiro no Bispado' },
  { topic: 'Bispado e Secretários', title: 'Segundo Conselheiro no Bispado' },
  { topic: 'Bispado e Secretários', subtopic: 'Secretários', title: 'Secretário Executivo da Ala' },
  { topic: 'Bispado e Secretários', subtopic: 'Secretários', title: 'Secretário Executivo Assistente da Ala' },
  { topic: 'Bispado e Secretários', subtopic: 'Secretários', title: 'Secretário da Ala' },
  { topic: 'Bispado e Secretários', subtopic: 'Secretários', title: 'Secretário Adjunto da Ala' },
  { topic: 'Bispado e Secretários', subtopic: 'Secretários', title: 'Secretário Adjunto da Ala – Registro de Membros' },
  { topic: 'Bispado e Secretários', subtopic: 'Secretários', title: 'Secretário Adjunto Financeiro da Ala' },

  // 2. Quórum de Élderes
  { topic: 'Quórum de Élderes', title: 'Presidente do Quórum de Élderes' },
  { topic: 'Quórum de Élderes', title: 'Primeiro Conselheiro no Quórum de Élderes' },
  { topic: 'Quórum de Élderes', title: 'Segundo Conselheiro no Quórum de Élderes' },
  { topic: 'Quórum de Élderes', title: 'Secretário do Quórum de Élderes' },
  { topic: 'Quórum de Élderes', title: 'Assistente Secretário do Quórum de Élderes' },
  { topic: 'Quórum de Élderes', subtopic: 'Professores', title: 'Professor do Quórum de Élderes' },
  { topic: 'Quórum de Élderes', subtopic: 'Ministrar como o Salvador', title: 'Secretário de Ministração do Quórum de Élderes' },
  { topic: 'Quórum de Élderes', subtopic: 'Ministrar como o Salvador', title: 'Coordenador de Limpeza da Capela' },
  { topic: 'Quórum de Élderes', subtopic: 'Atividades', title: 'Coordenador de Atividades' },
  { topic: 'Quórum de Élderes', subtopic: 'Atividades', title: 'Coordenador Assistente de Atividades' },
  { topic: 'Quórum de Élderes', subtopic: 'Atividades', title: 'Membro do Comitê de Atividades do Quórum de Élderes' },
  { topic: 'Quórum de Élderes', subtopic: 'Serviço', title: 'Coordenador de Serviço' },
  { topic: 'Quórum de Élderes', subtopic: 'Serviço', title: 'Coordenador Assistente de Serviço' },
  { topic: 'Quórum de Élderes', subtopic: 'Serviço', title: 'Membro do Comitê de Serviço' },

  // 3. Sociedade de Socorro
  { topic: 'Sociedade de Socorro', title: 'Presidente' },
  { topic: 'Sociedade de Socorro', title: 'Primeira Conselheira' },
  { topic: 'Sociedade de Socorro', title: 'Segunda Conselheira' },
  { topic: 'Sociedade de Socorro', title: 'Secretária' },
  { topic: 'Sociedade de Socorro', title: 'Secretária Assistente' },
  { topic: 'Sociedade de Socorro', subtopic: 'Professoras', title: 'Professora da Sociedade de Socorro' },
  { topic: 'Sociedade de Socorro', subtopic: 'Ministrar como o Salvador', title: 'Secretária de Ministração da Sociedade de Socorro' },
  { topic: 'Sociedade de Socorro', subtopic: 'Atividades', title: 'Coordenadora de Atividades' },
  { topic: 'Sociedade de Socorro', subtopic: 'Atividades', title: 'Coordenadora Assistente de Atividades' },
  { topic: 'Sociedade de Socorro', subtopic: 'Atividades', title: 'Membro do Comitê de Atividades da Sociedade de Socorro' },
  { topic: 'Sociedade de Socorro', subtopic: 'Serviço', title: 'Coordenadora de Serviço' },
  { topic: 'Sociedade de Socorro', subtopic: 'Serviço', title: 'Coordenadora Assistente de Serviço' },
  { topic: 'Sociedade de Socorro', subtopic: 'Serviço', title: 'Membro do Comitê de Serviço' },
  { topic: 'Sociedade de Socorro', subtopic: 'Música', title: 'Líder de Música da Sociedade de Socorro' },
  { topic: 'Sociedade de Socorro', subtopic: 'Música', title: 'Pianista da Sociedade de Socorro' },

  // 4. Rapazes
  { topic: 'Rapazes', subtopic: 'Presidência do Quórum de Sacerdotes', title: 'Presidente do Quórum de Sacerdotes', sameAsBispo: true },
  { topic: 'Rapazes', subtopic: 'Presidência do Quórum de Sacerdotes', title: 'Primeiro Assistente' },
  { topic: 'Rapazes', subtopic: 'Presidência do Quórum de Sacerdotes', title: 'Segundo Assistente' },
  { topic: 'Rapazes', subtopic: 'Presidência do Quórum de Sacerdotes', title: 'Secretário' },
  { topic: 'Rapazes', subtopic: 'Presidência do Quórum de Sacerdotes', title: 'Consultor do Quórum de Sacerdotes', defaultCount: 2 },

  { topic: 'Rapazes', subtopic: 'Presidência do Quórum de Mestres', title: 'Presidente' },
  { topic: 'Rapazes', subtopic: 'Presidência do Quórum de Mestres', title: 'Primeiro Conselheiro' },
  { topic: 'Rapazes', subtopic: 'Presidência do Quórum de Mestres', title: 'Segundo Conselheiro' },
  { topic: 'Rapazes', subtopic: 'Presidência do Quórum de Mestres', title: 'Secretário' },
  { topic: 'Rapazes', subtopic: 'Presidência do Quórum de Mestres', title: 'Consultor do Quórum de Mestres', defaultCount: 2 },

  { topic: 'Rapazes', subtopic: 'Presidência do Quórum de Diáconos', title: 'Presidente' },
  { topic: 'Rapazes', subtopic: 'Presidência do Quórum de Diáconos', title: 'Primeiro Conselheiro' },
  { topic: 'Rapazes', subtopic: 'Presidência do Quórum de Diáconos', title: 'Segundo Conselheiro' },
  { topic: 'Rapazes', subtopic: 'Presidência do Quórum de Diáconos', title: 'Secretário' },
  { topic: 'Rapazes', subtopic: 'Presidência do Quórum de Diáconos', title: 'Consultor do Quórum de Diáconos', defaultCount: 2 },

  { topic: 'Rapazes', subtopic: 'Chamados Adicionais dos Quóruns do Sacerdócio Aarônico', title: 'Membro do Comitê dos Rapazes da Estaca' },
  { topic: 'Rapazes', subtopic: 'Chamados Adicionais dos Quóruns do Sacerdócio Aarônico', title: 'Especialista dos Rapazes — Esportes' },
  { topic: 'Rapazes', subtopic: 'Chamados Adicionais dos Quóruns do Sacerdócio Aarônico', title: 'Especialista dos Rapazes — Assistente de Esportes' },
  { topic: 'Rapazes', subtopic: 'Chamados Adicionais dos Quóruns do Sacerdócio Aarônico', title: 'Especialista dos Quóruns do Sacerdócio Aarônico' },
  { topic: 'Rapazes', subtopic: 'Chamados Adicionais dos Quóruns do Sacerdócio Aarônico', title: 'Especialista dos Rapazes - Diretor de Acampamento' },
  { topic: 'Rapazes', subtopic: 'Chamados Adicionais dos Quóruns do Sacerdócio Aarônico', title: 'Especialista dos Rapazes - Diretor Assistente de Acampamento' },

  // 5. Moças
  { topic: 'Moças', subtopic: 'Presidência das Moças', title: 'Presidente' },
  { topic: 'Moças', subtopic: 'Presidência das Moças', title: 'Primeira Conselheira' },
  { topic: 'Moças', subtopic: 'Presidência das Moças', title: 'Segunda Conselheira' },
  { topic: 'Moças', subtopic: 'Presidência das Moças', title: 'Secretária das Moças' },
  { topic: 'Moças', subtopic: 'Presidência das Moças', title: 'Especialista das Moças' },

  { topic: 'Moças', subtopic: 'Guardiãs da Luz', title: 'Presidente' },
  { topic: 'Moças', subtopic: 'Guardiãs da Luz', title: 'Primeira Conselheira' },
  { topic: 'Moças', subtopic: 'Guardiãs da Luz', title: 'Segunda Conselheira' },
  { topic: 'Moças', subtopic: 'Guardiãs da Luz', title: 'Secretária' },
  { topic: 'Moças', subtopic: 'Guardiãs da Luz', title: 'Consultora' },
  { topic: 'Moças', subtopic: 'Guardiãs da Luz', title: 'Especialista' },

  { topic: 'Moças', subtopic: 'Mensageiras da Esperança', title: 'Presidente' },
  { topic: 'Moças', subtopic: 'Mensageiras da Esperança', title: 'Primeira Conselheira' },
  { topic: 'Moças', subtopic: 'Mensageiras da Esperança', title: 'Segunda Conselheira' },
  { topic: 'Moças', subtopic: 'Mensageiras da Esperança', title: 'Secretária' },
  { topic: 'Moças', subtopic: 'Mensageiras da Esperança', title: 'Consultora' },
  { topic: 'Moças', subtopic: 'Mensageiras da Esperança', title: 'Especialista' },

  { topic: 'Moças', subtopic: 'Edificadoras da Fé', title: 'Presidente' },
  { topic: 'Moças', subtopic: 'Edificadoras da Fé', title: 'Primeira Conselheira' },
  { topic: 'Moças', subtopic: 'Edificadoras da Fé', title: 'Segunda Conselheira' },
  { topic: 'Moças', subtopic: 'Edificadoras da Fé', title: 'Secretária' },
  { topic: 'Moças', subtopic: 'Edificadoras da Fé', title: 'Consultora' },
  { topic: 'Moças', subtopic: 'Edificadoras da Fé', title: 'Especialista' },

  { topic: 'Moças', subtopic: 'Outros Chamados nas Moças', title: 'Consultoras da Classe das Moças' },
  { topic: 'Moças', subtopic: 'Outros Chamados nas Moças', title: 'Especialista das Moças' },
  { topic: 'Moças', subtopic: 'Outros Chamados nas Moças', title: 'Especialista das Moças - Atividades' },
  { topic: 'Moças', subtopic: 'Outros Chamados nas Moças', title: 'Especialista das Moças - Diretora de Acampamento' },
  { topic: 'Moças', subtopic: 'Outros Chamados nas Moças', title: 'Especialista das Moças - Diretora Adjunta de Acampamento' },
  { topic: 'Moças', subtopic: 'Outros Chamados nas Moças', title: 'Comitê das Moças da Estaca' },
  { topic: 'Moças', subtopic: 'Outros Chamados nas Moças', title: 'Especialista das Moças — Esportes' },
  { topic: 'Moças', subtopic: 'Outros Chamados nas Moças', title: 'Especialista das Moças — Assistente de Esportes' },

  // 6. Escola Dominical
  { topic: 'Escola Dominical', title: 'Presidente' },
  { topic: 'Escola Dominical', title: 'Primeiro (a) Conselheiro (a)' },
  { topic: 'Escola Dominical', title: 'Segundo (a) Conselheiro (a)' },
  { topic: 'Escola Dominical', title: 'Secretário (a)' },
  { topic: 'Escola Dominical', subtopic: 'Doutrina Evangelho JAS', title: 'Professor(a) da Escola Dominical', isCustom: true },
  { topic: 'Escola Dominical', subtopic: 'Doutrina Evangelho Casados', title: 'Professor(a) da Escola Dominical', isCustom: true },
  { topic: 'Escola Dominical', subtopic: 'Doutrina Evangelho MAS', title: 'Professor(a) da Escola Dominical', isCustom: true },
  { topic: 'Escola Dominical', subtopic: 'Doutrina Evangelho Novos Amigos', title: 'Professor(a) da Escola Dominical', isCustom: true },
  { topic: 'Escola Dominical', subtopic: 'Doutrina Evangelho Online', title: 'Professor(a) da Escola Dominical', isCustom: true },
  { topic: 'Escola Dominical', subtopic: 'Doutrina Evangelho ORM 11 a 13', title: 'Professor(a) da Escola Dominical', isCustom: true },
  { topic: 'Escola Dominical', subtopic: 'Doutrina Evangelho ORM 14 e 15', title: 'Professor(a) da Escola Dominical', isCustom: true },
  { topic: 'Escola Dominical', subtopic: 'Doutrina Evangelho ORM 16 a 18', title: 'Professor(a) da Escola Dominical', isCustom: true },
  { topic: 'Escola Dominical', subtopic: 'Professores Não Designados', title: 'Professor(a) da Escola Dominical' },
  { topic: 'Escola Dominical', subtopic: 'Centro de Recursos', title: 'Especialista do Centro de Recursos' },

  // 7. Primária
  { topic: 'Primária', title: 'Presidente' },
  { topic: 'Primária', title: 'Primeira Conselheira' },
  { topic: 'Primária', title: 'Segunda Conselheira' },
  { topic: 'Primária', title: 'Secretária' },
  { topic: 'Primária', subtopic: 'Música', title: 'Líder de Música da Primária' },
  { topic: 'Primária', subtopic: 'Música', title: 'Pianista da Primária' },
  { topic: 'Primária', subtopic: 'Classe dos Valorosos', title: 'Professor(a) da Primária' },
  { topic: 'Primária', subtopic: 'Classe dos CTR', title: 'Professor(a) da Primária' },
  { topic: 'Primária', subtopic: 'Raios de Sol', title: 'Professor(a) da Primária' },
  { topic: 'Primária', subtopic: 'Berçário', title: 'Líder do Berçário' },
  { topic: 'Primária', subtopic: 'Professores não Designados', title: 'Professor(a) da Primária' },
  { topic: 'Primária', subtopic: 'Atividade da Primária - Meninos', title: 'Líder de Atividades da Primária' },
  { topic: 'Primária', subtopic: 'Atividade da Primária - Meninas', title: 'Líder de Atividades da Primária' },

  // 8. Missionários de Ala
  { topic: 'Missionários de Ala', title: 'Líder da Missão da Ala' },
  { topic: 'Missionários de Ala', title: 'Assistente do Líder da Missão da Ala' },
  { topic: 'Missionários de Ala', title: 'Missionário da Ala' },

  // 9. Templo e História da Família
  { topic: 'Templo e História da Família', title: 'Líder de Templo e História da Família da Ala' },
  { topic: 'Templo e História da Família', title: 'Consultor de Templo e História da Família da Ala' },
  { topic: 'Templo e História da Família', title: 'Líder Caravana ao Templo', isCustom: true },
  { topic: 'Templo e História da Família', title: 'Professor Curso de Preparação do Templo', isCustom: true },

  // 10. Jovens Adultos Solteiros
  { topic: 'Jovens Adultos Solteiros', title: 'Líder dos Jovens Adultos Solteiros' },
  { topic: 'Jovens Adultos Solteiros', title: 'Consultor dos Jovens Adultos Solteiros' },
  { topic: 'Jovens Adultos Solteiros', title: 'Consultora das Irmãs Jovens Adultas Solteiras da Sociedade de Socorro' },
  { topic: 'Jovens Adultos Solteiros', title: 'Presidente do Comitê de Jovens Adultos Solteiros' },
  { topic: 'Jovens Adultos Solteiros', title: 'Membro do Comitê de Jovens Adultos Solteiros' },

  // 11. Membros Adultos Solteiros
  { topic: 'Membros Adultos Solteiros', title: 'Líder do MAS' },

  // 12. Bem-Estar e Autossuficiência
  { topic: 'Bem-Estar e Autossuficiência', title: 'Especialista de Bem-Estar e Autossuficiência' },
  { topic: 'Bem-Estar e Autossuficiência', title: 'Facilitador de Grupo de Autossuficiência' },
  { topic: 'Bem-Estar e Autossuficiência', title: 'Líder de Atividades para Pessoas com Deficiência' },
  { topic: 'Bem-Estar e Autossuficiência', title: 'Especialista em Pessoas com Necessidades Especiais' },
  { topic: 'Bem-Estar e Autossuficiência', title: 'Especialista de Bem-Estar - Relacionamento Conjugal e Familiar', isCustom: true },
  { topic: 'Bem-Estar e Autossuficiência', title: 'Especialista de Bem-Estar - Viúvas e Pessoas Idosas', isCustom: true },

  // 13. História da Unidade
  { topic: 'História da Unidade', title: 'Especialista em História' },

  // 14. Instalações
  { topic: 'Instalações', title: 'Representante do Edifício' },
  { topic: 'Instalações', title: 'Programador - Edifício 1' },

  // 15. Música
  { topic: 'Música', title: 'Líder de Música' },
  { topic: 'Música', title: 'Coordenador de Música' },
  { topic: 'Música', title: 'Organista' },
  { topic: 'Música', title: 'Consultor de Música' },
  { topic: 'Música', title: 'Pianista/Organista de Coro' },
  { topic: 'Música', title: 'Regente do Sacerdócio' },
  { topic: 'Música', title: 'Pianista ou Organista do Sacerdócio' },

  // 16. Para o Vigor da Juventude
  { topic: 'Para o Vigor da Juventude', title: 'Representante do FSY' },

  // 17. Revistas da Igreja
  { topic: 'Revistas da Igreja', title: 'Representante de A Liahona' },

  // 18. Tecnologia
  { topic: 'Tecnologia', title: 'Especialista de Tecnologia' },
  { topic: 'Tecnologia', title: 'Especialista de comunicações por e-mail' },

  // 19. Recepcionista
  { topic: 'Recepcionista', title: 'Recepcionista da Ala' },
  { topic: 'Recepcionista', title: 'Recepcionista da Sociedade de Socorro', isCustom: true },

  // 20. Comunicação
  { topic: 'Comunicação', title: 'Especialista em Comunicação' },

  // 21. Reativação e Retenção
  { topic: 'Reativação e Retenção', title: 'Casal de Reativação e Retenção da Ala' },

  // 22. Chamados Adicionais
  { topic: 'Chamados Adicionais', title: 'Chamado Personalizado', isCustom: true }
];

export const ORGANIZATION_ICONS: Record<string, string> = {
  'Membros do Sumo': 'supervisor_account',
  'Sumo Conselho': 'supervisor_account',
  'Bispado': 'shield_person',
  'Bispado e Secretários': 'shield_person',
  'Presidência do Ramo e Secretários': 'shield_person',
  'Secretaria': 'badge',
  'Quórum de Élderes': 'groups',
  'Sociedade de Socorro': 'volunteer_activism',
  'Rapazes': 'diversity_3',
  'Moças': 'diversity_1',
  'Escola Dominical': 'menu_book',
  'Primária': 'child_care',
  'Missionários de Ala': 'travel_explore',
  'Missionários de Ramo': 'travel_explore',
  'Templo e História da Família': 'account_balance',
  'Jovens Adultos Solteiros': 'school',
  'Membros Adultos Solteiros': 'person',
  'Bem-Estar e Autossuficiência': 'health_and_safety',
  'História da Unidade': 'history_edu',
  'Instalações': 'domain',
  'Música': 'music_note',
  'Para o Vigor da Juventude': 'emoji_events',
  'Revistas da Igreja': 'auto_stories',
  'Tecnologia': 'devices',
  'Recepcionista': 'meeting_room',
  'Comunicação': 'campaign',
  'Reativação e Retenção': 'favorite',
  'Chamados Adicionais': 'star',
};

export function getOrganizationIcon(topic: string): string {
  return ORGANIZATION_ICONS[topic] || 'groups';
}

/**
 * Ajusta termos como Ala para Ramo quando a unidade for um Ramo.
 */
export function formatCallingTextForUnit(text: string, isRamo: boolean): string {
  if (!isRamo || !text) return text;
  return text
    .replace(/\bda Ala\b/g, 'do Ramo')
    .replace(/\bde Ala\b/g, 'de Ramo')
    .replace(/\bna Ala\b/g, 'no Ramo')
    .replace(/\bAla\b/g, 'Ramo');
}

/**
 * Ajusta o título do chamado ao gênero do membro designado.
 */
export function adjustCallingTitleGender(title: string, gender?: 'M' | 'F'): string {
  if (!title) return '';
  if (!gender) return title;

  if (gender === 'F') {
    return title
      .replace(/Primeiro\s*\(\s*a\s*\)\s*Conselheiro\s*\(\s*a\s*\)/gi, 'Primeira Conselheira')
      .replace(/Segundo\s*\(\s*a\s*\)\s*Conselheiro\s*\(\s*a\s*\)/gi, 'Segunda Conselheira')
      .replace(/Secretário\s*\(\s*a\s*\)/gi, 'Secretária')
      .replace(/Professor\s*\(a\)/gi, 'Professora')
      .replace(/Professor\(a\)/gi, 'Professora')
      .replace(/\bPrimeiro Conselheiro\b/gi, 'Primeira Conselheira')
      .replace(/\bSegundo Conselheiro\b/gi, 'Segunda Conselheira')
      .replace(/\bSecretário Executivo\b/gi, 'Secretária Executiva')
      .replace(/\bSecretário Adjunto\b/gi, 'Secretária Adjunta')
      .replace(/\bAssistente Secretário\b/gi, 'Assistente Secretária')
      .replace(/\bSecretário de Ministração\b/gi, 'Secretária de Ministração')
      .replace(/\bSecretário\b/gi, 'Secretária')
      .replace(/\bProfessor do Quórum\b/gi, 'Professora do Quórum')
      .replace(/\bProfessor\b/gi, 'Professora')
      .replace(/\bConsultor\b/gi, 'Consultora')
      .replace(/\bCoordenador Assistente\b/gi, 'Coordenadora Assistente')
      .replace(/\bCoordenador de\b/gi, 'Coordenadora de')
      .replace(/\bCoordenador\b/gi, 'Coordenadora')
      .replace(/\bDiretor Assistente\b/gi, 'Diretora Assistente')
      .replace(/\bDiretor Adjunto\b/gi, 'Diretora Adjunta')
      .replace(/\bDiretor de\b/gi, 'Diretora de')
      .replace(/\bDiretor\b/gi, 'Diretora')
      .replace(/\bFacilitador\b/gi, 'Facilitadora')
      .replace(/\bProgramador\b/gi, 'Programadora')
      .replace(/\bMissionário da Ala\b/gi, 'Missionária da Ala')
      .replace(/\bMissionário do Ramo\b/gi, 'Missionária do Ramo');
  }

  if (gender === 'M') {
    return title
      .replace(/Primeiro\s*\(\s*a\s*\)\s*Conselheiro\s*\(\s*a\s*\)/gi, 'Primeiro Conselheiro')
      .replace(/Segundo\s*\(\s*a\s*\)\s*Conselheiro\s*\(\s*a\s*\)/gi, 'Segundo Conselheiro')
      .replace(/Secretário\s*\(\s*a\s*\)/gi, 'Secretário')
      .replace(/Professor\s*\(a\)/gi, 'Professor')
      .replace(/Professor\(a\)/gi, 'Professor')
      .replace(/\bPrimeira Conselheira\b/gi, 'Primeiro Conselheiro')
      .replace(/\bSegunda Conselheira\b/gi, 'Segundo Conselheiro')
      .replace(/\bSecretária Assistente\b/gi, 'Secretário Assistente')
      .replace(/\bSecretária de Ministração\b/gi, 'Secretário de Ministração')
      .replace(/\bSecretária\b/gi, 'Secretário')
      .replace(/\bProfessora\b/gi, 'Professor')
      .replace(/\bConsultora\b/gi, 'Consultor')
      .replace(/\bCoordenadora Assistente\b/gi, 'Coordenador Assistente')
      .replace(/\bCoordenadora de\b/gi, 'Coordenador de')
      .replace(/\bCoordenadora\b/gi, 'Coordenador')
      .replace(/\bDiretora Adjunta\b/gi, 'Diretor Adjunto')
      .replace(/\bDiretora de\b/gi, 'Diretor de')
      .replace(/\bDiretora\b/gi, 'Diretor')
      .replace(/\bFacilitadora\b/gi, 'Facilitador');
  }

  return title;
}

export function isSynthesizedUnitCallingTemplateId(id: string): boolean {
  return id.startsWith('calling_tpl_') || id.startsWith('sc_tpl_');
}

function normalizeCallingTemplateSegment(value?: string): string {
  return (value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[–—-]/g, '-')
    .replace(/\s+/g, ' ');
}

function normalizeUnitCallingTemplateKey(
  organization: string,
  subtopic: string | undefined,
  title: string
): string {
  const toAlaForm = (raw?: string) =>
    normalizeCallingTemplateSegment(raw)
      .replace(/\bdo ramo\b/g, 'da ala')
      .replace(/\bde ramo\b/g, 'de ala')
      .replace(/\bno ramo\b/g, 'na ala')
      .replace(/\bramo\b/g, 'ala');

  let normOrg = toAlaForm(organization);
  if (
    normOrg === 'bispado' ||
    normOrg === 'presidencia da ala e secretarios' ||
    normOrg === 'presidencia da ala'
  ) {
    normOrg = 'bispado e secretarios';
  } else if (
    normOrg === 'membros do sumo conselho' ||
    normOrg === 'sumo conselho'
  ) {
    normOrg = 'membros do sumo';
  }

  const effectiveSubtopic =
    subtopic && subtopic.trim()
      ? subtopic.trim()
      : resolveCanonicalCallingSubtopic(organization, title).canonicalSubtopic;
  const normSub = toAlaForm(effectiveSubtopic);

  let normTitle = toAlaForm(title);
  if (
    normOrg === 'bispado e secretarios' &&
    (normTitle === 'presidente da ala' || normTitle === 'presidente do ramo')
  ) {
    normTitle = 'bispo';
  }

  return `${normOrg}:::${normSub}:::${normTitle}`;
}

/**
 * Retorna apenas os chamados oficiais NÃO personalizados (`!isCustom`) que estão faltando
 * na lista atual da unidade, preservando o `indexCounter` e IDs determinísticos de
 * `seedDefaultCallingsForUnit`.
 */
export function mergeMissingOfficialUnitCallings(
  unitId: string,
  existingCallings: readonly UnitCalling[]
): UnitCalling[] {
  const now = new Date().toISOString();
  const remainingExistingCount = new Map<string, number>();
  const existingIds = new Set<string>();

  for (const calling of existingCallings) {
    existingIds.add(calling.id);
    const key = normalizeUnitCallingTemplateKey(
      calling.organization,
      calling.subtopic,
      calling.title
    );
    remainingExistingCount.set(key, (remainingExistingCount.get(key) || 0) + 1);
  }

  const missing: UnitCalling[] = [];
  let indexCounter = 0;

  for (const template of OFFICIAL_CALLING_TEMPLATES) {
    const slots = template.defaultCount || 1;
    for (let slotIndex = 0; slotIndex < slots; slotIndex++) {
      indexCounter++;
      if (template.isCustom) {
        continue;
      }

      const id = `calling_tpl_${unitId}_${indexCounter}`;
      const key = normalizeUnitCallingTemplateKey(
        template.topic,
        template.subtopic,
        template.title
      );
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
        unitId,
        organization: template.topic,
        subtopic: template.subtopic,
        title: template.title,
        order: indexCounter,
        isCustom: false,
        sameAsBispo: template.sameAsBispo ?? false,
        createdAt: now,
        updatedAt: now,
      });
    }
  }

  return missing;
}

/**
 * Reconcilia a flag `isCustom` dos chamados oficiais FIXOS (`!template.isCustom`).
 * Garante que vagas oficiais corrompidas com `isCustom: true` ou `undefined` voltem
 * a `isCustom: false` sem afetar templates oficiais personalizados nem vagas extras
 * adicionadas manualmente além de `defaultCount || 1`.
 */
export function reconcileOfficialUnitCallingsFlags(
  callings: readonly UnitCalling[]
): { callings: UnitCalling[]; changed: boolean } {
  const requiredSlotsByKey = new Map<string, number>();
  for (const template of OFFICIAL_CALLING_TEMPLATES) {
    if (template.isCustom) continue;
    const key = normalizeUnitCallingTemplateKey(
      template.topic,
      template.subtopic,
      template.title
    );
    requiredSlotsByKey.set(key, (requiredSlotsByKey.get(key) || 0) + (template.defaultCount || 1));
  }

  const indexesByKey = new Map<string, number[]>();
  callings.forEach((calling, idx) => {
    const key = normalizeUnitCallingTemplateKey(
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
      // Prioriza isCustom === undefined antes de isCustom === true
      const aUndef = a.isCustom === undefined ? 0 : 1;
      const bUndef = b.isCustom === undefined ? 0 : 1;
      if (aUndef !== bUndef) return aUndef - bUndef;
      // Prioriza vagas preenchidas antes de vazias
      const aFilled = a.memberName?.trim() ? 0 : 1;
      const bFilled = b.memberName?.trim() ? 0 : 1;
      if (aFilled !== bFilled) return aFilled - bFilled;
      // Prioriza registros mais antigos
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
 * Cria a lista canônica padrão de chamados para uma unidade,
 * preenchendo líderes já cadastrados no Perfil da Unidade (se existirem).
 */
export function seedDefaultCallingsForUnit(
  unitId: string,
  profile?: UnitProfile,
  members?: Member[]
): UnitCalling[] {
  const now = new Date().toISOString();
  const callings: UnitCalling[] = [];

  const profileLeadersMap = new Map<string, { memberId?: string; name?: string }>();
  if (profile?.leadership) {
    for (const group of profile.leadership) {
      for (const pos of group.positions || []) {
        if (!pos.isOpen && pos.name && pos.name.trim()) {
          const specificKey = `${group.groupName.toLowerCase()}:::${pos.title.toLowerCase()}`;
          profileLeadersMap.set(specificKey, { memberId: pos.memberId, name: pos.name });
          profileLeadersMap.set(`title:::${pos.title.toLowerCase()}`, { memberId: pos.memberId, name: pos.name });

          const cleanTitle = pos.title.toLowerCase()
            .replace(/^presidente da /i, '')
            .replace(/^presidente do /i, '')
            .replace(/^líder da /i, '')
            .replace(/^líder do /i, '');
          profileLeadersMap.set(`${group.groupName.toLowerCase()}:::${cleanTitle}`, { memberId: pos.memberId, name: pos.name });
          if (pos.title.toLowerCase().includes('sociedade de socorro')) {
            profileLeadersMap.set('sociedade de socorro:::presidente', { memberId: pos.memberId, name: pos.name });
          }
          if (pos.title.toLowerCase().includes('primária') || pos.title.toLowerCase().includes('primaria')) {
            profileLeadersMap.set('primária:::presidente', { memberId: pos.memberId, name: pos.name });
          }
          if (pos.title.toLowerCase().includes('moças') || pos.title.toLowerCase().includes('mocas')) {
            profileLeadersMap.set('moças:::presidente', { memberId: pos.memberId, name: pos.name });
          }
          if (pos.title.toLowerCase().includes('quórum de élderes') || pos.title.toLowerCase().includes('quorum de elderes')) {
            profileLeadersMap.set('quórum de élderes:::presidente', { memberId: pos.memberId, name: pos.name });
          }
        }
      }
    }
  }

  let indexCounter = 0;
  for (const template of OFFICIAL_CALLING_TEMPLATES) {
    const slots = template.defaultCount || 1;
    for (let slotIndex = 0; slotIndex < slots; slotIndex++) {
      indexCounter++;
      const id = `calling_tpl_${unitId}_${indexCounter}`;

      let memberId: string | undefined = undefined;
      let memberName: string | undefined = undefined;

      const directKey = `${template.topic.toLowerCase()}:::${template.title.toLowerCase()}`;
      if (profileLeadersMap.has(directKey)) {
        const found = profileLeadersMap.get(directKey)!;
        memberId = found.memberId;
        memberName = found.name;
      } else {
        const titleKey = `title:::${template.title.toLowerCase()}`;
        if (profileLeadersMap.has(titleKey)) {
          const found = profileLeadersMap.get(titleKey)!;
          memberId = found.memberId;
          memberName = found.name;
        }
      }

      if (memberName && !memberId && members) {
        const matched = members.find(m => m.fullName.toLowerCase() === memberName!.toLowerCase());
        if (matched) {
          memberId = matched.id;
        }
      }

      callings.push({
        id,
        unitId,
        organization: template.topic,
        subtopic: template.subtopic,
        title: template.title,
        memberId,
        memberName,
        order: indexCounter,
        isCustom: template.isCustom ?? false,
        sameAsBispo: template.sameAsBispo ?? false,
        createdAt: now,
        updatedAt: now,
      });
    }
  }

  return callings;
}

/**
 * Estrutura de agrupamento hierárquico: Tópico -> Subtópicos -> Chamados
 */
export interface CallingSubgroup {
  subtopic: string;
  description?: string;
  callings: UnitCalling[];
}

export interface CallingGroupHierarchical {
  topic: string;
  directCallings: UnitCalling[];
  subgroups: CallingSubgroup[];
  totalCallings: number;
  assignedCallings: number;
  vacantCallings: number;
}

/**
 * Agrupa chamados respeitando Tópicos e Subtópicos na ordem canônica.
 */
export interface CanonicalSubtopicResolution {
  canonicalSubtopic?: string;
  requiresSubtopic: boolean;
  allowedSubtopics: string[];
}

function normalizeCallingLookup(value?: string): string {
  return (value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

/**
 * Resolve automaticamente se um chamado pertence a um subtópico canônico obrigatório.
 * Exemplo: "Secretário da Ala" (ou qualquer secretário sob "Bispado e Secretários" /
 * "Presidência do Ramo e Secretários") pertence sempre ao subtópico "Secretários".
 */
export function resolveCanonicalCallingSubtopic(
  topic: string,
  title: string,
  isRamo = false
): CanonicalSubtopicResolution {
  const normTopic = normalizeCallingLookup(topic);
  const normTitle = normalizeCallingLookup(title);

  if (!normTopic || !normTitle) {
    return { canonicalSubtopic: undefined, requiresSubtopic: false, allowedSubtopics: [] };
  }

  // Regra explícita: secretários do bispado / presidência do ramo ficam sempre no subtópico "Secretários".
  if (
    (normTopic === 'bispado e secretarios' || normTopic === 'presidencia do ramo e secretarios') &&
    normTitle.includes('secretari')
  ) {
    return {
      canonicalSubtopic: 'Secretários',
      requiresSubtopic: true,
      allowedSubtopics: ['Secretários'],
    };
  }

  const matchedWithSubtopic = new Set<string>();
  let matchedWithoutSubtopic = false;

  for (const item of OFFICIAL_CALLING_TEMPLATES) {
    const topicAla = normalizeCallingLookup(formatCallingTextForUnit(item.topic, false));
    const topicRamo = normalizeCallingLookup(formatCallingTextForUnit(item.topic, true));
    if (normTopic !== topicAla && normTopic !== topicRamo) continue;

    const titleAla = normalizeCallingLookup(formatCallingTextForUnit(item.title, false));
    const titleRamo = normalizeCallingLookup(formatCallingTextForUnit(item.title, true));
    if (normTitle !== titleAla && normTitle !== titleRamo) continue;

    if (item.subtopic && item.subtopic.trim()) {
      matchedWithSubtopic.add(formatCallingTextForUnit(item.subtopic.trim(), isRamo));
    } else {
      matchedWithoutSubtopic = true;
    }
  }

  if (matchedWithSubtopic.size > 0 && !matchedWithoutSubtopic) {
    const allowedSubtopics = Array.from(matchedWithSubtopic);
    return {
      canonicalSubtopic: allowedSubtopics.length === 1 ? allowedSubtopics[0] : undefined,
      requiresSubtopic: true,
      allowedSubtopics,
    };
  }

  return { canonicalSubtopic: undefined, requiresSubtopic: false, allowedSubtopics: [] };
}

/**
 * Canonicaliza `organization` e `subtopic` contra o catálogo oficial (ignorando
 * diferença de maiúsculas/minúsculas e acentos), preservando nomes personalizados
 * e termos de Ramo quando informados.
 */
export function canonicalizeUnitCallingTopicAndSubtopic(
  organization: string,
  subtopic?: string
): { organization: string; subtopic?: string } {
  const rawOrg = (organization || '').trim();
  const rawSub = (subtopic || '').trim();
  const normOrg = normalizeCallingLookup(rawOrg);
  const normSub = normalizeCallingLookup(rawSub);

  let canonicalOrg = rawOrg;
  let matchedTemplateTopicNorm = normOrg;

  if (normOrg) {
    for (const item of OFFICIAL_CALLING_TEMPLATES) {
      const alaTopic = formatCallingTextForUnit(item.topic, false);
      const ramoTopic = formatCallingTextForUnit(item.topic, true);
      if (normalizeCallingLookup(alaTopic) === normOrg) {
        canonicalOrg = alaTopic;
        matchedTemplateTopicNorm = normalizeCallingLookup(item.topic);
        break;
      }
      if (normalizeCallingLookup(ramoTopic) === normOrg) {
        canonicalOrg = ramoTopic;
        matchedTemplateTopicNorm = normalizeCallingLookup(item.topic);
        break;
      }
    }
  }

  let canonicalSub: string | undefined = rawSub || undefined;
  if (normSub) {
    for (const item of OFFICIAL_CALLING_TEMPLATES) {
      if (!item.subtopic) continue;
      if (normalizeCallingLookup(item.topic) !== matchedTemplateTopicNorm) continue;
      const alaSub = formatCallingTextForUnit(item.subtopic, false);
      const ramoSub = formatCallingTextForUnit(item.subtopic, true);
      if (normalizeCallingLookup(alaSub) === normSub) {
        canonicalSub = alaSub;
        break;
      }
      if (normalizeCallingLookup(ramoSub) === normSub) {
        canonicalSub = ramoSub;
        break;
      }
    }
  }

  return { organization: canonicalOrg, subtopic: canonicalSub };
}

export function groupCallingsHierarchical(callings: UnitCalling[]): CallingGroupHierarchical[] {
  // Lista de tópicos e subtópicos oficiais na ordem (indexados por chave normalizada)
  const topicOrderMap = new Map<string, number>();
  const topicLabelMap = new Map<string, string>();
  const subtopicOrderMap = new Map<string, number>();
  const subtopicLabelMap = new Map<string, string>();

  let tIndex = 0;
  let sIndex = 0;
  for (const item of OFFICIAL_CALLING_TEMPLATES) {
    const normT = normalizeCallingLookup(item.topic);
    if (!topicOrderMap.has(normT)) {
      topicOrderMap.set(normT, tIndex++);
      topicLabelMap.set(normT, item.topic);
    }
    if (item.subtopic) {
      const normS = normalizeCallingLookup(item.subtopic);
      const key = `${normT}:::${normS}`;
      if (!subtopicOrderMap.has(key)) {
        subtopicOrderMap.set(key, sIndex++);
        subtopicLabelMap.set(key, item.subtopic);
      }
    }
  }

  // Agrupa chamados por tópico normalizado e subtópico normalizado
  const topicMap = new Map<
    string,
    {
      label: string;
      direct: UnitCalling[];
      subs: Map<string, { label: string; callings: UnitCalling[] }>;
    }
  >();

  for (const c of callings) {
    const rawTopic = c.organization || 'Chamados Adicionais';
    const canonicalized = canonicalizeUnitCallingTopicAndSubtopic(rawTopic, c.subtopic);
    const topicLabel = canonicalized.organization || 'Chamados Adicionais';
    const normTopic = normalizeCallingLookup(topicLabel);

    if (!topicMap.has(normTopic)) {
      topicMap.set(normTopic, {
        label: topicLabelMap.get(normTopic) || topicLabel,
        direct: [],
        subs: new Map(),
      });
    }
    const topicEntry = topicMap.get(normTopic)!;

    const rawSubName = canonicalized.subtopic && canonicalized.subtopic.trim() ? canonicalized.subtopic.trim() : '';
    const inferredSubName =
      rawSubName || resolveCanonicalCallingSubtopic(topicLabel, c.title).canonicalSubtopic || '';
    if (inferredSubName) {
      const normSub = normalizeCallingLookup(inferredSubName);
      const subOrderKey = `${normTopic}:::${normSub}`;
      if (!topicEntry.subs.has(normSub)) {
        topicEntry.subs.set(normSub, {
          label: subtopicLabelMap.get(subOrderKey) || inferredSubName,
          callings: [],
        });
      }
      topicEntry.subs.get(normSub)!.callings.push(c);
    } else {
      topicEntry.direct.push(c);
    }
  }

  // Ordena tópicos pela ordem canônica oficial
  const sortedNormTopics = Array.from(topicMap.keys()).sort((a, b) => {
    const orderA = topicOrderMap.has(a) ? topicOrderMap.get(a)! : 999;
    const orderB = topicOrderMap.has(b) ? topicOrderMap.get(b)! : 999;
    return orderA - orderB;
  });

  const result: CallingGroupHierarchical[] = [];

  for (const normTopic of sortedNormTopics) {
    const entry = topicMap.get(normTopic)!;

    // Ordena chamados diretos por order
    entry.direct.sort((a, b) => (a.order ?? 999) - (b.order ?? 999));

    // Ordena subtópicos pela ordem canônica oficial, posicionando turmas dinâmicas
    // de Escola Dominical e Primária na faixa correta (antes de "Professores Não Designados" / "Centro de Recursos" / "Atividades").
    const isSundaySchool = normTopic === normalizeCallingLookup('Escola Dominical');
    const isPrimary = normTopic === normalizeCallingLookup('Primária');
    const getSubgroupRank = (normSub: string): [number, number] => {
      const key = `${normTopic}:::${normSub}`;
      const subCallings = entry.subs.get(normSub)?.callings || [];
      const minOrder = subCallings.reduce((min, item) => Math.min(min, item.order ?? 9999), 9999);

      if (isSundaySchool) {
        if (normSub === normalizeCallingLookup('Professores Não Designados')) return [2, 0];
        if (normSub === normalizeCallingLookup('Centro de Recursos')) return [3, 0];
        if (subtopicOrderMap.has(key)) return [1, subtopicOrderMap.get(key)!];
        return [1, 500 + minOrder];
      }

      if (isPrimary) {
        if (normSub === normalizeCallingLookup('Música')) return [0, 0];
        if (normSub === normalizeCallingLookup('Raios de Sol')) return [2, 0];
        if (normSub === normalizeCallingLookup('Berçário')) return [2, 1];
        if (normSub === normalizeCallingLookup('Professores Não Designados')) return [3, 0];
        if (normSub === normalizeCallingLookup('Atividade da Primária - Meninos')) return [4, 0];
        if (normSub === normalizeCallingLookup('Atividade da Primária - Meninas')) return [4, 1];
        if (subtopicOrderMap.has(key)) return [1, subtopicOrderMap.get(key)!];
        return [1, 500 + minOrder];
      }

      if (subtopicOrderMap.has(key)) return [0, subtopicOrderMap.get(key)!];
      return [1, minOrder];
    };

    const sortedNormSubs = Array.from(entry.subs.keys()).sort((a, b) => {
      const [bucketA, orderA] = getSubgroupRank(a);
      const [bucketB, orderB] = getSubgroupRank(b);
      if (bucketA !== bucketB) return bucketA - bucketB;
      return orderA - orderB;
    });

    const subgroups: CallingSubgroup[] = [];
    let topicTotal = entry.direct.length;
    let topicAssigned = entry.direct.filter(c => Boolean(c.memberName?.trim())).length;

    for (const normSub of sortedNormSubs) {
      const subEntry = entry.subs.get(normSub)!;
      subEntry.callings.sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
      topicTotal += subEntry.callings.length;
      topicAssigned += subEntry.callings.filter(c => Boolean(c.memberName?.trim())).length;

      let description: string | undefined = undefined;
      if (isSundaySchool || isPrimary) {
        const descSet = new Set<string>();
        for (const item of subEntry.callings) {
          if (item.designation && item.designation.trim()) {
            descSet.add(item.designation.trim());
          }
        }
        if (descSet.size === 1) {
          description = Array.from(descSet)[0];
        }
      }

      subgroups.push({
        subtopic: subEntry.label,
        description,
        callings: subEntry.callings,
      });
    }

    result.push({
      topic: entry.label,
      directCallings: entry.direct,
      subgroups,
      totalCallings: topicTotal,
      assignedCallings: topicAssigned,
      vacantCallings: topicTotal - topicAssigned,
    });
  }

  return result;
}

/**
 * Verifica se o nome do tópico corresponde à seção "Membros do Sumo",
 * que é sincronizada com a área da Estaca e não pode ser adicionada/editada manualmente na unidade.
 */
export function isSumoCallingTopic(topic?: string | null): boolean {
  if (!topic) return false;
  const normalized = topic
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');

  return (
    normalized === 'membros do sumo' ||
    normalized === 'membros do sumo conselho' ||
    normalized === 'sumo conselho' ||
    normalized === 'membros do sumo conselheiro'
  );
}

/**
 * Retorna todos os tópicos disponíveis no sistema (oficiais + customizados),
 * deduplicados sem diferenciar maiúsculas/minúsculas ou acentos.
 */
export function getAvailableTopics(
  existingCallings: UnitCalling[],
  options?: { excludeSumo?: boolean }
): string[] {
  const topicsByNorm = new Map<string, string>();
  for (const item of OFFICIAL_CALLING_TEMPLATES) {
    if (options?.excludeSumo && isSumoCallingTopic(item.topic)) continue;
    const norm = normalizeCallingLookup(item.topic);
    if (!topicsByNorm.has(norm)) {
      topicsByNorm.set(norm, item.topic);
    }
  }
  for (const c of existingCallings) {
    if (!c.organization) continue;
    if (options?.excludeSumo && isSumoCallingTopic(c.organization)) continue;
    const norm = normalizeCallingLookup(c.organization);
    if (!topicsByNorm.has(norm)) {
      topicsByNorm.set(norm, c.organization);
    }
  }
  return Array.from(topicsByNorm.values());
}

/**
 * Retorna todos os subtópicos disponíveis para um determinado tópico,
 * mantendo ordem e grafia oficiais e deduplicando por chave normalizada.
 */
export function getAvailableSubtopicsForTopic(topic: string, existingCallings: UnitCalling[]): string[] {
  const normTopic = normalizeCallingLookup(topic);
  if (!normTopic) return [];

  const subsByNorm = new Map<string, string>();
  const matchesTopic = (candidate: string) => {
    const normAla = normalizeCallingLookup(formatCallingTextForUnit(candidate, false));
    const normRamo = normalizeCallingLookup(formatCallingTextForUnit(candidate, true));
    return normAla === normTopic || normRamo === normTopic;
  };

  for (const item of OFFICIAL_CALLING_TEMPLATES) {
    if (item.subtopic && matchesTopic(item.topic)) {
      const normSub = normalizeCallingLookup(item.subtopic);
      if (!subsByNorm.has(normSub)) {
        subsByNorm.set(normSub, item.subtopic);
      }
    }
  }
  for (const c of existingCallings) {
    if (c.subtopic && matchesTopic(c.organization)) {
      const normSub = normalizeCallingLookup(c.subtopic);
      if (!subsByNorm.has(normSub)) {
        subsByNorm.set(normSub, c.subtopic);
      }
    }
  }
  return Array.from(subsByNorm.values());
}

/**
 * Calcula a ordenação correta ao adicionar um novo chamado:
 * - Se o líder escolheu posicionar abaixo de um chamado existente (`insertBelowCallingId`):
 *   posiciona imediatamente após esse chamado.
 * - Se não foi selecionado, insere no final daquele tópico/subtópico.
 */
export function calculateCallingOrder(
  allCallings: UnitCalling[],
  targetTopic: string,
  targetSubtopic: string | undefined,
  insertBelowCallingId?: string
): { targetOrder: number; updatedCallings: UnitCalling[] } {
  const clone = [...allCallings];

  if (insertBelowCallingId) {
    const referenceIndex = clone.findIndex(c => c.id === insertBelowCallingId);
    if (referenceIndex >= 0) {
      const refCalling = clone[referenceIndex];
      const targetOrder = (refCalling.order ?? 0) + 1;

      // Desloca todos os chamados com ordem >= targetOrder
      for (const c of clone) {
        if ((c.order ?? 0) >= targetOrder) {
          c.order = (c.order ?? 0) + 1;
        }
      }

      return { targetOrder, updatedCallings: clone };
    }
  }

  // Se não escolheu ou chamado não existe, insere no final do grupo
  const matching = clone.filter(c => 
    c.organization === targetTopic && 
    (c.subtopic || '') === (targetSubtopic || '')
  );

  const maxOrder = matching.reduce((max, c) => Math.max(max, c.order ?? 0), 0);
  const targetOrder = maxOrder > 0 ? maxOrder + 1 : clone.length + 1;

  return { targetOrder, updatedCallings: clone };
}

// Mantido para compatibilidade com outros arquivos e testes que possam importar DEFAULT_CALLINGS_TEMPLATE e CallingGroup
export const DEFAULT_CALLINGS_TEMPLATE: { organization: string; titles: string[] }[] = [
  { organization: 'Bispado', titles: ['Bispo', 'Primeiro Conselheiro', 'Segundo Conselheiro'] },
  { organization: 'Bispado e Secretários', titles: ['Bispo', 'Primeiro Conselheiro no Bispado', 'Segundo Conselheiro no Bispado', 'Secretário da Ala', 'Secretário Executivo da Ala'] },
  { organization: 'Sociedade de Socorro', titles: ['Presidente', 'Primeira Conselheira', 'Segunda Conselheira', 'Secretária'] },
  { organization: 'Quórum de Élderes', titles: ['Presidente', 'Primeiro Conselheiro', 'Segundo Conselheiro', 'Secretário'] },
  { organization: 'Primária', titles: ['Presidente', 'Primeira Conselheira', 'Segunda Conselheira', 'Secretária'] },
  { organization: 'Moças', titles: ['Presidente', 'Primeira Conselheira', 'Segunda Conselheira', 'Secretária'] },
  { organization: 'Escola Dominical', titles: ['Presidente', 'Primeiro Conselheiro', 'Segundo Conselheiro', 'Secretário'] },
  { organization: 'Secretaria', titles: ['Secretário da Ala', 'Secretário Executivo da Ala'] },
  { organization: 'Música', titles: ['Regente', 'Pianista'] },
];

export interface CallingGroup {
  organization: string;
  callings: UnitCalling[];
  totalCallings: number;
  assignedCallings: number;
  vacantCallings: number;
}

export function groupCallingsByOrganization(callings: UnitCalling[]): CallingGroup[] {
  const hierarchical = groupCallingsHierarchical(callings);
  return hierarchical.map(h => {
    const all = [...h.directCallings];
    for (const sub of h.subgroups) {
      all.push(...sub.callings);
    }
    return {
      organization: h.topic,
      callings: all,
      totalCallings: h.totalCallings,
      assignedCallings: h.assignedCallings,
      vacantCallings: h.vacantCallings,
    };
  });
}

/**
 * Garante que o card 'Membros do Sumo' exista e fique na primeira posição da liderança
 * (acima de Bispado), com os cargos 'UNIDADE' e 'QUÓRUM DE ÉLDERES'.
 */
export function ensureMembrosDoSumoGroup(leadership: LeadershipGroup[], unitId?: string): LeadershipGroup[] {
  const list = [...leadership];
  const sumoIndex = list.findIndex(g => {
    const n = (g.groupName || (g as any).name || '').trim().toLowerCase();
    return n === 'membros do sumo' || n === 'membros do sumo conselho' || n === 'sumo conselho';
  });

  let sumoGroup: LeadershipGroup;
  if (sumoIndex >= 0) {
    sumoGroup = list.splice(sumoIndex, 1)[0];
    sumoGroup.groupName = 'Membros do Sumo';
  } else {
    sumoGroup = {
      id: `lg_${unitId || 'default'}_membros_do_sumo`,
      groupName: 'Membros do Sumo',
      positions: []
    };
  }

  if (!sumoGroup.positions) {
    sumoGroup.positions = [];
  }

  // Garante a posição 'UNIDADE'
  const hasUnidade = sumoGroup.positions.some(p => p.title.trim().toUpperCase() === 'UNIDADE');
  if (!hasUnidade) {
    sumoGroup.positions.unshift({
      id: `pos_sumo_${unitId || 'default'}_unidade`,
      title: 'UNIDADE',
      name: '',
      phone: '',
      isOpen: true
    });
  }

  // Garante a posição 'QUÓRUM DE ÉLDERES'
  const hasQuorum = sumoGroup.positions.some(p => {
    const t = p.title.trim().toUpperCase();
    return t === 'QUÓRUM DE ÉLDERES' || t === 'QUORUM DE ELDERES';
  });
  if (!hasQuorum) {
    sumoGroup.positions.push({
      id: `pos_sumo_${unitId || 'default'}_quorum`,
      title: 'QUÓRUM DE ÉLDERES',
      name: '',
      phone: '',
      isOpen: true
    });
  }

  // Insere 'Membros do Sumo' no índice 0 (acima do Bispado)
  list.unshift(sumoGroup);
  return list;
}

/**
 * Garante o esqueleto canônico de liderança da unidade quando o perfil ainda não
 * possui nenhum grupo local (ex.: perfil recém-criado ou hidratado do Supabase
 * com `leadership: []`). Preserva intactos perfis que já definem grupos próprios.
 */
export function ensureStandardLeadershipGroups(
  leadership: LeadershipGroup[],
  unitId?: string
): LeadershipGroup[] {
  const list = ensureMembrosDoSumoGroup(leadership, unitId);
  const uid = unitId || 'default';

  const hasNonSumoGroup = list.some((g) => {
    const n = (g.groupName || '').trim().toLowerCase();
    return (
      n !== 'membros do sumo' &&
      n !== 'membros do sumo conselho' &&
      n !== 'sumo conselho'
    );
  });

  if (!hasNonSumoGroup) {
    list.push(
      {
        id: `lg_${uid}_bispado`,
        groupName: 'Bispado',
        positions: [
          { id: `pos_${uid}_bispo`, title: 'Bispo', name: '', phone: '', isOpen: true },
          { id: `pos_${uid}_cons_1`, title: 'Primeiro Conselheiro', name: '', phone: '', isOpen: true },
          { id: `pos_${uid}_cons_2`, title: 'Segundo Conselheiro', name: '', phone: '', isOpen: true },
        ],
      },
      {
        id: `lg_${uid}_secretarios`,
        groupName: 'Secretários',
        positions: [],
      },
      {
        id: `lg_${uid}_quorum_elderes`,
        groupName: 'Quórum de Élderes',
        positions: [
          { id: `pos_${uid}_qe_pres`, title: 'Presidente', name: '', phone: '', isOpen: true },
          { id: `pos_${uid}_qe_cons_1`, title: 'Primeiro Conselheiro', name: '', phone: '', isOpen: true },
          { id: `pos_${uid}_qe_cons_2`, title: 'Segundo Conselheiro', name: '', phone: '', isOpen: true },
          { id: `pos_${uid}_qe_sec`, title: 'Secretário', name: '', phone: '', isOpen: true },
        ],
      },
      {
        id: `lg_${uid}_conselho_da_ala`,
        groupName: 'Conselho da Ala',
        positions: [
          { id: `pos_${uid}_ca_ss`, title: 'Presidente da Sociedade de Socorro', name: '', phone: '', isOpen: true },
          { id: `pos_${uid}_ca_mocas`, title: 'Presidente das Moças', name: '', phone: '', isOpen: true },
          { id: `pos_${uid}_ca_primaria`, title: 'Presidente da Primária', name: '', phone: '', isOpen: true },
          { id: `pos_${uid}_ca_ed`, title: 'Presidente da Escola Dominical', name: '', phone: '', isOpen: true },
          { id: `pos_${uid}_ca_missao`, title: 'Líder da Missão da Ala', name: '', phone: '', isOpen: true },
        ],
      }
    );
  }

  return list;
}

function normalizeSecretaryPositionTitle(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+(da ala|do ramo|do grupo)$/g, '')
    .replace(/\s+/g, ' ');
}

export interface ResolvedUnitSumoSlot {
  memberId?: string;
  memberName: string;
  phone?: string;
  dateAssigned?: string;
}

export interface ResolvedUnitSumoAssignments {
  unidade: ResolvedUnitSumoSlot | null;
  quorumElderes: ResolvedUnitSumoSlot | null;
}

/**
 * Resolve os membros do Sumo Conselho designados pela área da Estaca para uma unidade
 * diretamente a partir dos dados armazenados (sem depender do singleton db).
 */
export function resolveUnitSumoAssignmentsFromData(
  unitId: string,
  stakeId: string | undefined,
  data: {
    units?: Unit[];
    userAccounts?: UserAccount[];
    stakeSumoProfiles?: StakeSumoProfile[];
    members?: Member[];
  }
): ResolvedUnitSumoAssignments {
  if (!unitId) {
    return { unidade: null, quorumElderes: null };
  }

  const units = data.units || [];
  const targetUnit = units.find((u) => u.id === unitId);
  const targetUnitName = targetUnit?.name?.trim().toLowerCase();
  const effectiveStakeId = stakeId || targetUnit?.stakeId;
  const members = data.members || [];

  const resolveMemberPhone = (memberId?: string, memberName?: string, accountPhone?: string): string | undefined => {
    if (memberId) {
      const m = members.find((item) => item.id === memberId);
      if (m?.phone && !isFakeOrPlaceholderPhone(m.phone)) {
        return normalizarTelefoneBrasil(m.phone);
      }
    }
    if (memberName) {
      const m = members.find(
        (item) => item.fullName.toLowerCase().trim() === memberName.toLowerCase().trim()
      );
      if (m?.phone && !isFakeOrPlaceholderPhone(m.phone)) {
        return normalizarTelefoneBrasil(m.phone);
      }
    }
    if (accountPhone && !isFakeOrPlaceholderPhone(accountPhone)) {
      return normalizarTelefoneBrasil(accountPhone);
    }
    return undefined;
  };

  let unidade: ResolvedUnitSumoSlot | null = null;
  let quorumElderes: ResolvedUnitSumoSlot | null = null;

  // 1. Fonte principal: Contas da Estaca (/estaca/gestao/contas/editar)
  const accounts = (data.userAccounts || []).filter(
    (a) =>
      a.accessArea === 'estaca' &&
      a.status !== 'inactive' &&
      (!effectiveStakeId || !a.stakeId || a.stakeId === effectiveStakeId)
  );

  for (const acc of accounts) {
    const hc = acc.highCouncilDetails;
    if (!hc || !acc.memberName?.trim()) continue;

    const matchesUnit =
      hc.responsibleUnitId === unitId ||
      (Boolean(targetUnitName) &&
        hc.responsibleUnitName?.trim().toLowerCase() === targetUnitName);

    if (!matchesUnit) continue;

    const cleanName = acc.memberName.trim();
    const phone = resolveMemberPhone(acc.memberId, cleanName, acc.phone);

    if (hc.assignmentType === 'unidade' && !unidade) {
      unidade = {
        memberId: acc.memberId,
        memberName: cleanName,
        phone,
        dateAssigned: acc.supportDate,
      };
    } else if (hc.assignmentType === 'quorum_elderes' && !quorumElderes) {
      quorumElderes = {
        memberId: acc.memberId,
        memberName: cleanName,
        phone,
        dateAssigned: acc.supportDate,
      };
    }
  }

  // 2. Fallback: Perfis salvos em StakeSumoProfile
  if (!unidade || !quorumElderes) {
    const sumoProfiles = (data.stakeSumoProfiles || []).filter(
      (p) => !effectiveStakeId || !p.stakeId || p.stakeId === effectiveStakeId
    );
    for (const profile of sumoProfiles) {
      if (profile.unitId !== unitId) continue;
      const member = members.find((m) => m.id === profile.memberId);
      if (!member?.fullName?.trim()) continue;

      const quorumNorm = (profile.quorumType || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');

      const slot: ResolvedUnitSumoSlot = {
        memberId: member.id,
        memberName: member.fullName.trim(),
        phone: resolveMemberPhone(member.id, member.fullName),
      };

      if (quorumNorm.includes('quorum') || quorumNorm.includes('elderes')) {
        if (!quorumElderes) quorumElderes = slot;
      } else if (!unidade) {
        unidade = slot;
      }
    }
  }

  return { unidade, quorumElderes };
}

/**
 * Sincroniza um chamado alterado na página de chamados com o perfil de liderança da unidade.
 * Puxa o telefone diretamente do membro cadastrado.
 */
export function syncCallingToLeadership(
  calling: UnitCalling,
  leadership: LeadershipGroup[],
  members?: Member[]
): boolean {
  const org = calling.organization.trim().toLowerCase();
  const title = calling.title.trim().toLowerCase();
  const subtopic = (calling.subtopic || '').trim().toLowerCase();
  const isAssigned = Boolean(calling.memberName?.trim());

  let targetGroupName: string | null = null;
  let targetTitle = calling.title;

  if (org === 'membros do sumo' || org === 'membros do sumo conselho' || org === 'sumo conselho') {
    targetGroupName = 'Membros do Sumo';
    if (title === 'unidade') targetTitle = 'UNIDADE';
    else if (title.includes('quórum') || title.includes('quorum') || title.includes('élderes') || title.includes('elderes')) targetTitle = 'QUÓRUM DE ÉLDERES';
  } else if (
    org.includes('bispado') ||
    org.includes('presidência do ramo') ||
    org.includes('presidencia do ramo')
  ) {
    if (subtopic.includes('secret') || title.includes('secretário') || title.includes('secretario')) {
      targetGroupName = 'Secretários';
      targetTitle = calling.title;
    } else if (title === 'bispo' || title === 'presidente do ramo' || title === 'presidente') {
      targetGroupName = 'Bispado';
      targetTitle = 'Bispo';
    } else if (title.includes('primeiro conselheiro')) {
      targetGroupName = 'Bispado';
      targetTitle = 'Primeiro Conselheiro';
    } else if (title.includes('segundo conselheiro')) {
      targetGroupName = 'Bispado';
      targetTitle = 'Segundo Conselheiro';
    }
  } else if (org === 'secretaria' || org === 'secretários' || org === 'secretarios' || org === 'secretarias') {
    targetGroupName = 'Secretários';
    targetTitle = calling.title;
  } else if (org === 'quórum de élderes' || org === 'quorum de elderes') {
    if (
      subtopic.includes('professor') ||
      subtopic.includes('atividade') ||
      subtopic.includes('serviço') ||
      subtopic.includes('servico') ||
      subtopic.includes('ministra')
    ) {
      return false;
    }
    targetGroupName = 'Quórum de Élderes';
    if (title.includes('primeiro conselheiro')) targetTitle = 'Primeiro Conselheiro';
    else if (title.includes('segundo conselheiro')) targetTitle = 'Segundo Conselheiro';
    else if (
      (title.includes('secretário') || title.includes('secretario')) &&
      !title.includes('assistente') &&
      !title.includes('ministra')
    ) {
      targetTitle = 'Secretário';
    } else if (
      title === 'presidente' ||
      title.includes('presidente do quórum') ||
      title.includes('presidente do quorum')
    ) {
      targetTitle = 'Presidente';
    } else {
      return false;
    }
  } else if (org === 'sociedade de socorro' && title.includes('presidente') && !subtopic) {
    targetGroupName = 'Conselho da Ala';
    targetTitle = 'Presidente da Sociedade de Socorro';
  } else if (
    (org === 'moças' || org === 'mocas') &&
    title.includes('presidente') &&
    (!subtopic || subtopic.includes('presidência das moças') || subtopic.includes('presidencia das mocas'))
  ) {
    targetGroupName = 'Conselho da Ala';
    targetTitle = 'Presidente das Moças';
  } else if ((org === 'primária' || org === 'primaria') && title.includes('presidente') && !subtopic) {
    targetGroupName = 'Conselho da Ala';
    targetTitle = 'Presidente da Primária';
  } else if (org === 'escola dominical' && title.includes('presidente') && !subtopic) {
    targetGroupName = 'Conselho da Ala';
    targetTitle = 'Presidente da Escola Dominical';
  } else if (
    (org === 'obra missionária' || org === 'missionários de ala' || org === 'missionários de ramo') &&
    (title.includes('missão') || title.includes('missao')) &&
    !title.includes('assistente')
  ) {
    targetGroupName = 'Conselho da Ala';
    targetTitle = 'Líder da Missão da Ala';
  }

  if (!targetGroupName) return false;

  let group = leadership.find((g) => {
    const gn = g.groupName.trim().toLowerCase();
    if (gn === targetGroupName!.toLowerCase()) return true;
    if (targetGroupName === 'Bispado') {
      return gn === 'presidência do ramo' || gn === 'presidencia do ramo';
    }
    if (targetGroupName === 'Secretários') {
      return gn === 'secretarias' || gn === 'secretaria' || gn === 'secretarios';
    }
    if (targetGroupName === 'Quórum de Élderes') {
      return gn === 'quorum de elderes';
    }
    if (targetGroupName === 'Conselho da Ala') {
      return gn === 'conselho do ramo' || gn === 'conselho do grupo' || gn === 'obra missionária';
    }
    return false;
  });

  if (!group && targetGroupName === 'Membros do Sumo') {
    leadership.unshift({
      id: `lg_${calling.unitId}_membros_do_sumo`,
      groupName: 'Membros do Sumo',
      positions: [
        { id: `pos_sumo_1`, title: 'UNIDADE', name: '', phone: '', isOpen: true },
        { id: `pos_sumo_2`, title: 'QUÓRUM DE ÉLDERES', name: '', phone: '', isOpen: true }
      ]
    });
    group = leadership[0];
  } else if (!group && isAssigned) {
    const newGroupId = `lg_${calling.unitId}_${targetGroupName
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, '_')}`;
    group = {
      id: newGroupId,
      groupName: targetGroupName,
      positions: [],
    };
    leadership.push(group);
  }

  if (!group) return false;

  let pos =
    targetGroupName === 'Secretários'
      ? group.positions.find(
          (p) =>
            normalizeSecretaryPositionTitle(p.title) ===
            normalizeSecretaryPositionTitle(targetTitle)
        )
      : group.positions.find((p) => p.title.toLowerCase() === targetTitle.toLowerCase());

  if (!pos && targetGroupName === 'Secretários' && isAssigned) {
    pos = {
      id: `pos_sec_${calling.id}`,
      title: targetTitle,
      name: '',
      phone: '',
      isOpen: false,
    };
    group.positions.push(pos);
  } else if (!pos && isAssigned) {
    const slug = targetTitle
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '_');
    pos = {
      id: `pos_${calling.unitId}_${slug}`,
      title: targetTitle,
      name: '',
      phone: '',
      isOpen: false,
    };
    group.positions.push(pos);
  }

  if (!pos) return false;

  const nextName = isAssigned ? calling.memberName!.trim() : '';
  const nextMemberId = isAssigned ? calling.memberId : undefined;
  const prevName = pos.isOpen ? '' : (pos.name?.trim() || '');
  const isMemberChanged =
    (pos.memberId || undefined) !== nextMemberId ||
    prevName.toLowerCase() !== nextName.toLowerCase();

  pos.name = nextName;
  pos.memberId = nextMemberId;
  pos.isOpen = !isAssigned;

  if (!isAssigned) {
    pos.phone = '';
    pos.designation = undefined;
  } else {
    if (isMemberChanged) {
      // Limpa telefone e designação do líder anterior antes de resolver os do novo líder
      pos.phone = '';
      pos.designation = undefined;
    }

    if (calling.designation !== undefined) {
      pos.designation = calling.designation?.trim() || undefined;
    }

    let phone = '';
    if (calling.memberId && members) {
      const m = members.find(item => item.id === calling.memberId);
      if (m?.phone && !isFakeOrPlaceholderPhone(m.phone)) phone = m.phone;
    } else if (calling.memberName && members) {
      const m = members.find(item => item.fullName.toLowerCase().trim() === calling.memberName!.toLowerCase().trim());
      if (m?.phone && !isFakeOrPlaceholderPhone(m.phone)) phone = m.phone;
    }
    if (phone) {
      pos.phone = phone;
    }
  }

  return true;
}

export interface SyncLeadershipToCallingsOptions {
  preserveCallingAssignments?: boolean;
  allowClearMemberPhone?: boolean;
}

/**
 * Sincroniza a liderança da unidade para a lista de chamados e atualiza o telefone do perfil do membro.
 */
export function syncLeadershipToCallings(
  leadership: LeadershipGroup[],
  callings: UnitCalling[],
  unitId: string,
  members?: Member[],
  options?: SyncLeadershipToCallingsOptions
): { updatedCallings: UnitCalling[]; modifiedMembers: Member[] } {
  const clone = [...callings];
  const modifiedMembers: Member[] = [];
  const now = new Date().toISOString();
  const preserveCallingAssignments = Boolean(options?.preserveCallingAssignments);
  const allowClearMemberPhone = Boolean(options?.allowClearMemberPhone);
  const assignedCallingIds = new Set<string>();

  for (const group of leadership) {
    const groupNameNorm = group.groupName.trim().toLowerCase();
    for (const pos of group.positions || []) {
      const posTitleNorm = pos.title.trim().toLowerCase();
      let matchedCalling: UnitCalling | undefined;

      if (groupNameNorm === 'membros do sumo' || groupNameNorm === 'membros do sumo conselho' || groupNameNorm === 'sumo conselho') {
        matchedCalling = clone.find(c => {
          const org = c.organization.trim().toLowerCase();
          const t = c.title.trim().toLowerCase();
          const isSumoOrg = org === 'membros do sumo' || org === 'membros do sumo conselho' || org === 'sumo conselho';
          if (!isSumoOrg) return false;
          if (posTitleNorm === 'unidade') return t === 'unidade';
          return t.includes('quórum') || t.includes('quorum') || t.includes('élderes') || t.includes('elderes');
        });
      } else if (groupNameNorm === 'bispado' || groupNameNorm === 'presidência do ramo' || groupNameNorm === 'presidencia do ramo') {
        matchedCalling = clone.find(c => {
          const org = c.organization.trim().toLowerCase();
          const t = c.title.trim().toLowerCase();
          const isBispadoOrg = org.includes('bispado') || org.includes('presidência do ramo') || org.includes('presidencia do ramo');
          if (!isBispadoOrg) return false;
          if (posTitleNorm === 'bispo' || posTitleNorm === 'presidente do ramo') {
            return t === 'bispo' || t === 'presidente do ramo';
          }
          if (posTitleNorm.includes('primeiro conselheiro')) return t.includes('primeiro conselheiro');
          if (posTitleNorm.includes('segundo conselheiro')) return t.includes('segundo conselheiro');
          return false;
        });
      } else if (groupNameNorm === 'secretários' || groupNameNorm === 'secretarios' || groupNameNorm === 'secretarias' || groupNameNorm === 'secretaria') {
        matchedCalling = clone.find(c => {
          const org = c.organization.trim().toLowerCase();
          const isSecOrg = org === 'secretaria' || org === 'secretários' || org === 'secretarios' || org.includes('bispado') || org.includes('presidência do ramo') || org.includes('presidencia do ramo');
          return isSecOrg && c.title.trim().toLowerCase() === posTitleNorm;
        });
      } else if (groupNameNorm === 'quórum de élderes' || groupNameNorm === 'quorum de elderes') {
        matchedCalling = clone.find(c => {
          const org = c.organization.trim().toLowerCase();
          const t = c.title.trim().toLowerCase();
          if (org !== 'quórum de élderes' && org !== 'quorum de elderes') return false;
          if (posTitleNorm === 'presidente') return t === 'presidente' || t === 'presidente do quórum de élderes' || t === 'presidente do quorum de elderes';
          if (posTitleNorm.includes('primeiro conselheiro')) return t.includes('primeiro conselheiro');
          if (posTitleNorm.includes('segundo conselheiro')) return t.includes('segundo conselheiro');
          if (posTitleNorm.includes('secretário') || posTitleNorm.includes('secretario')) return (t.includes('secretário') || t.includes('secretario')) && !t.includes('assistente');
          return false;
        });
      } else if (groupNameNorm === 'conselho da ala' || groupNameNorm === 'conselho do ramo' || groupNameNorm === 'conselho do grupo' || groupNameNorm === 'obra missionária') {
        matchedCalling = clone.find(c => {
          const org = c.organization.trim().toLowerCase();
          const t = c.title.trim().toLowerCase();
          if (posTitleNorm.includes('sociedade de socorro')) {
            return org === 'sociedade de socorro' && t.includes('presidente');
          }
          if (posTitleNorm.includes('moças') || posTitleNorm.includes('mocas')) {
            return (org === 'moças' || org === 'mocas') && t.includes('presidente');
          }
          if (posTitleNorm.includes('primária') || posTitleNorm.includes('primaria')) {
            return (org === 'primária' || org === 'primaria') && t.includes('presidente');
          }
          if (posTitleNorm.includes('escola dominical')) {
            return org === 'escola dominical' && t.includes('presidente');
          }
          if (posTitleNorm.includes('missão') || posTitleNorm.includes('missao')) {
            return (org === 'missionários de ala' || org === 'missionários de ramo' || org === 'obra missionária') && (t.includes('missão') || t.includes('missao'));
          }
          return false;
        });
      }

      const isAssigned = !pos.isOpen && Boolean(pos.name?.trim()) && pos.name?.trim() !== 'Chamado em Aberto';
      
      let effectiveMemberId = pos.memberId;
      if (isAssigned && !effectiveMemberId && members) {
        const found = members.find(m => m.fullName.toLowerCase().trim() === pos.name!.toLowerCase().trim());
        if (found) effectiveMemberId = found.id;
      }

      // Atualiza ou limpa o telefone diretamente no cadastro do membro
      if (isAssigned && effectiveMemberId && members) {
        const member = members.find(m => m.id === effectiveMemberId);
        if (member) {
          const hasValidPosPhone = Boolean(pos.phone?.trim()) && !isFakeOrPlaceholderPhone(pos.phone);
          if (hasValidPosPhone) {
            const cleanPhone = normalizarTelefoneBrasil(pos.phone);
            if (cleanPhone && member.phone !== cleanPhone) {
              member.phone = cleanPhone;
              member.updatedAt = now;
              if (!modifiedMembers.some(m => m.id === member.id)) {
                modifiedMembers.push(member);
              }
            }
          } else if (allowClearMemberPhone && member.phone) {
            member.phone = undefined;
            member.updatedAt = now;
            if (!modifiedMembers.some(m => m.id === member.id)) {
              modifiedMembers.push(member);
            }
          }
        }
      }

      if (matchedCalling) {
        if (preserveCallingAssignments) {
          // A área de Chamados decide quem ocupa o cargo; o Perfil propaga apenas a designação.
          const isCallingAssigned = Boolean(matchedCalling.memberName?.trim());
          const nextDesignation = isCallingAssigned ? (pos.designation?.trim() || undefined) : undefined;
          if (matchedCalling.designation !== nextDesignation) {
            matchedCalling.designation = nextDesignation;
            matchedCalling.updatedAt = now;
          }
        } else if (isAssigned) {
          assignedCallingIds.add(matchedCalling.id);
          matchedCalling.memberName = pos.name!.trim();
          matchedCalling.memberId = effectiveMemberId;
          matchedCalling.designation = pos.designation?.trim() || undefined;
          if (!matchedCalling.dateAssigned) {
            matchedCalling.dateAssigned = formatLocalDate(new Date());
          }
          matchedCalling.updatedAt = now;
        } else if (!assignedCallingIds.has(matchedCalling.id)) {
          matchedCalling.memberName = undefined;
          matchedCalling.memberId = undefined;
          matchedCalling.dateAssigned = undefined;
          matchedCalling.designation = undefined;
          matchedCalling.updatedAt = now;
        }
      } else if (isAssigned && !preserveCallingAssignments) {
        // Se o chamado ainda não existe na lista (ex: Membros do Sumo ainda não semeado), cria!
        let orgName = group.groupName;
        if (groupNameNorm.includes('sumo')) orgName = 'Membros do Sumo';
        else if (groupNameNorm.includes('bispado')) orgName = 'Bispado e Secretários';
        
        clone.push({
          id: `calling_${unitId}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
          unitId,
          organization: orgName,
          title: pos.title,
          memberName: pos.name!.trim(),
          memberId: effectiveMemberId,
          designation: pos.designation?.trim() || undefined,
          dateAssigned: formatLocalDate(new Date()),
          isCustom: false,
          createdAt: now,
          updatedAt: now,
        });
      }
    }
  }

  return { updatedCallings: clone, modifiedMembers };
}

