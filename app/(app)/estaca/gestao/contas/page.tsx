"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import {
  Card,
  FilterChip,
  Input,
  InsightCard,
  MaterialSymbol,
  PrimaryButton,
  SecondaryButton,
  ConfirmDialog,
  BackButton,
  StatusChip,
  toast,
} from "@/components/design-system";
import { useSafeAuth } from "@/components/auth-provider";
import { GestaoModuleGuard } from "@/components/stake/management/gestao-module-guard";
import { useDbSubscribe } from "@/lib/hooks/useDbSubscribe";
import { db } from "@/lib/storage";
import { copyToClipboard } from "@/lib/utils";
import { matchesNormalizedSearch } from "@/lib/utils/member-search";
import {
  listVisibleLeaderAccounts,
  formatInviteCopyMessage,
  deleteGeneratedInvite,
  regenerateAccountInvite,
} from "@/lib/services/account-management";
import { canEditStakeModuleCard } from "@/lib/services/account-permissions";
import { CONTAGEM_STAKE_ID } from "@/lib/services/stakes";
import { isSupabaseBackendEnabled } from "@/lib/supabase/config";
import { Unit, UserAccount, UserInvite } from "@/lib/types";

type StatusFilter = "all" | "active" | "pending" | "inactive";

export default function GerenciamentoContasPage() {
  const { user } = useSafeAuth();
  const dbTick = useDbSubscribe();
  const stakeId = user?.stakeId || CONTAGEM_STAKE_ID;
  const canEdit = !user || canEditStakeModuleCard(user, "gestao", "gerenciamento_contas", stakeId);

  const [accounts, setAccounts] = useState<UserAccount[]>([]);
  const [invites, setInvites] = useState<UserInvite[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [inviteToDelete, setInviteToDelete] = useState<{
    inviteId: string;
    accountId: string;
    memberName: string;
  } | null>(null);

  const loadData = React.useCallback(() => {
    setAccounts(listVisibleLeaderAccounts());
    setInvites(db.getUserInvites());
    setUnits(db.getUnitsByStake(stakeId));
  }, [stakeId]);

  const unitMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const u of units) {
      map.set(u.id, u.name);
    }
    return map;
  }, [units]);

  useEffect(() => {
    void dbTick;
    loadData();
  }, [dbTick, loadData]);

  const latestInviteByAccount = useMemo(() => {
    const map = new Map<string, UserInvite>();
    for (const invite of invites) {
      const existing = map.get(invite.accountId);
      if (!existing || new Date(invite.createdAt) > new Date(existing.createdAt)) {
        map.set(invite.accountId, invite);
      }
    }
    return map;
  }, [invites]);

  const counts = useMemo(() => {
    let active = 0;
    let pending = 0;
    let inactive = 0;
    for (const acc of accounts) {
      if (acc.status === "active") active++;
      else if (acc.status === "pending") pending++;
      else inactive++;
    }
    return { total: accounts.length, active, pending, inactive };
  }, [accounts]);

  const filteredAccounts = useMemo(() => {
    return accounts.filter((acc) => {
      if (statusFilter !== "all" && acc.status !== statusFilter) return false;
      if (!searchQuery.trim()) return true;
      return (
        matchesNormalizedSearch(acc.memberName, searchQuery) ||
        matchesNormalizedSearch(acc.username, searchQuery) ||
        matchesNormalizedSearch(acc.callingTitle, searchQuery) ||
        matchesNormalizedSearch(acc.memberUnitName, searchQuery) ||
        matchesNormalizedSearch(acc.unitId ? unitMap.get(acc.unitId) || "" : "", searchQuery)
      );
    });
  }, [accounts, statusFilter, searchQuery, unitMap]);

  const handleCopyInvite = async (invite: UserInvite) => {
    try {
      const message = formatInviteCopyMessage(invite.token, invite.expiresAt);
      const success = await copyToClipboard(message);
      if (success) {
        toast.success("Mensagem do convite copiada com sucesso!");
      } else {
        toast.error("Não foi possível copiar o convite.");
      }
    } catch {
      toast.error("Erro ao copiar o convite.");
    }
  };

  const handleDeleteInvite = async () => {
    if (!inviteToDelete) return;
    try {
      if (isSupabaseBackendEnabled()) {
        const res = await fetch(`/api/accounts/${inviteToDelete.accountId}/invite`, {
          method: "DELETE",
        });
        const data = (await res.json().catch(() => ({}))) as { error?: string; accountDeleted?: boolean };
        if (!res.ok) {
          toast.error(data.error || "Não foi possível excluir o convite no servidor.");
          return;
        }
        if (data.accountDeleted) {
          db.deleteUserAccount(inviteToDelete.accountId);
        }
        db.deleteUserInvite(inviteToDelete.inviteId);
        toast.success("Convite excluído com sucesso!");
        loadData();
        return;
      }

      const success = deleteGeneratedInvite(inviteToDelete.inviteId);
      if (success) {
        toast.success("Convite excluído com sucesso!");
        loadData();
      } else {
        toast.error("Não foi possível encontrar o convite para exclusão.");
      }
    } catch {
      toast.error("Erro ao excluir o convite.");
    } finally {
      setInviteToDelete(null);
    }
  };

  const handleRegenerateInvite = async (accountId: string) => {
    try {
      if (isSupabaseBackendEnabled()) {
        const res = await fetch(`/api/accounts/${accountId}/invite`, {
          method: "POST",
        });
        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
          invite?: UserInvite;
        };
        if (!res.ok || !data.invite) {
          toast.error(data.error || "Erro ao gerar novo convite no servidor.");
          return;
        }
        db.saveUserInvite(data.invite);
        loadData();
        toast.success("Novo convite gerado com validade de 2 horas!");
        return;
      }

      regenerateAccountInvite(accountId);
      loadData();
      toast.success("Novo convite gerado com validade de 2 horas!");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erro ao gerar novo convite.";
      toast.error(msg);
    }
  };

  return (
    <GestaoModuleGuard
      cardId="gerenciamento_contas"
      requiredLevel="view"
      backHref="/estaca/gestao"
    >
      <div className="flex flex-col pb-8 gap-5 w-full max-w-5xl mx-auto">
        {/* Navegação e Cabeçalho */}
        <div className="space-y-3 pt-1">
          <BackButton href="/estaca/gestao" />
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h1
                className="text-2xl sm:text-3xl font-bold tracking-tight text-on-surface"
                id="title-gerenciamento-contas"
              >
                Gerenciamento de Contas
              </h1>
              <p className="text-sm sm:text-base text-on-surface-variant leading-relaxed mt-1">
                Crie convites de acesso, atualize chamados, configure permissões e auxilie líderes na recuperação de senha.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <StatusChip variant="success" size="sm" label={`${counts.active} ativas`} />
              <StatusChip variant="warning" size="sm" label={`${counts.pending} pendentes`} />
              <StatusChip variant="neutral" size="sm" label={`${counts.inactive} inativas`} />
            </div>
          </div>
        </div>

        {!canEdit && (
          <InsightCard
            intent="info"
            icon="visibility"
            title="Modo somente visualização"
            description="Você pode consultar contas e convites, mas apenas líderes com permissão de alteração podem criar, editar, configurar permissões ou revogar acessos."
          />
        )}

        {/* Grid com os 4 Cards Principais */}
        {canEdit && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* 1. Adicionar novo usuário */}
            <Link
              href="/estaca/gestao/contas/novo"
              className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-2xl group"
              id="card-adicionar-usuario"
            >
              <Card className="h-full p-5 border border-outline-variant/30 hover:bg-surface-container-low transition-all rounded-2xl flex flex-col shadow-sm">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <MaterialSymbol name="person_add" size={24} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-base sm:text-lg font-bold text-on-surface leading-snug">
                      Adicionar novo usuário
                    </h2>
                    <p className="text-xs sm:text-sm text-on-surface-variant mt-1 leading-relaxed">
                      Para novos líderes sem conta: selecione o membro, defina área e chamado e gere o convite de 2 horas.
                    </p>
                  </div>
                </div>
              </Card>
            </Link>

            {/* 2. Editar usuário existente */}
            <Link
              href="/estaca/gestao/contas/editar"
              className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-2xl group"
              id="card-editar-usuario"
            >
              <Card className="h-full p-5 border border-outline-variant/30 hover:bg-surface-container-low transition-all rounded-2xl flex flex-col shadow-sm">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <MaterialSymbol name="manage_accounts" size={24} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-base sm:text-lg font-bold text-on-surface leading-snug">
                      Editar usuário existente
                    </h2>
                    <p className="text-xs sm:text-sm text-on-surface-variant mt-1 leading-relaxed">
                      Para atualizar chamado, unidade, telefone, responsabilidades do Sumo Conselho ou desativar/reativar acessos.
                    </p>
                  </div>
                </div>
              </Card>
            </Link>

            {/* 3. Permissões de usuários */}
            <Link
              href="/estaca/gestao/contas/permissoes"
              className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-2xl group"
              id="card-permissoes-usuario"
            >
              <Card className="h-full p-5 border border-outline-variant/30 hover:bg-surface-container-low transition-all rounded-2xl flex flex-col shadow-sm">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <MaterialSymbol name="admin_panel_settings" size={24} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-base sm:text-lg font-bold text-on-surface leading-snug">
                      Permissões de usuários
                    </h2>
                    <p className="text-xs sm:text-sm text-on-surface-variant mt-1 leading-relaxed">
                      Defina o nível de acesso (Geral ou Restrito) aos cards de Conselho e Gestão para líderes da Estaca.
                    </p>
                  </div>
                </div>
              </Card>
            </Link>

            {/* 4. Recuperação de conta */}
            <Link
              href="/estaca/gestao/contas/recuperar"
              className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-2xl group"
              id="card-recuperacao-conta"
            >
              <Card className="h-full p-5 border border-outline-variant/30 hover:bg-surface-container-low transition-all rounded-2xl flex flex-col shadow-sm">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <MaterialSymbol name="lock_reset" size={24} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-base sm:text-lg font-bold text-on-surface leading-snug">
                      Recuperação de conta
                    </h2>
                    <p className="text-xs sm:text-sm text-on-surface-variant mt-1 leading-relaxed">
                      Quando um líder esquecer senha ou e-mail: gere um link temporário de 30 minutos para redefinição segura.
                    </p>
                  </div>
                </div>
              </Card>
            </Link>
          </div>
        )}

        {/* Lista de Contas e Convites Ativos */}
        <section className="space-y-4 pt-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-on-surface">
                Contas e Convites Gerados
              </h2>
              <p className="text-xs sm:text-sm text-on-surface-variant">
                Acompanhamento de convites emitidos e contas registradas ({counts.total})
              </p>
            </div>
            {canEdit && (
              <Link href="/estaca/gestao/contas/novo" className="self-start sm:self-auto">
                <PrimaryButton className="text-xs sm:text-sm min-h-[44px] px-4 inline-flex items-center gap-1.5">
                  <MaterialSymbol name="add" size={18} />
                  <span>Novo usuário</span>
                </PrimaryButton>
              </Link>
            )}
          </div>

          {accounts.length > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="w-full sm:max-w-xs">
                <Input
                  id="search-accounts"
                  type="search"
                  placeholder="Buscar por nome, usuário ou chamado..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  iconLeft={
                    <MaterialSymbol name="search" size={18} className="text-on-surface-variant" />
                  }
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar contas por status">
                <FilterChip
                  label={`Todas (${counts.total})`}
                  isSelected={statusFilter === "all"}
                  className="min-h-[44px]"
                  onClick={() => setStatusFilter("all")}
                />
                <FilterChip
                  label={`Ativas (${counts.active})`}
                  isSelected={statusFilter === "active"}
                  className="min-h-[44px]"
                  onClick={() => setStatusFilter("active")}
                />
                <FilterChip
                  label={`Pendentes (${counts.pending})`}
                  isSelected={statusFilter === "pending"}
                  className="min-h-[44px]"
                  onClick={() => setStatusFilter("pending")}
                />
                <FilterChip
                  label={`Inativas (${counts.inactive})`}
                  isSelected={statusFilter === "inactive"}
                  className="min-h-[44px]"
                  onClick={() => setStatusFilter("inactive")}
                />
              </div>
            </div>
          )}

          {accounts.length === 0 ? (
            <Card className="p-8 text-center border border-dashed border-outline-variant/50 rounded-2xl bg-surface-container-lowest">
              <div className="w-12 h-12 rounded-full bg-primary/10 text-primary mx-auto flex items-center justify-center mb-3">
                <MaterialSymbol name="group_add" size={26} />
              </div>
              <h3 className="font-semibold text-on-surface text-base">
                Nenhuma conta criada até o momento
              </h3>
              <p className="text-sm text-on-surface-variant max-w-md mx-auto mt-1 mb-4">
                Comece adicionando o primeiro usuário para gerar um convite exclusivo de ativação.
              </p>
              {canEdit && (
                <Link href="/estaca/gestao/contas/novo">
                  <PrimaryButton className="min-h-[44px]">
                    Adicionar primeiro usuário
                  </PrimaryButton>
                </Link>
              )}
            </Card>
          ) : filteredAccounts.length === 0 ? (
            <Card className="p-6 text-center border border-dashed border-outline-variant/50 rounded-2xl bg-surface-container-lowest space-y-2">
              <p className="text-sm font-medium text-on-surface">
                Nenhuma conta encontrada para o filtro atual.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setStatusFilter("all");
                }}
                className="text-xs font-semibold text-primary hover:underline min-h-[44px] px-3 cursor-pointer"
              >
                Limpar filtros
              </button>
            </Card>
          ) : (
            <div className="space-y-3">
              {filteredAccounts.map((acc) => {
                const invite = latestInviteByAccount.get(acc.id);
                const isPending = acc.status === "pending";
                const isActive = acc.status === "active";
                const isInviteExpired = Boolean(
                  invite &&
                    isPending &&
                    (invite.status === "Expirado" || new Date() > new Date(invite.expiresAt))
                );

                return (
                  <Card
                    key={acc.id}
                    className="p-4 sm:p-5 border border-outline-variant/30 rounded-2xl flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-sm"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-on-surface text-base">
                          {acc.memberName}
                        </span>
                        <span className="text-xs px-2 py-0.5 rounded-full font-mono bg-surface-container-high text-on-surface-variant">
                          {acc.username}
                        </span>
                        {isActive ? (
                          <StatusChip variant="success" label="Conta Ativa" />
                        ) : isPending && isInviteExpired ? (
                          <StatusChip variant="error" label="Convite Expirado" />
                        ) : isPending ? (
                          <StatusChip variant="warning" label="Convite Pendente" />
                        ) : (
                          <StatusChip variant="neutral" label="Inativo" />
                        )}
                        {acc.accessArea === "unidade" &&
                          acc.permissions?.unitAccessScope === "missionary_coordination" && (
                            <StatusChip variant="info" label="Só Coord. Missionária" />
                          )}
                      </div>

                      <div className="text-xs sm:text-sm text-on-surface-variant flex flex-wrap gap-x-4 gap-y-1">
                        <span>
                          <strong className="text-on-surface font-medium">Chamado:</strong>{" "}
                          {acc.callingTitle}
                        </span>
                        <span>
                          <strong className="text-on-surface font-medium">Área:</strong>{" "}
                          {acc.accessArea === "estaca"
                            ? "Estaca Contagem"
                            : (acc.unitId ? unitMap.get(acc.unitId) : undefined) ||
                              acc.memberUnitName ||
                              "Unidade"}
                        </span>
                        {acc.highCouncilDetails?.responsibleUnitName && (
                          <span className="inline-flex flex-wrap items-center gap-1.5">
                            <span>
                              <strong className="text-on-surface font-medium">Unidade Resp.:</strong>{" "}
                              {acc.highCouncilDetails.responsibleUnitName}
                            </span>
                            <StatusChip
                              size="sm"
                              variant={
                                acc.highCouncilDetails.assignmentType === "quorum_elderes"
                                  ? "info"
                                  : "neutral"
                              }
                              label={
                                acc.highCouncilDetails.assignmentType === "quorum_elderes"
                                  ? "Quórum de Élderes"
                                  : "Unidade (Ala/Ramo)"
                              }
                            />
                          </span>
                        )}
                      </div>

                      {invite && isPending && (
                        <p
                          className={`text-xs pt-0.5 ${
                            isInviteExpired
                              ? "text-on-error-container font-medium"
                              : "text-on-warning-container"
                          }`}
                        >
                          {isInviteExpired ? "Expirou em:" : "Expira em:"}{" "}
                          {new Date(invite.expiresAt).toLocaleDateString("pt-BR")} às{" "}
                          {new Date(invite.expiresAt).toLocaleTimeString("pt-BR", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                      )}
                    </div>

                    {canEdit && (
                      <div className="flex flex-wrap items-center gap-2 self-start lg:self-center shrink-0">
                        {isPending && (isInviteExpired || !invite || !invite.token) && (
                          <SecondaryButton
                            onClick={() => handleRegenerateInvite(acc.id)}
                            className="text-xs min-h-[44px] px-3 inline-flex items-center gap-1.5"
                          >
                            <MaterialSymbol name="refresh" size={16} />
                            <span>{isInviteExpired ? "Gerar novo convite" : "Gerar novo link"}</span>
                          </SecondaryButton>
                        )}
                        {invite && isPending && !isInviteExpired && Boolean(invite.token) && (
                          <SecondaryButton
                            onClick={() => handleCopyInvite(invite)}
                            className="text-xs min-h-[44px] px-3 inline-flex items-center gap-1.5"
                          >
                            <MaterialSymbol name="content_copy" size={16} />
                            <span>Copiar convite</span>
                          </SecondaryButton>
                        )}
                        {invite && isPending && !isInviteExpired && Boolean(invite.token) && (
                          <Link
                            href={`/convite/${invite.token}`}
                            target="_blank"
                            className="text-xs min-h-[44px] px-3 inline-flex items-center gap-1 text-primary hover:bg-primary/10 rounded-xl transition-colors font-semibold"
                          >
                            <MaterialSymbol name="open_in_new" size={16} />
                            <span>Abrir link</span>
                          </Link>
                        )}
                        {invite && isPending && (
                          <button
                            type="button"
                            onClick={() =>
                              setInviteToDelete({
                                inviteId: invite.id,
                                accountId: acc.id,
                                memberName: acc.memberName,
                              })
                            }
                            className="text-xs min-h-[44px] px-3 inline-flex items-center gap-1 text-on-error-container bg-error-container/50 hover:bg-error-container border border-error-border rounded-xl transition-colors font-semibold cursor-pointer"
                            title="Excluir convite"
                          >
                            <MaterialSymbol name="delete" size={16} />
                            <span>Excluir convite</span>
                          </button>
                        )}

                        <Link
                          href={`/estaca/gestao/contas/editar?accountId=${acc.id}`}
                          className="text-xs min-h-[44px] px-3 inline-flex items-center gap-1 text-on-surface bg-surface-container-low hover:bg-surface-container border border-outline-variant/40 rounded-xl transition-colors font-semibold"
                        >
                          <MaterialSymbol name="edit" size={16} />
                          <span>{acc.status === "inactive" ? "Reativar" : "Editar"}</span>
                        </Link>

                        {isActive && (
                          <Link
                            href={`/estaca/gestao/contas/recuperar?accountId=${acc.id}`}
                            className="text-xs min-h-[44px] px-3 inline-flex items-center gap-1 text-primary bg-primary/5 hover:bg-primary/10 border border-primary/25 rounded-xl transition-colors font-semibold"
                          >
                            <MaterialSymbol name="lock_reset" size={16} />
                            <span>Recuperar senha</span>
                          </Link>
                        )}
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          )}
        </section>

        {/* Diálogo de confirmação para excluir convite */}
        <ConfirmDialog
          isOpen={Boolean(inviteToDelete)}
          title="Excluir convite?"
          description={`Tem certeza que deseja excluir o convite gerado para ${inviteToDelete?.memberName || "este membro"}? O link de ativação deixará de funcionar imediatamente.`}
          confirmText="Excluir convite"
          cancelText="Cancelar"
          isDestructive={true}
          onConfirm={handleDeleteInvite}
          onCancel={() => setInviteToDelete(null)}
        />
      </div>
    </GestaoModuleGuard>
  );
}
