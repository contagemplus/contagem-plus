'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { useSafeAuth } from '@/components/auth-provider';
import { useDbSubscribe } from '@/lib/hooks/useDbSubscribe';
import { canEditStakeModuleCard } from '@/lib/services/account-permissions';
import { db } from '@/lib/storage';
import { Member, Unit, UnitCalling, UserAccount } from '@/lib/types';
import {
  BackButton,
  PrimaryButton,
  SecondaryButton,
  Input,
  MaterialSymbol,
  Card,
  AppBottomSheet,
  toast,
} from '@/components/design-system';
import { SkeletonPage } from '@/components/design-system/skeletons';
import { cn } from '@/lib/utils';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  groupStakeCallingsHierarchical,
  getStakeOrganizationIcon,
  StakeCallingGroupHierarchical,
} from '@/lib/services/stake-leadership-callings';
import { adjustCallingTitleGender, calculateCallingOrder } from '@/lib/services/callings';
import { StakeCallingEditSheet } from '@/components/stake/StakeCallingEditSheet';

export default function StakeLeadershipPage() {
  const router = useRouter();
  const { stake } = useStakeScope();
  const { user } = useSafeAuth();
  const dbTick = useDbSubscribe();
  const stakeId = stake?.id || 's1';
  const canEdit = useMemo(() => {
    void dbTick;
    return user ? canEditStakeModuleCard(user, 'conselho', 'lideranca', stakeId) : true;
  }, [user, stakeId, dbTick]);
  const canImportSpreadsheet = useMemo(() => {
    void dbTick;
    return !user || canEditStakeModuleCard(user, 'gestao', 'base_dados_backup', stakeId);
  }, [user, stakeId, dbTick]);

  const [callings, setCallings] = useState<UnitCalling[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [accounts, setAccounts] = useState<UserAccount[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [mounted, setMounted] = useState(false);

  // Set de tópicos expandidos
  const [expandedTopics, setExpandedTopics] = useState<Set<string>>(new Set());

  // Set de subtópicos expandidos (chave: `${topic}:::${subtopic}`)
  const [expandedSubtopics, setExpandedSubtopics] = useState<Set<string>>(new Set());

  // Estado do Bottom Sheet de edição / criação de chamado de organização
  const [sheetState, setSheetState] = useState<{
    isOpen: boolean;
    mode: 'edit' | 'create';
    calling: UnitCalling | null;
  }>({
    isOpen: false,
    mode: 'edit',
    calling: null,
  });

  // Estado do diálogo para líderes da Gestão (Presidência e Sumo Conselho)
  const [gestaoLeaderSheet, setGestaoLeaderSheet] = useState<{
    isOpen: boolean;
    calling: UnitCalling | null;
  }>({
    isOpen: false,
    calling: null,
  });

  // Carrega os dados da Estaca
  const loadData = useCallback(() => {
    if (typeof window === 'undefined') return;
    try {
      const stakeLeadershipList = db.getStakeLeadershipCallings
        ? db.getStakeLeadershipCallings(stakeId)
        : [];
      setCallings(stakeLeadershipList);
      setMembers(db.getMembers());
      setUnits(db.getUnits());
      setAccounts(db.getUserAccounts());
    } catch (err: any) {
      console.error('Erro ao carregar dados da liderança da estaca:', err);
    }
  }, [stakeId]);

  useEffect(() => {
    setMounted(true);
    loadData();
    const unsubscribe = db.subscribe(() => {
      loadData();
    });
    return () => unsubscribe();
  }, [loadData]);

  // Mapa de membros por id e por nome para conferir gênero
  const membersMap = useMemo(() => {
    const map = new Map<string, Member>();
    for (const m of members) {
      map.set(m.id, m);
      map.set(m.fullName.toLowerCase().trim(), m);
    }
    return map;
  }, [members]);

  // Mapa de unidades por id
  const unitsMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const u of units) {
      map.set(u.id, u.name);
    }
    return map;
  }, [units]);

  // Lookup rápido de contas da Gestão para detalhar Sumo Conselheiros
  const accountsById = useMemo(() => {
    const map = new Map<string, UserAccount>();
    for (const acc of accounts) {
      map.set(acc.id, acc);
    }
    return map;
  }, [accounts]);

  const accountsByMemberId = useMemo(() => {
    const map = new Map<string, UserAccount>();
    for (const acc of accounts) {
      if (acc.memberId && acc.status !== 'inactive') {
        map.set(acc.memberId, acc);
      }
    }
    return map;
  }, [accounts]);

  const resolveLinkedAccount = useCallback(
    (calling: UnitCalling): UserAccount | undefined => {
      if (calling.id.startsWith('gestao_')) {
        const maybeId = calling.id.slice('gestao_'.length);
        const byId = accountsById.get(maybeId);
        if (byId) return byId;
      }
      if (calling.memberId) {
        return accountsByMemberId.get(calling.memberId);
      }
      return undefined;
    },
    [accountsById, accountsByMemberId]
  );

  // Agrupa chamados por Tópico e Subtópico
  const callingGroups = useMemo(() => {
    return groupStakeCallingsHierarchical(callings, stakeId);
  }, [callings, stakeId]);

  // Filtragem de busca por texto (membro, chamado, unidade, tópico ou subtópico)
  const filteredGroups = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    if (!query) return callingGroups;

    return callingGroups
      .map((group) => {
        const topicMatches = group.topic.toLowerCase().includes(query);

        // Filtra chamados diretos
        const matchingDirect = group.directCallings.filter(
          (c) =>
            c.title.toLowerCase().includes(query) ||
            (c.memberName && c.memberName.toLowerCase().includes(query)) ||
            (c.memberUnitName && c.memberUnitName.toLowerCase().includes(query)) ||
            (c.designation && c.designation.toLowerCase().includes(query)) ||
            (c.subtopic && c.subtopic.toLowerCase().includes(query)) ||
            topicMatches
        );

        // Filtra subtópicos
        const matchingSubgroups = group.subgroups
          .map((sub) => {
            const subMatches = sub.subtopic.toLowerCase().includes(query) || topicMatches;
            const subCallings = sub.callings.filter(
              (c) =>
                c.title.toLowerCase().includes(query) ||
                (c.memberName && c.memberName.toLowerCase().includes(query)) ||
                (c.memberUnitName && c.memberUnitName.toLowerCase().includes(query)) ||
                subMatches
            );
            if (subCallings.length === 0) return null;
            return {
              ...sub,
              callings: subCallings,
            };
          })
          .filter((s): s is NonNullable<typeof s> => s !== null);

        if (matchingDirect.length === 0 && matchingSubgroups.length === 0) return null;

        const totalFiltered =
          matchingDirect.length +
          matchingSubgroups.reduce((acc, s) => acc + s.callings.length, 0);
        const assignedFiltered =
          matchingDirect.filter((c) => Boolean(c.memberName?.trim())).length +
          matchingSubgroups.reduce(
            (acc, s) => acc + s.callings.filter((c) => Boolean(c.memberName?.trim())).length,
            0
          );

        return {
          ...group,
          directCallings: matchingDirect,
          subgroups: matchingSubgroups,
          totalCallings: totalFiltered,
          assignedCallings: assignedFiltered,
          vacantCallings: totalFiltered - assignedFiltered,
        };
      })
      .filter((g): g is StakeCallingGroupHierarchical => g !== null);
  }, [callingGroups, searchTerm]);

  // Se o usuário pesquisar por texto, expande automaticamente os tópicos e subtópicos com resultados
  useEffect(() => {
    if (searchTerm.trim()) {
      const newTopics = new Set<string>();
      const newSubtopics = new Set<string>();

      for (const g of filteredGroups) {
        newTopics.add(g.topic);
        for (const s of g.subgroups) {
          newSubtopics.add(`${g.topic}:::${s.subtopic}`);
        }
      }
      setExpandedTopics(newTopics);
      setExpandedSubtopics(newSubtopics);
    }
  }, [searchTerm, filteredGroups]);

  const toggleTopic = (topic: string) => {
    setExpandedTopics((prev) => {
      const next = new Set(prev);
      if (next.has(topic)) {
        next.delete(topic);
      } else {
        next.add(topic);
      }
      return next;
    });
  };

  const toggleSubtopic = (topic: string, subtopic: string) => {
    const key = `${topic}:::${subtopic}`;
    setExpandedSubtopics((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const handleOpenCallingAction = (calling: UnitCalling, isGestao: boolean) => {
    if (!canEdit) return;
    if (isGestao) {
      setGestaoLeaderSheet({
        isOpen: true,
        calling,
      });
    } else {
      setSheetState({
        isOpen: true,
        mode: 'edit',
        calling,
      });
    }
  };

  const handleOpenCreate = () => {
    if (!canEdit) return;
    setSheetState({
      isOpen: true,
      mode: 'create',
      calling: null,
    });
  };

  const handleCloseSheet = () => {
    setSheetState((prev) => ({ ...prev, isOpen: false }));
  };

  const handleSaveCalling = (saved: UnitCalling, insertBelowCallingId?: string) => {
    if (!canEdit) return;
    if (sheetState.mode === 'create') {
      const { targetOrder, updatedCallings } = calculateCallingOrder(
        callings,
        saved.organization,
        saved.subtopic,
        insertBelowCallingId
      );
      saved.order = targetOrder;
      const newList = [...updatedCallings, saved];
      if (db.saveStakeLeadershipCallingsList) {
        db.saveStakeLeadershipCallingsList(stakeId, newList);
      }
      toast.success(
        saved.memberName
          ? `${saved.title} atribuído a ${saved.memberName}.`
          : `${saved.title} adicionado à lista.`
      );
    } else {
      if (db.saveStakeLeadershipCalling) {
        db.saveStakeLeadershipCalling(saved);
      }
      toast.success(
        saved.memberName
          ? `${saved.title} atribuído a ${saved.memberName}.`
          : `${saved.title} atualizado.`
      );
    }

    loadData();
  };

  const handleDeleteCalling = (callingId: string) => {
    if (!canEdit) return;
    const calling = callings.find((c) => c.id === callingId);
    if (!calling?.isCustom) {
      toast.error('Chamados oficiais da Igreja não podem ser excluídos.');
      return;
    }

    if (db.deleteStakeLeadershipCalling) {
      db.deleteStakeLeadershipCalling(callingId);
    }
    toast.info(`O chamado "${calling.title}" foi excluído.`);
    loadData();
  };

  if (!mounted) {
    return <SkeletonPage />;
  }

  // Estatísticas gerais da Estaca
  let totalCallings = 0;
  let assignedCallings = 0;
  let vacantCallings = 0;

  for (const g of callingGroups) {
    totalCallings += g.totalCallings;
    assignedCallings += g.assignedCallings;
    vacantCallings += g.vacantCallings;
  }

  // Renderizador de um chamado individual
  const renderCallingItem = (calling: UnitCalling, isGestao = false) => {
    const isAssigned = Boolean(calling.memberName?.trim());

    // Identifica gênero do membro
    let memberGender: 'M' | 'F' | undefined = undefined;
    if (calling.memberId && membersMap.has(calling.memberId)) {
      memberGender = membersMap.get(calling.memberId)?.gender as 'M' | 'F' | undefined;
    } else if (calling.memberName && membersMap.has(calling.memberName.toLowerCase().trim())) {
      memberGender = membersMap.get(calling.memberName.toLowerCase().trim())?.gender as
        | 'M'
        | 'F'
        | undefined;
    }

    const displayTitle = adjustCallingTitleGender(calling.title, memberGender);

    let formattedDate = '';
    if (calling.dateAssigned) {
      try {
        if (calling.dateAssigned.includes('-')) {
          formattedDate = format(parseISO(calling.dateAssigned), 'dd/MM/yyyy', { locale: ptBR });
        } else {
          formattedDate = calling.dateAssigned;
        }
      } catch {
        formattedDate = calling.dateAssigned;
      }
    }

    // Unidade de origem
    const unitName =
      calling.memberUnitName ||
      (calling.memberUnitId ? unitsMap.get(calling.memberUnitId) : undefined);

    // Responsabilidades do Sumo Conselho (guardadas no subtopic ou extra)
    const isHighCouncil = calling.organization === 'Sumo Conselho';
    const linkedAccount = isHighCouncil ? resolveLinkedAccount(calling) : undefined;
    const hcDetails = linkedAccount?.highCouncilDetails;
    const responsibleUnitName =
      hcDetails?.responsibleUnitName ||
      (hcDetails?.responsibleUnitId ? unitsMap.get(hcDetails.responsibleUnitId) : undefined);
    const assignmentTypeLabel =
      hcDetails?.assignmentType === 'quorum_elderes'
        ? 'Quórum de Élderes'
        : hcDetails?.responsibleUnitId
        ? 'Unidade (Ala/Ramo)'
        : undefined;
    const responsibilitiesString = isHighCouncil ? calling.subtopic : undefined;
    const responsibilitiesList = responsibilitiesString
      ? responsibilitiesString.split(',').map((r) => r.trim()).filter(Boolean)
      : [];

    return (
      <div
        key={calling.id}
        role={canEdit ? 'button' : undefined}
        tabIndex={canEdit ? 0 : undefined}
        onClick={canEdit ? () => handleOpenCallingAction(calling, isGestao) : undefined}
        onKeyDown={
          canEdit
            ? (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleOpenCallingAction(calling, isGestao);
                }
              }
            : undefined
        }
        className={cn(
          'group flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 sm:px-4 transition-colors',
          canEdit && 'hover:bg-surface-container-low cursor-pointer'
        )}
      >
        {/* Nome do Chamado e Badges */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 min-w-0 sm:w-1/2">
          <span
            className={cn(
              'text-sm font-semibold text-on-surface break-words transition-colors',
              canEdit && 'group-hover:text-primary'
            )}
          >
            {displayTitle}
          </span>

          <div className="flex items-center gap-1.5 flex-wrap">
            {calling.isCustom && (
              <span className="text-xs font-semibold text-primary bg-primary-container border border-primary/20 rounded-full px-2 py-0.5">
                Chamado Personalizado
              </span>
            )}
            {isGestao && (
              <span className="text-[10px] font-semibold text-management bg-management/10 border border-management/20 rounded px-1.5 py-0.5 flex items-center gap-1">
                <MaterialSymbol name="admin_panel_settings" size={12} />
                <span>Gestão</span>
              </span>
            )}
          </div>
        </div>

        {/* Pessoa Designada ou Em Aberto */}
        <div className="flex items-center justify-between sm:justify-end gap-3 min-w-0 sm:w-1/2">
          {isAssigned ? (
            <div className="flex flex-col items-start sm:items-end min-w-0">
              <span className="text-sm font-bold text-on-surface truncate max-w-[240px] sm:max-w-[280px]">
                {calling.memberName}
              </span>

              <div className="flex flex-wrap items-center sm:justify-end gap-x-2 gap-y-0.5 text-[11px] text-on-surface-variant">
                {isHighCouncil && responsibleUnitName ? (
                  <span className="inline-flex items-center gap-1 font-medium text-primary">
                    <MaterialSymbol name="apartment" size={13} className="shrink-0" />
                    <span>Resp.: {responsibleUnitName}</span>
                  </span>
                ) : (
                  unitName && (
                    <span className="inline-flex items-center gap-1 font-medium text-primary">
                      <MaterialSymbol name="apartment" size={13} className="shrink-0" />
                      <span>{unitName}</span>
                    </span>
                  )
                )}
                {isHighCouncil && assignmentTypeLabel && (
                  <span className="inline-flex items-center text-[11px] font-semibold px-2 py-0.5 rounded-full bg-neutral-container text-on-neutral-container">
                    {assignmentTypeLabel}
                  </span>
                )}
                {formattedDate && (
                  <span className="text-on-surface-variant/80">
                    Apoiado em {formattedDate}
                  </span>
                )}
              </div>

              {/* Responsabilidades de Sumo Conselho (ex: VA1, RT4) abaixo do nome */}
              {isHighCouncil && responsibilitiesList.length > 0 && (
                <div className="flex flex-wrap items-center sm:justify-end gap-1 mt-1">
                  {responsibilitiesList.map((resp, rIdx) => (
                    <span
                      key={rIdx}
                      className="text-xs font-semibold px-2 py-0.5 rounded-full bg-info-container text-on-info-container border border-info-border"
                    >
                      {resp}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold bg-info-container text-info-deep px-2.5 py-1 rounded-full shadow-xs">
              <MaterialSymbol name="person_off" size={14} className="text-info-deep" />
              <span>Em aberto</span>
            </span>
          )}

          {/* Ícone de Ação / Edição */}
          {canEdit && (
            <div className="text-on-surface-variant/50 group-hover:text-primary transition-colors shrink-0 p-1">
              <MaterialSymbol name={isGestao ? 'open_in_new' : 'edit'} size={18} />
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
      {/* Botão de retorno e Cabeçalho Top App-First */}
      <div className="space-y-3 pt-1">
        <BackButton href="/estaca/sumo" />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-on-surface">
              Liderança da Estaca
            </h1>
            <p className="text-xs sm:text-sm text-on-surface-variant mt-0.5">
              Organização oficial de chamados da Estaca, Presidência e Sumo Conselho.
            </p>
          </div>
          {canEdit && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {canImportSpreadsheet && (
                <Link
                  href="/estaca/gestao/base-dados/importar-chamados?scope=stake"
                  id="btn-import-stake-callings-spreadsheet"
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl border border-outline-variant/60 bg-surface text-on-surface font-semibold text-sm hover:bg-surface-container-low transition-colors"
                >
                  <MaterialSymbol name="upload_file" size={18} />
                  <span>Importar planilha</span>
                </Link>
              )}
              <PrimaryButton iconLeft="add" onClick={handleOpenCreate}>
                <span className="hidden sm:inline">Novo Chamado</span>
                <span className="sm:hidden">Novo</span>
              </PrimaryButton>
            </div>
          )}
        </div>
      </div>

      {/* Resumo e Barra de Busca */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 mt-1">
        <div className="relative w-full sm:max-w-md">
          <Input
            type="text"
            placeholder="Buscar por chamado, membro, ala, tópico..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            iconLeft={<MaterialSymbol name="search" size={20} />}
            iconRight={
              searchTerm ? (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="w-9 h-9 inline-flex items-center justify-center rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors leading-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  aria-label="Limpar busca"
                >
                  <MaterialSymbol name="close" size={18} className="leading-none" />
                </button>
              ) : undefined
            }
            className="w-full bg-surface"
          />
        </div>

        {/* Badges de resumo */}
        <div className="flex items-center gap-2 text-xs font-medium text-on-surface-variant shrink-0 flex-wrap">
          <span className="bg-surface-container-low border border-outline-variant/40 px-2.5 py-1.5 rounded-lg">
            {totalCallings} {totalCallings === 1 ? 'chamado' : 'chamados'}
          </span>
          <span className="bg-primary/10 text-primary border border-primary/20 px-2.5 py-1.5 rounded-lg font-semibold">
            {assignedCallings} preenchidos
          </span>
          {vacantCallings > 0 && (
            <span className="bg-info-container text-info-deep px-2.5 py-1.5 rounded-lg font-semibold shadow-xs">
              {vacantCallings} em aberto
            </span>
          )}
        </div>
      </div>

      {/* Estrutura de Tópicos e Subtópicos em Cards Acordeão */}
      <div className="flex flex-col gap-3 mt-1">
        {filteredGroups.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-8 bg-surface border border-outline-variant/40 rounded-2xl text-center">
            <MaterialSymbol name="person_search" size={40} className="text-on-surface-variant mb-2" />
            <p className="font-semibold text-on-surface text-base">Nenhum chamado encontrado</p>
            <p className="text-sm text-on-surface-variant mt-1 max-w-sm">
              Tente pesquisar com outros termos ou adicione um novo chamado personalizado.
            </p>
            {searchTerm && (
              <SecondaryButton onClick={() => setSearchTerm('')} className="mt-4">
                Limpar busca
              </SecondaryButton>
            )}
          </div>
        ) : (
          filteredGroups.map((group) => {
            const isTopicExpanded = expandedTopics.has(group.topic);
            const topicIcon = getStakeOrganizationIcon(group.topic);

            return (
              <div
                key={group.topic}
                data-open={isTopicExpanded ? 'true' : 'false'}
                className="t-acc bg-surface border border-outline-variant/60 rounded-2xl overflow-hidden shadow-sm transition-colors"
              >
                {/* 1. NÍVEL 1: CABEÇALHO DO TÓPICO */}
                <button
                  type="button"
                  onClick={() => toggleTopic(group.topic)}
                  aria-expanded={isTopicExpanded}
                  className="w-full flex items-center justify-between p-3.5 sm:p-4 text-left hover:bg-surface-container-low/50 active:bg-surface-container-low transition-colors select-none cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={cn(
                        'w-10 h-10 rounded-full flex items-center justify-center shrink-0',
                        group.isGestaoTopic
                          ? 'bg-management-container text-on-management-container'
                          : 'bg-primary-container text-on-primary-container'
                      )}
                    >
                      <MaterialSymbol name={topicIcon} size={22} />
                    </div>
                    <div className="flex flex-col min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="font-semibold text-base text-on-surface truncate">
                          {group.topic}
                        </h3>
                        {group.isGestaoTopic && (
                          <span className="text-[10px] font-bold uppercase tracking-wider text-management bg-management/10 px-2 py-0.5 rounded-full border border-management/20">
                            Gestão
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-on-surface-variant mt-0.5">
                        {group.totalCallings} {group.totalCallings === 1 ? 'chamado' : 'chamados'}
                        {group.subgroups.length > 0 && (
                          <span>
                            {' '}
                            · {group.subgroups.length}{' '}
                            {group.subgroups.length === 1 ? 'subtópico' : 'subtópicos'}
                          </span>
                        )}
                        {group.vacantCallings > 0 && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-info-container text-info-deep px-2 py-0.5 rounded-md ml-1.5 shadow-xs">
                            · {group.vacantCallings} em aberto
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 ml-3">
                    <span className="t-acc-chevron w-8 h-8 rounded-full flex items-center justify-center text-on-surface-variant" aria-hidden="true">
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 16 16"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M4 6.5L8 10.5L12 6.5" />
                      </svg>
                    </span>
                  </div>
                </button>

                {/* CONTEÚDO DO TÓPICO EXPANDIDO (21-accordion: 0fr -> 1fr) */}
                <div className="t-acc-panel" aria-hidden={!isTopicExpanded}>
                  <div className="t-acc-panel-inner">
                    <div className="border-t border-outline-variant/40 bg-surface-container-lowest/50">
                      {/* A. Chamados Diretos do Tópico (sem subtópico) */}
                      {group.directCallings.length > 0 && (
                        <div className="divide-y divide-outline-variant/20">
                          {group.directCallings.map((calling) =>
                            renderCallingItem(calling, group.isGestaoTopic)
                          )}
                        </div>
                      )}

                      {/* B. NÍVEL 2: SUBTÓPICOS EXPANSÍVEIS */}
                      {group.subgroups.length > 0 && (
                        <div className="p-2 sm:p-3 flex flex-col gap-2 bg-surface-container-low/30 border-t border-outline-variant/30">
                          {group.subgroups.map((sub) => {
                            const subKey = `${group.topic}:::${sub.subtopic}`;
                            const isSubExpanded = expandedSubtopics.has(subKey);
                            const subVacant = sub.callings.filter((c) => !c.memberName?.trim()).length;

                            return (
                              <div
                                key={subKey}
                                data-open={isSubExpanded ? 'true' : 'false'}
                                className="t-acc bg-surface rounded-xl border border-outline-variant/40 overflow-hidden shadow-xs"
                              >
                                {/* Cabeçalho do Subtópico */}
                                <button
                                  type="button"
                                  onClick={() => toggleSubtopic(group.topic, sub.subtopic)}
                                  aria-expanded={isSubExpanded}
                                  className="w-full flex items-center justify-between p-2.5 sm:p-3 text-left hover:bg-surface-container-low/60 active:bg-surface-container-low transition-colors select-none cursor-pointer"
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <MaterialSymbol
                                      name="subdirectory_arrow_right"
                                      size={18}
                                      className="text-primary shrink-0"
                                    />
                                    <div className="flex flex-col min-w-0">
                                      <span className="text-sm font-semibold text-on-surface truncate">
                                        {sub.subtopic}
                                      </span>
                                      <span className="text-[11px] text-on-surface-variant">
                                        {sub.callings.length}{' '}
                                        {sub.callings.length === 1 ? 'chamado' : 'chamados'}
                                        {subVacant > 0 && (
                                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-info-container text-info-deep px-1.5 py-0.5 rounded ml-1 shadow-xs">
                                            · {subVacant} em aberto
                                          </span>
                                        )}
                                      </span>
                                    </div>
                                  </div>

                                  <span className="t-acc-chevron w-6 h-6 rounded-full flex items-center justify-center text-on-surface-variant shrink-0" aria-hidden="true">
                                    <svg
                                      width="14"
                                      height="14"
                                      viewBox="0 0 16 16"
                                      fill="none"
                                      stroke="currentColor"
                                      strokeWidth="1.8"
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                    >
                                      <path d="M4 6.5L8 10.5L12 6.5" />
                                    </svg>
                                  </span>
                                </button>

                                {/* Chamados do Subtópico */}
                                <div className="t-acc-panel" aria-hidden={!isSubExpanded}>
                                  <div className="t-acc-panel-inner">
                                    <div className="border-t border-outline-variant/30 divide-y divide-outline-variant/20 bg-surface">
                                      {sub.callings.map((calling) =>
                                        renderCallingItem(calling, group.isGestaoTopic)
                                      )}
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Bottom Sheet de Edição e Criação de Chamado de Organização da Estaca */}
      {canEdit && sheetState.isOpen && (
        <StakeCallingEditSheet
          isOpen={sheetState.isOpen}
          onClose={handleCloseSheet}
          calling={sheetState.calling}
          mode={sheetState.mode}
          allCallings={callings}
          allMembers={members}
          units={units}
          stakeId={stakeId}
          onSave={handleSaveCalling}
          onDelete={handleDeleteCalling}
        />
      )}

      {/* Bottom Sheet Informativo para Líderes da Gestão (Presidência e Sumo Conselho) */}
      {canEdit && gestaoLeaderSheet.isOpen && gestaoLeaderSheet.calling && (() => {
        const activeCalling = gestaoLeaderSheet.calling;
        const matchedAccount = resolveLinkedAccount(activeCalling);
        const hc = matchedAccount?.highCouncilDetails;
        const respUnitName =
          hc?.responsibleUnitName ||
          (hc?.responsibleUnitId ? unitsMap.get(hc.responsibleUnitId) : undefined);
        const originUnitName =
          activeCalling.memberUnitName ||
          (activeCalling.memberUnitId ? unitsMap.get(activeCalling.memberUnitId) : undefined) ||
          matchedAccount?.memberUnitName ||
          (matchedAccount?.memberUnitId ? unitsMap.get(matchedAccount.memberUnitId) : undefined);
        const scopeLabel =
          hc?.assignmentType === 'quorum_elderes'
            ? 'Responsável pelo Quórum de Élderes'
            : hc?.responsibleUnitId
            ? 'Responsável pela Unidade (Ala/Ramo)'
            : undefined;
        const sheetDate = activeCalling.dateAssigned || matchedAccount?.supportDate;

        return (
          <AppBottomSheet
            isOpen={gestaoLeaderSheet.isOpen}
            onClose={() => setGestaoLeaderSheet({ isOpen: false, calling: null })}
            title={`Detalhes — ${activeCalling.title}`}
            actions={
              <div className="flex items-center justify-between w-full gap-2">
                <SecondaryButton onClick={() => setGestaoLeaderSheet({ isOpen: false, calling: null })}>
                  Fechar
                </SecondaryButton>
                <PrimaryButton
                  iconLeft="admin_panel_settings"
                  onClick={() => {
                    setGestaoLeaderSheet({ isOpen: false, calling: null });
                    if (matchedAccount?.id) {
                      router.push(`/estaca/gestao/contas/editar?accountId=${matchedAccount.id}`);
                    } else if (activeCalling.memberName) {
                      router.push('/estaca/gestao/contas');
                    } else {
                      router.push('/estaca/gestao/contas/novo');
                    }
                  }}
                >
                  {activeCalling.memberName ? 'Gerenciar na Gestão' : 'Cadastrar na Gestão'}
                </PrimaryButton>
              </div>
            }
          >
            <div className="space-y-4">
              <Card className="p-4 bg-management/5 border border-management/20 rounded-2xl flex items-start gap-3">
                <div className="w-10 h-10 rounded-full bg-management-container text-on-management-container flex items-center justify-center shrink-0 mt-0.5">
                  <MaterialSymbol name="admin_panel_settings" size={24} />
                </div>
                <div className="space-y-1 min-w-0 flex-1">
                  <h4 className="text-base font-bold text-on-surface">
                    {activeCalling.title}
                  </h4>
                  <p className="text-xs text-on-surface-variant leading-relaxed">
                    Os chamados da <strong>Presidência da Estaca</strong> e do <strong>Sumo Conselho</strong> são vinculados diretamente às contas de acesso da página de Gestão.
                  </p>
                </div>
              </Card>

              <div className="space-y-2 bg-surface-container-low p-4 rounded-xl border border-outline-variant/30">
                <div className="flex justify-between items-center text-xs gap-2">
                  <span className="text-on-surface-variant font-medium">Situação:</span>
                  {activeCalling.memberName ? (
                    <span className="font-semibold text-on-success-container bg-success-container px-2.5 py-0.5 rounded-full">
                      Ativo na Gestão
                    </span>
                  ) : (
                    <span className="font-semibold text-info-deep bg-info-container px-2 py-0.5 rounded-full">
                      Posição em Aberto
                    </span>
                  )}
                </div>

                {activeCalling.memberName && (
                  <>
                    <div className="flex justify-between items-center text-xs gap-2 pt-1.5 border-t border-outline-variant/20">
                      <span className="text-on-surface-variant font-medium">Líder Designado:</span>
                      <strong className="text-on-surface text-sm text-right">{activeCalling.memberName}</strong>
                    </div>

                    {originUnitName && (
                      <div className="flex justify-between items-center text-xs gap-2 pt-1.5 border-t border-outline-variant/20">
                        <span className="text-on-surface-variant font-medium">Unidade de Origem:</span>
                        <strong className="text-primary text-right">{originUnitName}</strong>
                      </div>
                    )}

                    {activeCalling.organization === 'Sumo Conselho' && respUnitName && (
                      <div className="flex justify-between items-center text-xs gap-2 pt-1.5 border-t border-outline-variant/20">
                        <span className="text-on-surface-variant font-medium">Unidade Responsável:</span>
                        <strong className="text-on-surface text-right">{respUnitName}</strong>
                      </div>
                    )}

                    {activeCalling.organization === 'Sumo Conselho' && scopeLabel && (
                      <div className="flex justify-between items-center text-xs gap-2 pt-1.5 border-t border-outline-variant/20">
                        <span className="text-on-surface-variant font-medium">Designação na Unidade:</span>
                        <strong className="text-on-info-container bg-info-container px-2.5 py-0.5 rounded-full text-right">
                          {scopeLabel}
                        </strong>
                      </div>
                    )}

                    {activeCalling.organization === 'Sumo Conselho' && hc?.responsibleCounselorTitle && (
                      <div className="flex justify-between items-center text-xs gap-2 pt-1.5 border-t border-outline-variant/20">
                        <span className="text-on-surface-variant font-medium">Conselheiro Responsável:</span>
                        <span className="text-on-surface text-right">{hc.responsibleCounselorTitle}</span>
                      </div>
                    )}

                    {sheetDate && (
                      <div className="flex justify-between items-center text-xs gap-2 pt-1.5 border-t border-outline-variant/20">
                        <span className="text-on-surface-variant font-medium">Data de Apoio:</span>
                        <span className="text-on-surface">{sheetDate}</span>
                      </div>
                    )}

                    {activeCalling.organization === 'Sumo Conselho' &&
                      activeCalling.subtopic && (
                        <div className="pt-2 border-t border-outline-variant/20">
                          <span className="text-xs font-semibold text-on-surface-variant block mb-1">
                            Responsabilidades Designadas:
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {activeCalling.subtopic.split(',').map((resp, idx) => (
                              <span
                                key={idx}
                                className="text-xs font-semibold px-2 py-0.5 rounded-full bg-info-container text-on-info-container border border-info-border"
                              >
                                {resp.trim()}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                  </>
                )}
              </div>
            </div>
          </AppBottomSheet>
        );
      })()}
    </div>
  );
}
