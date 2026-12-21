'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { AppBottomSheet } from '@/components/design-system/sheets/AppBottomSheet';
import { PrimaryButton, SecondaryButton } from '@/components/design-system/buttons';
import { Input, SectionLabel } from '@/components/design-system/forms';
import { MaterialSymbol, toast } from '@/components/design-system';
import { ConfirmDialog } from '@/components/design-system/ConfirmDialog';
import { Member, UnitFamily, FamilyRole, FamilyMemberLink } from '@/lib/types';
import {
  validateFamilySurname,
  getFamilyDisplayName,
  getFamilyMemberCandidates,
  formatFamilyRoleLabel,
  compareFamilyMembers,
} from '@/lib/services/families';
import { getMemberAgeSummary, formatBrazilianFamilyName } from '@/lib/utils';
import { generateId } from '@/lib/utils/id';
import { matchesNormalizedSearch } from '@/lib/utils/member-search';

interface FamilyEditSheetProps {
  isOpen: boolean;
  onClose: () => void;
  mode: 'create' | 'edit';
  family: UnitFamily | null;
  unitId: string;
  allMembers: Member[];
  allFamilies: UnitFamily[];
  onSave: (family: UnitFamily) => void;
  onDelete?: (familyId: string) => void;
}

export function FamilyEditSheet({
  isOpen,
  onClose,
  mode,
  family,
  unitId,
  allMembers,
  allFamilies,
  onSave,
  onDelete,
}: FamilyEditSheetProps) {
  const [surname, setSurname] = useState('');
  const [selectedLinks, setSelectedLinks] = useState<FamilyMemberLink[]>([]);
  const [leaderMemberId, setLeaderMemberId] = useState('');
  const [candidateSearch, setCandidateSearch] = useState('');

  // Dialog de transferência de membro já vinculado a outra família
  const [transferTarget, setTransferTarget] = useState<{
    member: Member;
    existingFamily: UnitFamily;
  } | null>(null);

  // Dialog de confirmação para desfazer agrupamento
  const [isConfirmDeleteOpen, setIsConfirmDeleteOpen] = useState(false);

  // Mapa de membros por ID
  const membersMap = useMemo(() => {
    const map = new Map<string, Member>();
    for (const m of allMembers) {
      map.set(m.id, m);
    }
    return map;
  }, [allMembers]);

  // Inicialização ao abrir ou mudar de família
  useEffect(() => {
    if (isOpen) {
      if (mode === 'edit' && family) {
        setSurname(family.name);
        setSelectedLinks([...family.members]);
        setLeaderMemberId(family.leaderMemberId || '');
      } else {
        setSurname('');
        setSelectedLinks([]);
        setLeaderMemberId('');
      }
      setCandidateSearch('');
      setTransferTarget(null);
      setIsConfirmDeleteOpen(false);
    }
  }, [isOpen, mode, family]);

  // Ajusta automaticamente o líder se houver apenas 1 integrante
  useEffect(() => {
    if (selectedLinks.length === 1) {
      setLeaderMemberId(selectedLinks[0].memberId);
    } else if (
      selectedLinks.length > 1 &&
      (!leaderMemberId || !selectedLinks.some(l => l.memberId === leaderMemberId))
    ) {
      // Se o líder foi removido ou está vazio, sugere o primeiro
      setLeaderMemberId(selectedLinks[0].memberId);
    }
  }, [selectedLinks, leaderMemberId]);

  // Validação do sobrenome
  const surnameValidation = useMemo(() => {
    if (!surname.trim()) {
      return { isValid: false, error: undefined, formattedName: '' };
    }
    return validateFamilySurname(surname);
  }, [surname]);

  // Checa duplicidade do sobrenome na unidade
  const hasDuplicateSurnameInUnit = useMemo(() => {
    if (!surnameValidation.isValid) return false;
    const targetNorm = surnameValidation.formattedName.toLowerCase();
    const matches = allFamilies.filter(
      f => f.name.toLowerCase() === targetNorm && (mode === 'create' || f.id !== family?.id)
    );
    return matches.length > 0;
  }, [surnameValidation, allFamilies, mode, family]);

  // Set de IDs já selecionados
  const selectedMemberIds = useMemo(() => {
    return new Set(selectedLinks.map(l => l.memberId));
  }, [selectedLinks]);

  // Integrantes selecionados ordenados por hierarquia
  const sortedSelectedMembers = useMemo(() => {
    const list = selectedLinks
      .map(link => {
        const member = membersMap.get(link.memberId);
        return member ? { member, role: link.role, link } : null;
      })
      .filter((item): item is { member: Member; role: FamilyRole; link: FamilyMemberLink } => item !== null);

    return list.sort((a, b) => compareFamilyMembers(a, b));
  }, [selectedLinks, membersMap]);

  // Estado de limite de exibição progressiva de candidatos
  const [candidateDisplayLimit, setCandidateDisplayLimit] = useState(25);

  // Candidatos sugeridos e filtrados pela barra de busca sem limite artificial rígido
  const allCandidates = useMemo(() => {
    const rawCandidates = getFamilyMemberCandidates(
      allMembers,
      surname,
      selectedMemberIds,
      allFamilies,
      unitId
    );

    const query = candidateSearch.trim();
    if (!query) return rawCandidates;

    // Filtra e prioriza relevância da busca quando há termo digitado
    return rawCandidates.filter(c => matchesNormalizedSearch(c.member.fullName, query));
  }, [allMembers, surname, selectedMemberIds, allFamilies, unitId, candidateSearch]);

  const displayedCandidates = useMemo(() => {
    return allCandidates.slice(0, candidateDisplayLimit);
  }, [allCandidates, candidateDisplayLimit]);

  // Handlers para integrantes
  const handleAddMember = (member: Member) => {
    // Determina papel inicial sugerido (sem imposição rígida)
    const initialRole: FamilyRole = 'filho';
    setSelectedLinks(prev => [...prev, { memberId: member.id, role: initialRole }]);
    setCandidateSearch('');
  };

  const handleCandidateClick = (member: Member, existingFamily?: UnitFamily) => {
    if (existingFamily) {
      setTransferTarget({ member, existingFamily });
    } else {
      handleAddMember(member);
    }
  };

  const handleConfirmTransfer = () => {
    if (transferTarget) {
      handleAddMember(transferTarget.member);
      setTransferTarget(null);
    }
  };

  const handleRemoveMember = (memberId: string) => {
    setSelectedLinks(prev => prev.filter(l => l.memberId !== memberId));
  };

  const handleChangeRole = (memberId: string, role: FamilyRole) => {
    setSelectedLinks(prev =>
      prev.map(l => (l.memberId === memberId ? { ...l, role } : l))
    );
  };

  const handleSetLeader = (memberId: string) => {
    setLeaderMemberId(memberId);
  };

  // Salvar
  const handleSave = () => {
    if (!surnameValidation.isValid) {
      toast.error(surnameValidation.error || 'Informe apenas um sobrenome válido.');
      return;
    }

    if (selectedLinks.length === 0) {
      toast.error('Adicione pelo menos um integrante à família.');
      return;
    }

    if (!leaderMemberId || !selectedLinks.some(l => l.memberId === leaderMemberId)) {
      toast.error('Defina o Líder da Família entre os integrantes selecionados.');
      return;
    }

    const now = new Date().toISOString();
    const updatedFamily: UnitFamily = {
      id: family?.id || `fam_${generateId()}`,
      unitId,
      name: surnameValidation.formattedName,
      leaderMemberId,
      members: selectedLinks,
      createdAt: family?.createdAt || now,
      updatedAt: now,
    };

    onSave(updatedFamily);
    toast.success(mode === 'create' ? `Família ${updatedFamily.name} organizada!` : `Família ${updatedFamily.name} atualizada!`);
    onClose();
  };

  const handleDelete = () => {
    if (family && onDelete) {
      onDelete(family.id);
      toast.success('O agrupamento familiar foi removido.');
      setIsConfirmDeleteOpen(false);
      onClose();
    }
  };

  return (
    <>
      <AppBottomSheet
        isOpen={isOpen}
        onClose={onClose}
        title={mode === 'create' ? 'Organizar Nova Família' : `Família ${family?.name || ''}`}
        actions={
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 w-full">
            {mode === 'edit' && onDelete && (
              <button
                type="button"
                onClick={() => setIsConfirmDeleteOpen(true)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-800 dark:text-rose-400 hover:text-rose-900 px-3 py-2 rounded-xl transition-colors min-h-[44px]"
              >
                <MaterialSymbol name="delete" size={18} />
                <span>Desfazer família</span>
              </button>
            )}
            <div className="flex items-center gap-2 w-full sm:w-auto sm:ml-auto">
              <SecondaryButton onClick={onClose} className="flex-1 sm:flex-initial">
                Cancelar
              </SecondaryButton>
              <PrimaryButton onClick={handleSave} className="flex-1 sm:flex-initial" iconLeft="check">
                {mode === 'create' ? 'Organizar Família' : 'Salvar Alterações'}
              </PrimaryButton>
            </div>
          </div>
        }
      >
        <div className="flex flex-col gap-6 pb-4">
          {/* Seção 1: Sobrenome da Família */}
          <div className="flex flex-col gap-2">
            <label className="text-sm font-semibold text-on-surface">
              Sobrenome da Família <span className="text-rose-500">*</span>
            </label>
            <Input
              type="text"
              placeholder="Ex.: Lopes"
              value={surname}
              onChange={e => setSurname(e.target.value)}
              onBlur={() => {
                if (surname.trim()) {
                  setSurname(formatBrazilianFamilyName(surname));
                }
              }}
              className="bg-surface"
              error={surname && !surnameValidation.isValid ? surnameValidation.error : undefined}
            />
            <p className="text-xs text-on-surface-variant">
              Informe apenas um sobrenome para identificação visual limpa no aplicativo.
            </p>

            {hasDuplicateSurnameInUnit && (
              <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700/60 text-amber-950 dark:text-amber-200 text-xs mt-1 shadow-xs">
                <MaterialSymbol name="info" size={18} className="shrink-0 text-amber-800 dark:text-amber-400 mt-0.5" />
                <span>
                  Já existe outra família com este sobrenome na unidade. Esta família será diferenciada automaticamente pelo nome do líder.
                </span>
              </div>
            )}
          </div>

          {/* Seção 2: Integrantes Selecionados */}
          <div className="flex flex-col gap-3">
            <SectionLabel 
              title={`Integrantes da Família (${sortedSelectedMembers.length})`}
              subtitle={sortedSelectedMembers.length > 1 ? "Selecione quem é o líder da família" : undefined}
            />

            {sortedSelectedMembers.length === 0 ? (
              <div className="p-4 rounded-xl border border-dashed border-outline-variant/60 bg-surface-container-low text-center">
                <p className="text-sm text-on-surface-variant">
                  Nenhum integrante adicionado. Busque pessoas abaixo para compor a família.
                </p>
              </div>
            ) : (
              <div className="flex flex-col divide-y divide-outline-variant/20 border border-outline-variant/40 rounded-xl bg-surface p-2">
                {sortedSelectedMembers.map(({ member, role }) => {
                  const isLeader = leaderMemberId === member.id;
                  const ageSummary = getMemberAgeSummary(member);

                  return (
                    <div
                      key={member.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3 px-2"
                    >
                      {/* Info do Membro */}
                      <div className="flex items-center gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => handleSetLeader(member.id)}
                          title={isLeader ? 'Líder da Família' : 'Definir como Líder da Família'}
                          aria-label={isLeader ? 'Líder da Família' : 'Definir como Líder da Família'}
                          className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                            isLeader
                              ? 'bg-info-container text-info-deep ring-2 ring-info/30 shadow-xs'
                              : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high'
                          }`}
                        >
                          <MaterialSymbol 
                            name={isLeader ? 'star' : 'star_border'} 
                            size={20} 
                            className={isLeader ? 'fill-current text-info-deep' : ''} 
                          />
                        </button>

                        <div className="flex flex-col min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-semibold text-on-surface truncate">
                              {member.fullName}
                            </span>
                            {isLeader && (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold tracking-wide bg-info-container text-info-deep shadow-xs">
                                <MaterialSymbol name="star" size={13} className="fill-current text-info-deep" />
                                <span>Líder da Família</span>
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 text-xs text-on-surface-variant">
                            {ageSummary.ageText && <span>{ageSummary.ageText}</span>}
                            {ageSummary.ageText && ageSummary.birthdayText && <span>&middot;</span>}
                            {ageSummary.birthdayText && <span>Aniv. {ageSummary.birthdayText}</span>}
                          </div>
                        </div>
                      </div>

                      {/* Seletor de Papéis e Ação de Remover com Touch Targets Ergonômicos */}
                      <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                        <div className="inline-flex rounded-xl bg-surface-container p-1 border border-outline-variant/30" role="group" aria-label="Papel na família">
                          <button
                            type="button"
                            onClick={() => handleChangeRole(member.id, 'pai')}
                            aria-pressed={role === 'pai'}
                            className={`px-3 py-1.5 min-h-[36px] text-xs font-semibold rounded-lg transition-colors ${
                              role === 'pai'
                                ? 'bg-primary text-on-primary shadow-xs'
                                : 'text-on-surface-variant hover:text-on-surface'
                            }`}
                          >
                            Pai
                          </button>
                          <button
                            type="button"
                            onClick={() => handleChangeRole(member.id, 'mae')}
                            aria-pressed={role === 'mae'}
                            className={`px-3 py-1.5 min-h-[36px] text-xs font-semibold rounded-lg transition-colors ${
                              role === 'mae'
                                ? 'bg-primary text-on-primary shadow-xs'
                                : 'text-on-surface-variant hover:text-on-surface'
                            }`}
                          >
                            Mãe
                          </button>
                          <button
                            type="button"
                            onClick={() => handleChangeRole(member.id, 'filho')}
                            aria-pressed={role === 'filho'}
                            className={`px-3 py-1.5 min-h-[36px] text-xs font-semibold rounded-lg transition-colors ${
                              role === 'filho'
                                ? 'bg-primary text-on-primary shadow-xs'
                                : 'text-on-surface-variant hover:text-on-surface'
                            }`}
                          >
                            Filho(a)
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleRemoveMember(member.id)}
                          className="w-9 h-9 flex items-center justify-center rounded-xl text-on-surface-variant hover:text-rose-600 hover:bg-rose-500/10 transition-colors"
                          title="Remover integrante"
                          aria-label={`Remover ${member.fullName} da família`}
                        >
                          <MaterialSymbol name="close" size={18} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Seção 3: Localizar e Adicionar Integrantes */}
          <div className="flex flex-col gap-2.5">
            <SectionLabel 
              title="Localizar e Adicionar Pessoas da Unidade"
              subtitle={candidateSearch.trim()
                ? `${allCandidates.length} ${allCandidates.length === 1 ? 'encontrada' : 'encontradas'}`
                : `${allCandidates.length} ${allCandidates.length === 1 ? 'disponível' : 'disponíveis'}`}
            />

            <Input
              type="text"
              placeholder="Buscar pessoa pelo nome..."
              value={candidateSearch}
              onChange={e => {
                setCandidateSearch(e.target.value);
                setCandidateDisplayLimit(25);
              }}
              iconLeft={<MaterialSymbol name="search" size={20} />}
              className="bg-surface"
            />

            {surname && !candidateSearch.trim() && (
              <p className="text-xs text-on-surface-variant">
                Pessoas com sobrenome <strong>{surname}</strong> ou com presença na frequência aparecem no topo das sugestões.
              </p>
            )}

            <div className="flex flex-col divide-y divide-outline-variant/20 border border-outline-variant/40 rounded-xl bg-surface max-h-64 overflow-y-auto no-scrollbar">
              {displayedCandidates.length === 0 ? (
                <div className="p-4 text-center text-xs text-on-surface-variant">
                  {candidateSearch.trim()
                    ? `Nenhuma pessoa encontrada com o termo "${candidateSearch.trim()}".`
                    : 'Nenhum outro membro disponível nesta unidade.'}
                </div>
              ) : (
                <>
                  {displayedCandidates.map(({ member, existingFamily, matchesSurname }) => {
                    const ageSummary = getMemberAgeSummary(member);

                    return (
                      <button
                        key={member.id}
                        type="button"
                        onClick={() => handleCandidateClick(member, existingFamily)}
                        className="flex items-center justify-between p-3 hover:bg-surface-container-low transition-colors text-left w-full gap-3 group"
                      >
                        <div className="flex flex-col min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-medium text-on-surface group-hover:text-primary transition-colors">
                              {member.fullName}
                            </span>
                            {matchesSurname && (
                              <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded bg-primary/10 text-primary border border-primary/20">
                                Sugestão
                              </span>
                            )}
                            {existingFamily && (
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 shadow-xs">
                                Família {existingFamily.name}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 text-xs text-on-surface-variant mt-0.5">
                            {ageSummary.ageText && <span>{ageSummary.ageText}</span>}
                            {member.gender && (
                              <>
                                {ageSummary.ageText && <span>&middot;</span>}
                                <span>{member.gender === 'M' ? 'Masc.' : 'Fem.'}</span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="shrink-0 text-primary flex items-center gap-1 text-xs font-semibold opacity-80 group-hover:opacity-100">
                          <MaterialSymbol name="add_circle" size={20} />
                          <span className="hidden sm:inline">Adicionar</span>
                        </div>
                      </button>
                    );
                  })}

                  {allCandidates.length > displayedCandidates.length && (
                    <button
                      type="button"
                      onClick={() => setCandidateDisplayLimit(prev => prev + 30)}
                      className="w-full py-2.5 px-4 text-xs font-semibold text-primary hover:bg-primary/5 transition-colors text-center border-t border-outline-variant/20 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <MaterialSymbol name="expand_more" size={16} />
                      <span>Mostrar mais pessoas ({allCandidates.length - displayedCandidates.length} restantes)</span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </AppBottomSheet>

      {/* Confirmação de transferência entre famílias */}
      <ConfirmDialog
        isOpen={Boolean(transferTarget)}
        title="Pessoa já vinculada a outra família"
        description={`${transferTarget?.member.fullName} já pertence à Família ${transferTarget?.existingFamily.name}. Deseja transferi-la para esta família? Essa ação removerá o vínculo anterior sem afetar o cadastro, chamados ou histórico de frequência.`}
        confirmText="Transferir para esta família"
        cancelText="Cancelar"
        onConfirm={handleConfirmTransfer}
        onCancel={() => setTransferTarget(null)}
      />

      {/* Confirmação de exclusão / desfazer agrupamento */}
      <ConfirmDialog
        isOpen={isConfirmDeleteOpen}
        title="Desfazer agrupamento familiar?"
        description="Esta ação removerá apenas o vínculo e agrupamento familiar. Todos os membros continuarão cadastrados normalmente na unidade."
        confirmText="Desfazer família"
        cancelText="Cancelar"
        isDestructive={true}
        onConfirm={handleDelete}
        onCancel={() => setIsConfirmDeleteOpen(false)}
      />
    </>
  );
}
