"use client";

import React, { useState, useEffect, useMemo, useId } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Card,
  Input,
  Select,
  Checkbox,
  Switch,
  PrimaryButton,
  SecondaryButton,
  MaterialSymbol,
  ConfirmDialog,
  toast,
} from "@/components/design-system";
import { db } from "@/lib/storage";
import { UserAccount, Unit } from "@/lib/types";
import { formatarMascaraTelefone, formatarMascaraData } from "@/lib/utils";
import {
  ACCESS_AREAS,
  STAKE_CALLING_OPTIONS,
  HIGH_COUNCIL_ASSIGNMENT_TYPES,
  AREA_VISION_RESPONSIBILITIES,
  QUARTERLY_REPORT_RESPONSIBILITIES,
  STEWARDSHIP_ORGANIZATIONS,
  getUnitCallingOptions,
} from "@/lib/constants/account-management";
import {
  updateUserAccount,
  deactivateUserAccount,
  reactivateUserAccount,
  ensureDefaultLeaderAccounts,
  getStakePresidencyCounselors,
  listAssignedResponsibilities,
} from "@/lib/services/account-management";

interface ChangeSummary {
  memberName: string;
  username: string;
  changes: string[];
  timestamp: string;
}

export default function EditarUsuarioPage() {
  const router = useRouter();

  // Estados principais
  const [accounts, setAccounts] = useState<UserAccount[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [counselors, setCounselors] = useState<{
    firstCounselor: { title: string; name: string };
    secondCounselor: { title: string; name: string };
  }>({
    firstCounselor: { title: "Primeiro Conselheiro", name: "" },
    secondCounselor: { title: "Segundo Conselheiro", name: "" },
  });
  const [assignedResponsibilities, setAssignedResponsibilities] = useState<
    Record<string, { memberName: string }>
  >({});

  // Seleção de líder
  const [selectedArea, setSelectedArea] = useState<"estaca" | "unidade" | "">("");
  const [selectedUnitId, setSelectedUnitId] = useState<string>("");
  const [selectedAccountId, setSelectedAccountId] = useState<string>("");

  // Formulário de edição
  const [phone, setPhone] = useState("");
  const [supportDate, setSupportDate] = useState("");
  const [callingTitle, setCallingTitle] = useState("");

  // Campos específicos de Sumo Conselheiro
  const [highCouncilUnitId, setHighCouncilUnitId] = useState<string>("");
  const [assignmentType, setAssignmentType] = useState<"unidade" | "quorum_elderes">("unidade");
  const [selectedCounselorTitle, setSelectedCounselorTitle] = useState<string>("");
  const [selectedResponsibilities, setSelectedResponsibilities] = useState<string[]>([]);
  const [isAuditor, setIsAuditor] = useState<boolean>(false);

  // Valores originais da conta selecionada para dirty check e resumo de alterações
  const [originalValues, setOriginalValues] = useState<{
    phone: string;
    supportDate: string;
    callingTitle: string;
    highCouncilUnitId: string;
    assignmentType: "unidade" | "quorum_elderes";
    selectedCounselorTitle: string;
    selectedResponsibilities: string[];
    isAuditor: boolean;
  } | null>(null);

  // Estados de confirmação e modais
  const [showExitDialog, setShowExitDialog] = useState(false);
  const [showDeactivateDialog, setShowDeactivateDialog] = useState(false);
  const [accountToReactivate, setAccountToReactivate] = useState<UserAccount | null>(null);
  const [savedSummary, setSavedSummary] = useState<ChangeSummary | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // IDs únicos para acessibilidade
  const areaSelectId = useId();
  const unitSelectId = useId();
  const leaderSelectId = useId();
  const phoneInputId = useId();
  const dateInputId = useId();
  const callingSelectId = useId();
  const highCouncilUnitSelectId = useId();
  const assignmentTypeSelectId = useId();
  const counselorSelectId = useId();

  // Carrega e inicializa dados
  const loadData = React.useCallback(() => {
    const loadedAccounts = ensureDefaultLeaderAccounts();
    setAccounts(loadedAccounts);
    setUnits(db.getUnits());
    setCounselors(getStakePresidencyCounselors("s1"));
    setAssignedResponsibilities(listAssignedResponsibilities());
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Mapa de Unidades
  const unitMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const u of units) {
      map.set(u.id, u.name);
    }
    return map;
  }, [units]);

  // Conta selecionada
  const selectedAccount = useMemo(() => {
    return accounts.find((a) => a.id === selectedAccountId) || null;
  }, [accounts, selectedAccountId]);

  // Quando a conta selecionada mudar, popula o formulário
  useEffect(() => {
    if (selectedAccount) {
      const p = selectedAccount.phone || "";
      const sd = selectedAccount.supportDate || "";
      const ct = selectedAccount.callingTitle || "";
      const hc = selectedAccount.highCouncilDetails;
      const hcu = hc?.responsibleUnitId || "";
      const at = hc?.assignmentType || "unidade";
      const sct = hc?.responsibleCounselorTitle || "";
      const sr = hc?.responsibilities ? [...hc.responsibilities] : [];
      const aud = Boolean(hc?.isAuditor);

      setPhone(p);
      setSupportDate(sd);
      setCallingTitle(ct);
      setHighCouncilUnitId(hcu);
      setAssignmentType(at);
      setSelectedCounselorTitle(sct);
      setSelectedResponsibilities(sr);
      setIsAuditor(aud);

      setOriginalValues({
        phone: p,
        supportDate: sd,
        callingTitle: ct,
        highCouncilUnitId: hcu,
        assignmentType: at,
        selectedCounselorTitle: sct,
        selectedResponsibilities: sr,
        isAuditor: aud,
      });

      setSavedSummary(null);
    } else {
      setPhone("");
      setSupportDate("");
      setCallingTitle("");
      setHighCouncilUnitId("");
      setAssignmentType("unidade");
      setSelectedCounselorTitle("");
      setSelectedResponsibilities([]);
      setIsAuditor(false);
      setOriginalValues(null);
    }
  }, [selectedAccount]);

  // Filtros de líderes por área
  const stakeLeaders = useMemo(() => {
    return accounts.filter((a) => a.accessArea === "estaca" && a.status !== "inactive");
  }, [accounts]);

  const unitLeaders = useMemo(() => {
    if (!selectedUnitId) return [];
    return accounts.filter(
      (a) =>
        a.accessArea === "unidade" &&
        (a.unitId === selectedUnitId || a.memberUnitId === selectedUnitId) &&
        a.status !== "inactive"
    );
  }, [accounts, selectedUnitId]);

  // Contas Inativas
  const inactiveAccounts = useMemo(() => {
    return accounts.filter((a) => a.status === "inactive");
  }, [accounts]);

  // Opções de chamados para a unidade selecionada
  const unitCallingOptions = useMemo(() => {
    if (!selectedAccount) return [];
    const targetUnit = units.find((u) => u.id === (selectedAccount.unitId || selectedUnitId));
    return getUnitCallingOptions(targetUnit?.name);
  }, [selectedAccount, selectedUnitId, units]);

  // Dirty check: verifica se algo foi alterado no formulário atual
  const hasDirtyData = useMemo(() => {
    if (!originalValues || !selectedAccount) return false;

    if (phone.trim() !== originalValues.phone.trim()) return true;
    if (supportDate.trim() !== originalValues.supportDate.trim()) return true;
    if (callingTitle !== originalValues.callingTitle) return true;

    if (selectedAccount.accessArea === "estaca" && callingTitle === "Sumo Conselheiro") {
      if (highCouncilUnitId !== originalValues.highCouncilUnitId) return true;
      if (assignmentType !== originalValues.assignmentType) return true;
      if (selectedCounselorTitle !== originalValues.selectedCounselorTitle) return true;
      if (isAuditor !== originalValues.isAuditor) return true;

      const origSorted = [...originalValues.selectedResponsibilities].sort().join(",");
      const currentSorted = [...selectedResponsibilities].sort().join(",");
      if (origSorted !== currentSorted) return true;
    }

    return false;
  }, [
    originalValues,
    selectedAccount,
    phone,
    supportDate,
    callingTitle,
    highCouncilUnitId,
    assignmentType,
    selectedCounselorTitle,
    selectedResponsibilities,
    isAuditor,
  ]);

  // Intercepta navegação física / botão Voltar do navegador caso haja dados alterados
  useEffect(() => {
    if (!hasDirtyData) return;

    window.history.pushState(null, "", window.location.href);

    const handlePopState = () => {
      setShowExitDialog(true);
      window.history.pushState(null, "", window.location.href);
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [hasDirtyData]);

  const handleBack = () => {
    if (hasDirtyData) {
      setShowExitDialog(true);
    } else {
      router.push("/estaca/gestao/contas");
    }
  };

  const handleConfirmExit = () => {
    setShowExitDialog(false);
    router.push("/estaca/gestao/contas");
  };

  // Toggle de responsabilidades do Sumo Conselheiro
  const handleToggleResponsibility = (code: string) => {
    setSelectedResponsibilities((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  // Salvar alterações
  const handleSaveChanges = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAccount || !originalValues) return;

    // Calcula exatamente o que mudou para compor o resumo
    const changes: string[] = [];

    if (phone.trim() !== originalValues.phone.trim()) {
      changes.push(`Telefone: ${originalValues.phone || "Não informado"} → ${phone.trim() || "Removido"}`);
    }

    if (supportDate.trim() !== originalValues.supportDate.trim()) {
      changes.push(`Data de apoio/designação: ${originalValues.supportDate || "Não informada"} → ${supportDate.trim() || "Removida"}`);
    }

    if (callingTitle !== originalValues.callingTitle) {
      changes.push(`Chamado: ${originalValues.callingTitle || "Não informado"} → ${callingTitle}`);
    }

    let updatedHc = selectedAccount.highCouncilDetails;

    if (selectedAccount.accessArea === "estaca" && callingTitle === "Sumo Conselheiro") {
      const origHc = originalValues;
      if (highCouncilUnitId !== origHc.highCouncilUnitId) {
        const origName = unitMap.get(origHc.highCouncilUnitId) || "Não definida";
        const newName = unitMap.get(highCouncilUnitId) || "Não definida";
        changes.push(`Unidade de responsabilidade: ${origName} → ${newName}`);
      }

      if (assignmentType !== origHc.assignmentType) {
        const origTypeLabel = origHc.assignmentType === "quorum_elderes" ? "Quórum de Élderes" : "Unidade";
        const newTypeLabel = assignmentType === "quorum_elderes" ? "Quórum de Élderes" : "Unidade";
        changes.push(`Tipo de designação: ${origTypeLabel} → ${newTypeLabel}`);
      }

      if (selectedCounselorTitle !== origHc.selectedCounselorTitle) {
        changes.push(`Conselheiro responsável: ${origHc.selectedCounselorTitle || "Nenhum"} → ${selectedCounselorTitle || "Nenhum"}`);
      }

      const origRespSorted = [...origHc.selectedResponsibilities].sort().join(", ");
      const newRespSorted = [...selectedResponsibilities].sort().join(", ");
      if (origRespSorted !== newRespSorted) {
        changes.push(`Responsabilidades na Estaca: [${origRespSorted || "Nenhuma"}] → [${newRespSorted || "Nenhuma"}]`);
      }

      if (isAuditor !== origHc.isAuditor) {
        changes.push(`Auditoria da Estaca: ${origHc.isAuditor ? "Sim" : "Não"} → ${isAuditor ? "Sim" : "Não"}`);
      }

      const counselorName =
        selectedCounselorTitle === "Primeiro Conselheiro da Estaca"
          ? counselors.firstCounselor.name
          : selectedCounselorTitle === "Segundo Conselheiro da Estaca"
          ? counselors.secondCounselor.name
          : "";

      updatedHc = {
        responsibleUnitId: highCouncilUnitId,
        responsibleUnitName: unitMap.get(highCouncilUnitId) || "Unidade não identificada",
        assignmentType,
        responsibleCounselorTitle: selectedCounselorTitle,
        responsibleCounselorName: counselorName || "Não registrado",
        responsibilities: selectedResponsibilities,
        isAuditor,
      };
    } else if (selectedAccount.accessArea === "estaca" && callingTitle !== "Sumo Conselheiro") {
      updatedHc = undefined;
    }

    if (changes.length === 0) {
      toast.info("Nenhuma alteração foi realizada nos dados do líder.");
      return;
    }

    setIsSubmitting(true);
    try {
      updateUserAccount(selectedAccount.id, {
        phone: phone.trim(),
        supportDate: supportDate.trim(),
        callingTitle,
        highCouncilDetails: updatedHc,
      });

      const now = new Date();
      const timeFormatted = now.toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
      });

      setSavedSummary({
        memberName: selectedAccount.memberName,
        username: selectedAccount.username,
        changes,
        timestamp: timeFormatted,
      });

      toast.success("Alterações salvas com sucesso!");
      loadData();
    } catch {
      toast.error("Erro ao salvar alterações da conta.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Remover acesso (Desativar conta)
  const handleConfirmDeactivate = () => {
    if (!selectedAccount) return;

    try {
      const success = deactivateUserAccount(selectedAccount.id);
      if (success) {
        toast.success(`Acesso de ${selectedAccount.memberName} foi removido com sucesso.`);
        loadData();
        setSelectedAccountId("");
        setSavedSummary(null);
      } else {
        toast.error("Não foi possível desativar a conta.");
      }
    } catch {
      toast.error("Erro ao remover acesso da conta.");
    } finally {
      setShowDeactivateDialog(false);
    }
  };

  // Reativar conta inativa
  const handleConfirmReactivate = () => {
    if (!accountToReactivate) return;

    try {
      const success = reactivateUserAccount(accountToReactivate.id);
      if (success) {
        toast.success(`Acesso de ${accountToReactivate.memberName} reativado com sucesso!`);
        loadData();
      } else {
        toast.error("Não foi possível reativar a conta.");
      }
    } catch {
      toast.error("Erro ao reativar acesso da conta.");
    } finally {
      setAccountToReactivate(null);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl mx-auto pb-16">
      {/* Navegação Superior */}
      <div className="space-y-1">
        <button
          type="button"
          onClick={handleBack}
          className="inline-flex items-center gap-1.5 text-sm text-on-surface-variant hover:text-on-surface mb-1 transition-colors font-medium cursor-pointer"
          id="btn-voltar-editar"
        >
          <MaterialSymbol name="arrow_back" size={18} />
          <span>Voltar</span>
        </button>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-on-surface" id="title-editar-usuario">
          Editar Usuário Existente
        </h1>
        <p className="text-sm sm:text-base text-on-surface-variant leading-relaxed">
          Ajuste chamados, responsabilidades e informações de líderes já cadastrados no Contagem+.
        </p>
      </div>

      {/* ========================================================================= */}
      {/* RESUMO DAS ALTERAÇÕES SALVAS                                              */}
      {/* ========================================================================= */}
      {savedSummary && (
        <Card className="p-5 sm:p-6 border border-emerald-500/30 bg-emerald-500/5 rounded-2xl shadow-sm space-y-4 animate-in fade-in zoom-in-95 duration-200">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <MaterialSymbol name="check_circle" size={24} />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-base sm:text-lg font-bold text-on-surface">
                Alterações Salvas com Sucesso!
              </h2>
              <p className="text-xs sm:text-sm text-on-surface-variant mt-0.5">
                Para o líder: <strong className="text-on-surface font-semibold">{savedSummary.memberName}</strong> ({savedSummary.username}) às {savedSummary.timestamp}
              </p>
            </div>
          </div>

          <div className="p-4 bg-surface rounded-xl border border-outline-variant/30 space-y-2">
            <span className="text-xs font-bold text-primary uppercase tracking-wider block">
              Resumo do que foi alterado:
            </span>
            <ul className="space-y-1 text-xs sm:text-sm text-on-surface divide-y divide-outline-variant/20">
              {savedSummary.changes.map((item, idx) => (
                <li key={idx} className="pt-1.5 first:pt-0 flex items-start gap-2">
                  <MaterialSymbol name="check" size={16} className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <span className="leading-snug">{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <SecondaryButton
              type="button"
              onClick={() => setSavedSummary(null)}
              className="text-xs py-2 px-3"
            >
              Continuar editando
            </SecondaryButton>
            <Link href="/estaca/gestao/contas">
              <PrimaryButton className="text-xs py-2 px-3">
                Concluir e voltar
              </PrimaryButton>
            </Link>
          </div>
        </Card>
      )}

      {/* ========================================================================= */}
      {/* PASSO 1: SELEÇÃO DA ÁREA E DO LÍDER                                       */}
      {/* ========================================================================= */}
      <Card className="p-5 sm:p-6 border border-outline-variant/30 rounded-2xl shadow-sm space-y-4">
        <div className="flex items-center gap-2 pb-2 border-b border-outline-variant/20">
          <span className="w-6 h-6 rounded-full bg-primary/10 text-primary font-bold text-xs flex items-center justify-center">
            1
          </span>
          <h2 className="text-base font-bold text-on-surface">
            Seleção do líder para edição
          </h2>
        </div>

        <div className="space-y-4">
          {/* Selecionar Área */}
          <div className="space-y-1.5">
            <label htmlFor={areaSelectId} className="block text-sm font-semibold text-on-surface">
              Área de atuação do líder
            </label>
            <Select
              id={areaSelectId}
              value={selectedArea}
              onChange={(e) => {
                setSelectedArea(e.target.value as "estaca" | "unidade" | "");
                setSelectedUnitId("");
                setSelectedAccountId("");
                setSavedSummary(null);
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

          {/* Se Estaca selecionada: Dropdown de líderes da Estaca */}
          {selectedArea === "estaca" && (
            <div className="space-y-1.5 animate-in fade-in duration-150">
              <label htmlFor={leaderSelectId} className="block text-sm font-semibold text-on-surface">
                Líder da Estaca
              </label>
              <Select
                id={leaderSelectId}
                value={selectedAccountId}
                onChange={(e) => setSelectedAccountId(e.target.value)}
              >
                <option value="">Selecione o líder da Estaca...</option>
                {stakeLeaders.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.memberName} — {acc.callingTitle}
                  </option>
                ))}
              </Select>
              {stakeLeaders.length === 0 && (
                <p className="text-xs text-on-surface-variant pt-1">
                  Nenhum líder da Estaca cadastrado com acesso ativo no momento.
                </p>
              )}
            </div>
          )}

          {/* Se Unidade selecionada: Dropdown de Unidade + Dropdown de Líderes */}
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
                    setSavedSummary(null);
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
                    onChange={(e) => setSelectedAccountId(e.target.value)}
                  >
                    <option value="">Selecione o líder da unidade...</option>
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
      {/* PASSO 2: FORMULÁRIO DE EDIÇÃO DO LÍDER SELECIONADO                        */}
      {/* ========================================================================= */}
      {selectedAccount && (
        <form onSubmit={handleSaveChanges} className="space-y-6 animate-in fade-in duration-200">
          <Card className="p-5 sm:p-6 border border-outline-variant/30 rounded-2xl shadow-sm space-y-5">
            <div className="flex items-center justify-between pb-2 border-b border-outline-variant/20">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-primary/10 text-primary font-bold text-xs flex items-center justify-center">
                  2
                </span>
                <h2 className="text-base font-bold text-on-surface">
                  Informações e chamado de {selectedAccount.memberName}
                </h2>
              </div>
              <span className="text-xs px-2.5 py-0.5 rounded-full font-semibold bg-surface-container-high text-on-surface-variant">
                {selectedAccount.status === "active" ? "Conta Ativa" : "Convite Pendente"}
              </span>
            </div>

            {/* Identificação não editável (Nome e Login) */}
            <div className="p-3.5 bg-surface-container-low rounded-xl border border-outline-variant/30 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <div>
                <span className="text-on-surface-variant block font-medium">Nome do Líder:</span>
                <strong className="text-on-surface text-sm">{selectedAccount.memberName}</strong>
              </div>
              <div>
                <span className="text-on-surface-variant block font-medium">Nome de Usuário (Login):</span>
                <strong className="text-on-surface font-mono text-sm">{selectedAccount.username}</strong>
              </div>
            </div>

            {/* Campos de Contato e Designação */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor={phoneInputId} className="block text-sm font-semibold text-on-surface">
                  Telefone de contato
                </label>
                <Input
                  id={phoneInputId}
                  placeholder="(31) 98888-8888"
                  value={phone}
                  onChange={(e) => setPhone(formatarMascaraTelefone(e.target.value))}
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor={dateInputId} className="block text-sm font-semibold text-on-surface">
                  Data em que foi apoiado/designado
                </label>
                <div className="relative w-full">
                  <input
                    id={dateInputId}
                    type="text"
                    inputMode="numeric"
                    placeholder="DD/MM/AAAA"
                    maxLength={10}
                    value={supportDate}
                    onChange={(e) => setSupportDate(formatarMascaraData(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-outline-variant bg-surface text-on-surface text-sm focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all placeholder:text-on-surface-variant/50"
                  />
                  <div className="absolute right-3.5 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none flex items-center justify-center">
                    <MaterialSymbol name="calendar_today" size={18} />
                  </div>
                </div>
              </div>
            </div>

            {/* Campo de Chamado */}
            <div className="space-y-1.5 pt-2 border-t border-outline-variant/20">
              <label htmlFor={callingSelectId} className="block text-sm font-semibold text-on-surface">
                Chamado
              </label>
              <Select
                id={callingSelectId}
                value={callingTitle}
                onChange={(e) => setCallingTitle(e.target.value)}
              >
                <option value="">Selecione o chamado...</option>
                {selectedAccount.accessArea === "estaca"
                  ? STAKE_CALLING_OPTIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))
                  : unitCallingOptions.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
              </Select>
            </div>

            {/* Se for Sumo Conselheiro na Estaca: configurações específicas */}
            {selectedAccount.accessArea === "estaca" && callingTitle === "Sumo Conselheiro" && (
              <div className="space-y-5 pt-3 border-t border-outline-variant/20 animate-in fade-in duration-150">
                {/* Unidade de responsabilidade */}
                <div className="space-y-1.5">
                  <label htmlFor={highCouncilUnitSelectId} className="block text-sm font-semibold text-on-surface">
                    Unidade de responsabilidade
                  </label>
                  <Select
                    id={highCouncilUnitSelectId}
                    value={highCouncilUnitId}
                    onChange={(e) => setHighCouncilUnitId(e.target.value)}
                  >
                    <option value="">Selecione a unidade...</option>
                    {units.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                  </Select>
                </div>

                {/* Tipo de designação */}
                <div className="space-y-1.5">
                  <label htmlFor={assignmentTypeSelectId} className="block text-sm font-semibold text-on-surface">
                    Tipo de designação
                  </label>
                  <Select
                    id={assignmentTypeSelectId}
                    value={assignmentType}
                    onChange={(e) =>
                      setAssignmentType(e.target.value as "unidade" | "quorum_elderes")
                    }
                  >
                    {HIGH_COUNCIL_ASSIGNMENT_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </Select>
                </div>

                {/* Conselheiro da Presidência da Estaca Responsável */}
                <div className="space-y-1.5">
                  <label htmlFor={counselorSelectId} className="block text-sm font-semibold text-on-surface">
                    Conselheiro da Presidência da Estaca responsável
                  </label>
                  <Select
                    id={counselorSelectId}
                    value={selectedCounselorTitle}
                    onChange={(e) => setSelectedCounselorTitle(e.target.value)}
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

                {/* Responsabilidades na Estaca */}
                <div className="space-y-3 pt-2">
                  <label className="block text-sm font-semibold text-on-surface">
                    Responsabilidades na Estaca
                  </label>

                  {/* Visão de Área */}
                  <div className="p-3.5 bg-surface-container-lowest border border-outline-variant/30 rounded-xl space-y-2.5">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-primary">
                      Indicadores de Foco — Visão de Área (VA)
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {AREA_VISION_RESPONSIBILITIES.map((r) => {
                        const assignedToOther =
                          assignedResponsibilities[r.code] &&
                          assignedResponsibilities[r.code].memberName !== selectedAccount.memberName;
                        const isChecked = selectedResponsibilities.includes(r.code);

                        return (
                          <div
                            key={r.code}
                            className={`flex items-center justify-between text-xs p-2 rounded-lg transition-colors ${
                              assignedToOther
                                ? "opacity-50 bg-surface-container-low cursor-not-allowed"
                                : "hover:bg-surface-container-low"
                            }`}
                          >
                            <Checkbox
                              id={`check-va-${r.code}`}
                              label={r.label}
                              checked={isChecked}
                              disabled={Boolean(assignedToOther)}
                              onChange={() => handleToggleResponsibility(r.code)}
                            />
                            {assignedToOther && (
                              <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400 shrink-0 ml-2">
                                ({assignedResponsibilities[r.code].memberName})
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Relatórios Trimestrais */}
                  <div className="p-3.5 bg-surface-container-lowest border border-outline-variant/30 rounded-xl space-y-2.5">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-primary">
                      Relatórios Trimestrais (RT)
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {QUARTERLY_REPORT_RESPONSIBILITIES.map((r) => {
                        const assignedToOther =
                          assignedResponsibilities[r.code] &&
                          assignedResponsibilities[r.code].memberName !== selectedAccount.memberName;
                        const isChecked = selectedResponsibilities.includes(r.code);

                        return (
                          <div
                            key={r.code}
                            className={`flex items-center justify-between text-xs p-2 rounded-lg transition-colors ${
                              assignedToOther
                                ? "opacity-50 bg-surface-container-low cursor-not-allowed"
                                : "hover:bg-surface-container-low"
                            }`}
                          >
                            <Checkbox
                              id={`check-rt-${r.code}`}
                              label={r.label}
                              checked={isChecked}
                              disabled={Boolean(assignedToOther)}
                              onChange={() => handleToggleResponsibility(r.code)}
                            />
                            {assignedToOther && (
                              <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400 shrink-0 ml-2">
                                ({assignedResponsibilities[r.code].memberName})
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Mordomias / Organizações */}
                  <div className="p-3.5 bg-surface-container-lowest border border-outline-variant/30 rounded-xl space-y-2.5">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-primary">
                      Mordomias / Organizações
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {STEWARDSHIP_ORGANIZATIONS.map((r) => {
                        const assignedToOther =
                          assignedResponsibilities[r.code] &&
                          assignedResponsibilities[r.code].memberName !== selectedAccount.memberName;
                        const isChecked = selectedResponsibilities.includes(r.code);

                        return (
                          <div
                            key={r.code}
                            className={`flex items-center justify-between text-xs p-2 rounded-lg transition-colors ${
                              assignedToOther
                                ? "opacity-50 bg-surface-container-low cursor-not-allowed"
                                : "hover:bg-surface-container-low"
                            }`}
                          >
                            <Checkbox
                              id={`check-stew-${r.code}`}
                              label={r.label}
                              checked={isChecked}
                              disabled={Boolean(assignedToOther)}
                              onChange={() => handleToggleResponsibility(r.code)}
                            />
                            {assignedToOther && (
                              <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400 shrink-0 ml-2">
                                ({assignedResponsibilities[r.code].memberName})
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Auditoria da Estaca */}
                <div className="pt-2 border-t border-outline-variant/20">
                  <Switch
                    id="switch-auditoria-edit"
                    label="Faz parte da Auditoria da Estaca?"
                    description="Permite acompanhar os relatórios e reuniões de auditoria."
                    checked={isAuditor}
                    onChange={(e) => setIsAuditor(e.target.checked)}
                  />
                </div>
              </div>
            )}

            {/* Ações do Formulário */}
            <div className="pt-4 border-t border-outline-variant/20 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              {/* Botão de Remover Acesso */}
              <button
                type="button"
                onClick={() => setShowDeactivateDialog(true)}
                className="text-xs py-2.5 px-4 rounded-xl border border-rose-300 dark:border-rose-900/50 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                title="Remover acesso do líder"
              >
                <MaterialSymbol name="person_remove" size={18} />
                <span>Remover acesso deste líder</span>
              </button>

              {/* Botão Salvar */}
              <PrimaryButton
                type="submit"
                disabled={isSubmitting}
                className="py-2.5 px-6 text-sm flex items-center justify-center gap-1.5"
              >
                <MaterialSymbol name="save" size={18} />
                <span>{isSubmitting ? "Salvando..." : "Salvar alterações"}</span>
              </PrimaryButton>
            </div>
          </Card>
        </form>
      )}

      {/* ========================================================================= */}
      {/* SEÇÃO INFERIOR: CONTAS INATIVAS / ACESSOS REMOVIDOS                       */}
      {/* ========================================================================= */}
      <section className="space-y-4 pt-6 border-t border-outline-variant/30">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-surface-container-high text-on-surface-variant flex items-center justify-center">
              <MaterialSymbol name="person_off" size={20} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-on-surface">
                Contas Inativas e Acessos Removidos
              </h2>
              <p className="text-xs sm:text-sm text-on-surface-variant">
                Líderes cujo acesso foi desativado. Eles podem ser reativados a qualquer momento.
              </p>
            </div>
          </div>
          <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant">
            {inactiveAccounts.length}
          </span>
        </div>

        {inactiveAccounts.length === 0 ? (
          <Card className="p-6 text-center border border-dashed border-outline-variant/40 rounded-2xl bg-surface-container-lowest">
            <p className="text-xs sm:text-sm text-on-surface-variant">
              Nenhuma conta inativa no momento. Todos os líderes cadastrados possuem acesso ativo.
            </p>
          </Card>
        ) : (
          <div className="space-y-3">
            {inactiveAccounts.map((acc) => (
              <Card
                key={acc.id}
                className="p-4 sm:p-5 border border-outline-variant/30 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm bg-surface-container-lowest/50"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-on-surface text-base">
                      {acc.memberName}
                    </span>
                    <span className="text-xs px-2 py-0.5 rounded-full font-mono bg-surface-container-high text-on-surface-variant">
                      {acc.username}
                    </span>
                    <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-500/10 text-slate-700 dark:text-slate-400 border border-slate-500/20">
                      Acesso Inativo
                    </span>
                  </div>

                  <div className="text-xs sm:text-sm text-on-surface-variant flex flex-wrap gap-x-4 gap-y-1">
                    <span>
                      <strong className="text-on-surface font-medium">Último Chamado:</strong> {acc.callingTitle}
                    </span>
                    <span>
                      <strong className="text-on-surface font-medium">Área:</strong>{" "}
                      {acc.accessArea === "estaca" ? "Estaca Contagem" : acc.memberUnitName || "Unidade"}
                    </span>
                  </div>
                </div>

                <div className="self-end sm:self-center shrink-0">
                  <SecondaryButton
                    onClick={() => setAccountToReactivate(acc)}
                    className="text-xs py-1.5 px-3 inline-flex items-center gap-1.5 text-primary border-primary/30 hover:bg-primary/5"
                  >
                    <MaterialSymbol name="how_to_reg" size={16} />
                    <span>Reativar acesso</span>
                  </SecondaryButton>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* ========================================================================= */}
      {/* DIÁLOGOS DE CONFIRMAÇÃO                                                   */}
      {/* ========================================================================= */}

      {/* 1. Confirmar saída com dados alterados */}
      <ConfirmDialog
        isOpen={showExitDialog}
        title="Descartar alterações?"
        description="Você possui alterações não salvas neste líder. Se voltar agora, todas as modificações serão perdidas."
        confirmText="Descartar e voltar"
        cancelText="Continuar editando"
        isDestructive={true}
        onConfirm={handleConfirmExit}
        onCancel={() => setShowExitDialog(false)}
      />

      {/* 2. Confirmar remoção de acesso (Desativação) */}
      <ConfirmDialog
        isOpen={showDeactivateDialog}
        title="Remover acesso do líder?"
        description={`Tem certeza que deseja remover o acesso de ${selectedAccount?.memberName || "este líder"}? O líder não conseguirá mais entrar no Contagem+ e a conta ficará inativa. Você poderá reativá-la a qualquer momento na seção abaixo.`}
        confirmText="Remover acesso"
        cancelText="Cancelar"
        isDestructive={true}
        onConfirm={handleConfirmDeactivate}
        onCancel={() => setShowDeactivateDialog(false)}
      />

      {/* 3. Confirmar reativação de acesso */}
      <ConfirmDialog
        isOpen={Boolean(accountToReactivate)}
        title="Reativar acesso do líder?"
        description={`Deseja reativar o acesso de ${accountToReactivate?.memberName || "este líder"}? A conta voltará ao estado ativo e o líder poderá acessar o Contagem+ com suas credenciais.`}
        confirmText="Reativar acesso"
        cancelText="Cancelar"
        isDestructive={false}
        onConfirm={handleConfirmReactivate}
        onCancel={() => setAccountToReactivate(null)}
      />
    </div>
  );
}
