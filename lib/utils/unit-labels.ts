import { UnitType } from '../types';

export function getLeadershipGroupName(groupName: string, unitType: UnitType): string {
  if (groupName === 'Membros do Sumo' || groupName === 'Membros do Sumo Conselho') {
    return 'Membros do Sumo';
  }
  if ((unitType === 'ramo' || unitType === 'grupo') && groupName === 'Bispado') {
    return 'Presidência do Ramo';
  }
  if (unitType === 'ala' && groupName === 'Presidência do Ramo') {
    return 'Bispado';
  }
  if (groupName === 'Secretarias' || groupName === 'Secretaria' || groupName === 'Secretários') {
    return 'Secretários';
  }
  if (groupName === 'Conselho da Ala' || groupName === 'Conselho do Ramo' || groupName === 'Conselho do Grupo' || groupName === 'Obra Missionária') {
    if (unitType === 'ramo') return 'Conselho do Ramo';
    if (unitType === 'grupo') return 'Conselho do Grupo';
    return 'Conselho da Ala';
  }
  return groupName;
}

export function getLeadershipPositionTitle(title: string, unitType: UnitType): string {
  const norm = title.trim().toUpperCase();
  if (norm === 'UNIDADE') return 'UNIDADE';
  if (norm === 'QUÓRUM DE ÉLDERES' || norm === 'QUORUM DE ELDERES') return 'QUÓRUM DE ÉLDERES';

  if (unitType === 'ramo' || unitType === 'grupo') {
    if (title === 'Bispo') return 'Presidente do Ramo';
    if (title === 'Secretário da Ala') return 'Secretário do Ramo';
    if (title === 'Secretário Adjunto da Ala') return 'Secretário Adjunto do Ramo';
    if (title === 'Líder da Missão da Ala') return unitType === 'grupo' ? 'Líder da Missão do Grupo' : 'Líder da Missão do Ramo';
    if (title === 'Secretário Adjunto da Ala — Registros de Membros') return 'Secretário Adjunto do Ramo — Registros de Membros';
    if (title === 'Secretário Adjunto da Ala – Registro de Membros') return 'Secretário Adjunto do Ramo – Registro de Membros';
    if (title === 'Secretário Adjunto da Ala — Finanças') return 'Secretário Adjunto do Ramo — Finanças';
    if (title === 'Secretário Adjunto Financeiro da Ala') return 'Secretário Adjunto Financeiro do Ramo';
    if (title === 'Secretário Executivo da Ala') return 'Secretário Executivo do Ramo';
    if (title === 'Secretário Executivo Assistente da Ala') return 'Secretário Executivo Assistente do Ramo';
    if (title === 'Secretário Executivo Adjunto da Ala') return 'Secretário Executivo Adjunto do Ramo';
  } else if (unitType === 'ala') {
    if (title === 'Presidente do Ramo') return 'Bispo';
    if (title === 'Secretário do Ramo') return 'Secretário da Ala';
    if (title === 'Secretário Adjunto do Ramo') return 'Secretário Adjunto da Ala';
    if (title === 'Líder da Missão do Ramo' || title === 'Líder da Missão do Grupo') return 'Líder da Missão da Ala';
    if (title === 'Secretário Adjunto do Ramo — Registros de Membros') return 'Secretário Adjunto da Ala — Registros de Membros';
    if (title === 'Secretário Adjunto do Ramo – Registro de Membros') return 'Secretário Adjunto da Ala – Registro de Membros';
    if (title === 'Secretário Adjunto do Ramo — Finanças') return 'Secretário Adjunto da Ala — Finanças';
    if (title === 'Secretário Adjunto Financeiro do Ramo') return 'Secretário Adjunto Financeiro da Ala';
    if (title === 'Secretário Executivo do Ramo') return 'Secretário Executivo da Ala';
    if (title === 'Secretário Executivo Assistente do Ramo') return 'Secretário Executivo Assistente da Ala';
    if (title === 'Secretário Executivo Adjunto do Ramo') return 'Secretário Executivo Adjunto da Ala';
  }
  return title;
}

export function getSumoRoleDisplayTitle(title: string): string {
  const norm = title.trim().toUpperCase();
  if (norm === 'UNIDADE') return 'Sumo Conselheiro — Unidade';
  if (norm === 'QUÓRUM DE ÉLDERES' || norm === 'QUORUM DE ELDERES') return 'Sumo Conselheiro — Quórum de Élderes';
  return title;
}

export function shouldDisplayLeadershipPosition(
  groupName: string,
  pos: { title: string; name?: string; isOpen?: boolean }
): boolean {
  const isFilled = !pos.isOpen && Boolean(pos.name?.trim()) && pos.name?.trim() !== 'Chamado em Aberto';
  if (isFilled) return true;

  const normalizedGroup = groupName.trim().toLowerCase();
  const normalizedTitle = pos.title.trim().toLowerCase();

  const isSumo =
    normalizedGroup === 'membros do sumo' ||
    normalizedGroup === 'membros do sumo conselho' ||
    normalizedGroup === 'sumo conselho';

  if (isSumo) {
    return (
      normalizedTitle === 'unidade' ||
      normalizedTitle.includes('quórum') ||
      normalizedTitle.includes('quorum') ||
      normalizedTitle.includes('élderes') ||
      normalizedTitle.includes('elderes')
    );
  }

  const isBispado =
    normalizedGroup === 'bispado' ||
    normalizedGroup === 'presidência do ramo' ||
    normalizedGroup === 'presidencia do ramo' ||
    normalizedGroup === 'presidência' ||
    normalizedGroup === 'presidencia';

  if (isBispado) {
    return (
      normalizedTitle === 'bispo' ||
      normalizedTitle === 'presidente do ramo' ||
      normalizedTitle === 'presidente' ||
      normalizedTitle === 'primeiro conselheiro' ||
      normalizedTitle === 'segundo conselheiro'
    );
  }

  const isQuorum =
    normalizedGroup === 'quórum de élderes' ||
    normalizedGroup === 'quorum de elderes';

  if (isQuorum) {
    return (
      normalizedTitle === 'presidente' ||
      normalizedTitle === 'presidente do quórum de élderes' ||
      normalizedTitle === 'presidente do quorum de elderes' ||
      normalizedTitle === 'primeiro conselheiro' ||
      normalizedTitle === 'segundo conselheiro'
    );
  }

  return false;
}

