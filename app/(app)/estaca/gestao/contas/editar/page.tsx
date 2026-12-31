"use client";

import React, { useState, useEffect, useMemo, useId, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Card,
  Input,
  Select,
  PrimaryButton,
  SecondaryButton,
  MaterialSymbol,
  ConfirmDialog,
  BackButton,
  StatusChip,
  toast,
} from "@/components/design-system";
import { GestaoModuleGuard } from "@/components/stake/management/gestao-module-guard";
import { HighCouncilAccountFields } from "@/components/stake/management/HighCouncilAccountFields";
import { db } from "@/lib/storage";
import { UserAccount, Unit, UnitAccessScope, HighCouncilUnitsScope } from "@/lib/types";
import { mergeUnitCallingOptions, validateSupportDate } from "@/lib/utils/account-form";
import { matchesNormalizedSearch } from "@/lib/utils/member-search";
import {
  formatarMascaraTelefone,
  formatarMascaraData,
  formatBrazilianPersonName,
  formatCallingTitle,
} from "@/lib/utils";
import { CONTAGEM_STAKE_ID } from "@/lib/services/stakes";
import { isSupabaseBackendEnabled } from "@/lib/supabase/config";
import {
  ACCESS_AREAS,
  STAKE_CALLING_OPTIONS,
  UNIT_ACCESS_SCOPE_OPTIONS,
  getMissionaryOnlyCallingOptions,
  getUnitCallingOptions,
  hasMissionaryHighCouncilResponsibility,
} from "@/lib/constants/account-management";
import {
  getUnitAccessScopeForAccount,
  resolveAccountPermissions,
  updateAccountPermissions,
} from "@/lib/services/account-permissions";
import {
  updateUserAccount,
  deactivateUserAccount,
  reactivateUserAccount,
  listVisibleLeaderAccounts,
  getStakePresidencyCounselors,
  listAssignedResponsibilities,
  resolveMemberAutoCalling,
  type AssignedResponsibilityOwner,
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
    Record<string, AssignedResponsibilityOwner>
  >({});

  // Seleção de líder
  const [leaderSearchQuery, setLeaderSearchQuery] = useState("");
  const [selectedArea, setSelectedArea] = useState<"estaca" | "unidade" | "">("");
  const [selectedUnitId, setSelectedUnitId] = useState<string>("");
  const [selectedAccountId, setSelectedAccountId] = useState<string>("");

  // Formulário de edição
  const [editAccessArea, setEditAccessArea] = useState<"estaca" | "unidade">("estaca");
  const [editUnitId, setEditUnitId] = useState<string>("");
  const [editUnitAccessScope, setEditUnitAccessScope] = useState<UnitAccessScope>("full");
  const [phone, setPhone] = useState("");
  const [supportDate, setSupportDate] = useState("");
  const [callingTitle, setCallingTitle] = useState("");

  // Campos específicos de Sumo Conselheiro
  const [highCouncilUnitId, setHighCouncilUnitId] = useState<string>("");
  const [assignmentType, setAssignmentType] = useState<"unidade" | "quorum_elderes">("unidade");
  const [selectedCounselorTitle, setSelectedCounselorTitle] = useState<string>("");
  const [selectedResponsibilities, setSelectedResponsibilities] = useState<string[]>([]);
  const [highCouncilMissionaryScope, setHighCouncilMissionaryScope] =
    useState<HighCouncilUnitsScope>("assigned_unit");
  const [hasHighCouncilAllUnitsAccess, setHasHighCouncilAllUnitsAccess] =
    useState<boolean>(false);
  const [isAuditor, setIsAuditor] = useState<boolean>(false);

  // Valores originais da conta selecionada para dirty check e resumo de alterações
  const [originalValues, setOriginalValues] = useState<{
    accessArea: "estaca" | "unidade";
    unitId: string;
    unitAccessScope: UnitAccessScope;
    phone: string;
    supportDate: string;
    callingTitle: string;
    highCouncilUnitId: string;
    assignmentType: "unidade" | "quorum_elderes";
    selectedCounselorTitle: string;
    selectedResponsibilities: string[];
    highCouncilMissionaryScope: HighCouncilUnitsScope;
    isAuditor: boolean;
  } | null>(null);

  // Estados de confirmação e modais
  const [showExitDialog, setShowExitDialog] = useState(false);
  const [showDeactivateDialog, setShowDeactivateDialog] = useState(false);
  const [showSaveConfirmDialog, setShowSaveConfirmDialog] = useState(false);
  const [pendingSaveChanges, setPendingSaveChanges] = useState<string[]>([]);
  const [accountToReactivate, setAccountToReactivate] = useState<UserAccount | null>(null);
  const [savedSummary, setSavedSummary] = useState<ChangeSummary | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const lastLoadedAccountIdRef = useRef<string | null>(null);

  // IDs únicos para acessibilidade
  const leaderSearchInputId = useId();
  const areaSelectId = useId();
  const unitSelectId = useId();
  const leaderSelectId = useId();
  const editAreaSelectId = useId();
  const editUnitSelectId = useId();
  const phoneInputId = useId();
  const dateInputId = useId();
  const callingSelectId = useId();
  const highCouncilUnitSelectId = useId();
  const assignmentTypeSelectId = useId();
  const counselorSelectId = useId();

  // Carrega e inicializa dados
  const loadData = React.useCallback(() => {
    const loadedAccounts = listVisibleLeaderAccounts();
    setAccounts(loadedAccounts);
    setUnits(db.getUnits());
    setCounselors(getStakePresidencyCounselors(CONTAGEM_STAKE_ID));
    setAssignedResponsibilities(listAssignedResponsibilities());
    return loadedAccounts;
  }, []);

  useEffect(() => {
    const loadedAccounts = loadData();
    if (typeof window !== "undefined") {
      const targetId = new URLSearchParams(window.location.search).get("accountId");
      if (targetId) {
        const target = loadedAccounts.find((a) => a.id === targetId);
        if (target) {
          if (target.status === "inactive") {
            setAccountToReactivate(target);
          } else {
            setSelectedArea(target.accessArea);
            setSelectedUnitId(
              target.accessArea === "unidade"
                ? target.unitId || target.memberUnitId || ""
                : ""
            );
            setSelectedAccountId(target.id);
          }
        }
      }
    }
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
      const aa = selectedAccount.accessArea;
      const uid =
        aa === "unidade"
          ? selectedAccount.unitId || selectedAccount.memberUnitId || ""
          : "";
      const uscope = getUnitAccessScopeForAccount(selectedAccount);
      const p = selectedAccount.phone || "";
      const sd = selectedAccount.supportDate || "";
      const ct = selectedAccount.callingTitle || "";
      const hc = selectedAccount.highCouncilDetails;
      const hcu = hc?.responsibleUnitId || "";
      const at = hc?.assignmentType || "unidade";
      const sct = hc?.responsibleCounselorTitle || "";
      const sr = hc?.responsibilities ? [...hc.responsibilities] : [];
      const resolvedPerms = resolveAccountPermissions(selectedAccount);
      const hasAllUnits = resolvedPerms.highCouncilUnitScope === "all_units";
      const hcms: HighCouncilUnitsScope =
        resolvedPerms.highCouncilMissionaryScope ||
        (hasMissionaryHighCouncilResponsibility(sr) ? "all_units" : "assigned_unit");
      const aud = Boolean(hc?.isAuditor);

      setEditAccessArea(aa);
      setEditUnitId(uid);
      setEditUnitAccessScope(uscope);
      setPhone(p);
      setSupportDate(sd);
      setCallingTitle(ct);
      setHighCouncilUnitId(hcu);
      setAssignmentType(at);
      setSelectedCounselorTitle(sct);
      setSelectedResponsibilities(sr);
      setHighCouncilMissionaryScope(hcms);
      setHasHighCouncilAllUnitsAccess(hasAllUnits);
      setIsAuditor(aud);

      setOriginalValues({
        accessArea: aa,
        unitId: uid,
        unitAccessScope: uscope,
        phone: p,
        supportDate: sd,
        callingTitle: ct,
        highCouncilUnitId: hcu,
        assignmentType: at,
        selectedCounselorTitle: sct,
        selectedResponsibilities: sr,
        highCouncilMissionaryScope: hcms,
        isAuditor: aud,
      });

      if (lastLoadedAccountIdRef.current !== selectedAccount.id) {
        setSavedSummary(null);
      }
      lastLoadedAccountIdRef.current = selectedAccount.id;
    } else {
      setEditAccessArea("estaca");
      setEditUnitId("");
      setEditUnitAccessScope("full");
      setPhone("");
      setSupportDate("");
      setCallingTitle("");
      setHighCouncilUnitId("");
      setAssignmentType("unidade");
      setSelectedCounselorTitle("");
      setSelectedResponsibilities([]);
      setHighCouncilMissionaryScope("assigned_unit");
      setHasHighCouncilAllUnitsAccess(false);
      setIsAuditor(false);
      setOriginalValues(null);
      lastLoadedAccountIdRef.current = null;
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

  // Unidades ativas disponíveis para seleção na área da unidade
  const activeUnits = useMemo(() => {
    return units.filter((u) => u.active !== false);
  }, [units]);

  // Busca rápida de líderes ativos/pendentes por nome, usuário ou chamado
  const quickSearchLeaders = useMemo(() => {
    const q = leaderSearchQuery.trim();
    if (!q) return [];
    return accounts
      .filter((a) => a.status !== "inactive")
      .filter(
        (a) =>
          matchesNormalizedSearch(a.memberName, q) ||
          matchesNormalizedSearch(a.username, q) ||
          matchesNormalizedSearch(a.callingTitle, q)
      )
      .slice(0, 6);
  }, [accounts, leaderSearchQuery]);

  // Validação opcional da data de apoio/designação
  const supportDateValidation = useMemo(() => validateSupportDate(supportDate), [supportDate]);

  const mergeEditUnitOptions = React.useCallback(
    (unitName: string, scope: UnitAccessScope, detected: string[], currentValue: string) =>
      mergeUnitCallingOptions(unitName, scope, detected, currentValue),
    []
  );

  const detectedAccountCallings = useMemo(() => {
    if (!selectedAccount || editAccessArea !== "unidade" || !editUnitId) return [];
    const targetUnit = units.find((u) => u.id === editUnitId);
    const resolved = resolveMemberAutoCalling({
      memberId: selectedAccount.memberId,
      memberName: selectedAccount.memberName,
      memberUnitId: selectedAccount.memberUnitId,
      accessArea: "unidade",
      targetUnitId: editUnitId,
      unitName: targetUnit?.name,
      unitAccessScope: editUnitAccessScope,
      stakeId: CONTAGEM_STAKE_ID,
    });
    return resolved?.detectedCallings || [];
  }, [selectedAccount, editAccessArea, editUnitId, units, editUnitAccessScope]);

  // Opções de chamados para a unidade e escopo selecionados no formulário de edição
  const unitCallingOptions = useMemo(() => {
    const targetUnit = units.find((u) => u.id === editUnitId);
    const currentVal = editAccessArea === "unidade" ? callingTitle : "";
    return mergeEditUnitOptions(
      targetUnit?.name || "",
      editUnitAccessScope,
      detectedAccountCallings,
      currentVal
    );
  }, [
    editUnitId,
    units,
    editUnitAccessScope,
    editAccessArea,
    callingTitle,
    detectedAccountCallings,
    mergeEditUnitOptions,
  ]);

  // Dirty check: verifica se algo foi alterado no formulário atual
  const hasDirtyData = useMemo(() => {
    if (!originalValues || !selectedAccount) return false;

    if (editAccessArea !== originalValues.accessArea) return true;
    if (editAccessArea === "unidade" && editUnitId !== originalValues.unitId) return true;
    if (
      editAccessArea === "unidade" &&
      (originalValues.accessArea !== "unidade" || editUnitAccessScope !== originalValues.unitAccessScope)
    ) {
      return true;
    }
    if (phone.trim() !== originalValues.phone.trim()) return true;
    if (supportDate.trim() !== originalValues.supportDate.trim()) return true;
    if (callingTitle !== originalValues.callingTitle) return true;

    if (editAccessArea === "estaca" && callingTitle === "Sumo Conselheiro") {
      if (highCouncilUnitId !== originalValues.highCouncilUnitId) return true;
      if (assignmentType !== originalValues.assignmentType) return true;
      if (selectedCounselorTitle !== originalValues.selectedCounselorTitle) return true;
      if (isAuditor !== originalValues.isAuditor) return true;

      const origSorted = [...originalValues.selectedResponsibilities].sort().join(",");
      const currentSorted = [...selectedResponsibilities].sort().join(",");
      if (origSorted !== currentSorted) return true;
      if (
        !hasHighCouncilAllUnitsAccess &&
        hasMissionaryHighCouncilResponsibility(selectedResponsibilities) &&
        highCouncilMissionaryScope !== originalValues.highCouncilMissionaryScope
      ) {
        return true;
      }
    }

    return false;
  }, [
    originalValues,
    selectedAccount,
    editAccessArea,
    editUnitId,
    editUnitAccessScope,
    phone,
    supportDate,
    callingTitle,
    highCouncilUnitId,
    assignmentType,
    selectedCounselorTitle,
    selectedResponsibilities,
    highCouncilMissionaryScope,
    hasHighCouncilAllUnitsAccess,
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

  const handleBack = (e?: React.MouseEvent) => {
    if (hasDirtyData) {
      e?.preventDefault();
      setShowExitDialog(true);
    } else if (!e) {
      router.push("/estaca/gestao/contas");
    }
  };

  const handleConfirmExit = () => {
    setShowExitDialog(false);
    router.push("/estaca/gestao/contas");
  };

  // Toggle de responsabilidades do Sumo Conselheiro
  const handleToggleResponsibility = (code: string) => {
    setSelectedResponsibilities((prev) => {
      const next = prev.includes(code)
        ? prev.filter((c) => c !== code)
        : [...prev, code];
      if (!hasHighCouncilAllUnitsAccess) {
        const prevHas = hasMissionaryHighCouncilResponsibility(prev);
        const nextHas = hasMissionaryHighCouncilResponsibility(next);
        if (!prevHas && nextHas) {
          setHighCouncilMissionaryScope("all_units");
        } else if (prevHas && !nextHas) {
          setHighCouncilMissionaryScope("assigned_unit");
        }
      }
      return next;
    });
  };

  // Alterar área de atuação do líder mantendo a mesma conta
  const handleEditAreaChange = (nextArea: "estaca" | "unidade") => {
    setEditAccessArea(nextArea);
    if (nextArea === "unidade") {
      const nextUnitId =
        editUnitId ||
        selectedAccount?.unitId ||
        selectedAccount?.memberUnitId ||
        activeUnits[0]?.id ||
        units[0]?.id ||
        "";
      setEditUnitId(nextUnitId);
      const nextUnit = units.find((u) => u.id === nextUnitId);
      const nextBaseOptions =
        editUnitAccessScope === "missionary_coordination"
          ? getMissionaryOnlyCallingOptions(nextUnit?.name)
          : getUnitCallingOptions(nextUnit?.name);
      if (!callingTitle || !nextBaseOptions.includes(callingTitle)) {
        const auto = selectedAccount
          ? resolveMemberAutoCalling({
              memberId: selectedAccount.memberId,
              memberName: selectedAccount.memberName,
              memberUnitId: selectedAccount.memberUnitId,
              accessArea: "unidade",
              targetUnitId: nextUnitId,
              unitName: nextUnit?.name,
              unitAccessScope: editUnitAccessScope,
              stakeId: CONTAGEM_STAKE_ID,
            })
          : null;
        setCallingTitle(auto?.callingTitle || "");
      }
    } else {
      if (
        !callingTitle ||
        !STAKE_CALLING_OPTIONS.includes(callingTitle as (typeof STAKE_CALLING_OPTIONS)[number])
      ) {
        const auto = selectedAccount
          ? resolveMemberAutoCalling({
              memberId: selectedAccount.memberId,
              memberName: selectedAccount.memberName,
              memberUnitId: selectedAccount.memberUnitId,
              accessArea: "estaca",
              stakeId: CONTAGEM_STAKE_ID,
            })
          : null;
        setCallingTitle(auto?.callingTitle || "");
      }
    }
  };

  // Alterar escopo de acesso na unidade (completo vs somente Coordenação Missionária Guiada)
  const handleEditUnitScopeChange = (nextScope: UnitAccessScope) => {
    setEditUnitAccessScope(nextScope);
    const nextUnit = units.find((u) => u.id === editUnitId);
    const nextOptions =
      nextScope === "missionary_coordination"
        ? getMissionaryOnlyCallingOptions(nextUnit?.name)
        : getUnitCallingOptions(nextUnit?.name);
    if (!callingTitle || !nextOptions.includes(callingTitle)) {
      const auto = selectedAccount
        ? resolveMemberAutoCalling({
            memberId: selectedAccount.memberId,
            memberName: selectedAccount.memberName,
            memberUnitId: selectedAccount.memberUnitId,
            accessArea: "unidade",
            targetUnitId: editUnitId,
            unitName: nextUnit?.name,
            unitAccessScope: nextScope,
            stakeId: CONTAGEM_STAKE_ID,
          })
        : null;
      setCallingTitle(auto?.callingTitle || "");
    }
  };

  // Alterar unidade de atuação quando área = unidade
  const handleEditUnitChange = (nextUnitId: string) => {
    setEditUnitId(nextUnitId);
    const nextUnit = units.find((u) => u.id === nextUnitId);
    const nextOptions =
      editUnitAccessScope === "missionary_coordination"
        ? getMissionaryOnlyCallingOptions(nextUnit?.name)
        : getUnitCallingOptions(nextUnit?.name);
    if (callingTitle === "Bispo" && nextOptions.includes("Presidente do Ramo")) {
      setCallingTitle("Presidente do Ramo");
    } else if (callingTitle === "Presidente do Ramo" && nextOptions.includes("Bispo")) {
      setCallingTitle("Bispo");
    } else if (!callingTitle || !nextOptions.includes(callingTitle)) {
      const auto = selectedAccount
        ? resolveMemberAutoCalling({
            memberId: selectedAccount.memberId,
            memberName: selectedAccount.memberName,
            memberUnitId: selectedAccount.memberUnitId,
            accessArea: "unidade",
            targetUnitId: nextUnitId,
            unitName: nextUnit?.name,
            unitAccessScope: editUnitAccessScope,
            stakeId: CONTAGEM_STAKE_ID,
          })
        : null;
      setCallingTitle(auto?.callingTitle || "");
    }
  };

  // Monta lista de alterações e valida campos obrigatórios antes de abrir confirmação
  const buildPendingSavePayload = () => {
    if (!selectedAccount || !originalValues) return null;

    if (!supportDateValidation.isValid) {
      toast.error(supportDateValidation.message);
      return null;
    }

    if (editAccessArea === "unidade" && !editUnitId) {
      toast.error("Selecione a unidade de atuação do líder.");
      return null;
    }

    if (!callingTitle.trim()) {
      toast.error("Selecione o chamado do líder.");
      return null;
    }

    if (editAccessArea === "estaca" && callingTitle === "Sumo Conselheiro") {
      if (!highCouncilUnitId) {
        toast.error("Selecione a unidade de responsabilidade do Sumo Conselheiro.");
        return null;
      }
      if (!selectedCounselorTitle) {
        toast.error("Selecione o conselheiro da Presidência da Estaca responsável.");
        return null;
      }
      if (selectedResponsibilities.length === 0) {
        toast.error("Selecione pelo menos uma responsabilidade (VA, RT ou Mordomia).");
        return null;
      }
    }

    const changes: string[] = [];

    if (editAccessArea !== originalValues.accessArea) {
      const origAreaLabel =
        originalValues.accessArea === "estaca" ? "Estaca Contagem" : "Unidade";
      const nextAreaLabel =
        editAccessArea === "estaca" ? "Estaca Contagem" : "Unidade";
      changes.push(`Área de atuação: ${origAreaLabel} → ${nextAreaLabel}`);
    }

    if (editAccessArea === "unidade") {
      if (originalValues.accessArea !== "unidade" || editUnitId !== originalValues.unitId) {
        const origUnitLabel =
          originalValues.accessArea === "unidade"
            ? unitMap.get(originalValues.unitId) || "Não informada"
            : "Estaca Contagem";
        const newUnitLabel = unitMap.get(editUnitId) || "Não informada";
        changes.push(`Unidade de atuação: ${origUnitLabel} → ${newUnitLabel}`);
      }
      if (originalValues.accessArea !== "unidade" || editUnitAccessScope !== originalValues.unitAccessScope) {
        const scopeLabel = (s: UnitAccessScope) =>
          s === "missionary_coordination"
            ? "Somente Coordenação Missionária Guiada"
            : "Acesso completo à unidade";
        const origScope =
          originalValues.accessArea === "unidade"
            ? scopeLabel(originalValues.unitAccessScope)
            : "Estaca Contagem";
        changes.push(`Escopo de acesso na unidade: ${origScope} → ${scopeLabel(editUnitAccessScope)}`);
      }
    }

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

    if (editAccessArea === "estaca" && callingTitle === "Sumo Conselheiro") {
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

      if (
        !hasHighCouncilAllUnitsAccess &&
        hasMissionaryHighCouncilResponsibility(selectedResponsibilities) &&
        highCouncilMissionaryScope !== origHc.highCouncilMissionaryScope
      ) {
        const scopeLabel = (s: HighCouncilUnitsScope) =>
          s === "all_units" ? "Todas as alas da Estaca" : "Somente ala/unidade designada";
        changes.push(
          `Coordenação Missionária: ${scopeLabel(origHc.highCouncilMissionaryScope)} → ${scopeLabel(highCouncilMissionaryScope)}`
        );
      }

      if (isAuditor !== origHc.isAuditor) {
        changes.push(`Auditoria da Estaca: ${origHc.isAuditor ? "Sim" : "Não"} → ${isAuditor ? "Sim" : "Não"}`);
      }

      const counselorName =
        selectedCounselorTitle === counselors.firstCounselor.title
          ? counselors.firstCounselor.name
          : selectedCounselorTitle === counselors.secondCounselor.title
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
    } else {
      updatedHc = undefined;
    }

    return { changes, updatedHc };
  };

  // Abre diálogo de confirmação ao clicar em Salvar alterações
  const handleSaveChanges = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = buildPendingSavePayload();
    if (!payload) return;

    if (payload.changes.length === 0) {
      toast.info("Nenhuma alteração foi realizada nos dados do líder.");
      return;
    }

    setPendingSaveChanges(payload.changes);
    setShowSaveConfirmDialog(true);
  };

  // Efetiva salvamento após confirmação no diálogo
  const handleConfirmSaveChanges = async () => {
    if (!selectedAccount) return;
    const payload = buildPendingSavePayload();
    setShowSaveConfirmDialog(false);
    if (!payload || payload.changes.length === 0) return;

    setIsSubmitting(true);
    try {
      const normalizedCallingTitle = formatCallingTitle(callingTitle);
      const isSumoEdit =
        editAccessArea === "estaca" && normalizedCallingTitle === "Sumo Conselheiro";
      const nextMissionaryScope: HighCouncilUnitsScope | undefined = isSumoEdit
        ? hasHighCouncilAllUnitsAccess
          ? "all_units"
          : hasMissionaryHighCouncilResponsibility(selectedResponsibilities)
            ? highCouncilMissionaryScope
            : "assigned_unit"
        : undefined;

      if (isSupabaseBackendEnabled()) {
        const res = await fetch(`/api/accounts/${selectedAccount.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "update_profile",
            accessArea: editAccessArea,
            unitId: editAccessArea === "unidade" ? editUnitId : undefined,
            unitAccessScope: editAccessArea === "unidade" ? editUnitAccessScope : undefined,
            phone: phone.trim(),
            supportDate: supportDate.trim(),
            callingTitle: normalizedCallingTitle,
            highCouncilDetails: payload.updatedHc,
            ...(nextMissionaryScope
              ? { highCouncilMissionaryScope: nextMissionaryScope }
              : {}),
          }),
        });
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) {
          toast.error(data.error || "Erro ao salvar alterações no servidor.");
          return;
        }
      }

      updateUserAccount(selectedAccount.id, {
        accessArea: editAccessArea,
        unitId: editAccessArea === "unidade" ? editUnitId : undefined,
        phone: phone.trim(),
        supportDate: supportDate.trim(),
        callingTitle: normalizedCallingTitle,
        highCouncilDetails: payload.updatedHc,
      });

      if (editAccessArea === "unidade") {
        updateAccountPermissions(selectedAccount.id, {
          accessMode: "restrito",
          unitAccessScope: editUnitAccessScope,
        });
      } else if (isSumoEdit && nextMissionaryScope) {
        const currentPerms = resolveAccountPermissions(selectedAccount);
        if (currentPerms.accessMode === "restrito") {
          updateAccountPermissions(selectedAccount.id, {
            accessMode: "restrito",
            highCouncilUnitScope: currentPerms.highCouncilUnitScope ?? "assigned_unit",
            highCouncilMissionaryScope: nextMissionaryScope,
          });
        }
      }

      const now = new Date();
      const timeFormatted = now.toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
      });

      setSelectedArea(editAccessArea);
      setSelectedUnitId(editAccessArea === "unidade" ? editUnitId : "");

      setSavedSummary({
        memberName: formatBrazilianPersonName(selectedAccount.memberName),
        username: selectedAccount.username,
        changes: payload.changes,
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
  const handleConfirmDeactivate = async () => {
    if (!selectedAccount) return;

    try {
      if (isSupabaseBackendEnabled()) {
        const res = await fetch(`/api/accounts/${selectedAccount.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "deactivate" }),
        });
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) {
          toast.error(data.error || "Não foi possível desativar a conta no servidor.");
          return;
        }
      }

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
  const handleConfirmReactivate = async () => {
    if (!accountToReactivate) return;

    try {
      if (isSupabaseBackendEnabled()) {
        const res = await fetch(`/api/accounts/${accountToReactivate.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "reactivate" }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
          status?: "pending" | "active";
        };
        if (!res.ok) {
          toast.error(data.error || "Não foi possível reativar a conta no servidor.");
          return;
        }
        const serverStatus: "pending" | "active" =
          data.status === "active" ? "active" : "pending";
        db.saveUserAccount({
          ...accountToReactivate,
          status: serverStatus,
          updatedAt: new Date().toISOString(),
        });
        toast.success(`Acesso de ${accountToReactivate.memberName} reativado com sucesso!`);
        loadData();
        return;
      }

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
    <GestaoModuleGuard
      cardId="gerenciamento_contas"
      requiredLevel="edit"
      backHref="/estaca/gestao/contas"
    >
    <div className="flex flex-col pb-8 gap-5 w-full max-w-5xl mx-auto">
      {/* Navegação Superior */}
      <div className="space-y-3 pt-1">
        <BackButton href="/estaca/gestao/contas" onClick={handleBack} />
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
        <Card className="p-5 sm:p-6 border border-success-border bg-success-container/35 rounded-2xl shadow-sm space-y-4 animate-in fade-in zoom-in-95 duration-200">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-full bg-success-container text-on-success-container flex items-center justify-center shrink-0">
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
                  <MaterialSymbol name="check" size={16} className="text-on-success-container shrink-0 mt-0.5" />
                  <span className="leading-snug">{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <SecondaryButton
              type="button"
              onClick={() => setSavedSummary(null)}
              className="text-xs min-h-[44px] px-3"
            >
              Continuar editando
            </SecondaryButton>
            <Link href="/estaca/gestao/contas">
              <PrimaryButton className="text-xs min-h-[44px] px-3">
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
                    Nenhum líder ativo ou pendente encontrado com este termo.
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
                        setSavedSummary(null);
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
          {/* Selecionar Área */}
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
                  {activeUnits.map((u) => (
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
              <StatusChip
                variant={selectedAccount.status === "active" ? "success" : "warning"}
                label={selectedAccount.status === "active" ? "Conta Ativa" : "Convite Pendente"}
              />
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
              <Input
                id={phoneInputId}
                label="Telefone de contato (opcional)"
                placeholder="(31) 98888-8888"
                value={phone}
                onChange={(e) => setPhone(formatarMascaraTelefone(e.target.value))}
              />

              <Input
                id={dateInputId}
                label="Data em que foi apoiado/designado (opcional)"
                type="text"
                inputMode="numeric"
                placeholder="DD/MM/AAAA"
                maxLength={10}
                value={supportDate}
                onChange={(e) => setSupportDate(formatarMascaraData(e.target.value))}
                error={!supportDateValidation.isValid ? supportDateValidation.message : undefined}
                iconRight={<MaterialSymbol name="calendar_today" size={18} className="text-on-surface-variant" />}
              />
            </div>

            {/* Área de Atuação e Chamado */}
            <div className="space-y-4 pt-3 border-t border-outline-variant/20">
              <div className="space-y-1.5">
                <label htmlFor={editAreaSelectId} className="block text-sm font-semibold text-on-surface">
                  Área de atuação do líder
                </label>
                <Select
                  id={editAreaSelectId}
                  value={editAccessArea}
                  onChange={(e) =>
                    handleEditAreaChange(e.target.value as "estaca" | "unidade")
                  }
                >
                  {ACCESS_AREAS.map((a) => (
                    <option key={a.value} value={a.value}>
                      {a.label}
                    </option>
                  ))}
                </Select>
                <p className="text-xs text-on-surface-variant">
                  Alterar a área transfere o mesmo login e senha do líder para a nova designação, sem precisar criar outra conta.
                </p>
              </div>

              {editAccessArea === "unidade" && (
                <>
                  <div className="space-y-1.5 animate-in fade-in duration-150">
                    <label htmlFor={editUnitSelectId} className="block text-sm font-semibold text-on-surface">
                      Unidade de atuação
                    </label>
                    <Select
                      id={editUnitSelectId}
                      value={editUnitId}
                      onChange={(e) => handleEditUnitChange(e.target.value)}
                    >
                      <option value="">Selecione a unidade...</option>
                      {activeUnits.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div className="space-y-2 animate-in fade-in duration-150">
                    <span className="block text-sm font-semibold text-on-surface">
                      Escopo de acesso na unidade
                    </span>
                    <div
                      role="radiogroup"
                      aria-label="Escopo de acesso na unidade"
                      className="grid grid-cols-1 sm:grid-cols-2 gap-3"
                    >
                      {UNIT_ACCESS_SCOPE_OPTIONS.map((opt) => {
                        const selected = editUnitAccessScope === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            id={`btn-edit-unit-scope-${opt.value}`}
                            onClick={() => handleEditUnitScopeChange(opt.value)}
                            className={`text-left p-3.5 rounded-xl border transition-all min-h-[44px] cursor-pointer flex items-start gap-3 ${
                              selected
                                ? "border-primary bg-info-container/70 text-on-surface shadow-xs"
                                : "border-outline-variant/40 bg-surface-container-lowest text-on-surface hover:bg-surface-container-low"
                            }`}
                          >
                            <span
                              className={`mt-0.5 w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                                selected ? "border-primary" : "border-outline"
                              }`}
                            >
                              {selected && (
                                <span className="w-2 h-2 rounded-full bg-primary" />
                              )}
                            </span>
                            <span className="min-w-0 flex-1 space-y-0.5">
                              <span className="block text-sm font-bold leading-snug">
                                {opt.label}
                              </span>
                              <span className="block text-xs text-on-surface-variant leading-relaxed">
                                {opt.description}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}

              <div className="space-y-1.5">
                <label htmlFor={callingSelectId} className="block text-sm font-semibold text-on-surface">
                  Chamado
                </label>
                <Select
                  id={callingSelectId}
                  value={callingTitle}
                  onChange={(e) => setCallingTitle(e.target.value)}
                >
                  <option value="">Selecione o chamado...</option>
                  {editAccessArea === "estaca"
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
            </div>

            {/* Se for Sumo Conselheiro na Estaca: configurações específicas */}
            {editAccessArea === "estaca" && callingTitle === "Sumo Conselheiro" && (
              <HighCouncilAccountFields
                highCouncilUnitSelectId={highCouncilUnitSelectId}
                highCouncilUnitId={highCouncilUnitId}
                onHighCouncilUnitChange={setHighCouncilUnitId}
                units={activeUnits}
                assignmentTypeSelectId={assignmentTypeSelectId}
                assignmentType={assignmentType}
                onAssignmentTypeChange={setAssignmentType}
                counselorSelectId={counselorSelectId}
                selectedCounselorTitle={selectedCounselorTitle}
                onCounselorTitleChange={setSelectedCounselorTitle}
                counselors={counselors}
                counselorLabel="Conselheiro da Presidência da Estaca responsável"
                responsibilitiesHeading="Responsabilidades na Estaca"
                vaSectionTitle="Indicadores de Foco — Visão de Área (VA)"
                rtSectionTitle="Relatórios Trimestrais (RT)"
                assignedResponsibilities={assignedResponsibilities}
                selectedResponsibilities={selectedResponsibilities}
                onToggleResponsibility={handleToggleResponsibility}
                missionaryScope={highCouncilMissionaryScope}
                onMissionaryScopeChange={setHighCouncilMissionaryScope}
                responsibleUnitName={unitMap.get(highCouncilUnitId)}
                hasAllUnitsAccess={hasHighCouncilAllUnitsAccess}
                excludedAccount={selectedAccount}
                isAuditor={isAuditor}
                onAuditorChange={setIsAuditor}
                auditorSwitchId="switch-auditoria-edit"
                checkboxIdPrefix="check-edit"
                vaRtTwoColumns
                containerClassName="space-y-5 pt-3 border-t border-outline-variant/20 animate-in fade-in duration-150"
              />
            )}

            {/* Ações do Formulário */}
            <div className="pt-4 border-t border-outline-variant/20 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              {/* Botão de Remover Acesso */}
              <button
                type="button"
                onClick={() => setShowDeactivateDialog(true)}
                className="text-xs py-2.5 px-4 min-h-[44px] rounded-xl border border-error-border text-on-error-container hover:bg-error-container/50 font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                title="Remover acesso do líder"
              >
                <MaterialSymbol name="person_remove" size={18} />
                <span>Remover acesso deste líder</span>
              </button>

              {/* Botão Salvar */}
              <PrimaryButton
                type="submit"
                disabled={isSubmitting}
                className="py-2.5 px-6 min-h-[44px] text-sm flex items-center justify-center gap-1.5"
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
            <div className="w-9 h-9 rounded-full bg-surface-container-high text-on-surface-variant flex items-center justify-center shrink-0">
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
                    <StatusChip variant="neutral" label="Acesso Inativo" />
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
                    className="text-xs min-h-[44px] px-3 inline-flex items-center gap-1.5 text-primary border-primary/30 hover:bg-primary/5"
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
      {/* 4. Confirmar salvamento de alterações */}
      <ConfirmDialog
        isOpen={showSaveConfirmDialog}
        title="Confirmar alterações?"
        description={`Deseja salvar as alterações para ${selectedAccount?.memberName || "este líder"}? Modificações: ${pendingSaveChanges.join(" · ")}.`}
        confirmText="Confirmar e salvar"
        cancelText="Cancelar"
        isDestructive={false}
        onConfirm={handleConfirmSaveChanges}
        onCancel={() => setShowSaveConfirmDialog(false)}
      />
    </div>
    </GestaoModuleGuard>
  );
}
