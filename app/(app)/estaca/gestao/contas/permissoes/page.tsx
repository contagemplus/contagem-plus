"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  BackButton,
  Card,
  Input,
  InsightCard,
  MaterialSymbol,
  StatusChip,
  useSlidingIndicator,
  toast,
} from "@/components/design-system";
import { cn } from "@/lib/utils";
import { useSafeAuth } from "@/components/auth-provider";
import { useStakeScope } from "@/components/stake/management/stake-scope-provider";
import { GestaoModuleGuard } from "@/components/stake/management/gestao-module-guard";
import { useDbSubscribe } from "@/lib/hooks/useDbSubscribe";
import { matchesNormalizedSearch } from "@/lib/utils/member-search";
import {
  CONSELHO_MODULE_CARDS,
  GESTAO_MODULE_CARDS,
  buildDefaultPermissionsForAccount,
  listPermissionCallingGroups,
  resolveUserAccountForSession,
  updateAccountPermissions,
  type CallingPermissionGroup,
  type CallingPermissionMemberItem,
  type ModuleCardDefinition,
} from "@/lib/services/account-permissions";
import {
  HIGH_COUNCIL_MISSIONARY_SCOPE_OPTIONS,
  HIGH_COUNCIL_UNIT_SCOPE_OPTIONS,
  UNIT_ACCESS_SCOPE_OPTIONS,
} from "@/lib/constants/account-management";
import type {
  AccountAccessMode,
  HighCouncilUnitsScope,
  ModuleCardAccessLevel,
  UnitAccessScope,
} from "@/lib/types";
import { CONTAGEM_STAKE_ID } from "@/lib/services/stakes";
import { isSupabaseBackendEnabled } from "@/lib/supabase/config";

const ACCESS_LEVEL_OPTIONS: Array<{
  value: ModuleCardAccessLevel;
  label: string;
  activeClass: string;
}> = [
  {
    value: "alterar",
    label: "Alterar",
    activeClass: "bg-success text-on-success border-success shadow-xs",
  },
  {
    value: "visualizar",
    label: "Visualizar",
    activeClass: "bg-management text-on-management border-management shadow-xs",
  },
  {
    value: "indisponivel",
    label: "Indisponível",
    activeClass: "bg-on-surface-variant text-surface border-on-surface-variant shadow-xs",
  },
];

function ModulePermissionDropdown({
  accountId,
  moduleKey,
  moduleTitle,
  moduleIcon,
  cards,
  currentLevels,
  isOpen,
  disabled,
  protectAccountsCard,
  onToggle,
  onCardLevelChange,
  onApplyAll,
}: {
  accountId: string;
  moduleKey: "conselho" | "gestao";
  moduleTitle: string;
  moduleIcon: string;
  cards: ModuleCardDefinition[];
  currentLevels: Record<string, ModuleCardAccessLevel>;
  isOpen: boolean;
  disabled?: boolean;
  protectAccountsCard?: boolean;
  onToggle: () => void;
  onCardLevelChange: (cardId: string, level: ModuleCardAccessLevel) => void;
  onApplyAll: (level: ModuleCardAccessLevel) => void;
}) {
  const summaryCounts = useMemo(() => {
    let alterar = 0;
    let visualizar = 0;
    let indisponivel = 0;
    for (const c of cards) {
      const level = currentLevels[c.id] || "indisponivel";
      if (level === "alterar") alterar++;
      else if (level === "visualizar") visualizar++;
      else indisponivel++;
    }
    return { alterar, visualizar, indisponivel };
  }, [cards, currentLevels]);

  const panelId = `module-panel-${accountId}-${moduleKey}`;

  return (
    <div
      className="t-acc rounded-xl border border-outline-variant/30 bg-surface overflow-hidden"
      id={`module-dropdown-${accountId}-${moduleKey}`}
      data-open={isOpen ? "true" : "false"}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        aria-controls={panelId}
        className="w-full min-h-[48px] flex items-center justify-between gap-3 p-3.5 text-left hover:bg-surface-container-low transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-full bg-management/10 text-management flex items-center justify-center shrink-0">
            <MaterialSymbol name={moduleIcon} size={18} />
          </div>
          <div className="min-w-0">
            <span className="text-sm font-bold text-on-surface block">
              {moduleTitle}
            </span>
            <span className="text-xs text-on-surface-variant block">
              {summaryCounts.alterar} alterar · {summaryCounts.visualizar} visualizar ·{" "}
              {summaryCounts.indisponivel} indisponível
            </span>
          </div>
        </div>

        <span className="t-acc-chevron text-on-surface-variant shrink-0" aria-hidden="true">
          <svg
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M4 6.5L8 10.5L12 6.5" />
          </svg>
        </span>
      </button>

      <div id={panelId} className="t-acc-panel" aria-hidden={!isOpen}>
        <div className="t-acc-panel-inner">
          <div className="border-t border-outline-variant/20 bg-surface-container-lowest p-3 space-y-3">
            {/* Atalho rápido para aplicar em todo o módulo */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-outline-variant/15">
              <span className="text-xs font-semibold text-on-surface-variant">
                Aplicar em todos os cards de {moduleTitle}:
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {ACCESS_LEVEL_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={disabled}
                    onClick={() => onApplyAll(opt.value)}
                    className="min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-semibold bg-surface-container-low hover:bg-surface-container text-on-surface border border-outline-variant/30 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              {cards.map((card) => {
                const selectedLevel = currentLevels[card.id] || "indisponivel";
                const isProtectedCard =
                  Boolean(protectAccountsCard) &&
                  moduleKey === "gestao" &&
                  card.id === "gerenciamento_contas";

                return (
                  <div
                    key={card.id}
                    id={`perm-card-${accountId}-${moduleKey}-${card.id}`}
                    className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 p-3 rounded-xl bg-surface-container-low/50 border border-outline-variant/20"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-on-surface">
                        {card.title}
                      </p>
                      <p className="text-xs text-on-surface-variant leading-relaxed">
                        {card.description}
                      </p>
                    </div>

                    <div
                      className="inline-flex flex-wrap rounded-xl bg-surface p-1 border border-outline-variant/30 shrink-0 self-start md:self-center gap-0.5"
                      role="group"
                      aria-label={`Permissão para ${card.title}`}
                    >
                      {ACCESS_LEVEL_OPTIONS.map((opt) => {
                        const isSelected = selectedLevel === opt.value;
                        const isButtonDisabled =
                          Boolean(disabled) ||
                          (isProtectedCard && opt.value !== "alterar");

                        return (
                          <button
                            key={opt.value}
                            type="button"
                            disabled={isButtonDisabled}
                            onClick={() => onCardLevelChange(card.id, opt.value)}
                            aria-pressed={isSelected}
                            className={`min-h-[44px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                              isSelected
                                ? opt.activeClass
                                : "text-on-surface-variant hover:text-on-surface"
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function MemberPermissionRow({
  item,
  currentAccountId,
  isExpanded,
  onToggleExpand,
  openDropdowns,
  onToggleDropdown,
}: {
  item: CallingPermissionMemberItem;
  currentAccountId: string | null;
  isExpanded: boolean;
  onToggleExpand: () => void;
  openDropdowns: Set<string>;
  onToggleDropdown: (key: string) => void;
}) {
  const { account, permissions, sumoDetails } = item;
  const isGeral = permissions.accessMode === "geral";
  const isCurrentUserAccount = Boolean(currentAccountId && account.id === currentAccountId);
  const isInactiveAccount = account.status === "inactive";
  const isMissionaryOnlyUnit =
    item.isUnitLeader && permissions.unitAccessScope === "missionary_coordination";

  const persistPermissionsPatch = async (patch: {
    accessMode: AccountAccessMode;
    modules?: typeof permissions.modules;
    unitFullAccess?: boolean;
    unitAccessScope?: UnitAccessScope;
    highCouncilUnitScope?: HighCouncilUnitsScope;
    highCouncilMissionaryScope?: HighCouncilUnitsScope;
  }): Promise<boolean> => {
    if (!isSupabaseBackendEnabled()) return true;
    const res = await fetch(`/api/accounts/${account.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update_permissions",
        ...patch,
      }),
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      toast.error(data.error || "Não foi possível salvar permissões no servidor.");
      return false;
    }
    return true;
  };

  const handleUnitScopeChange = async (nextScope: UnitAccessScope) => {
    if (isInactiveAccount) {
      toast.warning("Conta inativa. Reative o acesso em Editar usuário para alterar permissões.");
      return;
    }
    try {
      const ok = await persistPermissionsPatch({
        accessMode: "restrito",
        unitAccessScope: nextScope,
      });
      if (!ok) return;
      updateAccountPermissions(account.id, {
        accessMode: "restrito",
        unitAccessScope: nextScope,
      });
      toast.success(
        nextScope === "missionary_coordination"
          ? `${account.memberName} agora acessa somente a Coordenação Missionária Guiada.`
          : `${account.memberName} agora possui acesso completo à unidade.`
      );
    } catch {
      toast.error("Não foi possível atualizar o escopo de acesso da unidade.");
    }
  };

  const handleModeChange = async (mode: AccountAccessMode) => {
    if (isInactiveAccount) {
      toast.warning("Conta inativa. Reative o acesso em Editar usuário para alterar permissões.");
      return;
    }
    if (isCurrentUserAccount && mode === "restrito") {
      toast.warning(
        "Para evitar bloqueio do próprio acesso, não é possível restringir a conta conectada agora."
      );
      return;
    }
    try {
      const ok = await persistPermissionsPatch({
        accessMode: mode,
        modules: permissions.modules,
        unitFullAccess: permissions.unitFullAccess,
      });
      if (!ok) return;
      updateAccountPermissions(account.id, {
        accessMode: mode,
        modules: permissions.modules,
        unitFullAccess: permissions.unitFullAccess,
      });
      toast.success(
        `Acesso de ${account.memberName} definido como ${
          mode === "geral" ? "Geral" : "Restrito"
        }.`
      );
    } catch {
      toast.error("Não foi possível atualizar o modo de acesso.");
    }
  };

  const handleCardLevelChange = async (
    moduleKey: "conselho" | "gestao",
    cardId: string,
    level: ModuleCardAccessLevel
  ) => {
    if (isInactiveAccount) return;
    if (
      isCurrentUserAccount &&
      moduleKey === "gestao" &&
      cardId === "gerenciamento_contas" &&
      level !== "alterar"
    ) {
      toast.warning(
        "Não é possível remover sua própria permissão de alterar o Gerenciamento de Contas."
      );
      return;
    }

    const nextModules = {
      ...permissions.modules,
      [moduleKey]: {
        ...permissions.modules[moduleKey],
        [cardId]: level,
      },
    };
    try {
      const ok = await persistPermissionsPatch({
        accessMode: "restrito",
        modules: nextModules,
        unitFullAccess: permissions.unitFullAccess,
      });
      if (!ok) return;
      updateAccountPermissions(account.id, {
        accessMode: "restrito",
        modules: nextModules,
        unitFullAccess: permissions.unitFullAccess,
      });
      toast.success("Permissão atualizada.");
    } catch {
      toast.error("Não foi possível salvar a permissão do card.");
    }
  };

  const handleApplyModuleAll = async (
    moduleKey: "conselho" | "gestao",
    level: ModuleCardAccessLevel
  ) => {
    if (isInactiveAccount) return;
    const cards =
      moduleKey === "conselho" ? CONSELHO_MODULE_CARDS : GESTAO_MODULE_CARDS;
    const nextMap: Record<string, ModuleCardAccessLevel> = {};
    for (const c of cards) {
      if (isCurrentUserAccount && moduleKey === "gestao" && c.id === "gerenciamento_contas") {
        nextMap[c.id] = "alterar";
      } else {
        nextMap[c.id] = level;
      }
    }

    const nextModules = {
      ...permissions.modules,
      [moduleKey]: nextMap,
    };
    try {
      const ok = await persistPermissionsPatch({
        accessMode: "restrito",
        modules: nextModules,
        unitFullAccess: permissions.unitFullAccess,
      });
      if (!ok) return;
      updateAccountPermissions(account.id, {
        accessMode: "restrito",
        modules: nextModules,
        unitFullAccess: permissions.unitFullAccess,
      });
      toast.success(
        `Cards de ${moduleKey === "conselho" ? "Conselho" : "Gestão"} atualizados.`
      );
    } catch {
      toast.error("Erro ao aplicar permissões no módulo.");
    }
  };

  const handleHighCouncilUnitScopeChange = async (nextScope: HighCouncilUnitsScope) => {
    if (isInactiveAccount) {
      toast.warning("Conta inativa. Reative o acesso em Editar usuário para alterar permissões.");
      return;
    }
    const nextMissionaryScope: HighCouncilUnitsScope =
      nextScope === "all_units"
        ? "all_units"
        : (item.matchedMissionaryResponsibilities?.length || 0) > 0
          ? permissions.highCouncilMissionaryScope || "all_units"
          : permissions.highCouncilMissionaryScope || "assigned_unit";
    try {
      const ok = await persistPermissionsPatch({
        accessMode: "restrito",
        modules: permissions.modules,
        unitFullAccess: nextScope === "all_units" ? true : permissions.unitFullAccess,
        highCouncilUnitScope: nextScope,
        highCouncilMissionaryScope: nextMissionaryScope,
      });
      if (!ok) return;
      updateAccountPermissions(account.id, {
        accessMode: "restrito",
        modules: permissions.modules,
        unitFullAccess: nextScope === "all_units" ? true : permissions.unitFullAccess,
        highCouncilUnitScope: nextScope,
        highCouncilMissionaryScope: nextMissionaryScope,
      });
      toast.success(
        nextScope === "all_units"
          ? `${account.memberName} agora possui acesso a todas as unidades da Estaca.`
          : `${account.memberName} agora acessa somente a unidade designada.`
      );
    } catch {
      toast.error("Não foi possível atualizar o escopo de unidades do Sumo Conselheiro.");
    }
  };

  const handleHighCouncilMissionaryScopeChange = async (nextScope: HighCouncilUnitsScope) => {
    if (isInactiveAccount) {
      toast.warning("Conta inativa. Reative o acesso em Editar usuário para alterar permissões.");
      return;
    }
    try {
      const ok = await persistPermissionsPatch({
        accessMode: "restrito",
        modules: permissions.modules,
        unitFullAccess: permissions.unitFullAccess,
        highCouncilUnitScope: permissions.highCouncilUnitScope || "assigned_unit",
        highCouncilMissionaryScope: nextScope,
      });
      if (!ok) return;
      updateAccountPermissions(account.id, {
        accessMode: "restrito",
        modules: permissions.modules,
        unitFullAccess: permissions.unitFullAccess,
        highCouncilUnitScope: permissions.highCouncilUnitScope || "assigned_unit",
        highCouncilMissionaryScope: nextScope,
      });
      toast.success(
        nextScope === "all_units"
          ? `Coordenação Missionária de todas as alas liberada para ${account.memberName}.`
          : `Coordenação Missionária de ${account.memberName} restrita à unidade designada.`
      );
    } catch {
      toast.error("Não foi possível atualizar o escopo da Coordenação Missionária.");
    }
  };

  const handleResetDefaults = async () => {
    if (isInactiveAccount) return;
    const defaults = buildDefaultPermissionsForAccount(account);
    if (isCurrentUserAccount && defaults.accessMode !== "geral") {
      toast.warning(
        "Não é possível restaurar para modo restrito a conta atualmente conectada."
      );
      return;
    }
    try {
      const ok = await persistPermissionsPatch({
        accessMode: defaults.accessMode,
        modules: defaults.modules,
        unitFullAccess: defaults.unitFullAccess,
        unitAccessScope: defaults.unitAccessScope,
        highCouncilUnitScope: defaults.highCouncilUnitScope,
        highCouncilMissionaryScope: defaults.highCouncilMissionaryScope,
      });
      if (!ok) return;
      updateAccountPermissions(account.id, defaults);
      toast.success(`Permissões padrão restauradas para ${account.memberName}.`);
    } catch {
      toast.error("Erro ao restaurar permissões padrão.");
    }
  };

  const conselhoKey = `${account.id}::conselho`;
  const gestaoKey = `${account.id}::gestao`;
  const memberButtonId = `member-toggle-${account.id}`;
  const memberPanelId = `member-panel-${account.id}`;

  return (
    <div
      id={`member-permission-${account.id}`}
      className="t-acc rounded-2xl border border-outline-variant/30 bg-surface-container-lowest overflow-hidden"
      data-open={isExpanded ? "true" : "false"}
    >
      {/* Cabeçalho resumo clicável do usuário (dropdown colapsável) */}
      <h4 className="m-0">
        <button
          id={memberButtonId}
          type="button"
          onClick={onToggleExpand}
          aria-expanded={isExpanded}
          aria-controls={memberPanelId}
          className="w-full min-h-[56px] px-3.5 py-3 sm:px-4 sm:py-3.5 flex items-center justify-between gap-3 text-left hover:bg-surface-container-low/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40 transition-colors cursor-pointer"
        >
          <span className="min-w-0 flex-1 space-y-1.5">
            <span className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <span className="font-bold text-on-surface text-sm sm:text-base">
                {account.memberName}
              </span>
              <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant">
                {account.username}
              </span>
              {account.status === "active" ? (
                <StatusChip size="sm" variant="success" label="Ativa" />
              ) : account.status === "pending" ? (
                <StatusChip size="sm" variant="warning" label="Convite pendente" />
              ) : (
                <StatusChip size="sm" variant="neutral" label="Inativa" />
              )}
              {isCurrentUserAccount && (
                <StatusChip size="sm" variant="info" label="Sua conta atual" />
              )}
            </span>

            <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-on-surface-variant">
              <span className="font-semibold text-on-surface">
                {account.callingTitle}
              </span>
              {item.isUnitLeader ? (
                <>
                  <StatusChip
                    size="sm"
                    variant="info"
                    label={
                      isMissionaryOnlyUnit
                        ? "Só Coord. Missionária"
                        : "Restrito à unidade"
                    }
                  />
                  {item.assignedUnitLabel && (
                    <span className="text-on-surface-variant">
                      {item.assignedUnitLabel}
                    </span>
                  )}
                </>
              ) : isGeral ? (
                <StatusChip size="sm" variant="success" label="Acesso Geral" />
              ) : (
                <StatusChip size="sm" variant="info" label="Restrito" />
              )}
              {item.isHighCouncil && sumoDetails && (
                <>
                  <span className="px-2 py-0.5 rounded-md font-semibold bg-info-container text-on-info-container">
                    {sumoDetails.responsibleUnitName}
                  </span>
                  {!isGeral && permissions.highCouncilUnitScope === "all_units" ? (
                    <span className="font-medium text-on-surface-variant">
                      Todas as alas
                    </span>
                  ) : (
                    !isGeral &&
                    permissions.highCouncilMissionaryScope === "all_units" && (
                      <span className="font-medium text-on-surface-variant">
                        Missão: todas as alas
                      </span>
                    )
                  )}
                </>
              )}
            </span>
          </span>

          <span className="t-acc-chevron text-on-surface-variant shrink-0" aria-hidden="true">
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M4 6.5L8 10.5L12 6.5" />
            </svg>
          </span>
        </button>
      </h4>

      {/* Painel expansível com detalhes e configurações de permissão */}
      <div
        id={memberPanelId}
        role="region"
        aria-labelledby={memberButtonId}
        className="t-acc-panel"
        aria-hidden={!isExpanded}
      >
        <div className="t-acc-panel-inner">
          <div className="border-t border-outline-variant/20 bg-surface p-3.5 sm:p-4 space-y-3.5">
            {/* Contexto do chamado e detalhes do Sumo Conselho */}
            {(item.isStakePresidencyOrSecretary ||
              (item.isUnitLeader && item.assignedUnitLabel) ||
              (item.isHighCouncil && sumoDetails)) && (
              <div className="space-y-2">
                {item.isStakePresidencyOrSecretary && (
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-on-success-container">
                    <MaterialSymbol name="verified_user" size={14} />
                    <span>
                      Acesso completo no aplicativo (Presidência / Secretariado)
                    </span>
                  </div>
                )}
                {item.isUnitLeader && item.assignedUnitLabel && (
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-management">
                    <MaterialSymbol name="apartment" size={14} />
                    <span>Acesso integral à base: {item.assignedUnitLabel}</span>
                  </div>
                )}

                {/* Abaixo do nome do membro do Sumo: Ala responsável, VA, RT e Mordomias */}
                {item.isHighCouncil && sumoDetails && (
                  <div
                    id={`sumo-details-${account.id}`}
                    className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-on-surface-variant">
                        Ala responsável:
                      </span>
                      <span className="px-2 py-0.5 rounded-md font-semibold bg-management/10 text-management border border-management/20">
                        {sumoDetails.responsibleUnitName}
                      </span>
                      <span className="text-xs text-on-surface-variant">
                        ({sumoDetails.assignmentTypeLabel})
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-on-surface-variant">VA:</span>
                      {sumoDetails.vaList.length > 0 ? (
                        sumoDetails.vaList.map((va) => (
                          <span
                            key={va}
                            className="px-2 py-0.5 rounded-md font-semibold bg-surface-container-low text-on-surface border border-outline-variant/25"
                          >
                            {va}
                          </span>
                        ))
                      ) : (
                        <span className="text-on-surface-variant">Nenhum</span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-on-surface-variant">RT:</span>
                      {sumoDetails.rtList.length > 0 ? (
                        sumoDetails.rtList.map((rt) => (
                          <span
                            key={rt}
                            className="px-2 py-0.5 rounded-md font-semibold bg-surface-container-low text-on-surface border border-outline-variant/25"
                          >
                            {rt}
                          </span>
                        ))
                      ) : (
                        <span className="text-on-surface-variant">Nenhum</span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-on-surface-variant">
                        Mordomias:
                      </span>
                      {sumoDetails.stewardships.length > 0 ? (
                        sumoDetails.stewardships.map((m) => (
                          <span
                            key={m}
                            className="px-2 py-0.5 rounded-md font-medium bg-surface-container-low text-on-surface border border-outline-variant/25"
                          >
                            {m}
                          </span>
                        ))
                      ) : (
                        <span className="text-on-surface-variant">Nenhuma</span>
                      )}
                    </div>

                    {(isGeral || permissions.highCouncilUnitScope === "all_units") ? (
                      <div className="sm:col-span-2 flex items-center gap-1.5 text-xs font-semibold text-on-success-container">
                        <MaterialSymbol name="public" size={14} />
                        <span>
                          Base de todas as unidades da Estaca: acesso completo liberado
                        </span>
                      </div>
                    ) : (
                      <div className="sm:col-span-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-management">
                        {item.assignedUnitLabel && (
                          <span className="inline-flex items-center gap-1.5">
                            <MaterialSymbol name="verified" size={14} />
                            <span>
                              Base da unidade designada ({item.assignedUnitLabel}): acesso completo garantido
                            </span>
                          </span>
                        )}
                        {permissions.highCouncilMissionaryScope === "all_units" && (
                          <span className="inline-flex items-center gap-1 text-on-info-container">
                            <MaterialSymbol name="public" size={14} />
                            <span>Coordenação Missionária: todas as unidades</span>
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Seletor Geral vs Restrito (somente para perfis da Estaca; contas de unidade têm acesso restrito à própria unidade) */}
            {!item.isUnitLeader && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-outline-variant/15">
                <span className="text-xs font-bold text-on-surface">
                  Modo de acesso
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <div
                    className="inline-flex rounded-xl bg-surface-container-low p-1 border border-outline-variant/30"
                    role="group"
                    aria-label={`Tipo de acesso para ${account.memberName}`}
                  >
                    <button
                      type="button"
                      id={`btn-mode-geral-${account.id}`}
                      disabled={isInactiveAccount}
                      onClick={() => handleModeChange("geral")}
                      aria-pressed={isGeral}
                      className={`min-h-[44px] px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                        isGeral
                          ? "bg-success text-on-success shadow-xs"
                          : "text-on-surface-variant hover:text-on-surface"
                      }`}
                    >
                      Geral
                    </button>
                    <button
                      type="button"
                      id={`btn-mode-restrito-${account.id}`}
                      disabled={isInactiveAccount || isCurrentUserAccount}
                      onClick={() => handleModeChange("restrito")}
                      aria-pressed={!isGeral}
                      title={
                        isCurrentUserAccount
                          ? "Não é possível restringir sua conta conectada"
                          : undefined
                      }
                      className={`min-h-[44px] px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                        !isGeral
                          ? "bg-management text-on-management shadow-xs"
                          : "text-on-surface-variant hover:text-on-surface"
                      }`}
                    >
                      Restrito
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {permissions.updatedAt && (
                      <span className="text-xs text-on-success-container font-medium">
                        Configuração salva
                      </span>
                    )}
                    {permissions.updatedAt && !isInactiveAccount && !isCurrentUserAccount && (
                      <button
                        type="button"
                        onClick={handleResetDefaults}
                        className="text-xs font-semibold text-management hover:underline min-h-[44px] px-2 cursor-pointer"
                      >
                        Restaurar padrão
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Regras detalhadas conforme perfil */}
            {isInactiveAccount && (
        <div className="rounded-xl bg-neutral-container border border-neutral-border px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-on-neutral-container">
          <span>
            <strong>Conta inativa:</strong> reative o acesso em Editar usuário para alterar permissões.
          </span>
          <Link
            href={`/estaca/gestao/contas/editar?accountId=${account.id}`}
            className="font-semibold text-primary hover:underline inline-flex items-center min-h-[44px]"
          >
            Ir para Editar usuário
          </Link>
        </div>
      )}

      {item.isUnitLeader ? (
        <div className="space-y-3">
          <div
            id={`unit-restricted-info-${account.id}`}
            className="rounded-xl bg-info-container border border-info-border/70 px-3.5 py-2.5 flex items-center gap-2 text-xs text-on-info-container"
          >
            <MaterialSymbol name="lock_person" size={18} className="text-on-info-container shrink-0" />
            <span>
              {isMissionaryOnlyUnit ? (
                <>
                  <strong>Acesso exclusivo à Coordenação Missionária ({item.assignedUnitLabel}):</strong> este membro visualiza apenas a Coordenação Missionária Guiada, histórico individual (somente leitura) e Perfil da Unidade (somente leitura), sem acesso às demais áreas do sistema.
                </>
              ) : (
                <>
                  <strong>Acesso restrito à unidade designada ({item.assignedUnitLabel}):</strong> usuários com chamado na ala/ramo possuem acesso completo apenas à sua unidade e não recebem acesso geral da Estaca.
                </>
              )}
            </span>
          </div>

          <div
            className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
            role="radiogroup"
            aria-label={`Escopo na unidade para ${account.memberName}`}
          >
            {UNIT_ACCESS_SCOPE_OPTIONS.map((opt) => {
              const selected =
                (isMissionaryOnlyUnit ? "missionary_coordination" : "full") === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  id={`btn-unit-scope-${opt.value}-${account.id}`}
                  disabled={isInactiveAccount}
                  onClick={() => handleUnitScopeChange(opt.value)}
                  className={cn(
                    "text-left p-3 rounded-xl border transition-all min-h-[44px] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-start gap-2.5",
                    selected
                      ? "border-primary bg-primary/8 text-on-surface shadow-xs"
                      : "border-outline-variant/40 bg-surface-container-low text-on-surface hover:bg-surface-container"
                  )}
                >
                  <span
                    className={cn(
                      "mt-0.5 w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0",
                      selected ? "border-primary" : "border-outline"
                    )}
                  >
                    {selected && <span className="w-2 h-2 rounded-full bg-primary" />}
                  </span>
                  <span className="min-w-0 flex-1 space-y-0.5">
                    <span className="block text-xs font-bold leading-snug">{opt.label}</span>
                    <span className="block text-xs text-on-surface-variant leading-snug">
                      {opt.description}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : isGeral ? (
        <div className="rounded-xl bg-success-container border border-success-border px-3.5 py-2.5 flex items-center gap-2 text-xs text-on-success-container">
          <MaterialSymbol name="check_circle" size={18} className="text-on-success-container shrink-0" />
          <span>
            <strong>Acesso Geral selecionado:</strong> este líder pode visualizar e alterar tudo no aplicativo sem restrições por módulo.
          </span>
        </div>
      ) : (
        <div className="space-y-3 pt-1">
          {item.isHighCouncil && (
            <div className="rounded-xl border border-outline-variant/30 bg-surface-container-low/60 p-3.5 space-y-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <span className="w-7 h-7 rounded-full bg-info-container text-on-info-container flex items-center justify-center shrink-0">
                    <MaterialSymbol name="apartment" size={16} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-on-surface">
                      Acesso às alas/unidades da Estaca
                    </p>
                    <p className="text-xs text-on-surface-variant">
                      Escolha se este Sumo Conselheiro acessa apenas a unidade designada ou todas as alas e ramos.
                    </p>
                  </div>
                </div>
                <div
                  className="grid grid-cols-1 sm:grid-cols-2 gap-2"
                  role="radiogroup"
                  aria-label={`Escopo de unidades da Estaca para ${account.memberName}`}
                >
                  {HIGH_COUNCIL_UNIT_SCOPE_OPTIONS.map((opt) => {
                    const selected =
                      (permissions.highCouncilUnitScope || "assigned_unit") === opt.value;
                    const displayLabel =
                      opt.value === "assigned_unit" && item.assignedUnitLabel
                        ? `Somente ${item.assignedUnitLabel}`
                        : opt.label;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        id={`btn-hc-unit-scope-${opt.value}-${account.id}`}
                        disabled={isInactiveAccount}
                        onClick={() => handleHighCouncilUnitScopeChange(opt.value)}
                        className={cn(
                          "text-left p-3 rounded-xl border transition-all min-h-[44px] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-start gap-2.5",
                          selected
                            ? "border-primary bg-primary/8 text-on-surface shadow-xs"
                            : "border-outline-variant/40 bg-surface text-on-surface hover:bg-surface-container"
                        )}
                      >
                        <span
                          className={cn(
                            "mt-0.5 w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0",
                            selected ? "border-primary" : "border-outline"
                          )}
                        >
                          {selected && <span className="w-2 h-2 rounded-full bg-primary" />}
                        </span>
                        <span className="min-w-0 flex-1 space-y-0.5">
                          <span className="block text-xs font-bold leading-snug">
                            {displayLabel}
                          </span>
                          <span className="block text-xs text-on-surface-variant leading-snug">
                            {opt.description}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-3 border-t border-outline-variant/25 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-7 h-7 rounded-full bg-info-container text-on-info-container flex items-center justify-center shrink-0">
                      <MaterialSymbol name="campaign" size={16} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-on-surface">
                        Coordenação Missionária
                      </p>
                      {(item.matchedMissionaryResponsibilities?.length || 0) > 0 && (
                        <p className="text-xs text-on-surface-variant">
                          Designações missionárias:{" "}
                          <strong className="text-on-surface">
                            {item.matchedMissionaryResponsibilities!.join(", ")}
                          </strong>
                        </p>
                      )}
                    </div>
                  </div>
                  {(item.matchedMissionaryResponsibilities?.length || 0) > 0 && (
                    <StatusChip
                      label="Automático pela designação"
                      variant="info"
                    />
                  )}
                </div>

                {permissions.highCouncilUnitScope === "all_units" ? (
                  <div className="rounded-xl bg-info-container border border-info-border px-3 py-2.5 text-xs text-on-info-container flex items-center gap-2">
                    <MaterialSymbol name="public" size={16} className="shrink-0" />
                    <span>
                      Todas as alas e ramos já estão liberados na Coordenação Missionária porque o acesso completo às unidades está ativo.
                    </span>
                  </div>
                ) : (
                  <div
                    className="grid grid-cols-1 sm:grid-cols-2 gap-2"
                    role="radiogroup"
                    aria-label={`Escopo da Coordenação Missionária para ${account.memberName}`}
                  >
                    {HIGH_COUNCIL_MISSIONARY_SCOPE_OPTIONS.map((opt) => {
                      const selected =
                        (permissions.highCouncilMissionaryScope || "assigned_unit") ===
                        opt.value;
                      const displayLabel =
                        opt.value === "assigned_unit" && item.assignedUnitLabel
                          ? `Somente ${item.assignedUnitLabel}`
                          : opt.label;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          id={`btn-hc-missionary-scope-${opt.value}-${account.id}`}
                          disabled={isInactiveAccount}
                          onClick={() => handleHighCouncilMissionaryScopeChange(opt.value)}
                          className={cn(
                            "text-left p-3 rounded-xl border transition-all min-h-[44px] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-start gap-2.5",
                            selected
                              ? "border-primary bg-primary/8 text-on-surface shadow-xs"
                              : "border-outline-variant/40 bg-surface text-on-surface hover:bg-surface-container"
                          )}
                        >
                          <span
                            className={cn(
                              "mt-0.5 w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0",
                              selected ? "border-primary" : "border-outline"
                            )}
                          >
                            {selected && <span className="w-2 h-2 rounded-full bg-primary" />}
                          </span>
                          <span className="min-w-0 flex-1 space-y-0.5">
                            <span className="block text-xs font-bold leading-snug">
                              {displayLabel}
                            </span>
                            <span className="block text-xs text-on-surface-variant leading-snug">
                              {opt.description}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          <ModulePermissionDropdown
            accountId={account.id}
            moduleKey="conselho"
            moduleTitle="Conselho"
            moduleIcon="groups"
            cards={CONSELHO_MODULE_CARDS}
            currentLevels={permissions.modules.conselho}
            isOpen={openDropdowns.has(conselhoKey)}
            disabled={isInactiveAccount}
            onToggle={() => onToggleDropdown(conselhoKey)}
            onCardLevelChange={(cardId, level) =>
              handleCardLevelChange("conselho", cardId, level)
            }
            onApplyAll={(level) => handleApplyModuleAll("conselho", level)}
          />

          <ModulePermissionDropdown
            accountId={account.id}
            moduleKey="gestao"
            moduleTitle="Gestão"
            moduleIcon="admin_panel_settings"
            cards={GESTAO_MODULE_CARDS}
            currentLevels={permissions.modules.gestao}
            isOpen={openDropdowns.has(gestaoKey)}
            disabled={isInactiveAccount}
            protectAccountsCard={isCurrentUserAccount}
            onToggle={() => onToggleDropdown(gestaoKey)}
            onCardLevelChange={(cardId, level) =>
              handleCardLevelChange("gestao", cardId, level)
            }
            onApplyAll={(level) => handleApplyModuleAll("gestao", level)}
          />
        </div>
      )}
          </div>
        </div>
      </div>
    </div>
  );
}

function CallingGroupAccordion({
  group,
  currentAccountId,
  isExpanded,
  onToggleExpand,
  expandedMembers,
  onToggleMember,
  openDropdowns,
  onToggleDropdown,
}: {
  group: CallingPermissionGroup;
  currentAccountId: string | null;
  isExpanded: boolean;
  onToggleExpand: () => void;
  expandedMembers: Set<string>;
  onToggleMember: (accountId: string) => void;
  openDropdowns: Set<string>;
  onToggleDropdown: (key: string) => void;
}) {
  const panelId = `${group.id}-panel`;

  return (
    <Card
      id={group.id}
      className="t-acc border border-outline-variant/30 bg-surface-container-lowest overflow-hidden"
      data-open={isExpanded ? "true" : "false"}
    >
      <h3 className="m-0">
        <button
          type="button"
          onClick={onToggleExpand}
          aria-expanded={isExpanded}
          aria-controls={panelId}
          className="w-full min-h-[48px] p-4 sm:p-5 flex items-center justify-between gap-3 text-left hover:bg-surface-container-low/60 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-management/10 text-management flex items-center justify-center shrink-0">
              <MaterialSymbol name={group.icon} size={20} />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-on-surface text-base">
                  {group.title}
                </span>
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-surface-container-low text-on-surface-variant border border-outline-variant/25">
                  {group.members.length}{" "}
                  {group.members.length === 1 ? "usuário" : "usuários"}
                </span>
              </div>
              <p className="text-xs text-on-surface-variant mt-0.5 font-normal">
                {group.subtitle}
              </p>
            </div>
          </div>

          <span className="t-acc-chevron text-on-surface-variant shrink-0" aria-hidden="true">
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M4 6.5L8 10.5L12 6.5" />
            </svg>
          </span>
        </button>
      </h3>

      <div id={panelId} className="t-acc-panel" aria-hidden={!isExpanded}>
        <div className="t-acc-panel-inner">
          <div className="border-t border-outline-variant/20 bg-surface-container-low/30 p-3 sm:p-4 space-y-3">
            {group.members.length === 0 ? (
              <div className="p-4 text-center rounded-xl border border-dashed border-outline-variant/40 bg-surface text-xs sm:text-sm text-on-surface-variant space-y-2">
                <p>Nenhum usuário cadastrado neste chamado até o momento.</p>
                <Link
                  href="/estaca/gestao/contas/novo"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-management hover:underline min-h-[44px] px-2"
                >
                  <MaterialSymbol name="person_add" size={16} />
                  <span>Cadastrar novo usuário</span>
                </Link>
              </div>
            ) : (
              group.members.map((item) => (
                <MemberPermissionRow
                  key={item.account.id}
                  item={item}
                  currentAccountId={currentAccountId}
                  isExpanded={expandedMembers.has(item.account.id)}
                  onToggleExpand={() => onToggleMember(item.account.id)}
                  openDropdowns={openDropdowns}
                  onToggleDropdown={onToggleDropdown}
                />
              ))
            )}
          </div>
        </div>
      </div>
    </Card>
  );
}

export default function PermissoesUsuariosPage() {
  const { user } = useSafeAuth();
  const { stake } = useStakeScope();
  const stakeId = stake?.id || CONTAGEM_STAKE_ID;
  const dbTick = useDbSubscribe();

  const [scopeTab, setScopeTab] = useState<"estaca" | "unidades">("estaca");
  const [searchQuery, setSearchQuery] = useState("");
  const tabsRef = useRef<HTMLDivElement>(null);
  const pillRef = useSlidingIndicator(scopeTab, tabsRef);
  const [tabsMounted, setTabsMounted] = useState(false);

  useEffect(() => {
    setTabsMounted(true);
  }, []);

  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(
    () => new Set(["calling_presidencia_estaca", "calling_sumo_conselho"])
  );
  const [expandedMembers, setExpandedMembers] = useState<Set<string>>(() => new Set());
  const [openDropdowns, setOpenDropdowns] = useState<Set<string>>(() => new Set());

  const { stakeGroups, unitGroups } = useMemo(() => {
    void dbTick;
    return listPermissionCallingGroups(stakeId);
  }, [stakeId, dbTick]);

  const currentAccountId = useMemo(() => {
    void dbTick;
    return resolveUserAccountForSession(user, stakeId)?.id || null;
  }, [user, stakeId, dbTick]);

  const filterGroups = (groups: CallingPermissionGroup[]) => {
    const q = searchQuery.trim();
    if (!q) return groups;
    return groups
      .map((g) => ({
        ...g,
        members: g.members.filter(
          (m) =>
            matchesNormalizedSearch(m.account.memberName, q) ||
            matchesNormalizedSearch(m.account.username, q) ||
            matchesNormalizedSearch(m.account.callingTitle, q) ||
            matchesNormalizedSearch(g.title, q)
        ),
      }))
      .filter((g) => g.members.length > 0);
  };

  const visibleStakeGroups = useMemo(
    () => filterGroups(stakeGroups),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [stakeGroups, searchQuery]
  );

  const visibleUnitGroups = useMemo(
    () => filterGroups(unitGroups),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [unitGroups, searchQuery]
  );

  const toggleGroup = (groupId: string) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  };

  const toggleMember = (accountId: string) => {
    setExpandedMembers((prev) => {
      const next = new Set(prev);
      if (next.has(accountId)) next.delete(accountId);
      else next.add(accountId);
      return next;
    });
  };

  const toggleDropdown = (key: string) => {
    setOpenDropdowns((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const totalStakeUsers = stakeGroups.reduce((acc, g) => acc + g.members.length, 0);
  const totalUnitUsers = unitGroups.reduce((acc, g) => acc + g.members.length, 0);

  return (
    <GestaoModuleGuard
      cardId="gerenciamento_contas"
      requiredLevel="edit"
      backHref="/estaca/gestao/contas"
    >
      <div className="flex flex-col pb-8 gap-5 w-full max-w-5xl mx-auto">
        <div className="space-y-3 pt-1">
          <BackButton href="/estaca/gestao/contas" />
          <h1
            className="text-2xl sm:text-3xl font-bold tracking-tight text-on-surface"
            id="title-permissoes-usuarios"
          >
            Permissões de usuários
          </h1>
          <p className="text-sm sm:text-base text-on-surface-variant leading-relaxed">
            Configure o acesso por chamado e membro para a Estaca e Unidades, escolhendo entre acesso Geral ou Restrito aos cards de Conselho e Gestão.
          </p>
        </div>

        <InsightCard
          intent="info"
          icon="admin_panel_settings"
          title="Controle de acesso ativo no sistema"
          description="As permissões definidas aqui regulam os menus visíveis, o acesso ao módulo Gestão, o filtro de unidades em Indicadores e os botões de edição no Conselho. Contas de unidade permanecem sempre restritas à sua própria ala ou ramo."
        />

        {/* Barra com Abas + Busca */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* Abas Estaca vs Unidades com pílula deslizante */}
          <div
            ref={tabsRef}
            role="tablist"
            aria-label="Escopo das permissões"
            className="relative inline-flex items-center gap-1 p-1 rounded-2xl bg-surface-container border border-outline-variant/40 self-start"
          >
            <span
              ref={pillRef}
              aria-hidden="true"
              className={cn(
                "t-tabs-pill pointer-events-none absolute top-0 left-0 z-0 rounded-xl bg-management shadow-xs",
                !tabsMounted && "opacity-0"
              )}
            />
            <button
              type="button"
              role="tab"
              aria-selected={scopeTab === "estaca"}
              aria-controls="section-permissoes-estaca"
              data-tab-active={scopeTab === "estaca" ? "true" : "false"}
              id="tab-permissoes-estaca"
              onClick={() => setScopeTab("estaca")}
              className={cn(
                "relative z-10 min-h-[44px] px-4 py-2 rounded-xl text-sm font-bold transition-colors cursor-pointer flex items-center gap-2",
                scopeTab === "estaca"
                  ? cn("text-on-management", !tabsMounted && "bg-management")
                  : "text-on-surface-variant hover:text-on-surface"
              )}
            >
              <MaterialSymbol name="domain" size={18} />
              <span>Estaca ({totalStakeUsers})</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={scopeTab === "unidades"}
              aria-controls="section-permissoes-unidades"
              data-tab-active={scopeTab === "unidades" ? "true" : "false"}
              id="tab-permissoes-unidades"
              onClick={() => setScopeTab("unidades")}
              className={cn(
                "relative z-10 min-h-[44px] px-4 py-2 rounded-xl text-sm font-bold transition-colors cursor-pointer flex items-center gap-2",
                scopeTab === "unidades"
                  ? cn("text-on-management", !tabsMounted && "bg-management")
                  : "text-on-surface-variant hover:text-on-surface"
              )}
            >
              <MaterialSymbol name="apartment" size={18} />
              <span>Unidades ({totalUnitUsers})</span>
            </button>
          </div>

          <div className="w-full sm:max-w-xs">
            <Input
              id="search-permissions"
              type="search"
              placeholder="Buscar por nome, usuário ou unidade..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              iconLeft={
                <MaterialSymbol name="search" size={18} className="text-on-surface-variant" />
              }
            />
          </div>
        </div>

        {/* Conteúdo por Chamado */}
        {scopeTab === "estaca" ? (
          <section
            role="tabpanel"
            aria-labelledby="tab-permissoes-estaca"
            className="space-y-3"
            id="section-permissoes-estaca"
          >
            {visibleStakeGroups.length === 0 ? (
              <Card className="p-6 text-center border border-dashed border-outline-variant/40 rounded-2xl bg-surface-container-lowest">
                <p className="text-sm text-on-surface-variant">
                  Nenhum usuário da Estaca encontrado para &ldquo;{searchQuery}&rdquo;.
                </p>
              </Card>
            ) : (
              visibleStakeGroups.map((group) => (
                <CallingGroupAccordion
                  key={group.id}
                  group={group}
                  currentAccountId={currentAccountId}
                  isExpanded={Boolean(searchQuery.trim()) || expandedGroups.has(group.id)}
                  onToggleExpand={() => toggleGroup(group.id)}
                  expandedMembers={expandedMembers}
                  onToggleMember={toggleMember}
                  openDropdowns={openDropdowns}
                  onToggleDropdown={toggleDropdown}
                />
              ))
            )}
          </section>
        ) : (
          <section
            role="tabpanel"
            aria-labelledby="tab-permissoes-unidades"
            className="space-y-3"
            id="section-permissoes-unidades"
          >
            <InsightCard
              intent="info"
              icon="apartment"
              title="Acesso automático por unidade"
              description="Contas de Bispado, Presidência do Ramo e Secretários possuem acesso completo apenas à própria unidade e são exibidas aqui somente para consulta."
            />
            {visibleUnitGroups.length === 0 ? (
              <Card className="p-6 text-center border border-dashed border-outline-variant/40 rounded-2xl bg-surface-container-lowest">
                <p className="text-sm text-on-surface-variant">
                  Nenhum usuário de unidade encontrado para &ldquo;{searchQuery}&rdquo;.
                </p>
              </Card>
            ) : (
              visibleUnitGroups.map((group) => (
                <CallingGroupAccordion
                  key={group.id}
                  group={group}
                  currentAccountId={currentAccountId}
                  isExpanded={Boolean(searchQuery.trim()) || expandedGroups.has(group.id)}
                  onToggleExpand={() => toggleGroup(group.id)}
                  expandedMembers={expandedMembers}
                  onToggleMember={toggleMember}
                  openDropdowns={openDropdowns}
                  onToggleDropdown={toggleDropdown}
                />
              ))
            )}
          </section>
        )}
      </div>
    </GestaoModuleGuard>
  );
}
