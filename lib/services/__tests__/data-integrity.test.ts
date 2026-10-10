import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert';
import { db } from '../../storage';
import { Member, UnitFamily } from '../../types';

describe('Data Integrity and Model Consistency', () => {
  beforeEach(() => {
    if (typeof globalThis.localStorage !== 'undefined') {
      globalThis.localStorage.removeItem('contagem_plus_data_v3');
    }
    // Setup clean db
    (db as any).data = {
      stakes: [],
      units: [{ id: 'u1', name: 'Ala 1', active: true }, { id: 'u2', name: 'Ala 2', active: true }],
      members: [],
      families: [],
      groups: [],
      sessions: [],
      records: [],
      unitCallings: [],
      unitProfiles: [],
      users: []
    };
  });

  it('saveFamily lida com nomes nulos ou em branco sem falhar', () => {
    const member: Member = {
      id: 'm1', unitId: 'u1', fullName: 'John', gender: 'M', participatesInAttendance: true,
      createdAt: '2026-01-01', updatedAt: '2026-01-01'
    };
    db.saveMember(member);

    const family: UnitFamily = {
      id: 'f1',
      unitId: 'u1',
      name: '  ' as any, // Simulando dado ruim ou espaço
      leaderMemberId: 'm1',
      members: [{ memberId: 'm1', role: 'pai' }],
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01'
    };

    db.saveFamily(family);

    const saved = db.getFamily('f1');
    assert.ok(saved, 'Família deve ser salva');
    assert.strictEqual(saved?.name, '', 'Nome deve ser sanitizado para string vazia sem crashar');
  });

  it('getFamilies e getVisibleFamilies não permitem mais famílias inter-unidades (Isolamento Rígido)', () => {
    const leader: Member = {
      id: 'm-leader', unitId: 'u1', fullName: 'Líder', gender: 'M', participatesInAttendance: true,
      createdAt: '2026-01-01', updatedAt: '2026-01-01'
    };
    const spouse: Member = {
      id: 'm-spouse', unitId: 'u2', fullName: 'Cônjuge', gender: 'F', participatesInAttendance: true,
      createdAt: '2026-01-01', updatedAt: '2026-01-01'
    };

    db.saveMember(leader);
    db.saveMember(spouse);

    // Família hospedada na Ala 1 (unitId: u1), mas tentando incluir membro da Ala 2
    const family: UnitFamily = {
      id: 'f-cross',
      unitId: 'u1',
      name: 'Cross',
      leaderMemberId: 'm-leader',
      members: [
        { memberId: 'm-leader', role: 'pai' },
        { memberId: 'm-spouse', role: 'mae' }
      ],
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01'
    };

    db.saveFamily(family); // Ao salvar, o cônjuge (u2) deve ser filtrado porque a família é da u1

    // Na Ala 1
    const u1Native = db.getFamilies('u1');
    const u1Visible = db.getVisibleFamilies('u1');
    assert.strictEqual(u1Native.length, 1, 'Ala 1 possui a família');
    assert.strictEqual(u1Visible.length, 1, 'Ala 1 visualiza sua família');
    assert.strictEqual(u1Native[0].members.length, 1, 'Cônjuge de outra unidade deve ter sido removido no save');

    // Na Ala 2, a família não deve aparecer
    const u2Native = db.getFamilies('u2');
    const u2Visible = db.getVisibleFamilies('u2');
    assert.strictEqual(u2Native.length, 0, 'Ala 2 não possui a família');
    assert.strictEqual(u2Visible.length, 0, 'Ala 2 NÃO visualiza a família porque o vínculo inter-unidades não existe mais');
  });

  it('deleteUnitCalling sincroniza a remoção do profile da unidade', () => {
    // Cria um profile para não falhar
    db.saveUnitProfile({
      unitId: 'u1',
      unitType: 'ala',
      location: {},
      sacramentMeeting: { dayOfWeek: 'Domingo', time: '09:00' },
      otherMeetings: [],
      leadership: [{ id: 'bispo_grp', groupName: 'Bispado', positions: [{ id: 'b', title: 'Bispo' }] }],
      updatedAt: '2026-01-01'
    });

    db.saveUnitCalling({
      id: 'c1',
      unitId: 'u1',
      organization: 'Bispado e Secretários',
      title: 'Bispo',
      memberId: 'm1',
      memberName: 'John Doe',
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    });

    const profilesBefore = db.getUnitProfile('u1');
    const posBefore = profilesBefore?.leadership.find(l => l.groupName === 'Bispado')?.positions.find(p => p.title === 'Bispo');
    assert.strictEqual(posBefore?.memberId, 'm1', 'Calling deve sincronizar no profile da unidade');

    db.deleteUnitCalling('c1');

    const profilesAfter = db.getUnitProfile('u1');
    const posAfter = profilesAfter?.leadership.find(l => l.groupName === 'Bispado')?.positions.find(p => p.title === 'Bispo');
    assert.strictEqual(posAfter?.memberId, undefined, 'Calling deletado deve desvincular o profile da unidade');
  });
});
