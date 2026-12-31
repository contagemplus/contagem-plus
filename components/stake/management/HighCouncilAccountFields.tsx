'use client';

import React from 'react';
import { Checkbox, MaterialSymbol, Select, Switch } from '@/components/design-system';
import {
  AREA_VISION_RESPONSIBILITIES,
  HIGH_COUNCIL_ASSIGNMENT_TYPES,
  QUARTERLY_REPORT_RESPONSIBILITIES,
  STEWARDSHIP_ORGANIZATIONS,
  getMatchedMissionaryResponsibilities,
} from '@/lib/constants/account-management';
import type { HighCouncilUnitsScope, Unit } from '@/lib/types';
import { cn } from '@/lib/utils';

export interface AssignedResponsibilityHolder {
  accountId?: string;
  memberId?: string;
  memberName: string;
}

export interface HighCouncilAccountFieldsProps {
  highCouncilUnitSelectId: string;
  highCouncilUnitId: string;
  onHighCouncilUnitChange: (unitId: string) => void;
  units: Unit[];
  assignmentTypeSelectId: string;
  assignmentType: 'unidade' | 'quorum_elderes';
  onAssignmentTypeChange: (type: 'unidade' | 'quorum_elderes') => void;
  counselorSelectId: string;
  selectedCounselorTitle: string;
  onCounselorTitleChange: (title: string) => void;
  counselors: {
    firstCounselor: { title: string; name: string };
    secondCounselor: { title: string; name: string };
  };
  counselorLabel?: string;
  responsibilitiesHeading?: string;
  responsibilitiesHelperText?: string;
  vaSectionTitle?: string;
  rtSectionTitle?: string;
  assignedResponsibilities: Record<string, AssignedResponsibilityHolder>;
  selectedResponsibilities: string[];
  onToggleResponsibility: (code: string) => void;
  excludedAccount?: {
    id?: string;
    memberId?: string;
    memberName?: string;
  };
  isAuditor: boolean;
  onAuditorChange: (checked: boolean) => void;
  auditorSwitchId: string;
  checkboxIdPrefix?: string;
  vaRtTwoColumns?: boolean;
  containerClassName?: string;
  missionaryScope?: HighCouncilUnitsScope;
  onMissionaryScopeChange?: (scope: HighCouncilUnitsScope) => void;
  responsibleUnitName?: string;
  hasAllUnitsAccess?: boolean;
}

export function HighCouncilAccountFields({
  highCouncilUnitSelectId,
  highCouncilUnitId,
  onHighCouncilUnitChange,
  units,
  assignmentTypeSelectId,
  assignmentType,
  onAssignmentTypeChange,
  counselorSelectId,
  selectedCounselorTitle,
  onCounselorTitleChange,
  counselors,
  counselorLabel = 'Conselheiro responsável',
  responsibilitiesHeading = 'Responsabilidades do Sumo Conselheiro',
  responsibilitiesHelperText,
  vaSectionTitle = 'Visão da Área (VA)',
  rtSectionTitle = 'Relatório Trimestral (RT)',
  assignedResponsibilities,
  selectedResponsibilities,
  onToggleResponsibility,
  excludedAccount,
  isAuditor,
  onAuditorChange,
  auditorSwitchId,
  checkboxIdPrefix = 'check',
  vaRtTwoColumns = false,
  containerClassName = 'space-y-5 pt-2 border-t border-outline-variant/20',
  missionaryScope,
  onMissionaryScopeChange,
  responsibleUnitName,
  hasAllUnitsAccess = false,
}: HighCouncilAccountFieldsProps) {
  const matchedMissionary = getMatchedMissionaryResponsibilities(selectedResponsibilities);
  const effectiveMissionaryScope: HighCouncilUnitsScope =
    hasAllUnitsAccess ? 'all_units' : missionaryScope ?? 'all_units';
  const assignedUnitLabel = responsibleUnitName?.trim() || 'ala/unidade designada';
  const isAssignedToOther = (entry?: AssignedResponsibilityHolder): boolean => {
    if (!entry) return false;
    if (!excludedAccount) return true;
    return Boolean(
      entry.accountId !== excludedAccount.id &&
        entry.memberId !== excludedAccount.memberId &&
        entry.memberName !== excludedAccount.memberName
    );
  };

  const vaRtGridClass = vaRtTwoColumns
    ? 'grid grid-cols-1 sm:grid-cols-2 gap-2'
    : 'grid grid-cols-1 gap-2';

  const renderGroup = (
    title: string,
    items: ReadonlyArray<{ code: string; label: string }>,
    gridClassName: string,
    idSuffix: string
  ) => (
    <div className="p-3.5 bg-surface-container-lowest border border-outline-variant/30 rounded-xl space-y-2.5">
      <h4 className="text-xs font-bold uppercase tracking-wider text-primary">{title}</h4>
      <div className={gridClassName}>
        {items.map((r) => {
          const entry = assignedResponsibilities[r.code];
          const disabledByOther = isAssignedToOther(entry);
          const isChecked = selectedResponsibilities.includes(r.code);

          return (
            <div
              key={r.code}
              className={`flex items-center justify-between text-xs p-2 rounded-lg transition-colors ${
                disabledByOther
                  ? 'opacity-50 bg-surface-container-low cursor-not-allowed'
                  : 'hover:bg-surface-container-low'
              }`}
            >
              <Checkbox
                id={`${checkboxIdPrefix}${idSuffix}-${r.code}`}
                label={r.label}
                checked={isChecked}
                disabled={disabledByOther}
                onChange={() => onToggleResponsibility(r.code)}
              />
              {disabledByOther && entry && (
                <span className="text-[11px] font-semibold text-on-warning-container shrink-0 ml-2 truncate max-w-[110px]">
                  ({entry.memberName})
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className={containerClassName}>
      <div className="space-y-1.5">
        <label htmlFor={highCouncilUnitSelectId} className="block text-sm font-semibold text-on-surface">
          Unidade de responsabilidade
        </label>
        <Select
          id={highCouncilUnitSelectId}
          value={highCouncilUnitId}
          onChange={(e) => onHighCouncilUnitChange(e.target.value)}
        >
          <option value="">Selecione a unidade...</option>
          {units.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </Select>
      </div>

      <div className="space-y-1.5">
        <label htmlFor={assignmentTypeSelectId} className="block text-sm font-semibold text-on-surface">
          Tipo de designação
        </label>
        <Select
          id={assignmentTypeSelectId}
          value={assignmentType}
          onChange={(e) => onAssignmentTypeChange(e.target.value as 'unidade' | 'quorum_elderes')}
        >
          {HIGH_COUNCIL_ASSIGNMENT_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </Select>
      </div>

      <div className="space-y-1.5">
        <label htmlFor={counselorSelectId} className="block text-sm font-semibold text-on-surface">
          {counselorLabel}
        </label>
        <Select
          id={counselorSelectId}
          value={selectedCounselorTitle}
          onChange={(e) => onCounselorTitleChange(e.target.value)}
        >
          <option value="">Selecione o conselheiro...</option>
          <option value={counselors.firstCounselor.title}>
            {counselors.firstCounselor.title} — {counselors.firstCounselor.name}
          </option>
          <option value={counselors.secondCounselor.title}>
            {counselors.secondCounselor.title} — {counselors.secondCounselor.name}
          </option>
        </Select>
      </div>

      <div className="space-y-3 pt-2">
        <div>
          <h3 className="text-sm font-bold text-on-surface">{responsibilitiesHeading}</h3>
          {responsibilitiesHelperText && (
            <p className="text-xs text-on-surface-variant mt-0.5">{responsibilitiesHelperText}</p>
          )}
        </div>

        {renderGroup(vaSectionTitle, AREA_VISION_RESPONSIBILITIES, vaRtGridClass, '-va')}
        {renderGroup(rtSectionTitle, QUARTERLY_REPORT_RESPONSIBILITIES, vaRtGridClass, '-rt')}
        {renderGroup('Mordomias / Organizações', STEWARDSHIP_ORGANIZATIONS, 'grid grid-cols-1 sm:grid-cols-2 gap-2', '-stew')}

        {matchedMissionary.length > 0 && onMissionaryScopeChange && (
          <div
            role="status"
            aria-live="polite"
            className={cn(
              'rounded-2xl border p-4 space-y-3',
              hasAllUnitsAccess || effectiveMissionaryScope === 'all_units'
                ? 'bg-info-container border-info-border text-on-info-container'
                : 'bg-warning-container border-warning-border text-on-warning-container'
            )}
          >
            <div className="flex items-start gap-3">
              <div
                className={cn(
                  'w-9 h-9 rounded-full flex items-center justify-center shrink-0',
                  hasAllUnitsAccess || effectiveMissionaryScope === 'all_units'
                    ? 'bg-primary/15 text-primary'
                    : 'bg-warning/15 text-on-warning-container'
                )}
              >
                <MaterialSymbol
                  name={
                    hasAllUnitsAccess || effectiveMissionaryScope === 'all_units'
                      ? 'public'
                      : 'lock_person'
                  }
                  size={20}
                />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                {hasAllUnitsAccess ? (
                  <>
                    <p className="text-sm font-bold leading-snug">
                      Acesso completo a todas as alas já ativo
                    </p>
                    <p className="text-xs leading-relaxed">
                      Designação missionária selecionada ({matchedMissionary.join(', ')}). Este líder já possui acesso a todas as alas e ramos da Estaca nas permissões.
                    </p>
                  </>
                ) : effectiveMissionaryScope === 'all_units' ? (
                  <>
                    <p className="text-sm font-bold leading-snug">
                      Coordenação Missionária de todas as alas liberada
                    </p>
                    <p className="text-xs leading-relaxed">
                      Por causa da designação <strong>{matchedMissionary.join(', ')}</strong>, este líder terá acesso à Coordenação Missionária de <strong>todas as alas e ramos da Estaca</strong>. Se preferir, restrinja abaixo somente à unidade designada.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-sm font-bold leading-snug">
                      Coordenação Missionária restrita à unidade designada
                    </p>
                    <p className="text-xs leading-relaxed">
                      Mesmo com <strong>{matchedMissionary.join(', ')}</strong>, o acesso à Coordenação Missionária ficará limitado somente a <strong>{assignedUnitLabel}</strong>.
                    </p>
                  </>
                )}
              </div>
            </div>

            {!hasAllUnitsAccess && (
              <div
                className="grid grid-cols-1 sm:grid-cols-2 gap-2"
                role="radiogroup"
                aria-label="Escopo da Coordenação Missionária para este Sumo Conselheiro"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={effectiveMissionaryScope === 'all_units'}
                  onClick={() => onMissionaryScopeChange('all_units')}
                  className={cn(
                    'min-h-[44px] px-3 py-2 rounded-xl border text-left text-xs font-semibold transition-colors cursor-pointer flex items-center gap-2',
                    effectiveMissionaryScope === 'all_units'
                      ? 'bg-primary text-on-primary border-primary shadow-xs'
                      : 'bg-surface text-on-surface border-outline-variant/60 hover:bg-surface-container-low'
                  )}
                >
                  <MaterialSymbol name="public" size={18} className="shrink-0" />
                  <span>Todas as alas (padrão)</span>
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={effectiveMissionaryScope === 'assigned_unit'}
                  onClick={() => onMissionaryScopeChange('assigned_unit')}
                  className={cn(
                    'min-h-[44px] px-3 py-2 rounded-xl border text-left text-xs font-semibold transition-colors cursor-pointer flex items-center gap-2',
                    effectiveMissionaryScope === 'assigned_unit'
                      ? 'bg-primary text-on-primary border-primary shadow-xs'
                      : 'bg-surface text-on-surface border-outline-variant/60 hover:bg-surface-container-low'
                  )}
                >
                  <MaterialSymbol name="home_work" size={18} className="shrink-0" />
                  <span className="truncate">Somente {assignedUnitLabel}</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="pt-2 border-t border-outline-variant/20">
        <Switch
          id={auditorSwitchId}
          label="Faz parte da Auditoria da Estaca?"
          description="Permite acompanhar os relatórios e reuniões de auditoria."
          checked={isAuditor}
          onChange={(e) => onAuditorChange(e.target.checked)}
        />
      </div>
    </div>
  );
}
