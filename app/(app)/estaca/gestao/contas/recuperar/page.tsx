"use client";

import React, { useState, useEffect, useMemo, useId } from "react";
import {
  Card,
  Input,
  Select,
  PrimaryButton,
  SecondaryButton,
  MaterialSymbol,
  BackButton,
  StatusChip,
  toast,
} from "@/components/design-system";
import { GestaoModuleGuard } from "@/components/stake/management/gestao-module-guard";
import { useDbSubscribe } from "@/lib/hooks/useDbSubscribe";
import { db } from "@/lib/storage";
import { UserAccount, Unit, PasswordResetToken } from "@/lib/types";
import { copyToClipboard } from "@/lib/utils";
import { matchesNormalizedSearch } from "@/lib/utils/member-search";
import { ACCESS_AREAS } from "@/lib/constants/account-management";
import {
  listVisibleLeaderAccounts,
  createPasswordResetToken,
  formatPasswordResetCopyMessage,
} from "@/lib/services/account-management";
import { isSupabaseBackendEnabled } from "@/lib/supabase/config";

export default function RecuperarContaPage() {
  const dbTick = useDbSubscribe();

  // Dados
  const [accounts, setAccounts] = useState<UserAccount[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [recentTokens, setRecentTokens] = useState<PasswordResetToken[]>([]);

  // Seleção
  const [leaderSearchQuery, setLeaderSearchQuery] = useState("");
  const [selectedArea, setSelectedArea] = useState<"estaca" | "unidade" | "">("");
  const [selectedUnitId, setSelectedUnitId] = useState<string>("");
  const [selectedAccountId, setSelectedAccountId] = useState<string>("");

  // Token gerado e mensagem editável
  const [generatedReset, setGeneratedReset] = useState<{
    token: PasswordResetToken;
    url: string;
  } | null>(null);
  const [customMessage, setCustomMessage] = useState("");
  const [isEditingMessage, setIsEditingMessage] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);

  // Acessibilidade IDs
  const leaderSearchInputId = useId();
  const areaSelectId = useId();
  const unitSelectId = useId();
  const leaderSelectId = useId();

  // Carrega contas, unidades e tokens recentes
  const loadData = React.useCallback(() => {
    const loadedAccounts = listVisibleLeaderAccounts();
    setAccounts(loadedAccounts);
    setUnits(db.getUnits().filter((u) => u.active !== false));
    const sortedTokens = [...db.getPasswordResetTokens()]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 10);
    setRecentTokens(sortedTokens);
    return loadedAccounts;
  }, []);

  useEffect(() => {
    void dbTick;
    loadData();
  }, [dbTick, loadData]);

  // Pré-seleção opcional via ?accountId=
  useEffect(() => {
    if (typeof window === "undefined") return;
    const targetId = new URLSearchParams(window.location.search).get("accountId");
    if (!targetId) return;
    const loaded = listVisibleLeaderAccounts();
    const target = loaded.find((a) => a.id === targetId && a.status === "active");
    if (target) {
      setSelectedArea(target.accessArea);
      setSelectedUnitId(
        target.accessArea === "unidade"
          ? target.unitId || target.memberUnitId || ""
          : ""
      );
      setSelectedAccountId(target.id);
    }
  }, []);

  // Conta selecionada
  const selectedAccount = useMemo(() => {
    return accounts.find((a) => a.id === selectedAccountId) || null;
  }, [accounts, selectedAccountId]);

  // Líderes da Estaca (somente contas já ativadas)
  const stakeLeaders = useMemo(() => {
    return accounts.filter((a) => a.accessArea === "estaca" && a.status === "active");
  }, [accounts]);

  // Líderes da Unidade selecionada (somente contas já ativadas)
  const unitLeaders = useMemo(() => {
    if (!selectedUnitId) return [];
    return accounts.filter(
      (a) =>
        a.accessArea === "unidade" &&
        (a.unitId === selectedUnitId || a.memberUnitId === selectedUnitId) &&
        a.status === "active"
    );
  }, [accounts, selectedUnitId]);

  // Busca rápida de líderes ativos por nome, usuário ou chamado
  const quickSearchLeaders = useMemo(() => {
    const q = leaderSearchQuery.trim();
    if (!q) return [];
    return accounts
      .filter((a) => a.status === "active")
      .filter(
        (a) =>
          matchesNormalizedSearch(a.memberName, q) ||
          matchesNormalizedSearch(a.username, q) ||
          matchesNormalizedSearch(a.callingTitle, q)
      )
      .slice(0, 6);
  }, [accounts, leaderSearchQuery]);

  // Geração / renovação do link de recuperação
  const supabaseMode = isSupabaseBackendEnabled();
  const handleGenerateLink = async () => {
    if (!selectedAccount) return;

    setIsGenerating(true);
    try {
      if (supabaseMode) {
        const res = await fetch("/api/auth/recovery/generate-link", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ targetUserId: selectedAccount.id }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
          recoveryUrl?: string;
        };
        if (!res.ok || !data.recoveryUrl) {
          throw new Error(data.error || "Não foi possível gerar o link de recuperação no servidor.");
        }
        const nowIso = new Date().toISOString();
        const expiresIso = new Date(Date.now() + 60 * 60 * 1000).toISOString();
        const syntheticToken: PasswordResetToken = {
          id: `supa_reset_${Date.now()}`,
          accountId: selectedAccount.id,
          username: selectedAccount.username,
          email: selectedAccount.email || "",
          memberName: selectedAccount.memberName,
          token: "supabase",
          createdAt: nowIso,
          expiresAt: expiresIso,
          status: "Pendente",
        };
        const msg = [
          "Olá! Segue o seu link seguro para redefinir a senha no Contagem+:",
          "",
          data.recoveryUrl,
          "",
          "Este link é de uso único e temporário. Após salvar a nova senha, entre normalmente com seu usuário.",
        ].join("\n");

        setGeneratedReset({
          token: syntheticToken,
          url: data.recoveryUrl,
        });
        setCustomMessage(msg);
        setIsEditingMessage(false);
        toast.success("Link seguro de recuperação gerado pelo servidor!");
        return;
      }

      const { resetToken } = createPasswordResetToken(selectedAccount.id);
      const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
      const url = `${origin}/redefinir-senha/${resetToken.token}`;
      const defaultMessage = formatPasswordResetCopyMessage(
        resetToken.token,
        resetToken.expiresAt,
        origin
      );

      setGeneratedReset({
        token: resetToken,
        url,
      });
      setCustomMessage(defaultMessage);
      setIsEditingMessage(false);
      loadData();

      toast.success("Link de recuperação gerado com validade de 30 minutos!");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erro ao gerar link de recuperação.";
      toast.error(msg);
    } finally {
      setIsGenerating(false);
    }
  };

  // Cópia da mensagem (padrão ou editada)
  const handleCopyMessage = async () => {
    if (!customMessage.trim()) return;

    try {
      const success = await copyToClipboard(customMessage.trim());
      if (success) {
        toast.success("Mensagem copiada com sucesso!");
      } else {
        toast.error("Não foi possível copiar a mensagem.");
      }
    } catch {
      toast.error("Erro ao copiar a mensagem.");
    }
  };

  const handleCopyRecentToken = async (item: PasswordResetToken) => {
    try {
      const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
      const msg = formatPasswordResetCopyMessage(item.token, item.expiresAt, origin);
      const success = await copyToClipboard(msg);
      if (success) {
        toast.success("Mensagem de recuperação copiada!");
      } else {
        toast.error("Não foi possível copiar.");
      }
    } catch {
      toast.error("Erro ao copiar link.");
    }
  };

  // Horário de expiração formatado
  const expiresAtFormatted = useMemo(() => {
    if (!generatedReset) return "";
    const date = new Date(generatedReset.token.expiresAt);
    return date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  }, [generatedReset]);

  return (
    <GestaoModuleGuard
      cardId="gerenciamento_contas"
      requiredLevel="edit"
      backHref="/estaca/gestao/contas"
    >
      <div className="flex flex-col pb-8 gap-5 w-full max-w-5xl mx-auto">
        {/* Navegação Superior */}
        <div className="space-y-3 pt-1">
          <BackButton href="/estaca/gestao/contas" />
          <h1
            className="text-2xl sm:text-3xl font-bold tracking-tight text-on-surface"
            id="title-recuperacao-conta"
          >
            Recuperação de Acesso e Senha
          </h1>
          <p className="text-sm sm:text-base text-on-surface-variant leading-relaxed">
            {supabaseMode
              ? "Auxilie um líder ativo que esqueceu a senha ou o e-mail gerando um link individual, temporário e de uso único."
              : "Auxilie um líder ativo que esqueceu a senha ou o e-mail gerando um link individual e seguro de redefinição válido por 30 minutos."}
          </p>
        </div>

        {/* PASSO 1: SELEÇÃO DA PESSOA QUE PRECISA RECUPERAR A SENHA */}
        <Card className="p-5 sm:p-6 border border-outline-variant/30 rounded-2xl shadow-sm space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-outline-variant/20">
            <span className="w-6 h-6 rounded-full bg-primary/10 text-primary font-bold text-xs flex items-center justify-center">
              1
            </span>
            <h2 className="text-base font-bold text-on-surface">
              Identificação do líder que precisa de auxílio
            </h2>
          </div>

          <div className="space-y-4">
            {/* Busca rápida por nome ou usuário */}
            <div className="space-y-2">
              <Input
                id={leaderSearchInputId}
                label="Busca rápida por nome, usuário ou chamado"
                type="search"
                placeholder="Digite para localizar o líder diretamente..."
                value={leaderSearchQuery}
                onChange={(e) => setLeaderSearchQuery(e.target.value)}
                iconLeft={
                  <MaterialSymbol name="search" size={18} className="text-on-surface-variant" />
                }
              />
              {leaderSearchQuery.trim() && (
                <div className="rounded-xl border border-outline-variant/40 bg-surface-container-lowest divide-y divide-outline-variant/25 overflow-hidden">
                  {quickSearchLeaders.length === 0 ? (
                    <p className="px-3.5 py-2.5 text-xs text-on-surface-variant">
                      Nenhum líder com conta ativa encontrado com este termo.
                    </p>
                  ) : (
                    quickSearchLeaders.map((acc) => (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => {
                          setSelectedArea(acc.accessArea);
                          setSelectedUnitId(
                            acc.accessArea === "unidade"
                              ? acc.unitId || acc.memberUnitId || ""
                              : ""
                          );
                          setSelectedAccountId(acc.id);
                          setLeaderSearchQuery("");
                          setGeneratedReset(null);
                          setCustomMessage("");
                          setIsEditingMessage(false);
                        }}
                        className="w-full text-left px-3.5 py-2.5 min-h-[44px] hover:bg-surface-container-low transition-colors flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <span className="text-sm font-semibold text-on-surface block truncate">
                            {acc.memberName}
                          </span>
                          <span className="text-xs text-on-surface-variant block truncate">
                            {acc.callingTitle} ·{" "}
                            {acc.accessArea === "estaca"
                              ? "Estaca Contagem"
                              : acc.memberUnitName || "Unidade"}
                          </span>
                        </div>
                        <span className="text-xs font-mono text-on-surface-variant shrink-0">
                          {acc.username}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            <div className="pt-2 border-t border-outline-variant/20 space-y-4">
              {/* 1.1 Escolha da Área */}
              <div className="space-y-1.5">
                <label htmlFor={areaSelectId} className="block text-sm font-semibold text-on-surface">
                  Ou selecione por área de atuação
                </label>
                <Select
                  id={areaSelectId}
                  value={selectedArea}
                  onChange={(e) => {
                    setSelectedArea(e.target.value as "estaca" | "unidade" | "");
                    setSelectedUnitId("");
                    setSelectedAccountId("");
                    setGeneratedReset(null);
                    setCustomMessage("");
                    setIsEditingMessage(false);
                  }}
                >
                  <option value="">Selecione a área...</option>
                  {ACCESS_AREAS.map((a) => (
                    <option key={a.value} value={a.value}>
                      {a.label}
                    </option>
                  ))}
                </Select>
              </div>

              {/* 1.2 Se Estaca: Dropdown de líderes da Estaca */}
              {selectedArea === "estaca" && (
                <div className="space-y-1.5 animate-in fade-in duration-150">
                  <label htmlFor={leaderSelectId} className="block text-sm font-semibold text-on-surface">
                    Líder da Estaca
                  </label>
                  <Select
                    id={leaderSelectId}
                    value={selectedAccountId}
                    onChange={(e) => {
                      setSelectedAccountId(e.target.value);
                      setGeneratedReset(null);
                      setCustomMessage("");
                      setIsEditingMessage(false);
                    }}
                  >
                    <option value="">Selecione a pessoa...</option>
                    {stakeLeaders.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.memberName} — {acc.callingTitle}
                      </option>
                    ))}
                  </Select>
                  {stakeLeaders.length === 0 && (
                    <p className="text-xs text-on-surface-variant pt-1">
                      Nenhum líder da Estaca com conta ativa no momento.
                    </p>
                  )}
                </div>
              )}

              {/* 1.3 Se Unidade: Dropdown de Unidade + Dropdown de Líderes */}
              {selectedArea === "unidade" && (
                <div className="space-y-4 animate-in fade-in duration-150">
                  <div className="space-y-1.5">
                    <label htmlFor={unitSelectId} className="block text-sm font-semibold text-on-surface">
                      Unidade
                    </label>
                    <Select
                      id={unitSelectId}
                      value={selectedUnitId}
                      onChange={(e) => {
                        setSelectedUnitId(e.target.value);
                        setSelectedAccountId("");
                        setGeneratedReset(null);
                        setCustomMessage("");
                        setIsEditingMessage(false);
                      }}
                    >
                      <option value="">Selecione a unidade...</option>
                      {units.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name}
                        </option>
                      ))}
                    </Select>
                  </div>

                  {selectedUnitId && (
                    <div className="space-y-1.5 animate-in fade-in duration-150">
                      <label htmlFor={leaderSelectId} className="block text-sm font-semibold text-on-surface">
                        Líder da Unidade
                      </label>
                      <Select
                        id={leaderSelectId}
                        value={selectedAccountId}
                        onChange={(e) => {
                          setSelectedAccountId(e.target.value);
                          setGeneratedReset(null);
                          setCustomMessage("");
                          setIsEditingMessage(false);
                        }}
                      >
                        <option value="">Selecione a pessoa...</option>
                        {unitLeaders.map((acc) => (
                          <option key={acc.id} value={acc.id}>
                            {acc.memberName} — {acc.callingTitle}
                          </option>
                        ))}
                      </Select>
                      {unitLeaders.length === 0 && (
                        <p className="text-xs text-on-surface-variant pt-1">
                          Nenhum líder com conta ativa cadastrado para esta unidade no momento.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </Card>

        {/* PASSO 2: DADOS DO LÍDER E GERAÇÃO DO LINK */}
        {selectedAccount && (
          <Card className="p-5 sm:p-6 border border-outline-variant/30 rounded-2xl shadow-sm space-y-5 animate-in fade-in duration-200">
            <div className="flex items-center gap-2 pb-2 border-b border-outline-variant/20">
              <span className="w-6 h-6 rounded-full bg-primary/10 text-primary font-bold text-xs flex items-center justify-center">
                2
              </span>
              <h2 className="text-base font-bold text-on-surface">
                Dados do líder e geração do link
              </h2>
            </div>

            {/* Dados do líder selecionado (sem exibir e-mail) */}
            <div className="p-4 bg-surface-container-low rounded-xl border border-outline-variant/30 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-on-surface-variant block font-medium">Nome do Líder:</span>
                <strong className="text-on-surface text-sm">{selectedAccount.memberName}</strong>
              </div>

              <div>
                <span className="text-on-surface-variant block font-medium">Nome de Usuário (Login):</span>
                <strong className="text-on-surface font-mono text-sm">{selectedAccount.username}</strong>
              </div>

              <div>
                <span className="text-on-surface-variant block font-medium">Chamado:</span>
                <span className="text-on-surface font-medium text-sm">{selectedAccount.callingTitle}</span>
              </div>

              <div>
                <span className="text-on-surface-variant block font-medium">Área:</span>
                <span className="text-on-surface font-medium text-sm">
                  {selectedAccount.accessArea === "estaca"
                    ? "Estaca Contagem"
                    : selectedAccount.memberUnitName || "Unidade"}
                </span>
              </div>
            </div>

            {/* Informação de segurança */}
            <div className="p-3.5 bg-surface-container-lowest border border-outline-variant/30 rounded-xl text-xs text-on-surface-variant flex items-start gap-2.5">
              <MaterialSymbol name="lock" size={18} className="shrink-0 text-primary mt-0.5" />
              <p className="leading-relaxed">
                <strong>Privacidade garantida:</strong> A senha atual do líder nunca é exibida para ninguém. Ao gerar o link, ele poderá definir uma nova senha com total segurança e o link será desativado imediatamente após o uso.
              </p>
            </div>

            {/* Botão de gerar link */}
            {!generatedReset && (
              <div className="pt-2 flex justify-end">
                <PrimaryButton
                  type="button"
                  onClick={handleGenerateLink}
                  disabled={isGenerating}
                  className="min-h-[44px] px-6 text-sm flex items-center gap-2"
                >
                  <MaterialSymbol name="vpn_key" size={18} />
                  <span>{isGenerating ? "Gerando link..." : "Gerar link para redefinir senha"}</span>
                </PrimaryButton>
              </div>
            )}

            {/* Bloco de sucesso com ações e edição da mensagem */}
            {generatedReset && (
              <div className="p-4 sm:p-5 rounded-2xl border border-primary/30 bg-primary/5 space-y-4 animate-in fade-in zoom-in-95 duration-150">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2 text-primary font-bold text-sm">
                    <MaterialSymbol name="check_circle" size={20} />
                    <span>Link de Redefinição Gerado</span>
                  </div>
                  <StatusChip
                    variant="warning"
                    icon="timer"
                    label={
                      supabaseMode
                        ? "Link temporário de uso único"
                        : `Expira em 30 minutos (às ${expiresAtFormatted})`
                    }
                  />
                </div>

                {supabaseMode ? (
                  <p className="text-xs text-on-surface-variant leading-relaxed">
                    <strong className="text-on-surface">Pronto para envio:</strong> envie este link diretamente ao líder (ex.: WhatsApp). Ele poderá abrir em qualquer dispositivo e definir uma nova senha sem consumir limite de e-mail.
                  </p>
                ) : (
                  <p className="text-xs text-on-surface-variant leading-relaxed">
                    <strong className="text-on-surface">Armazenamento local:</strong> nesta fase em{" "}
                    <code className="font-mono">localStorage</code>, teste o link no mesmo navegador e dispositivo em que foi emitido.
                  </p>
                )}

                {/* Botões de Ação */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <SecondaryButton
                    type="button"
                    onClick={handleCopyMessage}
                    className="text-xs min-h-[44px] px-3 inline-flex items-center gap-1.5"
                  >
                    <MaterialSymbol name="content_copy" size={16} />
                    <span>Copiar</span>
                  </SecondaryButton>

                  <SecondaryButton
                    type="button"
                    onClick={() => setIsEditingMessage((prev) => !prev)}
                    className="text-xs min-h-[44px] px-3 inline-flex items-center gap-1.5"
                  >
                    <MaterialSymbol name={isEditingMessage ? "expand_less" : "edit"} size={16} />
                    <span>Editar mensagem</span>
                  </SecondaryButton>

                  <SecondaryButton
                    type="button"
                    onClick={handleGenerateLink}
                    disabled={isGenerating}
                    className="text-xs min-h-[44px] px-3 inline-flex items-center gap-1.5"
                  >
                    <MaterialSymbol name="refresh" size={16} />
                    <span>Gerar novo link</span>
                  </SecondaryButton>

                  <a
                    href={generatedReset.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs min-h-[44px] px-3 inline-flex items-center gap-1 text-primary hover:bg-primary/10 rounded-xl transition-colors font-semibold ml-auto"
                  >
                    <MaterialSymbol name="open_in_new" size={16} />
                    <span>Abrir link</span>
                  </a>
                </div>

                {/* Painel Editável da Mensagem */}
                {isEditingMessage && (
                  <div className="pt-3 border-t border-primary/20 space-y-2 animate-in fade-in duration-150">
                    <label
                      htmlFor="textarea-mensagem-recuperacao"
                      className="block text-xs font-semibold text-on-surface"
                    >
                      Personalizar mensagem:
                    </label>
                    <textarea
                      id="textarea-mensagem-recuperacao"
                      rows={6}
                      value={customMessage}
                      onChange={(e) => setCustomMessage(e.target.value)}
                      className="w-full p-3 rounded-xl border border-outline-variant bg-surface text-on-surface text-xs leading-relaxed focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all resize-y"
                    />
                    <p className="text-xs text-on-surface-variant">
                      Edite o texto acima conforme necessário. Ao clicar em &ldquo;Copiar&rdquo;, este conteúdo personalizado será copiado para a área de transferência.
                    </p>
                  </div>
                )}
              </div>
            )}
          </Card>
        )}

        {/* HISTÓRICO RECENTE DE LINKS DE RECUPERAÇÃO */}
        {recentTokens.length > 0 && (
          <section className="space-y-3 pt-2">
            <div>
              <h2 className="text-lg font-bold text-on-surface">
                Links de recuperação recentes
              </h2>
              <p className="text-xs sm:text-sm text-on-surface-variant">
                Últimos links emitidos neste navegador e situação atual de validade.
              </p>
            </div>

            <div className="space-y-2.5">
              {recentTokens.map((item) => {
                const isExpired =
                  item.status === "Expirado" ||
                  (item.status === "Pendente" && new Date() > new Date(item.expiresAt));
                const effectiveStatus = isExpired ? "Expirado" : item.status;
                const variant =
                  effectiveStatus === "Utilizado"
                    ? "success"
                    : effectiveStatus === "Expirado"
                      ? "error"
                      : "warning";

                const expFormatted = new Date(item.expiresAt).toLocaleTimeString("pt-BR", {
                  hour: "2-digit",
                  minute: "2-digit",
                });

                return (
                  <Card
                    key={item.id}
                    className="p-4 border border-outline-variant/30 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-on-surface">
                          {item.memberName}
                        </span>
                        <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant">
                          {item.username}
                        </span>
                        <StatusChip size="sm" variant={variant} label={effectiveStatus} />
                      </div>
                      <p className="text-xs text-on-surface-variant">
                        {effectiveStatus === "Utilizado"
                          ? "Link já utilizado e desativado."
                          : effectiveStatus === "Expirado"
                            ? `Expirou às ${expFormatted}.`
                            : `Válido até ${expFormatted}.`}
                      </p>
                    </div>

                    {effectiveStatus === "Pendente" && (
                      <SecondaryButton
                        type="button"
                        onClick={() => handleCopyRecentToken(item)}
                        className="text-xs min-h-[44px] px-3 inline-flex items-center gap-1.5 shrink-0 self-start sm:self-center"
                      >
                        <MaterialSymbol name="content_copy" size={16} />
                        <span>Copiar</span>
                      </SecondaryButton>
                    )}
                  </Card>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </GestaoModuleGuard>
  );
}
