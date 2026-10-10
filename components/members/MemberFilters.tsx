import React from 'react';
import { AppBottomSheet } from '@/components/design-system/sheets/AppBottomSheet';
import { FilterChip } from '@/components/design-system/chips/FilterChip';
import { PrimaryButton } from '@/components/design-system/buttons/PrimaryButton';
import { TextButton } from '@/components/design-system/buttons/TextButton';
import { Select } from '@/components/design-system';

interface MemberFiltersProps {
  isOpen: boolean;
  onClose: () => void;
  pendingStatusFilter: string;
  setPendingStatusFilter: (v: any) => void;
  pendingTrackingFilter: string;
  setPendingTrackingFilter: (v: any) => void;
  pendingListadoFilter: string;
  setPendingListadoFilter: (v: any) => void;
  pendingOrgFilter: string;
  setPendingOrgFilter: (v: any) => void;
  pendingAttendanceFilter: string;
  setPendingAttendanceFilter: (v: any) => void;
  hasFilterChanges: boolean;
  clearPendingFilters: () => void;
  applyFilters: () => void;
}

export const MemberFilters = ({
  isOpen,
  onClose,
  pendingStatusFilter,
  setPendingStatusFilter,
  pendingTrackingFilter,
  setPendingTrackingFilter,
  pendingListadoFilter,
  setPendingListadoFilter,
  pendingOrgFilter,
  setPendingOrgFilter,
  pendingAttendanceFilter,
  setPendingAttendanceFilter,
  hasFilterChanges,
  clearPendingFilters,
  applyFilters
}: MemberFiltersProps) => {
  return (
    <AppBottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title="Filtros"
      actions={
        <div className="flex w-full gap-3">
          <TextButton className="flex-1" onClick={clearPendingFilters}>
            Limpar filtros
          </TextButton>
          <PrimaryButton className="flex-1" onClick={applyFilters} disabled={!hasFilterChanges}>
            Aplicar filtros
          </PrimaryButton>
        </div>
      }
    >
      <div className="flex flex-col gap-6">
        
        {/* Tipo (Status da pessoa) */}
        <div className="flex flex-col gap-3">
          <label className="typography-label text-on-surface uppercase text-xs tracking-wider font-semibold">TIPO DE PESSOA</label>
          <div className="flex flex-wrap gap-2">
            <FilterChip 
              label="Todos" 
              isSelected={pendingStatusFilter === 'todos'} 
              onClick={() => setPendingStatusFilter('todos')} 
            />
            <FilterChip 
              label="Membros" 
              isSelected={pendingStatusFilter === 'membros'} 
              onClick={() => setPendingStatusFilter('membros')} 
            />
            <FilterChip 
              label="Amigos da Igreja" 
              isSelected={pendingStatusFilter === 'amigos'} 
              onClick={() => setPendingStatusFilter('amigos')} 
            />
          </div>
        </div>

        {/* Participação */}
        <div className="flex flex-col gap-3">
          <label className="typography-label text-on-surface uppercase text-xs tracking-wider font-semibold">LISTA DE FREQUÊNCIA</label>
          <div className="flex flex-wrap gap-2">
            <FilterChip 
              label="Todos" 
              isSelected={pendingListadoFilter === 'todos'} 
              onClick={() => setPendingListadoFilter('todos')} 
            />
            <FilterChip 
              label="Na lista" 
              isSelected={pendingListadoFilter === 'listados'} 
              onClick={() => setPendingListadoFilter('listados')} 
            />
            <FilterChip 
              label="Fora da lista" 
              isSelected={pendingListadoFilter === 'nao_listados'} 
              onClick={() => setPendingListadoFilter('nao_listados')} 
            />
          </div>
        </div>

        {/* Tipo de acompanhamento */}
        <div className="flex flex-col gap-3">
          <label className="typography-label text-on-surface uppercase text-xs tracking-wider font-semibold">ACOMPANHAMENTO</label>
          <div className="flex flex-wrap gap-2">
            <FilterChip 
              label="Todos" 
              isSelected={pendingTrackingFilter === 'todos'} 
              onClick={() => setPendingTrackingFilter('todos')} 
            />
            <FilterChip 
              label="Novo membro" 
              isSelected={pendingTrackingFilter === 'novo_membro'} 
              onClick={() => setPendingTrackingFilter('novo_membro')} 
            />
          </div>
        </div>

        {/* Status de Presença */}
        <div className="flex flex-col gap-3">
          <label className="typography-label text-on-surface uppercase text-xs tracking-wider font-semibold">PRESENÇA</label>
          <div className="flex flex-wrap gap-2">
            <FilterChip 
              label="Todos" 
              isSelected={pendingAttendanceFilter === 'todos'} 
              onClick={() => setPendingAttendanceFilter('todos')} 
            />
            <FilterChip 
              label="Com presença recente" 
              isSelected={pendingAttendanceFilter === 'recentes'} 
              onClick={() => setPendingAttendanceFilter('recentes')} 
            />
            <FilterChip 
              label="Sem presença recente (4+)" 
              isSelected={pendingAttendanceFilter === 'sem_presenca'} 
              onClick={() => setPendingAttendanceFilter('sem_presenca')} 
            />
            <FilterChip 
              label="Retorno observado" 
              isSelected={pendingAttendanceFilter === 'retornaram'} 
              onClick={() => setPendingAttendanceFilter('retornaram')} 
            />
            <FilterChip 
              label="Sem base de frequência" 
              isSelected={pendingAttendanceFilter === 'sem_base'} 
              onClick={() => setPendingAttendanceFilter('sem_base')} 
            />
          </div>
        </div>

        {/* Organização (Grupo de referência) */}
        <div className="flex flex-col gap-3">
          <div>
            <label className="typography-label text-on-surface uppercase text-xs tracking-wider font-semibold">Organização</label>
          </div>
          <div className="flex flex-col gap-2">
            <Select
              value={pendingOrgFilter}
              onChange={(e) => setPendingOrgFilter(e.target.value)}
              className="w-full bg-surface"
            >
              <option value="todas">Todas</option>
              <option value="Primária">Primária</option>
              <option value="Moças">Moças</option>
              <option value="Quóruns do Sacerdócio Aarônico">Quóruns do Sacerdócio Aarônico</option>
              <option value="Sociedade de Socorro">Sociedade de Socorro</option>
              <option value="Quórum de élderes">Quórum de élderes</option>
              <option value="Não definido">Não definido</option>
            </Select>
          </div>
        </div>

      </div>
    </AppBottomSheet>
  );
};
