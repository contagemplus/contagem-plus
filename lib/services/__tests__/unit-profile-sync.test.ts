import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { db } from '../../storage';
import { UnitCalling, UnitProfile, Member, Unit } from '../../types';
import { 
  ensureMembrosDoSumoGroup,
  ensureStandardLeadershipGroups,
  syncCallingToLeadership, 
  syncLeadershipToCallings,
  OFFICIAL_CALLING_TEMPLATES
} from '../callings';
import { hydrateUnitProfileLeadership } from '../../storage/profile-sync';
import { getStakeUnitProfileOverview } from '../stake-home';
import { CONTAGEM_STAKE_ID } from '../stakes';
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

  // 5. Atualização de WhatsApp não deve criar duplicidade no cadastro de membros
  it('5. deve atualizar o telefone do membro existente sem duplicar cadastro ao salvar perfil da unidade', () => {
    const memberId = 'mem_bispado_1';
    const testMember: Member = {
      id: memberId,
      unitId: testUnitId,
      fullName: 'Antônio Ferreira Bispo',
      phone: '31988881111',
      gender: 'M',
      address: '',
      participatesInAttendance: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    db.saveMember(testMember);

    const initialMembers = db.getMembers(testUnitId);
    const initialCount = initialMembers.length;

    // Altera o telefone na liderança do perfil
    const novoWhats = '31988882222';
    const currentProfile = db.getUnitProfile(testUnitId) || {
      unitId: testUnitId,
      unitType: 'ala',
      location: {},
      sacramentMeeting: { dayOfWeek: 'Domingo', time: '09:00' },
      otherMeetings: [],
      leadership: [],
      updatedAt: new Date().toISOString(),
    };

    const bispGroup = currentProfile.leadership.find(g => g.groupName === 'Bispado') || {
      id: 'lg_bisp_test',
      groupName: 'Bispado',
      positions: []
    };
    let bispoPos = bispGroup.positions.find(p => p.title === 'Bispo');
    if (!bispoPos) {
      bispoPos = { id: 'pos_bispo_1', title: 'Bispo', name: testMember.fullName, memberId, phone: novoWhats, isOpen: false };
      bispGroup.positions.push(bispoPos);
    } else {
      bispoPos.phone = novoWhats;
      bispoPos.memberId = memberId;
      bispoPos.name = testMember.fullName;
      bispoPos.isOpen = false;
    }
    if (!currentProfile.leadership.some(g => g.groupName === 'Bispado')) {
      currentProfile.leadership.push(bispGroup);
    }

    db.saveUnitProfile(currentProfile);

    // 1. Não houve duplicidade de membros
    const finalMembers = db.getMembers(testUnitId);
    assert.equal(finalMembers.length, initialCount, 'Total de membros não deve aumentar (sem duplicidade)');

    // 2. Telefone do membro foi alterado
    const updatedMember = db.getMember(memberId);
    assert.equal(updatedMember?.phone, novoWhats, 'Telefone do membro deve estar atualizado');
    assert.equal(updatedMember?.fullName, 'Antônio Ferreira Bispo');
  });

  // 6. Análise de visibilidade canônica para chamados em aberto vs preenchidos
  it('6. deve analisar e garantir quais chamados aparecem mesmo em aberto e quais não aparecem', () => {
    // 1. Membros do Sumo: APARECEM mesmo em aberto
    assert.equal(shouldDisplayLeadershipPosition('Membros do Sumo', { title: 'UNIDADE', isOpen: true, name: 'Chamado em Aberto' }), true);
    assert.equal(shouldDisplayLeadershipPosition('Membros do Sumo', { title: 'QUÓRUM DE ÉLDERES', isOpen: true, name: '' }), true);

    // 2. Bispado / Presidência do Ramo: APARECEM mesmo em aberto
    assert.equal(shouldDisplayLeadershipPosition('Bispado', { title: 'Bispo', isOpen: true, name: 'Chamado em Aberto' }), true);
    assert.equal(shouldDisplayLeadershipPosition('Bispado', { title: 'Primeiro Conselheiro', isOpen: true, name: '' }), true);
    assert.equal(shouldDisplayLeadershipPosition('Bispado', { title: 'Segundo Conselheiro', isOpen: true }), true);
    assert.equal(shouldDisplayLeadershipPosition('Presidência do Ramo', { title: 'Presidente do Ramo', isOpen: true }), true);

    // 3. Quórum de Élderes: Presidência APARECE mesmo em aberto
    assert.equal(shouldDisplayLeadershipPosition('Quórum de Élderes', { title: 'Presidente', isOpen: true, name: 'Chamado em Aberto' }), true);
    assert.equal(shouldDisplayLeadershipPosition('Quórum de Élderes', { title: 'Primeiro Conselheiro', isOpen: true }), true);
    assert.equal(shouldDisplayLeadershipPosition('Quórum de Élderes', { title: 'Segundo Conselheiro', isOpen: true }), true);

    // 4. Secretário do Quórum de Élderes: NÃO APARECE em aberto (apenas preenchido)
    assert.equal(shouldDisplayLeadershipPosition('Quórum de Élderes', { title: 'Secretário', isOpen: true }), false);
    assert.equal(shouldDisplayLeadershipPosition('Quórum de Élderes', { title: 'Secretário', name: 'Lucas Secretário', isOpen: false }), true);

    // 5. Secretários da Ala / Ramo: NÃO APARECEM em aberto (apenas preenchidos)
    assert.equal(shouldDisplayLeadershipPosition('Secretários', { title: 'Secretário da Ala', isOpen: true, name: 'Chamado em Aberto' }), false);
    assert.equal(shouldDisplayLeadershipPosition('Secretários', { title: 'Secretário Executivo da Ala', isOpen: true }), false);
    assert.equal(shouldDisplayLeadershipPosition('Secretários', { title: 'Secretário da Ala', name: 'Marcos Secretário', isOpen: false }), true);

    // 6. Conselho da Ala: NÃO APARECEM em aberto (apenas preenchidos)
    assert.equal(shouldDisplayLeadershipPosition('Conselho da Ala', { title: 'Presidente da Sociedade de Socorro', isOpen: true }), false);
    assert.equal(shouldDisplayLeadershipPosition('Conselho da Ala', { title: 'Líder da Missão da Ala', isOpen: true, name: 'Chamado em Aberto' }), false);
    assert.equal(shouldDisplayLeadershipPosition('Conselho da Ala', { title: 'Presidente das Moças', isOpen: true }), false);
    assert.equal(shouldDisplayLeadershipPosition('Conselho da Ala', { title: 'Presidente da Primária', isOpen: true }), false);
    assert.equal(shouldDisplayLeadershipPosition('Conselho da Ala', { title: 'Presidente da Escola Dominical', isOpen: true }), false);

    assert.equal(shouldDisplayLeadershipPosition('Conselho da Ala', { title: 'Presidente da Sociedade de Socorro', name: 'Ana Presidente', isOpen: false }), true);
  });

  // 7. Hidratação Supabase (leadership: []) a partir de unitCallings
  it('7. deve hidratar Perfil da Unidade a partir de unitCallings mesmo com leadership vazio (reload Supabase)', () => {
    const unitId = 'unit_test_supabase_hydration';
    const members: Member[] = [
      { id: 'syn_m1', unitId, fullName: 'Bruno Sintético Um', phone: '31990001001', gender: 'M', address: '', participatesInAttendance: true, createdAt: '', updatedAt: '' },
      { id: 'syn_m2', unitId, fullName: 'Diego Sintético Dois', phone: '31990001002', gender: 'M', address: '', participatesInAttendance: true, createdAt: '', updatedAt: '' },
      { id: 'syn_m3', unitId, fullName: 'Eduarda Sintética Três', phone: '31990001003', gender: 'F', address: '', participatesInAttendance: true, createdAt: '', updatedAt: '' },
      { id: 'syn_m4', unitId, fullName: 'Fábio Sintético Quatro', phone: '31990001004', gender: 'M', address: '', participatesInAttendance: true, createdAt: '', updatedAt: '' },
      { id: 'syn_m5', unitId, fullName: 'Gabriel Sintético Cinco', phone: '31990001005', gender: 'M', address: '', participatesInAttendance: true, createdAt: '', updatedAt: '' },
      { id: 'syn_m6', unitId, fullName: 'Helena Sintética Seis', phone: '31990001006', gender: 'F', address: '', participatesInAttendance: true, createdAt: '', updatedAt: '' },
      { id: 'syn_m7', unitId, fullName: 'Igor Sintético Sete', phone: '31990001007', gender: 'M', address: '', participatesInAttendance: true, createdAt: '', updatedAt: '' },
      { id: 'syn_m8', unitId, fullName: 'Júlia Sintética Oito', phone: '31990001008', gender: 'F', address: '', participatesInAttendance: true, createdAt: '', updatedAt: '' },
      { id: 'syn_m9', unitId, fullName: 'Lucas Sintético Nove', phone: '31990001009', gender: 'M', address: '', participatesInAttendance: true, createdAt: '', updatedAt: '' },
      { id: 'syn_m10', unitId, fullName: 'Mariana Sintética Dez', phone: '31990001010', gender: 'F', address: '', participatesInAttendance: true, createdAt: '', updatedAt: '' },
      { id: 'syn_m11', unitId, fullName: 'Natan Sintético Onze', phone: '31990001011', gender: 'M', address: '', participatesInAttendance: true, createdAt: '', updatedAt: '' },
      { id: 'syn_m12', unitId, fullName: 'Otávio Sintético Doze', phone: '31990001012', gender: 'M', address: '', participatesInAttendance: true, createdAt: '', updatedAt: '' },
    ];

    const unitCallings: UnitCalling[] = [
      // Bispado
      { id: 'c_b', unitId, organization: 'Bispado e Secretários', title: 'Bispo', memberId: 'syn_m1', memberName: 'Bruno Sintético Um', createdAt: '', updatedAt: '' },
      { id: 'c_c1', unitId, organization: 'Bispado e Secretários', title: 'Primeiro Conselheiro no Bispado', memberId: 'syn_m2', memberName: 'Diego Sintético Dois', createdAt: '', updatedAt: '' },
      // Segundo conselheiro em aberto -> deve continuar aparecendo como aberto
      { id: 'c_c2_open', unitId, organization: 'Bispado e Secretários', title: 'Segundo Conselheiro no Bispado', createdAt: '', updatedAt: '' },
      // Secretários: duplicata preenchida + aberta para validar ordenação (preenchida prevalece)
      { id: 'c_sec_exec_filled', unitId, organization: 'Bispado e Secretários', subtopic: 'Secretários', title: 'Secretário Executivo da Ala', isCustom: true, memberId: 'syn_m4', memberName: 'Fábio Sintético Quatro', createdAt: '', updatedAt: '' },
      { id: 'c_sec_exec_open', unitId, organization: 'Bispado e Secretários', subtopic: 'Secretários', title: 'Secretário Executivo da Ala', createdAt: '', updatedAt: '' },
      { id: 'c_sec_asst', unitId, organization: 'Bispado e Secretários', subtopic: 'Secretários', title: 'Secretário Executivo Assistente da Ala', isCustom: true, memberId: 'syn_m5', memberName: 'Gabriel Sintético Cinco', createdAt: '', updatedAt: '' },
      { id: 'c_sec_fin_open', unitId, organization: 'Bispado e Secretários', subtopic: 'Secretários', title: 'Secretário Adjunto Financeiro da Ala', createdAt: '', updatedAt: '' },
      // Quórum de Élderes: Secretário de Ministração NÃO pode sobrescrever Secretário do Quórum
      { id: 'c_qe_pres', unitId, organization: 'Quórum de Élderes', title: 'Presidente do Quórum de Élderes', memberId: 'syn_m7', memberName: 'Igor Sintético Sete', createdAt: '', updatedAt: '' },
      { id: 'c_qe_sec', unitId, organization: 'Quórum de Élderes', title: 'Secretário do Quórum de Élderes', memberId: 'syn_m9', memberName: 'Lucas Sintético Nove', createdAt: '', updatedAt: '' },
      { id: 'c_qe_min_sec', unitId, organization: 'Quórum de Élderes', subtopic: 'Ministrar como o Salvador', title: 'Secretário de Ministração do Quórum de Élderes', memberId: 'syn_m12', memberName: 'Otávio Sintético Doze', createdAt: '', updatedAt: '' },
      // Conselho da Ala: líderes oficiais entram; classes das Moças NÃO entram
      { id: 'c_ss', unitId, organization: 'Sociedade de Socorro', title: 'Presidente', memberId: 'syn_m3', memberName: 'Eduarda Sintética Três', createdAt: '', updatedAt: '' },
      { id: 'c_mocas_pres', unitId, organization: 'Moças', subtopic: 'Presidência das Moças', title: 'Presidente', memberId: 'syn_m6', memberName: 'Helena Sintética Seis', createdAt: '', updatedAt: '' },
      { id: 'c_mocas_classe', unitId, organization: 'Moças', subtopic: 'Guardiãs da Luz', title: 'Presidente', memberId: 'syn_m8', memberName: 'Júlia Sintética Oito', createdAt: '', updatedAt: '' },
      { id: 'c_missao', unitId, organization: 'Missionários de Ala', title: 'Líder da Missão da Ala', memberId: 'syn_m11', memberName: 'Natan Sintético Onze', createdAt: '', updatedAt: '' },
      // Chamados que NÃO devem aparecer no Perfil da Unidade
      { id: 'c_musica', unitId, organization: 'Música', title: 'Organista', memberId: 'syn_m10', memberName: 'Mariana Sintética Dez', createdAt: '', updatedAt: '' },
      { id: 'c_ed_prof', unitId, organization: 'Escola Dominical', subtopic: 'Doutrina Evangelho Casados', title: 'Professor(a) da Escola Dominical', memberId: 'syn_m10', memberName: 'Mariana Sintética Dez', createdAt: '', updatedAt: '' },
      { id: 'c_recep', unitId, organization: 'Recepcionista', title: 'Recepcionista da Ala', memberId: 'syn_m10', memberName: 'Mariana Sintética Dez', createdAt: '', updatedAt: '' },
    ];

    const emptyProfile: UnitProfile = {
      unitId,
      unitType: 'ala',
      location: {},
      sacramentMeeting: { dayOfWeek: 'Domingo', time: '09:00' },
      otherMeetings: [],
      leadership: [],
      updatedAt: new Date().toISOString(),
    };

    const hydrated = hydrateUnitProfileLeadership(emptyProfile, unitId, {
      units: [{ id: unitId, name: 'Ala Sintética Hidratação', stakeId: CONTAGEM_STAKE_ID, active: true }],
      members,
      unitCallings,
    });

    const groups = hydrated.leadership;
    assert.equal(groups[0].groupName, 'Membros do Sumo');

    const bispado = groups.find(g => g.groupName === 'Bispado');
    assert.equal(bispado?.positions.find(p => p.title === 'Bispo')?.name, 'Bruno Sintético Um');
    assert.equal(bispado?.positions.find(p => p.title === 'Bispo')?.phone, '31990001001');
    assert.equal(bispado?.positions.find(p => p.title === 'Primeiro Conselheiro')?.name, 'Diego Sintético Dois');
    assert.equal(bispado?.positions.find(p => p.title === 'Segundo Conselheiro')?.isOpen, true);

    const secretarios = groups.find(g => g.groupName === 'Secretários');
    const secVisible = (secretarios?.positions || []).filter(p => shouldDisplayLeadershipPosition('Secretários', p));
    assert.equal(secVisible.length, 2, 'Somente os 2 secretários preenchidos devem ficar visíveis');
    assert.equal(secVisible.find(p => p.title === 'Secretário Executivo da Ala')?.name, 'Fábio Sintético Quatro');
    assert.equal(secVisible.find(p => p.title === 'Secretário Executivo Assistente da Ala')?.name, 'Gabriel Sintético Cinco');

    const qe = groups.find(g => g.groupName === 'Quórum de Élderes');
    assert.equal(qe?.positions.find(p => p.title === 'Presidente')?.name, 'Igor Sintético Sete');
    assert.equal(qe?.positions.find(p => p.title === 'Secretário')?.name, 'Lucas Sintético Nove');

    const conselho = groups.find(g => g.groupName === 'Conselho da Ala');
    assert.equal(conselho?.positions.find(p => p.title === 'Presidente da Sociedade de Socorro')?.name, 'Eduarda Sintética Três');
    assert.equal(conselho?.positions.find(p => p.title === 'Presidente das Moças')?.name, 'Helena Sintética Seis');
    assert.equal(conselho?.positions.find(p => p.title === 'Líder da Missão da Ala')?.name, 'Natan Sintético Onze');
    assert.equal(conselho?.positions.find(p => p.title === 'Presidente da Primária')?.isOpen, true);
    assert.equal(conselho?.positions.find(p => p.title === 'Presidente da Escola Dominical')?.isOpen, true);

    // Chamados fora do perfil não devem gerar grupos ou posições extras
    assert.ok(!groups.some(g => g.groupName === 'Música' || g.groupName === 'Recepcionista'));
    assert.ok(!groups.flatMap(g => g.positions).some(p => p.name === 'Mariana Sintética Dez'));
  });

  // 8. Visão da Estaca (getStakeUnitProfileOverview) e Ramo com leadership vazio no banco
  it('8. deve exibir liderança hidratada de unitCallings em getStakeUnitProfileOverview (Ramo e Ala)', () => {
    const unitId = 'unit_test_ramo_overview';
    const unit: Unit = { id: unitId, name: 'Ramo Sintético Norte', stakeId: CONTAGEM_STAKE_ID, active: true };
    db.saveUnit(unit);
    db.saveMember({
      id: 'syn_r1', unitId, fullName: 'Paulo Sintético Pres', phone: '31988880001',
      gender: 'M', address: '', participatesInAttendance: true, createdAt: '', updatedAt: '',
    });
    db.saveMember({
      id: 'syn_r2', unitId, fullName: 'Renata Sintética Silva', phone: '31988880002',
      gender: 'F', address: '', participatesInAttendance: true, createdAt: '', updatedAt: '',
    });

    // Simula perfil vindo do Supabase com leadership vazio
    db.saveUnitProfile({
      unitId,
      unitType: 'ramo',
      location: { street: 'Rua Sintética', number: '10' },
      sacramentMeeting: { dayOfWeek: 'Domingo', time: '09:00' },
      otherMeetings: [],
      leadership: [],
      updatedAt: new Date().toISOString(),
    });

    db.saveUnitCalling({
      id: 'call_ramo_pres',
      unitId,
      organization: 'Presidência do Ramo e Secretários',
      title: 'Presidente do Ramo',
      memberId: 'syn_r1',
      memberName: 'Paulo Sintético Pres',
      createdAt: '',
      updatedAt: '',
    });
    db.saveUnitCalling({
      id: 'call_ramo_ss',
      unitId,
      organization: 'Sociedade de Socorro',
      title: 'Presidente',
      memberId: 'syn_r2',
      memberName: 'Renata Sintética Silva',
      createdAt: '',
      updatedAt: '',
    });

    const overview = getStakeUnitProfileOverview(unitId, { stakeId: CONTAGEM_STAKE_ID });
    assert.equal(overview.leadership.leader?.title, 'Presidente do Ramo');
    assert.equal(overview.leadership.leader?.name, 'Paulo Sintético Pres');
    assert.equal(overview.leadership.wardCouncil.length, 1);
    assert.equal(overview.leadership.wardCouncil[0].name, 'Renata Sintética Silva');

    // Agora deixa o chamado da Sociedade de Socorro vago e confirma que some do Conselho do Ramo
    db.saveUnitCalling({
      id: 'call_ramo_ss',
      unitId,
      organization: 'Sociedade de Socorro',
      title: 'Presidente',
      memberId: undefined,
      memberName: undefined,
      createdAt: '',
      updatedAt: '',
    });
    const afterVacant = getStakeUnitProfileOverview(unitId, { stakeId: CONTAGEM_STAKE_ID });
    assert.equal(afterVacant.leadership.wardCouncil.length, 0);

    // E confirma que ensureStandardLeadershipGroups gera os 5 grupos canônicos para leadership vazio
    const skeleton = ensureStandardLeadershipGroups([], 'unit_skel');
    assert.deepEqual(
      skeleton.map(g => g.groupName),
      ['Membros do Sumo', 'Bispado', 'Secretários', 'Quórum de Élderes', 'Conselho da Ala']
    );
  });
});
