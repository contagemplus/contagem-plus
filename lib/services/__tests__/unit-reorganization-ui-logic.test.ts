import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { db } from '../../storage';
import { Member, UnitFamily, UnitCalling } from '../../types';
import {
  executeUnitReorganization,
  detectReorganizationFamilyIssues,
  getMissingFamilyMemberIds,
  saveReorganizationDraft,
} from '../unit-reorganization';

const STAKE_ID = 'stake_contagem';
const UNIT_SOURCE = 'u_reorg_src';
const UNIT_DEST = 'u_reorg_dst';

describe('Reorganização de Unidades — Lógica de Interface e Integridade de Decisões', () => {
  beforeEach(() => {
    db.resetDemoData();
    db.saveUnit({ id: UNIT_SOURCE, name: 'Unidade Origem', stakeId: STAKE_ID, active: true });
    db.saveUnit({ id: UNIT_DEST, name: 'Unidade Destino', stakeId: STAKE_ID, active: true });
  });

  it('1. Seleção individual de todos os integrantes de uma família não ativa explicitFamilyIds automaticamente', () => {
    const mPai: Member = { id: 'm_ind_pai', unitId: UNIT_SOURCE, fullName: 'Silas Mendes', gender: 'M', participatesInAttendance: true, createdAt: '', updatedAt: '' };
    const mMae: Member = { id: 'm_ind_mae', unitId: UNIT_SOURCE, fullName: 'Carla Mendes', gender: 'F', participatesInAttendance: true, createdAt: '', updatedAt: '' };
    db.saveMember(mPai);
    db.saveMember(mMae);

    const fam: UnitFamily = {
      id: 'fam_mendes',
      unitId: UNIT_SOURCE,
      name: 'Mendes',
      leaderMemberId: mPai.id,
      members: [
        { memberId: mPai.id, role: 'pai' },
        { memberId: mMae.id, role: 'mae' },
      ],
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    };
    db.saveFamily(fam);

    // Na UI: Usuário selecionou os membros individualmente na lista de membros (sem clicar em "Transferir família completa")
    const selectedMemberIds = [mPai.id, mMae.id];
    const explicitFamilyIds: string[] = []; // Nenhuma intenção declarada

    const result = executeUnitReorganization({
      stakeId: STAKE_ID,
      destinationUnitId: UNIT_DEST,
      sourceUnitIds: [UNIT_SOURCE],
      effectiveDate: '2026-10-18',
      selectedMemberIds,
      explicitFamilyIds,
    });

    assert.equal(result.transferredCount, 2);

    // Integrantes transferidos chegam SEM vínculo familiar
    assert.equal(db.getFamilyForMember(UNIT_DEST, mPai.id), undefined);
    assert.equal(db.getFamilyForMember(UNIT_DEST, mMae.id), undefined);

    // Família anterior em UNIT_SOURCE deixa de existir como cadastro ativo
    assert.equal(db.getFamily('fam_mendes'), undefined);
    assert.equal(db.getFamilies(UNIT_DEST).length, 0);
  });

  it('2. Ação explícita de transferência de família completa migra a família com composição preservada', () => {
    const mPai: Member = { id: 'm_exp_pai', unitId: UNIT_SOURCE, fullName: 'Osvaldo Cruz', gender: 'M', participatesInAttendance: true, createdAt: '', updatedAt: '' };
    const mMae: Member = { id: 'm_exp_mae', unitId: UNIT_SOURCE, fullName: 'Helena Cruz', gender: 'F', participatesInAttendance: true, createdAt: '', updatedAt: '' };
    db.saveMember(mPai);
    db.saveMember(mMae);

    const fam: UnitFamily = {
      id: 'fam_cruz',
      unitId: UNIT_SOURCE,
      name: 'Cruz',
      leaderMemberId: mPai.id,
      members: [
        { memberId: mPai.id, role: 'pai' },
        { memberId: mMae.id, role: 'mae' },
      ],
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    };
    db.saveFamily(fam);

    // Na UI: Usuário marca a família inteira para transferência familiar completa
    const selectedMemberIds = [mPai.id, mMae.id];
    const explicitFamilyIds = [fam.id];

    executeUnitReorganization({
      stakeId: STAKE_ID,
      destinationUnitId: UNIT_DEST,
      sourceUnitIds: [UNIT_SOURCE],
      effectiveDate: '2026-10-18',
      selectedMemberIds,
      explicitFamilyIds,
    });

    // Família inteira migrou para UNIT_DEST mantendo integrantes e líder
    const famDest = db.getFamily('fam_cruz');
    assert.ok(famDest);
    assert.equal(famDest.unitId, UNIT_DEST);
    assert.equal(famDest.leaderMemberId, mPai.id);
    assert.equal(famDest.members.length, 2);

    assert.equal(db.getFamilyForMember(UNIT_DEST, mPai.id)?.id, fam.id);
    assert.equal(db.getFamilyForMember(UNIT_DEST, mMae.id)?.id, fam.id);
    assert.equal(db.getFamilies(UNIT_SOURCE).find(f => f.id === fam.id), undefined);
  });

  it('3. Desmarcar um integrante após escolher transferir família completa cancela a intenção de família', () => {
    const mPai: Member = { id: 'm_toggle_pai', unitId: UNIT_SOURCE, fullName: 'Valter Silva', gender: 'M', participatesInAttendance: true, createdAt: '', updatedAt: '' };
    const mFilho: Member = { id: 'm_toggle_filho', unitId: UNIT_SOURCE, fullName: 'Thiago Silva', gender: 'M', participatesInAttendance: true, createdAt: '', updatedAt: '' };
    db.saveMember(mPai);
    db.saveMember(mFilho);

    const fam: UnitFamily = {
      id: 'fam_silva_toggle',
      unitId: UNIT_SOURCE,
      name: 'Silva',
      leaderMemberId: mPai.id,
      members: [
        { memberId: mPai.id, role: 'pai' },
        { memberId: mFilho.id, role: 'filho' },
      ],
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    };
    db.saveFamily(fam);

    // Passo A: Usuário marcou a família completa
    let selectedMemberIds = [mPai.id, mFilho.id];
    let explicitFamilyIds = [fam.id];

    // Passo B: Usuário desmarcou um integrante (filho)
    // Conforme regra de interface: cancela a intenção explícita de família completa
    const unselectedMemberId = mFilho.id;
    selectedMemberIds = selectedMemberIds.filter(id => id !== unselectedMemberId);
    
    // Simulação do comportamento do handler da UI:
    const memberFam = db.getFamilyForMember(UNIT_SOURCE, unselectedMemberId);
    if (memberFam && explicitFamilyIds.includes(memberFam.id)) {
      explicitFamilyIds = explicitFamilyIds.filter(id => id !== memberFam.id);
    }

    assert.equal(explicitFamilyIds.length, 0, 'Intenção familiar explícita deve ter sido cancelada ao desmarcar membro');

    // Executa a transferência parcial resultante
    executeUnitReorganization({
      stakeId: STAKE_ID,
      destinationUnitId: UNIT_DEST,
      sourceUnitIds: [UNIT_SOURCE],
      effectiveDate: '2026-10-18',
      selectedMemberIds,
      explicitFamilyIds,
    });

    // Pai chega sem vínculo familiar
    assert.equal(db.getMember(mPai.id)?.unitId, UNIT_DEST);
    assert.equal(db.getFamilyForMember(UNIT_DEST, mPai.id), undefined);

    // Filho permaneceu na unidade de origem e assumiu automaticamente como responsável único
    const famOrigin = db.getFamily(fam.id);
    assert.ok(famOrigin);
    assert.equal(famOrigin.unitId, UNIT_SOURCE);
    assert.equal(famOrigin.members.length, 1);
    assert.equal(famOrigin.members[0].memberId, mFilho.id);
    assert.equal(famOrigin.leaderMemberId, mFilho.id);
  });

  it('4. Validação falha rejeita a operação com erro claro e garante zero mutação parcial nos dados', () => {
    const mA: Member = { id: 'm_atomic_a', unitId: UNIT_SOURCE, fullName: 'Alisson Lima', gender: 'M', participatesInAttendance: true, createdAt: '', updatedAt: '' };
    const mB: Member = { id: 'm_atomic_b', unitId: UNIT_SOURCE, fullName: 'Bárbara Lima', gender: 'F', participatesInAttendance: true, createdAt: '', updatedAt: '' };
    db.saveMember(mA);
    db.saveMember(mB);

    const fam: UnitFamily = {
      id: 'fam_atomic_lima',
      unitId: UNIT_SOURCE,
      name: 'Lima',
      leaderMemberId: mA.id,
      members: [
        { memberId: mA.id, role: 'pai' },
        { memberId: mB.id, role: 'mae' },
      ],
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    };
    db.saveFamily(fam);

    // Intenção de transferir a família inteira declarada, mas apenas 1 membro fornecido
    assert.throws(
      () => {
        executeUnitReorganization({
          stakeId: STAKE_ID,
          destinationUnitId: UNIT_DEST,
          sourceUnitIds: [UNIT_SOURCE],
          effectiveDate: '2026-10-18',
          selectedMemberIds: [mA.id], // Falta mB.id!
          explicitFamilyIds: [fam.id],
        });
      },
      (err: Error) => {
        return err.message.includes('A transferência explícita da família "Lima" foi solicitada') &&
               err.message.includes('nem todos os seus integrantes estão selecionados');
      }
    );

    // Atomicidade: nenhum membro foi transferido, nenhuma família alterada
    assert.equal(db.getMember(mA.id)?.unitId, UNIT_SOURCE);
    assert.equal(db.getMember(mB.id)?.unitId, UNIT_SOURCE);
    assert.equal(db.getFamily(fam.id)?.unitId, UNIT_SOURCE);
  });

  it('5. Chamados locais na unidade de origem permanecem existentes e abertos (vagos) após transferência', () => {
    const mProf: Member = { id: 'm_prof_escola', unitId: UNIT_SOURCE, fullName: 'Marcos Professor', gender: 'M', participatesInAttendance: true, createdAt: '', updatedAt: '' };
    db.saveMember(mProf);

    const calling: UnitCalling = {
      id: 'calling_origem_escola',
      unitId: UNIT_SOURCE,
      title: 'Professor dos Princípios do Evangelho',
      organization: 'escola_dominical',
      memberId: mProf.id,
      memberName: mProf.fullName,
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    };
    db.saveUnitCalling(calling);

    executeUnitReorganization({
      stakeId: STAKE_ID,
      destinationUnitId: UNIT_DEST,
      sourceUnitIds: [UNIT_SOURCE],
      effectiveDate: '2026-10-18',
      selectedMemberIds: [mProf.id],
    });

    // Membro transferido para UNIT_DEST
    assert.equal(db.getMember(mProf.id)?.unitId, UNIT_DEST);

    // Chamado na UNIT_SOURCE permanece existente, mas com memberId desvinculado (vago)
    const callingsOrigem = db.getUnitCallings(UNIT_SOURCE);
    const updatedCalling = callingsOrigem.find(c => c.id === 'calling_origem_escola');
    assert.ok(updatedCalling, 'Chamado deve continuar existindo na unidade de origem');
    assert.equal(updatedCalling.memberId, undefined, 'memberId deve ser desvinculado');
    assert.equal(updatedCalling.memberName, undefined, 'memberName deve ser desvinculado');

    // Não deve ter sido criado nenhum chamado equivalente na unidade de destino
    const callingsDest = db.getUnitCallings(UNIT_DEST);
    assert.equal(callingsDest.find(c => c.title === 'Professor dos Princípios do Evangelho'), undefined);
  });
});
