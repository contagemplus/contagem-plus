"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  BackButton,
  Card,
  FilterChip,
  Input,
  InsightCard,
  MaterialSymbol,
  PrimaryButton,
  SecondaryButton,
  Select,
  StatusChip,
  toast,
} from "@/components/design-system";
import { useSafeAuth } from "@/components/auth-provider";
import { GestaoModuleGuard } from "@/components/stake/management/gestao-module-guard";
import { useStakeScope } from "@/components/stake/management/stake-scope-provider";
import { useDbSubscribe } from "@/lib/hooks/useDbSubscribe";
import { db } from "@/lib/storage";
import { CONTAGEM_STAKE_ID } from "@/lib/services/stakes";
import { hydrateLocalStoreFromSupabase } from "@/lib/supabase/client-hydrator";
import type {
  NormalizedSpreadsheetMember,
  PhoneNormalizationStatus,
  SpreadsheetImportIssue,
  SpreadsheetImportSummary,
} from "@/lib/migration/spreadsheet-members";
import type { AttendanceGroup, Member } from "@/lib/types";

interface PreviewRow {
  sourceRow: number;
  fullName: string;
  gender: "M" | "F";
  birthDate: string | null;
  birthDay: number | null;
  birthMonth: number | null;
  birthYear: number | null;
  attendanceGroup: string | null;
  phone: string | null;
  phoneStatus: PhoneNormalizationStatus;
}

interface PreviewResponse {
  ok: true;
  mode: "preview";
  unitName: string;
  defaultDdd: string;
  classifyYearlessAsAdult: boolean;
  summary: SpreadsheetImportSummary;
  issuesCount: number;
  issues: SpreadsheetImportIssue[];
  previewRows: PreviewRow[];
}

interface ApplyResponse {
  ok: true;
  mode: "apply";
  backend: "supabase" | "local";
  unitId?: string;
  unitName: string;
  unitSlug?: string;
  unitCreated?: boolean;
  createUnit?: boolean;
  importedCount?: number;
  summary: SpreadsheetImportSummary;
  issuesCount: number;
  members?: NormalizedSpreadsheetMember[];
}

type ImportStep = "upload" | "preview" | "done";
type UnitTargetMode = "existing" | "new";

const MAX_CLIENT_FILE_BYTES = 2 * 1024 * 1024;

function formatBirthPreview(row: PreviewRow): string {
  if (row.birthDate) {
    const [y, m, d] = row.birthDate.split("-");
    if (y && m && d) return `${d}/${m}/${y}`;
    return row.birthDate;
  }
  if (row.birthDay && row.birthMonth) {
    return `${String(row.birthDay).padStart(2, "0")}/${String(row.birthMonth).padStart(2, "0")} (sem ano)`;
  }
  return "Não informada";
}

function getPhoneBadge(status: PhoneNormalizationStatus): {
  label: string;
  variant: "success" | "info" | "warning" | "neutral";
} | null {
  switch (status) {
    case "normalized_added_ddd_and_9":
    case "normalized_added_ddd_mobile":
    case "normalized_added_ddd_landline":
    case "normalized_added_9":
      return { label: "Ajustado", variant: "info" };
    case "discarded_invalid":
    case "discarded_suspect_other_ddd_10_digit":
      return { label: "Descartado", variant: "warning" };
    case "valid_other_ddd_mobile":
    case "valid_other_ddd_landline":
      return { label: "Outro DDD", variant: "neutral" };
    default:
      return null;
  }
}

export default function ImportarMembrosPlanilhaPage() {
  const { user } = useSafeAuth();
  const { stake, units } = useStakeScope();
  const dbTick = useDbSubscribe();

  const stakeId = stake?.id || user?.stakeId || CONTAGEM_STAKE_ID;
  const stakeName = stake?.name || "Estaca";

  const activeUnits = useMemo(() => {
    void dbTick;
    const list = units.length > 0 ? units : db.getUnitsByStake(stakeId);
    return list
      .filter((u) => u.active !== false)
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  }, [units, stakeId, dbTick]);

  const [step, setStep] = useState<ImportStep>("upload");
  const [targetMode, setTargetMode] = useState<UnitTargetMode>("new");
  const [selectedUnitId, setSelectedUnitId] = useState("");
  const [newUnitName, setNewUnitName] = useState("");
  const [defaultDdd, setDefaultDdd] = useState("31");
  const [classifyYearlessAsAdult, setClassifyYearlessAsAdult] = useState(true);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [isDownloadingTemplate, setIsDownloadingTemplate] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [previewData, setPreviewData] = useState<PreviewResponse | null>(null);
  const [issuesExpanded, setIssuesExpanded] = useState(false);
  const [doneResult, setDoneResult] = useState<{
    unitName: string;
    importedCount: number;
    unitCreated: boolean;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputId = useId();
  const unitSelectId = useId();
  const newUnitInputId = useId();
  const dddInputId = useId();
  const adultCheckboxId = useId();
  const issuesRegionId = useId();

  useEffect(() => {
    if (activeUnits.length > 0 && !selectedUnitId) {
      setSelectedUnitId(activeUnits[0].id);
      setTargetMode("existing");
    } else if (activeUnits.length === 0) {
      setTargetMode("new");
    }
  }, [activeUnits, selectedUnitId]);

  const resolvedUnitName =
    targetMode === "existing"
      ? activeUnits.find((u) => u.id === selectedUnitId)?.name || ""
      : newUnitName.trim();

  const totalNormalizedPhones = useMemo(() => {
    if (!previewData) return 0;
    const p = previewData.summary.phones;
    return (
      p.normalized_added_ddd_and_9 +
      p.normalized_added_ddd_mobile +
      p.normalized_added_ddd_landline +
      p.normalized_added_9
    );
  }, [previewData]);

  const totalDiscardedPhones = useMemo(() => {
    if (!previewData) return 0;
    const p = previewData.summary.phones;
    return p.discarded_invalid + p.discarded_suspect_other_ddd_10_digit;
  }, [previewData]);

  const buildFormData = (mode: "preview" | "apply"): FormData | null => {
    if (!selectedFile) {
      setErrorMessage("Selecione um arquivo .xlsx ou .csv.");
      return null;
    }
    if (selectedFile.size > MAX_CLIENT_FILE_BYTES) {
      setErrorMessage("O arquivo excede o limite máximo de 2 MB.");
      return null;
    }
    if (!resolvedUnitName) {
      setErrorMessage(
        targetMode === "existing"
          ? "Selecione uma unidade de destino."
          : "Informe o nome da nova unidade (ex.: Ala Eldorado)."
      );
      return null;
    }

    const fd = new FormData();
    fd.append("file", selectedFile);
    fd.append("mode", mode);
    fd.append("unitName", resolvedUnitName);
    fd.append("defaultDdd", defaultDdd.replace(/\D/g, "").slice(0, 2) || "31");
    fd.append("classifyYearlessAsAdult", String(classifyYearlessAsAdult));
    if (targetMode === "existing" && selectedUnitId) {
      fd.append("unitId", selectedUnitId);
      fd.append("createUnit", "false");
    } else {
      fd.append("createUnit", "true");
    }
    return fd;
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMessage(null);
    const file = event.target.files?.[0] || null;
    if (!file) {
      setSelectedFile(null);
      return;
    }
    const lower = file.name.toLowerCase();
    if (!lower.endsWith(".xlsx") && !lower.endsWith(".csv")) {
      setSelectedFile(null);
      setErrorMessage("Formato inválido. Envie uma planilha .xlsx ou .csv.");
      return;
    }
    if (file.size > MAX_CLIENT_FILE_BYTES) {
      setSelectedFile(null);
      setErrorMessage("O arquivo excede o limite máximo de 2 MB.");
      return;
    }
    setSelectedFile(file);
  };

  const handleDownloadTemplate = async () => {
    setIsDownloadingTemplate(true);
    try {
      const response = await fetch("/api/members/import-spreadsheet", {
        method: "GET",
        credentials: "same-origin",
      });
      if (!response.ok) {
        const err = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(err?.error || "Não foi possível baixar o modelo.");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "modelo-importacao-membros.xlsx";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      toast.success("Planilha modelo baixada com sucesso.");
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Erro ao baixar o modelo.";
      toast.error(message);
    } finally {
      setIsDownloadingTemplate(false);
    }
  };

  const handlePreview = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    const fd = buildFormData("preview");
    if (!fd) return;

    setIsLoadingPreview(true);
    try {
      const response = await fetch("/api/members/import-spreadsheet", {
        method: "POST",
        credentials: "same-origin",
        body: fd,
      });
      const json = (await response.json().catch(() => null)) as
        | PreviewResponse
        | { error?: string }
        | null;

      if (!response.ok || !json || !("ok" in json) || !json.ok) {
        throw new Error(
          (json && "error" in json && json.error) || "Não foi possível analisar a planilha."
        );
      }

      setPreviewData(json);
      setIssuesExpanded(json.issuesCount > 0 && json.summary.validMembers === 0);
      setStep("preview");
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Erro ao analisar a planilha.";
      setErrorMessage(message);
      toast.error(message);
    } finally {
      setIsLoadingPreview(false);
    }
  };

  const handleConfirmImport = async () => {
    setErrorMessage(null);
    const fd = buildFormData("apply");
    if (!fd) return;

    setIsApplying(true);
    try {
      const response = await fetch("/api/members/import-spreadsheet", {
        method: "POST",
        credentials: "same-origin",
        body: fd,
      });
      const json = (await response.json().catch(() => null)) as
        | ApplyResponse
        | { error?: string }
        | null;

      if (!response.ok || !json || !("ok" in json) || !json.ok) {
        throw new Error(
          (json && "error" in json && json.error) || "Não foi possível concluir a importação."
        );
      }

      let importedCount = json.importedCount ?? json.summary.validMembers;
      let unitCreated = Boolean(json.unitCreated);

      if (json.backend === "local" && Array.isArray(json.members)) {
        const nowIso = new Date().toISOString();
        let localUnit = activeUnits.find(
          (u) =>
            (json.unitId && u.id === json.unitId) ||
            u.name.trim().toLocaleLowerCase("pt-BR") ===
              json.unitName.trim().toLocaleLowerCase("pt-BR")
        );

        if (!localUnit) {
          const newId = `unit-${json.unitSlug || Date.now()}`;
          localUnit = {
            id: newId,
            name: json.unitName,
            active: true,
            stakeId,
          };
          db.saveUnit(localUnit);
          unitCreated = true;
        }

        const existingNames = new Set(
          db
            .getMembers()
            .filter((m) => m.unitId === localUnit.id)
            .map((m) => `${m.fullName.toLowerCase()}|${m.gender}|${m.birthYear ?? ""}|${m.birthMonth ?? ""}|${m.birthDay ?? ""}`)
        );

        let added = 0;
        for (const item of json.members) {
          const key = `${item.fullName.toLowerCase()}|${item.gender}|${item.birthYear ?? ""}|${item.birthMonth ?? ""}|${item.birthDay ?? ""}`;
          if (existingNames.has(key)) continue;
          existingNames.add(key);

          const member: Member = {
            id: item.legacyId,
            unitId: localUnit.id,
            fullName: item.fullName,
            gender: item.gender,
            birthDate: item.birthDate || undefined,
            birthDay: item.birthDay,
            birthMonth: item.birthMonth,
            birthYear: item.birthYear,
            ageRange: undefined,
            adultOrganizationManual: item.adultOrganizationManual,
            attendanceGroup: (item.attendanceGroup || undefined) as AttendanceGroup | undefined,
            phone: item.phone || undefined,
            participatesInAttendance: true,
            isFriendOfChurch: false,
            memberStatus: "membro",
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          db.saveMember(member);
          added += 1;
        }
        importedCount = added;
      } else if (json.backend === "supabase" && user) {
        await hydrateLocalStoreFromSupabase(
          {
            userId: user.id,
            username: user.username,
            role: user.role,
            stakeId,
            unitId: user.unitId,
          },
          { force: true }
        );
      }

      setDoneResult({
        unitName: json.unitName,
        importedCount,
        unitCreated,
      });
      setStep("done");
      toast.success(`Importação concluída: ${importedCount} membros processados.`);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Erro ao importar os membros.";
      setErrorMessage(message);
      toast.error(message);
    } finally {
      setIsApplying(false);
    }
  };

  const handleReset = () => {
    setStep("upload");
    setPreviewData(null);
    setDoneResult(null);
    setSelectedFile(null);
    setNewUnitName("");
    setErrorMessage(null);
    setIssuesExpanded(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  return (
    <GestaoModuleGuard
      cardId="base_dados_backup"
      requiredLevel="edit"
      backHref="/estaca/gestao/base-dados"
      title="Acesso restrito"
      description="A importação de planilhas de membros é exclusiva para líderes da Estaca com acesso geral."
    >
      <div
        className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto"
        id="importar-membros-planilha-page"
      >
        <div className="space-y-3 pt-1">
          <BackButton href="/estaca/gestao/base-dados" />
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
            <div className="min-w-0">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-on-surface">
                Importar Membros por Planilha
              </h1>
              <p className="text-sm sm:text-base text-on-surface-variant mt-0.5 leading-relaxed">
                Envie um arquivo <strong>.xlsx</strong> ou <strong>.csv</strong> por unidade da{" "}
                {stakeName}. O sistema revisa nomes, datas e telefones antes de gravar.
              </p>
            </div>
            <StatusChip label="Estaca · Acesso geral" variant="info" size="sm" />
          </div>
        </div>

        {/* Indicador simples de etapas */}
        <div
          className="flex flex-wrap items-center gap-2"
          aria-label="Etapas da importação"
        >
          <StatusChip
            label="1. Arquivo"
            variant={step === "upload" ? "info" : "success"}
            size="sm"
          />
          <StatusChip
            label="2. Prévia"
            variant={step === "preview" ? "info" : step === "done" ? "success" : "neutral"}
            size="sm"
          />
          <StatusChip
            label="3. Concluído"
            variant={step === "done" ? "success" : "neutral"}
            size="sm"
          />
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-error-container text-on-error-container text-sm font-medium"
          >
            <MaterialSymbol name="error" size={20} className="shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* ETAPA 1: Upload e configurações */}
        {step === "upload" && (
          <form onSubmit={handlePreview} className="flex flex-col gap-3.5">
            <Card className="p-4 sm:p-6 border border-outline-variant/40 rounded-2xl bg-surface space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-outline-variant/25 pb-4">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-full bg-info-container text-on-info-container flex items-center justify-center shrink-0">
                    <MaterialSymbol name="upload_file" size={22} />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base sm:text-lg font-bold text-on-surface">
                      Dados da Unidade e Planilha
                    </h2>
                    <p className="text-xs sm:text-sm text-on-surface-variant mt-0.5">
                      Aceita nomes no formato <em>Sobrenome, Nome</em>, datas com ou sem ano e
                      telefones sem DDD.
                    </p>
                  </div>
                </div>
                <SecondaryButton
                  type="button"
                  id="btn-download-members-template"
                  iconLeft="download"
                  isLoading={isDownloadingTemplate}
                  onClick={handleDownloadTemplate}
                  className="w-full sm:w-auto justify-center shrink-0 min-h-[44px]"
                >
                  Baixar modelo (.xlsx)
                </SecondaryButton>
              </div>

              {/* Seleção ou criação da unidade */}
              <div className="space-y-2.5">
                <span className="block text-sm font-semibold text-on-surface">
                  Unidade de destino
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {activeUnits.length > 0 && (
                    <FilterChip
                      label="Selecionar unidade existente"
                      isSelected={targetMode === "existing"}
                      onClick={() => setTargetMode("existing")}
                    />
                  )}
                  <FilterChip
                    label="Criar nova unidade"
                    isSelected={targetMode === "new"}
                    onClick={() => setTargetMode("new")}
                  />
                </div>

                {targetMode === "existing" && activeUnits.length > 0 ? (
                  <Select
                    id={unitSelectId}
                    label="Unidade cadastrada"
                    value={selectedUnitId}
                    onChange={(e) => setSelectedUnitId(e.target.value)}
                    options={activeUnits.map((u) => ({ value: u.id, label: u.name }))}
                  />
                ) : (
                  <Input
                    id={newUnitInputId}
                    label="Nome da nova unidade"
                    placeholder="Ex.: Ala Eldorado ou Ramo Centro"
                    value={newUnitName}
                    onChange={(e) => setNewUnitName(e.target.value)}
                    helperText="Se começar com 'Ramo ', será criada como Ramo; caso contrário, como Ala."
                  />
                )}
              </div>

              {/* DDD padrão e classificação sem ano */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 items-start">
                <Input
                  id={dddInputId}
                  label="DDD padrão"
                  inputMode="numeric"
                  maxLength={2}
                  value={defaultDdd}
                  onChange={(e) => setDefaultDdd(e.target.value.replace(/\D/g, "").slice(0, 2))}
                  helperText="Usado quando o telefone vier sem DDD."
                />
                <div className="sm:col-span-2 pt-0 sm:pt-7">
                  <label
                    htmlFor={adultCheckboxId}
                    className="flex items-start gap-3 p-3 rounded-xl border border-outline-variant/40 bg-surface-container-low cursor-pointer min-h-[44px]"
                  >
                    <input
                      id={adultCheckboxId}
                      type="checkbox"
                      checked={classifyYearlessAsAdult}
                      onChange={(e) => setClassifyYearlessAsAdult(e.target.checked)}
                      className="mt-0.5 w-5 h-5 accent-primary shrink-0"
                    />
                    <span className="text-xs sm:text-sm text-on-surface leading-snug">
                      Classificar membros sem ano de nascimento como <strong>Adulto</strong> (M →
                      Quórum de élderes, F → Sociedade de Socorro).
                    </span>
                  </label>
                </div>
              </div>

              {/* Arquivo .xlsx ou .csv */}
              <div className="space-y-2">
                <label
                  htmlFor={fileInputId}
                  className="block text-sm font-semibold text-on-surface"
                >
                  Arquivo da planilha (.xlsx ou .csv)
                </label>
                <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 p-3.5 rounded-2xl border border-dashed border-outline-variant bg-surface-container-low">
                  <input
                    ref={fileInputRef}
                    id={fileInputId}
                    type="file"
                    accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
                    onChange={handleFileChange}
                    className="block w-full text-sm text-on-surface file:mr-3 file:min-h-[44px] file:px-4 file:rounded-xl file:border-0 file:bg-info-container file:text-on-info-container file:font-semibold file:cursor-pointer"
                  />
                </div>
                <p className="text-xs text-on-surface-variant">
                  Tamanho máximo: 2 MB (até 5.000 linhas). O arquivo é processado somente em memória
                  e não fica salvo no servidor.
                </p>
              </div>

              <InsightCard
                intent="info"
                icon="shield"
                title="Privacidade e higienização automática"
                description="Telefones sem sentido ou inválidos são descartados automaticamente sem impedir a importação do membro. Nomes e telefones nunca são gravados em logs."
              />

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-2 border-t border-outline-variant/25">
                <PrimaryButton
                  type="submit"
                  id="btn-preview-spreadsheet"
                  iconLeft="fact_check"
                  isLoading={isLoadingPreview}
                  disabled={!selectedFile || !resolvedUnitName}
                  className="w-full sm:w-auto justify-center min-h-[44px]"
                >
                  Analisar planilha
                </PrimaryButton>
              </div>
            </Card>
          </form>
        )}

        {/* ETAPA 2: Prévia antes de confirmar */}
        {step === "preview" && previewData && (
          <div className="flex flex-col gap-3.5">
            <Card className="p-4 sm:p-6 border border-outline-variant/40 rounded-2xl bg-surface space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-full bg-info-container text-on-info-container flex items-center justify-center shrink-0">
                    <MaterialSymbol name="fact_check" size={22} />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base sm:text-lg font-bold text-on-surface">
                      Prévia da Importação — {previewData.unitName}
                    </h2>
                    <p className="text-xs sm:text-sm text-on-surface-variant">
                      Confira o resumo abaixo antes de confirmar a gravação no banco de dados.
                    </p>
                  </div>
                </div>
                {targetMode === "new" && (
                  <StatusChip label="Nova unidade" variant="info" size="sm" />
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 rounded-xl bg-success-container text-on-success-container text-center">
                  <span className="text-xl font-extrabold tabular-nums block">
                    {previewData.summary.validMembers}
                  </span>
                  <span className="text-xs font-semibold">Válidos</span>
                </div>
                <div className="p-3 rounded-xl bg-info-container text-on-info-container text-center">
                  <span className="text-xl font-extrabold tabular-nums block">
                    {previewData.summary.classifiedAsAdultFallback}
                  </span>
                  <span className="text-xs font-semibold">Adultos (sem ano)</span>
                </div>
                <div className="p-3 rounded-xl bg-neutral-container text-on-neutral-container text-center">
                  <span className="text-xl font-extrabold tabular-nums block">
                    {totalNormalizedPhones}
                  </span>
                  <span className="text-xs font-semibold">Telefones ajustados</span>
                </div>
                <div className="p-3 rounded-xl bg-warning-container text-on-warning-container text-center">
                  <span className="text-xl font-extrabold tabular-nums block">
                    {totalDiscardedPhones + previewData.summary.invalidRowsSkipped + previewData.summary.duplicatesInFile}
                  </span>
                  <span className="text-xs font-semibold">Avisos / descartes</span>
                </div>
              </div>

              <InsightCard
                intent="info"
                icon="info"
                title="Resumo de datas e duplicidades"
                description={`Com ano completo: ${previewData.summary.withFullBirthDate} · Só dia/mês: ${previewData.summary.withYearlessBirthDate} · Sem data: ${previewData.summary.withoutBirthDate} · Duplicatas removidas: ${previewData.summary.duplicatesInFile} · Linhas ignoradas: ${previewData.summary.invalidRowsSkipped}.`}
              />

              {/* Amostra dos primeiros registros */}
              {previewData.previewRows.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-sm font-bold text-on-surface">
                    Amostra dos primeiros {previewData.previewRows.length} registros padronizados
                  </h3>
                  <div className="divide-y divide-outline-variant/25 rounded-2xl border border-outline-variant/35 overflow-hidden">
                    {previewData.previewRows.map((row) => {
                      const badge = getPhoneBadge(row.phoneStatus);
                      return (
                        <div
                          key={`${row.sourceRow}-${row.fullName}`}
                          className="p-3 bg-surface flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold text-on-surface">
                                {row.fullName}
                              </span>
                              <StatusChip
                                label={row.gender === "M" ? "M" : "F"}
                                variant="neutral"
                                size="sm"
                              />
                              {row.attendanceGroup && (
                                <StatusChip
                                  label={row.attendanceGroup}
                                  variant="info"
                                  size="sm"
                                />
                              )}
                            </div>
                            <p className="text-xs text-on-surface-variant mt-0.5">
                              Linha {row.sourceRow} · Nascimento: {formatBirthPreview(row)}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <span className="text-xs font-medium text-on-surface tabular-nums">
                              {row.phone || "Sem telefone"}
                            </span>
                            {badge && (
                              <StatusChip
                                label={badge.label}
                                variant={badge.variant}
                                size="sm"
                              />
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Avisos por linha (sem vazar nomes/telefones) */}
              {previewData.issuesCount > 0 && (
                <div className="rounded-2xl border border-outline-variant/35 overflow-hidden">
                  <h3 className="m-0">
                    <button
                      type="button"
                      aria-expanded={issuesExpanded}
                      aria-controls={issuesRegionId}
                      onClick={() => setIssuesExpanded((prev) => !prev)}
                      className="w-full min-h-[44px] px-4 py-3 bg-warning-container text-on-warning-container flex items-center justify-between gap-2 text-left font-semibold text-sm cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <MaterialSymbol name="warning" size={18} />
                        Ver avisos e descartes por linha ({previewData.issuesCount})
                      </span>
                      <MaterialSymbol
                        name={issuesExpanded ? "expand_less" : "expand_more"}
                        size={20}
                      />
                    </button>
                  </h3>
                  {issuesExpanded && (
                    <div
                      id={issuesRegionId}
                      className="max-h-64 overflow-y-auto divide-y divide-outline-variant/25 bg-surface p-3 space-y-1"
                    >
                      {previewData.issues.map((issue, idx) => (
                        <div key={`${issue.row}-${issue.code}-${idx}`} className="pt-2 first:pt-0 text-xs">
                          <span className="font-bold text-on-surface">Linha {issue.row}</span>
                          <span className="text-on-surface-variant">
                            {" "}
                            · {issue.detail}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-col-reverse sm:flex-row sm:justify-between gap-2.5 pt-3 border-t border-outline-variant/25">
                <SecondaryButton
                  type="button"
                  iconLeft="arrow_back"
                  disabled={isApplying}
                  onClick={() => {
                    setStep("upload");
                    setErrorMessage(null);
                  }}
                  className="w-full sm:w-auto justify-center min-h-[44px]"
                >
                  Voltar e ajustar
                </SecondaryButton>

                <PrimaryButton
                  type="button"
                  id="btn-confirm-import-spreadsheet"
                  iconLeft="check_circle"
                  isLoading={isApplying}
                  disabled={previewData.summary.validMembers === 0}
                  onClick={handleConfirmImport}
                  className="w-full sm:w-auto justify-center min-h-[44px]"
                >
                  Confirmar importação ({previewData.summary.validMembers})
                </PrimaryButton>
              </div>
            </Card>
          </div>
        )}

        {/* ETAPA 3: Sucesso */}
        {step === "done" && doneResult && (
          <Card className="p-5 sm:p-6 border border-outline-variant/40 rounded-2xl bg-surface space-y-4">
            <div className="flex items-start gap-3.5">
              <div className="w-12 h-12 rounded-full bg-success-container text-on-success-container flex items-center justify-center shrink-0">
                <MaterialSymbol name="check_circle" size={26} />
              </div>
              <div className="min-w-0">
                <h2 className="text-lg sm:text-xl font-bold text-on-surface">
                  Importação concluída
                </h2>
                <p className="text-sm text-on-surface-variant mt-1 leading-relaxed">
                  <strong>{doneResult.importedCount}</strong> membros foram salvos em{" "}
                  <strong>{doneResult.unitName}</strong>
                  {doneResult.unitCreated ? " (unidade criada automaticamente)" : ""}.
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-2 border-t border-outline-variant/25">
              <Link
                href="/estaca/gestao/unidades"
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl bg-primary text-on-primary font-semibold text-sm hover:opacity-95 transition-opacity"
              >
                <MaterialSymbol name="apartment" size={18} />
                Ver unidades da Estaca
              </Link>
              <SecondaryButton
                type="button"
                iconLeft="upload_file"
                onClick={handleReset}
                className="w-full sm:w-auto justify-center min-h-[44px]"
              >
                Importar outra ala
              </SecondaryButton>
            </div>
          </Card>
        )}
      </div>
    </GestaoModuleGuard>
  );
}
