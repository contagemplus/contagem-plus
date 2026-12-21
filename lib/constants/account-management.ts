/**
 * Constantes centralizadas para o módulo de Gerenciamento de Contas
 */

export const ACCESS_AREAS = [
  { value: 'estaca', label: 'Estaca Contagem' },
  { value: 'unidade', label: 'Unidade' },
] as const;

export const STAKE_CALLING_OPTIONS = [
  'Presidente da Estaca',
  'Primeiro Conselheiro',
  'Segundo Conselheiro',
  'Secretário',
  'Sumo Conselheiro',
] as const;

export const STAKE_PRESIDENCY_CALLINGS = [
  'Presidente da Estaca',
  'Primeiro Conselheiro',
  'Segundo Conselheiro',
  'Secretário',
] as const;

export const HIGH_COUNCIL_ASSIGNMENT_TYPES = [
  { value: 'unidade', label: 'Unidade — Ala/Ramo' },
  { value: 'quorum_elderes', label: 'Quórum de Élderes' },
] as const;

export const AREA_VISION_RESPONSIBILITIES = [
  { code: 'VA1', label: 'VA1 — Frequência na Reunião Sacramental' },
  { code: 'VA2', label: 'VA2 — Membros Participantes' },
  { code: 'VA3', label: 'VA3 — Membros Retornando' },
  { code: 'VA4', label: 'VA4 — Jejum' },
  { code: 'VA5', label: 'VA5 — Batismos de Conversos' },
  { code: 'VA6', label: 'VA6 — Missionários Servindo' },
  { code: 'VA7', label: 'VA7 — Recomendações para o Templo' },
] as const;

export const QUARTERLY_REPORT_RESPONSIBILITIES = [
  { code: 'RT1', label: 'RT1 — Pessoas Seladas ao Cônjuge' },
  { code: 'RT2', label: 'RT2 — Recomendações para o Templo' },
  { code: 'RT3', label: 'RT3 — Futuros Missionários' },
  { code: 'RT4', label: 'RT4 — Portadores do Sacerdócio de Melquisedeque' },
  { code: 'RT5', label: 'RT5 — Élderes em Perspectiva' },
  { code: 'RT6', label: 'RT6 — Rapazes com o Ofício Adequado' },
  { code: 'RT7', label: 'RT7 — Frequência na Reunião Sacramental' },
  { code: 'RT8', label: 'RT8 — Conversos Recentes' },
  { code: 'RT9', label: 'RT9 — Trabalho do Templo e História da Família' },
] as const;

export const STEWARDSHIP_ORGANIZATIONS = [
  { code: 'Sociedade de Socorro', label: 'Sociedade de Socorro' },
  { code: 'Obra Missionária', label: 'Obra Missionária' },
  { code: 'Mais Missionários', label: 'Mais Missionários' },
  { code: 'Retenção', label: 'Retenção' },
  { code: 'Reativação', label: 'Reativação' },
  { code: 'Primária', label: 'Primária' },
  { code: 'Seminário', label: 'Seminário' },
  { code: 'Escola Dominical', label: 'Escola Dominical' },
  { code: 'Centro do FamilySearch', label: 'Templo e História da Família / Centro do FamilySearch' },
  { code: 'JAS e Instituto', label: 'Jovens Adultos Solteiros (JAS e Instituto)' },
  { code: 'Rapazes e Moças', label: 'ORM (Rapazes e Moças)' },
  { code: 'Aprovador de despesas da estaca', label: 'Aprovador de despesas da estaca' },
  { code: 'Patrimônio', label: 'Patrimônio' },
  { code: 'Comunicação', label: 'Comunicação' },
  { code: 'Autossuficiência', label: 'Autossuficiência' },
  { code: 'Entrevistas de Ministração', label: 'Ministração (Entrevistas de Ministração)' },
  { code: 'Membros Adultos Solteiros', label: 'MAS (Membros Adultos Solteiros)' },
  { code: 'Bem-Estar', label: 'Bem-Estar' },
  { code: 'Música e Atividades', label: 'Música e Atividades' },
] as const;

export function getUnitCallingOptions(unitNameOrType?: string): string[] {
  const isRamo = unitNameOrType?.toLowerCase().includes('ramo');
  const leaderTitle = isRamo ? 'Presidente do Ramo' : 'Bispo';
  return [
    leaderTitle,
    'Primeiro Conselheiro',
    'Segundo Conselheiro',
    'Secretário',
  ];
}

export const UNIT_ACCESS_SCOPE_OPTIONS = [
  {
    value: 'full' as const,
    label: 'Acesso completo à unidade',
    description: 'Acessa todos os módulos da ala ou ramo (Início, Membros, Indicadores, Frequência e Perfil).',
  },
  {
    value: 'missionary_coordination' as const,
    label: 'Somente Coordenação Missionária Guiada',
    description: 'Acessa apenas a Coordenação Missionária Guiada da unidade, histórico individual (somente leitura) e Perfil da Unidade (somente leitura).',
  },
] as const;

export function getMissionaryOnlyCallingOptions(unitNameOrType?: string): string[] {
  const isRamo = unitNameOrType?.toLowerCase().includes('ramo');
  return [
    isRamo ? 'Líder da Missão do Ramo' : 'Líder da Missão da Ala',
    'Missionário de Ala',
    'Presidente do Quórum de Élderes',
    'Conselheiro no Quórum de Élderes',
    'Presidente da Sociedade de Socorro',
    'Conselheira na Sociedade de Socorro',
    'Líder Missionário Designado',
  ];
}
