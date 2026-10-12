"use client";

import { use, useEffect, useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import dynamic from 'next/dynamic';

import {
  MaterialSymbol,
  MetricCard,
  SectionCard,
  EmptyState,
  PrimaryButton,
  SecondaryButton,
  Input,
} from '@/components/design-system';
import { SubpageHeader } from '@/components/design-system/navigation/SubpageHeader';
import { SheetMemberRow } from '@/components/design-system/lists/SheetMemberRow';
import { AppBottomSheet } from '@/components/design-system/sheets/AppBottomSheet';

import { useAuth } from '@/components/auth-provider';
import { db } from '@/lib/storage';
import { buildAttendanceReportData } from '@/lib/export/attendance-report-data';
import { calculateManualComparison } from '@/lib/analytics/core';
import { calculateObservedMeetingReturnsForSession } from '@/lib/analytics/member-attendance';
import { AttendanceSession, AttendanceRecord } from '@/lib/types';
import { cn } from '@/lib/utils';
import { SacramentalMinutesService } from '@/lib/services/sacramental-minutes';

const ExportAttendanceSheet = dynamic(
  () => import('@/components/attendance/ExportAttendanceSheet').then(m => m.ExportAttendanceSheet),
  { ssr: false }
);

export default function FrequenciaDetalhesPage({ params }: { params: Promise<{ id: string }> }) {
  const { user } = useAuth();
  const router = useRouter();
  const resolvedParams = use(params);
  
  const [session, setSession] = useState<AttendanceSession | null>(null);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);

  // Sheets state
  const [listSheetOpen, setListSheetOpen] = useState(false);
  const [indicatorsSheetOpen, setIndicatorsSheetOpen] = useState(false);
  const [exportSheetOpen, setExportSheetOpen] = useState(false);

  // Tab & search inside List Sheet
  const [listTab, setListTab] = useState<'presentes' | 'ausentes'>('presentes');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (!user || user.role !== 'unidade' || !user.unitId) {
      router.replace('/login');
      return;
    }

    if (resolvedParams.id) {
      const s = db.getSessionForUnit(resolvedParams.id, user.unitId);
      if (s) {
        setSession(s);
        setRecords(db.getRecordsForSession(s.id));
      }
      setLoading(false);
    }
  }, [user, resolvedParams.id, router]);

  const unitId = user?.unitId;

  const meetingName = useMemo(() => {
    if (!session || !unitId) return "";
    if (session.groupId) {
      const group = db.getGroup(session.groupId);
      return group?.name || "Grupo Vinculado";
    }
    const unit = db.getUnit(unitId);
    return unit?.name || "Reunião Principal";
  }, [session, unitId]);

  const reportData = useMemo(() => {
    if (!session || !unitId) return null;
    return buildAttendanceReportData(session.id, unitId);
  }, [session, unitId]);

  const nominalAttributionsMap = useMemo(() => {
    if (!session) return new Map<string, any>();
    const attributions = db.getSessionNominalAttributions(session.id);
    return new Map(attributions.map(a => [a.memberId, a]));
  }, [session]);

  const hasMultipleSessionsOnDate = useMemo(() => {
    if (!session || !unitId) return false;
    const all = db.getAllSessionsForUnit(unitId).filter(s => s.sessionDate === session.sessionDate && s.status === 'completed');
    return all.length > 1;
  }, [session, unitId]);

  const observedReturns = useMemo(() => {
    if (!session || !unitId) return [];
    
    const allSessions = session.groupId
      ? db.getGroupSessions(session.groupId)
      : db.getSessions(unitId);
    const allRecords = allSessions.flatMap(s => db.getRecordsForSession(s.id));
    const allMembers = db.getMembers(unitId);
    
    const returns = calculateObservedMeetingReturnsForSession(session, allSessions, allRecords, allMembers);
    
    return returns.map(r => ({
      ...r,
      priorParticipation: format(parseISO(r.priorPresenceDate), "dd/MM/yyyy")
    }));
  }, [session, unitId]);

  const existingAta = useMemo(() => {
    if (!session || !unitId) return null;
    return SacramentalMinutesService.getByDate(unitId, session.sessionDate, session.groupId || null)
      || SacramentalMinutesService.getByDate(unitId, session.sessionDate);
  }, [session, unitId]);

  // Contagem de participações de cada membro no mês da reunião
  const memberMonthPresencesMap = useMemo(() => {
    if (!session || !unitId) return new Map<string, number>();
    const targetMonthKey = session.sessionDate.substring(0, 7); // yyyy-MM

    // Obter todas as sessões da unidade neste mês que foram realizadas
    const unitSessions = db.getAllSessionsForUnit(unitId).filter(
      s => s.sessionDate.substring(0, 7) === targetMonthKey && s.status !== 'no_meeting'
    );

    // Mapear datas únicas de presença para cada membro no mês
    const memberPresentDates = new Map<string, Set<string>>();

    unitSessions.forEach(s => {
      const sRecords = db.getRecordsForSession(s.id);
      sRecords.forEach(r => {
        if (r.present) {
          if (!memberPresentDates.has(r.memberId)) {
            memberPresentDates.set(r.memberId, new Set<string>());
          }
          memberPresentDates.get(r.memberId)!.add(s.sessionDate);
        }
      });
    });

    const counts = new Map<string, number>();
    memberPresentDates.forEach((datesSet, memberId) => {
      counts.set(memberId, datesSet.size);
    });

    return counts;
  }, [session, unitId]);

  if (loading) {
    return (
      <div className="p-8 flex justify-center items-center min-h-[50vh]">
        <MaterialSymbol name="progress_activity" size={32} className="animate-spin text-primary" />
      </div>
    );
  }

  if (!session) {
    return (
      <EmptyState 
        icon="search_off" 
        title="Registro não encontrado" 
        description="A frequência que você tentou acessar não existe ou foi removida." 
        action={<SecondaryButton onClick={() => router.push('/unidade/frequencia')}>Voltar para Histórico</SecondaryButton>} 
      />
    );
  }

  const isNoMeeting = session.status === 'no_meeting';
  const isNotRecorded = session.status === 'not_recorded';
  const dateStr = format(parseISO(session.sessionDate), "dd 'de' MMMM 'de' yyyy", { locale: ptBR });
  const subtitleHeader = session.groupId ? `${dateStr} · ${meetingName}` : dateStr;

  if (isNoMeeting || isNotRecorded) {
    return (
      <div className="space-y-6 pb-6">
        <SubpageHeader
          title="Detalhes da Frequência"
          subtitle={subtitleHeader}
          backHref="/unidade/frequencia"
          backLabel="Voltar para histórico"
        />

        <EmptyState 
          icon={isNoMeeting ? 'event_busy' : 'edit_off'}
          title={isNoMeeting ? 'Sem reunião' : 'Frequência não registrada'}
          description={isNoMeeting ? (session.justificationReason || 'Nenhuma justificativa detalhada foi fornecida para este domingo.') : 'Nenhum registro para esta data.'}
        />

        {isNoMeeting && (
          <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20 flex items-start gap-3 text-sm text-on-surface-variant">
            <MaterialSymbol name="info" size={20} className="text-primary shrink-0 mt-0.5" />
            <div className="space-y-1">
              <span className="font-semibold text-on-surface">Impacto Estatístico Neutralizado</span>
              <p className="text-xs text-on-surface-variant leading-relaxed">
                Este domingo justificado não contabiliza ausências para os membros e é automaticamente desconsiderado do cálculo da média de frequência dominical.
              </p>
            </div>
          </div>
        )}
        
        <PrimaryButton 
          className="w-full flex justify-center items-center rounded-xl py-3 font-semibold shadow-xs"
          iconLeft="edit"
          onClick={() => router.push(`/unidade/frequencia/${session.id}`)}
        >
          Editar frequência
        </PrimaryButton>
      </div>
    );
  }

  const presentRecords = records.filter(r => r.present);
  const absentRecords = records.filter(r => !r.present);
  const nominalCount = presentRecords.length;
  const visitorsCount = session.visitorsCount || 0;
  const onlineCount = session.onlineCount || 0;
  
  const physicalCount = nominalCount + visitorsCount;
  const totalParticipation = physicalCount + onlineCount;
  
  const manualComparison = calculateManualComparison(session, records);

  // Lista filtrada e ordenada para o sheet
  const filteredRecords = (listTab === 'presentes' ? presentRecords : absentRecords)
    .filter(r => {
      if (!searchQuery.trim()) return true;
      return (r.memberNameSnapshot || '').toLowerCase().includes(searchQuery.toLowerCase().trim());
    })
    .sort((a, b) => (a.memberNameSnapshot || '').localeCompare(b.memberNameSnapshot || ''));

  return (
    <div className="space-y-5 -mb-6 md:mb-0">
      {/* Cabeçalho Oficial do Design System V2 */}
      <SubpageHeader
        title="Detalhes da Frequência"
        subtitle={subtitleHeader}
        backHref="/unidade/frequencia"
        backLabel="Voltar para histórico"
      />

      {/* Card Principal de Participação Total */}
      <MetricCard 
        label="TOTAL DE PARTICIPANTES"
        value={totalParticipation}
        icon="group"
      />

      {/* Detalhamento Numérico Tabular */}
      <SectionCard 
        title="Detalhamento" 
        headerAction={<MaterialSymbol name="bar_chart" size={22} className="text-primary" />}
      >
        <div className="divide-y divide-outline-variant/15 text-sm">
          <div className="flex justify-between items-center py-2.5">
            <span className="text-on-surface-variant font-medium">Membros</span>
            <span className="font-bold text-on-surface tabular-nums text-base">{nominalCount}</span>
          </div>
          {visitorsCount > 0 && (
            <div className="flex justify-between items-center py-2.5">
              <span className="text-on-surface-variant font-medium">Visitantes</span>
              <span className="font-bold text-on-surface tabular-nums text-base">{visitorsCount}</span>
            </div>
          )}
          {onlineCount > 0 && (
            <div className="flex justify-between items-center py-2.5">
              <span className="text-on-surface-variant font-medium">Transmissão (Online)</span>
              <span className="font-bold text-on-surface tabular-nums text-base">{onlineCount}</span>
            </div>
          )}
        </div>
      </SectionCard>

      {/* Conferência Manual (se registrada) */}
      {manualComparison && (
        <SectionCard 
          title="Conferência manual" 
          headerAction={<MaterialSymbol name="fact_check" size={22} className="text-primary" />}
        >
          <div className="space-y-2 mb-3">
            <div className="flex justify-between text-sm">
              <span className="text-on-surface-variant">Contagem nominal física:</span>
              <span className="font-semibold text-on-surface tabular-nums">{manualComparison.physicalCount}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-on-surface-variant">Contagem manual:</span>
              <span className="font-semibold text-on-surface tabular-nums">{manualComparison.manualCount}</span>
            </div>
          </div>
          
          <div className="bg-surface-container-low p-3 rounded-xl flex items-center justify-between border border-outline-variant/20">
            <span className="text-xs sm:text-sm font-semibold text-on-surface-variant">Diferença apurada:</span>
            <span className="text-xs sm:text-sm font-bold text-on-surface tabular-nums">
              {manualComparison.differencePeople} {manualComparison.differencePeople === 1 ? 'pessoa' : 'pessoas'} &middot; {manualComparison.differencePercent.toFixed(1).replace('.', ',')}%
            </span>
          </div>
        </SectionCard>
      )}

      {/* HIERARQUIA DE AÇÕES NATIVA E INTUITIVA */}
      <div className="space-y-3 pt-1">
        {/* Camada Analítica: Dupla de Ações em Destaque */}
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setListSheetOpen(true);
            }}
            className="group flex flex-col justify-between p-3.5 sm:p-4 rounded-2xl bg-surface border border-outline-variant/30 shadow-xs hover:border-primary/40 hover:bg-surface-container-lowest transition-all text-left active:scale-[0.98] cursor-pointer"
          >
            <div className="flex items-center justify-between w-full mb-3">
              <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                <MaterialSymbol name="group" size={22} />
              </div>
              <MaterialSymbol name="chevron_right" size={20} className="text-on-surface-variant/60 group-hover:text-primary transition-colors" />
            </div>
            <div>
              <h3 className="font-bold text-on-surface text-sm sm:text-base leading-tight">Lista Nominal</h3>
              <p className="text-xs text-on-surface-variant mt-0.5 font-medium truncate">
                {nominalCount} presentes · {absentRecords.length} ausentes
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setIndicatorsSheetOpen(true)}
            className="group flex flex-col justify-between p-3.5 sm:p-4 rounded-2xl bg-surface border border-outline-variant/30 shadow-xs hover:border-primary/40 hover:bg-surface-container-lowest transition-all text-left active:scale-[0.98] cursor-pointer"
          >
            <div className="flex items-center justify-between w-full mb-3">
              <div className="w-10 h-10 rounded-xl bg-primary-fixed text-on-primary-fixed flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                <MaterialSymbol name="insights" size={22} />
              </div>
              <MaterialSymbol name="chevron_right" size={20} className="text-on-surface-variant/60 group-hover:text-primary transition-colors" />
            </div>
            <div>
              <h3 className="font-bold text-on-surface text-sm sm:text-base leading-tight">Indicadores</h3>
              <p className="text-xs text-on-surface-variant mt-0.5 font-medium truncate">
                {observedReturns.length} {observedReturns.length === 1 ? 'retorno observado' : 'retornos observados'}
              </p>
            </div>
          </button>
        </div>

        {/* Ação Primária Operacional */}
        <PrimaryButton 
          className="w-full flex justify-center items-center rounded-xl py-3 font-semibold shadow-xs active:scale-[0.99] transition-transform"
          iconLeft="edit"
          onClick={() => router.push(`/unidade/frequencia/${session.id}`)}
        >
          Editar frequência
        </PrimaryButton>

        {/* Ações Utilitárias Secundárias */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <SecondaryButton 
            className="flex-1 justify-center rounded-xl"
            iconLeft="ios_share"
            onClick={() => setExportSheetOpen(true)}
          >
            Exportar frequência
          </SecondaryButton>

          {existingAta && (
            <SecondaryButton 
              className="flex-1 justify-center rounded-xl"
              iconLeft="description"
              onClick={() => router.push(`/unidade/atas/${existingAta.id}`)}
            >
              Abrir ata sacramental
            </SecondaryButton>
          )}
        </div>
      </div>

      {/* BOTTOM SHEET: EXPORTAR FREQUÊNCIA */}
      {exportSheetOpen && (
        <ExportAttendanceSheet
          isOpen={exportSheetOpen}
          onClose={() => setExportSheetOpen(false)}
          reportData={reportData}
          unitName={db.getUnit(user?.unitId || '')?.name || 'Unidade'}
        />
      )}

      {/* BOTTOM SHEET: INDICADORES DA REUNIÃO */}
      {indicatorsSheetOpen && (
        <AppBottomSheet
          isOpen={indicatorsSheetOpen}
          onClose={() => setIndicatorsSheetOpen(false)}
          title="Indicadores da reunião"
          subtitle={
            observedReturns.length === 1
              ? '1 participante retornou após ausência prolongada'
              : `${observedReturns.length} participantes retornaram após ausência prolongada`
          }
        >
          {observedReturns.length > 0 ? (
            <div className="divide-y divide-outline-variant/15 -mx-1">
              {observedReturns.map(r => (
                <SheetMemberRow
                  key={r.memberId}
                  name={r.memberName}
                  badge={
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-950 border border-amber-300 dark:bg-amber-950/70 dark:text-amber-200">
                      {r.priorAbsences} domingos ausente
                    </span>
                  }
                  subtitle={`Última presença em ${r.priorParticipation}`}
                  onClick={() => {
                    setIndicatorsSheetOpen(false);
                    router.push(`/unidade/membros/${r.memberId}/historico`);
                  }}
                  showChevron
                />
              ))}
            </div>
          ) : (
            <div className="py-6">
              <EmptyState
                icon="history_toggle_off"
                title="Nenhum retorno observado"
                description="Nenhum membro que estava ausente por 4 ou mais domingos consecutivos retornou nesta reunião."
              />
            </div>
          )}
        </AppBottomSheet>
      )}

      {/* BOTTOM SHEET: LISTA NOMINAL (Participantes e Ausentes com Busca em Tempo Real) */}
      {listSheetOpen && (
        <AppBottomSheet
          isOpen={listSheetOpen}
          onClose={() => {
            setListSheetOpen(false);
            setSearchQuery('');
          }}
          title="Lista Nominal"
          subtitle={`${totalParticipation} participantes · ${records.length} cadastrados`}
        >
          {/* Segmented Control Abas */}
          <div className="flex p-1 bg-surface-container-low rounded-xl mb-3">
            <button
              type="button"
              className={cn(
                "flex-1 py-2 px-3 text-xs sm:text-sm font-semibold rounded-lg transition-all active:scale-95",
                listTab === 'presentes'
                  ? "bg-surface shadow-xs text-on-surface"
                  : "text-on-surface-variant hover:text-on-surface"
              )}
              onClick={() => setListTab('presentes')}
            >
              Participantes ({presentRecords.length})
            </button>
            <button
              type="button"
              className={cn(
                "flex-1 py-2 px-3 text-xs sm:text-sm font-semibold rounded-lg transition-all active:scale-95",
                listTab === 'ausentes'
                  ? "bg-surface shadow-xs text-on-surface"
                  : "text-on-surface-variant hover:text-on-surface"
              )}
              onClick={() => setListTab('ausentes')}
            >
              Ausentes ({absentRecords.length})
            </button>
          </div>

          {/* Campo de Busca em Tempo Real */}
          <div className="mb-3">
            <Input
              placeholder={`Buscar em ${listTab === 'presentes' ? 'participantes' : 'ausentes'}...`}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              iconLeft={<MaterialSymbol name="search" size={20} />}
              className="bg-surface-container-lowest border-outline-variant/30 rounded-xl text-sm"
            />
          </div>

          {/* Lista com SheetMemberRow */}
          <div className="divide-y divide-outline-variant/15 -mx-1 pr-1">
            {filteredRecords.length > 0 ? (
              filteredRecords.map(r => {
                const attr = nominalAttributionsMap.get(r.memberId);
                let attributionBadge: React.ReactNode = null;
                if (hasMultipleSessionsOnDate && attr && r.present) {
                  if (attr.isCountedInConsolidation) {
                    attributionBadge = (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary whitespace-nowrap">
                        Consolidado
                      </span>
                    );
                  } else {
                    attributionBadge = (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-surface-variant text-on-surface-variant whitespace-nowrap">
                        Outra reunião
                      </span>
                    );
                  }
                }

                // Quantidade de participações no mês da reunião
                const monthPresences = memberMonthPresencesMap.get(r.memberId) || 0;
                const subtitleText = monthPresences === 0
                  ? 'Nenhuma participação no mês'
                  : monthPresences === 1
                    ? '1 participação no mês'
                    : `${monthPresences} participações no mês`;

                return (
                  <SheetMemberRow
                    key={r.id}
                    name={r.memberNameSnapshot}
                    badge={attributionBadge}
                    subtitle={subtitleText}
                    onClick={() => {
                      setListSheetOpen(false);
                      router.push(`/unidade/membros/${r.memberId}/historico`);
                    }}
                    showChevron
                  />
                );
              })
            ) : (
              <div className="py-8 text-center text-sm text-on-surface-variant">
                {searchQuery ? 'Nenhum membro encontrado com este termo.' : 'Nenhum membro nesta aba.'}
              </div>
            )}
          </div>
        </AppBottomSheet>
      )}
    </div>
  );
}
