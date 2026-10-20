"use client";

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useAuth } from '@/components/auth-provider';
import { db } from '@/lib/storage';
import { Member, UnitCalling } from '@/lib/types';
import { 
  groupCallingsHierarchical, 
  getOrganizationIcon,
  CallingGroupHierarchical,
  formatCallingTextForUnit,
  adjustCallingTitleGender,
  calculateCallingOrder
} from '@/lib/services/callings';
import {
  getUnitStakeCallings,
  UnitStakeMemberCalling,
} from '@/lib/services/stake-leadership-callings';

const CallingEditSheet = dynamic(
  () => import('@/components/members/CallingEditSheet').then(m => m.CallingEditSheet),
  { ssr: false }
);
import { 
  PageHeader, 
  PrimaryButton, 
  SecondaryButton, 
  Input, 
  MaterialSymbol,
  Card,
  toast
} from '@/components/design-system';
import { MemberSubnav } from '@/components/members/MemberSubnav';
import { SkeletonPage } from '@/components/design-system/skeletons';
import { cn } from '@/lib/utils';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';

export default function ChamadosPage() {
  const { user, isLoading } = useAuth();
  const unitId = user?.unitId;

  const [callings, setCallings] = useState<UnitCalling[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [unitStakeCallings, setUnitStakeCallings] = useState<UnitStakeMemberCalling[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  
  // Set de tópicos expandidos
  const [expandedTopics, setExpandedTopics] = useState<Set<string>>(new Set());

  // Set de subtópicos expandidos (chave: `${topic}:::${subtopic}`)
  const [expandedSubtopics, setExpandedSubtopics] = useState<Set<string>>(new Set());

  // Estado do Bottom Sheet de edição / criação
  const [sheetState, setSheetState] = useState<{
    isOpen: boolean;
    mode: 'edit' | 'create';
    calling: UnitCalling | null;
  }>({
    isOpen: false,
    mode: 'edit',
    calling: null,
  });

  // Detecta se a unidade atual é um Ramo
  const isRamo = useMemo(() => {
    if (!unitId) return false;
    const profile = db.getUnitProfile(unitId);
    const unit = db.getUnit(unitId);
    return Boolean(profile?.unitType === 'ramo' || (!profile?.unitType && unit?.name?.toLowerCase().includes('ramo')));
  }, [unitId]);

  // Carrega dados da unidade
  const loadData = useCallback(() => {
    if (unitId) {
      setCallings(db.getUnitCallings(unitId));
      setMembers(db.getMembers(unitId));
      setUnitStakeCallings(getUnitStakeCallings(unitId));
    }
  }, [unitId]);

  useEffect(() => {
    loadData();
    const unsub = db.subscribe(() => {
      loadData();
    });
    return () => unsub();
  }, [loadData]);

  // Mapa de membros por id e por nome para busca rápida de gênero
  const membersMap = useMemo(() => {
    const map = new Map<string, Member>();
    for (const m of members) {
      map.set(m.id, m);
      map.set(m.fullName.toLowerCase().trim(), m);
    }
    return map;
  }, [members]);

  // Identifica o Bispo / Presidente do Ramo para sincronizar com "Presidente do Quórum de Sacerdotes"
  const bispoCalling = useMemo(() => {
    return callings.find(c => 
      c.title.toLowerCase() === 'bispo' || 
      c.title.toLowerCase() === 'presidente do ramo' ||
      (c.organization.toLowerCase().includes('bispado') && c.title.toLowerCase().includes('bispo'))
    );
  }, [callings]);

  // Chamados com sincronização automática do Presidente do Quórum de Sacerdotes
  const processedCallings = useMemo(() => {
    return callings.map(c => {
      if (c.sameAsBispo || c.title.toLowerCase().includes('presidente do quórum de sacerdotes')) {
        return {
          ...c,
          memberId: bispoCalling?.memberId || c.memberId,
          memberName: bispoCalling?.memberName || c.memberName,
        };
      }
      return c;
    });
  }, [callings, bispoCalling]);

  // Agrupa chamados por Tópico e Subtópico
  const callingGroups = useMemo(() => {
    return groupCallingsHierarchical(processedCallings);
  }, [processedCallings]);

  // Filtragem de busca por texto (membro, chamado, tópico ou subtópico)
  const filteredGroups = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    if (!query) return callingGroups;

    return callingGroups
      .map(group => {
        const topicMatches = group.topic.toLowerCase().includes(query);

        // Filtra chamados diretos
        const matchingDirect = group.directCallings.filter(c => 
          c.title.toLowerCase().includes(query) ||
          (c.memberName && c.memberName.toLowerCase().includes(query)) ||
          topicMatches
        );

        // Filtra subtópicos
        const matchingSubgroups = group.subgroups
          .map(sub => {
            const subMatches = sub.subtopic.toLowerCase().includes(query) || topicMatches;
            const subCallings = sub.callings.filter(c =>
              c.title.toLowerCase().includes(query) ||
              (c.memberName && c.memberName.toLowerCase().includes(query)) ||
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

        const totalFiltered = matchingDirect.length + matchingSubgroups.reduce((acc, s) => acc + s.callings.length, 0);
        const assignedFiltered = matchingDirect.filter(c => Boolean(c.memberName?.trim())).length +
          matchingSubgroups.reduce((acc, s) => acc + s.callings.filter(c => Boolean(c.memberName?.trim())).length, 0);

        return {
          ...group,
          directCallings: matchingDirect,
          subgroups: matchingSubgroups,
          totalCallings: totalFiltered,
          assignedCallings: assignedFiltered,
          vacantCallings: totalFiltered - assignedFiltered,
        };
      })
      .filter((g): g is CallingGroupHierarchical => g !== null);
  }, [callingGroups, searchTerm]);

  // Filtragem dos chamados da Estaca para membros desta unidade
  const filteredUnitStakeCallings = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    if (!query) return unitStakeCallings;
    return unitStakeCallings.filter(
      (c) =>
        c.callingTitle.toLowerCase().includes(query) ||
        c.memberName.toLowerCase().includes(query) ||
        c.topic.toLowerCase().includes(query) ||
        (c.subtopic && c.subtopic.toLowerCase().includes(query)) ||
        'chamados da estaca'.includes(query)
    );
  }, [unitStakeCallings, searchTerm]);

  // Se o usuário pesquisar por texto, expande automaticamente os tópicos e subtópicos com resultados
  useEffect(() => {
    if (searchTerm.trim()) {
      const newTopics = new Set<string>();
      const newSubtopics = new Set<string>();

      if (
        filteredUnitStakeCallings.length > 0 ||
        'chamados da estaca'.includes(searchTerm.trim().toLowerCase())
      ) {
        newTopics.add('Chamados da Estaca');
      }

      for (const g of filteredGroups) {
        newTopics.add(g.topic);
        for (const s of g.subgroups) {
          newSubtopics.add(`${g.topic}:::${s.subtopic}`);
        }
      }
      setExpandedTopics(newTopics);
      setExpandedSubtopics(newSubtopics);
    }
  }, [searchTerm, filteredGroups, filteredUnitStakeCallings]);

  const toggleTopic = (topic: string) => {
    setExpandedTopics(prev => {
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
    setExpandedSubtopics(prev => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const handleOpenEdit = (calling: UnitCalling) => {
    setSheetState({
      isOpen: true,
      mode: 'edit',
      calling,
    });
  };

  const handleOpenCreate = () => {
    setSheetState({
      isOpen: true,
      mode: 'create',
      calling: null,
    });
  };

  const handleCloseSheet = () => {
    setSheetState(prev => ({ ...prev, isOpen: false }));
  };

  const handleSaveCalling = (saved: UnitCalling, insertBelowCallingId?: string) => {
    if (!unitId) return;

    if (sheetState.mode === 'create') {
      const { targetOrder, updatedCallings } = calculateCallingOrder(
        callings,
        saved.organization,
        saved.subtopic,
        insertBelowCallingId
      );
      saved.order = targetOrder;
      const newList = [...updatedCallings, saved];
      db.saveUnitCallingsList(unitId, newList);
      toast.success(
        saved.memberName 
          ? `${saved.title} atribuído a ${saved.memberName}.` 
          : `${saved.title} adicionado à lista.`
      );
    } else {
      db.saveUnitCalling(saved);
      toast.success(
        saved.memberName 
          ? `${saved.title} atribuído a ${saved.memberName}.` 
          : `${saved.title} atualizado.`
      );
    }

    loadData();
  };

  const handleDeleteCalling = (callingId: string) => {
    if (!unitId) return;
    const calling = callings.find(c => c.id === callingId);
    if (!calling?.isCustom) {
      toast.error('Chamados oficiais da Igreja não podem ser excluídos.');
      return;
    }

    db.deleteUnitCalling(callingId);
    toast.info(`O chamado "${calling.title}" foi excluído.`);
    loadData();
  };

  if (isLoading) {
    return <SkeletonPage />;
  }

  // Estatísticas gerais
  const totalCallings = processedCallings.length;
  const assignedCallings = processedCallings.filter(c => Boolean(c.memberName?.trim())).length;
  const vacantCallings = totalCallings - assignedCallings;

  // Renderizador de um chamado individual
  const renderCallingItem = (calling: UnitCalling) => {
    const isAssigned = Boolean(calling.memberName?.trim());
    
    // Identifica o gênero do membro designado para ajustar o título gramaticalmente
    let memberGender: 'M' | 'F' | undefined = undefined;
    if (calling.memberId && membersMap.has(calling.memberId)) {
      memberGender = membersMap.get(calling.memberId)?.gender as 'M' | 'F' | undefined;
    } else if (calling.memberName && membersMap.has(calling.memberName.toLowerCase().trim())) {
      memberGender = membersMap.get(calling.memberName.toLowerCase().trim())?.gender as 'M' | 'F' | undefined;
    }

    // Título ajustado para Ala/Ramo e para gênero
    const rawTitle = formatCallingTextForUnit(calling.title, isRamo || false);
    const displayTitle = adjustCallingTitleGender(rawTitle, memberGender);

    let formattedDate = '';
    if (calling.dateAssigned) {
      try {
        formattedDate = format(parseISO(calling.dateAssigned), "dd/MM/yyyy", { locale: ptBR });
      } catch {}
    }

    const isSameAsBispo = calling.sameAsBispo || calling.title.toLowerCase().includes('presidente do quórum de sacerdotes');

    return (
      <div
        key={calling.id}
        role="button"
        tabIndex={0}
        onClick={() => handleOpenEdit(calling)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleOpenEdit(calling);
          }
        }}
        className="group flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 sm:px-4 hover:bg-surface-container-low transition-colors cursor-pointer"
      >
        {/* Nome do Chamado e Badges */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 min-w-0 sm:w-1/2">
          <span className="text-sm font-medium text-on-surface break-words group-hover:text-primary transition-colors">
            {displayTitle}
          </span>

          <div className="flex items-center gap-1.5 flex-wrap">
            {calling.isCustom && (
              <span className="text-[10px] font-semibold text-primary dark:text-primary-soft bg-primary/10 border border-primary/20 rounded px-1.5 py-0.5">
                Chamado Personalizado
              </span>
            )}
            {isSameAsBispo && (
              <span className="text-[10px] font-semibold text-primary bg-primary/10 border border-primary/20 rounded px-1.5 py-0.5">
                Mesmo que {isRamo ? 'Presidente do Ramo' : 'Bispo'}
              </span>
            )}
          </div>
        </div>

        {/* Pessoa Designada ou Em Aberto */}
        <div className="flex items-center justify-between sm:justify-end gap-3 min-w-0 sm:w-1/2">
          {isAssigned ? (
            <div className="flex flex-col items-start sm:items-end min-w-0">
              <span className="text-sm font-semibold text-on-surface truncate max-w-[240px] sm:max-w-[280px]">
                {calling.memberName}
              </span>
              {formattedDate && (
                <span className="text-[11px] text-on-surface-variant">
                  Designado em {formattedDate}
                </span>
              )}
            </div>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold bg-info-container text-info-deep px-2.5 py-1 rounded-full shadow-xs">
              <MaterialSymbol name="person_off" size={14} className="text-info-deep" />
              <span>Em aberto</span>
            </span>
          )}

          {/* Ícone de Ação / Edição */}
          <div className="text-on-surface-variant/50 group-hover:text-primary transition-colors shrink-0 p-1">
            <MaterialSymbol name="edit" size={18} />
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
      {/* Top Header App-First */}
      <div className="flex items-center justify-between gap-3 pt-1">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-on-surface">
            Chamados
          </h1>
          <p className="text-xs sm:text-sm text-on-surface-variant mt-0.5">
            Organização oficial de chamados e lideranças para {isRamo ? 'o Ramo' : 'a Ala'}.
          </p>
        </div>
        <div className="shrink-0">
          <PrimaryButton iconLeft="add" onClick={handleOpenCreate}>
            <span className="hidden sm:inline">Novo Chamado</span>
            <span className="sm:hidden">Novo</span>
          </PrimaryButton>
        </div>
      </div>

      {/* Segmented Control / Navegação de Subseções (App-First) */}
      <MemberSubnav activeSection="chamados" />

      {/* Resumo e Barra de Busca */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 -mt-1">
        <div className="relative w-full sm:max-w-md">
          <Input
            type="text"
            placeholder="Buscar por chamado, membro, tópico ou subtópico..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            iconLeft={<MaterialSymbol name="search" size={20} />}
            iconRight={
              searchTerm ? (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="p-1 rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors"
                  aria-label="Limpar busca"
                >
                  <MaterialSymbol name="close" size={18} />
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
        {/* TÓPICO: CHAMADOS DA ESTACA (Membros desta unidade com chamado na Estaca) */}
        {(!searchTerm || filteredUnitStakeCallings.length > 0 || 'chamados da estaca'.includes(searchTerm.trim().toLowerCase())) && (
          <div className="bg-surface border border-outline-variant/60 rounded-2xl overflow-hidden shadow-sm transition-all">
            <button
              type="button"
              onClick={() => toggleTopic('Chamados da Estaca')}
              aria-expanded={expandedTopics.has('Chamados da Estaca')}
              className="w-full flex items-center justify-between p-3.5 sm:p-4 text-left hover:bg-surface-container-low/50 active:bg-surface-container-low transition-colors select-none cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-management/10 text-management flex items-center justify-center shrink-0">
                  <MaterialSymbol name="corporate_fare" size={22} />
                </div>
                <div className="flex flex-col min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-base text-on-surface truncate">
                      Chamados da Estaca
                    </h3>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-management bg-management/10 px-2 py-0.5 rounded-full border border-management/20">
                      Estaca
                    </span>
                  </div>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    {unitStakeCallings.length}{' '}
                    {unitStakeCallings.length === 1 ? 'membro com chamado na Estaca' : 'membros com chamado na Estaca'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 ml-3">
                <div
                  className={cn(
                    "w-8 h-8 rounded-full flex items-center justify-center text-on-surface-variant transition-transform duration-200",
                    expandedTopics.has('Chamados da Estaca') && "rotate-180"
                  )}
                >
                  <MaterialSymbol name="expand_more" size={24} />
                </div>
              </div>
            </button>

            {expandedTopics.has('Chamados da Estaca') && (
              <div className="border-t border-outline-variant/40 bg-surface-container-lowest/50">
                {filteredUnitStakeCallings.length === 0 ? (
                  <div className="p-4 text-center text-xs sm:text-sm text-on-surface-variant italic">
                    {searchTerm
                      ? 'Nenhum membro da Estaca encontrado para esta busca.'
                      : 'Nenhum membro desta unidade possui chamado ativo na Estaca no momento.'}
                  </div>
                ) : (
                  <div className="divide-y divide-outline-variant/20">
                    {filteredUnitStakeCallings.map((c) => (
                      <div
                        key={c.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 sm:px-4 hover:bg-surface-container-low/60 transition-colors"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 min-w-0 sm:w-1/2">
                          <span className="text-sm font-semibold text-on-surface break-words">
                            {c.callingTitle}
                          </span>
                          <span className="text-[10px] font-semibold text-management bg-management/10 border border-management/20 rounded px-1.5 py-0.5 whitespace-nowrap">
                            {c.topic}
                          </span>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-3 min-w-0 sm:w-1/2">
                          <div className="flex flex-col items-start sm:items-end min-w-0">
                            <span className="text-sm font-bold text-on-surface truncate max-w-[240px] sm:max-w-[280px]">
                              {c.memberName}
                            </span>
                            {c.responsibilities && c.responsibilities.length > 0 && (
                              <div className="flex flex-wrap items-center sm:justify-end gap-1 mt-0.5">
                                {c.responsibilities.map((resp, rIdx) => (
                                  <span
                                    key={rIdx}
                                    className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-secondary-container/50 text-secondary border border-secondary/30"
                                  >
                                    {resp}
                                  </span>
                                ))}
                              </div>
                            )}
                            {c.dateAssigned && (
                              <span className="text-[11px] text-on-surface-variant">
                                Designado em {c.dateAssigned}
                              </span>
                            )}
                          </div>

                          <div
                            className="text-on-surface-variant/40 shrink-0 p-1"
                            title="Chamado administrado na Estaca"
                          >
                            <MaterialSymbol name="lock" size={16} />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {filteredGroups.length === 0 && (!(!searchTerm || filteredUnitStakeCallings.length > 0 || 'chamados da estaca'.includes(searchTerm.trim().toLowerCase()))) ? (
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
          filteredGroups.map(group => {
            const isTopicExpanded = expandedTopics.has(group.topic);
            const topicIcon = getOrganizationIcon(group.topic);
            const displayTopicTitle = formatCallingTextForUnit(group.topic, isRamo);

            return (
              <div 
                key={group.topic}
                className="bg-surface border border-outline-variant/60 rounded-2xl overflow-hidden shadow-sm transition-all"
              >
                {/* 1. NÍVEL 1: CABEÇALHO DO TÓPICO */}
                <button
                  type="button"
                  onClick={() => toggleTopic(group.topic)}
                  aria-expanded={isTopicExpanded}
                  className="w-full flex items-center justify-between p-3.5 sm:p-4 text-left hover:bg-surface-container-low/50 active:bg-surface-container-low transition-colors select-none"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                      <MaterialSymbol name={topicIcon} size={22} />
                    </div>
                    <div className="flex flex-col min-w-0">
                      <h3 className="font-semibold text-base text-on-surface truncate">
                        {displayTopicTitle}
                      </h3>
                      <p className="text-xs text-on-surface-variant mt-0.5">
                        {group.totalCallings} {group.totalCallings === 1 ? 'chamado' : 'chamados'}
                        {group.subgroups.length > 0 && (
                          <span> · {group.subgroups.length} {group.subgroups.length === 1 ? 'subtópico' : 'subtópicos'}</span>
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
                    <div className={cn(
                      "w-8 h-8 rounded-full flex items-center justify-center text-on-surface-variant transition-transform duration-200",
                      isTopicExpanded && "rotate-180"
                    )}>
                      <MaterialSymbol name="expand_more" size={24} />
                    </div>
                  </div>
                </button>

                {/* CONTEÚDO DO TÓPICO EXPANDIDO */}
                {isTopicExpanded && (
                  <div className="border-t border-outline-variant/40 bg-surface-container-lowest/50">
                    {/* A. Chamados Diretos do Tópico (sem subtópico) */}
                    {group.directCallings.length > 0 && (
                      <div className="divide-y divide-outline-variant/20">
                        {group.directCallings.map(calling => renderCallingItem(calling))}
                      </div>
                    )}

                    {/* B. NÍVEL 2: SUBTÓPICOS EXPANSÍVEIS */}
                    {group.subgroups.length > 0 && (
                      <div className="p-2 sm:p-3 flex flex-col gap-2 bg-surface-container-low/30 border-t border-outline-variant/30">
                        {group.subgroups.map(sub => {
                          const subKey = `${group.topic}:::${sub.subtopic}`;
                          const isSubExpanded = expandedSubtopics.has(subKey);
                          const displaySubTitle = formatCallingTextForUnit(sub.subtopic, isRamo);
                          const subVacant = sub.callings.filter(c => !c.memberName?.trim()).length;

                          return (
                            <div 
                              key={subKey}
                              className="bg-surface rounded-xl border border-outline-variant/40 overflow-hidden shadow-xs"
                            >
                              {/* Cabeçalho do Subtópico */}
                              <button
                                type="button"
                                onClick={() => toggleSubtopic(group.topic, sub.subtopic)}
                                aria-expanded={isSubExpanded}
                                className="w-full flex items-center justify-between p-2.5 sm:p-3 text-left hover:bg-surface-container-low/60 active:bg-surface-container-low transition-colors select-none"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <MaterialSymbol 
                                    name="subdirectory_arrow_right" 
                                    size={18} 
                                    className="text-primary shrink-0" 
                                  />
                                  <div className="flex flex-col min-w-0">
                                    <span className="text-sm font-semibold text-on-surface truncate">
                                      {displaySubTitle}
                                    </span>
                                    <span className="text-[11px] text-on-surface-variant">
                                      {sub.callings.length} {sub.callings.length === 1 ? 'chamado' : 'chamados'}
                                      {subVacant > 0 && (
                                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-info-container text-info-deep px-1.5 py-0.5 rounded ml-1 shadow-xs">
                                          · {subVacant} em aberto
                                        </span>
                                      )}
                                    </span>
                                  </div>
                                </div>

                                <div className={cn(
                                  "w-6 h-6 rounded-full flex items-center justify-center text-on-surface-variant transition-transform duration-200 shrink-0",
                                  isSubExpanded && "rotate-180"
                                )}>
                                  <MaterialSymbol name="expand_more" size={20} />
                                </div>
                              </button>

                              {/* Chamados do Subtópico */}
                              {isSubExpanded && (
                                <div className="border-t border-outline-variant/30 divide-y divide-outline-variant/20 bg-surface">
                                  {sub.callings.map(calling => renderCallingItem(calling))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Bottom Sheet de Edição e Criação de Chamado */}
      {unitId && sheetState.isOpen && (
        <CallingEditSheet
          isOpen={sheetState.isOpen}
          onClose={handleCloseSheet}
          calling={sheetState.calling}
          mode={sheetState.mode}
          unitMembers={members}
          allCallings={callings}
          unitId={unitId}
          isRamo={isRamo}
          onSave={handleSaveCalling}
          onDelete={handleDeleteCalling}
        />
      )}
    </div>
  );
}
