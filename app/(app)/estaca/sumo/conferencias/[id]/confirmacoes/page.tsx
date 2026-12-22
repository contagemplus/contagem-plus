'use client';

import Image from 'next/image';
import Link from 'next/link';
import React, { use, useCallback, useEffect, useMemo, useState } from 'react';
import {
  BackButton,
  Card,
  ConfirmDialog,
  EmptyState,
  Input,
  MaterialSymbol,
  PrimaryButton,
  RouteLoadingView,
  SecondaryButton,
  Select,
  StatusChip,
  toast,
} from '@/components/design-system';
import { ConferenceFormBuilderSheet } from '@/components/stake/conferences/ConferenceFormBuilderSheet';
import { useSafeAuth } from '@/components/auth-provider';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import {
  DEFAULT_CONFERENCE_ORGANIZATIONS,
  buildPublicFormUrl,
  createOrUpdateConferenceForm,
  deleteConferenceForm,
  deleteConferenceResponse,
  ensureConferenceAdminSession,
  getConferenceFormExpirationInfo,
  getEffectiveConferenceFormStatus,
  listConferenceForms,
  listConferenceResponses,
  sanitizePublicHttpUrl,
  syncConferenceFormsFromServer,
  toggleConferenceFormStatus,
  type SaveConferenceConfirmationFormInput,
} from '@/lib/services/conference-confirmation-forms';
import {
  CONFERENCE_CALLING_CATEGORIES,
  buildConferenceResponseCallingsMap,
  type ConferenceCallingCategory,
  type ResolvedConferenceCalling,
} from '@/lib/services/conference-confirmation-callings';
import {
  clampImagePosition,
  normalizeHexColor,
} from '@/lib/services/conference-form-theme';
import {
  canManageStakeConference,
  getStakeConferenceDetail,
} from '@/lib/services/stake-conferences';
import type { ConferenceConfirmationForm, ConferenceConfirmationResponse } from '@/lib/types';
import { cn, copyToClipboard } from '@/lib/utils';
import { matchesNormalizedSearch } from '@/lib/utils/member-search';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';

function formatDateTimeBR(iso: string): string {
  try {
    return format(parseISO(iso), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR });
  } catch {
    return iso;
  }
}

function formatBirthDateBR(iso?: string): string | null {
  if (!iso) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return null;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export default function ConferenceConfirmationsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: conferenceId } = use(params);
  const { stake, units } = useStakeScope();
  const { user } = useSafeAuth();
  const stakeId = stake?.id || 's1';

  const [mounted, setMounted] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);

  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingForm, setEditingForm] = useState<ConferenceConfirmationForm | null>(null);
  const [formToDelete, setFormToDelete] = useState<ConferenceConfirmationForm | null>(null);
  const [responseToDelete, setResponseToDelete] = useState<ConferenceConfirmationResponse | null>(null);

  // Filtros da lista de confirmados
  const [searchQuery, setSearchQuery] = useState('');
  const [filterFormId, setFilterFormId] = useState('all');
  const [filterSessionId, setFilterSessionId] = useState('all');
  const [filterUnit, setFilterUnit] = useState('all');
  const [filterOrganization, setFilterOrganization] = useState('all');
  const [filterCallingCategory, setFilterCallingCategory] = useState<
    'all' | ConferenceCallingCategory | 'sem_chamado'
  >('all');

  useEffect(() => {
    setMounted(true);
  }, []);

  const syncFromServer = useCallback(async () => {
    if (!conferenceId) return;
    setIsSyncing(true);
    try {
      await ensureConferenceAdminSession(user, stakeId);
      await syncConferenceFormsFromServer(conferenceId, user);
      setRefreshTick((t) => t + 1);
    } finally {
      setIsSyncing(false);
    }
  }, [conferenceId, user, stakeId]);

  useEffect(() => {
    if (mounted) {
      void syncFromServer();
    }
  }, [mounted, syncFromServer]);

  const canManage = useMemo(() => {
    return user ? canManageStakeConference(user, stakeId) : true;
  }, [user, stakeId]);

  const detail = useMemo(() => {
    void refreshTick;
    if (!mounted || !conferenceId) return null;
    return getStakeConferenceDetail(conferenceId);
  }, [mounted, conferenceId, refreshTick]);

  const forms = useMemo(() => {
    void refreshTick;
    if (!mounted || !conferenceId) return [];
    return listConferenceForms(conferenceId);
  }, [mounted, conferenceId, refreshTick]);

  const responses = useMemo(() => {
    void refreshTick;
    if (!mounted || !conferenceId) return [];
    return listConferenceResponses(conferenceId);
  }, [mounted, conferenceId, refreshTick]);

  const conference = detail?.conference;
  const sessions = useMemo(() => detail?.sessions || [], [detail?.sessions]);
  const unitNames = useMemo(
    () =>
      units
        .filter((u) => u.active !== false)
        .map((u) => u.name)
        .sort((a, b) => a.localeCompare(b, 'pt-BR')),
    [units]
  );

  const sessionMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of sessions) {
      map.set(s.id, s.title);
    }
    for (const f of forms) {
      for (const s of f.sessionsSnapshot) {
        if (!map.has(s.id)) map.set(s.id, s.title);
      }
    }
    return map;
  }, [sessions, forms]);

  const formMap = useMemo(() => {
    return new Map(forms.map((f) => [f.id, f]));
  }, [forms]);

  const availableUnitsInResponses = useMemo(() => {
    const set = new Set<string>();
    for (const r of responses) {
      if (r.unitName) set.add(r.unitName);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [responses]);

  const responseCallingsMap = useMemo(() => {
    void refreshTick;
    if (!mounted) return new Map<string, ResolvedConferenceCalling[]>();
    return buildConferenceResponseCallingsMap(responses, stakeId);
  }, [mounted, responses, stakeId, refreshTick]);

  // Respostas filtradas sem organização/categoria de chamado
  const baseFilteredResponses = useMemo(() => {
    const q = searchQuery.trim();
    return responses.filter((r) => {
      if (filterFormId !== 'all' && r.formId !== filterFormId) return false;
      if (filterSessionId !== 'all' && !r.selectedSessionIds.includes(filterSessionId)) return false;
      if (filterUnit !== 'all' && (r.unitName || '') !== filterUnit) return false;
      if (q) {
        const callings = responseCallingsMap.get(r.id) || [];
        const callingHay = callings.map((c) => `${c.displayLabel} ${c.category}`).join(' ');
        const hay = `${r.memberName} ${r.unitName || ''} ${r.organization || ''} ${callingHay}`;
        if (!matchesNormalizedSearch(hay, q)) return false;
      }
      return true;
    });
  }, [responses, filterFormId, filterSessionId, filterUnit, searchQuery, responseCallingsMap]);

  const matchesCallingFilter = useCallback(
    (
      respId: string,
      categoryFilter: 'all' | ConferenceCallingCategory | 'sem_chamado'
    ) => {
      if (categoryFilter === 'all') return true;
      const callings = responseCallingsMap.get(respId) || [];
      if (categoryFilter === 'sem_chamado') return callings.length === 0;
      return callings.some((c) => c.category === categoryFilter);
    },
    [responseCallingsMap]
  );

  const organizationSummary = useMemo(() => {
    const source =
      filterCallingCategory === 'all'
        ? baseFilteredResponses
        : baseFilteredResponses.filter((r) => matchesCallingFilter(r.id, filterCallingCategory));

    const counts = new Map<string, number>();
    for (const org of DEFAULT_CONFERENCE_ORGANIZATIONS) {
      counts.set(org, 0);
    }
    for (const resp of source) {
      const label = resp.organization?.trim() || 'Não informada';
      counts.set(label, (counts.get(label) || 0) + 1);
    }

    const orderedKeys: string[] = [...DEFAULT_CONFERENCE_ORGANIZATIONS];
    for (const key of counts.keys()) {
      if (!orderedKeys.includes(key)) {
        orderedKeys.push(key);
      }
    }

    return orderedKeys
      .filter(
        (key) =>
          (counts.get(key) || 0) > 0 ||
          (DEFAULT_CONFERENCE_ORGANIZATIONS as readonly string[]).includes(key)
      )
      .map((label) => ({
        label,
        count: counts.get(label) || 0,
      }));
  }, [baseFilteredResponses, filterCallingCategory, matchesCallingFilter]);

  const callingCategorySummary = useMemo(() => {
    const source =
      filterOrganization === 'all'
        ? baseFilteredResponses
        : baseFilteredResponses.filter(
            (r) => (r.organization?.trim() || 'Não informada') === filterOrganization
          );

    const counts = new Map<ConferenceCallingCategory | 'sem_chamado', number>();
    for (const cat of CONFERENCE_CALLING_CATEGORIES) {
      counts.set(cat, 0);
    }
    counts.set('Outros chamados', 0);
    counts.set('sem_chamado', 0);

    for (const resp of source) {
      const callings = responseCallingsMap.get(resp.id) || [];
      if (callings.length === 0) {
        counts.set('sem_chamado', (counts.get('sem_chamado') || 0) + 1);
      } else {
        const uniqueCats = new Set(callings.map((c) => c.category));
        for (const cat of uniqueCats) {
          counts.set(cat, (counts.get(cat) || 0) + 1);
        }
      }
    }

    const items: Array<{
      value: ConferenceCallingCategory | 'sem_chamado';
      label: string;
      count: number;
    }> = [
      ...CONFERENCE_CALLING_CATEGORIES.map((cat) => ({
        value: cat,
        label: cat,
        count: counts.get(cat) || 0,
      })),
    ];

    if ((counts.get('Outros chamados') || 0) > 0) {
      items.push({
        value: 'Outros chamados',
        label: 'Outros chamados',
        count: counts.get('Outros chamados') || 0,
      });
    }
    items.push({
      value: 'sem_chamado',
      label: 'Sem chamado',
      count: counts.get('sem_chamado') || 0,
    });

    return items;
  }, [baseFilteredResponses, filterOrganization, responseCallingsMap]);

  const filteredResponses = useMemo(() => {
    return baseFilteredResponses.filter((r) => {
      if (filterOrganization !== 'all') {
        const orgLabel = r.organization?.trim() || 'Não informada';
        if (orgLabel !== filterOrganization) return false;
      }
      if (!matchesCallingFilter(r.id, filterCallingCategory)) return false;
      return true;
    });
  }, [baseFilteredResponses, filterOrganization, filterCallingCategory, matchesCallingFilter]);

  const handleSaveForm = (input: SaveConferenceConfirmationFormInput) => {
    const created = createOrUpdateConferenceForm(input, user);
    toast.success(
      input.id
        ? `Formulário "${created.title}" atualizado.`
        : `Formulário "${created.title}" criado com link pronto para compartilhamento.`
    );
    setRefreshTick((t) => t + 1);
  };

  const handleCopyPublicLink = async (form: ConferenceConfirmationForm) => {
    const url = buildPublicFormUrl(form.token);
    const copied = await copyToClipboard(url);
    if (copied) {
      toast.success('Link público do formulário copiado!');
    } else {
      toast.error('Não foi possível copiar o link automaticamente.');
    }
  };

  const handleToggleStatus = (form: ConferenceConfirmationForm) => {
    try {
      const updated = toggleConferenceFormStatus(conferenceId, form.id, user);
      toast.success(
        updated.status === 'open'
          ? 'Formulário reaberto para confirmações.'
          : 'Formulário encerrado para novas respostas.'
      );
      setRefreshTick((t) => t + 1);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao alterar status.');
    }
  };

  const handleConfirmDeleteForm = () => {
    if (!formToDelete) return;
    try {
      deleteConferenceForm(conferenceId, formToDelete.id, stakeId, user);
      toast.success('Formulário removido.');
      setFormToDelete(null);
      setRefreshTick((t) => t + 1);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao remover formulário.');
    }
  };

  const handleConfirmDeleteResponse = () => {
    if (!responseToDelete) return;
    try {
      deleteConferenceResponse(responseToDelete.id, stakeId, user);
      toast.success('Confirmação removida da lista.');
      setResponseToDelete(null);
      setRefreshTick((t) => t + 1);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao remover confirmação.');
    }
  };

  const handleExportExcel = async () => {
    if (!conference) return;
    setIsExportingExcel(true);
    try {
      const scopeParts: string[] = [];
      if (filterFormId !== 'all') {
        scopeParts.push(formMap.get(filterFormId)?.title || 'Formulário filtrado');
      }
      if (filterSessionId !== 'all') {
        scopeParts.push(sessionMap.get(filterSessionId) || 'Sessão filtrada');
      }
      if (filterUnit !== 'all') scopeParts.push(filterUnit);
      if (filterOrganization !== 'all') scopeParts.push(filterOrganization);
      if (filterCallingCategory !== 'all') {
        scopeParts.push(
          filterCallingCategory === 'sem_chamado'
            ? 'Sem chamado'
            : `Chamado: ${filterCallingCategory}`
        );
      }

      const { downloadConferenceConfirmationsExcel } = await import(
        '@/lib/export/excel/conference-confirmations-generator'
      );
      await downloadConferenceConfirmationsExcel({
        stakeName: stake?.name || 'Estaca',
        conferenceTitle: conference.title,
        scopeLabel: scopeParts.length > 0 ? scopeParts.join(' · ') : 'Todas as confirmações',
        forms: filterFormId === 'all' ? forms : forms.filter((f) => f.id === filterFormId),
        responses: filteredResponses,
        sessionTitlesMap: sessionMap,
        responseCallingsMap,
      });
      toast.success('Planilha Excel gerada com sucesso!');
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Não foi possível gerar a planilha Excel.'
      );
    } finally {
      setIsExportingExcel(false);
    }
  };

  if (!mounted) {
    return (
      <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
        <div className="pt-1">
          <BackButton href={`/estaca/sumo/conferencias/${conferenceId}`} />
        </div>
        <RouteLoadingView variant="detail" title="Carregando confirmações da conferência..." />
      </div>
    );
  }

  if (!conference) {
    return (
      <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
        <div className="pt-1">
          <BackButton href="/estaca/sumo/conferencias" />
        </div>
        <EmptyState
          icon="search_off"
          title="Conferência não encontrada"
          description="A conferência informada não existe ou foi removida."
          action={
            <Link
              href="/estaca/sumo/conferencias"
              className="inline-flex items-center justify-center min-h-[44px] px-6 rounded-xl bg-surface-container text-on-surface text-sm font-medium hover:bg-surface-container-high transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              Voltar para Conferências
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col pb-8 gap-4 w-full max-w-5xl mx-auto">
      <div className="pt-1">
        <BackButton href={`/estaca/sumo/conferencias/${conferenceId}`} />
      </div>

      {/* Cabeçalho */}
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-outline-variant/20">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-on-surface tracking-tight">
            Confirmação de Presença
          </h1>
          <p className="text-xs sm:text-sm text-on-surface-variant mt-0.5 truncate">
            {conference.title} · Formulários públicos, previsão por organização e confirmados
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <SecondaryButton
            type="button"
            iconLeft="refresh"
            isLoading={isSyncing}
            onClick={() => void syncFromServer()}
            className="text-xs sm:text-sm min-h-[44px]"
          >
            Atualizar
          </SecondaryButton>
          <SecondaryButton
            type="button"
            iconLeft="table_view"
            isLoading={isExportingExcel}
            onClick={() => void handleExportExcel()}
            className="text-xs sm:text-sm min-h-[44px]"
            id="btn-exportar-excel-confirmacoes"
          >
            Exportar Excel
          </SecondaryButton>
          {canManage && (
            <PrimaryButton
              type="button"
              iconLeft="add"
              onClick={() => {
                setEditingForm(null);
                setBuilderOpen(true);
              }}
              className="text-xs sm:text-sm min-h-[44px]"
              id="btn-novo-formulario-conferencia"
            >
              Novo formulário
            </PrimaryButton>
          )}
        </div>
      </header>

      {/* Seção 1: Formulários criados */}
      <section className="space-y-3" aria-label="Formulários de Confirmação">
        <div className="flex items-center justify-between">
          <h2 className="text-base sm:text-lg font-bold text-on-surface">
            Formulários criados ({forms.length})
          </h2>
        </div>

        {forms.length === 0 ? (
          <Card className="p-6 sm:p-8 border border-outline-variant/30 bg-surface">
            <EmptyState
              icon="assignment_add"
              title="Nenhum formulário criado ainda"
              description="Crie um formulário para uma sessão individual ou para várias sessões e compartilhe o link com os membros confirmarem presença sem precisar de login."
              action={
                canManage ? (
                  <PrimaryButton
                    type="button"
                    iconLeft="add"
                    onClick={() => {
                      setEditingForm(null);
                      setBuilderOpen(true);
                    }}
                  >
                    Criar primeiro formulário
                  </PrimaryButton>
                ) : undefined
              }
            />
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-3">
            {forms.map((form) => {
              const countForForm = responses.filter((r) => r.formId === form.id).length;
              const expInfo = getConferenceFormExpirationInfo(form);
              const effectiveStatus = getEffectiveConferenceFormStatus(form);
              const deactivationDateFormatted = formatBirthDateBR(
                expInfo.deactivatesOnDateIso || undefined
              );
              const safeMapsUrl = sanitizePublicHttpUrl(form.locationMapsUrl);

              return (
                <Card
                  key={form.id}
                  className="p-4 sm:p-5 border border-outline-variant/30 border-t-4 bg-surface space-y-3"
                  style={{ borderTopColor: normalizeHexColor(form.themeColor) }}
                >
                  {form.headerImageUrl && (
                    <div className="relative w-full aspect-[3/1] rounded-xl overflow-hidden border border-outline-variant/30 bg-surface-container-low">
                      <Image
                        src={form.headerImageUrl}
                        alt={`Imagem de topo de ${form.title}`}
                        fill
                        unoptimized
                        className={
                          form.headerImageFit === 'contain'
                            ? 'w-full h-full object-contain'
                            : 'w-full h-full object-cover'
                        }
                        style={
                          form.headerImageFit === 'contain'
                            ? undefined
                            : { objectPosition: `50% ${clampImagePosition(form.headerImagePosition)}%` }
                        }
                      />
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base sm:text-lg font-bold text-on-surface">
                          {form.title}
                        </h3>
                        <StatusChip
                          size="sm"
                          variant={effectiveStatus === 'open' ? 'success' : 'neutral'}
                          label={
                            expInfo.isExpired
                              ? 'Expirado automaticamente'
                              : effectiveStatus === 'open'
                              ? 'Aberto'
                              : 'Encerrado'
                          }
                        />
                        <StatusChip
                          size="sm"
                          variant="info"
                          label={
                            form.sessionsSnapshot.length > 1
                              ? `${form.sessionsSnapshot.length} sessões`
                              : 'Sessão individual'
                          }
                        />
                      </div>
                      {form.description && (
                        <p className="text-xs sm:text-sm text-on-surface-variant">
                          {form.description}
                        </p>
                      )}
                      {(form.locationAddress || safeMapsUrl) && (
                        <p className="text-xs text-on-surface-variant flex flex-wrap items-center gap-1.5">
                          <MaterialSymbol name="location_on" size={14} className="text-primary shrink-0" />
                          <span>{form.locationAddress || 'Local configurado'}</span>
                          {safeMapsUrl && (
                            <a
                              href={safeMapsUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-primary font-semibold hover:underline inline-flex items-center gap-0.5"
                            >
                              <span>· Maps</span>
                              <MaterialSymbol name="open_in_new" size={12} />
                            </a>
                          )}
                        </p>
                      )}
                      {deactivationDateFormatted && (
                        <p className="text-[11px] text-on-surface-variant flex items-center gap-1">
                          <MaterialSymbol name="schedule" size={13} className="shrink-0" />
                          <span>
                            {expInfo.isExpired
                              ? `Desativado automaticamente após a conferência em ${deactivationDateFormatted} (dados preservados)`
                              : `Link desativa automaticamente em ${deactivationDateFormatted}`}
                          </span>
                        </p>
                      )}
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {form.sessionsSnapshot.map((s) => (
                          <span
                            key={s.id}
                            className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-0.5 rounded-full bg-surface-container-low text-on-surface border border-outline-variant/40"
                          >
                            <MaterialSymbol name="event" size={13} className="text-on-surface-variant" />
                            <span>{s.title}</span>
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="shrink-0 text-left sm:text-right">
                      <span className="text-xs font-medium text-on-surface-variant block">
                        Confirmados
                      </span>
                      <span className="text-xl font-extrabold text-primary tabular-nums">
                        {countForForm}
                      </span>
                    </div>
                  </div>

                  {/* Ações do formulário */}
                  <div className="pt-3 border-t border-outline-variant/20 flex flex-wrap items-center gap-2">
                    <PrimaryButton
                      type="button"
                      iconLeft="link"
                      onClick={() => void handleCopyPublicLink(form)}
                      className="text-xs min-h-[44px] px-3.5"
                    >
                      Copiar link público
                    </PrimaryButton>
                    <a
                      href={buildPublicFormUrl(form.token)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 rounded-xl border border-outline-variant/60 bg-surface text-xs font-semibold text-on-surface hover:bg-surface-container-low transition-colors"
                    >
                      <MaterialSymbol name="open_in_new" size={16} />
                      <span>Abrir formulário</span>
                    </a>
                    {canManage && (
                      <>
                        <SecondaryButton
                          type="button"
                          iconLeft="edit"
                          onClick={() => {
                            setEditingForm(form);
                            setBuilderOpen(true);
                          }}
                          className="text-xs min-h-[44px] px-3.5"
                        >
                          Editar
                        </SecondaryButton>
                        {!expInfo.isExpired && (
                          <SecondaryButton
                            type="button"
                            iconLeft={form.status === 'open' ? 'lock' : 'lock_open'}
                            onClick={() => handleToggleStatus(form)}
                            className="text-xs min-h-[44px] px-3.5"
                          >
                            {form.status === 'open' ? 'Encerrar' : 'Reabrir'}
                          </SecondaryButton>
                        )}
                        <SecondaryButton
                          type="button"
                          iconLeft="delete"
                          onClick={() => setFormToDelete(form)}
                          className="text-xs min-h-[44px] px-3.5 text-on-error-container hover:bg-error-container/40"
                        >
                          Excluir
                        </SecondaryButton>
                      </>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* Seção 2: Membros Confirmados & Previsão por Organização */}
      <section className="space-y-3 pt-2" aria-label="Membros Confirmados">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-on-surface">
              Membros confirmados ({filteredResponses.length})
            </h2>
            <p className="text-xs text-on-surface-variant">
              Lista atualizada com os participantes que confirmaram presença pelo formulário.
            </p>
          </div>
        </div>

        {/* Barra de Busca e Filtros */}
        <Card className="p-3.5 border border-outline-variant/30 bg-surface space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            <Input
              placeholder="Buscar por nome, unidade ou chamado..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              iconLeft={<MaterialSymbol name="search" size={18} />}
            />
            <Select
              value={filterFormId}
              onChange={(e) => setFilterFormId(e.target.value)}
              options={[
                { value: 'all', label: 'Todos os formulários' },
                ...forms.map((f) => ({ value: f.id, label: f.title })),
              ]}
            />
            <Select
              value={filterSessionId}
              onChange={(e) => setFilterSessionId(e.target.value)}
              options={[
                { value: 'all', label: 'Todas as sessões' },
                ...sessions.map((s) => ({ value: s.id, label: s.title })),
              ]}
            />
            <Select
              value={filterUnit}
              onChange={(e) => setFilterUnit(e.target.value)}
              options={[
                { value: 'all', label: 'Todas as unidades' },
                ...availableUnitsInResponses.map((u) => ({ value: u, label: u })),
              ]}
            />
            <Select
              value={filterOrganization}
              onChange={(e) => setFilterOrganization(e.target.value)}
              options={[
                { value: 'all', label: 'Todas as organizações' },
                ...organizationSummary.map((o) => ({
                  value: o.label,
                  label: `${o.label} (${o.count})`,
                })),
              ]}
            />
            <Select
              value={filterCallingCategory}
              onChange={(e) =>
                setFilterCallingCategory(
                  e.target.value as 'all' | ConferenceCallingCategory | 'sem_chamado'
                )
              }
              options={[
                { value: 'all', label: 'Todos os chamados' },
                ...callingCategorySummary.map((c) => ({
                  value: c.value,
                  label: `${c.label} (${c.count})`,
                })),
              ]}
            />
          </div>
        </Card>

        {/* Previsão por Organização */}
        <Card className="p-4 border border-outline-variant/30 bg-surface space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-full bg-info-container text-on-info-container flex items-center justify-center shrink-0">
                <MaterialSymbol name="groups" size={16} />
              </span>
              <div>
                <h3 className="text-sm font-bold text-on-surface">
                  Previsão por Organização
                </h3>
                <p className="text-xs text-on-surface-variant">
                  Toque em uma organização para filtrar a lista de participantes abaixo.
                </p>
              </div>
            </div>

            {filterOrganization !== 'all' && (
              <button
                type="button"
                onClick={() => setFilterOrganization('all')}
                className="inline-flex items-center gap-1 min-h-[36px] px-3 rounded-full bg-surface-container-low text-xs font-semibold text-primary hover:bg-info-container transition-colors cursor-pointer"
              >
                <MaterialSymbol name="filter_alt_off" size={14} />
                <span>Mostrar todas ({baseFilteredResponses.length})</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
            {organizationSummary.map((item) => {
              const isSelected = filterOrganization === item.label;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() =>
                    setFilterOrganization((prev) => (prev === item.label ? 'all' : item.label))
                  }
                  aria-pressed={isSelected}
                  className={cn(
                    'min-h-[52px] px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer flex items-center justify-between gap-2',
                    isSelected
                      ? 'bg-primary text-on-primary border-primary shadow-sm'
                      : 'bg-surface-container-low text-on-surface border-outline-variant/40 hover:bg-surface-container'
                  )}
                >
                  <span className="text-xs font-semibold leading-tight line-clamp-2">
                    {item.label}
                  </span>
                  <span
                    className={cn(
                      'text-sm font-extrabold tabular-nums shrink-0 px-2 py-0.5 rounded-full',
                      isSelected
                        ? 'bg-on-primary/20 text-on-primary'
                        : 'bg-surface text-primary'
                    )}
                  >
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>
        </Card>

        {/* Chamados por Organização / Liderança */}
        <Card className="p-4 border border-outline-variant/30 bg-surface space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-full bg-info-container text-on-info-container flex items-center justify-center shrink-0">
                <MaterialSymbol name="badge" size={16} />
              </span>
              <div>
                <h3 className="text-sm font-bold text-on-surface">
                  Chamados por Organização
                </h3>
                <p className="text-xs text-on-surface-variant">
                  Separe os confirmados pelo chamado atual na Estaca ou na Unidade.
                </p>
              </div>
            </div>

            {filterCallingCategory !== 'all' && (
              <button
                type="button"
                onClick={() => setFilterCallingCategory('all')}
                className="inline-flex items-center gap-1 min-h-[36px] px-3 rounded-full bg-surface-container-low text-xs font-semibold text-primary hover:bg-info-container transition-colors cursor-pointer"
              >
                <MaterialSymbol name="filter_alt_off" size={14} />
                <span>Todos os chamados</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
            {callingCategorySummary.map((item) => {
              const isSelected = filterCallingCategory === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  onClick={() =>
                    setFilterCallingCategory((prev) =>
                      prev === item.value ? 'all' : item.value
                    )
                  }
                  aria-pressed={isSelected}
                  className={cn(
                    'min-h-[52px] px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer flex items-center justify-between gap-2',
                    isSelected
                      ? 'bg-primary text-on-primary border-primary shadow-sm'
                      : 'bg-surface-container-low text-on-surface border-outline-variant/40 hover:bg-surface-container'
                  )}
                >
                  <span className="text-xs font-semibold leading-tight line-clamp-2">
                    {item.label}
                  </span>
                  <span
                    className={cn(
                      'text-sm font-extrabold tabular-nums shrink-0 px-2 py-0.5 rounded-full',
                      isSelected
                        ? 'bg-on-primary/20 text-on-primary'
                        : 'bg-surface text-primary'
                    )}
                  >
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>
        </Card>

        {filteredResponses.length === 0 ? (
          <Card className="p-6 sm:p-8 border border-outline-variant/30 bg-surface text-center">
            <EmptyState
              icon="how_to_reg"
              title="Nenhuma confirmação registrada"
              description="Assim que os membros preencherem o formulário pelo link público, os nomes, unidades, organizações e sessões escolhidas aparecerão aqui."
            />
          </Card>
        ) : (
          <div className="space-y-2.5" id="lista-membros-confirmados">
            {filteredResponses.map((resp) => {
              const sourceForm = formMap.get(resp.formId);
              const customEntries = sourceForm
                ? sourceForm.fields
                    .filter((f) => !f.systemRole && resp.answers[f.id] !== undefined)
                    .map((f) => ({
                      label: f.label,
                      value: Array.isArray(resp.answers[f.id])
                        ? (resp.answers[f.id] as string[]).join(', ')
                        : String(resp.answers[f.id]),
                    }))
                : [];
              const birthDateDisplay = formatBirthDateBR(resp.birthDateIso);
              const memberCallings = responseCallingsMap.get(resp.id) || [];

              return (
                <Card
                  key={resp.id}
                  className="p-4 border border-outline-variant/30 bg-surface flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1.5 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-sm sm:text-base text-on-surface">
                        {resp.memberName}
                      </span>
                      {resp.unitName && (
                        <StatusChip size="sm" variant="info" label={resp.unitName} />
                      )}
                      {resp.organization && (
                        <StatusChip size="sm" variant="neutral" label={resp.organization} />
                      )}
                    </div>

                    {memberCallings.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-medium text-on-surface-variant">
                          Chamado atual:
                        </span>
                        {memberCallings.map((calling) => (
                          <span
                            key={calling.id}
                            className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full bg-info-container text-on-info-container"
                          >
                            <MaterialSymbol name="badge" size={13} />
                            <span>{calling.displayLabel}</span>
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Sessões confirmadas */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-medium text-on-surface-variant">
                        Sessões:
                      </span>
                      {resp.selectedSessionIds.map((sid) => (
                        <span
                          key={sid}
                          className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full bg-success-container text-on-success-container"
                        >
                          <MaterialSymbol name="check" size={13} />
                          <span>{sessionMap.get(sid) || 'Sessão'}</span>
                        </span>
                      ))}
                    </div>

                    {customEntries.length > 0 && (
                      <div className="pt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-on-surface-variant">
                        {customEntries.map((item, idx) => (
                          <span key={idx}>
                            <strong className="font-semibold text-on-surface">{item.label}:</strong>{' '}
                            {item.value}
                          </span>
                        ))}
                      </div>
                    )}

                    <p className="text-xs text-on-surface-variant">
                      {birthDateDisplay ? `Nascimento: ${birthDateDisplay} · ` : ''}
                      Confirmado em {formatDateTimeBR(resp.submittedAt)}
                    </p>
                  </div>

                  {canManage && (
                    <button
                      type="button"
                      onClick={() => setResponseToDelete(resp)}
                      className="w-11 h-11 rounded-full inline-flex items-center justify-center text-on-surface-variant hover:text-on-error-container hover:bg-error-container/50 transition-colors self-end sm:self-center shrink-0 cursor-pointer"
                      aria-label={`Remover confirmação de ${resp.memberName}`}
                      title="Remover confirmação"
                    >
                      <MaterialSymbol name="delete" size={18} />
                    </button>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </section>

      <ConferenceFormBuilderSheet
        isOpen={builderOpen}
        onClose={() => setBuilderOpen(false)}
        stakeId={stakeId}
        conferenceId={conferenceId}
        conferenceTitle={conference.title}
        sessions={sessions}
        unitNames={unitNames}
        editingForm={editingForm}
        onSave={handleSaveForm}
      />

      <ConfirmDialog
        isOpen={formToDelete !== null}
        title="Excluir formulário?"
        description={`O link público de "${formToDelete?.title || ''}" deixará de funcionar e as confirmações vinculadas a ele serão removidas.`}
        confirmText="Sim, excluir"
        cancelText="Cancelar"
        isDestructive
        onConfirm={handleConfirmDeleteForm}
        onCancel={() => setFormToDelete(null)}
      />

      <ConfirmDialog
        isOpen={responseToDelete !== null}
        title="Remover confirmação?"
        description={`Deseja remover a confirmação de presença de "${responseToDelete?.memberName || ''}"?`}
        confirmText="Remover"
        cancelText="Cancelar"
        isDestructive
        onConfirm={handleConfirmDeleteResponse}
        onCancel={() => setResponseToDelete(null)}
      />
    </div>
  );
}
