"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '@/components/auth-provider';
import { db } from '@/lib/storage';
import { Member, UnitFamily } from '@/lib/types';
import {
  getFamilyWithDetails,
  searchFamilies,
  FamilyWithDetails,
} from '@/lib/services/families';
import {
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  Input,
  MaterialSymbol,
} from '@/components/design-system';
import { EmptyState } from '@/components/design-system/EmptyState';
import { SkeletonPage } from '@/components/design-system/skeletons';
import { FamilyCard } from '@/components/members/FamilyCard';
import { MemberSubnav } from '@/components/members/MemberSubnav';

const FamilyEditSheet = dynamic(
  () => import('@/components/members/FamilyEditSheet').then(m => m.FamilyEditSheet),
  { ssr: false }
);

export default function FamiliasPage() {
  const { user, isLoading } = useAuth();
  const unitId = user?.unitId;
  const searchParams = useSearchParams();
  const targetFamilyId = searchParams.get('id');

  const [families, setFamilies] = useState<UnitFamily[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [searchTerm, setSearchTerm] = useState('');

  // Sheet state
  const [sheetState, setSheetState] = useState<{
    isOpen: boolean;
    mode: 'create' | 'edit';
    family: UnitFamily | null;
  }>({
    isOpen: false,
    mode: 'create',
    family: null,
  });

  // Carrega dados da unidade
  const loadData = useCallback(() => {
    if (unitId) {
      setFamilies(db.getVisibleFamilies(unitId));
      setMembers(db.getMembers(unitId));
    }
  }, [unitId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handledTargetIdRef = useRef<string | null>(null);

  // Se houver query param `?id=...`, abre automaticamente a família para visualização/edição apenas uma vez por ID
  useEffect(() => {
    if (!targetFamilyId) {
      handledTargetIdRef.current = null;
      return;
    }
    if (handledTargetIdRef.current === targetFamilyId) return;
    if (families.length > 0) {
      const fam = families.find(f => f.id === targetFamilyId);
      if (fam) {
        handledTargetIdRef.current = targetFamilyId;
        setSheetState({
          isOpen: true,
          mode: 'edit',
          family: fam,
        });
      }
    }
  }, [targetFamilyId, families]);

  // Mapa de membros por id
  const membersMap = useMemo(() => {
    const map = new Map<string, Member>();
    for (const m of members) {
      map.set(m.id, m);
    }
    return map;
  }, [members]);

  // Famílias com detalhes resolvidos e ordenação consistente
  const familiesWithDetails = useMemo(() => {
    return families.map(f => getFamilyWithDetails(f, families, membersMap));
  }, [families, membersMap]);

  // Famílias filtradas pela busca (por sobrenome e por integrante)
  const filteredFamilies = useMemo(() => {
    return searchFamilies(familiesWithDetails, searchTerm);
  }, [familiesWithDetails, searchTerm]);

  // Contadores
  const totalFamilies = families.length;
  const totalMembersInFamilies = useMemo(() => {
    const uniqueIds = new Set<string>();
    for (const fam of families) {
      for (const m of fam.members) {
        uniqueIds.add(m.memberId);
      }
    }
    return uniqueIds.size;
  }, [families]);

  // Handlers
  const handleOpenCreate = () => {
    setSheetState({
      isOpen: true,
      mode: 'create',
      family: null,
    });
  };

  const handleOpenEdit = (family: UnitFamily) => {
    setSheetState({
      isOpen: true,
      mode: 'edit',
      family,
    });
  };

  const handleCloseSheet = () => {
    setSheetState(prev => ({ ...prev, isOpen: false }));
  };

  const handleSaveFamily = (updated: UnitFamily) => {
    db.saveFamily(updated);
    loadData();
  };

  const handleDeleteFamily = (familyId: string) => {
    db.deleteFamily(familyId);
    loadData();
  };

  if (isLoading) {
    return <SkeletonPage />;
  }

  return (
    <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
      {/* Top Header App-First */}
      <div className="flex items-center justify-between gap-3 pt-1">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-on-surface">
            Famílias
          </h1>
          <p className="text-xs sm:text-sm text-on-surface-variant mt-0.5">
            Agrupamento residencial para cuidado e acompanhamento.
          </p>
        </div>
        <div className="shrink-0">
          <PrimaryButton iconLeft="group_add" onClick={handleOpenCreate}>
            <span className="hidden sm:inline">Organizar Família</span>
            <span className="sm:hidden">Nova família</span>
          </PrimaryButton>
        </div>
      </div>

      {/* Segmented Control / Navegação de Subseções (App-First) */}
      <MemberSubnav activeSection="familias" />

      {/* Resumo e Barra de Busca */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 -mt-1">
        <div className="relative w-full sm:max-w-md">
          <Input
            type="text"
            placeholder="Buscar por sobrenome ou integrante..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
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
            {totalFamilies} {totalFamilies === 1 ? 'família organizada' : 'famílias organizadas'}
          </span>
          <span className="bg-primary/10 text-primary border border-primary/20 px-2.5 py-1.5 rounded-lg font-semibold">
            {totalMembersInFamilies} {totalMembersInFamilies === 1 ? 'pessoa vinculada' : 'pessoas vinculadas'}
          </span>
        </div>
      </div>

      {/* Lista de Famílias */}
      <div className="flex flex-col gap-4 mt-1">
        {totalFamilies === 0 ? (
          <EmptyState
            icon="family_restroom"
            title="Nenhuma família organizada"
            description="Organize agrupamentos familiares de pessoas que moram na mesma casa para acompanhar melhor cada núcleo familiar da unidade."
            action={
              <PrimaryButton iconLeft="group_add" onClick={handleOpenCreate}>
                Organizar primeira família
              </PrimaryButton>
            }
          />
        ) : filteredFamilies.length === 0 ? (
          <EmptyState
            icon="search_off"
            title="Nenhuma família encontrada"
            description={`Não encontramos nenhuma família correspondente à busca "${searchTerm}". Tente pesquisar pelo sobrenome ou pelo nome de algum integrante.`}
            action={
              <SecondaryButton onClick={() => setSearchTerm('')}>
                Limpar busca
              </SecondaryButton>
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredFamilies.map(item => (
              <FamilyCard
                key={item.family.id}
                familyDetails={item}
                onEdit={() => handleOpenEdit(item.family)}
              />
            ))}
          </div>
        )}
      </div>

      {/* Sheet de Criação / Edição de Família */}
      {unitId && (
        <FamilyEditSheet
          isOpen={sheetState.isOpen}
          onClose={handleCloseSheet}
          mode={sheetState.mode}
          family={sheetState.family}
          unitId={unitId}
          allMembers={members}
          allFamilies={families}
          onSave={handleSaveFamily}
          onDelete={handleDeleteFamily}
        />
      )}
    </div>
  );
}
