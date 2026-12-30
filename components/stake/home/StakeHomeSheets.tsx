import React from 'react';
import Link from 'next/link';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  AppBottomSheet,
  ContactActionButton,
  MaterialSymbol,
  MemberListItem,
  StatusChip,
} from '@/components/design-system';
import type {
  StakeLeadershipBirthdayCategory,
  StakeLeadershipBirthdaysResult,
} from '@/lib/services/stake-home';
import { cn } from '@/lib/utils';
import type { ActiveDetailSheet } from './types';

interface StakeHomeSheetsProps {
  mounted: boolean;
  isBirthdaysSheetOpen: boolean;
  onCloseBirthdaysSheet: () => void;
  leadershipBirthdays: StakeLeadershipBirthdaysResult | null;
  birthdayFilter: 'upcoming' | 'week' | 'month';
  onChangeBirthdayFilter: (filter: 'upcoming' | 'week' | 'month') => void;
  selectedMonthOffset: number;
  onChangeMonthOffset: (offset: number) => void;
  birthdayCategoryFilter: 'all' | StakeLeadershipBirthdayCategory;
  onChangeBirthdayCategory: (cat: 'all' | StakeLeadershipBirthdayCategory) => void;
  activeSheet: ActiveDetailSheet;
  onCloseActiveSheet: () => void;
}

export function StakeHomeSheets({
  mounted,
  isBirthdaysSheetOpen,
  onCloseBirthdaysSheet,
  leadershipBirthdays,
  birthdayFilter,
  onChangeBirthdayFilter,
  selectedMonthOffset,
  onChangeMonthOffset,
  birthdayCategoryFilter,
  onChangeBirthdayCategory,
  activeSheet,
  onCloseActiveSheet,
}: StakeHomeSheetsProps) {
  const baseYear = mounted ? new Date().getFullYear() : 2026;
  const baseMonth = mounted ? new Date().getMonth() : 0;
  const todayDayOfMonth = mounted ? new Date().getDate() : 1;

  const selectedMonthDate = new Date(baseYear, baseMonth + selectedMonthOffset, 1);
  const selectedMonthNumber = selectedMonthDate.getMonth() + 1;

  const sheetBirthdays = (() => {
    if (!isBirthdaysSheetOpen) return [];
    const base = leadershipBirthdays?.items ?? [];
    const byCategory =
      birthdayCategoryFilter === 'all'
        ? base
        : base.filter((item) => item.categories.includes(birthdayCategoryFilter));

    if (birthdayFilter === 'week') {
      return byCategory.filter((item) => item.isThisWeek);
    }

    if (birthdayFilter === 'month') {
      const inMonth = byCategory.filter((item) => item.birthMonth === selectedMonthNumber);
      if (selectedMonthOffset === 0) {
        const upcomingInMonth = inMonth
          .filter((item) => item.birthDay >= todayDayOfMonth)
          .sort((a, b) => a.birthDay - b.birthDay || a.fullName.localeCompare(b.fullName, 'pt-BR'));
        const pastInMonth = inMonth
          .filter((item) => item.birthDay < todayDayOfMonth)
          .sort((a, b) => a.birthDay - b.birthDay || a.fullName.localeCompare(b.fullName, 'pt-BR'));
        return [...upcomingInMonth, ...pastInMonth];
      }
      return [...inMonth].sort(
        (a, b) => a.birthDay - b.birthDay || a.fullName.localeCompare(b.fullName, 'pt-BR')
      );
    }

    return byCategory;
  })();

  const detailActionHref =
    activeSheet?.kind === 'missionary'
      ? '/estaca/sumo/coordenacao-missionaria'
      : activeSheet?.kind === 'radar'
        ? activeSheet.ctaHref
        : '/estaca/dados';

  const detailActionLabel =
    activeSheet?.kind === 'missionary'
      ? 'Abrir Coordenação Missionária'
      : activeSheet?.kind === 'radar'
        ? activeSheet.ctaLabel
        : 'Abrir Indicadores da Estaca';

  return (
    <>
      <AppBottomSheet
        isOpen={isBirthdaysSheetOpen}
        onClose={onCloseBirthdaysSheet}
        title="Aniversariantes da liderança"
        subtitle={
          birthdayFilter === 'week'
            ? 'Comemorações desta semana'
            : birthdayFilter === 'month'
            ? `Comemorações de ${format(selectedMonthDate, 'MMMM', { locale: ptBR })}`
            : 'Próximos aniversariantes por ordem de data'
        }
      >
        {isBirthdaysSheetOpen && (
          <div className="space-y-4">
            <div
              className="flex flex-wrap p-1 bg-surface-container-low rounded-xl border border-outline-variant/30 text-xs font-semibold w-fit gap-1"
              role="group"
              aria-label="Filtrar período"
            >
              <button
                type="button"
                aria-pressed={birthdayFilter === 'upcoming'}
                onClick={() => {
                  onChangeBirthdayFilter('upcoming');
                  onChangeMonthOffset(0);
                }}
                className={cn(
                  'min-h-[44px] px-3 py-1.5 rounded-lg transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                  birthdayFilter === 'upcoming'
                    ? 'bg-surface text-management shadow-xs font-bold'
                    : 'text-on-surface-variant hover:text-on-surface'
                )}
              >
                Próximos
              </button>
              <button
                type="button"
                aria-pressed={birthdayFilter === 'week'}
                onClick={() => {
                  onChangeBirthdayFilter('week');
                  onChangeMonthOffset(0);
                }}
                className={cn(
                  'min-h-[44px] px-3 py-1.5 rounded-lg transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                  birthdayFilter === 'week'
                    ? 'bg-surface text-management shadow-xs font-bold'
                    : 'text-on-surface-variant hover:text-on-surface'
                )}
              >
                Esta semana
              </button>
              <button
                type="button"
                aria-pressed={birthdayFilter === 'month'}
                onClick={() => onChangeBirthdayFilter('month')}
                className={cn(
                  'min-h-[44px] px-3 py-1.5 rounded-lg transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                  birthdayFilter === 'month'
                    ? 'bg-surface text-management shadow-xs font-bold'
                    : 'text-on-surface-variant hover:text-on-surface'
                )}
              >
                Por mês
              </button>
            </div>

            {birthdayFilter === 'month' && (
              <div className="flex justify-center py-1">
                <div className="inline-flex items-center justify-between bg-surface border border-outline-variant/60 rounded-full py-1 px-2 min-h-[44px] w-full max-w-[320px] shadow-xs">
                  <button
                    type="button"
                    aria-label="Mês anterior"
                    className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-full hover:bg-surface-container text-on-surface-variant transition-colors disabled:opacity-30 disabled:pointer-events-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    onClick={() => onChangeMonthOffset(selectedMonthOffset - 1)}
                    disabled={selectedMonthOffset <= 0}
                  >
                    <MaterialSymbol name="chevron_left" size={20} aria-hidden="true" />
                  </button>
                  <span className="text-sm font-bold px-2 capitalize select-none text-on-surface text-center flex-1">
                    {format(selectedMonthDate, 'MMMM', { locale: ptBR })}
                  </span>
                  <button
                    type="button"
                    aria-label="Próximo mês"
                    className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-full hover:bg-surface-container text-on-surface-variant transition-colors disabled:opacity-30 disabled:pointer-events-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    onClick={() => onChangeMonthOffset(selectedMonthOffset + 1)}
                    disabled={selectedMonthOffset >= 3}
                  >
                    <MaterialSymbol name="chevron_right" size={20} aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por chamado">
              {(
                [
                  { id: 'all', label: 'Todos' },
                  { id: 'estaca', label: 'Estaca' },
                  { id: 'bispado', label: 'Bispados' },
                  { id: 'quorum', label: 'Pres. de Quórum' },
                ] as const
              ).map((cat) => {
                const isActive = birthdayCategoryFilter === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => onChangeBirthdayCategory(cat.id)}
                    className={cn(
                      'min-h-[44px] px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                      isActive
                        ? 'bg-info-container text-on-info-container border-info-border font-bold'
                        : 'bg-surface text-on-surface-variant border-outline-variant/50 hover:bg-surface-container-low'
                    )}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

            {sheetBirthdays.length > 0 ? (
              <div className="bg-surface rounded-xl border border-outline-variant/35 shadow-card divide-y divide-outline-variant/20 overflow-hidden">
                {sheetBirthdays.map((item, index) => {
                  const isPastInCurrentMonth =
                    birthdayFilter === 'month' &&
                    selectedMonthOffset === 0 &&
                    item.birthDay < todayDayOfMonth;
                  const prevItem = index > 0 ? sheetBirthdays[index - 1] : null;
                  const prevWasPast =
                    birthdayFilter === 'month' &&
                    selectedMonthOffset === 0 &&
                    prevItem !== null &&
                    prevItem.birthDay < todayDayOfMonth;
                  const showPastHeader = isPastInCurrentMonth && !prevWasPast;
                  const firstName = item.fullName.split(' ')[0];
                  const formattedDayMonth = `${String(item.birthDay).padStart(2, '0')}/${String(
                    item.birthMonth
                  ).padStart(2, '0')}`;
                  const subtitleParts = [
                    item.callingTitle,
                    item.unitName,
                    item.age ? `${item.age} anos` : null,
                  ].filter(Boolean);

                  return (
                    <React.Fragment key={item.memberId}>
                      {showPastHeader && (
                        <div className="bg-surface-container-low px-4 py-2 text-xs font-bold text-on-surface-variant">
                          Já comemorados este mês
                        </div>
                      )}
                      <MemberListItem
                        isGrouped={true}
                        name={item.fullName}
                        subtitle={subtitleParts.join(' · ')}
                        chips={
                          item.isToday ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-primary text-on-primary">
                              <MaterialSymbol name="cake" size={14} aria-hidden="true" />
                              Hoje
                            </span>
                          ) : (
                            <StatusChip
                              label={
                                birthdayFilter === 'month' ? formattedDayMonth : item.displayDate
                              }
                              variant={item.isTomorrow ? 'info' : 'neutral'}
                            />
                          )
                        }
                        actions={
                          <ContactActionButton
                            phone={item.phone}
                            whatsappText={`Olá, ${firstName}! Feliz aniversário! 🎉 Desejo a você um dia muito especial e cheio de bênçãos!`}
                          />
                        }
                      />
                    </React.Fragment>
                  );
                })}
              </div>
            ) : (
              <div className="p-6 text-center text-xs sm:text-sm text-on-surface-variant rounded-xl bg-surface-container-low">
                Nenhum aniversariante encontrado para este filtro.
              </div>
            )}
          </div>
        )}
      </AppBottomSheet>

      <AppBottomSheet
        isOpen={Boolean(activeSheet)}
        onClose={onCloseActiveSheet}
        title={activeSheet?.title || ''}
        subtitle={activeSheet?.subtitle}
        isEmpty={
          activeSheet?.kind === 'alert'
            ? activeSheet.bucket.byUnit.length === 0
            : activeSheet?.kind === 'radar'
              ? activeSheet.items.length === 0
              : activeSheet?.kind === 'missionary'
                ? activeSheet.items.length === 0
                : true
        }
        emptyMessage={
          activeSheet?.kind === 'missionary'
            ? 'Todas as unidades concluíram a coordenação missionária no período.'
            : activeSheet?.emptyMessage
        }
        actions={
          <div className="flex flex-wrap gap-2 w-full">
            <Link
              href={detailActionHref}
              onClick={onCloseActiveSheet}
              className="flex-1 inline-flex items-center justify-center gap-2 px-6 min-h-[44px] rounded-xl font-medium text-sm bg-primary text-on-primary hover:bg-primary-hover transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {detailActionLabel}
            </Link>
          </div>
        }
      >
        {activeSheet?.kind === 'alert' && (
          <div className="divide-y divide-outline-variant/20 rounded-xl border border-outline-variant/25 overflow-hidden">
            {activeSheet.bucket.byUnit.map((item) => (
              <Link
                key={item.unitId}
                href={`/estaca/inicio/unidades/${item.unitId}`}
                onClick={onCloseActiveSheet}
                className="flex items-center justify-between p-3.5 min-h-[52px] hover:bg-surface-container-low transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
              >
                <span className="font-semibold text-sm text-on-surface">
                  {item.unitName}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <StatusChip
                    className="tabular-nums"
                    variant="neutral"
                    label={`${item.count} ${item.count === 1 ? 'pessoa' : 'pessoas'}`}
                  />
                  <MaterialSymbol
                    name="chevron_right"
                    size={18}
                    aria-hidden="true"
                    className="text-outline"
                  />
                </div>
              </Link>
            ))}
          </div>
        )}

        {activeSheet?.kind === 'radar' && (
          <div className="divide-y divide-outline-variant/20 rounded-xl border border-outline-variant/25 overflow-hidden">
            {activeSheet.items.map((item) => (
              <Link
                key={item.unitId}
                href={`/estaca/inicio/unidades/${item.unitId}`}
                onClick={onCloseActiveSheet}
                className="flex items-center justify-between p-3.5 min-h-[52px] hover:bg-surface-container-low transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
              >
                <div className="min-w-0 pr-2">
                  <span className="font-semibold text-sm text-on-surface block truncate">
                    {item.unitName}
                  </span>
                  {item.subtitle && (
                    <span className="text-xs text-on-surface-variant">
                      {item.subtitle}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <StatusChip
                    className="tabular-nums"
                    variant="neutral"
                    label={`${item.count} ${activeSheet.unitSuffix}`}
                  />
                  <MaterialSymbol
                    name="chevron_right"
                    size={18}
                    aria-hidden="true"
                    className="text-outline"
                  />
                </div>
              </Link>
            ))}
          </div>
        )}

        {activeSheet?.kind === 'missionary' && (
          <div className="divide-y divide-outline-variant/20 rounded-xl border border-outline-variant/25 overflow-hidden">
            {activeSheet.items.map((item) => (
              <Link
                key={item.unitId}
                href={`/estaca/inicio/unidades/${item.unitId}`}
                onClick={onCloseActiveSheet}
                className="flex items-center justify-between p-3.5 min-h-[52px] hover:bg-surface-container-low transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
              >
                <span className="font-semibold text-sm text-on-surface">
                  {item.unitName}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <StatusChip variant="warning" label={item.statusLabel} />
                  <MaterialSymbol
                    name="chevron_right"
                    size={18}
                    aria-hidden="true"
                    className="text-outline"
                  />
                </div>
              </Link>
            ))}
          </div>
        )}
      </AppBottomSheet>
    </>
  );
}
