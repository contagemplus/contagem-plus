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
import { Member, Unit } from "@/lib/types";
import { searchMembers } from "@/lib/utils/member-search";
import { copyToClipboard, formatarMascaraData } from "@/lib/utils";
import {
  ACCESS_AREAS,
  STAKE_CALLING_OPTIONS,
  STAKE_PRESIDENCY_CALLINGS,
  HIGH_COUNCIL_ASSIGNMENT_TYPES,
  AREA_VISION_RESPONSIBILITIES,
  QUARTERLY_REPORT_RESPONSIBILITIES,
  STEWARDSHIP_ORGANIZATIONS,
  getUnitCallingOptions,
} from "@/lib/constants/account-management";
import {
  generateSuggestedUsername,
  isValidUsernameFormat,
  isUsernameAvailable,
  isMemberAccountActive,
  listAssignedResponsibilities,
  getStakePresidencyCounselors,
  createPendingAccount,
  formatInviteCopyMessage,
} from "@/lib/services/account-management";
import { CONTAGEM_STAKE_ID } from "@/lib/services/stakes";

export default function NovoUsuarioPage() {
  const router = useRouter();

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

  // 2. Nome de usuário
  const [username, setUsername] = useState("");
  const [usernameEdited, setUsernameEdited] = useState(false);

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
  const [isAuditor, setIsAuditor] = useState<boolean>(false);

  // 6. Campos de Unidade
  const [selectedUnitId, setSelectedUnitId] = useState<string>("");
  const [unitCalling, setUnitCalling] = useState<string>("");

  // Estado do Convite Gerado
  const [generatedInvite, setGeneratedInvite] = useState<{
    token: string;
    expiresAt: string;
    username: string;
    memberName: string;
  } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showExitDialog, setShowExitDialog] = useState(false);

  // IDs para acessibilidade
  const memberInputId = useId();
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

  // Verifica se há dados preenchidos no formulário
  const hasDirtyData = useMemo(() => {
    return Boolean(
      selectedMember ||
      memberSearchQuery.trim() ||
      username.trim() ||
      supportDate.trim() ||
      phone.trim() ||
      accessArea
    );
  }, [selectedMember, memberSearchQuery, username, supportDate, phone, accessArea]);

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

  const handleBack = () => {
    if (hasDirtyData) {
      setShowExitDialog(true);
    } else {
      router.push("/estaca/gestao/contas");
    }
  };

  // Carrega dados iniciais
  useEffect(() => {
    const allMembers = db.getMembers();
    setMembers(allMembers);
    const allUnits = db.getUnits().filter((u) => u.active !== false);
    setUnits(allUnits);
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

    // Sugere nome de usuário se o usuário ainda não tiver editado manualmente
    const suggested = generateSuggestedUsername(m.fullName);
    setUsername(suggested);
    setUsernameEdited(false);

    // Preenche telefone se disponível
    if (m.phone) {
      setPhone(m.phone);
    }
  };

  const handleClearMember = () => {
    setSelectedMember(null);
    setMemberSearchQuery("");
    setUsername("");
    setUsernameEdited(false);
    setPhone("");
    setSupportDate("");
  };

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

  // Checagem se membro já tem conta
  const memberAccountConflict = useMemo(() => {
    if (!selectedMember) return false;
    return isMemberAccountActive(selectedMember.id);
  }, [selectedMember]);

  // Opções de chamados de unidade baseadas no tipo de unidade selecionada
  const unitCallingOptions = useMemo(() => {
    if (!selectedUnitId) return [];
    const unitName = unitMap.get(selectedUnitId) || "";
    return getUnitCallingOptions(unitName);
  }, [selectedUnitId, unitMap]);

  // Alterna responsabilidade no Sumo Conselho
  const handleToggleResponsibility = (code: string) => {
    setSelectedResponsibilities((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  // Validação geral para habilitar o botão "Gerar convite"
  const isFormValid = useMemo(() => {
    if (!selectedMember || memberAccountConflict) return false;
    if (!username.trim() || !usernameValidation.isValid) return false;
    if (!accessArea) return false;

    if (accessArea === "estaca") {
      if (!stakeCalling) return false;
      if (stakeCalling === "Sumo Conselheiro") {
        if (!highCouncilUnitId) return false;
        if (!assignmentType) return false;
        if (!selectedCounselorTitle) return false;
        if (selectedResponsibilities.length === 0) return false;
      }
    } else if (accessArea === "unidade") {
      if (!selectedUnitId) return false;
      if (!unitCalling) return false;
    }

    return true;
  }, [
    selectedMember,
    memberAccountConflict,
    username,
    usernameValidation.isValid,
    accessArea,
    stakeCalling,
    highCouncilUnitId,
    assignmentType,
    selectedCounselorTitle,
    selectedResponsibilities.length,
    selectedUnitId,
    unitCalling,
  ]);

  // Ação de Gerar Convite
  const handleGenerateInvite = (e: React.FormEvent) => {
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

      const { invite } = createPendingAccount({
        memberId: selectedMember.id,
        memberName: selectedMember.fullName,
        memberUnitId: selectedMember.unitId || "",
        memberUnitName,
        username,
        phone,
        supportDate,
        accessArea: accessArea as "estaca" | "unidade",
        callingTitle,
        stakeId: CONTAGEM_STAKE_ID,
        unitId: accessArea === "unidade" ? selectedUnitId : undefined,
        highCouncilDetails,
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
    <div className="space-y-6 max-w-2xl mx-auto pb-16">
      {/* Navegação e Cabeçalho */}
      <div className="space-y-1">
        <button
          type="button"
          onClick={handleBack}
          className="inline-flex items-center gap-1.5 text-sm text-on-surface-variant hover:text-on-surface mb-1 transition-colors font-medium cursor-pointer"
          id="btn-voltar"
        >
          <MaterialSymbol name="arrow_back" size={18} />
          <span>Voltar</span>
        </button>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-on-surface">
          Adicionar Novo Usuário
        </h1>
        <p className="text-sm sm:text-base text-on-surface-variant leading-relaxed">
          Cadastre as informações do líder para gerar um convite exclusivo de ativação.
        </p>
      </div>

      {/* Caso o convite já tenha sido gerado com sucesso */}
      {generatedInvite ? (
        <Card className="p-6 sm:p-8 border border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-950/20 rounded-3xl shadow-md space-y-6 animate-in fade-in zoom-in-95 duration-200">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
              <MaterialSymbol name="mark_email_read" size={28} />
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
              <span className="text-emerald-700 dark:text-emerald-400 font-semibold flex items-center gap-1">
                <MaterialSymbol name="timer" size={16} />
                Válido por 2 horas
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <PrimaryButton
              type="button"
              onClick={handleCopyFormattedInvite}
              className="flex-1 inline-flex items-center justify-center gap-2 py-2.5"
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
                className="w-full inline-flex items-center justify-center gap-2 py-2.5"
              >
                <MaterialSymbol name="open_in_new" size={20} />
                Acessar link do convite
              </SecondaryButton>
            </Link>
          </div>

          <div className="text-center pt-2">
            <Link
              href="/estaca/gestao/contas"
              className="text-xs font-semibold text-primary hover:underline"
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

            <div className="relative">
              <Input
                id={memberInputId}
                label="Selecionar membro"
                placeholder="Digite o nome do membro"
                value={memberSearchQuery}
                onChange={(e) => {
                  setMemberSearchQuery(e.target.value);
                  if (selectedMember) {
                    setSelectedMember(null);
                  }
                  setShowMemberSuggestions(true);
                }}
                onFocus={() => {
                  if (memberSearchQuery.trim()) {
                    setShowMemberSuggestions(true);
                  }
                }}
                autoComplete="off"
                iconLeft={<MaterialSymbol name="search" size={20} className="text-on-surface-variant" />}
                iconRight={
                  selectedMember ? (
                    <button
                      type="button"
                      onClick={handleClearMember}
                      className="w-7 h-7 flex items-center justify-center rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors"
                      title="Limpar seleção"
                    >
                      <MaterialSymbol name="close" size={18} />
                    </button>
                  ) : undefined
                }
              />

              {/* Lista flutuante de sugestões */}
              {showMemberSuggestions && memberSuggestions.length > 0 && (
                <div className="absolute z-50 left-0 right-0 top-full mt-1.5 bg-surface border border-outline-variant rounded-xl shadow-2xl overflow-hidden max-h-60 overflow-y-auto divide-y divide-outline-variant/30">
                  {memberSuggestions.map((m) => {
                    const unitName = m.unitId ? unitMap.get(m.unitId) || "Unidade não identificada" : "Estaca";
                    return (
                      <button
                        key={m.id}
                        type="button"
                        className="w-full text-left px-4 py-3 hover:bg-surface-container-low transition-colors flex flex-col gap-0.5 focus:bg-surface-container-low focus:outline-none"
                        onClick={() => handleSelectMember(m)}
                      >
                        <span className="font-bold text-sm text-on-surface">
                          {m.fullName}
                        </span>
                        <span className="text-xs text-on-surface-variant font-medium">
                          {unitName}
                        </span>
                      </button>
                    );
                  })}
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
              <div className="p-3.5 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/40 rounded-xl text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2.5">
                <MaterialSymbol name="error" size={18} className="shrink-0 mt-0.5 text-rose-600" />
                <div>
                  <strong>Conta já existente:</strong> Este membro já possui uma conta ativa ou em processo de ativação. Um membro não pode possuir duas contas ativas simultaneamente.
                </div>
              </div>
            )}
          </Card>

          {/* PROGRESSIVE DISCLOSURE: Exibir etapas seguintes apenas após selecionar o membro */}
          {selectedMember && !memberAccountConflict && (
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
                      setUsernameEdited(true);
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

                  <div className="space-y-1.5">
                    <label htmlFor={phoneInputId} className="block text-sm font-semibold text-on-surface">
                      Telefone de contato
                    </label>
                    <Input
                      id={phoneInputId}
                      placeholder="(31) 98888-8888"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                    />
                  </div>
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
                      setAccessArea(e.target.value as "estaca" | "unidade");
                      setStakeCalling("");
                      setSelectedUnitId("");
                      setUnitCalling("");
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
                      onChange={(e) => setStakeCalling(e.target.value)}
                    >
                      <option value="">Selecione o chamado...</option>
                      {STAKE_CALLING_OPTIONS.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </Select>
                  </div>

                  {/* Campos Condicionais: Sumo Conselheiro */}
                  {stakeCalling === "Sumo Conselheiro" && (
                    <div className="space-y-5 pt-2 border-t border-outline-variant/20">
                      {/* 8.1 Unidade de responsabilidade */}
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

                      {/* 8.2 Tipo de designação */}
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

                      {/* 8.3 Conselheiro responsável */}
                      <div className="space-y-1.5">
                        <label htmlFor={counselorSelectId} className="block text-sm font-semibold text-on-surface">
                          Conselheiro responsável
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

                      {/* 9. Responsabilidades do Sumo Conselheiro */}
                      <div className="space-y-4 pt-2">
                        <div>
                          <h3 className="text-sm font-bold text-on-surface">
                            Responsabilidades do Sumo Conselheiro
                          </h3>
                          <p className="text-xs text-on-surface-variant mt-0.5">
                            Selecione pelo menos uma responsabilidade. Itens já designados a outro líder aparecem esmaecidos.
                          </p>
                        </div>

                        {/* 9.1 Visão da Área */}
                        <div className="p-3.5 bg-surface-container-lowest border border-outline-variant/30 rounded-xl space-y-2.5">
                          <h4 className="text-xs font-bold uppercase tracking-wider text-primary">
                            Visão da Área (VA)
                          </h4>
                          <div className="grid grid-cols-1 gap-2">
                            {AREA_VISION_RESPONSIBILITIES.map((r) => {
                              const alreadyAssigned = assignedResponsibilities[r.code];
                              const isChecked = selectedResponsibilities.includes(r.code);

                              return (
                                <div
                                  key={r.code}
                                  className={`flex items-center justify-between text-xs p-2 rounded-lg transition-colors ${
                                    alreadyAssigned
                                      ? "opacity-50 bg-surface-container-low cursor-not-allowed"
                                      : "hover:bg-surface-container-low"
                                  }`}
                                >
                                  <Checkbox
                                    id={`check-${r.code}`}
                                    label={r.label}
                                    checked={isChecked}
                                    disabled={Boolean(alreadyAssigned)}
                                    onChange={() => handleToggleResponsibility(r.code)}
                                  />
                                  {alreadyAssigned && (
                                    <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400 shrink-0 ml-2">
                                      ({alreadyAssigned.memberName})
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* 9.2 Relatório Trimestral */}
                        <div className="p-3.5 bg-surface-container-lowest border border-outline-variant/30 rounded-xl space-y-2.5">
                          <h4 className="text-xs font-bold uppercase tracking-wider text-primary">
                            Relatório Trimestral (RT)
                          </h4>
                          <div className="grid grid-cols-1 gap-2">
                            {QUARTERLY_REPORT_RESPONSIBILITIES.map((r) => {
                              const alreadyAssigned = assignedResponsibilities[r.code];
                              const isChecked = selectedResponsibilities.includes(r.code);

                              return (
                                <div
                                  key={r.code}
                                  className={`flex items-center justify-between text-xs p-2 rounded-lg transition-colors ${
                                    alreadyAssigned
                                      ? "opacity-50 bg-surface-container-low cursor-not-allowed"
                                      : "hover:bg-surface-container-low"
                                  }`}
                                >
                                  <Checkbox
                                    id={`check-${r.code}`}
                                    label={r.label}
                                    checked={isChecked}
                                    disabled={Boolean(alreadyAssigned)}
                                    onChange={() => handleToggleResponsibility(r.code)}
                                  />
                                  {alreadyAssigned && (
                                    <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400 shrink-0 ml-2">
                                      ({alreadyAssigned.memberName})
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* 9.3 Mordomias / Organizações */}
                        <div className="p-3.5 bg-surface-container-lowest border border-outline-variant/30 rounded-xl space-y-2.5">
                          <h4 className="text-xs font-bold uppercase tracking-wider text-primary">
                            Mordomias / Organizações
                          </h4>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {STEWARDSHIP_ORGANIZATIONS.map((r) => {
                              const alreadyAssigned = assignedResponsibilities[r.code];
                              const isChecked = selectedResponsibilities.includes(r.code);

                              return (
                                <div
                                  key={r.code}
                                  className={`flex items-center justify-between text-xs p-2 rounded-lg transition-colors ${
                                    alreadyAssigned
                                      ? "opacity-50 bg-surface-container-low cursor-not-allowed"
                                      : "hover:bg-surface-container-low"
                                  }`}
                                >
                                  <Checkbox
                                    id={`check-${r.code}`}
                                    label={r.label}
                                    checked={isChecked}
                                    disabled={Boolean(alreadyAssigned)}
                                    onChange={() => handleToggleResponsibility(r.code)}
                                  />
                                  {alreadyAssigned && (
                                    <span className="text-[10px] font-medium text-amber-600 dark:text-amber-400 shrink-0 ml-1 truncate max-w-[100px]">
                                      ({alreadyAssigned.memberName})
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      {/* 10. Auditoria da Estaca */}
                      <div className="pt-2 border-t border-outline-variant/20">
                        <Switch
                          id="switch-auditoria"
                          label="Faz parte da Auditoria da Estaca?"
                          description="Permite acompanhar os relatórios e reuniões de auditoria."
                          checked={isAuditor}
                          onChange={(e) => setIsAuditor(e.target.checked)}
                        />
                      </div>
                    </div>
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
                        setSelectedUnitId(e.target.value);
                        setUnitCalling("");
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
                    <div className="space-y-1.5 pt-2">
                      <label htmlFor={unitCallingSelectId} className="block text-sm font-semibold text-on-surface">
                        Chamado
                      </label>
                      <Select
                        id={unitCallingSelectId}
                        value={unitCalling}
                        onChange={(e) => setUnitCalling(e.target.value)}
                      >
                        <option value="">Selecione o chamado...</option>
                        {unitCallingOptions.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </Select>
                    </div>
                  )}
                </Card>
              )}

              {/* ETAPA 6: RESUMO ANTES DA CRIAÇÃO */}
              {isFormValid && (
                <Card className="p-5 sm:p-6 border border-primary/30 bg-primary/5 rounded-2xl shadow-sm space-y-4 animate-in fade-in duration-200">
                  <div className="flex items-center gap-2 pb-2 border-b border-primary/20">
                    <MaterialSymbol name="assignment_turned_in" size={22} className="text-primary" />
                    <h2 className="text-base font-bold text-on-surface">
                      Resumo da conta
                    </h2>
                  </div>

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
                            {selectedCounselorTitle === counselors.firstCounselor.title
                              ? counselors.firstCounselor.name
                              : counselors.secondCounselor.name}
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

                  <div className="pt-3 border-t border-primary/20 flex justify-end">
                    <PrimaryButton
                      type="submit"
                      disabled={!isFormValid || isSubmitting}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 py-2.5 px-6"
                    >
                      <MaterialSymbol name="send" size={18} />
                      {isSubmitting ? "Gerando..." : "Gerar convite"}
                    </PrimaryButton>
                  </div>
                </Card>
              )}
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
  );
}
