import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { db } from '../../storage';
import {
  detectReorganizationFamilyIssues,
  getMissingFamilyMemberIds,
  detectReorganizationAccountIssues,
  saveReorganizationDraft,
  discardReorganizationDraft,
  executeUnitReorganization,
} from '../unit-reorganization';
import { Member, UnitFamily, UserAccount, UnitCalling } from '../../types';

describe('Unit Reorganization Service (Reorganização de Unidades)', () => {
  const TEST_STAKE_ID = 's1';
  const UNIT_A = 'u1'; // Ala Barreiro
  const UNIT_B = 'u4'; // Ala Riacho
  const DEST_UNIT = 'u2'; // Ala Eldorado

  beforeEach(() => {
    // Injeta mock de localStorage para ambiente Node se não existir
    if (typeof globalThis.localStorage === 'undefined') {
      const storageMock = (() => {
        let store: Record<string, string> = {};
        return {
          getItem: (key: string) => store[key] || null,
          setItem: (key: string, value: string) => { store[key] = value.toString(); },
          removeItem: (key: string) => { delete store[key]; },
          clear: () => { store = {}; }
        };
      })();
      Object.defineProperty(globalThis, 'localStorage', { value: storageMock, writable: true });
      // Simula window apenas para os testes passarem no typeof window !== 'undefined'
      if (typeof globalThis.window === 'undefined') {
        Object.defineProperty(globalThis, 'window', { value: {}, writable: true });
      }
    }
    
    globalThis.localStorage.removeItem('contagem_plus_reorg_lock');
    globalThis.localStorage.removeItem('contagem_plus_data_v3');
    
    // Reset/seed clean database before each test
    db.invalidateCache();
  });

  it('1. detectReorganizationFamilyIssues: detecta divisões parciais de famílias', () => {
    // Cria família Silva com 3 integrantes na UNIT_A
    const m1: Member = {
      id: 'm_fam1',
      unitId: UNIT_A,
      fullName: 'Carlos Silva',
      gender: 'M',
      participatesInAttendance: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const m2: Member = {
      id: 'm_fam2',
      unitId: UNIT_A,
      fullName: 'Mariana Silva',
      gender: 'F',
      participatesInAttendance: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const m3: Member = {
      id: 'm_fam3',
      unitId: UNIT_A,
      fullName: 'Lucas Silva',
      gender: 'M',
      participatesInAttendance: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };

    db.saveMember(m1);
    db.saveMember(m2);
    db.saveMember(m3);

    const famSilva: UnitFamily = {
      id: 'fam_silva_test',
      unitId: UNIT_A,
      name: 'Silva',
      leaderMemberId: m1.id,
      members: [
        { memberId: m1.id, role: 'pai' },
        { memberId: m2.id, role: 'mae' },
        { memberId: m3.id, role: 'filho' },
      ],
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    db.saveFamily(famSilva);

    // Caso A: Nenhum membro da família selecionado -> Sem issue
    const issuesNone = detectReorganizationFamilyIssues([], [UNIT_A]);
    const silvaIssueNone = issuesNone.find(i => i.familyId === famSilva.id);
    assert.equal(silvaIssueNone, undefined);

    // Caso B: Apenas 1 ou 2 membros selecionados (parcial) -> Deve reportar issue
    const issuesPartial = detectReorganizationFamilyIssues([m1.id, m2.id], [UNIT_A]);
    const silvaIssuePartial = issuesPartial.find(i => i.familyId === famSilva.id);
    assert.ok(silvaIssuePartial);
    assert.equal(silvaIssuePartial.selectedMemberIds.length, 2);
    assert.equal(silvaIssuePartial.missingMemberIds.length, 1);
    assert.equal(silvaIssuePartial.missingMemberIds[0], m3.id);
    assert.equal(silvaIssuePartial.missingMembers[0].fullName, 'Lucas Silva');

    // Helper 1-clique para adicionar membros que faltam
    const missingIds = getMissingFamilyMemberIds(issuesPartial, famSilva.id);
    assert.deepEqual(missingIds, [m3.id]);

    // Caso C: Todos os 3 membros selecionados -> Sem issue
    const issuesAll = detectReorganizationFamilyIssues([m1.id, m2.id, m3.id], [UNIT_A]);
    const silvaIssueAll = issuesAll.find(i => i.familyId === famSilva.id);
    assert.equal(silvaIssueAll, undefined);
  });

  it('2. detectReorganizationAccountIssues: identifica contas bloqueantes de unidade e preservadas da estaca', () => {
    const memberUnit = db.getMembers(UNIT_A)[0];
    const memberStake = db.getMembers(UNIT_A)[1];

    // Cria conta de Unidade (deve bloquear a reorganização)
    const accUnit: UserAccount = {
      id: 'acc_unit_lead',
      memberId: memberUnit.id,
      memberName: memberUnit.fullName,
      memberUnitId: UNIT_A,
      memberUnitName: 'Ala Barreiro',
      username: 'secretario.ala',
      accessArea: 'unidade',
      callingTitle: 'Secretário da Ala',
      stakeId: TEST_STAKE_ID,
      unitId: UNIT_A,
      status: 'active',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    db.saveUserAccount(accUnit);

    // Cria conta da Estaca (não deve bloquear)
    const accStake: UserAccount = {
      id: 'acc_stake_lead',
      memberId: memberStake.id,
      memberName: memberStake.fullName,
      memberUnitId: UNIT_A,
      memberUnitName: 'Ala Barreiro',
      username: 'sumo.conselho',
      accessArea: 'estaca',
      callingTitle: 'Membro do Sumo Conselho',
      stakeId: TEST_STAKE_ID,
      status: 'active',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    db.saveUserAccount(accStake);

    const issues = detectReorganizationAccountIssues([memberUnit.id, memberStake.id], DEST_UNIT);
    assert.equal(issues.length, 2);

    const unitIssue = issues.find(i => i.memberId === memberUnit.id);
    assert.ok(unitIssue);
    assert.equal(unitIssue.isUnitAccount, true);
    assert.equal(unitIssue.status, 'blocks_execution');

    const stakeIssue = issues.find(i => i.memberId === memberStake.id);
    assert.ok(stakeIssue);
    assert.equal(stakeIssue.isStakeAccount, true);
    assert.equal(stakeIssue.status, 'preserved_stake');
  });

  it('3. saveReorganizationDraft & discardReorganizationDraft: gerencia rascunhos', () => {
    const members = db.getMembers(UNIT_A).slice(0, 3);
    const draft = saveReorganizationDraft({
      stakeId: TEST_STAKE_ID,
      destinationUnitId: DEST_UNIT,
      sourceUnitIds: [UNIT_A],
      effectiveDate: '2026-10-18',
      selectedMemberIds: members.map(m => m.id),
      notes: 'Rascunho de conferência',
    });

    assert.ok(draft.id);
    assert.equal(draft.status, 'draft');
    assert.equal(draft.destinationUnitId, DEST_UNIT);
    assert.equal(draft.selectedMemberIds.length, 3);

    const retrieved = db.getActiveReorganizationDraft(TEST_STAKE_ID);
    assert.ok(retrieved);
    assert.equal(retrieved.id, draft.id);

    // Descarta rascunho
    discardReorganizationDraft(draft.id);
    assert.equal(db.getActiveReorganizationDraft(TEST_STAKE_ID), undefined);
  });

  it('4. executeUnitReorganization: impede execução se houver contas de unidade pendentes', () => {
    const member = db.getMembers(UNIT_A)[0];
    const accUnit: UserAccount = {
      id: 'acc_blocking',
      memberId: member.id,
      memberName: member.fullName,
      memberUnitId: UNIT_A,
      memberUnitName: 'Ala Barreiro',
      username: 'bispo.ala',
      accessArea: 'unidade',
      callingTitle: 'Bispo',
      stakeId: TEST_STAKE_ID,
      unitId: UNIT_A,
      status: 'active',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    db.saveUserAccount(accUnit);

    assert.throws(
      () => {
        executeUnitReorganization({
          stakeId: TEST_STAKE_ID,
          destinationUnitId: DEST_UNIT,
          sourceUnitIds: [UNIT_A],
          effectiveDate: '2026-10-18',
          selectedMemberIds: [member.id],
        });
      },
      (err: Error) => {
        return err.message.includes('contas com privilégios na unidade de origem');
      }
    );
  });

  it('5. executeUnitReorganization: transfere membros em lote de múltiplas origens, atualiza famílias e cria snapshot', () => {
    const membersA = db.getMembers(UNIT_A).slice(0, 2);
    const membersB = db.getMembers(UNIT_B).slice(0, 2);

    // Cria família completa para membersA
    const famA: UnitFamily = {
      id: 'fam_movable',
      unitId: UNIT_A,
      name: 'Oliveira',
      leaderMemberId: membersA[0].id,
      members: [
        { memberId: membersA[0].id, role: 'pai' },
        { memberId: membersA[1].id, role: 'mae' },
      ],
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    db.saveFamily(famA);

    // Cria chamado local para um membro na UNIT_A
    const calling: UnitCalling = {
      id: 'calling_transfer_test',
      unitId: UNIT_A,
      title: 'Professor da Escola Dominical',
      organization: 'escola_dominical',
      memberId: membersA[0].id,
      memberName: membersA[0].fullName,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    db.saveUnitCalling(calling);

    const allToTransfer = [...membersA.map(m => m.id), ...membersB.map(m => m.id)];

    const result = executeUnitReorganization({
      stakeId: TEST_STAKE_ID,
      destinationUnitId: DEST_UNIT,
      sourceUnitIds: [UNIT_A, UNIT_B],
      effectiveDate: '2026-10-18',
      selectedMemberIds: allToTransfer,
      explicitFamilyIds: ['fam_movable'],
      notes: 'Reorganização oficial da Estaca Contagem',
    });

    assert.equal(result.transferredCount, 4);
    assert.equal(result.reorganization.status, 'completed');
    assert.equal(result.reorganization.transferredMembersSnapshot?.length, 4);

    // Verifica que cada membro agora aponta para DEST_UNIT
    for (const mid of allToTransfer) {
      const updated = db.getMember(mid);
      assert.equal(updated?.unitId, DEST_UNIT);
      assert.ok(updated?.unitHistory && updated.unitHistory.length >= 2);
    }

    // Chamado de unidade anterior foi desocupado
    const updatedCalling = db.getUnitCallings(UNIT_A).find(c => c.id === 'calling_transfer_test');
    assert.equal(updatedCalling?.memberId, undefined);

    // Família inteira migrou para DEST_UNIT
    const updatedFam = db.getFamily('fam_movable');
    assert.ok(updatedFam);
    assert.equal(updatedFam.unitId, DEST_UNIT);
  });

  it('6a. executeUnitReorganization: divisão parcial de família obrigatoriamente separa a família (Isolamento Rígido)', () => {
    const mPai: Member = {
      id: 'm_split_pai',
      unitId: UNIT_A,
      fullName: 'Antônio Silva',
      gender: 'M',
      participatesInAttendance: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const mFilho: Member = {
      id: 'm_split_filho',
      unitId: UNIT_A,
      fullName: 'Gabriel Silva',
      gender: 'M',
      participatesInAttendance: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    db.saveMember(mPai);
    db.saveMember(mFilho);

    const famSplit: UnitFamily = {
      id: 'fam_split_test',
      unitId: UNIT_A,
      name: 'Silva Split',
      leaderMemberId: mPai.id,
      members: [
        { memberId: mPai.id, role: 'pai' },
        { memberId: mFilho.id, role: 'filho' },
      ],
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    db.saveFamily(famSplit);

    // Apenas o pai é transferido. Decisão: SAME_HOUSEHOLD (mas agora é ignorada, força SEPARATE)
    executeUnitReorganization({
      stakeId: TEST_STAKE_ID,
      destinationUnitId: DEST_UNIT,
      sourceUnitIds: [UNIT_A],
      effectiveDate: '2026-10-18',
      selectedMemberIds: [mPai.id],
      partialFamilyDecisions: [{
        familyId: famSplit.id,
        decision: 'SAME_HOUSEHOLD'
      }]
    });

    // Pai está na nova unidade
    assert.equal(db.getMember(mPai.id)?.unitId, DEST_UNIT);
    // Filho permaneceu na unidade de origem
    assert.equal(db.getMember(mFilho.id)?.unitId, UNIT_A);

    // O pai foi transferido e removido da família
    const fam = db.getFamily('fam_split_test');
    assert.ok(fam);
    assert.equal(fam.members.length, 1);
    assert.equal(fam.members[0].memberId, mFilho.id);
    
    // O líder passou a ser o filho que restou na unidade
    assert.equal(fam.leaderMemberId, mFilho.id);
    assert.equal(fam.unitId, UNIT_A);
  });

  it('6b. executeUnitReorganization: decisão SEPARATE_HOUSEHOLD remove o membro transferido e elege novo líder', () => {
    const mAvo: Member = {
      id: 'm_sep_avo',
      unitId: UNIT_A,
      fullName: 'José Lima',
      gender: 'M',
      participatesInAttendance: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const mPai: Member = {
      id: 'm_sep_pai',
      unitId: UNIT_A,
      fullName: 'Carlos Lima',
      gender: 'M',
      participatesInAttendance: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    db.saveMember(mAvo);
    db.saveMember(mPai);

    const famSep: UnitFamily = {
      id: 'fam_sep_test',
      unitId: UNIT_A,
      name: 'Lima',
      leaderMemberId: mPai.id, // Carlos era o líder
      members: [
        { memberId: mPai.id, role: 'pai' },
        { memberId: mAvo.id, role: 'outro' },
      ],
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    db.saveFamily(famSep);

    // O Pai é transferido e sai de casa. Avô fica.
    executeUnitReorganization({
      stakeId: TEST_STAKE_ID,
      destinationUnitId: DEST_UNIT,
      sourceUnitIds: [UNIT_A],
      effectiveDate: '2026-10-18',
      selectedMemberIds: [mPai.id],
      partialFamilyDecisions: [{
        familyId: famSep.id,
        decision: 'SEPARATE_HOUSEHOLD',
        newLeaderId: mAvo.id // Avô vira o chefe da casa original
      }]
    });

    const fam = db.getFamily('fam_sep_test');
    assert.ok(fam);
    // Carlos saiu da família
    assert.equal(fam.members.length, 1);
    assert.equal(fam.members[0].memberId, mAvo.id);
    // Avô assumiu a liderança
    assert.equal(fam.leaderMemberId, mAvo.id);
    // A família original ficou na unidade de origem
    assert.equal(fam.unitId, UNIT_A);
  });

  it('6c. executeUnitReorganization: divisão parcial de família com líder saindo e múltiplos restantes deixa liderança vaga e não cria família no destino', () => {
    const mPai: Member = {
      id: 'm_multi_pai',
      unitId: UNIT_A,
      fullName: 'Paulo Vieira',
      gender: 'M',
      participatesInAttendance: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const mMae: Member = {
      id: 'm_multi_mae',
      unitId: UNIT_A,
      fullName: 'Renata Vieira',
      gender: 'F',
      participatesInAttendance: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const mFilho: Member = {
      id: 'm_multi_filho',
      unitId: UNIT_A,
      fullName: 'Igor Vieira',
      gender: 'M',
      participatesInAttendance: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    db.saveMember(mPai);
    db.saveMember(mMae);
    db.saveMember(mFilho);

    const famMulti: UnitFamily = {
      id: 'fam_multi_test',
      unitId: UNIT_A,
      name: 'Vieira',
      leaderMemberId: mPai.id,
      members: [
        { memberId: mPai.id, role: 'pai' },
        { memberId: mMae.id, role: 'mae' },
        { memberId: mFilho.id, role: 'filho' },
      ],
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    db.saveFamily(famMulti);

    // Pai é transferido em lote para DEST_UNIT sem especificar newLeaderId
    executeUnitReorganization({
      stakeId: TEST_STAKE_ID,
      destinationUnitId: DEST_UNIT,
      sourceUnitIds: [UNIT_A],
      effectiveDate: '2026-10-18',
      selectedMemberIds: [mPai.id],
    });

    // Família original na UNIT_A tem os 2 membros restantes
    const fam = db.getFamily('fam_multi_test');
    assert.ok(fam);
    assert.equal(fam.unitId, UNIT_A);
    assert.equal(fam.members.length, 2);
    // Não atribui arbitrariamente a outro membro: leaderMemberId fica vago / ''
    assert.equal(fam.leaderMemberId, '');

    // No destino DEST_UNIT, nenhuma família foi criada para o membro transferido parcialmente
    const destFamilies = db.getFamilies(DEST_UNIT);
    const createdForPai = destFamilies.filter(f => f.members.some(m => m.memberId === mPai.id));
    assert.equal(createdForPai.length, 0);
  });

  it('7. executeUnitReorganization: bloqueia conflito de duas abas simultâneas via lock', () => {
    const member = db.getMembers(UNIT_A)[0];
    
    // Simula uma reorganização rodando em outra aba persistindo o lock no localStorage
    globalThis.localStorage.setItem('contagem_plus_reorg_lock', JSON.stringify({
      id: 'reorg-lock-123',
      startedAt: new Date().toISOString(),
      status: 'processing'
    }));

    assert.throws(
      () => {
        executeUnitReorganization({
          stakeId: TEST_STAKE_ID,
          destinationUnitId: DEST_UNIT,
          sourceUnitIds: [UNIT_A],
          effectiveDate: '2026-10-18',
          selectedMemberIds: [member.id],
        });
      },
      (err: Error) => err.message.includes('outra aba')
    );
  });

  it('8. executeUnitReorganization: desconsidera lock obsoleto (crash antigo) e conclui', () => {
    const member = db.getMembers(UNIT_A)[0];
    
    // Simula uma reorganização antiga (crash há 10 minutos)
    const oldDate = new Date(Date.now() - 10 * 60000).toISOString();
    globalThis.localStorage.setItem('contagem_plus_reorg_lock', JSON.stringify({
      id: 'reorg-lock-123',
      startedAt: oldDate,
      status: 'processing'
    }));

    // Deve funcionar porque o lock é velho (> 5 min) e será ignorado
    const result = executeUnitReorganization({
      stakeId: TEST_STAKE_ID,
      destinationUnitId: DEST_UNIT,
      sourceUnitIds: [UNIT_A],
      effectiveDate: '2026-10-18',
      selectedMemberIds: [member.id],
    });

    assert.equal(result.transferredCount, 1);
    
    // Verifica se o lock foi removido com sucesso ao final
    assert.equal(globalThis.localStorage.getItem('contagem_plus_reorg_lock'), null);
  });

  it('9. executeUnitReorganization: garante atomicidade com rollback total se o commit falhar (ex: QuotaExceededError)', () => {
    const member = db.getMembers(UNIT_A)[0];
    
    // Mock do setItem para falhar intencionalmente DURANTE a tentativa atômica de gravação do banco principal
    const originalSetItem = globalThis.localStorage.setItem;
    
    globalThis.localStorage.setItem = function(key: string, value: string) {
      if (key === 'contagem_plus_data_v3') {
        throw new Error('QuotaExceededError simulação');
      }
      originalSetItem.call(this, key, value);
    };

    try {
      assert.throws(
        () => {
          executeUnitReorganization({
            stakeId: TEST_STAKE_ID,
            destinationUnitId: DEST_UNIT,
            sourceUnitIds: [UNIT_A],
            effectiveDate: '2026-10-18',
            selectedMemberIds: [member.id],
          });
        },
        (err: Error) => err.message.includes('armazenamento pode estar cheio')
      );

      // Verificamos que o membro NÃO foi transferido na memória principal!
      const failedMember = db.getMember(member.id);
      assert.equal(failedMember?.unitId, UNIT_A); // Ficou na unidade de origem

      // O lock fica marcado como failed para inspeção
      const lockState = JSON.parse(globalThis.localStorage.getItem('contagem_plus_reorg_lock') || '{}');
      assert.equal(lockState.status, 'failed');
      
    } finally {
      // Restaura o mock
      globalThis.localStorage.setItem = originalSetItem;
    }
  });

  it('10. executeUnitReorganization: lote que seleciona todos os integrantes de uma família SEM explicitFamilyIds não migra a família (transferência individual)', () => {
    const mA: Member = { id: 'm_batch_a', unitId: UNIT_A, fullName: 'Marcos Gomes', gender: 'M', participatesInAttendance: true, createdAt: '', updatedAt: '' };
    const mB: Member = { id: 'm_batch_b', unitId: UNIT_A, fullName: 'Lúcia Gomes', gender: 'F', participatesInAttendance: true, createdAt: '', updatedAt: '' };
    db.saveMember(mA);
    db.saveMember(mB);

    const famBatch: UnitFamily = {
      id: 'fam_batch_gomes',
      unitId: UNIT_A,
      name: 'Gomes',
      leaderMemberId: mA.id,
      members: [
        { memberId: mA.id, role: 'pai' },
        { memberId: mB.id, role: 'mae' },
      ],
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    };
    db.saveFamily(famBatch);

    // Executa reorganização selecionando todos os membros mas SEM explicitFamilyIds
    const result = executeUnitReorganization({
      stakeId: TEST_STAKE_ID,
      destinationUnitId: DEST_UNIT,
      sourceUnitIds: [UNIT_A],
      effectiveDate: '2026-10-18',
      selectedMemberIds: [mA.id, mB.id],
      // explicitFamilyIds OMITIDO deliberadamente
    });

    assert.equal(result.transferredCount, 2);

    // Ambos os membros foram transferidos para DEST_UNIT
    assert.equal(db.getMember(mA.id)?.unitId, DEST_UNIT);
    assert.equal(db.getMember(mB.id)?.unitId, DEST_UNIT);

    // Na unidade de destino, NENHUM membro possui vínculo familiar (chegam sem família)
    assert.equal(db.getFamilyForMember(DEST_UNIT, mA.id), undefined);
    assert.equal(db.getFamilyForMember(DEST_UNIT, mB.id), undefined);

    // A família anterior em UNIT_A foi removida do cadastro ativo pois todos os membros saíram individualmente
    assert.equal(db.getFamily('fam_batch_gomes'), undefined);
    assert.equal(db.getFamilies(DEST_UNIT).find(f => f.id === 'fam_batch_gomes'), undefined);
  });

  it('11. executeUnitReorganization: família com somente uma pessoa selecionada sem explicitFamilyIds chega sem vínculo e família na origem é excluída', () => {
    const mSingle: Member = { id: 'm_reorg_single', unitId: UNIT_A, fullName: 'Daniela Rocha', gender: 'F', participatesInAttendance: true, createdAt: '', updatedAt: '' };
    db.saveMember(mSingle);

    const famSingle: UnitFamily = {
      id: 'fam_reorg_single_rocha',
      unitId: UNIT_A,
      name: 'Rocha',
      leaderMemberId: mSingle.id,
      members: [{ memberId: mSingle.id, role: 'outro' }],
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    };
    db.saveFamily(famSingle);

    // Transfere a integrante sem declaração explícita de família completa
    executeUnitReorganization({
      stakeId: TEST_STAKE_ID,
      destinationUnitId: DEST_UNIT,
      sourceUnitIds: [UNIT_A],
      effectiveDate: '2026-10-18',
      selectedMemberIds: [mSingle.id],
    });

    // Membro chega à nova unidade sem vínculo familiar
    assert.equal(db.getMember(mSingle.id)?.unitId, DEST_UNIT);
    assert.equal(db.getFamilyForMember(DEST_UNIT, mSingle.id), undefined);

    // Família unilinear na origem foi excluída pois ficou sem integrantes
    assert.equal(db.getFamily('fam_reorg_single_rocha'), undefined);
  });

  it('12. executeUnitReorganization: família com somente uma pessoa COM explicitFamilyIds migra a família como grupo', () => {
    const mSingleExp: Member = { id: 'm_reorg_single_exp', unitId: UNIT_A, fullName: 'Gabriel Dias', gender: 'M', participatesInAttendance: true, createdAt: '', updatedAt: '' };
    db.saveMember(mSingleExp);

    const famSingleExp: UnitFamily = {
      id: 'fam_reorg_single_exp_dias',
      unitId: UNIT_A,
      name: 'Dias',
      leaderMemberId: mSingleExp.id,
      members: [{ memberId: mSingleExp.id, role: 'outro' }],
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    };
    db.saveFamily(famSingleExp);

    // Transfere COM explicitFamilyIds
    executeUnitReorganization({
      stakeId: TEST_STAKE_ID,
      destinationUnitId: DEST_UNIT,
      sourceUnitIds: [UNIT_A],
      effectiveDate: '2026-10-18',
      selectedMemberIds: [mSingleExp.id],
      explicitFamilyIds: [famSingleExp.id],
    });

    // A família inteira migrou para DEST_UNIT
    const updatedFam = db.getFamily('fam_reorg_single_exp_dias');
    assert.ok(updatedFam);
    assert.equal(updatedFam.unitId, DEST_UNIT);
    assert.equal(updatedFam.leaderMemberId, mSingleExp.id);
    assert.equal(db.getFamilyForMember(DEST_UNIT, mSingleExp.id)?.id, famSingleExp.id);
  });

  it('13. executeUnitReorganization: rejeita com erro claro se explicitFamilyIds tiver seleção incompleta de integrantes e garante atomicidade sem mutação parcial', () => {
    const mPaiIncomp: Member = { id: 'm_incomp_pai', unitId: UNIT_A, fullName: 'Roberto Andrade', gender: 'M', participatesInAttendance: true, createdAt: '', updatedAt: '' };
    const mFilhoIncomp: Member = { id: 'm_incomp_filho', unitId: UNIT_A, fullName: 'Lucas Andrade', gender: 'M', participatesInAttendance: true, createdAt: '', updatedAt: '' };
    db.saveMember(mPaiIncomp);
    db.saveMember(mFilhoIncomp);

    const famIncomp: UnitFamily = {
      id: 'fam_incomp_andrade',
      unitId: UNIT_A,
      name: 'Andrade',
      leaderMemberId: mPaiIncomp.id,
      members: [
        { memberId: mPaiIncomp.id, role: 'pai' },
        { memberId: mFilhoIncomp.id, role: 'filho' },
      ],
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    };
    db.saveFamily(famIncomp);

    // Tenta executar transferência explícita mas selecionando APENAS o pai
    assert.throws(
      () => {
        executeUnitReorganization({
          stakeId: TEST_STAKE_ID,
          destinationUnitId: DEST_UNIT,
          sourceUnitIds: [UNIT_A],
          effectiveDate: '2026-10-18',
          selectedMemberIds: [mPaiIncomp.id], // faltou o filho!
          explicitFamilyIds: [famIncomp.id],
        });
      },
      (err: Error) => {
        return err.message.includes('A transferência explícita da família "Andrade" foi solicitada, mas nem todos os seus integrantes estão selecionados') &&
               err.message.includes('1 ausente(s)');
      }
    );

    // Integridade atômica: nenhum dado foi alterado
    assert.equal(db.getMember(mPaiIncomp.id)?.unitId, UNIT_A);
    assert.equal(db.getMember(mFilhoIncomp.id)?.unitId, UNIT_A);
    assert.equal(db.getFamily('fam_incomp_andrade')?.unitId, UNIT_A);
  });

  it('14. executeUnitReorganization: rejeita se explicitFamilyIds contiver família pertencente a unidade fora das origens', () => {
    const mOther: Member = { id: 'm_dest_member', unitId: DEST_UNIT, fullName: 'Membro Destino', gender: 'M', participatesInAttendance: true, createdAt: '', updatedAt: '' };
    db.saveMember(mOther);

    const famOtherUnit: UnitFamily = {
      id: 'fam_other_unit',
      unitId: DEST_UNIT, // pertence à unidade destino, não à de origem
      name: 'Souza Outro',
      leaderMemberId: mOther.id,
      members: [{ memberId: mOther.id, role: 'outro' }],
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    };
    db.saveFamily(famOtherUnit);

    const memberA = db.getMembers(UNIT_A)[0];

    assert.throws(
      () => {
        executeUnitReorganization({
          stakeId: TEST_STAKE_ID,
          destinationUnitId: DEST_UNIT,
          sourceUnitIds: [UNIT_A],
          effectiveDate: '2026-10-18',
          selectedMemberIds: [memberA.id, mOther.id],
          explicitFamilyIds: [famOtherUnit.id],
        });
      },
      (err: Error) => err.message.includes('não pertence às unidades de origem selecionadas')
    );
  });
});
