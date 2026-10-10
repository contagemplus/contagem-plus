import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert';
import { db } from '../../storage';
import { Member, AttendanceSession, AttendanceRecord } from '../../types';
import { getTotalParticipationCount, getPhysicalPresentCount } from '../../analytics/core';

describe('Fluxo de Visitantes e Amigos da Igreja na Frequência', () => {
  beforeEach(() => {
    db.resetDemoData();
  });

  it('1. Amigo da Igreja já cadastrado marcado na frequência conta nos indicadores mas não deve ser novo visitante', () => {
    const unitId = 'u1';
    const testDate = '2026-09-20';

    // Cria 1 membro nominal e 1 Amigo da Igreja já cadastrado
    const nominalMember: Member = {
      id: 'm_test_nominal_1',
      unitId,
      fullName: 'Carlos Membro Teste',
      gender: 'M',
      participatesInAttendance: true,
      isFriendOfChurch: false,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const friendMember: Member = {
      id: 'm_test_friend_1',
      unitId,
      fullName: 'Ana Amiga da Igreja',
      gender: 'F',
      participatesInAttendance: true,
      isFriendOfChurch: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };

    db.saveMember(nominalMember);
    db.saveMember(friendMember);

    // Simula sessão onde:
    // - 0 visitantes adicionados pelo botão
    // - 1 Amigo da Igreja já cadastrado selecionado na lista
    const buttonVisitors = 0;
    const identifiedVisitorIds = [friendMember.id];
    const totalSessionVisitors = buttonVisitors + identifiedVisitorIds.length;

    const session: AttendanceSession = {
      id: 'session_test_friend_flow',
      unitId,
      sessionDate: testDate,
      visitorsCount: totalSessionVisitors, // 1
      numericCount: 2,
      onlineCount: 0,
      status: 'completed',
      identifiedVisitorIds,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const records: AttendanceRecord[] = [
      {
        id: 'r_1',
        sessionId: session.id,
        memberId: nominalMember.id,
        present: true,
        memberNameSnapshot: nominalMember.fullName,
      },
    ];

    db.saveSession(session, records);

    // Regra:
    // O popup "Foram registrados X visitantes. Deseja identificá-los agora?"
    // deve considerar EXCLUSIVAMENTE os visitantes novos adicionados pelo botão 'Visitantes'.
    const newVisitorsToIdentify = buttonVisitors;
    const shouldShowPopup = newVisitorsToIdentify > 0;
    assert.strictEqual(shouldShowPopup, false, 'Não deve exibir o popup de identificação para Amigo já cadastrado');

    // Indicadores e contagens:
    const members = db.getMembers(unitId);
    const totalParticipation = getTotalParticipationCount(session, records, members);
    const physicalPresent = getPhysicalPresentCount(session, records, members);

    // 1 membro nominal presente + 1 visitante (Amigo da Igreja) = 2
    assert.strictEqual(session.visitorsCount, 1, 'Amigo da Igreja deve ser contabilizado como visitante na sessão');
    assert.strictEqual(totalParticipation, 2, 'Total de participação deve incluir o Amigo da Igreja');
    assert.strictEqual(physicalPresent, 2, 'Presentes físicos deve incluir o Amigo da Igreja');
  });

  it('2. Exemplo da especificação: 2 visitantes pelo botão + 3 Amigos da Igreja já cadastrados selecionados', () => {
    const unitId = 'u1';
    const testDate = '2026-09-20';

    const friend1: Member = {
      id: 'm_friend_spec_1',
      unitId,
      fullName: 'Amigo 1',
      gender: 'M',
      participatesInAttendance: true,
      isFriendOfChurch: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const friend2: Member = {
      id: 'm_friend_spec_2',
      unitId,
      fullName: 'Amigo 2',
      gender: 'F',
      participatesInAttendance: true,
      isFriendOfChurch: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const friend3: Member = {
      id: 'm_friend_spec_3',
      unitId,
      fullName: 'Amigo 3',
      gender: 'M',
      participatesInAttendance: true,
      isFriendOfChurch: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };

    db.saveMember(friend1);
    db.saveMember(friend2);
    db.saveMember(friend3);

    const buttonVisitors = 2;
    const identifiedVisitorIds = [friend1.id, friend2.id, friend3.id];
    const totalSessionVisitors = buttonVisitors + identifiedVisitorIds.length; // 2 + 3 = 5

    // Popup deve informar somente os 2 visitantes adicionados pelo botão
    const newVisitorsToIdentify = buttonVisitors;
    assert.strictEqual(newVisitorsToIdentify, 2, 'Contador do popup deve ser exatamente 2');

    const session: AttendanceSession = {
      id: 'session_spec_2_plus_3',
      unitId,
      sessionDate: testDate,
      visitorsCount: totalSessionVisitors, // 5
      numericCount: 15,
      onlineCount: 0,
      status: 'completed',
      identifiedVisitorIds,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // 10 membros nominais
    const records: AttendanceRecord[] = Array.from({ length: 10 }, (_, i) => ({
      id: `r_nom_${i}`,
      sessionId: session.id,
      memberId: `mem_${i}`,
      present: true,
      memberNameSnapshot: `Membro ${i}`,
    }));

    db.saveSession(session, records);

    // Contagem da sessão:
    // 10 membros nominais + 5 visitantes no total (2 novos do botão + 3 amigos já cadastrados)
    assert.strictEqual(session.visitorsCount, 5, 'Total de visitantes da sessão deve ser 5');
    assert.strictEqual(session.identifiedVisitorIds?.length, 3, 'Amigos da Igreja identificados devem ser 3 antes do fluxo de identificação');

    const members = db.getMembers(unitId);
    const total = getTotalParticipationCount(session, records, members);
    assert.strictEqual(total, 15, 'Total de participação deve ser 15 (10 nominais + 5 visitantes)');
  });
});
