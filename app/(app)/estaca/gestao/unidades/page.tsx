"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Card,
  MaterialSymbol,
  PrimaryButton,
  SecondaryButton,
  AppDialog,
  Input,
  Select,
  ConfirmDialog,
  toast,
} from "@/components/design-system";
import { useStakeScope } from "@/components/stake/management/stake-scope-provider";
import { CriticalAreaDialog } from "@/components/stake/management/critical-area-dialog";
import {
  listManagedUnits,
  createUnitFromAdministrativeForm,
  updateUnitFromAdministrativeForm,
  transferMemberBetweenUnits,
  transferFamilyBetweenUnits,
  createUnitGroup,
  inactivateUnitGroup,
  reactivateUnitGroup,
  getBishopricCallingsForUnit,
  saveBishopricCallingAssignments,
  ManagedUnitSummary,
  ManagedUnitType,
} from "@/lib/services/stake-management";
import { db } from "@/lib/storage";
import { searchMembers, normalizeSearchString, matchesNormalizedSearch } from "@/lib/utils/member-search";
import { Member, UnitGroup, UnitFamily } from "@/lib/types";

export default function GestaoUnidadesPage() {
  const router = useRouter();
  const { stake } = useStakeScope();
  const stakeId = stake?.id || "s1";

  // Controle de segurança da área crítica
  const [isGateOpen, setIsGateOpen] = useState(false);
  const [isVerified, setIsVerified] = useState(false);

  // Estados dos Modais dos 4 Cards
  const [activeModal, setActiveModal] = useState<
    "edit_unit" | "linked_groups" | "transfer_member" | "create_unit" | null
  >(null);

  // Dados atualizados
  const [refreshKey, setRefreshKey] = useState(0);
  const reloadData = useCallback(() => setRefreshKey((prev) => prev + 1), []);

  const managedUnits = useMemo(() => {
    return listManagedUnits(stakeId, { status: "all" });
  }, [stakeId, refreshKey]);

  const activeUnits = useMemo(() => {
    return managedUnits.filter((u) => u.unit.active !== false);
  }, [managedUnits]);

  // Grupos vinculados de todas as unidades
  const allGroups = useMemo(() => {
    const list: { group: UnitGroup; responsibleUnitName: string }[] = [];
    for (const u of managedUnits) {
      const groups = db.getGroupsForUnit(u.unit.id, true);
      for (const g of groups) {
        list.push({ group: g, responsibleUnitName: u.unit.name });
      }
    }
    return list;
  }, [managedUnits, refreshKey]);

  // Membros para transferência
  const allMembers = useMemo(() => {
    const members: (Member & { unitName: string })[] = [];
    for (const u of managedUnits) {
      const list = db.getMembers(u.unit.id);
      for (const m of list) {
        members.push({ ...m, unitName: u.unit.name });
      }
    }
    return members;
  }, [managedUnits, refreshKey]);

  // Reorganizações de Unidade
  const activeDraft = useMemo(() => {
    return db.getActiveReorganizationDraft(stakeId);
  }, [stakeId, refreshKey]);

  const completedReorganizationsCount = useMemo(() => {
    return db.getUnitReorganizations(stakeId).filter((r) => r.status === "completed").length;
  }, [stakeId, refreshKey]);

  // Verificação inicial de confirmação de área crítica
  useEffect(() => {
    try {
      const confirmed = sessionStorage.getItem("contagem_unidades_confirmed");
      if (confirmed !== "true") {
        setIsGateOpen(true);
      } else {
        setIsVerified(true);
      }
    } catch {
      setIsVerified(true);
    }
  }, []);

  const handleGateConfirm = () => {
    try {
      sessionStorage.setItem("contagem_unidades_confirmed", "true");
    } catch {}
    setIsGateOpen(false);
    setIsVerified(true);
  };

  const handleGateCancel = () => {
    setIsGateOpen(false);
    router.push("/estaca/gestao");
  };

  // -------------------------------------------------------------
  // ESTADOS DO CARD 1: EDIÇÃO DE UNIDADES EXISTENTES
  // -------------------------------------------------------------
  const [selectedUnitIdForEdit, setSelectedUnitIdForEdit] = useState<string>("");
  const [editFormName, setEditFormName] = useState("");
  const [editFormType, setEditFormType] = useState<ManagedUnitType>("ala");
  const [editFormTime, setEditFormTime] = useState("");

  // Endereço completo: Rua, Número, Bairro, Cidade, UF, CEP e Complemento
  const [editStreet, setEditStreet] = useState("");
  const [editNumber, setEditNumber] = useState("");
  const [editNeighborhood, setEditNeighborhood] = useState("");
  const [editCity, setEditCity] = useState("Contagem");
  const [editState, setEditState] = useState("MG");
  const [editZipCode, setEditZipCode] = useState("");
  const [editComplement, setEditComplement] = useState("");

  // Bispado e Secretários (Liderança e Mudança de Chamados)
  const [editBishopricCallings, setEditBishopricCallings] = useState<
    { id: string; title: string; organization: string; subtopic?: string; memberId: string; memberName: string }[]
  >([]);

  // Diálogo de confirmação de impacto ao salvar
  const [showSaveConfirmDialog, setShowSaveConfirmDialog] = useState(false);

  // Acessos criados em Gerenciamento de Contas para a unidade selecionada
  const unitAccountsForEdit = useMemo(() => {
    if (!selectedUnitIdForEdit) return [];
    return db
      .getUserAccounts()
      .filter(
        (a) =>
          (a.unitId === selectedUnitIdForEdit || a.memberUnitId === selectedUnitIdForEdit) &&
          a.status !== "inactive"
      );
  }, [selectedUnitIdForEdit, refreshKey]);

  // Lista de todos os membros da unidade selecionada
  const unitMembersForEdit = useMemo(() => {
    if (!selectedUnitIdForEdit) return [];
    return db
      .getMembers(selectedUnitIdForEdit)
      .sort((a, b) => a.fullName.localeCompare(b.fullName, "pt-BR"));
  }, [selectedUnitIdForEdit, refreshKey]);

  const loadUnitDataForEdit = useCallback(
    (unitId: string) => {
      setSelectedUnitIdForEdit(unitId);
      const target = managedUnits.find((u) => u.unit.id === unitId);
      if (target) {
        const profile = db.getUnitProfile(target.unit.id);
        const uType = target.unitType || "ala";
        setEditFormName(target.unit.name);
        setEditFormType(uType);
        setEditFormTime(profile?.sacramentMeeting?.time || "09:00");

        // Endereço completo: Rua, Número, Bairro, Cidade, UF, CEP e Complemento
        setEditStreet(profile?.location?.street || "");
        setEditNumber(profile?.location?.number || "");
        setEditNeighborhood(profile?.location?.neighborhood || "");
        setEditCity(profile?.location?.city || "Contagem");
        setEditState(profile?.location?.state || "MG");
        setEditZipCode(profile?.location?.zipCode || "");
        setEditComplement(profile?.location?.complement || "");

        // Carrega chamados do Bispado e Secretários
        const bCallings = getBishopricCallingsForUnit(target.unit.id, uType);
        setEditBishopricCallings(
          bCallings.map((c) => ({
            id: c.id,
            title: c.title,
            organization: c.organization,
            subtopic: c.subtopic,
            memberId: c.memberId || "",
            memberName: c.memberName || "",
          }))
        );
      }
    },
    [managedUnits]
  );

  const handleOpenEditUnit = (unitId?: string) => {
    const targetId = unitId || managedUnits[0]?.unit.id || "";
    loadUnitDataForEdit(targetId);
    setActiveModal("edit_unit");
  };

  const handleSelectUnitToEdit = (unitId: string) => {
    loadUnitDataForEdit(unitId);
  };

  const handleCallingMemberChange = (callingId: string, memberId: string) => {
    setEditBishopricCallings((prev) =>
      prev.map((item) => {
        if (item.id !== callingId) return item;
        if (!memberId) {
          return { ...item, memberId: "", memberName: "" };
        }
        const account = unitAccountsForEdit.find((a) => a.memberId === memberId);
        const member = unitMembersForEdit.find((m) => m.id === memberId);
        const memberName = account?.memberName || member?.fullName || "";
        return { ...item, memberId, memberName };
      })
    );
  };

  // Abre a confirmação de impacto ao salvar alterações
  const handleSaveUnitEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUnitIdForEdit) return;
    if (!editFormName.trim()) {
      toast.error("Informe o nome da unidade.");
      return;
    }
    setShowSaveConfirmDialog(true);
  };

  // Executa o salvamento após o líder confirmar ciente do impacto
  const handleExecuteSaveUnit = () => {
    setShowSaveConfirmDialog(false);
    if (!selectedUnitIdForEdit) return;

    try {
      updateUnitFromAdministrativeForm(stakeId, selectedUnitIdForEdit, {
        name: editFormName.trim(),
        unitType: editFormType,
        meetingTime: editFormTime.trim() || "09:00",
        location: {
          street: editStreet.trim(),
          number: editNumber.trim(),
          neighborhood: editNeighborhood.trim(),
          city: editCity.trim(),
          state: editState.trim(),
          zipCode: editZipCode.trim(),
          complement: editComplement.trim(),
        },
      });

      // Salva e sincroniza os chamados do Bispado e Secretários na base da unidade
      saveBishopricCallingAssignments(
        selectedUnitIdForEdit,
        editBishopricCallings.map((c) => ({
          callingId: c.id,
          memberId: c.memberId || undefined,
          memberName: c.memberName || undefined,
        })),
        { isRamo: editFormType === "ramo" }
      );

      toast.success("Unidade e liderança atualizadas com sucesso!");
      reloadData();
      setActiveModal(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao atualizar unidade.");
    }
  };

  // -------------------------------------------------------------
  // ESTADOS DO CARD 2: GRUPOS VINCULADOS
  // -------------------------------------------------------------
  const [showNewGroupForm, setShowNewGroupForm] = useState(false);
  const [newGroupUnitId, setNewGroupUnitId] = useState("");
  const [newGroupName, setNewGroupName] = useState("");
  const [newGroupTime, setNewGroupTime] = useState("10:00");

  // Endereço completo do grupo vinculado (preenchido da base da unidade)
  const [newGroupStreet, setNewGroupStreet] = useState("");
  const [newGroupNumber, setNewGroupNumber] = useState("");
  const [newGroupNeighborhood, setNewGroupNeighborhood] = useState("");
  const [newGroupCity, setNewGroupCity] = useState("Contagem");
  const [newGroupState, setNewGroupState] = useState("MG");
  const [newGroupZipCode, setNewGroupZipCode] = useState("");
  const [newGroupComplement, setNewGroupComplement] = useState("");

  // Diálogos de aviso e confirmação do Card 2
  const [showNewGroupNoticeDialog, setShowNewGroupNoticeDialog] = useState(false);
  const [groupStatusToConfirm, setGroupStatusToConfirm] = useState<{
    group: UnitGroup;
    responsibleUnitName: string;
  } | null>(null);

  // Preenche os campos de endereço a partir da base da unidade responsável
  const fillGroupAddressFromUnit = useCallback((unitId: string) => {
    const profile = db.getUnitProfile(unitId);
    const loc = profile?.location;
    if (!loc) {
      setNewGroupStreet("");
      setNewGroupNumber("");
      setNewGroupNeighborhood("");
      setNewGroupCity("Contagem");
      setNewGroupState("MG");
      setNewGroupZipCode("");
      setNewGroupComplement("");
      return;
    }

    if (loc.street || loc.neighborhood || loc.city) {
      setNewGroupStreet(loc.street || "");
      setNewGroupNumber(loc.number || "");
      setNewGroupNeighborhood(loc.neighborhood || "");
      setNewGroupCity(loc.city || "Contagem");
      setNewGroupState(loc.state || "MG");
      setNewGroupZipCode(loc.zipCode || "");
      setNewGroupComplement(loc.complement || "");
    } else if (loc.addressLine1) {
      const parts = loc.addressLine1.split("-");
      const streetNumber = parts[0]?.trim() || "";
      const neighborhood = parts[1]?.trim() || "";
      const [street, number] = streetNumber.split(",").map((s) => s.trim());

      setNewGroupStreet(street || streetNumber);
      setNewGroupNumber(number || "");
      setNewGroupNeighborhood(neighborhood || "");
      setNewGroupCity(loc.city || "Contagem");
      setNewGroupState(loc.state || "MG");
      setNewGroupZipCode(loc.zipCode || "");
      setNewGroupComplement(loc.complement || "");
    } else {
      setNewGroupStreet("");
      setNewGroupNumber("");
      setNewGroupNeighborhood("");
      setNewGroupCity("Contagem");
      setNewGroupState("MG");
      setNewGroupZipCode(loc.zipCode || "");
      setNewGroupComplement("");
    }
  }, []);

  const handleCreateGroup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupUnitId) {
      toast.error("Selecione a unidade responsável pelo grupo.");
      return;
    }
    if (!newGroupName.trim()) {
      toast.error("Informe o nome do grupo.");
      return;
    }

    const addressParts = [
      newGroupStreet.trim() ? `${newGroupStreet.trim()}${newGroupNumber.trim() ? `, ${newGroupNumber.trim()}` : ""}` : "",
      newGroupNeighborhood.trim() ? `Bairro ${newGroupNeighborhood.trim()}` : "",
      newGroupCity.trim() ? `${newGroupCity.trim()}${newGroupState.trim() ? ` - ${newGroupState.trim()}` : ""}` : "",
      newGroupComplement.trim() ? `(${newGroupComplement.trim()})` : "",
    ].filter(Boolean);

    const formattedLocation = addressParts.join(", ");

    try {
      createUnitGroup(stakeId, newGroupUnitId, {
        name: newGroupName.trim(),
        dayOfWeek: "Domingo",
        time: newGroupTime.trim() || "10:00",
        location: formattedLocation || undefined,
        locationDetails: {
          street: newGroupStreet.trim() || undefined,
          number: newGroupNumber.trim() || undefined,
          neighborhood: newGroupNeighborhood.trim() || undefined,
          city: newGroupCity.trim() || undefined,
          state: newGroupState.trim() || undefined,
          zipCode: newGroupZipCode.trim() || undefined,
          complement: newGroupComplement.trim() || undefined,
        },
      });

      toast.success(`Grupo "${newGroupName.trim()}" criado com sucesso!`);
      setNewGroupName("");
      setNewGroupStreet("");
      setNewGroupNumber("");
      setNewGroupNeighborhood("");
      setNewGroupCity("Contagem");
      setNewGroupState("MG");
      setNewGroupZipCode("");
      setNewGroupComplement("");
      setShowNewGroupForm(false);
      reloadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao criar grupo.");
    }
  };

  const handleToggleGroupStatus = (group: UnitGroup) => {
    try {
      if (group.status === "active") {
        inactivateUnitGroup(stakeId, group.responsibleUnitId, group.id);
        toast.success(`Grupo "${group.name}" inativado com sucesso.`);
      } else {
        reactivateUnitGroup(stakeId, group.responsibleUnitId, group.id);
        toast.success(`Grupo "${group.name}" reativado com sucesso.`);
      }
      reloadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao alterar status do grupo.");
    }
  };

  // -------------------------------------------------------------
  // -------------------------------------------------------------
  // ESTADOS DO CARD 3: TRANSFERÊNCIA DE MEMBROS E FAMÍLIAS
  // -------------------------------------------------------------
  const [transferType, setTransferType] = useState<"member" | "family">("member");
  const [memberSearchQuery, setMemberSearchQuery] = useState("");
  const [selectedMember, setSelectedMember] = useState<(Member & { unitName: string }) | null>(null);
  const [destinationUnitId, setDestinationUnitId] = useState("");

  const [familySearchQuery, setFamilySearchQuery] = useState("");
  const [selectedFamily, setSelectedFamily] = useState<{
    family: UnitFamily;
    unitName: string;
    leaderName?: string;
    membersSummary: string;
  } | null>(null);
  const [familyDestinationUnitId, setFamilyDestinationUnitId] = useState("");

  const allFamiliesWithUnit = useMemo(() => {
    const list: { family: UnitFamily; unitName: string; leaderName?: string; membersSummary: string }[] = [];
    for (const u of managedUnits) {
      const fams = db.getFamilies(u.unit.id);
      for (const fam of fams) {
        const leader = fam.leaderMemberId ? db.getMember(fam.leaderMemberId) : undefined;
        const memberNames = fam.members.map(m => db.getMember(m.memberId)?.fullName || "").filter(Boolean);
        list.push({
          family: fam,
          unitName: u.unit.name,
          leaderName: leader?.fullName,
          membersSummary: memberNames.join(", "),
        });
      }
    }
    return list;
  }, [managedUnits, refreshKey]);

  const familySuggestions = useMemo(() => {
    if (!familySearchQuery.trim()) return [];
    const query = normalizeSearchString(familySearchQuery);
    return allFamiliesWithUnit.filter(f =>
      matchesNormalizedSearch(f.family.name, query) ||
      (f.leaderName && matchesNormalizedSearch(f.leaderName, query)) ||
      matchesNormalizedSearch(f.membersSummary, query)
    ).slice(0, 5);
  }, [allFamiliesWithUnit, familySearchQuery]);

  const unitNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const u of managedUnits) {
      map.set(u.unit.id, u.unit.name);
    }
    return map;
  }, [managedUnits]);

  const memberSuggestions = useMemo(() => {
    if (!memberSearchQuery.trim()) return [];
    return searchMembers(allMembers, memberSearchQuery, 5);
  }, [allMembers, memberSearchQuery]);

  const handleTransferMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMember) {
      toast.error("Selecione o membro que deseja transferir.");
      return;
    }
    if (!destinationUnitId) {
      toast.error("Selecione a unidade de destino.");
      return;
    }
    if (destinationUnitId === selectedMember.unitId) {
      toast.error("A unidade de destino deve ser diferente da unidade atual.");
      return;
    }

    try {
      const result = transferMemberBetweenUnits(stakeId, selectedMember.id, destinationUnitId);
      toast.success(`${result.member.fullName} transferido(a) para ${result.toUnitName}!`);
      setSelectedMember(null);
      setMemberSearchQuery("");
      setDestinationUnitId("");
      reloadData();
      setActiveModal(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao transferir membro.");
    }
  };

  const handleTransferFamily = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFamily) {
      toast.error("Selecione a família que deseja transferir.");
      return;
    }
    if (!familyDestinationUnitId) {
      toast.error("Selecione a unidade de destino.");
      return;
    }
    if (familyDestinationUnitId === selectedFamily.family.unitId) {
      toast.error("A unidade de destino deve ser diferente da unidade atual da família.");
      return;
    }

    try {
      const result = transferFamilyBetweenUnits(stakeId, selectedFamily.family.id, familyDestinationUnitId);
      toast.success(`Família ${result.family.name} transferida para ${result.toUnitName}! (${result.transferredMembers.length} integrantes)`);
      setSelectedFamily(null);
      setFamilySearchQuery("");
      setFamilyDestinationUnitId("");
      reloadData();
      setActiveModal(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao transferir família.");
    }
  };

  // -------------------------------------------------------------
  // ESTADOS DO CARD 4: CRIAÇÃO DE NOVAS UNIDADES
  // -------------------------------------------------------------
  const [newUnitName, setNewUnitName] = useState("");
  const [newUnitType, setNewUnitType] = useState<ManagedUnitType>("ala");
  const [newUnitTime, setNewUnitTime] = useState("09:00");
  const [newUnitStreet, setNewUnitStreet] = useState("");
  const [newUnitNumber, setNewUnitNumber] = useState("");
  const [newUnitNeighborhood, setNewUnitNeighborhood] = useState("");
  const [newUnitCity, setNewUnitCity] = useState("Contagem");
  const [newUnitState, setNewUnitState] = useState("MG");
  const [newUnitZipCode, setNewUnitZipCode] = useState("");
  const [newUnitComplement, setNewUnitComplement] = useState("");

  const handleCreateNewUnit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUnitName.trim()) {
      toast.error("Informe o nome da nova unidade.");
      return;
    }

    try {
      createUnitFromAdministrativeForm(stakeId, {
        name: newUnitName.trim(),
        unitType: newUnitType,
        meetingTime: newUnitTime.trim() || "09:00",
        location: {
          street: newUnitStreet.trim() || undefined,
          number: newUnitNumber.trim() || undefined,
          neighborhood: newUnitNeighborhood.trim() || undefined,
          city: newUnitCity.trim() || "Contagem",
          state: newUnitState.trim() || "MG",
          zipCode: newUnitZipCode.trim() || undefined,
          complement: newUnitComplement.trim() || undefined,
        },
      });

      toast.success(`Unidade "${newUnitName}" criada com sucesso!`);
      setNewUnitName("");
      setNewUnitType("ala");
      setNewUnitTime("09:00");
      setNewUnitStreet("");
      setNewUnitNumber("");
      setNewUnitNeighborhood("");
      setNewUnitCity("Contagem");
      setNewUnitState("MG");
      setNewUnitZipCode("");
      setNewUnitComplement("");
      reloadData();
      setActiveModal(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao criar nova unidade.");
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-12">
      {/* Diálogo de Proteção de Área Crítica (Exibido se acessado diretamente sem aceite) */}
      <CriticalAreaDialog
        isOpen={isGateOpen}
        onCancel={handleGateCancel}
        onConfirm={handleGateConfirm}
      />

      {/* Navegação e Cabeçalho (Padrão idêntico ao Gerenciamento de Contas) */}
      <div className="space-y-1">
        <Link
          href="/estaca/gestao"
          className="inline-flex items-center gap-1.5 text-sm text-on-surface-variant hover:text-on-surface mb-1 transition-colors font-medium"
          id="link-voltar-gestao"
        >
          <MaterialSymbol name="arrow_back" size={18} />
          <span>Voltar</span>
        </Link>
        <h1
          className="text-2xl sm:text-3xl font-bold tracking-tight text-on-surface"
          id="title-unidades-estaca"
        >
          Unidades da Estaca
        </h1>
        <p className="text-sm sm:text-base text-on-surface-variant leading-relaxed">
          Gerencie Alas, Ramos, grupos vinculados e transferência de membros da Estaca Contagem.
        </p>
      </div>

      {/* 3 Funções Principais: Criação, Reorganização e Histórico */}
      <div className="space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
          Estrutura e Reorganização da Estaca
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* 1. Criação de novas unidades (Popup) */}
          <button
            type="button"
            onClick={() => {
              setNewUnitName("");
              setNewUnitType("ala");
              setNewUnitTime("09:00");
              setNewUnitStreet("");
              setNewUnitNumber("");
              setNewUnitNeighborhood("");
              setNewUnitCity("Contagem");
              setNewUnitState("MG");
              setNewUnitZipCode("");
              setNewUnitComplement("");
              setActiveModal("create_unit");
            }}
            className="text-left w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-2xl group"
            id="card-criacao-novas-unidades"
          >
            <Card className="h-full p-5 border border-outline-variant/30 hover:bg-surface-container-low transition-all rounded-2xl flex flex-col shadow-sm">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <MaterialSymbol name="domain_add" size={26} />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-base font-bold text-on-surface leading-snug">
                    Criar nova unidade
                  </h3>
                  <p className="text-xs text-on-surface-variant mt-1 leading-relaxed">
                    Cadastrar uma nova Ala ou Ramo e definir endereço e horário.
                  </p>
                </div>
              </div>
            </Card>
          </button>

          {/* 2. Reorganizar unidades (Página dedicada) */}
          <Link
            href="/estaca/gestao/unidades/reorganizar"
            className="text-left w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-2xl group"
            id="card-reorganizar-unidades"
          >
            <Card className="h-full p-5 border border-outline-variant/30 hover:bg-surface-container-low transition-all rounded-2xl flex flex-col shadow-sm relative">
              {activeDraft && (
                <div className="absolute top-3.5 right-3.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary text-white">
                  Rascunho
                </div>
              )}
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <MaterialSymbol name="swap_horiz" size={26} />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-base font-bold text-on-surface leading-snug">
                    Reorganizar unidades
                  </h3>
                  <p className="text-xs text-on-surface-variant mt-1 leading-relaxed">
                    Transferir congregações e famílias em lote mantendo histórico.
                  </p>
                </div>
              </div>
            </Card>
          </Link>

          {/* 3. Histórico de reorganizações (Página dedicada) */}
          <Link
            href="/estaca/gestao/unidades/reorganizacoes"
            className="text-left w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-2xl group"
            id="card-historico-reorganizacoes"
          >
            <Card className="h-full p-5 border border-outline-variant/30 hover:bg-surface-container-low transition-all rounded-2xl flex flex-col shadow-sm relative">
              {completedReorganizationsCount > 0 && (
                <div className="absolute top-3.5 right-3.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-surface-container-highest text-on-surface">
                  {completedReorganizationsCount} {completedReorganizationsCount === 1 ? "concluída" : "concluídas"}
                </div>
              )}
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <MaterialSymbol name="history_edu" size={26} />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-base font-bold text-on-surface leading-snug">
                    Histórico de reorganizações
                  </h3>
                  <p className="text-xs text-on-surface-variant mt-1 leading-relaxed">
                    Consultar transferências anteriores e baixar planilhas oficiais.
                  </p>
                </div>
              </div>
            </Card>
          </Link>
        </div>
      </div>

      {/* Gestão Operacional de Unidades */}
      <div className="space-y-3 pt-2">
        <h2 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
          Gestão Operacional de Unidades
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {/* Edição de unidades existentes */}
          <button
            type="button"
            onClick={() => handleOpenEditUnit()}
            className="text-left w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-2xl group"
            id="card-edicao-unidades"
          >
            <Card className="h-full p-4 border border-outline-variant/30 hover:bg-surface-container-low transition-all rounded-2xl flex flex-col shadow-sm">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <MaterialSymbol name="domain_verification" size={22} />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-bold text-on-surface leading-snug">
                    Edição de unidades existentes
                  </h3>
                  <p className="text-xs text-on-surface-variant mt-0.5 leading-relaxed">
                    Alterar nome, tipo, endereço, horário e liderança.
                  </p>
                </div>
              </div>
            </Card>
          </button>

          {/* Grupos vinculados */}
          <button
            type="button"
            onClick={() => {
              setShowNewGroupForm(false);
              const initialUnitId = activeUnits[0]?.unit.id || "";
              setNewGroupUnitId(initialUnitId);
              if (initialUnitId) {
                fillGroupAddressFromUnit(initialUnitId);
              }
              setActiveModal("linked_groups");
            }}
            className="text-left w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-2xl group"
            id="card-grupos-vinculados"
          >
            <Card className="h-full p-4 border border-outline-variant/30 hover:bg-surface-container-low transition-all rounded-2xl flex flex-col shadow-sm">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <MaterialSymbol name="groups" size={22} />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-bold text-on-surface leading-snug">
                    Grupos vinculados
                  </h3>
                  <p className="text-xs text-on-surface-variant mt-0.5 leading-relaxed">
                    Designe e edite grupos para unidades da Estaca.
                  </p>
                </div>
              </div>
            </Card>
          </button>

          {/* Transferência de membros e famílias */}
          <button
            type="button"
            onClick={() => {
              setTransferType("member");
              setSelectedMember(null);
              setMemberSearchQuery("");
              setDestinationUnitId("");
              setSelectedFamily(null);
              setFamilySearchQuery("");
              setFamilyDestinationUnitId("");
              setActiveModal("transfer_member");
            }}
            className="text-left w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-2xl group"
            id="card-transferencia-membros"
          >
            <Card className="h-full p-4 border border-outline-variant/30 hover:bg-surface-container-low transition-all rounded-2xl flex flex-col shadow-sm">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <MaterialSymbol name="swap_horiz" size={22} />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-bold text-on-surface leading-snug">
                    Transferência de membros e famílias
                  </h3>
                  <p className="text-xs text-on-surface-variant mt-0.5 leading-relaxed">
                    Transferir membro individual ou família completa entre unidades.
                  </p>
                </div>
              </div>
            </Card>
          </button>
        </div>
      </div>

      {/* Visão Geral: Unidades da Estaca Cadastradas */}
      <section className="space-y-4 pt-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-on-surface">
              Unidades da Estaca ({managedUnits.length})
            </h2>
            <p className="text-xs sm:text-sm text-on-surface-variant">
              Alas e Ramos ativos e inativos registrados na Estaca Contagem
            </p>
          </div>
          <PrimaryButton
            onClick={() => setActiveModal("create_unit")}
            className="text-xs sm:text-sm py-1.5 px-3"
            id="btn-nova-unidade-topo"
          >
            <MaterialSymbol name="add" size={18} className="mr-1" />
            Nova unidade
          </PrimaryButton>
        </div>

        {managedUnits.length === 0 ? (
          <Card className="p-8 text-center border border-dashed border-outline-variant/50 rounded-2xl bg-surface-container-lowest">
            <div className="w-12 h-12 rounded-full bg-primary/10 text-primary mx-auto flex items-center justify-center mb-3">
              <MaterialSymbol name="domain" size={26} />
            </div>
            <h3 className="font-semibold text-on-surface text-base">
              Nenhuma unidade cadastrada
            </h3>
            <p className="text-sm text-on-surface-variant max-w-md mx-auto mt-1 mb-4">
              Adicione a primeira unidade da estaca para iniciar a estrutura organizacional.
            </p>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3" id="lista-unidades-gerenciadas">
            {managedUnits.map((item) => {
              const isInactive = item.unit.active === false;
              const profile = db.getUnitProfile(item.unit.id);
              const membersCount = db.getMembers(item.unit.id).length;

              return (
                <Card
                  key={item.unit.id}
                  className={`p-4 rounded-2xl border transition-all ${
                    isInactive
                      ? "border-outline-variant/40 bg-surface-container-lowest/70 opacity-80"
                      : "border-outline-variant/40 bg-surface hover:border-primary/40 shadow-xs"
                  }`}
                  id={`item-unidade-${item.unit.id}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                          isInactive
                            ? "bg-surface-container-high text-on-surface-variant"
                            : "bg-primary/10 text-primary"
                        }`}
                      >
                        <MaterialSymbol
                          name={item.unitType === "ramo" ? "forest" : "domain"}
                          size={22}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-bold text-on-surface text-base leading-snug truncate">
                            {item.unit.name}
                          </h3>
                          <span
                            className={`text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full ${
                              isInactive
                                ? "bg-error-container text-error-deep"
                                : "bg-primary-container text-primary-hover"
                            }`}
                          >
                            {isInactive ? "Inativa" : "Ativa"}
                          </span>
                        </div>
                        <div className="text-xs text-on-surface-variant mt-1 space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            <MaterialSymbol name="schedule" size={14} className="text-outline" />
                            <span>
                              {profile?.sacramentMeeting?.time || "Horário a definir"}
                              {profile?.sacramentMeeting?.location
                                ? ` · ${profile.sacramentMeeting.location}`
                                : ""}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-outline">
                            <span>{membersCount} membros</span>
                            {item.activeGroupCount > 0 && (
                              <>
                                <span>•</span>
                                <span className="text-primary font-medium">
                                  {item.activeGroupCount} grupo(s) vinculado(s)
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    <SecondaryButton
                      onClick={() => handleOpenEditUnit(item.unit.id)}
                      className="text-xs py-1 px-2.5 shrink-0"
                      id={`btn-editar-unidade-${item.unit.id}`}
                    >
                      <MaterialSymbol name="edit" size={14} className="mr-1" />
                      Editar
                    </SecondaryButton>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* ========================================================= */}
      {/* MODAL 1: EDIÇÃO DE UNIDADES EXISTENTES                    */}
      {/* ========================================================= */}
      <AppDialog
        isOpen={activeModal === "edit_unit"}
        onClose={() => setActiveModal(null)}
        className="max-w-2xl p-6 max-h-[90vh] overflow-y-auto"
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-outline-variant/30 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                <MaterialSymbol name="domain_verification" size={22} />
              </div>
              <div>
                <h2 className="text-lg font-bold text-on-surface">
                  Editar Unidade
                </h2>
                <p className="text-xs text-on-surface-variant">
                  Ajuste dados cadastrais, endereço e chamados do Bispado e Secretários
                </p>
              </div>
            </div>
            <button
              onClick={() => setActiveModal(null)}
              className="p-1 rounded-lg text-on-surface-variant hover:text-on-surface"
              aria-label="Fechar"
            >
              <MaterialSymbol name="close" size={20} />
            </button>
          </div>

          <form onSubmit={handleSaveUnitEdit} className="space-y-5">
            {/* Seletor de Unidade */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                Unidade a editar
              </label>
              <Select
                value={selectedUnitIdForEdit}
                onChange={(e) => handleSelectUnitToEdit(e.target.value)}
                options={managedUnits.map((u) => ({
                  value: u.unit.id,
                  label: u.unit.name,
                }))}
              />
            </div>

            {/* Informações Básicas da Unidade */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                  Nome da unidade
                </label>
                <Input
                  value={editFormName}
                  onChange={(e) => setEditFormName(e.target.value)}
                  placeholder="Ex: Ala Barreiro"
                  className="h-10"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                  Tipo
                </label>
                <Select
                  value={editFormType}
                  onChange={(e) => {
                    const newType = e.target.value as ManagedUnitType;
                    setEditFormType(newType);
                    setEditBishopricCallings((prev) =>
                      prev.map((c) => {
                        if (newType === "ramo") {
                          if (c.title === "Bispo") return { ...c, title: "Presidente do Ramo" };
                          if (c.title === "Primeiro Conselheiro no Bispado") return { ...c, title: "Primeiro Conselheiro no Ramo" };
                          if (c.title === "Segundo Conselheiro no Bispado") return { ...c, title: "Segundo Conselheiro no Ramo" };
                          if (c.title === "Secretário Executivo da Ala") return { ...c, title: "Secretário Executivo do Ramo" };
                          if (c.title === "Secretário da Ala") return { ...c, title: "Secretário do Ramo" };
                        } else {
                          if (c.title === "Presidente do Ramo") return { ...c, title: "Bispo" };
                          if (c.title === "Primeiro Conselheiro no Ramo") return { ...c, title: "Primeiro Conselheiro no Bispado" };
                          if (c.title === "Segundo Conselheiro no Ramo") return { ...c, title: "Segundo Conselheiro no Bispado" };
                          if (c.title === "Secretário Executivo do Ramo") return { ...c, title: "Secretário Executivo da Ala" };
                          if (c.title === "Secretário do Ramo") return { ...c, title: "Secretário da Ala" };
                        }
                        return c;
                      })
                    );
                  }}
                  options={[
                    { value: "ala", label: "Ala" },
                    { value: "ramo", label: "Ramo" },
                  ]}
                />
              </div>
            </div>

            {/* Horário da Reunião Sacramental */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                Horário da Reunião Sacramental
              </label>
              <Input
                value={editFormTime}
                onChange={(e) => setEditFormTime(e.target.value)}
                placeholder="Ex: 09:00"
                className="h-10"
              />
            </div>

            {/* Seção Endereço (Rua, Número, Bairro, Cidade, UF, CEP e Complemento) */}
            <div className="space-y-3 pt-3 border-t border-outline-variant/30">
              <div className="flex items-center gap-1.5">
                <MaterialSymbol name="location_on" size={18} className="text-primary" />
                <h3 className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                  Endereço da Unidade
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-semibold text-on-surface">Rua</label>
                  <Input
                    value={editStreet}
                    onChange={(e) => setEditStreet(e.target.value)}
                    placeholder="Ex: Rua Rio Comprido"
                    className="h-10"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-on-surface">Número</label>
                  <Input
                    value={editNumber}
                    onChange={(e) => setEditNumber(e.target.value)}
                    placeholder="Ex: 4500"
                    className="h-10"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-on-surface">Bairro</label>
                  <Input
                    value={editNeighborhood}
                    onChange={(e) => setEditNeighborhood(e.target.value)}
                    placeholder="Ex: Cinco"
                    className="h-10"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-on-surface">Cidade</label>
                  <Input
                    value={editCity}
                    onChange={(e) => setEditCity(e.target.value)}
                    placeholder="Ex: Contagem"
                    className="h-10"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-on-surface">UF</label>
                  <Input
                    value={editState}
                    onChange={(e) => setEditState(e.target.value.toUpperCase())}
                    placeholder="Ex: MG"
                    maxLength={2}
                    className="h-10"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-on-surface">CEP</label>
                  <Input
                    value={editZipCode}
                    onChange={(e) => setEditZipCode(e.target.value)}
                    placeholder="Ex: 32010-000"
                    className="h-10"
                  />
                </div>
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-semibold text-on-surface">Complemento</label>
                  <Input
                    value={editComplement}
                    onChange={(e) => setEditComplement(e.target.value)}
                    placeholder="Ex: Bloco B, Próximo ao metrô"
                    className="h-10"
                  />
                </div>
              </div>
            </div>

            {/* Seção Bispado e Secretários (Mudança de Chamados com Acessos e Base da Unidade) */}
            <div className="space-y-3 pt-3 border-t border-outline-variant/30">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <MaterialSymbol name="groups" size={18} className="text-primary" />
                  <h3 className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                    {editFormType === "ramo" ? "Presidência do Ramo e Secretários" : "Bispado e Secretários"}
                  </h3>
                </div>
                <span className="text-[11px] text-on-surface-variant font-medium">
                  {unitAccountsForEdit.length} acesso(s) em Gerenciamento de Contas
                </span>
              </div>
              <p className="text-xs text-on-surface-variant">
                Selecione os membros para cada posição. Os acessos criados em Gerenciamento de Contas são exibidos com destaque e sincronizados automaticamente na base da unidade.
              </p>

              <div className="space-y-2.5">
                {editBishopricCallings.map((calling) => {
                  const assignedAccount = unitAccountsForEdit.find(
                    (a) => a.memberId === calling.memberId
                  );

                  return (
                    <div
                      key={calling.id}
                      className="p-3 rounded-xl border border-outline-variant/40 bg-surface-container-lowest flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold text-on-surface">
                            {calling.title}
                          </span>
                          {assignedAccount ? (
                            <span className="text-[10px] bg-primary/10 text-primary font-semibold px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                              <MaterialSymbol name="badge" size={13} />
                              Acesso Contagem+ (@{assignedAccount.username})
                            </span>
                          ) : calling.memberName ? (
                            <span className="text-[10px] bg-surface-container text-on-surface-variant font-medium px-2 py-0.5 rounded-full">
                              Membro da unidade
                            </span>
                          ) : (
                            <span className="text-[10px] bg-error-container/60 text-error-deep font-semibold px-2 py-0.5 rounded-full">
                              Em aberto (Vago)
                            </span>
                          )}
                        </div>
                        {calling.subtopic && (
                          <span className="text-[11px] text-outline block mt-0.5">
                            Subtópico: {calling.subtopic}
                          </span>
                        )}
                      </div>

                      <div className="w-full sm:w-64 shrink-0">
                        <Select
                          value={calling.memberId || ""}
                          onChange={(e) =>
                            handleCallingMemberChange(calling.id, e.target.value)
                          }
                          className="h-9 text-xs"
                        >
                          <option value="">— Em aberto (Vago) —</option>
                          {unitAccountsForEdit.length > 0 && (
                            <optgroup label="Acessos em Gerenciamento de Contas">
                              {unitAccountsForEdit.map((acc) => (
                                <option key={`acc_${acc.id}`} value={acc.memberId}>
                                  ⭐ {acc.memberName} (@{acc.username} · {acc.callingTitle})
                                </option>
                              ))}
                            </optgroup>
                          )}
                          <optgroup label={`Todos os membros da ${editFormName || "unidade"}`}>
                            {unitMembersForEdit.map((m) => (
                              <option key={`mem_${m.id}`} value={m.id}>
                                {m.fullName}
                              </option>
                            ))}
                          </optgroup>
                        </Select>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Ações */}
            <div className="flex items-center gap-2 pt-3 border-t border-outline-variant/30">
              <SecondaryButton
                type="button"
                className="flex-1 justify-center py-2.5 text-sm"
                onClick={() => setActiveModal(null)}
              >
                Cancelar
              </SecondaryButton>
              <PrimaryButton
                type="submit"
                className="flex-1 justify-center py-2.5 text-sm font-semibold"
                id="btn-salvar-edicao-unidade"
              >
                Salvar alterações
              </PrimaryButton>
            </div>
          </form>
        </div>
      </AppDialog>

      {/* Confirmação de Impacto ao Salvar */}
      <ConfirmDialog
        isOpen={showSaveConfirmDialog}
        title="Confirmar alterações na unidade?"
        description={`As alterações realizadas terão impacto direto na base da unidade "${editFormName}", incluindo seus registros de endereço, reuniões sacramentais e os chamados e acessos do Bispado e Secretários. Deseja prosseguir e salvar?`}
        confirmText="Sim, salvar alterações"
        cancelText="Revisar"
        onConfirm={handleExecuteSaveUnit}
        onCancel={() => setShowSaveConfirmDialog(false)}
      />

      {/* ========================================================= */}
      {/* MODAL 2: GRUPOS VINCULADOS                                */}
      {/* ========================================================= */}
      <AppDialog
        isOpen={activeModal === "linked_groups"}
        onClose={() => setActiveModal(null)}
        className="max-w-xl sm:max-w-2xl p-4 sm:p-6 max-h-[90vh] overflow-y-auto"
      >
        <div className="space-y-4">
          {/* Cabeçalho do Popup */}
          <div className="flex items-center justify-between border-b border-outline-variant/30 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <MaterialSymbol name="groups" size={22} />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-bold text-on-surface">
                  Grupos Vinculados
                </h2>
                <p className="text-xs text-on-surface-variant">
                  {allGroups.length} grupo(s) cadastrado(s) na Estaca
                </p>
              </div>
            </div>
            <button
              onClick={() => setActiveModal(null)}
              className="p-1 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors"
              aria-label="Fechar"
            >
              <MaterialSymbol name="close" size={20} />
            </button>
          </div>

          {/* Legenda Explicativa do Popup */}
          <div className="p-3.5 sm:p-4 rounded-2xl bg-surface-container border border-outline-variant/30 space-y-1.5">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <MaterialSymbol name="info" size={17} />
              </div>
              <h3 className="text-xs sm:text-sm font-bold text-on-surface">
                Sobre os Grupos Vinculados
              </h3>
            </div>
            <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
              Nesta área é possível vincular um grupo a uma unidade específica da Estaca. Os líderes do grupo serão os mesmos da unidade responsável. Aqui você também pode ativar ou inativar grupos conforme a necessidade operacional.
            </p>
          </div>

          {!showNewGroupForm ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-on-surface-variant">
                  Lista de Grupos por Unidade
                </span>
                <PrimaryButton
                  onClick={() => setShowNewGroupNoticeDialog(true)}
                  className="text-xs sm:text-sm py-2 px-3.5"
                  id="btn-adicionar-grupo"
                >
                  <MaterialSymbol name="add" size={18} className="mr-1" />
                  Novo grupo
                </PrimaryButton>
              </div>

              {allGroups.length === 0 ? (
                <div className="p-8 text-center border border-dashed border-outline-variant/40 rounded-2xl bg-surface-container-lowest">
                  <div className="w-12 h-12 rounded-full bg-primary/10 text-primary mx-auto flex items-center justify-center mb-2.5">
                    <MaterialSymbol name="groups" size={24} />
                  </div>
                  <h4 className="font-semibold text-sm text-on-surface">
                    Nenhum grupo vinculado cadastrado
                  </h4>
                  <p className="text-xs text-on-surface-variant max-w-sm mx-auto mt-1">
                    Clique no botão acima para criar o primeiro grupo vinculado da estaca.
                  </p>
                </div>
              ) : (
                <div className="space-y-3 max-h-[360px] overflow-y-auto pr-1">
                  {allGroups.map(({ group, responsibleUnitName }) => {
                    const isActive = group.status === "active";
                    return (
                      <div
                        key={group.id}
                        className={`p-3.5 sm:p-4 rounded-2xl border transition-all ${
                          isActive
                            ? "border-outline-variant/40 bg-surface shadow-xs"
                            : "border-outline-variant/30 bg-surface-container-lowest/80 opacity-85"
                        }`}
                        id={`item-grupo-${group.id}`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                          {/* Bloco de Informações do Grupo */}
                          <div className="min-w-0 flex-1 space-y-1.5">
                            {/* 1. TÍTULO */}
                            <h4 className="font-bold text-sm sm:text-base text-on-surface leading-snug break-words">
                              {group.name}
                            </h4>

                            {/* 2. INDICADOR DE ATIVO OU INATIVO (Abaixo do título e acima da unidade responsável) */}
                            <div>
                              <span
                                className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                                  isActive
                                    ? "bg-primary/10 text-primary border border-primary/20"
                                    : "bg-surface-container-high text-on-surface-variant border border-outline-variant/40"
                                }`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    isActive ? "bg-primary" : "bg-outline"
                                  }`}
                                />
                                {isActive ? "Ativo" : "Inativo"}
                              </span>
                            </div>

                            {/* 3. UNIDADE RESPONSÁVEL (Abaixo do indicador de status) */}
                            <div className="flex items-center gap-1.5 text-xs sm:text-sm text-on-surface pt-0.5">
                              <span className="text-on-surface-variant font-medium">
                                Unidade responsável:
                              </span>
                              <span className="font-semibold text-on-surface">
                                {responsibleUnitName}
                              </span>
                            </div>

                            {/* 4. HORÁRIO (Abaixo de Unidade responsável) */}
                            <div className="flex items-center gap-1.5 text-xs sm:text-sm text-on-surface">
                              <span className="text-on-surface-variant font-medium">
                                Horário:
                              </span>
                              <span className="font-semibold text-on-surface">
                                {group.time || "10:00"} ({group.dayOfWeek || "Domingo"})
                              </span>
                            </div>

                            {/* 5. LOCAL / ENDEREÇO (Se houver) */}
                            {(group.location || group.locationDetails) && (
                              <div className="flex items-start gap-1.5 text-xs text-on-surface-variant pt-0.5">
                                <MaterialSymbol
                                  name="location_on"
                                  size={16}
                                  className="text-outline shrink-0 mt-0.5"
                                />
                                <span className="leading-snug break-words">
                                  {group.location ||
                                    [
                                      group.locationDetails?.street,
                                      group.locationDetails?.number,
                                      group.locationDetails?.neighborhood,
                                      group.locationDetails?.city,
                                    ]
                                      .filter(Boolean)
                                      .join(", ")}
                                </span>
                              </div>
                            )}
                          </div>

                          {/* Botão de Ação: Inativar / Reativar */}
                          <div className="pt-2 sm:pt-0 border-t sm:border-t-0 border-outline-variant/20 sm:shrink-0 flex justify-end">
                            <SecondaryButton
                              type="button"
                              onClick={() =>
                                setGroupStatusToConfirm({ group, responsibleUnitName })
                              }
                              className={`text-xs sm:text-sm py-2 px-3.5 w-full sm:w-auto justify-center font-medium ${
                                isActive
                                  ? "text-error-deep hover:bg-error-container/30 border-error-deep/20"
                                  : "text-primary hover:bg-primary/10 border-primary/20"
                              }`}
                              id={`btn-toggle-grupo-${group.id}`}
                            >
                              {isActive ? "Inativar grupo" : "Reativar grupo"}
                            </SecondaryButton>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={handleCreateGroup} className="space-y-4 pt-1">
              {/* Aviso importante sobre exclusão */}
              <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-start gap-2.5">
                <MaterialSymbol name="warning" size={20} className="text-amber-500 shrink-0 mt-0.5" />
                <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
                  <strong>Aviso:</strong> Ao ser criado um novo grupo não será possível excluir, apenas inativá-lo caso não esteja mais em funcionamento.
                </p>
              </div>

              {/* Unidade Responsável */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                  Unidade Responsável
                </label>
                <Select
                  value={newGroupUnitId}
                  onChange={(e) => {
                    const unitId = e.target.value;
                    setNewGroupUnitId(unitId);
                    if (unitId) {
                      fillGroupAddressFromUnit(unitId);
                    }
                  }}
                  options={activeUnits.map((u) => ({
                    value: u.unit.id,
                    label: u.unit.name,
                  }))}
                />
                <p className="text-[11px] text-on-surface-variant">
                  Os líderes da unidade selecionada serão os mesmos responsáveis por este grupo.
                </p>
              </div>

              {/* Nome do Grupo */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                  Nome do Grupo Vinculado
                </label>
                <Input
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  placeholder="Ex: Grupo de Ibirité"
                  className="h-11"
                  required
                />
              </div>

              {/* Horário */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                  Horário da Reunião
                </label>
                <Input
                  value={newGroupTime}
                  onChange={(e) => setNewGroupTime(e.target.value)}
                  placeholder="Ex: 10:00"
                  className="h-11"
                />
              </div>

              {/* Seção de Endereço Completo do Grupo (Preenchido da Base da Unidade) */}
              <div className="space-y-3 pt-3 border-t border-outline-variant/30">
                <div>
                  <h3 className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                    Endereço do Grupo (Preenchido da base da unidade)
                  </h3>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    Preenchido automaticamente com o endereço da unidade responsável. Edite se o grupo se reunir em local distinto.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2 space-y-1">
                    <label className="text-xs font-semibold text-on-surface">Rua</label>
                    <Input
                      value={newGroupStreet}
                      onChange={(e) => setNewGroupStreet(e.target.value)}
                      placeholder="Ex: Rua Rio Comprido"
                      className="h-10 text-xs sm:text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-on-surface">Número</label>
                    <Input
                      value={newGroupNumber}
                      onChange={(e) => setNewGroupNumber(e.target.value)}
                      placeholder="Ex: 4500"
                      className="h-10 text-xs sm:text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-on-surface">Bairro</label>
                    <Input
                      value={newGroupNeighborhood}
                      onChange={(e) => setNewGroupNeighborhood(e.target.value)}
                      placeholder="Ex: Cinco"
                      className="h-10 text-xs sm:text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-on-surface">Cidade</label>
                    <Input
                      value={newGroupCity}
                      onChange={(e) => setNewGroupCity(e.target.value)}
                      placeholder="Ex: Contagem"
                      className="h-10 text-xs sm:text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-on-surface">UF</label>
                    <Input
                      value={newGroupState}
                      onChange={(e) => setNewGroupState(e.target.value.toUpperCase())}
                      placeholder="Ex: MG"
                      maxLength={2}
                      className="h-10 text-xs sm:text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-on-surface">CEP</label>
                    <Input
                      value={newGroupZipCode}
                      onChange={(e) => setNewGroupZipCode(e.target.value)}
                      placeholder="Ex: 32010-000"
                      className="h-10 text-xs sm:text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2 space-y-1">
                    <label className="text-xs font-semibold text-on-surface">Complemento</label>
                    <Input
                      value={newGroupComplement}
                      onChange={(e) => setNewGroupComplement(e.target.value)}
                      placeholder="Ex: Sala de Reunião, Bloco B"
                      className="h-10 text-xs sm:text-sm"
                    />
                  </div>
                </div>
              </div>

              {/* Botões do Formulário */}
              <div className="flex items-center gap-2 pt-3 border-t border-outline-variant/30">
                <SecondaryButton
                  type="button"
                  className="flex-1 justify-center py-2.5 text-xs sm:text-sm"
                  onClick={() => setShowNewGroupForm(false)}
                >
                  Voltar para lista
                </SecondaryButton>
                <PrimaryButton
                  type="submit"
                  className="flex-1 justify-center py-2.5 text-xs sm:text-sm font-semibold"
                  id="btn-salvar-novo-grupo"
                >
                  Criar grupo
                </PrimaryButton>
              </div>
            </form>
          )}
        </div>
      </AppDialog>

      {/* Diálogo de Aviso ao Clicar em "Novo grupo" */}
      <ConfirmDialog
        isOpen={showNewGroupNoticeDialog}
        title="Criar novo grupo vinculado"
        description="Atenção: Ao ser criado um novo grupo vinculado não será possível excluí-lo do sistema, apenas inativá-lo caso não esteja mais em funcionamento. O registro e seu histórico permanecerão vinculados à unidade responsável. Deseja prosseguir com o cadastro?"
        confirmText="Ciente, continuar"
        cancelText="Voltar"
        onConfirm={() => {
          setShowNewGroupNoticeDialog(false);
          const targetUnit = newGroupUnitId || activeUnits[0]?.unit.id || "";
          setNewGroupUnitId(targetUnit);
          if (targetUnit) {
            fillGroupAddressFromUnit(targetUnit);
          }
          setShowNewGroupForm(true);
        }}
        onCancel={() => setShowNewGroupNoticeDialog(false)}
      />

      {/* Confirmação de Inativação / Reativação de Grupo */}
      <ConfirmDialog
        isOpen={!!groupStatusToConfirm}
        title={
          groupStatusToConfirm?.group.status === "active"
            ? `Inativar grupo "${groupStatusToConfirm?.group.name}"?`
            : `Reativar grupo "${groupStatusToConfirm?.group.name}"?`
        }
        description={
          groupStatusToConfirm?.group.status === "active"
            ? `Atenção: Essa alteração retirará a opção de lançar frequência para esse grupo na unidade "${groupStatusToConfirm?.responsibleUnitName}". O histórico de frequências anteriores continuará preservado e o grupo poderá ser reativado a qualquer momento. Deseja confirmar a inativação?`
            : `Ao reativar o grupo "${groupStatusToConfirm?.group.name}", a opção de lançar frequência para ele na unidade "${groupStatusToConfirm?.responsibleUnitName}" voltará a ficar disponível para os líderes. Deseja confirmar a reativação?`
        }
        confirmText={
          groupStatusToConfirm?.group.status === "active"
            ? "Sim, inativar grupo"
            : "Sim, reativar grupo"
        }
        cancelText="Cancelar"
        isDestructive={groupStatusToConfirm?.group.status === "active"}
        onConfirm={() => {
          if (groupStatusToConfirm) {
            handleToggleGroupStatus(groupStatusToConfirm.group);
            setGroupStatusToConfirm(null);
          }
        }}
        onCancel={() => setGroupStatusToConfirm(null)}
      />

      {/* ========================================================= */}
      {/* MODAL 3: TRANSFERÊNCIA DE MEMBROS E FAMÍLIAS              */}
      {/* ========================================================= */}
      <AppDialog
        isOpen={activeModal === "transfer_member"}
        onClose={() => setActiveModal(null)}
        className="max-w-md p-6"
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-outline-variant/30 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                <MaterialSymbol name="swap_horiz" size={22} />
              </div>
              <h2 className="text-lg font-bold text-on-surface">
                Transferência de Membro ou Família
              </h2>
            </div>
            <button
              onClick={() => setActiveModal(null)}
              className="p-1 rounded-lg text-on-surface-variant hover:text-on-surface"
              aria-label="Fechar"
            >
              <MaterialSymbol name="close" size={20} />
            </button>
          </div>

          {/* Seletor de Tipo de Transferência */}
          <div className="grid grid-cols-2 p-1 bg-surface-container-high rounded-xl gap-1">
            <button
              type="button"
              onClick={() => setTransferType("member")}
              className={`py-2 text-xs font-semibold rounded-lg transition-all ${
                transferType === "member"
                  ? "bg-surface text-primary shadow-xs"
                  : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              Membro Individual
            </button>
            <button
              type="button"
              onClick={() => setTransferType("family")}
              className={`py-2 text-xs font-semibold rounded-lg transition-all ${
                transferType === "family"
                  ? "bg-surface text-primary shadow-xs"
                  : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              Família Completa
            </button>
          </div>

          {transferType === "member" ? (
            <form onSubmit={handleTransferMember} className="space-y-4">
              {/* Busca do Membro */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                  Buscar membro a transferir
                </label>
                <div className="relative">
                  <Input
                    value={memberSearchQuery}
                    onChange={(e) => {
                      setMemberSearchQuery(e.target.value);
                      if (selectedMember && selectedMember.fullName !== e.target.value) {
                        setSelectedMember(null);
                      }
                    }}
                    placeholder="Digite o nome do membro..."
                    className="h-11 pl-10"
                    iconLeft={<MaterialSymbol name="person_search" size={20} className="text-on-surface-variant" />}
                  />
                </div>

                {/* Sugestões de Membros */}
                {memberSuggestions.length > 0 && !selectedMember && (
                  <div className="mt-1 rounded-xl border border-outline-variant/40 bg-surface shadow-md overflow-hidden divide-y divide-outline-variant/20">
                    {memberSuggestions.map((m) => {
                      const unitName = unitNameMap.get(m.unitId) || "Unidade";
                      return (
                        <div
                          key={m.id}
                          onClick={() => {
                            setSelectedMember({ ...m, unitName });
                            setMemberSearchQuery(m.fullName);
                            const otherUnit = activeUnits.find((u) => u.unit.id !== m.unitId);
                            if (otherUnit) setDestinationUnitId(otherUnit.unit.id);
                          }}
                          className="p-2.5 hover:bg-surface-container-low transition-colors cursor-pointer flex items-center justify-between"
                        >
                          <div>
                            <div className="font-semibold text-sm text-on-surface">{m.fullName}</div>
                            <div className="text-xs text-on-surface-variant">
                              Unidade atual: <strong>{unitName}</strong>
                            </div>
                          </div>
                          <MaterialSymbol name="chevron_right" size={18} className="text-primary" />
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Cartão de Confirmação do Membro Selecionado */}
              {selectedMember && (
                <div className="p-3 rounded-xl bg-primary/5 border border-primary/20 space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-xs font-medium text-primary">Membro selecionado</span>
                      <h4 className="font-bold text-sm text-on-surface">{selectedMember.fullName}</h4>
                    </div>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-surface text-on-surface-variant font-medium border border-outline-variant/30">
                      Origem: {selectedMember.unitName}
                    </span>
                  </div>

                  {/* Seleção de Unidade de Destino */}
                  <div className="space-y-1 pt-1">
                    <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                      Transferir para qual unidade?
                    </label>
                    <Select
                      value={destinationUnitId}
                      onChange={(e) => setDestinationUnitId(e.target.value)}
                      options={activeUnits
                        .filter((u) => u.unit.id !== selectedMember.unitId)
                        .map((u) => ({
                          value: u.unit.id,
                          label: u.unit.name,
                        }))}
                    />
                  </div>
                </div>
              )}

              <div className="p-3 rounded-xl bg-surface-container-lowest border border-outline-variant/30 text-xs text-on-surface-variant leading-relaxed space-y-1">
                <div className="font-semibold text-on-surface">Regras de transferência individual:</div>
                <ul className="list-disc pl-4 space-y-0.5">
                  <li>Se o membro pertencer a uma família na origem, será desvinculado dela.</li>
                  <li>Chegará à nova unidade <strong>sem vínculo familiar</strong>.</li>
                  <li>Chamados locais na unidade de origem ficarão <strong>vagos</strong>.</li>
                </ul>
              </div>

              {/* Ações */}
              <div className="flex items-center gap-2 pt-1">
                <SecondaryButton
                  type="button"
                  className="flex-1 justify-center py-2.5 text-sm"
                  onClick={() => setActiveModal(null)}
                >
                  Cancelar
                </SecondaryButton>
                <PrimaryButton
                  type="submit"
                  disabled={!selectedMember || !destinationUnitId}
                  className="flex-1 justify-center py-2.5 text-sm font-semibold"
                  id="btn-confirmar-transferencia"
                >
                  Confirmar transferência
                </PrimaryButton>
              </div>
            </form>
          ) : (
            <form onSubmit={handleTransferFamily} className="space-y-4">
              {/* Busca da Família */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                  Buscar família a transferir
                </label>
                <div className="relative">
                  <Input
                    value={familySearchQuery}
                    onChange={(e) => {
                      setFamilySearchQuery(e.target.value);
                      if (selectedFamily && selectedFamily.family.name !== e.target.value) {
                        setSelectedFamily(null);
                      }
                    }}
                    placeholder="Digite o sobrenome ou integrantes..."
                    className="h-11 pl-10"
                    iconLeft={<MaterialSymbol name="diversity_3" size={20} className="text-on-surface-variant" />}
                  />
                </div>

                {/* Sugestões de Famílias */}
                {familySuggestions.length > 0 && !selectedFamily && (
                  <div className="mt-1 rounded-xl border border-outline-variant/40 bg-surface shadow-md overflow-hidden divide-y divide-outline-variant/20">
                    {familySuggestions.map((item) => (
                      <div
                        key={item.family.id}
                        onClick={() => {
                          setSelectedFamily(item);
                          setFamilySearchQuery(item.family.name);
                          const otherUnit = activeUnits.find((u) => u.unit.id !== item.family.unitId);
                          if (otherUnit) setFamilyDestinationUnitId(otherUnit.unit.id);
                        }}
                        className="p-2.5 hover:bg-surface-container-low transition-colors cursor-pointer flex items-center justify-between"
                      >
                        <div>
                          <div className="font-semibold text-sm text-on-surface">Família {item.family.name}</div>
                          <div className="text-xs text-on-surface-variant">
                            Unidade atual: <strong>{item.unitName}</strong> • {item.family.members.length} integrante(s)
                          </div>
                          <div className="text-[11px] text-on-surface-variant truncate max-w-xs mt-0.5">
                            {item.membersSummary}
                          </div>
                        </div>
                        <MaterialSymbol name="chevron_right" size={18} className="text-primary" />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Cartão de Confirmação da Família Selecionada */}
              {selectedFamily && (
                <div className="p-3 rounded-xl bg-primary/5 border border-primary/20 space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-xs font-medium text-primary">Família selecionada</span>
                      <h4 className="font-bold text-sm text-on-surface">Família {selectedFamily.family.name}</h4>
                    </div>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-surface text-on-surface-variant font-medium border border-outline-variant/30">
                      Origem: {selectedFamily.unitName}
                    </span>
                  </div>

                  <div className="text-xs text-on-surface-variant">
                    {selectedFamily.leaderName && <div>Responsável familiar: <strong>{selectedFamily.leaderName}</strong></div>}
                    <div>Integrantes ({selectedFamily.family.members.length}): {selectedFamily.membersSummary}</div>
                  </div>

                  {/* Seleção de Unidade de Destino */}
                  <div className="space-y-1 pt-1">
                    <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                      Transferir para qual unidade?
                    </label>
                    <Select
                      value={familyDestinationUnitId}
                      onChange={(e) => setFamilyDestinationUnitId(e.target.value)}
                      options={activeUnits
                        .filter((u) => u.unit.id !== selectedFamily.family.unitId)
                        .map((u) => ({
                          value: u.unit.id,
                          label: u.unit.name,
                        }))}
                    />
                  </div>
                </div>
              )}

              <div className="p-3 rounded-xl bg-surface-container-lowest border border-outline-variant/30 text-xs text-on-surface-variant leading-relaxed space-y-1">
                <div className="font-semibold text-on-surface">Regras de transferência de família completa:</div>
                <ul className="list-disc pl-4 space-y-0.5">
                  <li>Todos os integrantes migram juntos para a unidade de destino.</li>
                  <li>A composição familiar, papéis de parentesco e responsável são preservados.</li>
                  <li>A família pertencerá exclusivamente à unidade de destino (sem cópia na origem).</li>
                  <li>Chamados locais ocupados na unidade de origem ficarão vagos.</li>
                </ul>
              </div>

              {/* Ações */}
              <div className="flex items-center gap-2 pt-1">
                <SecondaryButton
                  type="button"
                  className="flex-1 justify-center py-2.5 text-sm"
                  onClick={() => setActiveModal(null)}
                >
                  Cancelar
                </SecondaryButton>
                <PrimaryButton
                  type="submit"
                  disabled={!selectedFamily || !familyDestinationUnitId}
                  className="flex-1 justify-center py-2.5 text-sm font-semibold"
                  id="btn-confirmar-transferencia-familia"
                >
                  Transferir família completa
                </PrimaryButton>
              </div>
            </form>
          )}
        </div>
      </AppDialog>

      {/* ========================================================= */}
      {/* MODAL 4: CRIAÇÃO DE NOVAS UNIDADES                        */}
      {/* ========================================================= */}
      <AppDialog
        isOpen={activeModal === "create_unit"}
        onClose={() => setActiveModal(null)}
        className="max-w-lg p-6 max-h-[90vh] overflow-y-auto"
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-outline-variant/30 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                <MaterialSymbol name="domain_add" size={22} />
              </div>
              <h2 className="text-lg font-bold text-on-surface">
                Criar Nova Unidade
              </h2>
            </div>
            <button
              onClick={() => setActiveModal(null)}
              className="p-1 rounded-lg text-on-surface-variant hover:text-on-surface"
              aria-label="Fechar"
            >
              <MaterialSymbol name="close" size={20} />
            </button>
          </div>

          <form onSubmit={handleCreateNewUnit} className="space-y-4">
            <div className="space-y-1">
              <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                Nome da Nova Unidade
              </label>
              <Input
                value={newUnitName}
                onChange={(e) => setNewUnitName(e.target.value)}
                placeholder="Ex: Ala Amazonas ou Ramo Betim"
                className="h-10"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                  Tipo
                </label>
                <Select
                  value={newUnitType}
                  onChange={(e) => setNewUnitType(e.target.value as ManagedUnitType)}
                  options={[
                    { value: "ala", label: "Ala" },
                    { value: "ramo", label: "Ramo" },
                  ]}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                  Horário da Reunião Sacramental
                </label>
                <Input
                  value={newUnitTime}
                  onChange={(e) => setNewUnitTime(e.target.value)}
                  placeholder="Ex: 09:00"
                  className="h-10"
                />
              </div>
            </div>

            {/* Endereço completo da Unidade */}
            <div className="space-y-3 pt-3 border-t border-outline-variant/30">
              <div className="flex items-center gap-1.5">
                <MaterialSymbol name="location_on" size={18} className="text-primary" />
                <h3 className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                  Endereço da Unidade
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-semibold text-on-surface">Rua</label>
                  <Input
                    value={newUnitStreet}
                    onChange={(e) => setNewUnitStreet(e.target.value)}
                    placeholder="Ex: Rua Rio Comprido"
                    className="h-10"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-on-surface">Número</label>
                  <Input
                    value={newUnitNumber}
                    onChange={(e) => setNewUnitNumber(e.target.value)}
                    placeholder="Ex: 4500"
                    className="h-10"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-on-surface">Bairro</label>
                  <Input
                    value={newUnitNeighborhood}
                    onChange={(e) => setNewUnitNeighborhood(e.target.value)}
                    placeholder="Ex: Cinco"
                    className="h-10"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-on-surface">Cidade</label>
                  <Input
                    value={newUnitCity}
                    onChange={(e) => setNewUnitCity(e.target.value)}
                    placeholder="Ex: Contagem"
                    className="h-10"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-on-surface">UF</label>
                  <Input
                    value={newUnitState}
                    onChange={(e) => setNewUnitState(e.target.value.toUpperCase())}
                    placeholder="Ex: MG"
                    maxLength={2}
                    className="h-10"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-on-surface">CEP</label>
                  <Input
                    value={newUnitZipCode}
                    onChange={(e) => setNewUnitZipCode(e.target.value)}
                    placeholder="Ex: 32010-000"
                    className="h-10"
                  />
                </div>
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-semibold text-on-surface">Complemento</label>
                  <Input
                    value={newUnitComplement}
                    onChange={(e) => setNewUnitComplement(e.target.value)}
                    placeholder="Ex: Capela Central"
                    className="h-10"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <SecondaryButton
                type="button"
                className="flex-1 justify-center py-2.5 text-sm"
                onClick={() => setActiveModal(null)}
              >
                Cancelar
              </SecondaryButton>
              <PrimaryButton
                type="submit"
                className="flex-1 justify-center py-2.5 text-sm font-semibold"
                id="btn-confirmar-criar-unidade"
              >
                Criar unidade
              </PrimaryButton>
            </div>
          </form>
        </div>
      </AppDialog>
    </div>
  );
}
