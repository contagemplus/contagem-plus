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
  { code: 'Obra Missionária', label: 'Obra Missionária' },
  { code: 'Retenção', label: 'Retenção' },
  { code: 'Mais Missionários', label: 'Mais Missionários' },
  { code: 'Entrevistas de Ministração', label: 'Entrevistas de Ministração' },
  { code: 'Comunicação', label: 'Comunicação' },
  { code: 'Música e Atividades', label: 'Música e Atividades' },
  { code: 'Patrimônio', label: 'Patrimônio' },
  { code: 'Autossuficiência', label: 'Autossuficiência' },
  { code: 'Bem-Estar', label: 'Bem-Estar' },
  { code: 'Centro do FamilySearch', label: 'Centro do FamilySearch' },
  { code: 'Seminário', label: 'Seminário' },
  { code: 'JAS e Instituto', label: 'JAS e Instituto' },
  { code: 'Membros Adultos Solteiros', label: 'Membros Adultos Solteiros' },
  { code: 'Escola Dominical', label: 'Escola Dominical' },
  { code: 'Primária', label: 'Primária' },
  { code: 'Rapazes e Moças', label: 'Rapazes e Moças' },
  { code: 'Sociedade de Socorro', label: 'Sociedade de Socorro' },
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
