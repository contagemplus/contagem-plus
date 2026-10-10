import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { 
  seedDefaultCallingsForUnit, 
  groupCallingsByOrganization, 
  getOrganizationIcon,
  DEFAULT_CALLINGS_TEMPLATE
} from '../callings';
import { db } from '../../storage';
import { UnitCalling, UnitProfile, Member } from '../../types';

describe('Chamados (Unit Callings) Service & Storage', () => {
  it('deve gerar template padrão com todas as organizações e cargos da Igreja', () => {
    const orgs = DEFAULT_CALLINGS_TEMPLATE.map(t => t.organization);
    assert.ok(orgs.includes('Bispado'));
    assert.ok(orgs.includes('Sociedade de Socorro'));
    assert.ok(orgs.includes('Quórum de Élderes'));
    assert.ok(orgs.includes('Primária'));
    assert.ok(orgs.includes('Moças'));
    assert.ok(orgs.includes('Escola Dominical'));
    assert.ok(orgs.includes('Secretaria'));
    assert.ok(orgs.includes('Música'));

    // Verifica cargos específicos do Bispado
    const bispado = DEFAULT_CALLINGS_TEMPLATE.find(t => t.organization === 'Bispado');
    assert.ok(bispado?.titles.includes('Bispo'));
    assert.ok(bispado?.titles.includes('Primeiro Conselheiro'));
    assert.ok(bispado?.titles.includes('Segundo Conselheiro'));

    // Verifica música
    const musica = DEFAULT_CALLINGS_TEMPLATE.find(t => t.organization === 'Música');
    assert.ok(musica?.titles.includes('Regente'));
  });

  it('deve semear chamados vinculando líderes já existentes no Perfil da Unidade', () => {
    const mockProfile: UnitProfile = {
      unitId: 'unit_test_1',
      unitType: 'ala',
      location: {},
      sacramentMeeting: { dayOfWeek: 'Domingo', time: '10:00' },
      otherMeetings: [],
      leadership: [
        {
          id: 'grp_bisp',
          groupName: 'Bispado',
          positions: [
            { id: 'pos_b1', title: 'Bispo', name: 'João Silva', memberId: 'mem_1', isOpen: false },
            { id: 'pos_b2', title: 'Primeiro Conselheiro', name: 'Carlos Santos', memberId: 'mem_2', isOpen: false },
          ]
        },
        {
          id: 'grp_conselho',
          groupName: 'Conselho da Ala',
          positions: [
            { id: 'pos_c1', title: 'Presidente da Sociedade de Socorro', name: 'Maria Souza', memberId: 'mem_3', isOpen: false }
          ]
        }
      ],
      updatedAt: new Date().toISOString()
    };

    const callings = seedDefaultCallingsForUnit('unit_test_1', mockProfile);
    assert.ok(callings.length > 0);

    const bispo = callings.find(c => c.organization.includes('Bispado') && c.title === 'Bispo');
    assert.equal(bispo?.memberName, 'João Silva');
    assert.equal(bispo?.memberId, 'mem_1');

    const presSS = callings.find(c => c.organization === 'Sociedade de Socorro' && c.title === 'Presidente');
    assert.equal(presSS?.memberName, 'Maria Souza');
    assert.equal(presSS?.memberId, 'mem_3');

    // Chamado vago
    const segConselheiro = callings.find(c => c.organization.includes('Bispado') && c.title.includes('Segundo Conselheiro'));
    assert.equal(segConselheiro?.memberName, undefined);
    assert.equal(segConselheiro?.memberId, undefined);
  });

  it('deve agrupar chamados por organização com contadores corretos', () => {
    const mockCallings: UnitCalling[] = [
      {
        id: 'c1',
        unitId: 'u_test',
        organization: 'Bispado',
        title: 'Bispo',
        memberName: 'Bispo João',
        memberId: 'm1',
        createdAt: '',
        updatedAt: ''
      },
      {
        id: 'c2',
        unitId: 'u_test',
        organization: 'Bispado',
        title: 'Primeiro Conselheiro',
        createdAt: '',
        updatedAt: ''
      },
      {
        id: 'c3',
        unitId: 'u_test',
        organization: 'Música',
        title: 'Regente',
        memberName: 'Ana Silva',
        memberId: 'm2',
        createdAt: '',
        updatedAt: ''
      }
    ];

    const grouped = groupCallingsByOrganization(mockCallings);
    assert.equal(grouped.length, 2);

    const bispadoGroup = grouped.find(g => g.organization === 'Bispado');
    assert.equal(bispadoGroup?.totalCallings, 2);
    assert.equal(bispadoGroup?.assignedCallings, 1);
    assert.equal(bispadoGroup?.vacantCallings, 1);

    const musicaGroup = grouped.find(g => g.organization === 'Música');
    assert.equal(musicaGroup?.totalCallings, 1);
    assert.equal(musicaGroup?.assignedCallings, 1);
    assert.equal(musicaGroup?.vacantCallings, 0);
  });

  it('deve retornar o ícone correto para cada organização', () => {
    assert.equal(getOrganizationIcon('Bispado'), 'shield_person');
    assert.equal(getOrganizationIcon('Sociedade de Socorro'), 'volunteer_activism');
    assert.equal(getOrganizationIcon('Música'), 'music_note');
    assert.equal(getOrganizationIcon('Outra Qualquer'), 'groups');
  });

  it('deve persistir chamado sem pessoa (chamado vago) e permitir remoção de membro sem histórico', () => {
    const unitId = 'u_storage_test';
    const testCalling: UnitCalling = {
      id: 'call_test_1',
      unitId,
      organization: 'Primária',
      title: 'Presidente',
      memberName: 'Fernanda Lima',
      memberId: 'mem_f1',
      dateAssigned: '2024-01-15',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    db.saveUnitCalling(testCalling);
    let memberCallings = db.getMemberCallings(unitId, 'mem_f1');
    assert.equal(memberCallings.length, 1);
    assert.equal(memberCallings[0].title, 'Presidente');

    // Agora remove o membro (deixando o chamado vazio/vago)
    const vacantCalling: UnitCalling = {
      ...testCalling,
      memberName: undefined,
      memberId: undefined,
    };
    db.saveUnitCalling(vacantCalling);

    // O membro agora não deve mais possuir nenhum chamado atribuído
    memberCallings = db.getMemberCallings(unitId, 'mem_f1');
    assert.equal(memberCallings.length, 0);

    // O chamado na unidade continua existindo, apenas sem membro
    const unitCallings = db.getUnitCallings(unitId);
    const primPres = unitCallings.find(c => c.id === 'call_test_1');
    assert.ok(primPres);
    assert.equal(primPres?.memberName, undefined);
    assert.equal(primPres?.memberId, undefined);
  });

  it('deve sincronizar com UnitProfile ao salvar um chamado do Bispado', () => {
    const unitId = 'u_sync_test';
    const profile: UnitProfile = {
      unitId,
      unitType: 'ala',
      location: {},
      sacramentMeeting: { dayOfWeek: 'Domingo', time: '10:00' },
      otherMeetings: [],
      leadership: [
        {
          id: 'grp_b1',
          groupName: 'Bispado',
          positions: [
            { id: 'pos_bispo', title: 'Bispo', isOpen: true, name: '' }
          ]
        }
      ],
      updatedAt: new Date().toISOString()
    };
    db.saveUnitProfile(profile);

    // Salva chamado no módulo Chamados
    const calling: UnitCalling = {
      id: 'calling_sync_1',
      unitId,
      organization: 'Bispado',
      title: 'Bispo',
      memberName: 'Novo Bispo Teste',
      memberId: 'm_bispo',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    db.saveUnitCalling(calling);

    // Verifica que o UnitProfile agora reflete o Bispo
    const updatedProfile = db.getUnitProfile(unitId);
    const bispoPos = updatedProfile?.leadership.find(g => g.groupName === 'Bispado')?.positions.find(p => p.title === 'Bispo');
    assert.equal(bispoPos?.name, 'Novo Bispo Teste');
    assert.equal(bispoPos?.memberId, 'm_bispo');
    assert.equal(bispoPos?.isOpen, false);
  });
});
