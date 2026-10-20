import React from 'react';
import {
  Card, EmptyState, MaterialSymbol, StatusChip, TextButton,
} from '@/components/design-system';
import type { StakeAssignmentDetails } from '@/lib/services/stake-assignments';

interface StewardshipAssignmentListProps {
  assignments: StakeAssignmentDetails[];
  historical?: boolean;
  onView: (details: StakeAssignmentDetails) => void;
  onEdit?: (details: StakeAssignmentDetails) => void;
  onComplete?: (details: StakeAssignmentDetails) => void;
}

export function formatStewardshipDate(date?: string): string {
  if (!date) return 'Não informada';
  const [year, month, day] = date.slice(0, 10).split('-');
  return year && month && day ? `${day}/${month}/${year}` : date;
}

export function StewardshipAssignmentList({
  assignments, historical = false, onView, onEdit, onComplete,
}: StewardshipAssignmentListProps) {
  if (assignments.length === 0) {
    return (
      <EmptyState
        icon={historical ? 'history' : 'assignment_ind'}
        title={historical ? 'Nenhuma mordomia concluída' : 'Nenhuma mordomia cadastrada'}
        description={historical
          ? 'As responsabilidades concluídas aparecerão neste histórico administrativo.'
          : 'Cadastre uma responsabilidade para organizar o acompanhamento administrativo da Estaca.'}
      />
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4">
      {assignments.map(details => {
        const { assignment, member, memberHomeUnit, relatedUnits, relatedOrganization } = details;
        const isActive = assignment.status === 'active';
        return (
          <Card key={assignment.id} className="p-4 sm:p-5 border border-outline-variant/30 space-y-4">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-container/50 text-primary">
                <MaterialSymbol name="assignment_ind" size={21} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-bold text-on-surface break-words">{assignment.title}</h3>
                  <StatusChip
                    label={isActive ? 'Ativa' : 'Concluída'}
                    variant={isActive ? 'success' : 'neutral'}
                  />
                </div>
                <p className="mt-1 text-sm font-medium text-on-surface">{member.fullName}</p>
                <p className="text-xs text-on-surface-variant">
                  Unidade de origem: {memberHomeUnit?.name || 'Não localizada'}
                </p>
              </div>
            </div>

            <div className="space-y-2 rounded-xl bg-surface-container-low p-3 text-sm text-on-surface-variant">
              <p className="flex items-start gap-2">
                <MaterialSymbol name="calendar_today" size={17} className="shrink-0 text-primary" />
                <span>Início: {formatStewardshipDate(assignment.startDate)}</span>
              </p>
              <p className="flex items-start gap-2">
                <MaterialSymbol name="location_on" size={17} className="shrink-0 text-primary" />
                <span>
                  {relatedUnits.length > 0
                    ? `Unidades: ${relatedUnits.map(unit => unit.name).join(', ')}`
                    : 'Nenhuma unidade vinculada'}
                </span>
              </p>
              <p className="flex items-start gap-2">
                <MaterialSymbol name="groups" size={17} className="shrink-0 text-primary" />
                <span>Organização: {relatedOrganization?.name || 'Nenhuma organização vinculada'}</span>
              </p>
            </div>

            <div className="flex flex-wrap justify-end gap-1 border-t border-outline-variant/20 pt-2">
              <TextButton onClick={() => onView(details)}>Ver detalhes</TextButton>
              {isActive && onEdit && <TextButton onClick={() => onEdit(details)}>Editar</TextButton>}
              {isActive && onComplete && (
                <TextButton onClick={() => onComplete(details)}>Concluir</TextButton>
              )}
            </div>
          </Card>
        );
      })}
    </div>
  );
}
