'use client';

import React, { useEffect, useState, useMemo, use } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  BackButton,
  Card,
  PrimaryButton,
  SecondaryButton,
  MaterialSymbol,
  IconBadge,
  Input,
  Select,
  ConfirmDialog,
  toast,
} from '@/components/design-system';
import { AppDialog } from '@/components/design-system/modals/AppDialog';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { useAuth } from '@/components/auth-provider';
import {
  getStakeConferenceDetail,
  updateStakeConference,
  deleteStakeConference,
  createStakeConferenceSession,
  canManageStakeConference,
  getStakeConferenceAttendanceOverview,
} from '@/lib/services/stake-conferences';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import type { StakeConference, StakeConferenceSession, StakeConferenceSessionType } from '@/lib/types';

export default function StakeConferenceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const router = useRouter();
  const resolvedParams = use(params);
  const conferenceId = resolvedParams.id;

  const { stake } = useStakeScope();
  const { user } = useAuth();
  const stakeId = stake?.id || 's1';

  const [mounted, setMounted] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  // Modais de Edição e Adição
  const [editConfModalOpen, setEditConfModalOpen] = useState(false);
  const [addSessionModalOpen, setAddSessionModalOpen] = useState(false);
  const [confirmDeleteConfOpen, setConfirmDeleteConfOpen] = useState(false);

  // Estados de Edição da Conferência
  const [editTitle, setEditTitle] = useState('');
  const [editTheme, setEditTheme] = useState('');
  const [editScripture, setEditScripture] = useState('');
  const [editAuthority, setEditAuthority] = useState('');
  const [editAuthorityRole, setEditAuthorityRole] = useState('Setenta de Área');

  // Estados de Criação de Sessão
  const [newSessionTitle, setNewSessionTitle] = useState('');
  const [newSessionType, setNewSessionType] = useState<StakeConferenceSessionType>('general_session');
  const [newSessionDate, setNewSessionDate] = useState('');
  const [newSessionTime, setNewSessionTime] = useState('10:00');
  const [newSessionLocation, setNewSessionLocation] = useState('Capela da Sede da Estaca');
  const [newSessionConducting, setNewSessionConducting] = useState('');
  const [newSessionDateBR, setNewSessionDateBR] = useState('');

  // Funções utilitárias para formato de data brasileiro (DD/MM/AAAA)
  const toBrazilianDate = (isoDate: string): string => {
    if (!isoDate) return '';
    const parts = isoDate.split('-');
    if (parts.length === 3) {
      const [y, m, d] = parts;
      return `${d}/${m}/${y}`;
    }
    return isoDate;
  };

  const fromBrazilianDate = (brDate: string): string => {
    if (!brDate) return '';
    const clean = brDate.trim().replace(/[-.]/g, '/');
    const parts = clean.split('/');
    if (parts.length === 3) {
      const [d, m, y] = parts;
      if (y.length === 4 && m.length <= 2 && d.length <= 2) {
        return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
      }
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(brDate.trim())) {
      return brDate.trim();
    }
    return brDate;
  };

  useEffect(() => {
    setMounted(true);
  }, []);

  const canManage = mounted ? canManageStakeConference(user) : true;

  const detail = useMemo(() => {
    void refreshKey;
    if (!mounted || !conferenceId) return null;
    return getStakeConferenceDetail(conferenceId);
  }, [mounted, conferenceId, refreshKey]);

  const attendanceOverview = useMemo(() => {
    void refreshKey;
    if (!mounted || !conferenceId) return null;
    return getStakeConferenceAttendanceOverview(conferenceId);
  }, [mounted, conferenceId, refreshKey]);

  const conference = detail?.conference;
  const sessions = detail?.sessions || [];
  const assignments = detail?.assignments || [];
  const transmissions = detail?.transmissions || [];

  const openEditModal = () => {
    if (!conference) return;
    setEditTitle(conference.title || '');
    setEditTheme(conference.theme || '');
    setEditScripture(conference.scripture || '');
    setEditAuthority(conference.presidingAuthority || '');
    setEditAuthorityRole(conference.presidingAuthorityRole || 'Setenta de Área');
    setEditConfModalOpen(true);
  };

  const handleSaveConference = () => {
    if (!conference) return;
    try {
      updateStakeConference({
        ...conference,
        title: editTitle.trim() || conference.title,
        theme: editTheme.trim(),
        scripture: editScripture.trim(),
        presidingAuthority: editAuthority.trim(),
        presidingAuthorityRole: editAuthorityRole.trim(),
      });
      toast.success('Informações da conferência atualizadas com sucesso!');
      setEditConfModalOpen(false);
      setRefreshKey((k) => k + 1);
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao atualizar conferência.');
    }
  };

  const handleDeleteConference = () => {
    if (!conferenceId) return;
    try {
      deleteStakeConference(conferenceId);
      toast.success('Conferência excluída com sucesso.');
      router.push('/estaca/sumo/conferencias');
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao excluir conferência.');
    }
  };

  const openAddSessionModal = () => {
    // Sugere a data base do mês da conferência
    const year = conference?.year || new Date().getFullYear();
    const month = String(conference?.month || 11).padStart(2, '0');
    const defaultIso = `${year}-${month}-15`;
    setNewSessionTitle('Sessão Geral');
    setNewSessionType('general_session');
    setNewSessionDate(defaultIso);
    setNewSessionDateBR(`15/${month}/${year}`);
    setNewSessionTime('10:00');
    setNewSessionLocation('Capela da Sede da Estaca');
    setNewSessionConducting('');
    setAddSessionModalOpen(true);
  };

  const handleCreateSession = () => {
    if (!conferenceId || !newSessionTitle.trim() || !newSessionDate) {
      toast.error('Informe o título e a data da sessão.');
      return;
    }
    try {
      createStakeConferenceSession(conferenceId, {
        title: newSessionTitle.trim(),
        type: newSessionType,
        date: newSessionDate,
        startTime: newSessionTime,
        location: newSessionLocation,
        conductingLeader: newSessionConducting.trim(),
        presidingAuthority: conference?.presidingAuthority,
        presidingAuthorityRole: conference?.presidingAuthorityRole,
      });
      toast.success('Sessão adicionada com sucesso!');
      setAddSessionModalOpen(false);
      setRefreshKey((k) => k + 1);
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao adicionar sessão.');
    }
  };

  if (!mounted || !conference) {
    return (
      <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
        <div className="pt-1">
          <BackButton href="/estaca/sumo/conferencias" />
        </div>
        <Card className="p-8 text-center text-on-surface-variant text-sm">
          Carregando informações da conferência...
        </Card>
      </div>
    );
  }

  const getSessionTypeBadge = (type: StakeConferenceSessionType) => {
    switch (type) {
      case 'opening_event':
        return {
          label: 'Atividade de Abertura',
          className: 'bg-purple-100 text-purple-900 border-purple-200',
        };
      case 'leadership_session':
        return {
          label: 'Liderança',
          className: 'bg-primary/10 text-primary border-primary/20',
        };
      case 'adult_session':
        return {
          label: 'Adultos',
          className: 'bg-management/10 text-management border-management/20',
        };
      case 'general_session':
        return {
          label: 'Sessão Geral',
          className: 'bg-success-container/70 text-success-deep border-success-container',
        };
      default:
        return {
          label: 'Sessão Especial',
          className: 'bg-surface-container-high text-on-surface border-outline-variant/30',
        };
    }
  };

  const transmissionUnitsCount = transmissions.filter((t) => t.isTransmission).length;

  return (
    <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
      {/* Botão Voltar */}
      <div className="pt-1">
        <BackButton href="/estaca/sumo/conferencias" />
      </div>

      {/* Topo com Título e Botão de Edição */}
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-outline-variant/20">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-on-surface tracking-tight">
            {conference.title}
          </h1>
        </div>

        {canManage && (
          <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
            <SecondaryButton
              type="button"
              onClick={openEditModal}
              iconLeft="edit"
              className="text-xs sm:text-sm font-semibold"
            >
              Editar conferência
            </SecondaryButton>
          </div>
        )}
      </header>

      {/* Card 1: Tema, Escritura e Autoridade Presidente */}
      <section aria-label="Informações Principais">
        <Card className="p-5 sm:p-6 bg-surface border border-outline-variant/30 space-y-4">
          <div className="space-y-1.5">
            <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
              Tema da Conferência
            </span>
            {conference.theme ? (
              <p className="text-lg sm:text-xl font-extrabold text-on-surface">
                &ldquo;{conference.theme}&rdquo;
              </p>
            ) : (
              <p className="text-sm text-on-surface-variant italic">
                Nenhum tema cadastrado para esta conferência.
              </p>
            )}

            {conference.scripture && (
              <p className="text-xs sm:text-sm font-bold text-management flex items-center gap-1.5 pt-0.5">
                <MaterialSymbol name="menu_book" size={17} />
                <span>{conference.scripture}</span>
              </p>
            )}
          </div>

          <div className="pt-3 border-t border-outline-variant/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="space-y-0.5">
              <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant block">
                Autoridade Presidente
              </span>
              <p className="text-sm sm:text-base font-bold text-on-surface">
                {conference.presidingAuthority || 'Presidente da Estaca'}
              </p>
              {conference.presidingAuthorityRole && (
                <p className="text-xs font-semibold text-management">
                  {conference.presidingAuthorityRole}
                </p>
              )}
            </div>
          </div>
        </Card>
      </section>

      {/* Cards de Acesso Rápido: Frequência e Responsabilidades */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
        {/* Card: Frequência das Sessões */}
        <Link
          href={`/estaca/sumo/conferencias/${conferenceId}/frequencia`}
          className="block group no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-management rounded-2xl"
        >
          <Card className="p-4 sm:p-5 border border-outline-variant/30 bg-surface hover:border-management/40 hover:bg-surface-container-lowest/80 transition-all shadow-xs hover:shadow-sm cursor-pointer h-full flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <IconBadge icon="fact_check" variant="management" size="md" />
                <div>
                  <h3 className="font-bold text-base sm:text-lg text-on-surface group-hover:text-management transition-colors">
                    Frequência das Sessões
                  </h3>
                  <p className="text-xs text-on-surface-variant">
                    Contagem numérica e adesivos coloridos
                  </p>
                </div>
              </div>
              <MaterialSymbol
                name="chevron_right"
                size={22}
                className="text-on-surface-variant/60 group-hover:text-management group-hover:translate-x-0.5 transition-all"
              />
            </div>

            <div className="pt-2 border-t border-outline-variant/15 flex items-center justify-between text-xs font-semibold text-on-surface-variant">
              <span>Total registrado:</span>
              <span className="font-extrabold text-sm text-management tabular-nums">
                {attendanceOverview?.total || 0} pessoas
              </span>
            </div>
          </Card>
        </Link>

        {/* Card: Responsabilidades e Designações */}
        <Link
          href={`/estaca/sumo/conferencias/${conferenceId}/responsabilidades`}
          className="block group no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-management rounded-2xl"
        >
          <Card className="p-4 sm:p-5 border border-outline-variant/30 bg-surface hover:border-management/40 hover:bg-surface-container-lowest/80 transition-all shadow-xs hover:shadow-sm cursor-pointer h-full flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <IconBadge icon="assignment_ind" variant="primary" size="md" />
                <div>
                  <h3 className="font-bold text-base sm:text-lg text-on-surface group-hover:text-primary transition-colors">
                    Responsabilidades
                  </h3>
                  <p className="text-xs text-on-surface-variant">
                    Sumo Conselho e transmissão
                  </p>
                </div>
              </div>
              <MaterialSymbol
                name="chevron_right"
                size={22}
                className="text-on-surface-variant/60 group-hover:text-primary group-hover:translate-x-0.5 transition-all"
              />
            </div>

            <div className="pt-2 border-t border-outline-variant/15 flex items-center justify-between text-xs font-semibold text-on-surface-variant">
              <span>Designações ativas:</span>
              <span className="font-extrabold text-sm text-primary tabular-nums">
                {assignments.length} {assignments.length === 1 ? 'função' : 'funções'}
                {transmissionUnitsCount > 0 ? ` · ${transmissionUnitsCount} capela(s)` : ''}
              </span>
            </div>
          </Card>
        </Link>
      </section>

      {/* Seção: Sessões da Conferência */}
      <section className="space-y-3 pt-2">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-on-surface tracking-tight">
              Sessões e Programação
            </h2>
            <p className="text-xs text-on-surface-variant">
              Clique em uma sessão para acessar sua ata interativa, oradores e hinos.
            </p>
          </div>

          {canManage && (
            <PrimaryButton
              type="button"
              onClick={openAddSessionModal}
              iconLeft="add"
              className="text-xs sm:text-sm font-semibold shrink-0"
            >
              Nova sessão
            </PrimaryButton>
          )}
        </div>

        {sessions.length === 0 ? (
          <Card className="p-8 text-center space-y-3 border-dashed border-outline-variant/40">
            <IconBadge icon="calendar_month" variant="neutral" size="lg" className="mx-auto" />
            <div className="space-y-1">
              <p className="font-bold text-on-surface">Nenhuma sessão cadastrada</p>
              <p className="text-xs text-on-surface-variant max-w-sm mx-auto">
                Adicione sessões para organizar os oradores, hinos e registrar as atas das reuniões.
              </p>
            </div>
            {canManage && (
              <PrimaryButton type="button" onClick={openAddSessionModal} iconLeft="add">
                Adicionar Primeira Sessão
              </PrimaryButton>
            )}
          </Card>
        ) : (
          <div className="grid gap-3">
            {sessions.map((sess) => {
              const badge = getSessionTypeBadge(sess.type);
              const sessOverview = attendanceOverview?.sessions.find((s) => s.session.id === sess.id);
              const sessTotal = sessOverview?.total || 0;
              let formattedDate = sess.date;
              try {
                const parsed = parseISO(sess.date);
                formattedDate = format(parsed, "EEEE, dd 'de' MMMM", { locale: ptBR });
                formattedDate = formattedDate.charAt(0).toUpperCase() + formattedDate.slice(1);
              } catch {
                // Fallback
              }

              return (
                <Link
                  key={sess.id}
                  href={`/estaca/sumo/conferencias/${conferenceId}/sessao/${sess.id}`}
                  className="block group no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-management rounded-2xl"
                >
                  <Card className="p-4 sm:p-5 border border-outline-variant/30 bg-surface hover:border-management/40 hover:bg-surface-container-lowest/80 transition-all shadow-xs hover:shadow-sm cursor-pointer space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={cn('px-2.5 py-0.5 rounded-full text-[11px] font-bold border', badge.className)}>
                            {badge.label}
                          </span>
                          <span className="text-xs font-semibold text-on-surface-variant">
                            {formattedDate} {sess.startTime ? `· ${sess.startTime}` : ''}
                          </span>
                          {sessTotal > 0 && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-success-container/70 text-success-deep border border-success-container">
                              <MaterialSymbol name="groups" size={13} />
                              <span>{sessTotal} presentes</span>
                            </span>
                          )}
                        </div>

                        <h3 className="text-base sm:text-lg font-bold text-on-surface group-hover:text-management transition-colors">
                          {sess.title}
                        </h3>
                      </div>

                      <div className="shrink-0 text-on-surface-variant/60 group-hover:text-management group-hover:translate-x-0.5 transition-all">
                        <MaterialSymbol name="chevron_right" size={24} />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-on-surface-variant pt-1 border-t border-outline-variant/15">
                      {sess.location && (
                        <span className="flex items-center gap-1">
                          <MaterialSymbol name="location_on" size={15} />
                          <span>{sess.location}</span>
                        </span>
                      )}

                      {sess.conductingLeader && (
                        <span className="flex items-center gap-1">
                          <MaterialSymbol name="record_voice_over" size={15} />
                          <span>Dirigente: {sess.conductingLeader}</span>
                        </span>
                      )}

                      {sess.minuteNotes && (
                        <span className="flex items-center gap-1 font-semibold text-success-deep">
                          <MaterialSymbol name="description" size={15} />
                          <span>Ata registrada</span>
                        </span>
                      )}

                      {sess.hymns && sess.hymns.length > 0 && (
                        <span className="flex items-center gap-1">
                          <MaterialSymbol name="music_note" size={15} />
                          <span>{sess.hymns.length} hinos/músicas</span>
                        </span>
                      )}
                    </div>
                  </Card>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* DIÁLOGO: EDITAR INFORMAÇÕES GERAIS DA CONFERÊNCIA */}
      <AppDialog
        isOpen={editConfModalOpen}
        onClose={() => setEditConfModalOpen(false)}
        title="Editar Informações da Conferência"
        className="max-w-md"
      >
        <div className="space-y-4 pt-2">
          <Input
            label="Título da Conferência"
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
          />

          <Input
            label="Tema Principal"
            placeholder="Ex: Prosseguir com Firmeza em Cristo"
            value={editTheme}
            onChange={(e) => setEditTheme(e.target.value)}
          />

          <Input
            label="Escritura de Referência"
            placeholder="Ex: 2 Néfi 31:20"
            value={editScripture}
            onChange={(e) => setEditScripture(e.target.value)}
          />

          <Input
            label="Autoridade Presidente"
            placeholder="Ex: Élder Carlos A. Godoy"
            value={editAuthority}
            onChange={(e) => setEditAuthority(e.target.value)}
          />

          <Select
            label="Chamado"
            value={editAuthorityRole}
            onChange={(e) => setEditAuthorityRole(e.target.value)}
            options={[
              { value: 'Presidente da Estaca', label: 'Presidente da Estaca' },
              { value: 'Setenta de Área', label: 'Setenta de Área' },
              { value: 'Autoridade Geral', label: 'Autoridade Geral' },
              { value: 'Conselheiro da Presidência da Estaca', label: 'Conselheiro da Presidência da Estaca' },
              { value: 'Líder Designado', label: 'Líder Designado' },
            ]}
          />

          <div className="flex items-center justify-between pt-3 border-t border-outline-variant/20">
            <button
              type="button"
              onClick={() => {
                setEditConfModalOpen(false);
                setConfirmDeleteConfOpen(true);
              }}
              className="text-xs font-bold text-error hover:underline cursor-pointer"
            >
              Excluir conferência
            </button>

            <div className="flex items-center gap-2">
              <SecondaryButton type="button" onClick={() => setEditConfModalOpen(false)}>
                Cancelar
              </SecondaryButton>
              <PrimaryButton type="button" onClick={handleSaveConference}>
                Salvar Alterações
              </PrimaryButton>
            </div>
          </div>
        </div>
      </AppDialog>

      {/* DIÁLOGO: ADICIONAR NOVA SESSÃO */}
      <AppDialog
        isOpen={addSessionModalOpen}
        onClose={() => setAddSessionModalOpen(false)}
        title="Adicionar Sessão à Conferência"
        className="max-w-md"
      >
        <div className="space-y-4 pt-2">
          <Input
            label="Nome da Sessão"
            placeholder="Ex: Sessão Geral, Sessão para Jovens"
            value={newSessionTitle}
            onChange={(e) => setNewSessionTitle(e.target.value)}
          />

          <Select
            label="Tipo de Sessão"
            value={newSessionType}
            onChange={(e) => {
              const type = e.target.value as StakeConferenceSessionType;
              setNewSessionType(type);
              if (!newSessionTitle || newSessionTitle === 'Sessão Geral' || newSessionTitle === 'Atividade de Abertura') {
                if (type === 'opening_event') setNewSessionTitle('Atividade de Abertura');
                else if (type === 'general_session') setNewSessionTitle('Sessão Geral');
                else if (type === 'adult_session') setNewSessionTitle('Sessão para Adultos');
                else if (type === 'leadership_session') setNewSessionTitle('Sessão de Liderança');
                else if (type === 'youth_session') setNewSessionTitle('Sessão dos Jovens');
              }
            }}
            options={[
              { value: 'general_session', label: 'Sessão Geral (Domingo)' },
              { value: 'adult_session', label: 'Sessão para Adultos (Sábado)' },
              { value: 'leadership_session', label: 'Sessão de Liderança (Sábado)' },
              { value: 'youth_session', label: 'Sessão dos Jovens (Sábado manhã)' },
              { value: 'opening_event', label: 'Atividade de Abertura (Sexta)' },
              { value: 'custom', label: 'Outra / Sessão Personalizada' },
            ]}
          />

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Data (DD/MM/AAAA)"
              placeholder="DD/MM/AAAA"
              value={newSessionDateBR}
              onChange={(e) => {
                const val = e.target.value;
                setNewSessionDateBR(val);
                setNewSessionDate(fromBrazilianDate(val));
              }}
            />

            <Input
              label="Horário de Início"
              type="time"
              value={newSessionTime}
              onChange={(e) => setNewSessionTime(e.target.value)}
            />
          </div>

          <Input
            label="Local da Reunião"
            value={newSessionLocation}
            onChange={(e) => setNewSessionLocation(e.target.value)}
          />

          <Input
            label="Líder Dirigente"
            placeholder="Ex: Presidente da Estaca ou Conselheiro"
            value={newSessionConducting}
            onChange={(e) => setNewSessionConducting(e.target.value)}
          />

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-outline-variant/20">
            <SecondaryButton type="button" onClick={() => setAddSessionModalOpen(false)}>
              Cancelar
            </SecondaryButton>
            <PrimaryButton type="button" onClick={handleCreateSession}>
              Adicionar Sessão
            </PrimaryButton>
          </div>
        </div>
      </AppDialog>

      {/* CONFIRMAÇÃO DE EXCLUSÃO DA CONFERÊNCIA */}
      <ConfirmDialog
        isOpen={confirmDeleteConfOpen}
        onCancel={() => setConfirmDeleteConfOpen(false)}
        onConfirm={handleDeleteConference}
        title="Excluir Conferência da Estaca"
        description="Tem certeza de que deseja excluir esta conferência? Todas as sessões, atas e contagens associadas serão removidas permanentemente."
        confirmText="Sim, excluir"
        cancelText="Voltar"
        isDestructive={true}
      />
    </div>
  );
}
