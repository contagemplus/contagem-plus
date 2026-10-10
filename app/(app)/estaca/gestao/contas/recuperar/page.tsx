"use client";

import React, { useState, useEffect, useMemo, useId } from "react";
import Link from "next/link";
import {
  Card,
  Select,
  PrimaryButton,
  SecondaryButton,
  MaterialSymbol,
  toast,
} from "@/components/design-system";
import { db } from "@/lib/storage";
import { UserAccount, Unit, PasswordResetToken } from "@/lib/types";
import { copyToClipboard } from "@/lib/utils";
import { ACCESS_AREAS } from "@/lib/constants/account-management";
import {
  ensureDefaultLeaderAccounts,
  createPasswordResetToken,
  formatPasswordResetCopyMessage,
} from "@/lib/services/account-management";

export default function RecuperarContaPage() {
  // Dados
  const [accounts, setAccounts] = useState<UserAccount[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);

  // Seleção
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
  const areaSelectId = useId();
  const unitSelectId = useId();
  const leaderSelectId = useId();

  // Carrega contas e unidades
  const loadData = React.useCallback(() => {
    const loadedAccounts = ensureDefaultLeaderAccounts();
    setAccounts(loadedAccounts);
    setUnits(db.getUnits());
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Conta selecionada
  const selectedAccount = useMemo(() => {
    return accounts.find((a) => a.id === selectedAccountId) || null;
  }, [accounts, selectedAccountId]);

  // Líderes da Estaca
  const stakeLeaders = useMemo(() => {
    return accounts.filter((a) => a.accessArea === "estaca" && a.status !== "inactive");
  }, [accounts]);

  // Líderes da Unidade selecionada
  const unitLeaders = useMemo(() => {
    if (!selectedUnitId) return [];
    return accounts.filter(
      (a) =>
        a.accessArea === "unidade" &&
        (a.unitId === selectedUnitId || a.memberUnitId === selectedUnitId) &&
        a.status !== "inactive"
    );
  }, [accounts, selectedUnitId]);

  // Geração do link de recuperação
  const handleGenerateLink = () => {
    if (!selectedAccount) return;

    setIsGenerating(true);
    try {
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

      toast.success("Link de recuperação gerado com validade de 30 minutos!");
    } catch {
      toast.error("Erro ao gerar link de recuperação.");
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

  // Horário de expiração formatado
  const expiresAtFormatted = useMemo(() => {
    if (!generatedReset) return "";
    const date = new Date(generatedReset.token.expiresAt);
    return date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  }, [generatedReset]);

  return (
    <div className="space-y-6 max-w-3xl mx-auto pb-16">
      {/* Navegação Superior */}
      <div className="space-y-1">
        <Link
          href="/estaca/gestao/contas"
          className="inline-flex items-center gap-1.5 text-sm text-on-surface-variant hover:text-on-surface mb-1 transition-colors font-medium cursor-pointer"
          id="link-voltar-contas"
        >
          <MaterialSymbol name="arrow_back" size={18} />
          <span>Voltar</span>
        </Link>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-on-surface" id="title-recuperacao-conta">
          Recuperação de Acesso e Senha
        </h1>
        <p className="text-sm sm:text-base text-on-surface-variant leading-relaxed">
          Auxilie um líder que não está conseguindo recuperar o acesso pelo e-mail gerando um link individual e seguro de redefinição de senha.
        </p>
      </div>

      {/* ========================================================================= */}
      {/* PASSO 1: SELEÇÃO DA PESSOA QUE PRECISA RECUPERAR A SENHA                  */}
      {/* ========================================================================= */}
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
          {/* 1.1 Escolha da Área */}
          <div className="space-y-1.5">
            <label htmlFor={areaSelectId} className="block text-sm font-semibold text-on-surface">
              Área de atuação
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
                  Nenhum líder da Estaca cadastrado no momento.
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
                      Nenhum líder cadastrado para esta unidade no momento.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </Card>

      {/* ========================================================================= */}
      {/* PASSO 2: DADOS DO LÍDER E GERAÇÃO DO LINK                                 */}
      {/* ========================================================================= */}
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
          <div className="p-3 bg-surface-container-lowest border border-outline-variant/30 rounded-xl text-xs text-on-surface-variant flex items-start gap-2.5">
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
                className="py-2.5 px-6 text-sm flex items-center gap-2"
              >
                <MaterialSymbol name="vpn_key" size={18} />
                <span>{isGenerating ? "Gerando link..." : "Gerar link para redefinir senha"}</span>
              </PrimaryButton>
            </div>
          )}

          {/* Bloco de sucesso com ações e dropdown de edição */}
          {generatedReset && (
            <div className="p-4 sm:p-5 rounded-2xl border border-primary/30 bg-primary/5 space-y-4 animate-in fade-in zoom-in-95 duration-150">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2 text-primary font-bold text-sm">
                  <MaterialSymbol name="check_circle" size={20} />
                  <span>Link de Redefinição Gerado</span>
                </div>
                <span className="text-xs text-amber-700 dark:text-amber-400 font-medium flex items-center gap-1">
                  <MaterialSymbol name="timer" size={16} />
                  <span>Expira em 30 minutos (às {expiresAtFormatted})</span>
                </span>
              </div>

              {/* Botões de Ação */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <SecondaryButton
                  type="button"
                  onClick={handleCopyMessage}
                  className="text-xs py-2 px-3 inline-flex items-center gap-1.5"
                >
                  <MaterialSymbol name="content_copy" size={16} />
                  <span>Copiar</span>
                </SecondaryButton>

                <SecondaryButton
                  type="button"
                  onClick={() => setIsEditingMessage((prev) => !prev)}
                  className="text-xs py-2 px-3 inline-flex items-center gap-1.5"
                >
                  <MaterialSymbol name={isEditingMessage ? "expand_less" : "edit"} size={16} />
                  <span>Editar mensagem</span>
                </SecondaryButton>

                <a
                  href={generatedReset.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs py-2 px-3 inline-flex items-center gap-1 text-primary hover:bg-primary/10 rounded-xl transition-colors font-semibold ml-auto"
                >
                  <MaterialSymbol name="open_in_new" size={16} />
                  <span>Abrir link</span>
                </a>
              </div>

              {/* Dropdown / Painel Editável da Mensagem */}
              {isEditingMessage && (
                <div className="pt-3 border-t border-primary/20 space-y-2 animate-in fade-in duration-150">
                  <label htmlFor="textarea-mensagem-recuperacao" className="block text-xs font-semibold text-on-surface">
                    Personalizar mensagem:
                  </label>
                  <textarea
                    id="textarea-mensagem-recuperacao"
                    rows={6}
                    value={customMessage}
                    onChange={(e) => setCustomMessage(e.target.value)}
                    className="w-full p-3 rounded-xl border border-outline-variant bg-surface text-on-surface text-xs leading-relaxed focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all resize-y"
                  />
                  <p className="text-[11px] text-on-surface-variant">
                    Edite o texto acima conforme necessário. Ao clicar em &ldquo;Copiar&rdquo;, este conteúdo personalizado será copiado para a área de transferência.
                  </p>
                </div>
              )}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
