"use client";
import { MaterialSymbol, PageHeader, MetricCard, SectionCard, ListSection, MemberListItem, EmptyState, StatusChip, SecondaryButton } from '@/components/design-system';
import { useAuth } from '@/components/auth-provider';
import { db } from '@/lib/storage';
import { buildAttendanceReportData } from '@/lib/export/attendance-report-data';
import { useEffect, useState, useMemo, use } from 'react';
import { useRouter } from 'next/navigation';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { calculateManualComparison } from '@/lib/analytics/core';
import { buildMemberAttendanceTimeline, calculateObservedMeetingReturnsForSession } from '@/lib/analytics/member-attendance';
import { AttendanceSession, AttendanceRecord } from '@/lib/types';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { AppBottomSheet } from '@/components/design-system/sheets/AppBottomSheet';

const ExportAttendanceSheet = dynamic(
  () => import('@/components/attendance/ExportAttendanceSheet').then(m => m.ExportAttendanceSheet),
  { ssr: false }
);
import { SacramentalMinutesService } from '@/lib/services/sacramental-minutes';

export default function FrequenciaDetalhesPage({ params }: { params: Promise<{ id: string }> }) {
  const { user } = useAuth();
  const router = useRouter();
  const resolvedParams = use(params);
  
  const [session, setSession] = useState<AttendanceSession | null>(null);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [listSheetOpen, setListSheetOpen] = useState(false);
  const [indicatorsSheetOpen, setIndicatorsSheetOpen] = useState(false);
  const [exportSheetOpen, setExportSheetOpen] = useState(false);
        const [listTab, setListTab] = useState<'presentes' | 'ausentes'>('presentes');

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

  if (loading) {
    return <div className="p-4 flex justify-center"><MaterialSymbol name="progress_activity" size={32} className="animate-spin text-primary" /></div>;
  }

  if (!session) {
      return (
      <EmptyState 
        icon="search_off" 
        title="Registro não encontrado" 
        description="A frequência que você tentou acessar não existe." 
        action={<SecondaryButton onClick={() => router.push('/unidade/frequencia')}>Voltar para Histórico</SecondaryButton>} 
      />
    );
  }

  const isNoMeeting = session.status === 'no_meeting';
  const isNotRecorded = session.status === 'not_recorded';
  const dateStr = format(parseISO(session.sessionDate), "dd 'de' MMMM 'de' yyyy", { locale: ptBR });

  if (isNoMeeting || isNotRecorded) {
    return (
      <div className="space-y-6 pb-6">
        <div className="flex items-center gap-2 mb-2">
           <button 
             type="button"
             onClick={() => router.back()} 
             className="p-2 -ml-2 text-on-surface-variant hover:text-on-surface transition-colors rounded-full hover:bg-surface-container-low flex items-center justify-center cursor-pointer" 
             aria-label="Voltar"
           >
             <MaterialSymbol name="arrow_back" size={24} />
           </button>
           <span className="text-sm font-medium text-on-surface-variant">Voltar</span>
        </div>
        
        <PageHeader 
          title="Detalhes da Frequência" 
          description={session.groupId ? `${dateStr} · ${meetingName}` : dateStr} 
        />

        <EmptyState 
           icon={isNoMeeting ? 'event_busy' : 'edit_off'}
           title={isNoMeeting ? 'Sem reunião' : 'Frequência não registrada'}
           description={isNoMeeting ? (session.justificationReason || 'Nenhuma justificativa detalhada foi fornecida.') : 'Nenhum registro para esta data.'}
        />
        
        <SecondaryButton 
          className="w-full flex justify-center items-center"
          iconLeft="edit"
          onClick={() => router.push(`/unidade/frequencia/${session.id}`)}
        >
          Editar frequência
        </SecondaryButton>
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

        
  const currentTabRecords = listTab === 'presentes' 
    ? records.filter(r => r.present).sort((a, b) => (a.memberNameSnapshot || '').localeCompare(b.memberNameSnapshot || '')) 
    : records.filter(r => !r.present).sort((a, b) => (a.memberNameSnapshot || '').localeCompare(b.memberNameSnapshot || ''));

  return (
    <div className="space-y-6 -mb-10 md:mb-0">
      <div className="flex items-center gap-2 mb-2">
         <button 
           type="button"
           onClick={() => router.back()} 
           className="p-2 -ml-2 text-on-surface-variant hover:text-on-surface transition-colors rounded-full hover:bg-surface-container-low flex items-center justify-center cursor-pointer" 
           aria-label="Voltar"
         >
           <MaterialSymbol name="arrow_back" size={24} />
         </button>
         <span className="text-sm font-medium text-on-surface-variant">Voltar</span>
      </div>
      
      <PageHeader 
        title="Detalhes da Frequência" 
        description={session.groupId ? `${dateStr} · ${meetingName}` : dateStr} 
      />

      <MetricCard 
         label="TOTAL DE PARTICIPANTES"
         value={totalParticipation}
         icon="group"
      />

      <SectionCard title="Detalhamento" headerAction={<MaterialSymbol name="bar_chart" size={24} className="text-primary" />}>
        
        <div className="space-y-3">
          <div className="flex justify-between items-center py-1 border-b border-surface-border/50">
            <span className="text-on-surface-variant">Membros</span>
            <span className="font-semibold text-on-surface">{nominalCount}</span>
          </div>
          {visitorsCount > 0 && (
            <div className="flex justify-between items-center py-1 border-b border-surface-border/50">
              <span className="text-on-surface-variant">Visitantes</span>
              <span className="font-semibold text-on-surface">{visitorsCount}</span>
            </div>
          )}
          {onlineCount > 0 && (
            <div className="flex justify-between items-center py-1 border-b border-surface-border/50">
              <span className="text-on-surface-variant">Transmissão</span>
              <span className="font-semibold text-on-surface">{onlineCount}</span>
            </div>
          )}
        </div>
      </SectionCard>

      {manualComparison && (
        <SectionCard title="Conferência manual" headerAction={<MaterialSymbol name="fact_check" size={24} className="text-primary" />}>
          
          <div className="space-y-2 mb-2">
            <div className="flex justify-between text-sm">
              <span className="text-on-surface-variant">Contagem nominal física:</span>
              <span className="font-medium text-on-surface">{manualComparison.physicalCount}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-on-surface-variant">Contagem manual:</span>
              <span className="font-medium text-on-surface">{manualComparison.manualCount}</span>
            </div>
          </div>
          
          <div className="bg-surface-container-low p-3 rounded-lg flex items-center justify-between">
            <span className="text-sm font-medium text-on-surface-variant">Diferença:</span>
            <span className="text-sm font-medium text-on-surface">
              {manualComparison.differencePeople} {manualComparison.differencePeople === 1 ? 'pessoa' : 'pessoas'} &middot; {manualComparison.differencePercent.toFixed(1).replace('.', ',')}%
            </span>
          </div>
        </SectionCard>
      )}

      <div className="space-y-3 pt-2">
        <SecondaryButton 
          className="w-full flex justify-center items-center"
          iconLeft="bar_chart"
          onClick={() => setIndicatorsSheetOpen(true)}
        >
          Ver indicadores da reunião
        </SecondaryButton>

        <SecondaryButton 
          className="w-full flex justify-center items-center"
          iconLeft="group"
          onClick={() => setListSheetOpen(true)}
        >
          Ver lista nominal
        </SecondaryButton>

        {existingAta && (
          <SecondaryButton 
            className="w-full flex justify-center items-center"
            iconLeft="description"
            onClick={() => router.push(`/unidade/atas/${existingAta.id}`)}
          >
            Abrir ata sacramental
          </SecondaryButton>
        )}

        <SecondaryButton 
          className="w-full flex justify-center items-center"
          iconLeft="ios_share"
          onClick={() => setExportSheetOpen(true)}
        >
          Exportar frequência
        </SecondaryButton>
        
        <SecondaryButton 
          className="w-full flex justify-center items-center"
          iconLeft="edit"
          onClick={() => router.push(`/unidade/frequencia/${session.id}`)}
        >
          Editar frequência
        </SecondaryButton>

      {exportSheetOpen && (
        <ExportAttendanceSheet
          isOpen={exportSheetOpen}
          onClose={() => setExportSheetOpen(false)}
          reportData={reportData}
          unitName={db.getUnit(user?.unitId || '')?.name || 'Unidade'}
        />
      )}

      {indicatorsSheetOpen && (
        <AppBottomSheet
          isOpen={indicatorsSheetOpen}
          onClose={() => setIndicatorsSheetOpen(false)}
          title="Indicadores da reunião"
        >
          <SectionCard 
            title="Participantes que retornaram após ausência prolongada" 
            description={observedReturns.length === 1 ? '1 pessoa identificada' : `${observedReturns.length} pessoas identificadas`}
          >
            {observedReturns.length > 0 ? (
              <div className="space-y-2 mt-2">
                {observedReturns.map(r => (
                  <div 
                    key={r.memberId} 
                    className="p-3 bg-surface border border-surface-border rounded-xl cursor-pointer hover:bg-surface-container-low transition-colors"
                    onClick={() => router.push(`/unidade/membros/${r.memberId}/historico`)}
                  >
                    <p className="font-semibold text-on-surface text-sm">{r.memberName}</p>
                    <div className="mt-1 text-xs text-on-surface-variant flex flex-col gap-0.5">
                      <p>Última participação: <span className="font-medium text-on-surface">{r.priorParticipation}</span></p>
                      <p>Ausente por: <span className="font-medium text-on-surface">{r.priorAbsences} reuniões consecutivas</span></p>
                      <p>Retornou em: <span className="font-medium text-on-surface">{format(parseISO(session.sessionDate), "dd/MM/yyyy")}</span></p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-on-surface-variant italic bg-surface-container-low p-3 rounded-xl">
                Nenhum retorno observado nesta reunião.
              </p>
            )}
          </SectionCard>
        </AppBottomSheet>
      )}

      {listSheetOpen && (
        <AppBottomSheet
          isOpen={listSheetOpen}
          onClose={() => setListSheetOpen(false)}
          title="Lista Nominal"
        >
          <div className="flex p-1 bg-surface-container-low rounded-xl mb-4">
            <button
              type="button"
              className={`flex-1 py-2 px-3 text-sm font-medium rounded-lg transition-colors ${listTab === 'presentes' ? 'bg-surface shadow text-on-surface' : 'text-on-surface-variant'}`}
              onClick={() => setListTab('presentes')}
            >
              Participantes ({presentRecords.length})
            </button>
            <button
              type="button"
              className={`flex-1 py-2 px-3 text-sm font-medium rounded-lg transition-colors ${listTab === 'ausentes' ? 'bg-surface shadow text-on-surface' : 'text-on-surface-variant'}`}
              onClick={() => setListTab('ausentes')}
            >
              Ausentes ({absentRecords.length})
            </button>
          </div>
          
          <div className="overflow-y-auto space-y-1 pr-1" style={{ maxHeight: '60vh' }}>
            {currentTabRecords.length > 0 ? (
              currentTabRecords
                .sort((a, b) => a.memberNameSnapshot.localeCompare(b.memberNameSnapshot))
                .map(r => {
                  const attr = nominalAttributionsMap.get(r.memberId);
                  let attributionChip: React.ReactNode = null;
                  if (hasMultipleSessionsOnDate && attr && r.present) {
                    if (attr.isCountedInConsolidation) {
                      attributionChip = (
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-primary/10 text-primary whitespace-nowrap">
                          Consolidado
                        </span>
                      );
                    } else {
                      attributionChip = (
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-surface-variant text-on-surface-variant whitespace-nowrap">
                          Atribuído a outra reunião
                        </span>
                      );
                    }
                  }

                  return (
                    <MemberListItem
                      key={r.id}
                      name={r.memberNameSnapshot}
                      chips={attributionChip}
                      onClick={() => {
                        setListSheetOpen(false);
                        router.push(`/unidade/membros/${r.memberId}/historico`);
                      }}
                    />
                  );
                })
            ) : (
              <p className="text-sm text-outline italic py-4 text-center">Nenhum membro nesta aba.</p>
            )}
          </div>
        </AppBottomSheet>
      )}

      </div>
    </div>
  );
}
