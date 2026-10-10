"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import {
  Card,
  MaterialSymbol,
  PrimaryButton,
  SecondaryButton,
  ConfirmDialog,
  AppDialog,
  toast,
} from "@/components/design-system";
import { db } from "@/lib/storage";
import { copyToClipboard } from "@/lib/utils";
import { formatInviteCopyMessage, deleteGeneratedInvite } from "@/lib/services/account-management";
import { UserAccount, UserInvite } from "@/lib/types";

export default function GerenciamentoContasPage() {
  const [accounts, setAccounts] = useState<UserAccount[]>([]);
  const [invites, setInvites] = useState<UserInvite[]>([]);
  const [featureModal, setFeatureModal] = useState<{
    isOpen: boolean;
    title: string;
    description: string;
  }>({
    isOpen: false,
    title: "",
    description: "",
  });
  const [inviteToDelete, setInviteToDelete] = useState<{
    inviteId: string;
    memberName: string;
  } | null>(null);

  const loadData = React.useCallback(() => {
    setAccounts(db.getUserAccounts());
    setInvites(db.getUserInvites());
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Mapeia convite mais recente por conta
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

  const handleDeleteInvite = () => {
    if (!inviteToDelete) return;
    try {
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

  const openUpcomingModal = (title: string, description: string) => {
    setFeatureModal({
      isOpen: true,
      title,
      description,
    });
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-12">
      {/* Navegação e Cabeçalho */}
      <div className="space-y-1">
        <Link
          href="/estaca/gestao"
          className="inline-flex items-center gap-1.5 text-sm text-on-surface-variant hover:text-on-surface mb-1 transition-colors font-medium"
          id="link-voltar-gestao"
        >
          <MaterialSymbol name="arrow_back" size={18} />
          <span>Voltar</span>
        </Link>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-on-surface" id="title-gerenciamento-contas">
          Gerenciamento de Contas
        </h1>
        <p className="text-sm sm:text-base text-on-surface-variant leading-relaxed">
          Crie convites, gerencie acessos de liderança e audite as contas ativas no Contagem+.
        </p>
      </div>

      {/* Grid com os 4 Cards Principais */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* 1. Adicionar novo usuário */}
        <Link
          href="/estaca/gestao/contas/novo"
          className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-2xl group"
          id="card-adicionar-usuario"
        >
          <Card className="h-full p-5 border border-outline-variant/30 hover:bg-surface-container-low transition-all rounded-2xl flex flex-col shadow-sm">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <MaterialSymbol name="person_add" size={26} />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-base sm:text-lg font-bold text-on-surface leading-snug">
                  Adicionar novo usuário
                </h2>
                <p className="text-xs sm:text-sm text-on-surface-variant mt-1 leading-relaxed">
                  Cadastrar um novo líder, configurar área e chamado e gerar convite de ativação.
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
              <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <MaterialSymbol name="manage_accounts" size={26} />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-base sm:text-lg font-bold text-on-surface leading-snug">
                  Editar usuário existente
                </h2>
                <p className="text-xs sm:text-sm text-on-surface-variant mt-1 leading-relaxed">
                  Alterar chamados, dados de contato e áreas de atuação de líderes já cadastrados.
                </p>
              </div>
            </div>
          </Card>
        </Link>

        {/* 3. Permissões de usuários */}
        <button
          type="button"
          onClick={() =>
            openUpcomingModal(
              "Permissões de usuários",
              "A matriz de permissões permitirá auditar quais módulos cada chamado pode visualizar e editar, garantindo a separação estrita entre Estaca, Sumo Conselho e Unidades."
            )
          }
          className="text-left w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-2xl group"
          id="card-permissoes-usuario"
        >
          <Card className="h-full p-5 border border-outline-variant/30 hover:bg-surface-container-low transition-all rounded-2xl flex flex-col shadow-sm">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-2xl bg-surface-container-high text-on-surface-variant flex items-center justify-center shrink-0">
                <MaterialSymbol name="admin_panel_settings" size={26} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <h2 className="text-base sm:text-lg font-bold text-on-surface leading-snug">
                    Permissões de usuários
                  </h2>
                  <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-surface-container-highest text-on-surface-variant">
                    Em breve
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-on-surface-variant mt-1 leading-relaxed">
                  Auditar papéis, níveis de acesso e privilégios administrativos concedidos no sistema.
                </p>
              </div>
            </div>
          </Card>
        </button>

        {/* 4. Recuperação de conta */}
        <Link
          href="/estaca/gestao/contas/recuperar"
          className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-2xl group"
          id="card-recuperacao-conta"
        >
          <Card className="h-full p-5 border border-outline-variant/30 hover:bg-surface-container-low transition-all rounded-2xl flex flex-col shadow-sm">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <MaterialSymbol name="lock_reset" size={26} />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-base sm:text-lg font-bold text-on-surface leading-snug">
                  Recuperação de conta
                </h2>
                <p className="text-xs sm:text-sm text-on-surface-variant mt-1 leading-relaxed">
                  Auxiliar líderes a redefinir senhas emitindo links seguros de recuperação.
                </p>
              </div>
            </div>
          </Card>
        </Link>
      </div>

      {/* Lista de Contas e Convites Ativos */}
      <section className="space-y-4 pt-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-on-surface">
              Contas e Convites Gerados
            </h2>
            <p className="text-xs sm:text-sm text-on-surface-variant">
              Acompanhamento de convites emitidos e contas registradas
            </p>
          </div>
          <Link href="/estaca/gestao/contas/novo">
            <PrimaryButton className="text-xs sm:text-sm py-1.5 px-3">
              <MaterialSymbol name="add" size={18} className="mr-1" />
              Novo usuário
            </PrimaryButton>
          </Link>
        </div>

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
            <Link href="/estaca/gestao/contas/novo">
              <PrimaryButton>
                Adicionar primeiro usuário
              </PrimaryButton>
            </Link>
          </Card>
        ) : (
          <div className="space-y-3">
            {accounts.map((acc) => {
              const invite = latestInviteByAccount.get(acc.id);
              const isPending = acc.status === "pending";
              const isActive = acc.status === "active";

              return (
                <Card
                  key={acc.id}
                  className="p-4 sm:p-5 border border-outline-variant/30 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-on-surface text-base">
                        {acc.memberName}
                      </span>
                      <span className="text-xs px-2 py-0.5 rounded-full font-mono bg-surface-container-high text-on-surface-variant">
                        {acc.username}
                      </span>
                      {isActive ? (
                        <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
                          Conta Ativa
                        </span>
                      ) : isPending ? (
                        <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20">
                          Convite Pendente
                        </span>
                      ) : (
                        <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-500/10 text-slate-700 dark:text-slate-400 border border-slate-500/20">
                          Inativo
                        </span>
                      )}
                    </div>

                    <div className="text-xs sm:text-sm text-on-surface-variant flex flex-wrap gap-x-4 gap-y-1">
                      <span>
                        <strong className="text-on-surface font-medium">Chamado:</strong> {acc.callingTitle}
                      </span>
                      <span>
                        <strong className="text-on-surface font-medium">Área:</strong>{" "}
                        {acc.accessArea === "estaca" ? "Estaca Contagem" : acc.memberUnitName || "Unidade"}
                      </span>
                      {acc.highCouncilDetails && (
                        <span>
                          <strong className="text-on-surface font-medium">Unidade Resp.:</strong>{" "}
                          {acc.highCouncilDetails.responsibleUnitName}
                        </span>
                      )}
                    </div>

                    {invite && isPending && (
                      <p className="text-xs text-amber-600 dark:text-amber-400 pt-0.5">
                        Expira em: {new Date(invite.expiresAt).toLocaleDateString("pt-BR")} às{" "}
                        {new Date(invite.expiresAt).toLocaleTimeString("pt-BR", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 self-end sm:self-center shrink-0">
                    {invite && isPending && (
                      <SecondaryButton
                        onClick={() => handleCopyInvite(invite)}
                        className="text-xs py-1.5 px-3 inline-flex items-center gap-1.5"
                      >
                        <MaterialSymbol name="content_copy" size={16} />
                        Copiar convite
                      </SecondaryButton>
                    )}
                    {invite && (
                      <Link
                        href={`/convite/${invite.token}`}
                        target="_blank"
                        className="text-xs py-1.5 px-3 inline-flex items-center gap-1 text-primary hover:bg-primary/10 rounded-lg transition-colors font-semibold"
                      >
                        <MaterialSymbol name="open_in_new" size={16} />
                        Abrir link
                      </Link>
                    )}
                    {invite && (
                      <button
                        type="button"
                        onClick={() =>
                          setInviteToDelete({
                            inviteId: invite.id,
                            memberName: acc.memberName,
                          })
                        }
                        className="text-xs py-1.5 px-2.5 inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-rose-200 dark:border-rose-900/40 rounded-lg transition-colors font-semibold"
                        title="Excluir convite"
                      >
                        <MaterialSymbol name="delete" size={16} />
                        <span>Excluir convite</span>
                      </button>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* Modal Informativo para Cards em Breve */}
      <AppDialog
        isOpen={featureModal.isOpen}
        onClose={() => setFeatureModal({ isOpen: false, title: "", description: "" })}
      >
        <div className="space-y-4 pt-4">
          <div className="flex items-center gap-3 text-primary">
            <div className="w-10 h-10 rounded-xl bg-primary-container flex items-center justify-center">
              <MaterialSymbol name="construction" size={24} />
            </div>
            <h3 className="text-lg font-bold text-on-surface">
              {featureModal.title}
            </h3>
          </div>
          <p className="text-sm text-on-surface-variant leading-relaxed">
            {featureModal.description}
          </p>
          <div className="pt-2 flex justify-end">
            <PrimaryButton
              onClick={() =>
                setFeatureModal({ isOpen: false, title: "", description: "" })
              }
            >
              Entendido
            </PrimaryButton>
          </div>
        </div>
      </AppDialog>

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
  );
}
