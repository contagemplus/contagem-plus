import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { db } from '../../storage';
import { UnitCalling, UnitProfile, Member, Unit } from '../../types';
import { 
  ensureMembrosDoSumoGroup, 
  syncCallingToLeadership, 
  syncLeadershipToCallings,
  OFFICIAL_CALLING_TEMPLATES
} from '../callings';
import { getLeadershipGroupName, getLeadershipPositionTitle, shouldDisplayLeadershipPosition } from '../../utils/unit-labels';

describe('Perfil da Unidade - Membros do Sumo, Sincronização Bidirecional e Subtítulos', () => {
  const testUnitId = 'unit_test_perfil_sync';

  // 1. Membros do Sumo Card
  it('1. deve garantir que o card Membros do Sumo fique no topo (índice 0) com UNIDADE e QUÓRUM DE ÉLDERES', () => {
    const mockLeadership = [
      {
        id: 'lg_bispado',
        groupName: 'Bispado',
        positions: [
          { id: 'p1', title: 'Bispo', name: 'Bispo Teste', isOpen: false }
        ]
      }
    ];

    const result = ensureMembrosDoSumoGroup(mockLeadership, testUnitId);

    // Deve ficar no topo (acima de Bispado)
    assert.equal(result[0].groupName, 'Membros do Sumo');
    assert.equal(result[1].groupName, 'Bispado');

    // Deve conter UNIDADE e QUÓRUM DE ÉLDERES
    const titles = result[0].positions.map(p => p.title);
    assert.ok(titles.includes('UNIDADE'));
    assert.ok(titles.includes('QUÓRUM DE ÉLDERES'));

    // As posições devem ser exibidas mesmo se abertas / vagas
    assert.ok(shouldDisplayLeadershipPosition('Membros do Sumo', { title: 'UNIDADE', isOpen: true }));
    assert.ok(shouldDisplayLeadershipPosition('Membros do Sumo', { title: 'QUÓRUM DE ÉLDERES', isOpen: true }));

    // Rótulos do grupo e títulos
    assert.equal(getLeadershipGroupName('Membros do Sumo', 'ala'), 'Membros do Sumo');
    assert.equal(getLeadershipPositionTitle('UNIDADE', 'ala'), 'UNIDADE');
    assert.equal(getLeadershipPositionTitle('QUÓRUM DE ÉLDERES', 'ala'), 'QUÓRUM DE ÉLDERES');
  });

  // 2. Sincronização Chamados -> Perfil da Unidade (Puxando telefone do membro)
  it('2. deve sincronizar alteração na página de Chamados para o Perfil da Unidade e puxar telefone do perfil do membro', () => {
    // Configura membro com telefone
    const testMember: Member = {
      id: 'mem_sumo_1',
      unitId: testUnitId,
      fullName: 'Carlos Alberto Sumo',
      phone: '31988887777',
      gender: 'M',
      address: '',
      participatesInAttendance: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    db.saveMember(testMember);

    // Configura perfil da unidade
    const initialProfile: UnitProfile = {
      unitId: testUnitId,
      unitType: 'ala',
      location: { addressLine1: 'Rua Central, 100' },
      sacramentMeeting: { dayOfWeek: 'Domingo', time: '09:00' },
      otherMeetings: [],
      leadership: [
        {
          id: 'lg_bisp',
          groupName: 'Bispado',
          positions: [
            { id: 'pos_b1', title: 'Bispo', name: '', isOpen: true, phone: '' }
          ]
        }
      ],
      updatedAt: new Date().toISOString()
    };
    db.saveUnitProfile(initialProfile);

    // Salva chamado alterado na página Chamados
    const callingBispo: UnitCalling = {
      id: `calling_${testUnitId}_bispo`,
      unitId: testUnitId,
      organization: 'Bispado e Secretários',
      title: 'Bispo',
      memberId: testMember.id,
      memberName: testMember.fullName,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    db.saveUnitCalling(callingBispo);

    // Verifica que o Perfil da Unidade foi atualizado automaticamente
    const updatedProfile = db.getUnitProfile(testUnitId);
    assert.ok(updatedProfile);

    const bispadoGroup = updatedProfile?.leadership.find(g => g.groupName === 'Bispado');
    const bispoPos = bispadoGroup?.positions.find(p => p.title === 'Bispo');

    assert.equal(bispoPos?.name, 'Carlos Alberto Sumo');
    assert.equal(bispoPos?.memberId, 'mem_sumo_1');
    assert.equal(bispoPos?.isOpen, false);
    // Telefone foi puxado do perfil do membro
    assert.ok(bispoPos?.phone?.includes('98888'));
  });

  // 3. Sincronização Perfil da Unidade -> Chamados (atualizando telefone do membro e chamados)
  it('3. deve atualizar a página chamados e o telefone no cadastro do membro ao alterar no perfil da unidade', () => {
    const memberId = 'mem_sumo_2';
    const originalMember: Member = {
      id: memberId,
      unitId: testUnitId,
      fullName: 'Roberto Silva Élder',
      phone: '31977776666',
      gender: 'M',
      address: '',
      participatesInAttendance: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    db.saveMember(originalMember);

    // Cria perfil da unidade com Membros do Sumo contendo o membro e NOVO telefone
    const novoTelefone = '31999990000';
    const profileToSave: UnitProfile = {
      unitId: testUnitId,
      unitType: 'ala',
      location: {},
      sacramentMeeting: { dayOfWeek: 'Domingo', time: '10:00' },
      otherMeetings: [],
      leadership: [
        {
          id: 'lg_sumo',
          groupName: 'Membros do Sumo',
          positions: [
            {
              id: 'pos_sumo_unidade',
              title: 'UNIDADE',
              name: 'Roberto Silva Élder',
              memberId: memberId,
              phone: novoTelefone,
              isOpen: false
            },
            {
              id: 'pos_sumo_quorum',
              title: 'QUÓRUM DE ÉLDERES',
              name: '',
              isOpen: true
            }
          ]
        },
        {
          id: 'lg_bisp',
          groupName: 'Bispado',
          positions: [
            { id: 'pos_b1', title: 'Bispo', name: 'Bispo Teste', isOpen: false }
          ]
        }
      ],
      updatedAt: new Date().toISOString()
    };

    db.saveUnitProfile(profileToSave);

    // 1. Telefone do membro foi atualizado no cadastro
    const memberUpdated = db.getMember(memberId);
    assert.equal(memberUpdated?.phone, novoTelefone);

    // 2. Chamados da unidade foram sincronizados
    const callings = db.getUnitCallings(testUnitId);
    const sumoCalling = callings.find(c => c.organization === 'Membros do Sumo' && c.title === 'UNIDADE');
    assert.ok(sumoCalling, 'Chamado de Membros do Sumo deve constar na lista de chamados');
    assert.equal(sumoCalling?.memberName, 'Roberto Silva Élder');
    assert.equal(sumoCalling?.memberId, memberId);
  });

  // 4. Catálogo oficial de chamados inclui Membros do Sumo
  it('4. deve conter Membros do Sumo no catálogo oficial com UNIDADE e QUÓRUM DE ÉLDERES', () => {
    const sumoTemplates = OFFICIAL_CALLING_TEMPLATES.filter(t => t.topic === 'Membros do Sumo');
    assert.equal(sumoTemplates.length, 2);
    assert.ok(sumoTemplates.some(t => t.title === 'UNIDADE'));
    assert.ok(sumoTemplates.some(t => t.title === 'QUÓRUM DE ÉLDERES'));
  });
});
