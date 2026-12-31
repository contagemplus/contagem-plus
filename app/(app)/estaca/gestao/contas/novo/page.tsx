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
import { useSafeAuth } from "@/components/auth-provider";
import { HighCouncilAccountFields } from "@/components/stake/management/HighCouncilAccountFields";
import { db } from "@/lib/storage";
import { Member, Unit, UnitAccessScope, HighCouncilUnitsScope } from "@/lib/types";
import { mergeUnitCallingOptions, validateSupportDate } from "@/lib/utils/account-form";
import { searchMembers } from "@/lib/utils/member-search";
import {
  copyToClipboard,
  formatarMascaraData,
  formatarMascaraTelefone,
  formatBrazilianPersonName,
  formatCallingTitle,
} from "@/lib/utils";
import {
  ACCESS_AREAS,
  STAKE_CALLING_OPTIONS,
  STAKE_PRESIDENCY_CALLINGS,
  UNIT_ACCESS_SCOPE_OPTIONS,
  hasMissionaryHighCouncilResponsibility,
} from "@/lib/constants/account-management";
import {
  generateSuggestedUsername,
  isValidUsernameFormat,
  isUsernameAvailable,
  isMemberAccountActive,
  findInactiveAccountByMemberId,
  listAssignedResponsibilities,
  getStakePresidencyCounselors,
  createPendingAccount,
  formatInviteCopyMessage,
  resolveMemberAutoCalling,
} from "@/lib/services/account-management";
import { CONTAGEM_STAKE_ID } from "@/lib/services/stakes";
import { isSupabaseBackendEnabled } from "@/lib/supabase/config";

export default function NovoUsuarioPage() {
  const router = useRouter();
  const { user } = useSafeAuth();

  // Dados mestres
  const [members, setMembers] = useState<Member[]>([]);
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

  // 1. Seleção de Membro
  const [memberSearchQuery, setMemberSearchQuery] = useState("");
  const [selectedMember, setSelectedMember] = useState<Member | null>(null);
  const [showMemberSuggestions, setShowMemberSuggestions] = useState(false);
  const [highlightedSuggestionIndex, setHighlightedSuggestionIndex] = useState(-1);

  // 2. Nome de usuário
  const [username, setUsername] = useState("");

  // 3. Informações do chamado
  const [supportDate, setSupportDate] = useState("");
  const [phone, setPhone] = useState("");

  // 4. Área de acesso
  const [accessArea, setAccessArea] = useState<"estaca" | "unidade" | "">("");

  // 5. Chamado na Estaca
  const [stakeCalling, setStakeCalling] = useState<string>("");

  // 5.1 Campos de Sumo Conselheiro
  const [highCouncilUnitId, setHighCouncilUnitId] = useState<string>("");
  const [assignmentType, setAssignmentType] = useState<"unidade" | "quorum_elderes">("unidade");
  const [selectedCounselorTitle, setSelectedCounselorTitle] = useState<string>("");
  const [selectedResponsibilities, setSelectedResponsibilities] = useState<string[]>([]);
  const [highCouncilMissionaryScope, setHighCouncilMissionaryScope] =
    useState<HighCouncilUnitsScope>("assigned_unit");
  const [isAuditor, setIsAuditor] = useState<boolean>(false);

  // 6. Campos de Unidade
  const [selectedUnitId, setSelectedUnitId] = useState<string>("");
  const [unitAccessScope, setUnitAccessScope] = useState<UnitAccessScope>("full");
  const [unitCalling, setUnitCalling] = useState<string>("");
  const [isCallingAutoFilled, setIsCallingAutoFilled] = useState<boolean>(false);

  // Estado do Convite Gerado
  const [generatedInvite, setGeneratedInvite] = useState<{
    token: string;
    expiresAt: string;
    username: string;
    memberName: string;
  } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showExitDialog, setShowExitDialog] = useState(false);
  const memberContainerRef = useRef<HTMLDivElement>(null);

  // IDs para acessibilidade
  const memberInputId = useId();
  const memberListboxId = useId();
  const usernameInputId = useId();
  const dateInputId = useId();
  const phoneInputId = useId();
  const areaSelectId = useId();
  const stakeCallingSelectId = useId();
  const highCouncilUnitSelectId = useId();
  const assignmentTypeSelectId = useId();
  const counselorSelectId = useId();
  const unitSelectId = useId();
  const unitCallingSelectId = useId();

  // Verifica se há dados preenchidos no formulário (desativa após convite já gerado)
  const hasDirtyData = useMemo(() => {
    if (generatedInvite) return false;
    return Boolean(
      selectedMember ||
      memberSearchQuery.trim() ||
      username.trim() ||
      supportDate.trim() ||
      phone.trim() ||
      accessArea
    );
  }, [generatedInvite, selectedMember, memberSearchQuery, username, supportDate, phone, accessArea]);

  // Intercepta o botão voltar do dispositivo/navegador quando há dados preenchidos
  useEffect(() => {
    if (!hasDirtyData) return;

    window.history.pushState({ formDirty: true }, "");

    const handlePopState = () => {
      setShowExitDialog(true);
      window.history.pushState({ formDirty: true }, "");
    };

    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, [hasDirtyData]);

  // Fecha a lista flutuante de membros ao clicar fora ou pressionar Escape
  useEffect(() => {
    if (!showMemberSuggestions) return;

    const handleClickOutside = (event: MouseEvent | TouchEvent) => {
      if (
        memberContainerRef.current &&
        !memberContainerRef.current.contains(event.target as Node)
      ) {
        setShowMemberSuggestions(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setShowMemberSuggestions(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchstart", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [showMemberSuggestions]);

  const handleBack = (e?: React.MouseEvent) => {
    if (hasDirtyData) {
      if (e) e.preventDefault();
      setShowExitDialog(true);
    }
  };

  const resetHighCouncilFields = () => {
    setHighCouncilUnitId("");
    setAssignmentType("unidade");
    setSelectedCounselorTitle("");
    setSelectedResponsibilities([]);
    setHighCouncilMissionaryScope("assigned_unit");
    setIsAuditor(false);
  };

  const handleResetForm = () => {
    setGeneratedInvite(null);
    setSelectedMember(null);
    setMemberSearchQuery("");
    setShowMemberSuggestions(false);
    setHighlightedSuggestionIndex(-1);
    setUsername("");
    setSupportDate("");
    setPhone("");
    setAccessArea("");
    setStakeCalling("");
    resetHighCouncilFields();
    setSelectedUnitId("");
    setUnitAccessScope("full");
    setUnitCalling("");
    setIsCallingAutoFilled(false);
    setAssignedResponsibilities(listAssignedResponsibilities());
  };

  // Carrega dados iniciais (somente membros elegíveis de unidades ativas, excluindo amigos da Igreja)
  useEffect(() => {
    const allUnits = db.getUnits().filter((u) => u.active !== false);
    setUnits(allUnits);
    const activeUnitIds = new Set(allUnits.map((u) => u.id));
    const eligibleMembers = db
      .getMembers()
      .filter(
        (m) =>
          !m.isFriendOfChurch &&
          m.memberStatus !== "amigo_da_igreja" &&
          (!m.unitId || activeUnitIds.has(m.unitId))
      );
    setMembers(eligibleMembers);
    setCounselors(getStakePresidencyCounselors(CONTAGEM_STAKE_ID));
    setAssignedResponsibilities(listAssignedResponsibilities());
  }, []);

  // Mapeamento rápido de unidades por ID
  const unitMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const u of units) {
      map.set(u.id, u.name);
    }
    return map;
  }, [units]);

  // Sugestões de membros
  const memberSuggestions = useMemo(() => {
    if (!memberSearchQuery.trim()) return [];
    return searchMembers(members, memberSearchQuery, 6);
  }, [members, memberSearchQuery]);

  // Manipula seleção de membro
  const handleSelectMember = (m: Member) => {
    setSelectedMember(m);
    setMemberSearchQuery(m.fullName);
    setShowMemberSuggestions(false);
    setHighlightedSuggestionIndex(-1);

    // Sugere nome de usuário padrão
    const suggested = generateSuggestedUsername(m.fullName);
    setUsername(suggested);

    // Preenche telefone se disponível
    if (m.phone) {
      setPhone(formatarMascaraTelefone(m.phone));
    } else {
      setPhone("");
    }

    applyAutoCalling(m, accessArea, selectedUnitId, unitAccessScope);
  };

  const handleClearMember = () => {
    setSelectedMember(null);
    setMemberSearchQuery("");
    setShowMemberSuggestions(false);
    setHighlightedSuggestionIndex(-1);
    setUsername("");
    setPhone("");
    setSupportDate("");
    setStakeCalling("");
    setUnitCalling("");
    setIsCallingAutoFilled(false);
  };

  // Validação opcional da data de apoio/designação
  const supportDateValidation = useMemo(() => validateSupportDate(supportDate), [supportDate]);

  // Validação do username em tempo real
  const usernameValidation = useMemo(() => {
    if (!username.trim()) {
      return { isValid: false, message: "" };
    }
    if (!isValidUsernameFormat(username)) {
      return {
        isValid: false,
        message: "O nome de usuário deve conter apenas letras minúsculas, números e pontos.",
      };
    }
    if (!isUsernameAvailable(username)) {
      return {
        isValid: false,
        message: `O login "${username}" não está disponível. Por favor, tente outro sobrenome.`,
      };
    }
    return { isValid: true, message: "Nome de usuário disponível." };
  }, [username]);

  // Checagem se membro já tem conta ativa/pendente ou inativa
  const memberAccountConflict = useMemo(() => {
    if (!selectedMember) return false;
    return isMemberAccountActive(selectedMember.id);
  }, [selectedMember]);

  const inactiveMemberAccount = useMemo(() => {
    if (!selectedMember || memberAccountConflict) return undefined;
    return findInactiveAccountByMemberId(selectedMember.id);
  }, [selectedMember, memberAccountConflict]);

  const hasAccountConflict = memberAccountConflict || Boolean(inactiveMemberAccount);

  const mergeUnitOptionsWithDetected = React.useCallback(
    (unitName: string, scope: UnitAccessScope, detected: string[]) =>
      mergeUnitCallingOptions(unitName, scope, detected),
    []
  );

  const detectedUnitCallings = useMemo(() => {
    if (!selectedMember || accessArea !== "unidade" || !selectedUnitId) return [];
    const unitName = unitMap.get(selectedUnitId) || "";
    const resolved = resolveMemberAutoCalling({
      memberId: selectedMember.id,
      memberName: selectedMember.fullName,
      memberUnitId: selectedMember.unitId,
      accessArea: "unidade",
      targetUnitId: selectedUnitId,
      unitName,
      unitAccessScope,
      stakeId: CONTAGEM_STAKE_ID,
    });
    return resolved?.detectedCallings || [];
  }, [selectedMember, accessArea, selectedUnitId, unitMap, unitAccessScope]);

  // Opções de chamados de unidade baseadas no tipo de unidade, escopo e chamados atuais do membro
  const unitCallingOptions = useMemo(() => {
    if (!selectedUnitId) return [];
    const unitName = unitMap.get(selectedUnitId) || "";
    return mergeUnitOptionsWithDetected(unitName, unitAccessScope, detectedUnitCallings);
  }, [selectedUnitId, unitMap, unitAccessScope, detectedUnitCallings, mergeUnitOptionsWithDetected]);

  const applyAutoCalling = (
    member: Member | null,
    area: "estaca" | "unidade" | "",
    unitId: string,
    scope: UnitAccessScope
  ) => {
    if (!member || !area) {
      setIsCallingAutoFilled(false);
      return;
    }

    if (area === "estaca") {
      const resolved = resolveMemberAutoCalling({
        memberId: member.id,
        memberName: member.fullName,
        memberUnitId: member.unitId,
        accessArea: "estaca",
        stakeId: CONTAGEM_STAKE_ID,
      });
      if (resolved?.callingTitle) {
        setStakeCalling(resolved.callingTitle);
        setIsCallingAutoFilled(true);
        if (resolved.callingTitle !== "Sumo Conselheiro") {
          resetHighCouncilFields();
        }
      } else {
        setIsCallingAutoFilled(false);
      }
      return;
    }

    if (!unitId) {
      setUnitCalling("");
      setIsCallingAutoFilled(false);
      return;
    }

    const unitName = unitMap.get(unitId) || "";
    const resolved = resolveMemberAutoCalling({
      memberId: member.id,
      memberName: member.fullName,
      memberUnitId: member.unitId,
      accessArea: "unidade",
      targetUnitId: unitId,
      unitName,
      unitAccessScope: scope,
      stakeId: CONTAGEM_STAKE_ID,
    });

    if (resolved?.callingTitle) {
      const availableOptions = mergeUnitOptionsWithDetected(
        unitName,
        scope,
        resolved.detectedCallings
      );
      const normResolved = resolved.callingTitle
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .trim();
      const matchedOpt =
        availableOptions.find(
          (opt) =>
            opt
              .toLowerCase()
              .normalize("NFD")
              .replace(/[\u0300-\u036f]/g, "")
              .trim() === normResolved
        ) || resolved.callingTitle;
      setUnitCalling(matchedOpt);
      setIsCallingAutoFilled(true);
    } else {
      const validBase = mergeUnitOptionsWithDetected(unitName, scope, []);
      if (unitCalling && !validBase.includes(unitCalling)) {
        setUnitCalling("");
      }
      setIsCallingAutoFilled(false);
    }
  };

  const handleUnitAccessScopeChange = (nextScope: UnitAccessScope) => {
    setUnitAccessScope(nextScope);
    if (selectedUnitId) {
      applyAutoCalling(selectedMember, "unidade", selectedUnitId, nextScope);
    } else {
      setIsCallingAutoFilled(false);
    }
  };

  // Alterna responsabilidade no Sumo Conselho
  const handleToggleResponsibility = (code: string) => {
    setSelectedResponsibilities((prev) => {
      const next = prev.includes(code)
        ? prev.filter((c) => c !== code)
        : [...prev, code];
      const prevHasMissionary = hasMissionaryHighCouncilResponsibility(prev);
      const nextHasMissionary = hasMissionaryHighCouncilResponsibility(next);
      if (!prevHasMissionary && nextHasMissionary) {
        setHighCouncilMissionaryScope("all_units");
      } else if (prevHasMissionary && !nextHasMissionary) {
        setHighCouncilMissionaryScope("assigned_unit");
      }
      return next;
    });
  };

  // Lista objetiva do que ainda falta preencher antes de liberar "Gerar convite"
  const missingFields = useMemo(() => {
    const missing: string[] = [];
    if (!selectedMember) missing.push("Selecionar o membro");
    if (hasAccountConflict) missing.push("Resolver conta existente do membro");
    if (!username.trim() || !usernameValidation.isValid) {
      missing.push("Informar um nome de usuário válido e disponível");
    }
    if (!supportDateValidation.isValid) {
      missing.push("Corrigir a data de apoio/designação");
    }
    if (!accessArea) {
      missing.push("Selecionar a área de acesso (Estaca ou Unidade)");
    } else if (accessArea === "estaca") {
      if (!stakeCalling) missing.push("Selecionar o chamado na Estaca");
      if (stakeCalling === "Sumo Conselheiro") {
        if (!highCouncilUnitId) missing.push("Selecionar a unidade de responsabilidade");
        if (!selectedCounselorTitle) missing.push("Selecionar o conselheiro responsável");
        if (selectedResponsibilities.length === 0) {
          missing.push("Marcar pelo menos uma responsabilidade (VA, RT ou Mordomia)");
        }
      }
    } else if (accessArea === "unidade") {
      if (!selectedUnitId) missing.push("Selecionar a unidade de atuação");
      if (!unitCalling) missing.push("Selecionar o chamado na unidade");
    }
    return missing;
  }, [
    selectedMember,
    hasAccountConflict,
    username,
    usernameValidation.isValid,
    supportDateValidation.isValid,
    accessArea,
    stakeCalling,
    highCouncilUnitId,
    selectedCounselorTitle,
    selectedResponsibilities.length,
    selectedUnitId,
    unitCalling,
  ]);

  const isFormValid = missingFields.length === 0;

  // Ação de Gerar Convite
  const handleGenerateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFormValid || !selectedMember) return;

    setIsSubmitting(true);
    try {
      const memberUnitName = selectedMember.unitId
        ? unitMap.get(selectedMember.unitId) || "Estaca Contagem"
        : "Estaca Contagem";

      let callingTitle = "";
      let highCouncilDetails = undefined;

      if (accessArea === "estaca") {
        callingTitle = stakeCalling;
        if (stakeCalling === "Sumo Conselheiro") {
          const respUnitName = unitMap.get(highCouncilUnitId) || "";
          const counselorName =
            selectedCounselorTitle === counselors.firstCounselor.title
              ? counselors.firstCounselor.name
              : counselors.secondCounselor.name;

          highCouncilDetails = {
            responsibleUnitId: highCouncilUnitId,
            responsibleUnitName: respUnitName,
            assignmentType,
            responsibleCounselorTitle: selectedCounselorTitle,
            responsibleCounselorName: counselorName,
            responsibilities: selectedResponsibilities,
            isAuditor,
          };
        }
      } else {
        callingTitle = unitCalling;
      }

      const normalizedCallingTitle = formatCallingTitle(callingTitle);
      const effectiveHighCouncilMissionaryScope: HighCouncilUnitsScope | undefined =
        accessArea === "estaca" && normalizedCallingTitle === "Sumo Conselheiro"
          ? hasMissionaryHighCouncilResponsibility(selectedResponsibilities)
            ? highCouncilMissionaryScope
            : "assigned_unit"
          : undefined;

      if (isSupabaseBackendEnabled()) {
        const res = await fetch("/api/accounts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            memberId: selectedMember.id,
            username: username.trim().toLowerCase(),
            phone: phone.trim() || undefined,
            supportDate: supportDate.trim() || undefined,
            accessArea: accessArea as "estaca" | "unidade",
            callingTitle: normalizedCallingTitle,
            unitId: accessArea === "unidade" ? selectedUnitId : undefined,
            unitAccessScope: accessArea === "unidade" ? unitAccessScope : undefined,
            highCouncilDetails,
            ...(effectiveHighCouncilMissionaryScope
              ? { highCouncilMissionaryScope: effectiveHighCouncilMissionaryScope }
              : {}),
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
          account?: {
            id: string;
            username: string;
            memberId: string;
            memberName: string;
            memberUnitId: string;
            callingTitle: string;
            accessArea: "estaca" | "unidade";
            unitId?: string;
            status: "pending";
            accessMode: "geral" | "restrito";
            unitAccessScope?: UnitAccessScope;
            highCouncilUnitScope?: HighCouncilUnitsScope;
            highCouncilMissionaryScope?: HighCouncilUnitsScope;
            unitFullAccess: boolean;
            createdAt: string;
          };
          invite?: {
            id: string;
            accountId: string;
            username: string;
            memberName: string;
            token: string;
            expiresAt: string;
            createdAt: string;
            status: "Pendente";
          };
        };

        if (!res.ok || !data.account || !data.invite) {
          throw new Error(data.error || "Erro ao criar conta e gerar convite no servidor.");
        }

        const formattedMemberName = formatBrazilianPersonName(data.account.memberName);
        db.saveUserAccount({
          id: data.account.id,
          memberId: data.account.memberId,
          memberName: formattedMemberName,
          memberUnitId: data.account.memberUnitId || "",
          memberUnitName,
          username: data.account.username,
          phone: phone.trim() || undefined,
          supportDate: supportDate.trim() || undefined,
          accessArea: data.account.accessArea,
          callingTitle: data.account.callingTitle,
          stakeId: user?.stakeId || CONTAGEM_STAKE_ID,
          unitId: data.account.unitId,
          highCouncilDetails:
            normalizedCallingTitle === "Sumo Conselheiro" ? highCouncilDetails : undefined,
          permissions: {
            accessMode: data.account.accessMode,
            modules: { conselho: {}, gestao: {} },
            unitFullAccess: data.account.unitFullAccess,
            ...(data.account.unitAccessScope
              ? { unitAccessScope: data.account.unitAccessScope }
              : {}),
            ...(data.account.highCouncilUnitScope
              ? { highCouncilUnitScope: data.account.highCouncilUnitScope }
              : {}),
            ...(data.account.highCouncilMissionaryScope
              ? { highCouncilMissionaryScope: data.account.highCouncilMissionaryScope }
              : {}),
          },
          status: "pending",
          createdAt: data.account.createdAt,
          updatedAt: data.account.createdAt,
        });
        db.saveUserInvite({
          id: data.invite.id,
          accountId: data.invite.accountId,
          username: data.invite.username,
          memberName: formattedMemberName,
          token: data.invite.token,
          createdAt: data.invite.createdAt,
          expiresAt: data.invite.expiresAt,
          status: "Pendente",
        });

        setGeneratedInvite({
          token: data.invite.token,
          expiresAt: data.invite.expiresAt,
          username: data.invite.username,
          memberName: formattedMemberName,
        });
        toast.success("Convite exclusivo gerado e salvo no servidor!");
        return;
      }

      const { invite } = createPendingAccount({
        memberId: selectedMember.id,
        memberName: formatBrazilianPersonName(selectedMember.fullName),
        memberUnitId: selectedMember.unitId || "",
        memberUnitName,
        username,
        phone,
        supportDate,
        accessArea: accessArea as "estaca" | "unidade",
        callingTitle: normalizedCallingTitle,
        stakeId: CONTAGEM_STAKE_ID,
        unitId: accessArea === "unidade" ? selectedUnitId : undefined,
        unitAccessScope: accessArea === "unidade" ? unitAccessScope : undefined,
        highCouncilDetails,
        ...(effectiveHighCouncilMissionaryScope
          ? { highCouncilMissionaryScope: effectiveHighCouncilMissionaryScope }
          : {}),
      });

      setGeneratedInvite({
        token: invite.token,
        expiresAt: invite.expiresAt,
        username: invite.username,
        memberName: invite.memberName,
      });
      toast.success("Convite exclusivo gerado com sucesso!");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erro ao gerar convite.";
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyFormattedInvite = async () => {
    if (!generatedInvite) return;
    try {
      const message = formatInviteCopyMessage(
        generatedInvite.token,
        generatedInvite.expiresAt
      );
      const success = await copyToClipboard(message);
      if (success) {
        toast.success("Convite formatado copiado com sucesso!");
      } else {
        toast.error("Não foi possível copiar.");
      }
    } catch {
      toast.error("Erro ao copiar convite.");
    }
  };

  return (
    <GestaoModuleGuard
      cardId="gerenciamento_contas"
      requiredLevel="edit"
      backHref="/estaca/gestao/contas"
    >
    <div className="flex flex-col pb-8 gap-5 w-full max-w-5xl mx-auto">
      {/* Navegação e Cabeçalho */}
      <div className="space-y-3 pt-1">
        <BackButton href="/estaca/gestao/contas" onClick={handleBack} />
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-on-surface">
          Adicionar Novo Usuário
        </h1>
        <p className="text-sm sm:text-base text-on-surface-variant leading-relaxed">
          Cadastre as informações do líder para gerar um convite exclusivo de ativação.
        </p>
      </div>

      {/* Caso o convite já tenha sido gerado com sucesso */}
      {generatedInvite ? (
        <Card className="p-6 sm:p-8 border border-success-border bg-success-container/45 rounded-3xl shadow-card space-y-6 animate-in fade-in zoom-in-95 duration-200">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-success-container text-on-success-container flex items-center justify-center shrink-0 shadow-sm">
              <MaterialSymbol name="mark_email_read" size={26} />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-on-surface">
                Convite Gerado com Sucesso!
              </h2>
              <p className="text-xs sm:text-sm text-on-surface-variant">
                Para o líder: <strong className="text-on-surface font-semibold">{generatedInvite.memberName}</strong> ({generatedInvite.username})
              </p>
            </div>
          </div>

          <div className="p-4 bg-surface rounded-2xl border border-outline-variant/40 space-y-3">
            <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
              Envie este convite somente para o líder selecionado. Este link é pessoal e não deve ser compartilhado com outras pessoas. O convite ficará disponível por 2 horas ou até que a conta seja criada.
            </p>
            {isSupabaseBackendEnabled() ? (
              <p className="text-xs text-on-surface-variant leading-relaxed">
                <strong className="text-on-surface">Pronto para envio:</strong> envie este link ao líder para ele definir sua própria senha em qualquer dispositivo.
              </p>
            ) : (
              <p className="text-xs text-on-surface-variant leading-relaxed">
                <strong className="text-on-surface">Armazenamento local:</strong> nesta fase em <code className="font-mono">localStorage</code>, teste o link no mesmo navegador e dispositivo em que o convite foi gerado.
              </p>
            )}

            <div className="pt-2 border-t border-outline-variant/30 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-on-surface-variant">
                <strong>Expira em:</strong>{" "}
                <span className="font-semibold text-on-surface">
                  {new Date(generatedInvite.expiresAt).toLocaleDateString("pt-BR")} às{" "}
                  {new Date(generatedInvite.expiresAt).toLocaleTimeString("pt-BR", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </span>
              <span className="text-on-success-container font-semibold flex items-center gap-1">
                <MaterialSymbol name="timer" size={16} />
                Válido por 2 horas
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <PrimaryButton
              type="button"
              onClick={handleCopyFormattedInvite}
              className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 py-2.5"
            >
              <MaterialSymbol name="content_copy" size={20} />
              Copiar convite
            </PrimaryButton>

            <Link
              href={`/convite/${generatedInvite.token}`}
              target="_blank"
              className="flex-1"
            >
              <SecondaryButton
                type="button"
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 py-2.5"
              >
                <MaterialSymbol name="open_in_new" size={20} />
                Acessar link do convite
              </SecondaryButton>
            </Link>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
            <button
              type="button"
              onClick={handleResetForm}
              className="text-xs font-semibold text-on-surface-variant hover:text-primary hover:underline cursor-pointer min-h-[44px] px-2"
            >
              Adicionar outro usuário
            </button>
            <span className="text-outline-variant/60">•</span>
            <Link
              href="/estaca/gestao/contas"
              className="text-xs font-semibold text-primary hover:underline inline-flex items-center min-h-[44px] px-2"
            >
              Concluir e voltar para o Gerenciamento de Contas
            </Link>
          </div>
        </Card>
      ) : (
        <form onSubmit={handleGenerateInvite} className="space-y-6">
          {/* ETAPA 1: SELEÇÃO DO MEMBRO */}
          <Card className="p-5 sm:p-6 border border-outline-variant/30 rounded-2xl shadow-sm space-y-4 !overflow-visible relative z-30">
            <div className="flex items-center gap-2 pb-2 border-b border-outline-variant/20">
              <span className="w-6 h-6 rounded-full bg-primary/10 text-primary font-bold text-xs flex items-center justify-center">
                1
              </span>
              <h2 className="text-base font-bold text-on-surface">
                Seleção do membro
              </h2>
            </div>

            <div className="relative" ref={memberContainerRef}>
              <Input
                id={memberInputId}
                label="Selecionar membro"
                placeholder="Digite o nome do membro"
                role="combobox"
                aria-expanded={showMemberSuggestions && memberSearchQuery.trim().length > 0}
                aria-controls={memberListboxId}
                aria-autocomplete="list"
                aria-activedescendant={
                  highlightedSuggestionIndex >= 0 && memberSuggestions[highlightedSuggestionIndex]
                    ? `member-option-${memberSuggestions[highlightedSuggestionIndex].id}`
                    : undefined
                }
                value={memberSearchQuery}
                onChange={(e) => {
                  setMemberSearchQuery(e.target.value);
                  if (selectedMember) {
                    setSelectedMember(null);
                  }
                  setHighlightedSuggestionIndex(-1);
                  setShowMemberSuggestions(true);
                }}
                onFocus={() => {
                  if (memberSearchQuery.trim()) {
                    setShowMemberSuggestions(true);
                  }
                }}
                onKeyDown={(e) => {
                  if (!showMemberSuggestions || memberSuggestions.length === 0) return;
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setHighlightedSuggestionIndex((prev) =>
                      prev < memberSuggestions.length - 1 ? prev + 1 : 0
                    );
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setHighlightedSuggestionIndex((prev) =>
                      prev > 0 ? prev - 1 : memberSuggestions.length - 1
                    );
                  } else if (e.key === "Enter" && highlightedSuggestionIndex >= 0) {
                    e.preventDefault();
                    handleSelectMember(memberSuggestions[highlightedSuggestionIndex]);
                  }
                }}
                autoComplete="off"
                iconLeft={<MaterialSymbol name="search" size={20} className="text-on-surface-variant" />}
                iconRight={
                  selectedMember ? (
                    <button
                      type="button"
                      onClick={handleClearMember}
                      className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors cursor-pointer"
                      title="Limpar seleção"
                      aria-label="Limpar seleção"
                    >
                      <MaterialSymbol name="close" size={18} />
                    </button>
                  ) : undefined
                }
              />

              {/* Lista flutuante de sugestões */}
              {showMemberSuggestions && memberSearchQuery.trim().length > 0 && (
                <div
                  id={memberListboxId}
                  role="listbox"
                  aria-label="Sugestões de membros"
                  className="absolute z-50 left-0 right-0 top-full mt-1.5 bg-surface border border-outline-variant rounded-xl shadow-2xl overflow-hidden max-h-64 overflow-y-auto divide-y divide-outline-variant/30"
                >
                  {memberSuggestions.length === 0 ? (
                    <div className="px-4 py-3 text-xs sm:text-sm text-on-surface-variant">
                      Nenhum membro elegível encontrado com este nome.
                    </div>
                  ) : (
                    memberSuggestions.map((m, idx) => {
                      const unitName = m.unitId
                        ? unitMap.get(m.unitId) || "Unidade não identificada"
                        : "Estaca";
                      const hasActive = isMemberAccountActive(m.id);
                      const hasInactive = !hasActive && Boolean(findInactiveAccountByMemberId(m.id));
                      const isHighlighted = idx === highlightedSuggestionIndex;

                      return (
                        <button
                          key={m.id}
                          id={`member-option-${m.id}`}
                          role="option"
                          aria-selected={isHighlighted}
                          type="button"
                          className={`w-full text-left px-4 py-3 min-h-[44px] transition-colors flex items-center justify-between gap-2 focus:bg-surface-container-low focus:outline-none cursor-pointer ${
                            isHighlighted ? "bg-surface-container-low" : "hover:bg-surface-container-low"
                          }`}
                          onClick={() => handleSelectMember(m)}
                        >
                          <div className="min-w-0">
                            <span className="font-bold text-sm text-on-surface block truncate">
                              {m.fullName}
                            </span>
                            <span className="text-xs text-on-surface-variant font-medium block truncate">
                              {unitName}
                            </span>
                          </div>
                          {hasActive && (
                            <StatusChip size="sm" variant="warning" label="Já possui conta" />
                          )}
                          {hasInactive && (
                            <StatusChip size="sm" variant="neutral" label="Conta inativa" />
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>

            {selectedMember && (
              <div className="p-3 bg-primary/5 rounded-xl border border-primary/20 flex items-center justify-between">
                <div>
                  <p className="text-xs text-on-surface-variant font-medium">
                    Membro selecionado:
                  </p>
                  <p className="text-sm font-bold text-on-surface">
                    {selectedMember.fullName}
                  </p>
                  <p className="text-xs text-primary font-medium">
                    {selectedMember.unitId ? unitMap.get(selectedMember.unitId) : "Estaca"}
                  </p>
                </div>
                <MaterialSymbol name="check_circle" size={22} className="text-primary" />
              </div>
            )}

            {memberAccountConflict && (
              <div className="p-3.5 bg-error-container border border-error-border rounded-xl text-xs text-on-error-container flex items-start gap-2.5">
                <MaterialSymbol name="error" size={18} className="shrink-0 mt-0.5 text-on-error-container" />
                <div>
                  <strong>Conta já existente:</strong> Este membro já possui uma conta ativa ou em processo de ativação. Um membro não pode possuir duas contas ativas simultaneamente.
                </div>
              </div>
            )}

            {inactiveMemberAccount && (
              <div className="p-3.5 bg-warning-container border border-warning-border rounded-xl text-xs text-on-warning-container flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <MaterialSymbol name="person_off" size={18} className="shrink-0 mt-0.5 text-on-warning-container" />
                  <div>
                    <strong>Conta inativa encontrada ({inactiveMemberAccount.username}):</strong> este membro já teve acesso anteriormente. Em vez de criar uma nova conta, reative a conta existente.
                  </div>
                </div>
                <Link
                  href={`/estaca/gestao/contas/editar?accountId=${inactiveMemberAccount.id}`}
                  className="shrink-0 inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 rounded-xl bg-surface text-on-surface border border-outline-variant/40 font-semibold hover:bg-surface-container-low transition-colors"
                >
                  <MaterialSymbol name="how_to_reg" size={16} />
                  <span>Reativar em Editar usuário</span>
                </Link>
              </div>
            )}
          </Card>

          {/* PROGRESSIVE DISCLOSURE: Exibir etapas seguintes apenas após selecionar o membro */}
          {selectedMember && !hasAccountConflict && (
            <>
              {/* ETAPA 2: NOME DE USUÁRIO */}
              <Card className="p-5 sm:p-6 border border-outline-variant/30 rounded-2xl shadow-sm space-y-4">
                <div className="flex items-center gap-2 pb-2 border-b border-outline-variant/20">
                  <span className="w-6 h-6 rounded-full bg-primary/10 text-primary font-bold text-xs flex items-center justify-center">
                    2
                  </span>
                  <h2 className="text-base font-bold text-on-surface">
                    Nome de usuário (Login)
                  </h2>
                </div>

                <div className="space-y-1.5">
                  <Input
                    id={usernameInputId}
                    label="Usuário sugerido"
                    value={username}
                    onChange={(e) => {
                      setUsername(e.target.value.toLowerCase().replace(/[@\s]+/g, ""));
                    }}
                    error={!usernameValidation.isValid && username ? usernameValidation.message : undefined}
                    helperText={usernameValidation.isValid ? usernameValidation.message : undefined}
                  />

                  <p className="text-xs text-on-surface-variant leading-relaxed pt-1">
                    O usuário deve utilizar o primeiro nome e um dos sobrenomes do membro, preferencialmente o último sobrenome.
                  </p>
                </div>
              </Card>

              {/* ETAPA 3: INFORMAÇÕES DO CHAMADO */}
              <Card className="p-5 sm:p-6 border border-outline-variant/30 rounded-2xl shadow-sm space-y-4">
                <div className="flex items-center gap-2 pb-2 border-b border-outline-variant/20">
                  <span className="w-6 h-6 rounded-full bg-primary/10 text-primary font-bold text-xs flex items-center justify-center">
                    3
                  </span>
                  <h2 className="text-base font-bold text-on-surface">
                    Informações do chamado
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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

                  <Input
                    id={phoneInputId}
                    label="Telefone de contato (opcional)"
                    placeholder="(31) 98888-8888"
                    value={phone}
                    onChange={(e) => setPhone(formatarMascaraTelefone(e.target.value))}
                  />
                </div>
              </Card>

              {/* ETAPA 4: ÁREA DE ACESSO */}
              <Card className="p-5 sm:p-6 border border-outline-variant/30 rounded-2xl shadow-sm space-y-4">
                <div className="flex items-center gap-2 pb-2 border-b border-outline-variant/20">
                  <span className="w-6 h-6 rounded-full bg-primary/10 text-primary font-bold text-xs flex items-center justify-center">
                    4
                  </span>
                  <h2 className="text-base font-bold text-on-surface">
                    Área de acesso
                  </h2>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor={areaSelectId} className="block text-sm font-semibold text-on-surface">
                    Onde este líder exercerá seu acesso?
                  </label>
                  <Select
                    id={areaSelectId}
                    value={accessArea}
                    onChange={(e) => {
                      const nextArea = e.target.value as "estaca" | "unidade" | "";
                      setAccessArea(nextArea);
                      setStakeCalling("");
                      resetHighCouncilFields();
                      setSelectedUnitId("");
                      setUnitCalling("");
                      setIsCallingAutoFilled(false);
                      if (nextArea === "estaca") {
                        applyAutoCalling(selectedMember, "estaca", "", unitAccessScope);
                      }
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
              </Card>

              {/* ETAPA 5A: SELEÇÃO PARA ESTACA CONTAGEM */}
              {accessArea === "estaca" && (
                <Card className="p-5 sm:p-6 border border-outline-variant/30 rounded-2xl shadow-sm space-y-5 animate-in fade-in duration-200">
                  <div className="flex items-center gap-2 pb-2 border-b border-outline-variant/20">
                    <span className="w-6 h-6 rounded-full bg-primary/10 text-primary font-bold text-xs flex items-center justify-center">
                      5
                    </span>
                    <h2 className="text-base font-bold text-on-surface">
                      Chamado na Estaca
                    </h2>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor={stakeCallingSelectId} className="block text-sm font-semibold text-on-surface">
                      Chamado na Estaca
                    </label>
                    <Select
                      id={stakeCallingSelectId}
                      value={stakeCalling}
                      onChange={(e) => {
                        const next = e.target.value;
                        setStakeCalling(next);
                        setIsCallingAutoFilled(false);
                        if (next !== "Sumo Conselheiro") {
                          resetHighCouncilFields();
                        }
                      }}
                    >
                      <option value="">Selecione o chamado...</option>
                      {STAKE_CALLING_OPTIONS.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </Select>
                    {isCallingAutoFilled && accessArea === "estaca" && stakeCalling && (
                      <div className="rounded-xl bg-info-container/60 border border-info-border/70 px-3 py-2 text-xs text-on-info-container flex items-center gap-2">
                        <MaterialSymbol name="auto_awesome" size={16} className="text-primary shrink-0" />
                        <span>
                          Chamado preenchido automaticamente a partir do cadastro atual do membro. Você pode alterar se necessário.
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Campos Condicionais: Sumo Conselheiro */}
                  {stakeCalling === "Sumo Conselheiro" && (
                    <HighCouncilAccountFields
                      highCouncilUnitSelectId={highCouncilUnitSelectId}
                      highCouncilUnitId={highCouncilUnitId}
                      onHighCouncilUnitChange={setHighCouncilUnitId}
                      units={units}
                      assignmentTypeSelectId={assignmentTypeSelectId}
                      assignmentType={assignmentType}
                      onAssignmentTypeChange={setAssignmentType}
                      counselorSelectId={counselorSelectId}
                      selectedCounselorTitle={selectedCounselorTitle}
                      onCounselorTitleChange={setSelectedCounselorTitle}
                      counselors={counselors}
                      responsibilitiesHelperText="Selecione pelo menos uma responsabilidade. Itens já designados a outro líder aparecem esmaecidos."
                      assignedResponsibilities={assignedResponsibilities}
                      selectedResponsibilities={selectedResponsibilities}
                      onToggleResponsibility={handleToggleResponsibility}
                      missionaryScope={highCouncilMissionaryScope}
                      onMissionaryScopeChange={setHighCouncilMissionaryScope}
                      responsibleUnitName={unitMap.get(highCouncilUnitId)}
                      isAuditor={isAuditor}
                      onAuditorChange={setIsAuditor}
                      auditorSwitchId="switch-auditoria"
                    />
                  )}
                </Card>
              )}

              {/* ETAPA 5B: SELEÇÃO PARA UNIDADE */}
              {accessArea === "unidade" && (
                <Card className="p-5 sm:p-6 border border-outline-variant/30 rounded-2xl shadow-sm space-y-4 animate-in fade-in duration-200">
                  <div className="flex items-center gap-2 pb-2 border-b border-outline-variant/20">
                    <span className="w-6 h-6 rounded-full bg-primary/10 text-primary font-bold text-xs flex items-center justify-center">
                      5
                    </span>
                    <h2 className="text-base font-bold text-on-surface">
                      Acesso da Unidade
                    </h2>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor={unitSelectId} className="block text-sm font-semibold text-on-surface">
                      Unidade
                    </label>
                    <Select
                      id={unitSelectId}
                      value={selectedUnitId}
                      onChange={(e) => {
                        const nextUnitId = e.target.value;
                        setSelectedUnitId(nextUnitId);
                        applyAutoCalling(selectedMember, "unidade", nextUnitId, unitAccessScope);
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

                  <div className="space-y-2 pt-1">
                    <span className="block text-sm font-semibold text-on-surface">
                      Escopo de acesso na unidade
                    </span>
                    <div
                      role="radiogroup"
                      aria-label="Escopo de acesso na unidade"
                      className="grid grid-cols-1 sm:grid-cols-2 gap-3"
                    >
                      {UNIT_ACCESS_SCOPE_OPTIONS.map((opt) => {
                        const selected = unitAccessScope === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            id={`btn-new-unit-scope-${opt.value}`}
                            onClick={() => handleUnitAccessScopeChange(opt.value)}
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

                  {selectedUnitId && (
                    <div className="space-y-1.5 pt-2">
                      <label htmlFor={unitCallingSelectId} className="block text-sm font-semibold text-on-surface">
                        Chamado
                      </label>
                      <Select
                        id={unitCallingSelectId}
                        value={unitCalling}
                        onChange={(e) => {
                          setUnitCalling(e.target.value);
                          setIsCallingAutoFilled(false);
                        }}
                      >
                        <option value="">Selecione o chamado...</option>
                        {unitCallingOptions.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </Select>
                      {isCallingAutoFilled && unitCalling && (
                        <div className="rounded-xl bg-info-container/60 border border-info-border/70 px-3 py-2 text-xs text-on-info-container flex items-center gap-2">
                          <MaterialSymbol name="auto_awesome" size={16} className="text-primary shrink-0" />
                          <span>
                            Chamado preenchido automaticamente a partir do cadastro atual do membro. Você pode alterar se necessário.
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </Card>
              )}

              {/* ETAPA 6: RESUMO ANTES DA CRIAÇÃO */}
              <Card
                className={`p-5 sm:p-6 rounded-2xl shadow-sm space-y-4 ${
                  isFormValid
                    ? "border border-primary/30 bg-primary/5"
                    : "border border-outline-variant/30 bg-surface-container-lowest"
                }`}
              >
                <div className="flex items-center gap-2 pb-2 border-b border-outline-variant/20">
                  <MaterialSymbol
                    name={isFormValid ? "assignment_turned_in" : "checklist"}
                    size={22}
                    className={isFormValid ? "text-primary" : "text-on-surface-variant"}
                  />
                  <h2 className="text-base font-bold text-on-surface">
                    Resumo da conta
                  </h2>
                </div>

                {!isFormValid ? (
                  <div className="rounded-xl bg-warning-container/60 border border-warning-border p-3.5 space-y-1.5 text-xs text-on-warning-container">
                    <p className="font-semibold">
                      Para liberar o botão &ldquo;Gerar convite&rdquo;, complete os itens abaixo:
                    </p>
                    <ul className="list-disc pl-4 space-y-0.5">
                      {missingFields.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm">
                    <div>
                      <span className="text-on-surface-variant block font-medium">Membro:</span>
                      <strong className="text-on-surface">{selectedMember.fullName}</strong>
                    </div>

                    <div>
                      <span className="text-on-surface-variant block font-medium">Usuário:</span>
                      <strong className="text-on-surface font-mono">{username}</strong>
                    </div>

                    <div>
                      <span className="text-on-surface-variant block font-medium">Área:</span>
                      <strong className="text-on-surface">
                        {accessArea === "estaca" ? "Estaca Contagem" : unitMap.get(selectedUnitId) || "Unidade"}
                      </strong>
                    </div>

                    <div>
                      <span className="text-on-surface-variant block font-medium">Chamado:</span>
                      <strong className="text-on-surface">
                        {accessArea === "estaca" ? stakeCalling : unitCalling}
                      </strong>
                    </div>

                    {accessArea === "unidade" && (
                      <div className="sm:col-span-2">
                        <span className="text-on-surface-variant block font-medium">Escopo de acesso na unidade:</span>
                        <strong className="text-on-surface">
                          {unitAccessScope === "missionary_coordination"
                            ? "Somente Coordenação Missionária Guiada"
                            : "Acesso completo à unidade"}
                        </strong>
                      </div>
                    )}

                    {accessArea === "estaca" && stakeCalling === "Sumo Conselheiro" && (
                      <>
                        <div>
                          <span className="text-on-surface-variant block font-medium">Unidade de responsabilidade:</span>
                          <strong className="text-on-surface">{unitMap.get(highCouncilUnitId)}</strong>
                        </div>

                        <div>
                          <span className="text-on-surface-variant block font-medium">Designação:</span>
                          <strong className="text-on-surface">
                            {assignmentType === "unidade" ? "Unidade — Ala/Ramo" : "Quórum de Élderes"}
                          </strong>
                        </div>

                        <div>
                          <span className="text-on-surface-variant block font-medium">Conselheiro responsável:</span>
                          <strong className="text-on-surface">
                            {(() => {
                              const cName =
                                selectedCounselorTitle === counselors.firstCounselor.title
                                  ? counselors.firstCounselor.name
                                  : counselors.secondCounselor.name;
                              return cName && cName !== "Não registrado"
                                ? `${selectedCounselorTitle} — ${cName}`
                                : selectedCounselorTitle;
                            })()}
                          </strong>
                        </div>

                        <div>
                          <span className="text-on-surface-variant block font-medium">Auditoria da Estaca:</span>
                          <strong className="text-on-surface">{isAuditor ? "Sim" : "Não"}</strong>
                        </div>

                        <div className="sm:col-span-2">
                          <span className="text-on-surface-variant block font-medium">Responsabilidades:</span>
                          <strong className="text-on-surface">
                            {selectedResponsibilities.join(", ")}
                          </strong>
                        </div>
                      </>
                    )}
                  </div>
                )}

                <div className="pt-3 border-t border-outline-variant/20 flex justify-end">
                  <PrimaryButton
                    type="submit"
                    disabled={!isFormValid || isSubmitting}
                    className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 py-2.5 px-6"
                  >
                    <MaterialSymbol name="send" size={18} />
                    {isSubmitting ? "Gerando..." : "Gerar convite"}
                  </PrimaryButton>
                </div>
              </Card>
            </>
          )}
        </form>
      )}

      {/* Modal de confirmação ao sair com dados não salvos */}
      <ConfirmDialog
        isOpen={showExitDialog}
        title="Descartar alterações?"
        description="Os dados preenchidos serão perdidos. Tem certeza de que deseja voltar?"
        confirmText="Sim, voltar"
        cancelText="Continuar preenchendo"
        isDestructive
        onConfirm={() => {
          setShowExitDialog(false);
          router.push("/estaca/gestao/contas");
        }}
        onCancel={() => setShowExitDialog(false)}
      />
    </div>
    </GestaoModuleGuard>
  );
}
