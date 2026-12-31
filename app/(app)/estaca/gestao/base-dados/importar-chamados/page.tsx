"use client";

import React, { Suspense, useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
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
import { formatCallingTitle } from "@/lib/utils/name-formatting";
import { MemberAutocomplete } from "@/components/unit/member-autocomplete";
import { StakeMemberAutocomplete } from "@/components/stake/stake-member-autocomplete";
import {
  MAX_CALLINGS_SPREADSHEET_BYTES,
  analyzeCallingsImport,
  buildCallingsImportApplyItems,
  buildCallingsImportMutations,
  type AnalyzedCallingRow,
  type CallingComparisonStatus,
  type CallingImportAction,
  type CallingImportDecision,
  type CallingsImportAnalysis,
  type CallingsImportScope,
  type ParsedCallingsSpreadsheet,
} from "@/lib/migration/spreadsheet-callings-core";
import type { Member, Unit, UnitCalling } from "@/lib/types";
import { cn } from "@/lib/utils";

type ImportStep = "upload" | "review" | "done";
type ReviewTab = "comparison" | "pending" | "redundant";

interface PreviewApiResponse {
  ok: true;
  mode: "preview";
  backend: "supabase" | "local";
  scope?: CallingsImportScope;
  unitId?: string;
  parsed?: ParsedCallingsSpreadsheet;
  analysis?: CallingsImportAnalysis;
  existingCallings?: UnitCalling[];
  members?: Array<{
    id: string;
    fullName: string;
    unitId: string;
    unitName: string;
    gender?: "M" | "F";
  }>;
  units?: Array<{ id: string; name: string }>;
}

interface ApplyApiResponse {
  ok: true;
  mode: "apply";
  backend: "supabase" | "local";
  scope: CallingsImportScope;
  unitId?: string;
  unitName?: string;
  updatedCount?: number;
  createdCount?: number;
}

function formatDateBr(iso?: string | null): string {
  if (!iso) return "";
  const [y, m, d] = iso.slice(0, 10).split("-");
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

function comparisonBadge(
  status: CallingComparisonStatus,
  action: CallingImportAction
): { label: string; variant: "success" | "info" | "warning" | "neutral" } {
  if (action === "ignore") {
    return { label: "Ignorado", variant: "neutral" };
  }
  switch (status) {
    case "new_assignment":
      return { label: "Novo preenchimento", variant: "success" };
    case "updated_member":
      return { label: "Troca de líder", variant: "warning" };
    case "updated_date":
      return { label: "Atualiza apoio", variant: "info" };
    case "extra_slot":
      return { label: "Vaga adicional", variant: "info" };
    case "new_custom":
      return { label: action === "link_existing" ? "Vinculado" : "Novo personalizado", variant: "info" };
    case "vacant_cleared":
      return { label: "Limpar vaga", variant: "warning" };
    case "vacant_kept":
      return { label: "Em aberto", variant: "neutral" };
    case "redundant_ignored":
      return { label: "Redundante", variant: "neutral" };
    default:
      return { label: "Sem alteração", variant: "neutral" };
  }
}

function ImportarChamadosContent() {
  const searchParams = useSearchParams();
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

  const initialScopeParam = searchParams.get("scope");
  const initialUnitParam = searchParams.get("unitId") || "";

  const [step, setStep] = useState<ImportStep>("upload");
  const [scope, setScope] = useState<CallingsImportScope>(
    initialScopeParam === "stake" ? "stake" : "unit"
  );
  const [selectedUnitId, setSelectedUnitId] = useState<string>(initialUnitParam);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [analysis, setAnalysis] = useState<CallingsImportAnalysis | null>(null);
  const [existingCallings, setExistingCallings] = useState<UnitCalling[]>([]);
  const [membersList, setMembersList] = useState<Member[]>([]);
  const [unitsList, setUnitsList] = useState<Unit[]>([]);
  const [decisions, setDecisions] = useState<Record<string, CallingImportDecision>>({});
  const [reviewTab, setReviewTab] = useState<ReviewTab>("comparison");
  const [expandedTopics, setExpandedTopics] = useState<Set<string>>(() => new Set());
  const [doneResult, setDoneResult] = useState<{
    scope: CallingsImportScope;
    unitName?: string;
    updatedCount: number;
    createdCount: number;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputId = useId();
  const unitSelectId = useId();

  useEffect(() => {
    if (scope === "unit" && activeUnits.length > 0 && !selectedUnitId) {
      setSelectedUnitId(activeUnits[0].id);
    }
  }, [scope, activeUnits, selectedUnitId]);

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
    if (file.size > MAX_CALLINGS_SPREADSHEET_BYTES) {
      setSelectedFile(null);
      setErrorMessage("O arquivo excede o limite máximo de 2 MB.");
      return;
    }
    setSelectedFile(file);
  };

  const initializeDecisions = (nextAnalysis: CallingsImportAnalysis) => {
    const map: Record<string, CallingImportDecision> = {};
    for (const item of nextAnalysis.items) {
      map[item.rowKey] = {
        rowKey: item.rowKey,
        action: item.suggestedAction,
        targetCallingId: item.matchedCallingId,
        topic: item.suggestedTopic,
        subtopic: item.suggestedSubtopic || "",
        title: item.suggestedTitle,
        designation: item.suggestedDesignation || "",
        memberId: item.matchedMemberId,
        memberName: item.matchedMemberName,
        memberUnitId: item.matchedMemberUnitId,
        memberUnitName: item.matchedMemberUnitName,
        dateAssigned: item.dateAssigned,
      };
    }
    setDecisions(map);

    const topics = new Set<string>();
    for (const item of nextAnalysis.items.slice(0, 60)) {
      const topic = item.suggestedTopic;
      if (topic && topics.size < 3) topics.add(topic);
    }
    setExpandedTopics(topics);
  };

  const updateDecision = (rowKey: string, patch: Partial<CallingImportDecision>) => {
    setDecisions((prev) => {
      const base = prev[rowKey] || { rowKey, action: "ignore" as CallingImportAction };
      return {
        ...prev,
        [rowKey]: { ...base, ...patch },
      };
    });
  };

  const handleAnalyze = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    if (!selectedFile) {
      setErrorMessage("Selecione um arquivo .xlsx ou .csv.");
      return;
    }
    if (scope === "unit" && !selectedUnitId) {
      setErrorMessage("Selecione a unidade (ala ou ramo) correspondente à planilha.");
      return;
    }

    const fd = new FormData();
    fd.append("file", selectedFile);
    fd.append("scope", scope);
    if (scope === "unit" && selectedUnitId) {
      fd.append("unitId", selectedUnitId);
    }

    setIsAnalyzing(true);
    try {
      const response = await fetch("/api/callings/import-spreadsheet", {
        method: "POST",
        credentials: "same-origin",
        body: fd,
      });
      const json = (await response.json().catch(() => null)) as
        | PreviewApiResponse
        | { error?: string }
        | null;

      if (!response.ok || !json || !("ok" in json) || !json.ok) {
        throw new Error(
          (json && "error" in json && json.error) || "Não foi possível analisar a planilha."
        );
      }

      if (json.backend === "local" && json.parsed) {
        const localUnits = activeUnits;
        const targetUnit =
          scope === "unit" ? localUnits.find((u) => u.id === selectedUnitId) : undefined;
        const localMembers =
          scope === "unit" && selectedUnitId
            ? db.getMembers(selectedUnitId)
            : db.getMembers();
        const localCallings =
          scope === "unit" && selectedUnitId
            ? db.getUnitCallings(selectedUnitId)
            : db.getStakeLeadershipCallings(stakeId);
        const localAccounts = scope === "stake" ? db.getUserAccounts() : [];

        const localAnalysis = analyzeCallingsImport({
          parsed: json.parsed,
          scope,
          unitId: scope === "unit" ? selectedUnitId : undefined,
          unitName: targetUnit?.name,
          existingCallings: localCallings,
          members: localMembers,
          units: localUnits,
          stakeAccounts: localAccounts,
        });

        setAnalysis(localAnalysis);
        setExistingCallings(localCallings);
        setMembersList(localMembers);
        setUnitsList(localUnits);
        initializeDecisions(localAnalysis);
        setReviewTab(
          localAnalysis.summary.unmatchedCount > 0 ||
            localAnalysis.summary.dynamicClassCount > 0 ||
            localAnalysis.summary.membersSuggestedCount > 0 ||
            localAnalysis.summary.membersNotFoundCount > 0
            ? "pending"
            : "comparison"
        );
        setStep("review");
        return;
      }

      if (json.analysis) {
        setAnalysis(json.analysis);
        setExistingCallings(json.existingCallings || []);
        setMembersList(
          (json.members || []).map((m) => ({
            id: m.id,
            unitId: m.unitId,
            fullName: m.fullName,
            gender: m.gender || "M",
            participatesInAttendance: true,
            createdAt: "",
            updatedAt: "",
          }))
        );
        setUnitsList(
          (json.units || []).map((u) => ({
            id: u.id,
            stakeId,
            name: u.name,
            active: true,
          }))
        );
        initializeDecisions(json.analysis);
        setReviewTab(
          json.analysis.summary.unmatchedCount > 0 ||
            json.analysis.summary.dynamicClassCount > 0 ||
            json.analysis.summary.membersSuggestedCount > 0 ||
            json.analysis.summary.membersNotFoundCount > 0
            ? "pending"
            : "comparison"
        );
        setStep("review");
      } else {
        throw new Error("Resposta de análise incompleta do servidor.");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erro ao analisar a planilha.";
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const applyItemsPreview = useMemo(() => {
    if (!analysis) return [];
    return buildCallingsImportApplyItems(analysis, decisions);
  }, [analysis, decisions]);

  const pendingItems = useMemo(() => {
    if (!analysis) return [];
    return analysis.items.filter((item) => {
      if (item.category === "redundant") return false;
      if (item.category === "unmatched" || item.category === "dynamic_class") return true;
      if (item.matchKind === "extra_slot" && !item.isVacant) return true;
      if (!item.isVacant && (item.memberMatchStatus === "suggested" || item.memberMatchStatus === "not_found")) {
        return true;
      }
      return false;
    });
  }, [analysis]);

  const redundantItems = useMemo(() => {
    if (!analysis) return [];
    return analysis.items.filter((item) => item.category === "redundant");
  }, [analysis]);

  const groupedComparison = useMemo(() => {
    if (!analysis) return [];
    const topicMap = new Map<
      string,
      {
        topic: string;
        direct: AnalyzedCallingRow[];
        subs: Map<string, { subtopic: string; description?: string; items: AnalyzedCallingRow[] }>;
      }
    >();

    for (const item of analysis.items) {
      if (item.category === "redundant") continue;
      const dec = decisions[item.rowKey];
      const topic = dec?.topic || item.suggestedTopic || "Chamados Adicionais";
      const subtopic = dec?.subtopic !== undefined ? dec.subtopic.trim() : (item.suggestedSubtopic || "");
      const desc = dec?.designation !== undefined ? dec.designation.trim() : (item.suggestedDesignation || "");

      if (!topicMap.has(topic)) {
        topicMap.set(topic, { topic, direct: [], subs: new Map() });
      }
      const entry = topicMap.get(topic)!;
      if (subtopic) {
        if (!entry.subs.has(subtopic)) {
          entry.subs.set(subtopic, { subtopic, description: desc || undefined, items: [] });
        }
        const subEntry = entry.subs.get(subtopic)!;
        if (!subEntry.description && desc) subEntry.description = desc;
        subEntry.items.push(item);
      } else {
        entry.direct.push(item);
      }
    }

    return Array.from(topicMap.values());
  }, [analysis, decisions]);

  const handleConfirmImport = async () => {
    if (!analysis) return;
    if (applyItemsPreview.length === 0) {
      toast.warning("Nenhum chamado selecionado para gravar.");
      return;
    }

    setErrorMessage(null);
    setIsApplying(true);
    try {
      const response = await fetch("/api/callings/import-spreadsheet", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope: analysis.scope,
          unitId: analysis.scope === "unit" ? analysis.unitId : undefined,
          items: applyItemsPreview,
        }),
      });
      const json = (await response.json().catch(() => null)) as
        | ApplyApiResponse
        | { error?: string }
        | null;

      if (!response.ok || !json || !("ok" in json) || !json.ok) {
        throw new Error(
          (json && "error" in json && json.error) || "Não foi possível salvar os chamados."
        );
      }

      let updatedCount = json.updatedCount ?? 0;
      let createdCount = json.createdCount ?? 0;

      if (json.backend === "local") {
        const targetId = analysis.scope === "unit" ? analysis.unitId! : stakeId;
        const result = buildCallingsImportMutations({
          scope: analysis.scope,
          targetUnitOrStakeId: targetId,
          existingCallings,
          applyItems: applyItemsPreview,
        });
        if (analysis.scope === "unit") {
          db.saveUnitCallingsList(targetId, result.nextCallings);
        } else {
          db.saveStakeLeadershipCallingsList(targetId, result.nextCallings);
        }
        updatedCount = result.updatedCount;
        createdCount = result.createdCount;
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
        scope: analysis.scope,
        unitName: json.unitName || analysis.unitName,
        updatedCount,
        createdCount,
      });
      setStep("done");
      toast.success(
        `Importação concluída: ${updatedCount} atualizados e ${createdCount} criados.`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erro ao confirmar a importação.";
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setIsApplying(false);
    }
  };

  const handleReset = () => {
    setStep("upload");
    setAnalysis(null);
    setDecisions({});
    setSelectedFile(null);
    setErrorMessage(null);
    setDoneResult(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const toggleTopic = (topic: string) => {
    setExpandedTopics((prev) => {
      const next = new Set(prev);
      if (next.has(topic)) next.delete(topic);
      else next.add(topic);
      return next;
    });
  };

  const existingCallingsForDropdown = useMemo(() => {
    return [...existingCallings]
      .filter((c) => !c.sameAsBispo)
      .sort((a, b) =>
        `${a.organization} ${a.subtopic || ""} ${a.title}`.localeCompare(
          `${b.organization} ${b.subtopic || ""} ${b.title}`,
          "pt-BR"
        )
      );
  }, [existingCallings]);

  const backHref =
    initialScopeParam === "stake" ? "/estaca/sumo/lideranca" : "/estaca/gestao/base-dados";

  return (
    <GestaoModuleGuard
      cardId="base_dados_backup"
      requiredLevel="edit"
      backHref={backHref}
      title="Acesso restrito"
      description="A importação de planilhas de chamados é exclusiva para líderes da Estaca com acesso geral."
    >
      <div
        className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto"
        id="importar-chamados-planilha-page"
      >
        <div className="space-y-3 pt-1">
          <BackButton href={backHref} />
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-on-surface">
              Importar Chamados por Planilha
            </h1>
            <p className="text-sm sm:text-base text-on-surface-variant mt-0.5 leading-relaxed">
              Envie a planilha (<strong>.xlsx</strong> ou <strong>.csv</strong>) da {stakeName} ou
              de uma ala/ramo. O sistema cruza chamados, membros e datas de apoio antes de gravar.
            </p>
          </div>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="rounded-2xl bg-error-container border border-error/25 px-4 py-3 text-sm text-on-error-container flex items-start gap-2.5"
          >
            <MaterialSymbol name="error" size={20} className="shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* ETAPA 1: UPLOAD */}
        {step === "upload" && (
          <form onSubmit={handleAnalyze} className="space-y-4">
            <Card className="p-4 sm:p-6 border border-outline-variant/40 rounded-2xl bg-surface space-y-5">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-full bg-info-container text-on-info-container flex items-center justify-center shrink-0">
                  <MaterialSymbol name="assignment_ind" size={20} />
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="text-base sm:text-lg font-bold text-on-surface">
                    1. Selecione o destino e a planilha
                  </h2>
                  <p className="text-xs sm:text-sm text-on-surface-variant mt-0.5 leading-relaxed">
                    Funciona com planilhas que possuem ou não linhas de &ldquo;Chamado em Aberto&rdquo;.
                    Nomes no formato <em>Sobrenome, Nome</em> são ajustados automaticamente.
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-sm font-semibold text-on-surface block">
                  Destino da importação
                </span>
                <div className="flex flex-wrap gap-2" role="group" aria-label="Destino da importação">
                  <FilterChip
                    label="Unidade (Ala / Ramo)"
                    isSelected={scope === "unit"}
                    onClick={() => setScope("unit")}
                  />
                  <FilterChip
                    label={`Estaca (${stakeName})`}
                    isSelected={scope === "stake"}
                    onClick={() => setScope("stake")}
                  />
                </div>
              </div>

              {scope === "unit" && (
                <div className="space-y-1.5 max-w-md">
                  <label htmlFor={unitSelectId} className="text-sm font-semibold text-on-surface block">
                    Unidade de destino
                  </label>
                  <Select
                    id={unitSelectId}
                    value={selectedUnitId}
                    onChange={(e) => setSelectedUnitId(e.target.value)}
                  >
                    {activeUnits.length === 0 && (
                      <option value="">Nenhuma unidade ativa encontrada</option>
                    )}
                    {activeUnits.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                  </Select>
                </div>
              )}

              <div className="space-y-2">
                <label htmlFor={fileInputId} className="text-sm font-semibold text-on-surface block">
                  Arquivo da planilha (.xlsx ou .csv, até 2 MB)
                </label>
                <div className="flex flex-col sm:flex-row sm:items-center gap-3 p-4 rounded-2xl border border-dashed border-outline-variant bg-surface-container-low/50">
                  <input
                    ref={fileInputRef}
                    id={fileInputId}
                    type="file"
                    accept=".xlsx,.csv"
                    onChange={handleFileChange}
                    className="block w-full text-sm text-on-surface file:mr-3 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:text-sm file:font-semibold file:bg-info-container file:text-on-info-container hover:file:opacity-90 file:cursor-pointer file:min-h-[44px]"
                  />
                </div>
                {selectedFile && (
                  <p className="text-xs text-on-surface-variant flex items-center gap-1.5">
                    <MaterialSymbol name="description" size={16} />
                    <span>
                      Selecionado: <strong className="text-on-surface">{selectedFile.name}</strong> (
                      {(selectedFile.size / 1024).toFixed(1)} KB)
                    </span>
                  </p>
                )}
              </div>

              <InsightCard
                intent="info"
                icon="auto_fix_high"
                title="Cruzamento inteligente automático"
                description="O sistema reconhece turmas dinâmicas da Escola Dominical e Primária por idade, ignora redundâncias (como Presidência do Sacerdócio Aarônico ou Presidência/Sumo gerenciados em Contas), padroniza nomes mal formatados e preserva a regra oficial vs personalizado já definida no sistema."
              />

              <div className="flex justify-end pt-1">
                <PrimaryButton
                  type="submit"
                  iconLeft="search_check"
                  isLoading={isAnalyzing}
                  disabled={!selectedFile || (scope === "unit" && !selectedUnitId)}
                  className="w-full sm:w-auto justify-center"
                >
                  Analisar e cruzar chamados
                </PrimaryButton>
              </div>
            </Card>
          </form>
        )}

        {/* ETAPA 2: REVISÃO E DECISÕES */}
        {step === "review" && analysis && (
          <div className="space-y-4">
            {analysis.detectedScope !== analysis.scope && (
              <InsightCard
                intent="warning"
                icon="warning"
                title="Escopo diferente do detectado na planilha"
                description={`A planilha parece ser de "${
                  analysis.detectedScope === "stake" ? "Estaca" : "Unidade"
                }", mas você selecionou "${
                  analysis.scope === "stake" ? "Estaca" : "Unidade"
                }". Confira antes de confirmar.`}
              />
            )}

            {/* Resumo numérico */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <Card className="p-3.5 border border-outline-variant/40 rounded-2xl bg-surface text-center">
                <span className="text-xl font-extrabold text-on-surface tabular-nums block">
                  {analysis.summary.matchedCount + analysis.summary.extraSlotCount}
                </span>
                <span className="text-xs font-medium text-on-surface-variant">
                  Vinculados / Extras
                </span>
              </Card>
              <Card className="p-3.5 border border-outline-variant/40 rounded-2xl bg-surface text-center">
                <span className="text-xl font-extrabold text-on-surface tabular-nums block">
                  {analysis.summary.dynamicClassCount}
                </span>
                <span className="text-xs font-medium text-on-surface-variant">
                  Turmas por idade
                </span>
              </Card>
              <Card className="p-3.5 border border-outline-variant/40 rounded-2xl bg-surface text-center">
                <span className="text-xl font-extrabold text-on-surface tabular-nums block">
                  {analysis.summary.unmatchedCount}
                </span>
                <span className="text-xs font-medium text-on-surface-variant">
                  Não encontrados
                </span>
              </Card>
              <Card className="p-3.5 border border-outline-variant/40 rounded-2xl bg-surface text-center">
                <span className="text-xl font-extrabold text-on-surface tabular-nums block">
                  {analysis.summary.redundantCount}
                </span>
                <span className="text-xs font-medium text-on-surface-variant">
                  Redundantes / Contas
                </span>
              </Card>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs text-on-surface-variant">
              <StatusChip
                size="sm"
                variant="success"
                label={`${analysis.summary.membersExactCount} membros encontrados`}
              />
              {analysis.summary.membersSuggestedCount > 0 && (
                <StatusChip
                  size="sm"
                  variant="info"
                  label={`${analysis.summary.membersSuggestedCount} sugestões de nome`}
                />
              )}
              {analysis.summary.membersNotFoundCount > 0 && (
                <StatusChip
                  size="sm"
                  variant="warning"
                  label={`${analysis.summary.membersNotFoundCount} membros não localizados`}
                />
              )}
              <StatusChip
                size="sm"
                variant="neutral"
                label={`${analysis.summary.withDateCount} com data de apoio`}
              />
            </div>

            {/* Abas de revisão */}
            <div
              role="tablist"
              aria-label="Seções da revisão de chamados"
              className="flex flex-wrap gap-2"
            >
              <FilterChip
                label={`Organização (${analysis.items.length - redundantItems.length})`}
                isSelected={reviewTab === "comparison"}
                onClick={() => setReviewTab("comparison")}
              />
              <FilterChip
                label={`Não encontrados e ajustes (${pendingItems.length})`}
                isSelected={reviewTab === "pending"}
                onClick={() => setReviewTab("pending")}
              />
              <FilterChip
                label={`Redundantes / Contas (${redundantItems.length})`}
                isSelected={reviewTab === "redundant"}
                onClick={() => setReviewTab("redundant")}
              />
            </div>

            {/* ABA 1: ORGANIZAÇÃO RESULTANTE */}
            {reviewTab === "comparison" && (
              <section className="space-y-3" aria-label="Organização resultante dos chamados">
                {groupedComparison.map((group) => {
                  const isOpen = expandedTopics.has(group.topic);
                  const countItems =
                    group.direct.length +
                    Array.from(group.subs.values()).reduce((acc, s) => acc + s.items.length, 0);
                  const panelId = `preview-topic-${group.topic.replace(/\s+/g, "-").toLowerCase()}`;

                  return (
                    <Card
                      key={group.topic}
                      data-open={isOpen ? "true" : "false"}
                      className="t-acc border border-outline-variant/40 rounded-2xl bg-surface overflow-hidden"
                    >
                      <h3 className="m-0">
                        <button
                          type="button"
                          onClick={() => toggleTopic(group.topic)}
                          aria-expanded={isOpen}
                          aria-controls={panelId}
                          className="w-full min-h-[48px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-surface-container-low/60 transition-colors cursor-pointer"
                        >
                          <div className="min-w-0">
                            <span className="font-bold text-sm sm:text-base text-on-surface block">
                              {group.topic}
                            </span>
                            <span className="text-xs text-on-surface-variant">
                              {countItems} {countItems === 1 ? "linha" : "linhas"}
                              {group.subs.size > 0
                                ? ` · ${group.subs.size} ${group.subs.size === 1 ? "subtópico" : "subtópicos"}`
                                : ""}
                            </span>
                          </div>
                          <span className="t-acc-chevron text-on-surface-variant shrink-0" aria-hidden="true">
                            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M4 6.5L8 10.5L12 6.5" />
                            </svg>
                          </span>
                        </button>
                      </h3>
                      <div id={panelId} role="region" className="t-acc-panel" aria-hidden={!isOpen}>
                        <div className="t-acc-panel-inner">
                          <div className="border-t border-outline-variant/25 divide-y divide-outline-variant/20 bg-surface-container-lowest/40">
                            {group.direct.map((item) => {
                              const dec = decisions[item.rowKey];
                              const act = dec?.action ?? item.suggestedAction;
                              const badge = comparisonBadge(item.comparisonStatus, act);
                              const memberLabel = dec?.memberName || item.matchedMemberName || "Em aberto";
                              const dateLabel = formatDateBr(
                                dec?.dateAssigned !== undefined ? dec.dateAssigned : item.dateAssigned
                              );
                              return (
                                <div key={item.rowKey} className="p-3 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                  <div className="min-w-0 space-y-0.5">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="text-sm font-semibold text-on-surface">
                                        {dec?.title || item.suggestedTitle}
                                      </span>
                                      <StatusChip size="sm" variant={badge.variant} label={badge.label} />
                                      <StatusChip
                                        size="sm"
                                        variant={act === "create_custom" || item.effectiveIsCustom ? "warning" : "info"}
                                        label={act === "create_custom" || item.effectiveIsCustom ? "Personalizado" : "Oficial"}
                                      />
                                    </div>
                                    {item.customPrecedenceNote && (
                                      <p className="text-xs text-on-surface-variant">{item.customPrecedenceNote}</p>
                                    )}
                                  </div>
                                  <div className="text-xs sm:text-right shrink-0">
                                    <span className="font-semibold text-on-surface block">{memberLabel}</span>
                                    {dateLabel && (
                                      <span className="text-on-surface-variant">Apoio: {dateLabel}</span>
                                    )}
                                  </div>
                                </div>
                              );
                            })}

                            {Array.from(group.subs.values()).map((sub) => (
                              <div key={sub.subtopic} className="p-3 sm:p-4 space-y-2 bg-surface-container-low/30">
                                <div className="flex flex-wrap items-center gap-2">
                                  <MaterialSymbol name="subdirectory_arrow_right" size={16} className="text-primary shrink-0" />
                                  <span className="text-sm font-bold text-on-surface">{sub.subtopic}</span>
                                  {sub.description && (
                                    <StatusChip size="sm" variant="info" label={sub.description} />
                                  )}
                                </div>
                                <div className="rounded-xl border border-outline-variant/25 bg-surface divide-y divide-outline-variant/15">
                                  {sub.items.map((item) => {
                                    const dec = decisions[item.rowKey];
                                    const act = dec?.action ?? item.suggestedAction;
                                    const badge = comparisonBadge(item.comparisonStatus, act);
                                    const memberLabel = dec?.memberName || item.matchedMemberName || "Em aberto";
                                    const dateLabel = formatDateBr(
                                      dec?.dateAssigned !== undefined ? dec.dateAssigned : item.dateAssigned
                                    );
                                    return (
                                      <div key={item.rowKey} className="p-2.5 sm:px-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                                        <div className="min-w-0 flex flex-wrap items-center gap-1.5">
                                          <span className="text-sm font-medium text-on-surface">
                                            {dec?.title || item.suggestedTitle}
                                          </span>
                                          <StatusChip size="sm" variant={badge.variant} label={badge.label} />
                                        </div>
                                        <div className="text-xs sm:text-right shrink-0">
                                          <span className="font-semibold text-on-surface block">{memberLabel}</span>
                                          {dateLabel && (
                                            <span className="text-on-surface-variant">Apoio: {dateLabel}</span>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </section>
            )}

            {/* ABA 2: NÃO ENCONTRADOS E AJUSTES */}
            {reviewTab === "pending" && (
              <section className="space-y-3" aria-label="Chamados não encontrados e ajustes">
                {pendingItems.length === 0 ? (
                  <Card className="p-6 text-center rounded-2xl border border-outline-variant/40 bg-surface">
                    <p className="text-sm text-on-surface-variant">
                      Todos os chamados e membros foram vinculados automaticamente.
                    </p>
                  </Card>
                ) : (
                  pendingItems.map((item) => {
                    const dec = decisions[item.rowKey] || {
                      rowKey: item.rowKey,
                      action: item.suggestedAction,
                      topic: item.suggestedTopic,
                      subtopic: item.suggestedSubtopic || "",
                      title: item.suggestedTitle,
                      designation: item.suggestedDesignation || "",
                    };
                    const activeTopic = dec.topic || item.suggestedTopic || "";
                    const topicSubtopics = analysis.subtopicsByTopic[activeTopic] || [];
                    const currentMemberName = dec.memberName || item.matchedMemberName || "";

                    return (
                      <Card
                        key={item.rowKey}
                        className="p-4 border border-outline-variant/40 rounded-2xl bg-surface space-y-3"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 border-b border-outline-variant/20 pb-2.5">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-sm font-bold text-on-surface">
                                {item.cleanedTitle}
                              </span>
                              <StatusChip
                                size="sm"
                                variant={
                                  item.category === "dynamic_class"
                                    ? "info"
                                    : item.category === "unmatched"
                                      ? "warning"
                                      : "neutral"
                                }
                                label={
                                  item.category === "dynamic_class"
                                    ? "Turma por idade"
                                    : item.category === "unmatched"
                                      ? "Não encontrado"
                                      : item.matchKind === "extra_slot"
                                        ? "Vaga extra"
                                        : "Ajustar membro"
                                }
                              />
                              {item.spreadsheetMarkedCustom && (
                                <StatusChip size="sm" variant="neutral" label="Personalizado na planilha" />
                              )}
                            </div>
                            <p className="text-xs text-on-surface-variant">
                              Linha {item.sourceRow} · {item.rawSection}
                              {item.rawSubSection ? ` › ${item.rawSubSection}` : ""}
                              {item.classAgeLabel ? ` · ${item.classAgeLabel}` : ""}
                              {item.dateAssigned ? ` · Apoio: ${formatDateBr(item.dateAssigned)}` : ""}
                            </p>
                          </div>

                          <div className="w-full sm:w-56 shrink-0">
                            <Select
                              aria-label={`Ação para ${item.cleanedTitle}`}
                              value={dec.action}
                              onChange={(e) =>
                                updateDecision(item.rowKey, {
                                  action: e.target.value as CallingImportAction,
                                })
                              }
                            >
                              {item.matchedCallingId && item.matchKind !== "extra_slot" && (
                                <option value="apply">Aplicar ao chamado vinculado</option>
                              )}
                              <option value="link_existing">Vincular a chamado existente</option>
                              <option value="create_custom">Criar chamado personalizado</option>
                              <option value="ignore">Ignorar</option>
                            </Select>
                          </div>
                        </div>

                        {/* Vincular a chamado existente */}
                        {dec.action === "link_existing" && (
                          <div className="space-y-2">
                            {item.callingSuggestions.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-xs font-semibold text-on-surface-variant">
                                  Sugestões:
                                </span>
                                {item.callingSuggestions.map((sug) => (
                                  <button
                                    key={sug.callingId}
                                    type="button"
                                    onClick={() =>
                                      updateDecision(item.rowKey, {
                                        targetCallingId: sug.callingId,
                                        topic: sug.topic,
                                        subtopic: sug.subtopic || "",
                                        title: sug.title,
                                      })
                                    }
                                    className={cn(
                                      "min-h-[44px] px-3 py-1 rounded-xl text-xs font-semibold border transition-colors cursor-pointer",
                                      dec.targetCallingId === sug.callingId
                                        ? "bg-info-container text-on-info-container border-primary"
                                        : "bg-surface-container-low text-on-surface border-outline-variant/40 hover:bg-surface-container"
                                    )}
                                  >
                                    {sug.title}
                                    {sug.subtopic ? ` (${sug.subtopic})` : ""}
                                  </button>
                                ))}
                              </div>
                            )}
                            <Select
                              aria-label="Selecionar chamado existente"
                              value={dec.targetCallingId || ""}
                              onChange={(e) => {
                                const found = existingCallingsForDropdown.find(
                                  (c) => c.id === e.target.value
                                );
                                updateDecision(item.rowKey, {
                                  targetCallingId: e.target.value,
                                  topic: found?.organization || dec.topic,
                                  subtopic: found?.subtopic || "",
                                  title: found?.title || dec.title,
                                });
                              }}
                            >
                              <option value="">Selecione um chamado existente...</option>
                              {existingCallingsForDropdown.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.organization}
                                  {c.subtopic ? ` › ${c.subtopic}` : ""} — {c.title}
                                  {c.memberName ? ` (Atual: ${c.memberName})` : " (Em aberto)"}
                                </option>
                              ))}
                            </Select>
                          </div>
                        )}

                        {/* Criar chamado personalizado */}
                        {dec.action === "create_custom" && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                            <Input
                              label="Tópico"
                              list={`topics-${item.rowKey}`}
                              value={dec.topic || ""}
                              onChange={(e) =>
                                updateDecision(item.rowKey, { topic: e.target.value })
                              }
                              onBlur={() =>
                                updateDecision(item.rowKey, {
                                  topic: formatCallingTitle(dec.topic || ""),
                                })
                              }
                            />
                            <datalist id={`topics-${item.rowKey}`}>
                              {analysis.availableTopics.map((t) => (
                                <option key={t} value={t} />
                              ))}
                            </datalist>

                            <Input
                              label="Subtópico"
                              list={`subs-${item.rowKey}`}
                              value={dec.subtopic || ""}
                              onChange={(e) =>
                                updateDecision(item.rowKey, { subtopic: e.target.value })
                              }
                              onBlur={() =>
                                updateDecision(item.rowKey, {
                                  subtopic: formatCallingTitle(dec.subtopic || ""),
                                })
                              }
                            />
                            <datalist id={`subs-${item.rowKey}`}>
                              {topicSubtopics.map((s) => (
                                <option key={s} value={s} />
                              ))}
                            </datalist>

                            <Input
                              label="Nome do chamado"
                              value={dec.title || ""}
                              onChange={(e) =>
                                updateDecision(item.rowKey, { title: e.target.value })
                              }
                              onBlur={() =>
                                updateDecision(item.rowKey, {
                                  title: formatCallingTitle(dec.title || ""),
                                })
                              }
                            />

                            <Input
                              label="Faixa / Divisão (opcional)"
                              placeholder="Ex.: 11 a 17 anos"
                              value={dec.designation || ""}
                              onChange={(e) =>
                                updateDecision(item.rowKey, { designation: e.target.value })
                              }
                            />
                          </div>
                        )}

                        {/* Vínculo de membro (quando preenchido na planilha) */}
                        {!item.isVacant && dec.action !== "ignore" && (
                          <div className="pt-2 border-t border-outline-variant/20 space-y-2">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="font-semibold text-on-surface-variant">
                                Pessoa:
                              </span>
                              <StatusChip
                                size="sm"
                                variant={
                                  dec.memberId
                                    ? "success"
                                    : item.memberMatchStatus === "suggested"
                                      ? "info"
                                      : "warning"
                                }
                                label={
                                  dec.memberId
                                    ? "Vinculado ao cadastro"
                                    : item.memberMatchStatus === "suggested"
                                      ? "Sugestão disponível"
                                      : "Não localizado no cadastro"
                                }
                              />
                              <span className="text-on-surface font-medium">
                                Planilha: {item.formattedMemberName || item.rawMemberName}
                              </span>
                            </div>

                            {!dec.memberId && item.memberSuggestions.length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                {item.memberSuggestions.map((ms) => (
                                  <button
                                    key={ms.memberId}
                                    type="button"
                                    onClick={() =>
                                      updateDecision(item.rowKey, {
                                        memberId: ms.memberId,
                                        memberName: ms.fullName,
                                        memberUnitId: ms.unitId,
                                        memberUnitName: ms.unitName,
                                      })
                                    }
                                    className="min-h-[44px] px-3 py-1 rounded-xl text-xs font-semibold bg-info-container text-on-info-container border border-primary/30 hover:opacity-90 cursor-pointer"
                                  >
                                    Usar: {ms.fullName}
                                    {ms.unitName ? ` (${ms.unitName})` : ""}
                                  </button>
                                ))}
                              </div>
                            )}

                            <div className="max-w-md">
                              {analysis.scope === "stake" ? (
                                <StakeMemberAutocomplete
                                  value={currentMemberName}
                                  selectedUnitName={dec.memberUnitName}
                                  allMembers={membersList}
                                  units={unitsList}
                                  onChange={(name, id, uId, uName) =>
                                    updateDecision(item.rowKey, {
                                      memberName: name,
                                      memberId: id,
                                      memberUnitId: uId,
                                      memberUnitName: uName,
                                    })
                                  }
                                />
                              ) : (
                                <MemberAutocomplete
                                  value={currentMemberName}
                                  members={membersList}
                                  onChange={(name, id) =>
                                    updateDecision(item.rowKey, {
                                      memberName: name,
                                      memberId: id,
                                    })
                                  }
                                />
                              )}
                            </div>
                          </div>
                        )}
                      </Card>
                    );
                  })
                )}
              </section>
            )}

            {/* ABA 3: REDUNDANTES / GERENCIADOS EM CONTAS */}
            {reviewTab === "redundant" && (
              <section className="space-y-3" aria-label="Chamados redundantes ou gerenciados em Contas">
                {redundantItems.length === 0 ? (
                  <Card className="p-6 text-center rounded-2xl border border-outline-variant/40 bg-surface">
                    <p className="text-sm text-on-surface-variant">
                      Nenhum item redundante foi identificado nesta planilha.
                    </p>
                  </Card>
                ) : (
                  redundantItems.map((item) => {
                    const dec = decisions[item.rowKey] || {
                      rowKey: item.rowKey,
                      action: "ignore" as CallingImportAction,
                    };
                    return (
                      <Card
                        key={item.rowKey}
                        className="p-4 border border-outline-variant/40 rounded-2xl bg-surface flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-bold text-on-surface">
                              {item.cleanedTitle}
                            </span>
                            <StatusChip size="sm" variant="neutral" label="Redundante" />
                          </div>
                          <p className="text-xs text-on-surface-variant">
                            {item.formattedMemberName || "Em aberto"}
                            {item.dateAssigned ? ` · Apoio: ${formatDateBr(item.dateAssigned)}` : ""}
                          </p>
                          {item.redundancyReason && (
                            <p className="text-xs text-on-surface-variant leading-relaxed">
                              {item.redundancyReason}
                            </p>
                          )}
                        </div>
                        <div className="w-full sm:w-52 shrink-0">
                          <Select
                            aria-label={`Decisão para ${item.cleanedTitle}`}
                            value={dec.action}
                            onChange={(e) =>
                              updateDecision(item.rowKey, {
                                action: e.target.value as CallingImportAction,
                              })
                            }
                          >
                            <option value="ignore">Ignorar (recomendado)</option>
                            <option value="create_custom">Acrescentar mesmo assim</option>
                          </Select>
                        </div>
                      </Card>
                    );
                  })
                )}
              </section>
            )}

            {/* Barra de ação final */}
            <Card className="p-4 border border-outline-variant/40 rounded-2xl bg-surface flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-sm text-on-surface">
                <strong className="tabular-nums">{applyItemsPreview.length}</strong>{" "}
                {applyItemsPreview.length === 1
                  ? "chamado será gravado"
                  : "chamados serão gravados"}{" "}
                ({analysis.scope === "stake" ? stakeName : analysis.unitName || "Unidade"}).
              </div>
              <div className="flex flex-col-reverse sm:flex-row gap-2">
                <SecondaryButton onClick={handleReset} disabled={isApplying}>
                  Voltar
                </SecondaryButton>
                <PrimaryButton
                  iconLeft="check_circle"
                  onClick={handleConfirmImport}
                  isLoading={isApplying}
                  disabled={applyItemsPreview.length === 0}
                >
                  Confirmar importação de chamados
                </PrimaryButton>
              </div>
            </Card>
          </div>
        )}

        {/* ETAPA 3: CONCLUÍDO */}
        {step === "done" && doneResult && (
          <Card className="p-6 border border-outline-variant/40 rounded-2xl bg-surface space-y-5 text-center">
            <div className="w-12 h-12 rounded-full bg-success-container text-on-success-container flex items-center justify-center mx-auto">
              <MaterialSymbol name="check_circle" size={28} />
            </div>
            <div className="space-y-1">
              <h2 className="text-xl font-bold text-on-surface">
                Importação de chamados concluída
              </h2>
              <p className="text-sm text-on-surface-variant">
                {doneResult.scope === "stake"
                  ? `Chamados da ${stakeName} atualizados com sucesso.`
                  : `Chamados de ${doneResult.unitName || "unidade"} atualizados com sucesso.`}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 max-w-sm mx-auto">
              <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/25">
                <span className="text-xl font-extrabold text-on-surface tabular-nums block">
                  {doneResult.updatedCount}
                </span>
                <span className="text-xs text-on-surface-variant">Atualizados</span>
              </div>
              <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/25">
                <span className="text-xl font-extrabold text-on-surface tabular-nums block">
                  {doneResult.createdCount}
                </span>
                <span className="text-xs text-on-surface-variant">Criados</span>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row justify-center gap-2.5 pt-2">
              {doneResult.scope === "stake" && (
                <Link
                  href="/estaca/sumo/lideranca"
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl bg-primary text-on-primary font-semibold text-sm hover:opacity-95 transition-opacity"
                >
                  <MaterialSymbol name="groups" size={18} />
                  Ver Liderança da Estaca
                </Link>
              )}
              <SecondaryButton onClick={handleReset} iconLeft="upload_file">
                Importar outra planilha
              </SecondaryButton>
              <Link
                href="/estaca/gestao/base-dados"
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl border border-outline-variant/60 bg-surface text-on-surface font-semibold text-sm hover:bg-surface-container-low transition-colors"
              >
                Voltar à Base de Dados
              </Link>
            </div>
          </Card>
        )}
      </div>
    </GestaoModuleGuard>
  );
}

export default function ImportarChamadosPlanilhaPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-on-surface-variant">
          Carregando importador de chamados...
        </div>
      }
    >
      <ImportarChamadosContent />
    </Suspense>
  );
}
