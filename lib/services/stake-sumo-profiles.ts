import { StakeSumoProfile, StakeSumoResponsibility } from '../types';
import { db } from '../storage';

export function getStakeSumoProfiles(stakeId: string) {
  return db.getStakeSumoProfiles(stakeId);
}

export function saveStakeSumoProfile(profile: StakeSumoProfile) {
  db.saveStakeSumoProfile(profile);
}

export const SUMO_RESPONSIBILITY_OPTIONS: {type: StakeSumoResponsibility['type']; code:string; label:string}[] = [
  {type:'VA', code:'VA1', label:'VA1 - Frequência na Reunião Sacramental'},
  {type:'VA', code:'VA2', label:'VA2 - Membros Participantes'},
  {type:'VA', code:'VA3', label:'VA3 - Membros Retornando'},
  {type:'VA', code:'VA4', label:'VA4 - Jejum'},
  {type:'VA', code:'VA5', label:'VA5 - Batismos de Conversos'},
  {type:'VA', code:'VA6', label:'VA6 - Missionários Servindo'},
  {type:'VA', code:'VA7', label:'VA7 - Recomendações para o Templo'},
  {type:'RT', code:'RT1', label:'RT1 - Pessoas Seladas ao Cônjuge'},
  {type:'RT', code:'RT2', label:'RT2 - Recomendações para o Templo'},
  {type:'RT', code:'RT3', label:'RT3 - Futuros Missionários'},
  {type:'RT', code:'RT4', label:'RT4 - Sacerdócio de Melquisedeque'},
  {type:'RT', code:'RT5', label:'RT5 - Élderes em Perspectiva'},
  {type:'RT', code:'RT6', label:'RT6 - Rapazes com Ofício Adequado'},
  {type:'RT', code:'RT7', label:'RT7 - Frequência Sacramental'},
  {type:'RT', code:'RT8', label:'RT8 - Conversos Recentes'},
  {type:'RT', code:'RT9', label:'RT9 - Templo e História da Família'},
];


export const SUMO_MORDOMIA_OPTIONS = [
  'Primária','Seminário','Patrimônio','Sociedade de Socorro','Escola Dominical',
  'Retenção','Autossuficiência','Membros Adultos Solteiros','Comunicação',
  'Mais Missionário','Obra Missionária','Entrevistas de Ministração','CFS',
  'Bem-estar','Rapazes/Moças','J.A.S e Instituto','Música e Atividades'
].map(label => ({ type:'MORDOMIA' as const, code: label.toLowerCase().replace(/[^a-z0-9]+/g,'_'), label }));

export const SUMO_ORGANIZATION_OPTIONS = [
  'Bispado','Quórum de Élderes','Sociedade de Socorro','Primária',
  'Escola Dominical','Rapazes','Moças','Obra Missionária'
].map(label => ({ type:'ORGANIZACAO' as const, code: label.toLowerCase().replace(/[^a-z0-9]+/g,'_'), label }));
