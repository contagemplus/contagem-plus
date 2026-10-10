import { db } from '../storage';
import {
  Member,
  UnitFamily,
  FamilyRole,
  UnitReorganization,
  UnitReorganizationMemberSnapshot,
  UnitReorganizationFamilyIssue,
  UnitReorganizationAccountIssue,
} from '../types';
import {
  recordMemberUnitTransfer,
  handleMemberCallingsOnTransfer,
  normalizeDateOnly,
} from './unit-history';
import {
  evaluateMemberAccountsOnTransfer,
  handleMemberAccountTransfer,
} from './account-management';
import { generateId } from '../utils/id';

/**
 * Detecta desdobramentos e divisões de famílias durante a reorganização de unidades.
 * Regras:
 * - Se todos os membros de uma família estão selecionados: tudo OK (a família migra junta).
 * - Se nenhum membro está selecionado: sem efeito (a família fica na origem).
 * - Se APENAS PARTE dos membros está selecionada: alerta discreto de divisão familiar,
 *   indicando quais membros estão faltando e permitindo inclusão com 1 clique.
 */
export function detectReorganizationFamilyIssues(
  selectedMemberIds: readonly string[],
  sourceUnitIds: readonly string[]
): UnitReorganizationFamilyIssue[] {
  const selectedSet = new Set(selectedMemberIds);
  const issues: UnitReorganizationFamilyIssue[] = [];

  for (const unitId of sourceUnitIds) {
    const families = db.getFamilies(unitId);
    const unit = db.getUnit(unitId);
    const unitName = unit?.name || 'Unidade';

    for (const family of families) {
      if (!family.members || family.members.length === 0) continue;

      const selectedInFam = family.members.filter(m => selectedSet.has(m.memberId));
      
      // Nenhum membro selecionado ou família inteira selecionada: sem pendência
      if (selectedInFam.length === 0 || selectedInFam.length === family.members.length) {
        continue;
      }

      // Seleção parcial!
      const missingLinks = family.members.filter(m => !selectedSet.has(m.memberId));
      const missingMembers = missingLinks.map(link => {
        const member = db.getMember(link.memberId);
        return {
          id: link.memberId,
          fullName: member?.fullName || 'Membro da família',
          role: link.role as FamilyRole,
        };
      });

      issues.push({
        familyId: family.id,
        familyName: family.name,
        unitId: family.unitId,
        unitName,
        selectedMemberIds: selectedInFam.map(m => m.memberId),
        missingMemberIds: missingLinks.map(m => m.memberId),
        missingMembers,
        totalMembersCount: family.members.length,
      });
    }
  }

  return issues;
}

/**
 * Retorna IDs de membros familiares faltantes para inclusão com 1 clique.
 * Se targetFamilyId for informado, retorna apenas daquela família; senão, de todas as famílias parciais.
 */
export function getMissingFamilyMemberIds(
  issues: readonly UnitReorganizationFamilyIssue[],
  targetFamilyId?: string
): string[] {
  const ids = new Set<string>();
  for (const issue of issues) {
    if (!targetFamilyId || issue.familyId === targetFamilyId) {
      for (const mid of issue.missingMemberIds) {
        ids.add(mid);
      }
    }
  }
  return Array.from(ids);
}

/**
 * Analisa contas de acesso associadas aos membros selecionados para a reorganização.
 * - Contas da Unidade (isUnitAccount): Bloqueiam a execução até serem tratadas/revogadas no Gerenciamento de Contas.
 * - Contas da Estaca (isStakeAccount): Acesso preservado na Estaca, apenas a unidade de residência é atualizada.
 */
export function detectReorganizationAccountIssues(
  selectedMemberIds: readonly string[],
  destinationUnitId: string,
  destinationUnitName?: string
): UnitReorganizationAccountIssue[] {
  const issues: UnitReorganizationAccountIssue[] = [];
  const targetUnitName = destinationUnitName || db.getUnit(destinationUnitId)?.name || 'Nova Unidade';

  for (const memberId of selectedMemberIds) {
    const member = db.getMember(memberId);
    if (!member) continue;

    const analysis = evaluateMemberAccountsOnTransfer(
      memberId,
      member.unitId,
      destinationUnitId,
      targetUnitName
    );

    if (analysis.hasAccount && analysis.account) {
      const acc = analysis.account;
      if (analysis.isUnitAccount) {
        issues.push({
          accountId: acc.id,
          memberId: member.id,
          memberName: member.fullName,
          username: acc.username,
          accessArea: acc.accessArea,
          callingTitle: acc.callingTitle || 'Liderança de Unidade',
          unitId: member.unitId,
          unitName: db.getUnit(member.unitId)?.name || 'Unidade Anterior',
          isUnitAccount: true,
          isStakeAccount: false,
          status: 'blocks_execution',
          message:
            'Conta vinculada à unidade de origem detectada. Para segurança da unidade, o acesso deve ser resolvido no Gerenciamento de Contas antes de concluir a reorganização.',
        });
      } else if (analysis.isStakeAccount) {
        issues.push({
          accountId: acc.id,
          memberId: member.id,
          memberName: member.fullName,
          username: acc.username,
          accessArea: acc.accessArea,
          callingTitle: acc.callingTitle || 'Liderança da Estaca',
          unitId: member.unitId,
          unitName: db.getUnit(member.unitId)?.name || 'Unidade Anterior',
          isUnitAccount: false,
          isStakeAccount: true,
          status: 'preserved_stake',
          message:
            'Conta da Estaca: responsabilidade e privilégios na Estaca serão preservados normalmente. Apenas a unidade de residência será atualizada.',
        });
      }
    }
  }

  return issues;
}

export interface SaveReorganizationDraftInput {
  id?: string;
  stakeId: string;
  destinationUnitId: string;
  sourceUnitIds: string[];
  effectiveDate: string;
  selectedMemberIds: string[];
  explicitFamilyIds?: string[];
  notes?: string;
  createdByMemberId?: string;
  createdByMemberName?: string;
}

/**
 * Salva ou atualiza um rascunho de reorganização de unidades.
 */
export function saveReorganizationDraft(input: SaveReorganizationDraftInput): UnitReorganization {
  const destUnit = db.getUnit(input.destinationUnitId);
  const destinationUnitName = destUnit?.name || 'Unidade de Destino';
  const sourceUnitNames = input.sourceUnitIds.map(uid => db.getUnit(uid)?.name || uid);

  const existingDraft = input.id ? db.getUnitReorganization(input.id) : db.getActiveReorganizationDraft(input.stakeId);
  const now = new Date().toISOString();

  const draft: UnitReorganization = {
    id: input.id || existingDraft?.id || generateId(),
    stakeId: input.stakeId,
    destinationUnitId: input.destinationUnitId,
    destinationUnitName,
    sourceUnitIds: [...input.sourceUnitIds],
    sourceUnitNames,
    effectiveDate: normalizeDateOnly(input.effectiveDate) || normalizeDateOnly(now),
    status: 'draft',
    selectedMemberIds: [...input.selectedMemberIds],
    explicitFamilyIds: input.explicitFamilyIds ? [...input.explicitFamilyIds] : undefined,
    notes: input.notes,
    createdByMemberId: input.createdByMemberId,
    createdByMemberName: input.createdByMemberName,
    createdAt: existingDraft?.createdAt || now,
    updatedAt: now,
  };

  db.saveUnitReorganization(draft);
  return draft;
}

/**
 * Descarta um rascunho ativo de reorganização.
 */
export function discardReorganizationDraft(draftId: string): void {
  db.deleteUnitReorganizationDraft(draftId);
}

export type PartialFamilyDecision = 'SAME_HOUSEHOLD' | 'SEPARATE_HOUSEHOLD';

export interface ExecuteReorganizationInput {
  draftId?: string;
  stakeId: string;
  destinationUnitId: string;
  sourceUnitIds: string[];
  effectiveDate: string;
  selectedMemberIds: string[];
  explicitFamilyIds?: string[];
  partialFamilyDecisions?: {
    familyId: string;
    decision: PartialFamilyDecision;
    newLeaderId?: string;
  }[];
  notes?: string;
  createdByMemberId?: string;
  createdByMemberName?: string;
}

export interface ExecuteReorganizationResult {
  reorganization: UnitReorganization;
  transferredCount: number;
}

/**
 * Executa de forma atômica e definitiva a Reorganização de Unidades.
 * 1. Valida unidade de destino, unidades de origem e membros selecionados.
 * 2. Valida pendências de contas de unidade (bloqueia se houver contas não tratadas).
 * 3. Para cada membro selecionado:
 *    - Transfere registro preservando histórico temporal (recordMemberUnitTransfer)
 *    - Libera chamados da unidade de origem sem afetar os da Estaca (handleMemberCallingsOnTransfer)
 *    - Trata conta de usuário (handleMemberAccountTransfer)
 *    - Constrói snapshot completo com nomes, unidade de origem e família
 * 4. Para famílias:
 *    - Se todos os membros migraram, a família migra para a nova unidade
 *    - Se apenas parte migrou, a família original permanece na unidade de origem
 * 5. Registra o histórico definitivo da reorganização (status: 'completed').
 * 6. Remove ou substitui o rascunho correspondente.
 */
export function executeUnitReorganization(
  input: ExecuteReorganizationInput
): ExecuteReorganizationResult {
  if (!input.destinationUnitId) {
    throw new Error('Selecione a unidade de destino.');
  }

  const destUnit = db.getUnit(input.destinationUnitId);
  if (!destUnit || destUnit.active === false) {
    throw new Error('A unidade de destino selecionada é inválida ou inativa.');
  }

  if (!input.selectedMemberIds || input.selectedMemberIds.length === 0) {
    throw new Error('Nenhum membro selecionado para transferência.');
  }

  const effectiveDate = normalizeDateOnly(input.effectiveDate) || normalizeDateOnly(new Date().toISOString());

  // Validação de contas que bloqueiam a reorganização
  const accountIssues = detectReorganizationAccountIssues(
    input.selectedMemberIds,
    input.destinationUnitId,
    destUnit.name
  );
  const blockingIssues = accountIssues.filter(i => i.status === 'blocks_execution');
  if (blockingIssues.length > 0) {
    throw new Error(
      `Não é possível concluir a reorganização: ${blockingIssues.length} membro(s) possuem contas com privilégios na unidade de origem. Ajuste-as no Gerenciamento de Contas antes de prosseguir.`
    );
  }

  // Validação de intenção explícita de transferência familiar
  if (input.explicitFamilyIds && input.explicitFamilyIds.length > 0) {
    const selectedSet = new Set(input.selectedMemberIds);
    for (const famId of input.explicitFamilyIds) {
      const family = db.getFamily(famId);
      if (!family) {
        throw new Error(`Família indicada para transferência explícita não encontrada (ID: ${famId}).`);
      }
      if (!input.sourceUnitIds.includes(family.unitId)) {
        throw new Error(`A família "${family.name}" não pertence às unidades de origem selecionadas para a reorganização.`);
      }
      const missingMembers = (family.members || []).filter(link => !selectedSet.has(link.memberId));
      if (missingMembers.length > 0) {
        throw new Error(
          `A transferência explícita da família "${family.name}" foi solicitada, mas nem todos os seus integrantes estão selecionados para transferência (${missingMembers.length} ausente(s)).`
        );
      }
    }
  }

  const REORG_LOCK_KEY = 'contagem_plus_reorg_lock';
  if (typeof window !== 'undefined') {
    const lockStr = localStorage.getItem(REORG_LOCK_KEY);
    if (lockStr) {
      try {
        const lock = JSON.parse(lockStr);
        const ageMinutes = (Date.now() - new Date(lock.startedAt).getTime()) / 60000;
        if (ageMinutes < 5) {
          throw new Error('Uma reorganização já está em andamento em outra aba. Aguarde a conclusão.');
        } else {
          // Lock obsoleto
          localStorage.removeItem(REORG_LOCK_KEY);
        }
      } catch (e) {
        if (e instanceof Error && e.message.includes('outra aba')) throw e;
        localStorage.removeItem(REORG_LOCK_KEY);
      }
    }
  }

  const reorganizationId = input.draftId || generateId();
  if (typeof window !== 'undefined') {
    localStorage.setItem(REORG_LOCK_KEY, JSON.stringify({
      id: reorganizationId,
      startedAt: new Date().toISOString(),
      status: 'processing'
    }));
  }

  try {
    // 0. Inicia transação atômica em memória. Todas as funções posteriores modificarão apenas o clone transacional.
    db.beginTransaction();

    const snapshots: UnitReorganizationMemberSnapshot[] = [];
    const distinctSourceUnitIds = new Set<string>(input.sourceUnitIds);

    // Executa a transferência de cada membro
    for (const memberId of input.selectedMemberIds) {
      const member = db.getMember(memberId);
      if (!member) continue;

      const sourceUnitId = member.unitId;
      distinctSourceUnitIds.add(sourceUnitId);
      const sourceUnit = db.getUnit(sourceUnitId);
      const sourceUnitName = sourceUnit?.name || 'Unidade Anterior';

      // Identifica família antes de transferir
      const family = db.getFamilyForMember(sourceUnitId, memberId);

      // 1. Vínculo Histórico de Unidade
      const updatedMember = recordMemberUnitTransfer(member, input.destinationUnitId, {
        effectiveDate,
      });
      db.saveMember(updatedMember, { skipFamilyCleanup: true });

      // 2. Chamados na unidade de origem (desvinculados sem criar chamados no destino)
      handleMemberCallingsOnTransfer(db, memberId, sourceUnitId);

      // 3. Contas de usuário
      handleMemberAccountTransfer(memberId, sourceUnitId, input.destinationUnitId, destUnit.name);

      // 4. Snapshot para conferência
      snapshots.push({
        memberId: member.id,
        fullName: member.fullName,
        sourceUnitId,
        sourceUnitName,
        destinationUnitId: input.destinationUnitId,
        destinationUnitName: destUnit.name,
        familyName: family?.name,
        familyId: family?.id,
        isFriendOfChurch: !!member.isFriendOfChurch,
      });
    }

    // Atualização de Famílias
    const explicitFamilySet = new Set(input.explicitFamilyIds || []);

    for (const srcUnitId of distinctSourceUnitIds) {
      const families = db.getFamilies(srcUnitId);
      for (const fam of families) {
        if (!fam.members || fam.members.length === 0) continue;
        
        const selectedMembersInFam = fam.members.filter(link => input.selectedMemberIds.includes(link.memberId));
        
        if (selectedMembersInFam.length === 0) continue; // Nenhum membro transferido, não afeta a família.

        const allMovedToDest = selectedMembersInFam.length === fam.members.length;
        const isExplicitFamilyTransfer = explicitFamilySet.has(fam.id);

        if (allMovedToDest && isExplicitFamilyTransfer) {
          // Transferência explícita de família completa como grupo:
          // A família inteira migra para a unidade de destino com integrantes, papéis e liderança preservados
          db.saveFamily({
            ...fam,
            unitId: input.destinationUnitId,
            updatedAt: new Date().toISOString(),
          });
        } else {
          // Transferência individual de integrantes (ou parcial, ou lote sem intenção explícita de família):
          // Os integrantes transferidos chegam ao destino sem vínculo familiar.
          // Na unidade de origem:
          // - Se restarem integrantes: a família original permanece com os restantes (e novo líder se necessário)
          // - Se não restar nenhum integrante: a família de origem é removida (deleteFamily), pois todos saíram individualmente
          const remainingMembers = fam.members.filter(link => !input.selectedMemberIds.includes(link.memberId));
          
          if (remainingMembers.length > 0) {
            let newLeaderId = fam.leaderMemberId;
            
            // Se o líder original estava entre os transferidos:
            if (fam.leaderMemberId && input.selectedMemberIds.includes(fam.leaderMemberId)) {
               const decisionInput = input.partialFamilyDecisions?.find(d => d.familyId === fam.id);
               if (decisionInput?.newLeaderId && remainingMembers.some(m => m.memberId === decisionInput.newLeaderId)) {
                 newLeaderId = decisionInput.newLeaderId;
               } else if (remainingMembers.length === 1) {
                 // Responsável único quando resta somente uma pessoa
                 newLeaderId = remainingMembers[0].memberId;
               } else {
                 // Não atribua arbitrariamente a liderança familiar a outro integrante quando houver múltiplas pessoas
                 newLeaderId = '';
               }
            }

            db.saveFamily({
              ...fam,
              members: remainingMembers,
              leaderMemberId: newLeaderId,
              updatedAt: new Date().toISOString(),
            });
          } else {
            // Todos os integrantes saíram individualmente: a família na origem é excluída
            // e nenhuma família é recriada no destino.
            db.deleteFamily(fam.id);
          }
        }
      }
    }

    // Salva o registro histórico concluído
    const now = new Date().toISOString();
    const finalSourceUnitIds = Array.from(distinctSourceUnitIds);
    const finalSourceUnitNames = finalSourceUnitIds.map(uid => db.getUnit(uid)?.name || uid);

    const completed: UnitReorganization = {
      id: reorganizationId,
      stakeId: input.stakeId,
      destinationUnitId: input.destinationUnitId,
      destinationUnitName: destUnit.name,
      sourceUnitIds: finalSourceUnitIds,
      sourceUnitNames: finalSourceUnitNames,
      effectiveDate,
      status: 'completed',
      selectedMemberIds: [...input.selectedMemberIds],
      explicitFamilyIds: input.explicitFamilyIds ? [...input.explicitFamilyIds] : undefined,
      transferredMembersSnapshot: snapshots,
      notes: input.notes,
      createdByMemberId: input.createdByMemberId,
      createdByMemberName: input.createdByMemberName,
      createdAt: now,
      updatedAt: now,
      completedAt: now,
    };

    db.saveUnitReorganization(completed);

    // Consolida gravação no banco atômico
    db.commitTransaction();

    return {
      reorganization: completed,
      transferredCount: snapshots.length,
    };

  } catch (error) {
    db.rollbackTransaction();
    if (typeof window !== 'undefined') {
      localStorage.setItem(REORG_LOCK_KEY, JSON.stringify({
        id: reorganizationId,
        startedAt: new Date().toISOString(),
        status: 'failed',
        error: error instanceof Error ? error.message : String(error)
      }));
    }
    throw error;
  } finally {
    if (typeof window !== 'undefined') {
      // Removeremos o lock do local storage apenas se tudo funcionou. 
      // Se falhou (tiver catch), manteremos como failed para debug/aviso opcional futuro.
      // Entretanto, o requisito diz: "Garantir que operações incompletas possam ser identificadas... 
      // ...identifique a necessidade de recuperação... Impeça novas reorganizações conflitantes até resolver o estado pendente".
      // Então, não apagamos em caso de erro, só em caso de sucesso.
      const finalStateStr = localStorage.getItem(REORG_LOCK_KEY);
      if (finalStateStr) {
         try {
            const finalState = JSON.parse(finalStateStr);
            if (finalState.status === 'processing' || finalState.status === 'completed') {
               // Em caso de sucesso puro ou algo que não falhou explícito:
               localStorage.removeItem(REORG_LOCK_KEY);
            }
         } catch(e) {}
      }
    }
  }
}
