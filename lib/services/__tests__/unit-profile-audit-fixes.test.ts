import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { db } from '../../storage';
import { CONTAGEM_STAKE_ID } from '../stakes';
import { detectPlatform, normalizeExternalUrl } from '../../utils/platform-detector';
import { syncCallingToLeadership } from '../callings';
import { getStakeUnitProfileOverview } from '../stake-home';
import { updateUnitFromAdministrativeForm } from '../stake-management';
import { getUnitMissionaryLeader } from '../stake-mission-coordination';
import type { LeadershipGroup, Member, Unit, UnitCalling, UnitProfile, UserAccount } from '../../types';

describe('Auditoria do Perfil da Unidade — Transmissão, Sumo, Chamados, WhatsApp e Estaca', () => {
  beforeEach(() => {
    (db as any).data = undefined;
    (db as any).memoryData = null;
  });

  it('1. detectPlatform e normalizeExternalUrl validam HTTP(S), normalizam domínios e evitam ícone inadequado', () => {
    assert.equal(normalizeExternalUrl('javascript:alert(1)'), null);
    assert.equal(normalizeExternalUrl('data:text/html,hi'), null);
    assert.equal(normalizeExternalUrl('texto invalido'), null);
    assert.equal(normalizeExternalUrl('youtu.be/xyz123'), 'https://youtu.be/xyz123');

    const yt = detectPlatform('youtu.be/xyz123');
    assert.equal(yt.isValidUrl, true);
    assert.equal(yt.name, 'YouTube');
    assert.equal(yt.brandName, 'youtube');
    assert.equal(yt.actionLabel, 'Assistir no YouTube');

    const zoomChurch = detectPlatform('https://zoom.churchofjesuschrist.org/j/987654321');
    assert.equal(zoomChurch.isValidUrl, true);
    assert.equal(zoomChurch.name, 'Zoom');
    assert.equal(zoomChurch.brandName, 'zoom');

    const zoomCom = detectPlatform('https://zoom.com/j/123');
    assert.equal(zoomCom.isValidUrl, true);
    assert.equal(zoomCom.name, 'Zoom');

    const meet = detectPlatform('meet.google.com/abc-defg-hij');
    assert.equal(meet.isValidUrl, true);
    assert.equal(meet.name, 'Google Meet');
    assert.equal(meet.brandName, 'googlemeet');

    const gcoMeet = detectPlatform('https://g.co/meet/sala-ala');
    assert.equal(gcoMeet.isValidUrl, true);
    assert.equal(gcoMeet.name, 'Google Meet');

    const church = detectPlatform('https://broadcasts.churchofjesuschrist.org/event/123');
    assert.equal(church.isValidUrl, true);
    assert.equal(church.name, 'Transmissão da Igreja');
    assert.notEqual(church.iconName, 'temple_buddhist');

    const invalid = detectPlatform('nao-e-link');
    assert.equal(invalid.isValidUrl, false);
    assert.equal(invalid.name, 'Link inválido');
  });

  it('2. db.getUnitProfile sincroniza Membros do Sumo em tempo real com Contas da Estaca e resolve telefone de outra unidade', () => {
    const targetUnitId = 'u1';
    const otherUnitId = 'u2';
    const now = new Date().toISOString();

    const sumoMember: Member = {
      id: 'mem_sumo_cross_unit',
      unitId: otherUnitId,
      fullName: 'Marcos Sumo Outra Ala',
      phone: '31991112222',
      gender: 'M',
      participatesInAttendance: true,
      createdAt: now,
      updatedAt: now,
    };
    db.saveMember(sumoMember);

    for (const acc of db.getUserAccounts()) {
      if (acc.accessArea === 'estaca' && acc.highCouncilDetails?.responsibleUnitId === targetUnitId) {
        db.saveUserAccount({ ...acc, status: 'inactive' });
      }
    }

    const hcAccount: UserAccount = {
      id: 'acc_hc_cross',
      memberId: sumoMember.id,
      memberName: sumoMember.fullName,
      memberUnitId: otherUnitId,
      memberUnitName: 'Ala Industrial',
      username: 'marcos.sumo',
      accessArea: 'estaca',
      callingTitle: 'Sumo Conselheiro',
      stakeId: CONTAGEM_STAKE_ID,
      supportDate: '2026-10-01',
      highCouncilDetails: {
        responsibleUnitId: targetUnitId,
        responsibleUnitName: 'Ala Barreiro',
        assignmentType: 'unidade',
        responsibleCounselorTitle: 'Primeiro Conselheiro',
        responsibleCounselorName: 'Conselheiro Teste',
        responsibilities: ['VA1'],
        isAuditor: false,
      },
      status: 'active',
      createdAt: now,
      updatedAt: now,
    };
    db.saveUserAccount(hcAccount);

    const profile = db.getUnitProfile(targetUnitId);
    assert.ok(profile);
    const sumoGroup = profile.leadership.find((g) => g.groupName === 'Membros do Sumo');
    assert.ok(sumoGroup);
    const unidadePos = sumoGroup.positions.find((p) => p.title === 'UNIDADE');
    assert.equal(unidadePos?.isOpen, false);
    assert.equal(unidadePos?.name, 'Marcos Sumo Outra Ala');
    assert.equal(unidadePos?.memberId, sumoMember.id);
    assert.equal(unidadePos?.phone, '31991112222');

    // Ao remover atribuição na Estaca, deve limpar no Perfil da Unidade
    db.saveUserAccount({ ...hcAccount, status: 'inactive' });
    const clearedProfile = db.getUnitProfile(targetUnitId);
    const clearedSumo = clearedProfile?.leadership.find((g) => g.groupName === 'Membros do Sumo');
    const clearedUnidade = clearedSumo?.positions.find((p) => p.title === 'UNIDADE');
    assert.equal(clearedUnidade?.isOpen, true);
    assert.equal(clearedUnidade?.name, '');
  });

  it('3. syncCallingToLeadership limpa telefone e designação ao trocar líder e suporta Ramo e Assistente Secretário', () => {
    const members: Member[] = [
      {
        id: 'm_old',
        unitId: 'u_ramo',
        fullName: 'Conselheiro Antigo',
        phone: '31988881111',
        gender: 'M',
        participatesInAttendance: true,
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'm_new_no_phone',
        unitId: 'u_ramo',
        fullName: 'Conselheiro Novo Sem Telefone',
        gender: 'M',
        participatesInAttendance: true,
        createdAt: '',
        updatedAt: '',
      },
    ];

    const leadership: LeadershipGroup[] = [
      {
        id: 'lg_bisp',
        groupName: 'Bispado',
        positions: [
          {
            id: 'pos_1c',
            title: 'Primeiro Conselheiro',
            memberId: 'm_old',
            name: 'Conselheiro Antigo',
            phone: '31988881111',
            designation: 'Obra Missionária',
            isOpen: false,
          },
        ],
      },
      {
        id: 'lg_quorum',
        groupName: 'Quórum de Élderes',
        positions: [
          {
            id: 'pos_q_sec',
            title: 'Secretário',
            name: 'Secretário Titular',
            isOpen: false,
          },
        ],
      },
    ];

    // Troca 1º Conselheiro em Ramo ("Presidência do Ramo e Secretários") para membro sem telefone
    const changed = syncCallingToLeadership(
      {
        id: 'c1',
        unitId: 'u_ramo',
        organization: 'Presidência do Ramo e Secretários',
        title: 'Primeiro Conselheiro no Ramo',
        memberId: 'm_new_no_phone',
        memberName: 'Conselheiro Novo Sem Telefone',
        createdAt: '',
        updatedAt: '',
      },
      leadership,
      members
    );
    assert.equal(changed, true);
    assert.equal(leadership[0].positions[0].name, 'Conselheiro Novo Sem Telefone');
    assert.equal(leadership[0].positions[0].phone, '');
    assert.equal(leadership[0].positions[0].designation, undefined);

    // Assistente Secretário do Quórum de Élderes NÃO deve sobrescrever Secretário titular
    const assistantChanged = syncCallingToLeadership(
      {
        id: 'c2',
        unitId: 'u_ramo',
        organization: 'Quórum de Élderes',
        title: 'Assistente Secretário do Quórum de Élderes',
        memberName: 'Outro Irmão',
        createdAt: '',
        updatedAt: '',
      },
      leadership,
      members
    );
    assert.equal(assistantChanged, false);
    assert.equal(leadership[1].positions[0].name, 'Secretário Titular');
  });

  it('4. saveUnitProfile com preserveCallingAssignments e allowClearMemberPhone limpa telefone, sincroniza UserAccount e preserva chamados', () => {
    const unitId = 'u_sync_opts';
    const unit: Unit = { id: unitId, name: 'Ala Teste Sync', stakeId: CONTAGEM_STAKE_ID, active: true };
    db.saveUnit(unit);

    const member: Member = {
      id: 'mem_sync_opt',
      unitId,
      fullName: 'Daniel Conselheiro',
      phone: '31999998888',
      gender: 'M',
      participatesInAttendance: true,
      createdAt: '',
      updatedAt: '',
    };
    db.saveMember(member);

    const account: UserAccount = {
      id: 'acc_sync_opt',
      memberId: member.id,
      memberName: member.fullName,
      memberUnitId: unitId,
      memberUnitName: unit.name,
      username: 'daniel.sync',
      phone: '31999998888',
      accessArea: 'unidade',
      callingTitle: 'Primeiro Conselheiro',
      unitId,
      stakeId: CONTAGEM_STAKE_ID,
      status: 'active',
      createdAt: '',
      updatedAt: '',
    };
    db.saveUserAccount(account);

    const calling: UnitCalling = {
      id: 'cal_sync_1',
      unitId,
      organization: 'Bispado e Secretários',
      title: 'Primeiro Conselheiro no Bispado',
      memberId: member.id,
      memberName: member.fullName,
      createdAt: '',
      updatedAt: '',
    };
    db.saveUnitCalling(calling);

    const profileToSave: UnitProfile = {
      unitId,
      unitType: 'ala',
      location: { street: 'Rua A', number: '10' },
      sacramentMeeting: { dayOfWeek: 'Domingo', time: '09:00' },
      otherMeetings: [],
      leadership: [
        {
          id: 'lg_b',
          groupName: 'Bispado',
          positions: [
            {
              id: 'pos_1c',
              title: 'Primeiro Conselheiro',
              memberId: member.id,
              name: member.fullName,
              phone: '', // usuário apagou o telefone
              designation: 'Obra Missionária',
              isOpen: false,
            },
          ],
        },
      ],
      updatedAt: new Date().toISOString(),
    };

    db.saveUnitProfile(profileToSave, {
      preserveCallingAssignments: true,
      allowClearMemberPhone: true,
    });

    // Telefone limpo no Membro e na Conta
    assert.equal(db.getMember(member.id)?.phone, undefined);
    assert.equal(db.getUserAccount(account.id)?.phone, undefined);

    // Designação propagada para UnitCalling sem perder atribuição
    const updatedCalling = db.getUnitCallings(unitId).find((c) => c.id === 'cal_sync_1');
    assert.equal(updatedCalling?.designation, 'Obra Missionária');
    assert.equal(updatedCalling?.memberName, 'Daniel Conselheiro');

    // Visão da Estaca e Coordenação Missionária refletem designação e novo link do Meet
    const overview = getStakeUnitProfileOverview(unitId, { stakeId: CONTAGEM_STAKE_ID });
    assert.equal(overview.leadership.firstCounselor?.designation, 'Obra Missionária');

    const missionLeader = getUnitMissionaryLeader(unitId);
    assert.equal(missionLeader?.name, 'Daniel Conselheiro');
  });

  it('5. Base da Estaca detecta Google Meet/Teams, não vaza Secretário do Quórum de Élderes e Gestão preserva local da sacramental', () => {
    const unitId = 'u_estaca_check';
    db.saveUnit({ id: unitId, name: 'Ala Estaca Check', stakeId: CONTAGEM_STAKE_ID, active: true });
    db.saveUnitProfile({
      unitId,
      unitType: 'ala',
      location: { street: 'Rua X', number: '99' },
      sacramentMeeting: {
        dayOfWeek: 'Domingo',
        time: '09:30',
        location: 'Capela Principal',
        onlineUrl: 'https://meet.google.com/aaa-bbbb-ccc',
      },
      otherMeetings: [],
      leadership: [
        {
          id: 'lg_b',
          groupName: 'Bispado',
          positions: [{ id: 'p_b', title: 'Bispo', name: 'Bispo Check', isOpen: false }],
        },
        {
          id: 'lg_q',
          groupName: 'Quórum de Élderes',
          positions: [
            { id: 'p_qp', title: 'Presidente', name: 'Pres Élderes', isOpen: false },
            { id: 'p_qs', title: 'Secretário', name: 'Sec Élderes', isOpen: false },
          ],
        },
      ],
      updatedAt: new Date().toISOString(),
    });

    const overview = getStakeUnitProfileOverview(unitId, { stakeId: CONTAGEM_STAKE_ID });
    assert.ok(overview.profile?.contactLinks.some((l) => l.type === 'online' && l.label.includes('Google Meet')));
    assert.equal(overview.leadership.administrativeCallings.length, 0);
    assert.equal(overview.leadership.eldersQuorum.length, 2);

    // Edição pela Gestão sem meetingLocation não sobrescreve 'Capela Principal'
    updateUnitFromAdministrativeForm(CONTAGEM_STAKE_ID, unitId, {
      name: 'Ala Estaca Check',
      unitType: 'ala',
      meetingTime: '10:00',
      location: { street: 'Rua X', number: '99' },
    });
    const afterAdminEdit = db.getUnitProfile(unitId);
    assert.equal(afterAdminEdit?.sacramentMeeting.location, 'Capela Principal');
    assert.equal(afterAdminEdit?.sacramentMeeting.time, '10:00');
  });

  it('6. PlatformPreview usa brandName (sem fallback forçado de zoom) e padrões MD3 sem cores proibidas', () => {
    const editorSrc = fs.readFileSync(
      path.join(process.cwd(), 'app', '(app)', 'unidade', 'perfil', 'editar', 'client.tsx'),
      'utf8'
    );
    const estacaProfileSrc = fs.readFileSync(
      path.join(process.cwd(), 'app', '(app)', 'estaca', 'inicio', 'unidades', '[id]', 'perfil', 'client.tsx'),
      'utf8'
    );

    assert.match(editorSrc, /platform\.brandName/);
    assert.doesNotMatch(editorSrc, /platform\.iconName as any \|\| 'zoom'/);
    assert.doesNotMatch(estacaProfileSrc, /#25D366/);
    assert.doesNotMatch(estacaProfileSrc, /bg-amber-/);
    assert.doesNotMatch(estacaProfileSrc, /text-\[11px\]/);
  });
});
