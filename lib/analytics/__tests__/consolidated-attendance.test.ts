import { test, describe } from 'node:test';
import assert from 'node:assert';
import {
  calculateConsolidatedAttendanceForDate,
  calculateUniqueAttendanceForDate,
  getSessionNominalAttributions,
  getMemberNominalAttribution,
  getAttendanceOverlapNotice,
} from '../consolidated-attendance';
import { AttendanceSession, AttendanceRecord, Member, UnitGroup } from '../../types';

// Helpers para construir mocks limpos
function createMember(
  id: string,
  fullName: string,
  assignedGroupId?: string,
  isFriend = false
): Member {
  return {
    id,
    unitId: 'unit-barreiro',
    fullName,
    gender: 'M',
    participatesInAttendance: true,
    isFriendOfChurch: isFriend,
    assignedGroupId,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };
}

function createGroup(
  id: string,
  name: string,
  status: 'active' | 'inactive' = 'active'
): UnitGroup {
  return {
    id,
    name,
    responsibleUnitId: 'unit-barreiro',
    dayOfWeek: 'Domingo',
    time: '18:00',
    location: 'Capela',
    status,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };
}

function createSession(
  id: string,
  sessionDate: string,
  groupId?: string,
  status: 'completed' | 'no_meeting' | 'not_recorded' = 'completed',
  visitorsCount = 0,
  onlineCount = 0
): AttendanceSession {
  return {
    id,
    unitId: 'unit-barreiro',
    groupId,
    sessionDate,
    status,
    visitorsCount,
    onlineCount,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };
}

function createRecord(
  sessionId: string,
  memberId: string,
  present: boolean
): AttendanceRecord {
  return {
    id: `rec_${sessionId}_${memberId}`,
    sessionId,
    memberId,
    present,
    memberNameSnapshot: `Member ${memberId}`,
  };
}

describe('Consolidação de Presença Única por Data (calculateConsolidatedAttendanceForDate)', () => {
  const DATE = '2026-09-20';

  test('Cenário 1: Unidade sem grupo (apenas reunião principal)', () => {
    const members = [
      createMember('m1', 'Ana Silva'),
      createMember('m2', 'Bruno Souza'),
      createMember('m3', 'Carlos Dias'),
    ];

    const session = createSession('s-main', DATE, undefined, 'completed', 3, 2);

    const records = [
      createRecord('s-main', 'm1', true),
      createRecord('s-main', 'm2', true),
      createRecord('s-main', 'm3', false),
    ];

    const result = calculateConsolidatedAttendanceForDate({
      date: DATE,
      unitId: 'unit-barreiro',
      sessions: [session],
      records,
      members,
      groups: [],
    });

    assert.strictEqual(result.totalNominalPresent, 2);
    assert.deepStrictEqual(result.uniquePresentMemberIds.sort(), ['m1', 'm2']);
    assert.strictEqual(result.totalVisitors, 3);
    assert.strictEqual(result.totalOnline, 2);
    assert.strictEqual(result.totalPhysicalPresent, 5); // 2 + 3
    assert.strictEqual(result.totalParticipation, 7); // 5 + 2

    // Membro presente em sessão única
    assert.strictEqual(result.members['m1'].present, true);
    assert.strictEqual(result.members['m1'].isMainMeeting, true);
    assert.strictEqual(result.members['m1'].selectedSessionId, 's-main');
    assert.strictEqual(result.members['m1'].attributionReason, 'single_session');

    // Membro ausente
    assert.strictEqual(result.members['m3'].present, false);
    assert.strictEqual(result.members['m3'].attributionReason, 'absent');
    assert.strictEqual(result.members['m3'].selectedSessionId, undefined);

    // Breakdown
    assert.strictEqual(result.breakdown.mainMeeting.count, 2);
  });

  test('Cenário 2: Membro designado para grupo presente nas duas reuniões (Ala e Grupo)', () => {
    // João é designado para o Grupo Olhos d'Água ('group-olhos')
    const joao = createMember('m-joao', 'João Santos', 'group-olhos');
    const groupOlhos = createGroup('group-olhos', "Grupo Olhos d'Água", 'active');

    const sessionAla = createSession('s-ala', DATE, undefined);
    const sessionGrupo = createSession('s-grupo', DATE, 'group-olhos');

    // João marcou presença nas duas reuniões
    const records = [
      createRecord('s-ala', 'm-joao', true),
      createRecord('s-grupo', 'm-joao', true),
    ];

    const result = calculateConsolidatedAttendanceForDate({
      date: DATE,
      unitId: 'unit-barreiro',
      sessions: [sessionAla, sessionGrupo],
      records,
      members: [joao],
      groups: [groupOlhos],
    });

    // João deve contar apenas 1 vez
    assert.strictEqual(result.totalNominalPresent, 1);
    assert.deepStrictEqual(result.uniquePresentMemberIds, ['m-joao']);

    const presencaJoao = result.members['m-joao'];
    assert.strictEqual(presencaJoao.present, true);
    // Presença válida deve ser atribuída ao Grupo Olhos d'Água (Caso 1 das regras de negócio)
    assert.strictEqual(presencaJoao.selectedSessionId, 's-grupo');
    assert.strictEqual(presencaJoao.selectedGroupId, 'group-olhos');
    assert.strictEqual(presencaJoao.isMainMeeting, false);
    assert.strictEqual(presencaJoao.attributionReason, 'assigned_group');

    // Breakdown: 1 no grupo, 0 na reunião principal
    assert.strictEqual(result.breakdown.mainMeeting.count, 0);
    assert.strictEqual(result.breakdown.groups['group-olhos'].count, 1);
  });

  test('Cenário 3: Membro não designado presente nas duas reuniões (Ala e Grupo)', () => {
    // Maria não possui grupo designado
    const maria = createMember('m-maria', 'Maria Oliveira', undefined);
    const groupOlhos = createGroup('group-olhos', "Grupo Olhos d'Água", 'active');

    const sessionAla = createSession('s-ala', DATE, undefined);
    const sessionGrupo = createSession('s-grupo', DATE, 'group-olhos');

    // Maria marcou presença na Ala e no Grupo
    const records = [
      createRecord('s-ala', 'm-maria', true),
      createRecord('s-grupo', 'm-maria', true),
    ];

    const result = calculateConsolidatedAttendanceForDate({
      date: DATE,
      unitId: 'unit-barreiro',
      sessions: [sessionAla, sessionGrupo],
      records,
      members: [maria],
      groups: [groupOlhos],
    });

    assert.strictEqual(result.totalNominalPresent, 1);
    assert.deepStrictEqual(result.uniquePresentMemberIds, ['m-maria']);

    const presencaMaria = result.members['m-maria'];
    assert.strictEqual(presencaMaria.present, true);
    // Presença válida deve ser atribuída à Ala Barreiro (Caso 2 das regras de negócio)
    assert.strictEqual(presencaMaria.selectedSessionId, 's-ala');
    assert.strictEqual(presencaMaria.selectedGroupId, undefined);
    assert.strictEqual(presencaMaria.isMainMeeting, true);
    assert.strictEqual(presencaMaria.attributionReason, 'main_meeting');

    // Breakdown: 1 na reunião principal, 0 no grupo
    assert.strictEqual(result.breakdown.mainMeeting.count, 1);
    assert.strictEqual(result.breakdown.groups['group-olhos'].count, 0);
  });

  test('Cenário 4: Membro designado presente somente na reunião principal', () => {
    // João é designado para o Grupo Olhos d'Água
    const joao = createMember('m-joao', 'João Santos', 'group-olhos');
    const groupOlhos = createGroup('group-olhos', "Grupo Olhos d'Água", 'active');

    const sessionAla = createSession('s-ala', DATE, undefined);
    const sessionGrupo = createSession('s-grupo', DATE, 'group-olhos');

    // João presente na Ala, ausente no Grupo
    const records = [
      createRecord('s-ala', 'm-joao', true),
      createRecord('s-grupo', 'm-joao', false),
    ];

    const result = calculateConsolidatedAttendanceForDate({
      date: DATE,
      unitId: 'unit-barreiro',
      sessions: [sessionAla, sessionGrupo],
      records,
      members: [joao],
      groups: [groupOlhos],
    });

    assert.strictEqual(result.totalNominalPresent, 1);
    const presencaJoao = result.members['m-joao'];
    assert.strictEqual(presencaJoao.present, true);
    // Presença válida atribuída à Ala Barreiro (Caso 3 das regras de negócio)
    assert.strictEqual(presencaJoao.selectedSessionId, 's-ala');
    assert.strictEqual(presencaJoao.isMainMeeting, true);
    assert.strictEqual(presencaJoao.attributionReason, 'main_meeting');

    assert.strictEqual(result.breakdown.mainMeeting.count, 1);
    assert.strictEqual(result.breakdown.groups['group-olhos'].count, 0);
  });

  test('Cenário 5: Membro presente somente no grupo', () => {
    const pedro = createMember('m-pedro', 'Pedro Ramos', undefined);
    const groupOlhos = createGroup('group-olhos', "Grupo Olhos d'Água", 'active');

    const sessionAla = createSession('s-ala', DATE, undefined);
    const sessionGrupo = createSession('s-grupo', DATE, 'group-olhos');

    // Pedro ausente na Ala, presente no Grupo
    const records = [
      createRecord('s-ala', 'm-pedro', false),
      createRecord('s-grupo', 'm-pedro', true),
    ];

    const result = calculateConsolidatedAttendanceForDate({
      date: DATE,
      unitId: 'unit-barreiro',
      sessions: [sessionAla, sessionGrupo],
      records,
      members: [pedro],
      groups: [groupOlhos],
    });

    assert.strictEqual(result.totalNominalPresent, 1);
    const presencaPedro = result.members['m-pedro'];
    assert.strictEqual(presencaPedro.present, true);
    // Presença válida atribuída ao Grupo Olhos d'Água (Caso 4 das regras de negócio)
    assert.strictEqual(presencaPedro.selectedSessionId, 's-grupo');
    assert.strictEqual(presencaPedro.selectedGroupId, 'group-olhos');
    assert.strictEqual(presencaPedro.isMainMeeting, false);
    assert.strictEqual(presencaPedro.attributionReason, 'unassigned_group');

    assert.strictEqual(result.breakdown.mainMeeting.count, 0);
    assert.strictEqual(result.breakdown.groups['group-olhos'].count, 1);
  });

  test('Cenário 6: Dois grupos vinculados à mesma unidade', () => {
    const groupOlhos = createGroup('g-olhos', "Grupo Olhos d'Água", 'active');
    const groupVale = createGroup('g-vale', 'Grupo Vale do Sol', 'active');

    const sessionAla = createSession('s-ala', DATE, undefined);
    const sessionOlhos = createSession('s-olhos', DATE, 'g-olhos');
    const sessionVale = createSession('s-vale', DATE, 'g-vale');

    // Membro 1: Designado para Vale do Sol, participou da Ala e de Vale do Sol
    const lucas = createMember('m-lucas', 'Lucas Silva', 'g-vale');
    // Membro 2: Designado para Olhos d'Água, participou de Olhos e de Vale (não foi à Ala)
    const marcos = createMember('m-marcos', 'Marcos Lima', 'g-olhos');
    // Membro 3: Sem designação, participou da Ala e dos dois grupos
    const renata = createMember('m-renata', 'Renata Souza', undefined);
    // Membro 4: Sem designação, participou apenas de Olhos e de Vale (não foi à Ala)
    const beatriz = createMember('m-beatriz', 'Beatriz Castro', undefined);

    const records = [
      // Lucas
      createRecord('s-ala', 'm-lucas', true),
      createRecord('s-vale', 'm-lucas', true),

      // Marcos
      createRecord('s-olhos', 'm-marcos', true),
      createRecord('s-vale', 'm-marcos', true),

      // Renata
      createRecord('s-ala', 'm-renata', true),
      createRecord('s-olhos', 'm-renata', true),
      createRecord('s-vale', 'm-renata', true),

      // Beatriz
      createRecord('s-olhos', 'm-beatriz', true),
      createRecord('s-vale', 'm-beatriz', true),
    ];

    const result = calculateConsolidatedAttendanceForDate({
      date: DATE,
      unitId: 'unit-barreiro',
      sessions: [sessionAla, sessionOlhos, sessionVale],
      records,
      members: [lucas, marcos, renata, beatriz],
      groups: [groupOlhos, groupVale],
    });

    // 4 membros únicos
    assert.strictEqual(result.totalNominalPresent, 4);

    // Lucas: designado para Vale do Sol -> atribuído a Vale do Sol
    assert.strictEqual(result.members['m-lucas'].selectedGroupId, 'g-vale');
    assert.strictEqual(result.members['m-lucas'].attributionReason, 'assigned_group');

    // Marcos: designado para Olhos d'Água -> atribuído a Olhos d'Água
    assert.strictEqual(result.members['m-marcos'].selectedGroupId, 'g-olhos');
    assert.strictEqual(result.members['m-marcos'].attributionReason, 'assigned_group');

    // Renata: sem designação, esteve na Ala -> atribuído à Ala (reunião principal)
    assert.strictEqual(result.members['m-renata'].isMainMeeting, true);
    assert.strictEqual(result.members['m-renata'].attributionReason, 'main_meeting');

    // Beatriz: sem designação, não foi à Ala -> atribuído a um grupo
    assert.strictEqual(result.members['m-beatriz'].isMainMeeting, false);
    assert.strictEqual(result.members['m-beatriz'].attributionReason, 'unassigned_group');

    // Breakdown soma exatamente 4
    const totalBreakdown =
      result.breakdown.mainMeeting.count +
      result.breakdown.groups['g-olhos'].count +
      result.breakdown.groups['g-vale'].count;
    assert.strictEqual(totalBreakdown, 4);
  });

  test('Cenário 7: Membro designado para grupo inativo presente na Ala e no grupo', () => {
    // Grupo inativado
    const groupInativo = createGroup('g-antigo', 'Grupo Antigo', 'inactive');
    const membro = createMember('m-antigo', 'Membro Antigo', 'g-antigo');

    const sessionAla = createSession('s-ala', DATE, undefined);
    const sessionAntigo = createSession('s-antigo', DATE, 'g-antigo');

    const records = [
      createRecord('s-ala', 'm-antigo', true),
      createRecord('s-antigo', 'm-antigo', true),
    ];

    const result = calculateConsolidatedAttendanceForDate({
      date: DATE,
      unitId: 'unit-barreiro',
      sessions: [sessionAla, sessionAntigo],
      records,
      members: [membro],
      groups: [groupInativo],
    });

    // Como o grupo designado está inativo, o desempate prioriza a reunião principal
    assert.strictEqual(result.totalNominalPresent, 1);
    assert.strictEqual(result.members['m-antigo'].isMainMeeting, true);
    assert.strictEqual(result.members['m-antigo'].attributionReason, 'main_meeting');
  });

  test('Cenário 8: Visitantes somam pelas sessões sem deduplicação nominal', () => {
    const sessionAla = createSession('s-ala', DATE, undefined, 'completed', 4, 1);
    const sessionGrupo = createSession('s-grupo', DATE, 'g-olhos', 'completed', 6, 2);

    const result = calculateConsolidatedAttendanceForDate({
      date: DATE,
      unitId: 'unit-barreiro',
      sessions: [sessionAla, sessionGrupo],
      records: [],
      members: [],
      groups: [],
    });

    // Visitantes: 4 + 6 = 10
    assert.strictEqual(result.totalVisitors, 10);
    // Online: 1 + 2 = 3
    assert.strictEqual(result.totalOnline, 3);
    assert.strictEqual(result.totalPhysicalPresent, 10);
    assert.strictEqual(result.totalParticipation, 13);
  });

  test('Cenário 9: Sessões com status no_meeting ou not_recorded não contam presença', () => {
    const membro = createMember('m1', 'Membro Teste');
    const sessionNoMeeting = createSession('s-cancelada', DATE, undefined, 'no_meeting');
    const records = [createRecord('s-cancelada', 'm1', true)];

    const result = calculateConsolidatedAttendanceForDate({
      date: DATE,
      unitId: 'unit-barreiro',
      sessions: [sessionNoMeeting],
      records,
      members: [membro],
      groups: [],
    });

    assert.strictEqual(result.completedSessions.length, 0);
    assert.strictEqual(result.totalNominalPresent, 0);
    assert.strictEqual(result.members['m1'].present, false);
    assert.strictEqual(result.members['m1'].attributionReason, 'absent');
  });

  test('Cenário 10: Alias calculateUniqueAttendanceForDate produz o mesmo resultado', () => {
    assert.strictEqual(
      calculateUniqueAttendanceForDate,
      calculateConsolidatedAttendanceForDate
    );
  });

  test('Cenário 11: PARTE 2 — Atribuição nominal: Membro designado presente na Ala e no Grupo (Grupo prioritário)', () => {
    // João é membro designado para o Grupo Olhos d'Água
    const joao = createMember('m-joao', 'João Santos', 'group-olhos');
    const groupOlhos = createGroup('group-olhos', "Grupo Olhos d'Água", 'active');

    const sessionAla = createSession('s-ala', DATE, undefined);
    const sessionGrupo = createSession('s-grupo', DATE, 'group-olhos');

    // AttendanceRecords originais no banco: presença marcada em AMBAS as reuniões
    const recordAla = createRecord('s-ala', 'm-joao', true);
    const recordGrupo = createRecord('s-grupo', 'm-joao', true);
    const records = [recordAla, recordGrupo];

    // Verificar via camada de atribuição nominal na sessão da Ala
    const attributionsAla = getSessionNominalAttributions(
      's-ala',
      'unit-barreiro',
      [sessionAla, sessionGrupo],
      records,
      [joao],
      [groupOlhos]
    );
    const attrJoaoAla = attributionsAla.find(a => a.memberId === 'm-joao');
    assert.ok(attrJoaoAla);
    // Presença registrada no AttendanceRecord da Ala: SIM
    assert.strictEqual(attrJoaoAla.isRegisteredPresent, true);
    // Presença contabilizada na consolidação para esta sessão: NÃO (atribuída ao grupo designado)
    assert.strictEqual(attrJoaoAla.isCountedInConsolidation, false);
    assert.strictEqual(attrJoaoAla.attributedSessionId, 's-grupo');
    assert.strictEqual(attrJoaoAla.attributedGroupId, 'group-olhos');
    assert.strictEqual(attrJoaoAla.attributionReason, 'assigned_group');

    // Verificar via camada de atribuição nominal na sessão do Grupo
    const attributionsGrupo = getSessionNominalAttributions(
      's-grupo',
      'unit-barreiro',
      [sessionAla, sessionGrupo],
      records,
      [joao],
      [groupOlhos]
    );
    const attrJoaoGrupo = attributionsGrupo.find(a => a.memberId === 'm-joao');
    assert.ok(attrJoaoGrupo);
    // Presença registrada no AttendanceRecord do Grupo: SIM
    assert.strictEqual(attrJoaoGrupo.isRegisteredPresent, true);
    // Presença contabilizada na consolidação para esta sessão: SIM (Grupo prioritário!)
    assert.strictEqual(attrJoaoGrupo.isCountedInConsolidation, true);
    assert.strictEqual(attrJoaoGrupo.attributedSessionId, 's-grupo');
    assert.strictEqual(attrJoaoGrupo.attributionReason, 'assigned_group');

    // Confirmar que os AttendanceRecords originais continuam 100% preservados e intocados
    assert.strictEqual(recordAla.present, true);
    assert.strictEqual(recordGrupo.present, true);
  });

  test('Cenário 12: PARTE 2 — Atribuição nominal: Membro não designado presente na Ala e no Grupo (Ala prioritária)', () => {
    // Carlos é membro NÃO designado (assignedGroupId = undefined)
    const carlos = createMember('m-carlos', 'Carlos Pereira', undefined);
    const groupOlhos = createGroup('group-olhos', "Grupo Olhos d'Água", 'active');

    const sessionAla = createSession('s-ala', DATE, undefined);
    const sessionGrupo = createSession('s-grupo', DATE, 'group-olhos');

    // Carlos participou das duas reuniões
    const recordAla = createRecord('s-ala', 'm-carlos', true);
    const recordGrupo = createRecord('s-grupo', 'm-carlos', true);
    const records = [recordAla, recordGrupo];

    // Na sessão da Ala: presença registrada = SIM, contabilizada = SIM (Ala prioritária!)
    const attrCarlosAla = getMemberNominalAttribution(
      'm-carlos',
      's-ala',
      'unit-barreiro',
      [sessionAla, sessionGrupo],
      records,
      [carlos],
      [groupOlhos]
    );
    assert.ok(attrCarlosAla);
    assert.strictEqual(attrCarlosAla.isRegisteredPresent, true);
    assert.strictEqual(attrCarlosAla.isCountedInConsolidation, true);
    assert.strictEqual(attrCarlosAla.attributedSessionId, 's-ala');
    assert.strictEqual(attrCarlosAla.attributionReason, 'main_meeting');

    // Na sessão do Grupo: presença registrada = SIM, contabilizada = NÃO (Ala prioritária!)
    const attrCarlosGrupo = getMemberNominalAttribution(
      'm-carlos',
      's-grupo',
      'unit-barreiro',
      [sessionAla, sessionGrupo],
      records,
      [carlos],
      [groupOlhos]
    );
    assert.ok(attrCarlosGrupo);
    assert.strictEqual(attrCarlosGrupo.isRegisteredPresent, true);
    assert.strictEqual(attrCarlosGrupo.isCountedInConsolidation, false);
    assert.strictEqual(attrCarlosGrupo.attributedSessionId, 's-ala');
    assert.strictEqual(attrCarlosGrupo.attributionReason, 'main_meeting');

    // Histórico de ambos os AttendanceRecords permanece intacto
    assert.strictEqual(recordAla.present, true);
    assert.strictEqual(recordGrupo.present, true);
  });

  test('Cenário 13: Participations em calculateConsolidatedAttendanceForDate refletem isRegisteredPresent e isCountedInConsolidation', () => {
    const joao = createMember('m-joao', 'João Santos', 'group-olhos');
    const groupOlhos = createGroup('group-olhos', "Grupo Olhos d'Água", 'active');
    const sessionAla = createSession('s-ala', DATE, undefined);
    const sessionGrupo = createSession('s-grupo', DATE, 'group-olhos');
    const records = [
      createRecord('s-ala', 'm-joao', true),
      createRecord('s-grupo', 'm-joao', true),
    ];

    const result = calculateConsolidatedAttendanceForDate({
      date: DATE,
      unitId: 'unit-barreiro',
      sessions: [sessionAla, sessionGrupo],
      records,
      members: [joao],
      groups: [groupOlhos],
    });

    const presenca = result.members['m-joao'];
    assert.strictEqual(presenca.present, true);
    assert.strictEqual(presenca.isConsolidatedPresent, true);
    assert.strictEqual(presenca.totalRegisteredPresences, 2);
    assert.strictEqual(presenca.hasDuplicatePresence, true);

    const partAla = presenca.participations.find(p => p.sessionId === 's-ala')!;
    assert.strictEqual(partAla.isRegisteredPresent, true);
    assert.strictEqual(partAla.isCountedInConsolidation, false);

    const partGrupo = presenca.participations.find(p => p.sessionId === 's-grupo')!;
    assert.strictEqual(partGrupo.isRegisteredPresent, true);
    assert.strictEqual(partGrupo.isCountedInConsolidation, true);
  });
});

describe('Aviso de sobreposição pós-lançamento (getAttendanceOverlapNotice)', () => {
  const DATE = '2026-03-08';
  const groupOlhos = createGroup('group-olhos', "Grupo Olhos d'Água", 'active');
  const groupClosed = createGroup('group-closed', 'Grupo Encerrado', 'inactive');
  (groupClosed as any).status = 'closed';

  test('Caso 1 — NÃO mostrar aviso: Membro designado para o grupo (João) presente na Ala e no Grupo ao salvar o Grupo', () => {
    // João: assignedGroupId: Grupo Olhos d'Água
    // Presença: Ala Barreiro = presente, Grupo Olhos d'Água = presente
    // Resultado no Grupo: A presença válida é o Grupo. Não mostrar João no aviso.
    const joao = createMember('m-joao', 'João Santos', 'group-olhos');
    const sessionAla = createSession('s-ala', DATE, undefined);
    const sessionGrupo = createSession('s-grupo', DATE, 'group-olhos');
    const records = [
      createRecord('s-ala', 'm-joao', true),
      createRecord('s-grupo', 'm-joao', true),
    ];

    const notice = getAttendanceOverlapNotice({
      unitId: 'unit-barreiro',
      date: DATE,
      currentSession: sessionGrupo,
      presentMemberIds: ['m-joao'],
      sessions: [sessionAla, sessionGrupo],
      records,
      members: [joao],
      groups: [groupOlhos],
      unitName: 'Ala Barreiro',
    });

    assert.strictEqual(notice.hasOverlap, false);
    assert.strictEqual(notice.count, 0);
    assert.strictEqual(notice.overlappingMembers.length, 0);
  });

  test('Caso 2 — Mostrar aviso: Membro sem designação (Maria) presente na Ala e no Grupo ao salvar o Grupo', () => {
    // Maria: assignedGroupId: null
    // Presença: Ala Barreiro = presente, Grupo Olhos d'Água = presente
    // Resultado no Grupo: A Ala possui prioridade. Ao lançar o Grupo, mostrar aviso informando que já participou da Ala.
    const maria = createMember('m-maria', 'Maria Silva', undefined);
    const sessionAla = createSession('s-ala', DATE, undefined);
    const sessionGrupo = createSession('s-grupo', DATE, 'group-olhos');
    const records = [
      createRecord('s-ala', 'm-maria', true),
      createRecord('s-grupo', 'm-maria', true),
    ];

    const notice = getAttendanceOverlapNotice({
      unitId: 'unit-barreiro',
      date: DATE,
      currentSession: sessionGrupo,
      presentMemberIds: ['m-maria'],
      sessions: [sessionAla, sessionGrupo],
      records,
      members: [maria],
      groups: [groupOlhos],
      unitName: 'Ala Barreiro',
    });

    assert.strictEqual(notice.hasOverlap, true);
    assert.strictEqual(notice.count, 1);
    assert.strictEqual(notice.previousMeetingName, 'Ala Barreiro');
    assert.strictEqual(notice.overlappingMembers[0].memberId, 'm-maria');
    assert.strictEqual(notice.overlappingMembers[0].memberName, 'Maria Silva');
    assert.strictEqual(notice.overlappingMembers[0].attributedMeetingName, 'Ala Barreiro');
  });

  test('Caso 3 — Não mostrar aviso: Membro designado para grupo, mas participou somente da Ala', () => {
    const joao = createMember('m-joao', 'João Santos', 'group-olhos');
    const sessionAla = createSession('s-ala', DATE, undefined);
    const sessionGrupo = createSession('s-grupo', DATE, 'group-olhos');
    const records = [
      createRecord('s-ala', 'm-joao', true),
      createRecord('s-grupo', 'm-joao', false),
    ];

    // Ao salvar a Ala
    const noticeAla = getAttendanceOverlapNotice({
      unitId: 'unit-barreiro',
      date: DATE,
      currentSession: sessionAla,
      presentMemberIds: ['m-joao'],
      sessions: [sessionAla, sessionGrupo],
      records,
      members: [joao],
      groups: [groupOlhos],
      unitName: 'Ala Barreiro',
    });
    assert.strictEqual(noticeAla.hasOverlap, false);

    // Ao salvar o Grupo (João ausente)
    const noticeGrupo = getAttendanceOverlapNotice({
      unitId: 'unit-barreiro',
      date: DATE,
      currentSession: sessionGrupo,
      presentMemberIds: [],
      sessions: [sessionAla, sessionGrupo],
      records,
      members: [joao],
      groups: [groupOlhos],
      unitName: 'Ala Barreiro',
    });
    assert.strictEqual(noticeGrupo.hasOverlap, false);
  });

  test('Caso 4 — Não mostrar aviso: Membro participou somente do grupo', () => {
    const maria = createMember('m-maria', 'Maria Silva', undefined);
    const sessionAla = createSession('s-ala', DATE, undefined);
    const sessionGrupo = createSession('s-grupo', DATE, 'group-olhos');
    const records = [
      createRecord('s-ala', 'm-maria', false),
      createRecord('s-grupo', 'm-maria', true),
    ];

    const noticeGrupo = getAttendanceOverlapNotice({
      unitId: 'unit-barreiro',
      date: DATE,
      currentSession: sessionGrupo,
      presentMemberIds: ['m-maria'],
      sessions: [sessionAla, sessionGrupo],
      records,
      members: [maria],
      groups: [groupOlhos],
      unitName: 'Ala Barreiro',
    });

    assert.strictEqual(noticeGrupo.hasOverlap, false);
    assert.strictEqual(noticeGrupo.count, 0);
  });

  test('Cenário 5: Inversão temporal de membro designado ao salvar a Ala', () => {
    // João é do Grupo Olhos d'Água. Esteve no grupo de manhã e esteve na Ala à noite.
    // Ao salvar a Ala: João tem prioridade no Grupo, então na Ala a presença dele não será a consolidada.
    // O líder da Ala é informado com aviso discreto.
    const joao = createMember('m-joao', 'João Santos', 'group-olhos');
    const sessionGrupo = createSession('s-grupo', DATE, 'group-olhos');
    const sessionAla = createSession('s-ala', DATE, undefined);
    const records = [
      createRecord('s-grupo', 'm-joao', true),
      createRecord('s-ala', 'm-joao', true),
    ];

    const noticeAla = getAttendanceOverlapNotice({
      unitId: 'unit-barreiro',
      date: DATE,
      currentSession: sessionAla,
      presentMemberIds: ['m-joao'],
      sessions: [sessionGrupo, sessionAla],
      records,
      members: [joao],
      groups: [groupOlhos],
      unitName: 'Ala Barreiro',
    });

    assert.strictEqual(noticeAla.hasOverlap, true);
    assert.strictEqual(noticeAla.count, 1);
    assert.strictEqual(noticeAla.previousMeetingName, "Grupo Olhos d'Água");
  });

  test('Cenário 6: Unidade sem grupos — nenhuma sobreposição', () => {
    const pedro = createMember('m-pedro', 'Pedro Alvares', undefined);
    const sessionAla = createSession('s-ala', DATE, undefined);
    const records = [createRecord('s-ala', 'm-pedro', true)];

    const notice = getAttendanceOverlapNotice({
      unitId: 'unit-barreiro',
      date: DATE,
      currentSession: sessionAla,
      presentMemberIds: ['m-pedro'],
      sessions: [sessionAla],
      records,
      members: [pedro],
      groups: [],
      unitName: 'Ala Barreiro',
    });

    assert.strictEqual(notice.hasOverlap, false);
    assert.strictEqual(notice.count, 0);
  });

  test('Cenário 7: Grupo encerrado — não considerar como reunião ativa', () => {
    const carlos = createMember('m-carlos', 'Carlos Andrade', undefined);
    const sessionClosedGroup = createSession('s-closed', DATE, 'group-closed');
    const sessionAla = createSession('s-ala', DATE, undefined);
    const records = [
      createRecord('s-closed', 'm-carlos', true),
      createRecord('s-ala', 'm-carlos', true),
    ];

    const notice = getAttendanceOverlapNotice({
      unitId: 'unit-barreiro',
      date: DATE,
      currentSession: sessionAla,
      presentMemberIds: ['m-carlos'],
      sessions: [sessionClosedGroup, sessionAla],
      records,
      members: [carlos],
      groups: [groupClosed],
      unitName: 'Ala Barreiro',
    });

    assert.strictEqual(notice.hasOverlap, false);
    assert.strictEqual(notice.count, 0);
  });

  test('Cenário 8: Múltiplos membros sobrepostos com detalhes nominais', () => {
    const maria = createMember('m-maria', 'Maria Silva', undefined);
    const lucas = createMember('m-lucas', 'Lucas Lima', undefined);
    const sessionAla = createSession('s-ala', DATE, undefined);
    const sessionGrupo = createSession('s-grupo', DATE, 'group-olhos');
    const records = [
      createRecord('s-ala', 'm-maria', true),
      createRecord('s-ala', 'm-lucas', true),
      createRecord('s-grupo', 'm-maria', true),
      createRecord('s-grupo', 'm-lucas', true),
    ];

    const notice = getAttendanceOverlapNotice({
      unitId: 'unit-barreiro',
      date: DATE,
      currentSession: sessionGrupo,
      presentMemberIds: ['m-maria', 'm-lucas'],
      sessions: [sessionAla, sessionGrupo],
      records,
      members: [maria, lucas],
      groups: [groupOlhos],
      unitName: 'Ala Barreiro',
    });

    assert.strictEqual(notice.hasOverlap, true);
    assert.strictEqual(notice.count, 2);
    assert.strictEqual(notice.previousMeetingName, 'Ala Barreiro');
    assert.strictEqual(notice.overlappingMembers.length, 2);
    assert.deepStrictEqual(
      notice.overlappingMembers.map(m => m.memberName).sort(),
      ['Lucas Lima', 'Maria Silva']
    );
  });
});

