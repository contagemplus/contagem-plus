"use client";
import { resolveMemberAttendanceGroup } from '@/lib/utils';
import { MaterialSymbol, WardIcon } from '@/components/design-system';
import { useAuth } from "@/components/auth-provider";
import { db } from "@/lib/storage";
import {
  buildAttendanceDraftKey,
  clearAttendanceDraft,
  loadAttendanceDraft,
  purgeExpiredAttendanceDrafts,
  saveAttendanceDraft,
} from "@/lib/storage/attendance-draft";
import { useDbSubscribe } from "@/lib/hooks/useDbSubscribe";
import { useAsyncAction } from "@/lib/hooks/useAsyncAction";
import { useEffect, useState, useMemo, useRef, useCallback, useDeferredValue } from "react";
import { PrimaryButton, AppDialog, IconButton, RouteLoadingView, TextButton, Input, Select, StatusChip, TextSwap } from "@/components/design-system";
import {
  getUnitConferenceForDate,
  getUnitConferenceLabel,
} from "@/lib/services/unit-conferences";

import { useRouter, useParams, useSearchParams } from "next/navigation";
import { format, parseISO, isFuture } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Member, AttendanceRecord, AttendanceSession } from "@/lib/types";
import { calculateMemberStatus } from "@/lib/analytics/member-status";
import { validateSave, SaveValidationResult } from "@/lib/attendance-save-flow";
import { calculateManualComparison, getPhysicalPresentCount, getTotalParticipationCount } from "@/lib/analytics/core";
import { AttendanceOverlapNotice } from "@/lib/analytics/consolidated-attendance";
import { sortMembersForCallList } from "@/lib/services/groups";
import { matchesNormalizedSearch } from "@/lib/utils/member-search";
import {
  evaluateNewFrequencyFlow,
  NewFrequencyAction,
} from "@/lib/attendance-new-flow";
import { validateRetroactivePermission } from "@/lib/services/retroactive-attendance";
import { isSupabaseBackendEnabled } from "@/lib/supabase/config";
import { AnimatePresence, motion } from "motion/react";
import { useLayoutControls } from "@/components/layout/layout-context";
import {
  parseLocalDate,
  formatLocalDate,
  isDateSunday,
  getPreviousSunday,
  getNearestAvailableSunday,
  getNextAvailableSundayFromToday,
} from "@/lib/attendance-utils";
import { cn, parseMemberBirthData, calculateAge, getAgeRangeFromAge, normalizarTelefoneBrasil, formatBrazilianPersonName } from "@/lib/utils";
import { toast } from "sonner";
import Link from "next/link";
import dynamic from "next/dynamic";
import { AttendanceMemberList } from '@/components/attendance/AttendanceMemberList';
import { AttendanceSummary } from '@/components/attendance/AttendanceSummary';

const VisitorForm = dynamic(
  () => import('@/components/attendance/VisitorForm').then(m => m.VisitorForm),
  { ssr: false }
);

const JustificationSheet = dynamic(
  () => import('@/components/attendance/JustificationSheet').then(m => m.JustificationSheet),
  { ssr: false }
);

const AttendanceDialogs = dynamic(
  () => import('@/components/attendance/AttendanceDialogs').then(m => m.AttendanceDialogs),
  { ssr: false }
);

function generateSessionId(unitId: string): string {
  return `s_${unitId}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function generateMemberId(): string {
  return `m_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

type PresenceFilterMode = 'all' | 'present' | 'absent';

const PRESENCE_FILTER_CONFIG: Record<
  PresenceFilterMode,
  {
    label: string;
    icon: string;
    filled?: boolean;
    ariaLabel: string;
    buttonClass: string;
  }
> = {
  all: {
    label: 'Todos',
    icon: 'groups',
    ariaLabel: 'Exibindo todos os membros. Toque para mostrar apenas presentes',
    buttonClass:
      'bg-neutral-container text-on-neutral-container border-outline-variant/60 hover:bg-surface-container-high',
  },
  present: {
    label: 'Presentes',
    icon: 'check_circle',
    filled: true,
    ariaLabel: 'Exibindo apenas membros marcados como presentes. Toque para mostrar ausentes',
    buttonClass:
      'bg-primary text-on-primary border-primary shadow-xs hover:bg-primary/90',
  },
  absent: {
    label: 'Ausentes',
    icon: 'radio_button_unchecked',
    ariaLabel: 'Exibindo apenas membros ainda não marcados. Toque para mostrar todos',
    buttonClass:
      'bg-warning-container text-on-warning-container border-warning/40 hover:bg-warning-container/80',
  },
};

export default function FrequenciaForm() {
  const { setFocusMode, showBottomNavInFocus, setShowBottomNavInFocus, registerNavigationGuard, unregisterNavigationGuard } =
    useLayoutControls();

  const [pendingNavigationTarget, setPendingNavigationTarget] = useState<string | null>(null);

  useEffect(() => {
    setFocusMode(true);
    setShowBottomNavInFocus(false);
    return () => {
      setFocusMode(false);
      setShowBottomNavInFocus(false);
    };
  }, [setFocusMode, setShowBottomNavInFocus]);

  const [showNotesSheet, setShowNotesSheet] = useState(false);
  const [notesSnapshot, setNotesSnapshot] = useState({
    justifyingAbsence: false,
    textoJustificativa: "",
    addingObservation: false,
    textoObservacao: ""
  });

  const openNotesSheet = () => {
    setNotesSnapshot({
      justifyingAbsence,
      textoJustificativa,
      addingObservation,
      textoObservacao
    });
    setShowNotesSheet(true);
  };

  const handleCancelNotes = () => {
    setJustifyingAbsence(notesSnapshot.justifyingAbsence);
    setTextoJustificativa(notesSnapshot.textoJustificativa);
    setAddingObservation(notesSnapshot.addingObservation);
    setTextoObservacao(notesSnapshot.textoObservacao);
    setJustificationError(false);
    setShowNotesSheet(false);
  };
  const [justifyingAbsence, setJustifyingAbsence] = useState(false);
  const [addingObservation, setAddingObservation] = useState(false);
  const [textoJustificativa, setTextoJustificativa] = useState("");
  const [textoObservacao, setTextoObservacao] = useState("");
  const [showConfirmJustify, setShowConfirmJustify] = useState(false);
  const [justificationError, setJustificationError] = useState(false);

  const [initialNotes, setInitialNotes] = useState({
    justifyingAbsence: false,
    addingObservation: false,
    textoJustificativa: "",
    textoObservacao: ""
  });

  const { user } = useAuth();
  const router = useRouter();
  const params = useParams();
  const searchParams = useSearchParams();

  const isEditing = params?.id !== "nova";
  const sessionId = isEditing ? (params?.id as string) : null;
  const isRetroactiveRequested = searchParams?.get("retroativo") === "true";
  const retroactiveToken = searchParams?.get("token") || "";
  const [retroactiveDeniedReason, setRetroactiveDeniedReason] = useState<string | null>(null);
  const [retroactivePermissionId, setRetroactivePermissionId] = useState<string | null>(null);
  const [isValidatingRetroactive, setIsValidatingRetroactive] = useState<boolean>(
    () => !isEditing && isRetroactiveRequested && isSupabaseBackendEnabled()
  );
  const lastSavedSessionIdRef = useRef<string | null>(null);
  const retroactiveConsumedRef = useRef(false);
  const isRetroactive = isRetroactiveRequested && !retroactiveDeniedReason;

  const [groupId, setGroupId] = useState<string | undefined>(undefined);
  const [date, setDate] = useState<string>("");
  const [visitors, setVisitors] = useState<number>(0);
  const [numericCount, setNumericCount] = useState<number>(0);
  const [onlineCount, setOnlineCount] = useState<number>(0);
  const [searchTerm, setSearchTerm] = useState("");
  const [presenceFilter, setPresenceFilter] = useState<PresenceFilterMode>('all');
  const [mainIsDirty, setMainIsDirty] = useState(false);

  const cyclePresenceFilter = useCallback(() => {
    setPresenceFilter((prev) =>
      prev === 'all' ? 'present' : prev === 'present' ? 'absent' : 'all'
    );
  }, []);
  
  const isNotesDirty = 
    justifyingAbsence !== initialNotes.justifyingAbsence ||
    addingObservation !== initialNotes.addingObservation ||
    textoJustificativa !== initialNotes.textoJustificativa ||
    textoObservacao !== initialNotes.textoObservacao;

  const isDirty = mainIsDirty || isNotesDirty;
  const draftBlockedRef = useRef(false);
  const restoredDraftKeyRef = useRef<string | null>(null);

  const setIsDirty = useCallback((value: boolean) => {
    if (value) {
      draftBlockedRef.current = false;
    }
    setMainIsDirty(value);
    if (!value) {
      setInitialNotes({
        justifyingAbsence,
        addingObservation,
        textoJustificativa,
        textoObservacao
      });
    }
  }, [justifyingAbsence, addingObservation, textoJustificativa, textoObservacao]);

  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);

  useEffect(() => {
    const guard = (href: string) => {
      if (!isDirty) return true;
      setPendingNavigationTarget(href);
      setShowLeaveConfirm(true);
      return false;
    };
    registerNavigationGuard(guard);
    
    return () => {
      unregisterNavigationGuard();
    };
  }, [isDirty, registerNavigationGuard, unregisterNavigationGuard]);
  const [showConfirmSave, setShowConfirmSave] = useState(false);
  const [invalidDayModal, setInvalidDayModal] = useState(false);
  const [futureDateModal, setFutureDateModal] = useState(false);
  const [initBlockAction, setInitBlockAction] =
    useState<NewFrequencyAction | null>(null);
  const [duplicateDateRedirect, setDuplicateDateRedirect] = useState<{
    id: string;
    date: string;
  } | null>(null);

  // Duplicate Date Validation on Change
  useEffect(() => {
    if (!isEditing && !initBlockAction && date && user?.unitId) {
      const existing = db.getSessionByDate(user.unitId, date, groupId);
      if (existing) {
        setDuplicateDateRedirect({ id: existing.id, date: date });
      }
    }
  }, [date, isEditing, initBlockAction, user?.unitId, groupId]);

  const unitId = user?.unitId;
  const dbTick = useDbSubscribe();
  const meetingName = useMemo(() => {
    void dbTick;
    if (!unitId) return "";
    if (groupId) {
      const group = db.getGroup(groupId);
      return group?.name || "";
    }
    const unit = db.getUnit(unitId);
    return unit?.name || "";
  }, [unitId, groupId, dbTick]);

  const unitConferenceForDate = useMemo(() => {
    void dbTick;
    if (!unitId || !date || groupId) return null;
    return getUnitConferenceForDate(unitId, date);
  }, [unitId, date, groupId, dbTick]);

  const unitConferenceLabel = useMemo(() => {
    void dbTick;
    const unit = unitId ? db.getUnit(unitId) : undefined;
    return getUnitConferenceLabel(unit?.name);
  }, [unitId, dbTick]);

  // Set up beforeunload listener
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty]);

  // Set up popstate listener to intercept native back button
  useEffect(() => {
    if (!isDirty) return;

    // Push a specific state so we can intercept the back button and distinguish it from overlay closes
    window.history.pushState({ page: 'attendance_edit' }, "", window.location.href);

    const handlePopState = (e: PopStateEvent) => {
      // If the user just pressed back to close a bottom sheet (which pops the sheet's state),
      // the new current state will be the one we pushed above.
      // In this case, we are just returning to the page, not leaving it.
      // Also, if e.state.sheet is defined, we are navigating between nested sheets.
      if (e.state && (e.state.page === 'attendance_edit' || e.state.sheet)) {
        return;
      }

      if (isDirty) {
        setShowLeaveConfirm(true);
        // Push the state again to stay on the page until confirmed
        window.history.pushState({ page: 'attendance_edit' }, "", window.location.href);
      }
    };

    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, [isDirty]);

  const handleBackNavigation = (e: React.MouseEvent) => {
    e.preventDefault();
    if (isDirty) {
      setShowLeaveConfirm(true);
    } else {
      router.back();
    }
  };

  // Modal states for adding quick member
  const [showAddModal, setShowAddModal] = useState(false);
  const [newMemberName, setNewMemberName] = useState("");
  const [newMemberGender, setNewMemberGender] = useState<"M" | "F">("M");
  const [newMemberBirth, setNewMemberBirth] = useState("");
  const [newMemberIsVisitor, setNewMemberIsVisitor] = useState(false);

  // Maps memberId -> present (boolean)
  const [attendanceMap, setAttendanceMap] = useState<Record<string, boolean>>(
    {},
  );
  const [activeMembers, setActiveMembers] = useState<Member[]>([]);
  const [allUnitMembers, setAllUnitMembers] = useState<Member[]>([]);
  const [error, setError] = useState("");
  const [saveValidation, setSaveValidation] =
    useState<SaveValidationResult | null>(null);
  const [pendingSummaryData, setPendingSummaryData] = useState<{
    presentes: number;
    membros: number;
    visitantes: number;
    online: number;
    diferenca: number;
    percentual: number;
    overlapNotice?: AttendanceOverlapNotice | null;
  } | null>(null);
  const [summaryData, setSummaryData] = useState<{
    presentes: number;
    membros: number;
    visitantes: number;
    online: number;
    diferenca: number;
    percentual: number;
    overlapNotice?: AttendanceOverlapNotice | null;
  } | null>(null);
  const [showVisitorPrompt, setShowVisitorPrompt] = useState(false);
  const [showVisitorForm, setShowVisitorForm] = useState(false);

  const [visitorFormData, setVisitorFormData] = useState({
    fullName: "",
    howMet: "",
    invitedBy: "",
    responsibleOrg: "Não definido",
  });

  const [visitorFormStep, setVisitorFormStep] = useState(1);
  const [visitorForms, setVisitorForms] = useState<Record<number, any>>({});
  const [visitorExitType, setVisitorExitType] = useState<
    "cancelar" | "salvar_parcial" | null
  >(null);

  const currentVisitorForm = visitorForms[visitorFormStep] || {
    fullName: "",
    howMet: "",
    howMetDetail: "",
    responsibleOrg: "Não definido",
  };

  const updateCurrentVisitor = (updates: any) => {
    setVisitorForms((prev) => {
      const current = prev[visitorFormStep] || {
        fullName: "",
        howMet: "",
        howMetDetail: "",
        responsibleOrg: "Não definido",
      };
      return {
        ...prev,
        [visitorFormStep]: { ...current, ...updates },
      };
    });
  };

  const [activePopover, setActivePopover] = useState<string | null>(null);
  // Refs para estabilizar callbacks
  const activeMembersRef = useRef(activeMembers);
  useEffect(() => { activeMembersRef.current = activeMembers; }, [activeMembers]);
  const attendanceMapRef = useRef(attendanceMap);
  useEffect(() => { attendanceMapRef.current = attendanceMap; }, [attendanceMap]);

  const [loading, setLoading] = useState(true);
  const [pendingPreviousModal, setPendingPreviousModal] = useState<{
    isOpen: boolean;
    prevDate: string;
  }>({ isOpen: false, prevDate: "" });

  const draftUnitId = user?.unitId;
  const draftKey = draftUnitId ? buildAttendanceDraftKey(draftUnitId, sessionId, groupId) : null;

  const latestDraftRef = useRef({
    date,
    visitors,
    numericCount,
    onlineCount,
    attendanceMap,
    justifyingAbsence,
    textoJustificativa,
    addingObservation,
    textoObservacao,
  });

  useEffect(() => {
    latestDraftRef.current = {
      date,
      visitors,
      numericCount,
      onlineCount,
      attendanceMap,
      justifyingAbsence,
      textoJustificativa,
      addingObservation,
      textoObservacao,
    };
  }, [
    date,
    visitors,
    numericCount,
    onlineCount,
    attendanceMap,
    justifyingAbsence,
    textoJustificativa,
    addingObservation,
    textoObservacao,
  ]);

  // Restaura rascunho local válido (<= 24h) após recarga ou queda de conexão
  useEffect(() => {
    if (loading || !draftKey) return;
    if (restoredDraftKeyRef.current === draftKey) return;
    restoredDraftKeyRef.current = draftKey;

    purgeExpiredAttendanceDrafts();
    const draft = loadAttendanceDraft(draftKey);
    if (!draft) return;

    if (!isEditing && !isRetroactiveRequested && draft.date) {
      setDate(draft.date);
    }
    setVisitors(draft.visitors);
    setNumericCount(draft.numericCount);
    setOnlineCount(draft.onlineCount);
    setAttendanceMap(draft.attendanceMap);
    setJustifyingAbsence(draft.justifyingAbsence);
    setTextoJustificativa(draft.textoJustificativa);
    setAddingObservation(draft.addingObservation);
    setTextoObservacao(draft.textoObservacao);
    draftBlockedRef.current = false;
    setMainIsDirty(true);

    toast("Rascunho local restaurado após recarga.", {
      icon: <MaterialSymbol name="history" className="w-5 h-5 text-primary" />,
    });
  }, [loading, draftKey, isEditing]);

  // Salva rascunho local automaticamente quando há alterações não salvas
  useEffect(() => {
    if (loading || !draftKey || !isDirty || draftBlockedRef.current) return;

    const timer = window.setTimeout(() => {
      if (!draftBlockedRef.current) {
        saveAttendanceDraft(draftKey, latestDraftRef.current);
      }
    }, 200);

    return () => window.clearTimeout(timer);
  }, [
    loading,
    draftKey,
    isDirty,
    date,
    visitors,
    numericCount,
    onlineCount,
    attendanceMap,
    justifyingAbsence,
    textoJustificativa,
    addingObservation,
    textoObservacao,
  ]);

  // Validação server-side da permissão retroativa quando backend Supabase está ativo
  useEffect(() => {
    if (isEditing || !isRetroactiveRequested || !isSupabaseBackendEnabled()) {
      setIsValidatingRetroactive(false);
      return;
    }
    if (!user?.unitId || retroactiveConsumedRef.current) {
      return;
    }

    let cancelled = false;
    const queryDate = searchParams?.get("date") || "";

    const validateOnServer = async () => {
      setIsValidatingRetroactive(true);
      try {
        const qs = new URLSearchParams();
        if (retroactiveToken) qs.set("token", retroactiveToken);
        qs.set("unitId", user.unitId!);
        if (queryDate) qs.set("date", queryDate);

        const res = await fetch(`/api/retroactive-permissions/validate?${qs.toString()}`, {
          method: "GET",
          cache: "no-store",
        });
        if (cancelled) return;

        const data = (await res.json().catch(() => ({}))) as {
          valid?: boolean;
          reason?: string;
          permission?: { id: string; targetSunday: string; unitId: string };
        };

        if (res.ok && data.valid && data.permission?.id) {
          setRetroactivePermissionId(data.permission.id);
          setRetroactiveDeniedReason(null);
          setInitBlockAction(null);
          setError("");
          setDate(queryDate || data.permission.targetSunday);
        } else {
          setRetroactivePermissionId(null);
          const msg =
            data.reason === "used"
              ? "Este link de lançamento retroativo já foi utilizado."
              : data.reason === "expired"
                ? "Este link de lançamento retroativo expirou (prazo de 48 horas encerrado)."
                : data.reason === "revoked"
                  ? "Este link de lançamento retroativo foi revogado pela liderança da Estaca."
                  : data.reason === "forbidden"
                    ? "Sua conta não possui permissão para registrar frequência nesta unidade."
                    : data.reason === "unit_mismatch" || data.reason === "date_mismatch"
                      ? "Este link retroativo não corresponde à unidade ou data informada."
                      : "Link retroativo inválido ou ausente. Solicite uma nova liberação à liderança da Estaca.";
          setRetroactiveDeniedReason(msg);
          setError(msg);
        }
      } catch {
        if (!cancelled) {
          const msg = "Não foi possível validar o link retroativo agora. Verifique sua conexão.";
          setRetroactivePermissionId(null);
          setRetroactiveDeniedReason(msg);
          setError(msg);
        }
      } finally {
        if (!cancelled) {
          setIsValidatingRetroactive(false);
        }
      }
    };

    void validateOnServer();
    return () => {
      cancelled = true;
    };
  }, [isEditing, isRetroactiveRequested, retroactiveToken, user?.unitId, searchParams]);

  // Persiste imediatamente em recarga/fechamento da aba
  useEffect(() => {
    if (!draftKey) return;
    const flushDraft = () => {
      if (isDirty && !draftBlockedRef.current) {
        saveAttendanceDraft(draftKey, latestDraftRef.current);
      }
    };
    window.addEventListener("pagehide", flushDraft);
    window.addEventListener("beforeunload", flushDraft);
    return () => {
      window.removeEventListener("pagehide", flushDraft);
      window.removeEventListener("beforeunload", flushDraft);
    };
  }, [draftKey, isDirty]);

  // Format date helper for UI labels (DD/MM/YYYY)
  const formatBrDate = (dateStr: string) => {
    if (!dateStr) return "";
    try {
      const d = parseLocalDate(dateStr);
      return format(d, "dd/MM/yyyy");
    } catch {
      return dateStr;
    }
  };

  useEffect(() => {
    if (!user?.unitId) return;

    const isMainExplicit =
      searchParams?.get("isMain") === "true" ||
      searchParams?.get("main") === "true" ||
      searchParams?.get("groupId") === "main";

    const rawGroupId = searchParams?.get("groupId");
    const queryGroupId = (!isMainExplicit && rawGroupId && rawGroupId !== "main") ? rawGroupId : undefined;
    const editingGroupId = isEditing && sessionId
      ? db.getSessionForUnit(sessionId, user.unitId)?.groupId
      : undefined;
    const effectiveGroupId = isEditing ? editingGroupId : queryGroupId;

    if (!isEditing && queryGroupId) {
      const requestedGroup = db.getGroup(queryGroupId);
      if (
        !requestedGroup
        || requestedGroup.responsibleUnitId !== user.unitId
        || requestedGroup.status !== 'active'
      ) {
        toast.error('Este grupo está encerrado ou não pertence à unidade.');
        router.replace('/unidade/frequencia');
        setLoading(false);
        return;
      }
    }

    // Load all unit members for search with call list priority
    setAllUnitMembers(sortMembersForCallList(db.getMembers(user.unitId), effectiveGroupId));

    const requestedRetro = searchParams?.get("retroativo") === "true";
    const reqToken = searchParams?.get("token");

    if (!isEditing) {
      const queryDate = searchParams?.get("date") || undefined;
      setGroupId(queryGroupId);
      let retroactiveAuthorized = false;

      if (requestedRetro && !retroactiveConsumedRef.current) {
        if (isSupabaseBackendEnabled()) {
          // A validação real é executada de forma assíncrona via /api/retroactive-permissions/validate
          retroactiveAuthorized = true;
        } else {
          const validation = validateRetroactivePermission(reqToken, {
            unitId: user.unitId,
            targetSunday: queryDate,
          });
          if (validation.valid) {
            retroactiveAuthorized = true;
            setRetroactivePermissionId(validation.permission?.id || null);
            setRetroactiveDeniedReason(null);
          } else {
            const reasonMessage =
              validation.reason === "used"
                ? "Este link de lançamento retroativo já foi utilizado."
                : validation.reason === "expired"
                  ? "Este link de lançamento retroativo expirou (prazo de 48 horas encerrado)."
                  : validation.reason === "revoked"
                    ? "Este link de lançamento retroativo foi revogado pela liderança da Estaca."
                    : validation.reason === "unit_mismatch" || validation.reason === "date_mismatch"
                      ? "Este link retroativo não corresponde à unidade ou data informada."
                      : "Link retroativo inválido ou ausente. Solicite uma nova liberação à liderança da Estaca.";
            setRetroactiveDeniedReason(reasonMessage);
            setError(reasonMessage);
          }
        }
      }

      if (!retroactiveAuthorized) {
        const flowTargetGroup = isMainExplicit ? null : queryGroupId;
        const flow = evaluateNewFrequencyFlow(user.unitId, flowTargetGroup, queryDate);
        if (flow.type !== "navigate") {
          setInitBlockAction(flow);
        } else {
          setInitBlockAction(null);
        }
      }
    }

    if (isEditing && sessionId) {
      const session = db.getSessionForUnit(sessionId, user.unitId);
      if (session) {
        setGroupId(session.groupId);
        let sessionMembers: Member[] = [];
        if (session.rosterSnapshot && session.rosterSnapshot.length > 0) {
          sessionMembers = session.rosterSnapshot
            .map((id) => db.getMember(id))
            .filter((m): m is Member => !!m);
        } else {
          // Fallback para sessões legadas sem snapshot:
          // Usa membros que pertenciam a esta unidade na data da sessão
          sessionMembers = db
            .getMembersForUnitAtDate(user.unitId, session.sessionDate)
            .filter((m) => m.participatesInAttendance);
        }

        // Garante que qualquer membro que possua registro nesta sessão seja mantido na lista
        const records = db.getRecordsForSession(sessionId);
        records.forEach((r) => {
          if (!sessionMembers.some((sm) => sm.id === r.memberId)) {
            const m = db.getMember(r.memberId);
            if (m) sessionMembers.push(m);
          }
        });

        setDate(session.sessionDate);
        const unidentifiedCount = Math.max(0, (session.visitorsCount || 0) - (session.identifiedVisitorIds?.length || 0));
        setVisitors(unidentifiedCount);
        setNumericCount(session.numericCount || 0);
        setOnlineCount(session.onlineCount || 0);
        const savedNotes = session.notes || "";
        const savedJustification = session.justificationReason || savedNotes;
        let initJustifying = false;
        let initTextoJustif = "";
        let initAddingObs = false;
        let initTextoObs = "";

        if (session.status === "no_meeting") {
          setJustifyingAbsence(true);
          setTextoJustificativa(savedJustification);
          initJustifying = true;
          initTextoJustif = savedJustification;
        } else if (savedNotes) {
          setAddingObservation(true);
          setTextoObservacao(savedNotes);
          initAddingObs = true;
          initTextoObs = savedNotes;
        }

        setInitialNotes({
          justifyingAbsence: initJustifying,
          textoJustificativa: initTextoJustif,
          addingObservation: initAddingObs,
          textoObservacao: initTextoObs
        });

        const map: Record<string, boolean> = {};
        records.forEach((r) => {
          map[r.memberId] = r.present;
        });

        if (session.identifiedVisitorIds && session.identifiedVisitorIds.length > 0) {
          session.identifiedVisitorIds.forEach((vId) => {
            map[vId] = true;
          });
          const visitorsToAdd = session.identifiedVisitorIds
            .map((vId) => db.getMember(vId))
            .filter((m): m is Member => !!m && !sessionMembers.some((sm) => sm.id === m.id));
          sessionMembers = [...sessionMembers, ...visitorsToAdd];
        }

        sessionMembers = sortMembersForCallList(sessionMembers, session.groupId);
        setActiveMembers(sessionMembers);
        setAttendanceMap(map);

        // Prepara lista completa de busca com membros na data + membros atuais da unidade
        const membersAtDate = db.getMembersForUnitAtDate(user.unitId, session.sessionDate);
        const currentMembers = db.getMembers(user.unitId);
        const combinedMembersMap = new Map<string, Member>();
        membersAtDate.forEach((m) => combinedMembersMap.set(m.id, m));
        currentMembers.forEach((m) => combinedMembersMap.set(m.id, m));
        sessionMembers.forEach((m) => combinedMembersMap.set(m.id, m));
        setAllUnitMembers(sortMembersForCallList(Array.from(combinedMembersMap.values()), effectiveGroupId));
      } else {
        router.replace("/unidade/frequencia");
      }
    } else {
      const targetLaunchGroupId = (!isMainExplicit && rawGroupId && rawGroupId !== "main") ? rawGroupId : undefined;
      const queryDate = searchParams?.get("date");
      let initialDate: string;
      if (queryDate) {
        initialDate = queryDate;
      } else {
        // Default to previous Sunday or today if Sunday
        const today = new Date();
        const nextAvailable = getNextAvailableSundayFromToday(
          user.unitId,
          today,
          targetLaunchGroupId
        );
        initialDate = formatLocalDate(nextAvailable);

        // Show toast if the calculated date is strictly after today
        if (
          nextAvailable > today &&
          formatLocalDate(nextAvailable) !== formatLocalDate(today)
        ) {
          setTimeout(() => {
            toast("Data direcionada para o próximo domingo sem registro.", {
              icon: <MaterialSymbol name="info" className="w-5 h-5 text-blue-500" />,
            });
          }, 300);
        }
      }
      setDate(initialDate);

      // Carrega membros com base na data do registro (crucial para retroativo e transferências)
      const members = db
        .getMembersForUnitAtDate(user.unitId, initialDate)
        .filter((m) => m.participatesInAttendance);
      const sorted = sortMembersForCallList(members, targetLaunchGroupId);
      setActiveMembers(sorted);
      setAllUnitMembers(sortMembersForCallList(db.getMembersForUnitAtDate(user.unitId, initialDate), targetLaunchGroupId));
    }

    setLoading(false);
  }, [user, isEditing, sessionId, searchParams, router]);

  const deferredSearchTerm = useDeferredValue(searchTerm);

  const inactiveBase = useMemo(() => {
    const activeIds = new Set(activeMembers.map((a) => a.id));
    return allUnitMembers.filter((m) => !activeIds.has(m.id));
  }, [activeMembers, allUnitMembers]);

  const searchedMembers = useMemo(() => {
    const hasSearch = deferredSearchTerm.trim().length > 0;
    return {
      activeList: hasSearch
        ? activeMembers.filter((m) => matchesNormalizedSearch(m.fullName, deferredSearchTerm))
        : activeMembers,
      inactiveList: hasSearch
        ? inactiveBase.filter((m) => matchesNormalizedSearch(m.fullName, deferredSearchTerm))
        : [],
    };
  }, [activeMembers, inactiveBase, deferredSearchTerm]);

  const searchResults = useMemo(() => {
    if (presenceFilter === 'all') {
      return searchedMembers;
    }
    const activeList =
      presenceFilter === 'present'
        ? searchedMembers.activeList.filter((m) => !!attendanceMap[m.id])
        : searchedMembers.activeList.filter((m) => !attendanceMap[m.id]);

    return {
      activeList,
      inactiveList: presenceFilter === 'present' ? [] : searchedMembers.inactiveList,
    };
  }, [searchedMembers, attendanceMap, presenceFilter]);

  const filterConfig = PRESENCE_FILTER_CONFIG[presenceFilter];

  const handleToggle = useCallback((member: Member) => {
    const currentActiveMembers = activeMembersRef.current;
    const currentAttendanceMap = attendanceMapRef.current;
    
    if (!currentActiveMembers.some((m) => m.id === member.id)) {
      const updatedMembers = sortMembersForCallList([...currentActiveMembers, member], groupId);
      setActiveMembers(updatedMembers);
      if (!member.isFriendOfChurch && unitId && member.unitId === unitId) {
        const updatedGlobalMember = {
          ...member,
          participatesInAttendance: true,
        };
        db.saveMemberForUnit(updatedGlobalMember, unitId);
      }
    }

    const willBePresent = !currentAttendanceMap[member.id];
    setAttendanceMap((prev) => ({
      ...prev,
      [member.id]: willBePresent,
    }));

    setIsDirty(true);
  }, [groupId, setIsDirty, unitId]);

  const nominalMembers = useMemo(() => {
    return activeMembers.filter((m) => !m.isFriendOfChurch);
  }, [activeMembers]);

  const nominalPresentCount = useMemo(() => {
    return nominalMembers.filter((m) => !!attendanceMap[m.id]).length;
  }, [nominalMembers, attendanceMap]);

  const friendsPresentCount = useMemo(() => {
    return activeMembers.filter((m) => m.isFriendOfChurch && !!attendanceMap[m.id]).length;
  }, [activeMembers, attendanceMap]);

  const total = nominalPresentCount + friendsPresentCount + (visitors || 0) + (onlineCount || 0);

  const { isPending: isAddingMember, execute: executeInlineAddMember } = useAsyncAction(async () => {
    const formattedName = formatBrazilianPersonName(newMemberName);
    if (!formattedName || !user?.unitId) return;

    const newMember: Member = {
      id: generateMemberId(),
      unitId: user.unitId,
      fullName: formattedName,
      gender: newMemberGender,
      birthDate: newMemberBirth,
      participatesInAttendance: !newMemberIsVisitor,
      isFriendOfChurch: newMemberIsVisitor,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    db.saveMemberForUnit(newMember, user.unitId);

    const updatedMembers = sortMembersForCallList([...activeMembers, newMember], groupId);
    setActiveMembers(updatedMembers);

    setAttendanceMap((prev) => ({
      ...prev,
      [newMember.id]: true,
    }));

    setShowAddModal(false);
    setNewMemberName("");
    setNewMemberGender("M");
    setNewMemberBirth("");
    setNewMemberIsVisitor(false);
    toast(
      newMemberIsVisitor
        ? "Visitante adicionado com sucesso."
        : "Membro adicionado com sucesso.",
    );
  });

  const handleInlineAddMember = () => {
    void executeInlineAddMember();
  };

  const executeSave = (finalDate: string) => {
    if (!user?.unitId) return;

    if (isRetroactiveRequested) {
      if (isSupabaseBackendEnabled()) {
        if (isValidatingRetroactive) {
          toast.info("Aguarde a validação do link retroativo...");
          return;
        }
        if (!retroactivePermissionId || retroactiveDeniedReason) {
          const msg =
            retroactiveDeniedReason ||
            "Link retroativo inválido ou expirado para esta unidade/data.";
          setError(msg);
          toast.error(msg);
          return;
        }
      } else {
        const validation = validateRetroactivePermission(retroactiveToken, {
          unitId: user.unitId,
          targetSunday: finalDate,
        });
        if (!validation.valid) {
          const msg =
            validation.reason === "used"
              ? "Este link de lançamento retroativo já foi utilizado."
              : validation.reason === "expired"
                ? "Este link de lançamento retroativo expirou (prazo de 48 horas encerrado)."
                : validation.reason === "revoked"
                  ? "Este link de lançamento retroativo foi revogado pela liderança da Estaca."
                  : "Link retroativo inválido ou expirado para esta unidade/data.";
          setRetroactiveDeniedReason(msg);
          setError(msg);
          toast.error(msg);
          return;
        }
      }
    }

    if (!isDateSunday(finalDate)) {
      setError(
        "Apenas domingos podem ser salvos como frequência da reunião sacramental.",
      );
      return;
    }

    if (justifyingAbsence) {
      if (!textoJustificativa.trim()) {
        openNotesSheet();
        setError("A justificativa é obrigatória para domingos sem reunião.");
        return;
      }

      const newSessionId =
        isEditing && sessionId ? sessionId : generateSessionId(user.unitId);
      const session: AttendanceSession = {
        id: newSessionId,
        unitId: user.unitId,
        groupId: groupId || undefined,
        sessionDate: finalDate,
        visitorsCount: 0,
        numericCount: 0,
        onlineCount: 0,
        status: "no_meeting",
        noSacrament: true,
        justificationReason: textoJustificativa,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      try {
        db.saveSessionForUnit(session, [], user.unitId, {
          retroactivePermissionId:
            isRetroactive && retroactivePermissionId ? retroactivePermissionId : undefined,
        });
        lastSavedSessionIdRef.current = newSessionId;
        draftBlockedRef.current = true;
        if (draftKey) clearAttendanceDraft(draftKey);
        if (isRetroactive) {
          retroactiveConsumedRef.current = true;
          if (retroactiveToken) db.markRetroactivePermissionUsed(retroactiveToken);
          if (retroactivePermissionId) db.markRetroactivePermissionUsedById(retroactivePermissionId);
        }
        toast("Frequência fechada sem lista.");
        router.push("/unidade/frequencia");
      } catch (err: any) {
        setError(err?.message || "Erro ao salvar justificativa.");
      }
      return;
    }

    const newSessionId =
      isEditing && sessionId ? sessionId : generateSessionId(user.unitId);

    // Separar membros nominais e visitantes
    const nominalMembersForSession = activeMembers.filter((m) => !m.isFriendOfChurch);
    const rosterSnapshot = nominalMembersForSession.map((m) => m.id);
    const callListCountAtMeeting = rosterSnapshot.length;

    const existingSession = isEditing && sessionId
      ? db.getSessionForUnit(sessionId, user.unitId)
      : undefined;
    const session: AttendanceSession = {
      id: newSessionId,
      unitId: user.unitId,
      groupId: groupId || undefined,
      sessionDate: finalDate,
      visitorsCount: visitors || 0,
      numericCount: numericCount || 0,
      onlineCount: onlineCount || 0,
      notes: [justifyingAbsence ? textoJustificativa : "", textoObservacao].filter(Boolean).join("\n\n"),
      status: "completed",
      callListCountAtMeeting: callListCountAtMeeting,
      rosterSnapshot: rosterSnapshot,
      identifiedVisitorIds: existingSession?.identifiedVisitorIds,
      createdAt: existingSession?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Separar visitantes identificados presentes
    const identifiedVisitorIds = new Set<string>();
    const records: AttendanceRecord[] = [];
    
    for (const m of activeMembers) {
      if (m.isFriendOfChurch) {
        if (attendanceMap[m.id]) {
          identifiedVisitorIds.add(m.id);
        }
      } else {
        records.push({
          id: `r_${newSessionId}_${m.id}`,
          sessionId: newSessionId,
          memberId: m.id,
          present: !!attendanceMap[m.id],
          memberNameSnapshot: m.fullName,
          memberGenderSnapshot: m.gender,
          memberBirthYearSnapshot: m.birthYear,
          memberBirthMonthSnapshot: m.birthMonth,
          memberAdultOrganizationSnapshot: m.adultOrganizationManual,
          attendanceGroupSnapshot: resolveMemberAttendanceGroup(m, parseISO(session.sessionDate)),
        });
      }
    }
    
    session.identifiedVisitorIds = Array.from(identifiedVisitorIds);
    session.visitorsCount = (visitors || 0) + session.identifiedVisitorIds.length;


    try {
      db.saveSessionForUnit(session, records, user.unitId, {
        retroactivePermissionId:
          isRetroactive && retroactivePermissionId ? retroactivePermissionId : undefined,
      });
      lastSavedSessionIdRef.current = newSessionId;
      draftBlockedRef.current = true;
      if (draftKey) clearAttendanceDraft(draftKey);
      if (isRetroactive) {
        retroactiveConsumedRef.current = true;
        if (retroactiveToken) db.markRetroactivePermissionUsed(retroactiveToken);
        if (retroactivePermissionId) db.markRetroactivePermissionUsedById(retroactivePermissionId);
      }
      setIsDirty(false);

      const manualComp = calculateManualComparison(session, records, db.getMembersForUnitAtDate(user.unitId, finalDate));
      const membersPresent = records.filter(r => r.present).length;
      const totalPart = getTotalParticipationCount(session, records, db.getMembersForUnitAtDate(user.unitId, finalDate));

      const presentMemberIds = records.filter(r => r.present).map(r => r.memberId);
      const overlapNotice = db.getAttendanceOverlapNotice(session, presentMemberIds);

      const newSummary = {
        presentes: totalPart,
        membros: membersPresent,
        visitantes: session.visitorsCount || 0,
        online: onlineCount || 0,
        diferenca: manualComp ? manualComp.differencePeople : 0,
        percentual: manualComp ? manualComp.differencePercent : 0,
        overlapNotice,
      };

      if ((visitors || 0) > 0) {
        // Hold summary data in a ref or just state, but don't show modal yet
        // Wait, if we setSummaryData, the modal opens immediately.
        // Let's create a new state `setPendingSummaryData`
        setPendingSummaryData(newSummary);
        setShowVisitorPrompt(true);
      } else {
        setSummaryData(newSummary);
      }
    } catch (err: any) {
      setError(err?.message || "Erro ao salvar frequência.");
    }
  };

  const attemptSaveWithDate = (targetDate: string, bypassDistant = false, bypassPendingPrevious = false) => {
    setError("");
    if (!user?.unitId) return;

    if (!targetDate) {
      setError("Por favor, selecione uma data.");
      return;
    }

    try {
      const parsed = parseLocalDate(targetDate);
      if (!isEditing) {
        if (isFuture(parsed)) {
          setFutureDateModal(true);
          return;
        }
        if (parsed.getDay() !== 0) {
          setInvalidDayModal(true);
          return;
        }
      }
    } catch {
      setError("Data inválida selecionada.");
      return;
    }

    // TRAVA 3: Domingo Passado Pendente (Obrigatório)
    // Se estou salvando o domingo atual e o anterior não existe (Pendente)
    if (!bypassPendingPrevious && isDateSunday(targetDate) && !isEditing) {
      const parsed = parseLocalDate(targetDate);
      const prevSun = getPreviousSunday(parsed);
      const prevSunStr = formatLocalDate(prevSun);

      // If no session exists for the immediate previous Sunday, block saving and force justification
      // (Only enforce this if the unit already has at least one past session recorded to avoid blocking the very first use)
      const hasPastSessions = (
        groupId ? db.getGroupSessions(groupId) : db.getSessions(user?.unitId || "")
      ).length > 0;

      if (
        !db.getSessionByDate(user.unitId, prevSunStr, groupId) &&
        hasPastSessions
      ) {
        setPendingPreviousModal({ isOpen: true, prevDate: prevSunStr });
        return;
      }
    }

    // Comprehensive validation immediately before saving
    const validation = validateSave(
      user.unitId,
      targetDate,
      isEditing,
      sessionId,
      bypassDistant,
      groupId
    );

    if (validation.type === "valid") {
      executeSave(targetDate);
    } else {
      setSaveValidation(validation);
    }
  };

  const handleSave = () => {
    setShowConfirmSave(true);
  };

  const { isPending: isSaving, execute: runConfirmedSave } = useAsyncAction(async () => {
    setShowConfirmSave(false);
    attemptSaveWithDate(date, isRetroactive, isRetroactive);
  });

  const executeConfirmedSave = () => {
    void runConfirmedSave();
  };

  // --- Modal Action Handlers ---

  // --- Trava Modals Handlers ---

  const handleAlreadyExistsEdit = (id: string, d: string) => {
    toast(`Abrindo frequência de ${formatBrDate(d)} para edição.`);
    setInitBlockAction(null);
    router.replace(`/unidade/frequencia/${id}`);
  };

  // 1. Not Sunday Handlers
  const handleSaveNotes = () => {
    if (justifyingAbsence && textoJustificativa.trim().length < 4) {
      setJustificationError(true);
      return;
    }
    setJustificationError(false);
    setShowNotesSheet(false);
    
    if (justifyingAbsence) {
      setTimeout(() => setShowConfirmJustify(true), 150);
    }
  };

  const handleNotSundayUsePrevious = () => {
    if (!saveValidation || saveValidation.type !== "not-sunday") return;
    const { prevDate, prevAction, prevId } = saveValidation;

    if (prevAction === "edit" && prevId) {
      setSaveValidation(null);
      toast(`Abrindo frequência de ${formatBrDate(prevDate)} para edição.`);
      router.push(`/unidade/frequencia/${prevId}`);
    } else {
      setDate(prevDate);
      setSaveValidation(null);
      toast(`Data ajustada para ${formatBrDate(prevDate)}.`);
      attemptSaveWithDate(prevDate, false, false);
    }
  };

  const handleNotSundayUseNextAvailable = () => {
    if (!saveValidation || saveValidation.type !== "not-sunday") return;
    const nextDate = saveValidation.nextAvailableDate;
    setDate(nextDate);
    setSaveValidation(null);
    toast(`Data ajustada para ${formatBrDate(nextDate)}.`);
    attemptSaveWithDate(nextDate, false, false);
  };

  // 2. Duplicate Handlers
  const handleDuplicateEdit = (existingId: string, duplicateDate: string) => {
    setSaveValidation(null);
    toast(`Abrindo frequência de ${formatBrDate(duplicateDate)} para edição.`);
    router.push(`/unidade/frequencia/${existingId}`);
  };

  const handleDuplicateContinue = (nextAvailDate: string) => {
    setDate(nextAvailDate);
    setSaveValidation(null);
    toast(`Data ajustada para ${formatBrDate(nextAvailDate)}.`);
    attemptSaveWithDate(nextAvailDate, false, false);
  };

  // 3. Distant Sunday Handlers
  const handleDistantOption = (option: {
    label: string;
    date: string;
    action: "edit" | "new";
    id?: string;
  }) => {
    if (option.action === "edit" && option.id) {
      setSaveValidation(null);
      toast(`Abrindo frequência de ${formatBrDate(option.date)} para edição.`);
      router.push(`/unidade/frequencia/${option.id}`);
    } else {
      setDate(option.date);
      setSaveValidation(null);
      toast(`Data ajustada para ${formatBrDate(option.date)}.`);
      attemptSaveWithDate(option.date, false, false);
    }
  };

  const handleDistantKeep = () => {
    if (!saveValidation || saveValidation.type !== "distant") return;
    const chosenDate = saveValidation.selectedDate;
    setSaveValidation(null);
    toast(`Frequência mantida em ${formatBrDate(chosenDate)}.`);
    // Proceed with saving the chosen retroactive date, bypassing distant check while re-checking duplicates
    attemptSaveWithDate(chosenDate, true, false);
  };


  const handleSaveVisitors = (visitorFormsToSave: Record<number, any>) => {
    if (!user?.unitId) return;
    const currentUnitId = user.unitId;
    let savedCount = 0;
    Object.values(visitorFormsToSave).forEach((formData: any) => {
      if (formData.fullName && formData.fullName.trim()) {
        const parsed = parseMemberBirthData({ birthDate: formData.birthDateStr });
        const birthDay = parsed.day;
        const birthMonth = parsed.month;
        const birthYear = parsed.year;
        const ageRange = birthYear ? getAgeRangeFromAge(calculateAge({ birthYear })) : 'Não informado';

        const hasVisitorAddress = Boolean(
          formData.addressStreet?.trim() ||
          formData.addressNumber?.trim() ||
          formData.addressNeighborhood?.trim() ||
          formData.addressCity?.trim()
        );

        const newMember: Member = {
          id: generateMemberId(),
          unitId: currentUnitId,
          fullName: formatBrazilianPersonName(formData.fullName),
          gender: formData.gender === 'F' ? 'F' : 'M',
          birthDate: formData.birthDateStr,
          birthDay,
          birthMonth,
          birthYear,
          ageRange,
          phone: formData.phone ? normalizarTelefoneBrasil(formData.phone) : undefined,
          address: hasVisitorAddress ? {
            street: formData.addressStreet?.trim() || undefined,
            number: formData.addressNumber?.trim() || undefined,
            neighborhood: formData.addressNeighborhood?.trim() || undefined,
            city: formData.addressCity?.trim() || undefined,
          } : undefined,
          participatesInAttendance: false,
          isFriendOfChurch: true,
          friendInfo: {
            howMet:
              formData.howMet === "Outros"
                ? formData.howMetDetail
                : formData.howMet,
            invitedBy:
              formData.howMet === "Membro"
                ? formatBrazilianPersonName(formData.howMetDetail)
                : undefined,
            responsibleOrg:
              formData.responsibleOrg && formData.responsibleOrg !== "Não definido" && formData.responsibleOrg !== "Nenhuma"
                ? formData.responsibleOrg
                : undefined,
          },
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        db.saveMemberForUnit(newMember, currentUnitId);
        savedCount++;
        const savedSessionId: string | null =
          (isEditing && sessionId ? sessionId : null) ||
          lastSavedSessionIdRef.current ||
          (pendingSummaryData ? db.getSessionByDate(currentUnitId, date, groupId)?.id || null : null);
        if (savedSessionId) {
          const sess = db.getSessionForUnit(savedSessionId, currentUnitId);
          if (sess) {
            const currentIds = sess.identifiedVisitorIds || [];
            if (!currentIds.includes(newMember.id)) {
              sess.identifiedVisitorIds = [...currentIds, newMember.id];
              sess.visitorsCount = Math.max(sess.visitorsCount || 0, sess.identifiedVisitorIds.length);
              db.saveSessionForUnit(sess, db.getRecordsForSession(savedSessionId), currentUnitId);
            }
          }
        }
      }
    });
    if (savedCount > 0)
      toast(`${savedCount} visitante(s) salvo(s) com sucesso.`);

    setIsDirty(false);
    setVisitorForms({});
    setShowVisitorForm(false);
    setShowVisitorPrompt(false);
    if (pendingSummaryData) {
      setSummaryData(pendingSummaryData);
      setPendingSummaryData(null);
    } else {
      router.push("/unidade/frequencia");
    }
  };

  if (loading) {
    return (
      <div className="w-full max-w-5xl mx-auto py-4">
        <RouteLoadingView variant="list" title="Carregando lista de chamada..." />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex flex-col min-h-dvh transition-[padding] duration-200 -mt-4 md:-mt-6",
        showBottomNavInFocus ? "pb-36" : "pb-28",
        "md:pb-24"
      )}
    >
      {activePopover && (
        <div
          className="fixed inset-0 z-50"
          onClick={() => setActivePopover(null)}
        />
      )}

      <div className="bg-background pt-2 pb-2 -mx-4 px-4 sm:mx-0 sm:px-0 mb-2">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <IconButton icon="arrow_back" onClick={handleBackNavigation} id="btn-back-frequencia" aria-label="Voltar" variant="ghost" className="-ml-2" />
            <h1
              className="text-xl font-bold text-on-surface"
              id="title-frequencia-form"
            >
              {isEditing ? "Editar Frequência" : "Nova Frequência"}
            </h1>
          </div>
        </div>

        {isRetroactive && (
          <div
            id="retroactive-permission-banner"
            className="mb-2 p-2.5 bg-primary/10 border border-primary/20 rounded-xl flex items-center gap-2.5 text-primary"
          >
            <MaterialSymbol name="history_edu" size={20} className="shrink-0" />
            <div className="text-xs">
              <span className="font-semibold block text-primary">Lançamento de Frequência Retroativa</span>
              <span className="text-on-surface-variant">Autorizado pela liderança da Estaca</span>
            </div>
          </div>
        )}

        {unitConferenceForDate && (
          <div
            role="status"
            id="unit-conference-date-banner"
            className="mb-2 p-3 rounded-xl bg-info-container text-on-info-container border border-info-border flex items-start gap-2.5 text-xs"
          >
            <MaterialSymbol name="event_available" size={20} className="shrink-0 mt-0.5" />
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <StatusChip size="sm" variant="primary" label={unitConferenceLabel} />
                <span className="font-bold">Horário: {unitConferenceForDate.meetingTime}</span>
              </div>
              <p className="leading-snug">
                Domingo de {unitConferenceLabel}. Faça a chamada e a contagem da reunião sacramental normalmente.
                {unitConferenceForDate.conference.notes
                  ? ` (${unitConferenceForDate.conference.notes})`
                  : ''}
              </p>
            </div>
          </div>
        )}

        {error && (
          <div
            className="p-3 bg-error-container text-on-error-container rounded-md text-sm flex gap-2 items-start mb-4"
            id="error-alert-frequencia"
          >
            <MaterialSymbol name="error" size={18} className="shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="bg-surface rounded-xl p-3 shadow-sm relative z-10 mb-2">
          <div className="flex items-center justify-between mb-2.5 px-1.5 sm:px-3 pt-0.5">
            <div className="flex flex-col">
              {meetingName && meetingName !== "Reunião Principal" && meetingName !== "Grupo Vinculado" && (
                <div className="flex items-center gap-1.5 mb-1" id="meeting-scope-header">
                  {groupId ? (
                    <MaterialSymbol
                      name="groups"
                      size={16}
                      className="text-primary shrink-0"
                    />
                  ) : (
                    <WardIcon
                      size={16}
                      className="text-primary shrink-0"
                    />
                  )}
                  <span className="text-xs font-semibold text-primary">
                    {meetingName}
                  </span>
                </div>
              )}
              <h2 className="text-2xl font-bold text-on-surface tracking-tight">
                {date
                  ? format(parseLocalDate(date), "dd 'de' MMMM", {
                      locale: ptBR,
                    })
                  : "Data não definida"}
              </h2>
            </div>
          </div>

          <div className="flex flex-col gap-3 border-t border-outline-variant/20 pt-3 md:flex-row md:flex-wrap md:items-center md:justify-center md:gap-x-6 lg:gap-x-8 md:gap-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 sm:max-w-lg sm:mx-auto sm:w-full md:contents">
              <button
                type="button"
                id="btn-filter-attendance-presence"
                onClick={cyclePresenceFilter}
                aria-label={filterConfig.ariaLabel}
                className={cn(
                  "min-h-[44px] px-3 sm:px-3.5 rounded-full border text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-[background-color,color,border-color,transform] duration-150 active:scale-[0.98] cursor-pointer shrink-0 select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
                  filterConfig.buttonClass
                )}
              >
                <span key={`icon-${presenceFilter}`} className="t-text-swap-enter inline-flex items-center justify-center">
                  <MaterialSymbol
                    name={filterConfig.icon}
                    size={17}
                    filled={filterConfig.filled}
                  />
                </span>
                <TextSwap textKey={presenceFilter}>
                  {filterConfig.label}
                </TextSwap>
                <span className="sr-only" aria-live="polite">
                  {filterConfig.ariaLabel}
                </span>
              </button>

              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-xs font-semibold text-on-surface whitespace-nowrap">
                  Visitantes
                </span>
                <button
                  type="button"
                  aria-label="Diminuir visitantes"
                  onClick={() => { setVisitors(Math.max(0, visitors - 1)); setIsDirty(true); }}
                  disabled={visitors <= 0}
                  className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center bg-surface-container-high text-on-surface hover:bg-surface-container-highest disabled:opacity-30 disabled:pointer-events-none transition-colors active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <MaterialSymbol name="remove" size={18} />
                </button>
                <span className="min-w-[24px] text-center font-bold text-on-surface text-lg tabular-nums">
                  {visitors}
                </span>
                <button
                  type="button"
                  aria-label="Aumentar visitantes"
                  onClick={() => { setVisitors(visitors + 1); setIsDirty(true); }}
                  className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center bg-primary text-on-primary hover:bg-primary-hover transition-colors active:scale-95 cursor-pointer shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <MaterialSymbol name="add" size={18} />
                </button>
              </div>
            </div>

            <div className="hidden lg:block h-6 w-px bg-outline-variant/30" aria-hidden="true" />

            <div className="grid grid-cols-2 gap-3 w-full text-xs sm:text-sm sm:max-w-lg sm:mx-auto md:contents">
              <div className="flex flex-col gap-1 min-w-0 md:flex-row md:items-center md:gap-2">
                <label htmlFor="input-online-count" className="font-medium text-on-surface-variant whitespace-nowrap">
                  Transmissão
                </label>
                <input
                  id="input-online-count"
                  type="number"
                  min={0}
                  step={1}
                  inputMode="numeric"
                  className="w-full md:w-16 min-h-[44px] bg-surface-container-low border border-outline-variant/40 rounded-lg text-on-surface focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 text-center px-1.5 font-semibold text-base sm:text-sm tabular-nums transition-colors"
                  value={onlineCount === 0 ? "" : onlineCount}
                  placeholder="0"
                  onKeyDown={(e) => {
                    if (['-', '+', 'e', 'E', '.', ','].includes(e.key)) {
                      e.preventDefault();
                    }
                  }}
                  onChange={(e) => {
                    const parsed = Math.max(0, parseInt(e.target.value.replace(/\D/g, ''), 10) || 0);
                    setOnlineCount(parsed);
                    setIsDirty(true);
                  }}
                />
              </div>

              <div className="flex flex-col gap-1 min-w-0 md:flex-row md:items-center md:gap-1.5">
                <label htmlFor="input-manual-count" className="font-medium text-on-surface-variant whitespace-nowrap">
                  Cont. manual
                </label>
                <div className="flex items-center gap-1 md:contents">
                  <input
                    id="input-manual-count"
                    type="number"
                    min={0}
                    step={1}
                    inputMode="numeric"
                    className="flex-1 min-w-0 md:flex-none md:w-16 min-h-[44px] bg-surface-container-low border border-outline-variant/40 rounded-lg text-on-surface focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 text-center px-1.5 font-semibold text-base sm:text-sm tabular-nums transition-colors"
                    value={numericCount === 0 ? "" : numericCount}
                    placeholder="0"
                    onKeyDown={(e) => {
                      if (['-', '+', 'e', 'E', '.', ','].includes(e.key)) {
                        e.preventDefault();
                      }
                    }}
                    onChange={(e) => {
                      const parsed = Math.max(0, parseInt(e.target.value.replace(/\D/g, ''), 10) || 0);
                      setNumericCount(parsed);
                      setIsDirty(true);
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setActivePopover("info")}
                    aria-label="Mais informações sobre contagem"
                    className="shrink-0 min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-primary hover:bg-primary-container/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-full -mr-1.5 cursor-pointer"
                  >
                    <MaterialSymbol name="info" size={20} />
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-2.5 border-t border-outline-variant/20 pt-2 flex justify-center">
            <button
              type="button"
              onClick={() => openNotesSheet()}
              className="w-full min-h-[44px] flex items-center justify-center gap-2 py-2 px-3 text-xs sm:text-sm font-semibold text-primary hover:bg-primary-container/30 rounded-xl transition-colors active:scale-[0.99] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {(justifyingAbsence && textoJustificativa.trim().length > 0) ||
              (addingObservation && textoObservacao.trim().length > 0) ? (
                <>
                  <span className="inline-flex rounded-full h-2 w-2 bg-primary shrink-0" aria-hidden="true"></span>
                  <MaterialSymbol name="note" size={18} />
                  <span>Notas adicionadas</span>
                </>
              ) : (
                <>
                  <MaterialSymbol name="edit_note" size={18} />
                  <span>Adicionar justificativa e notas</span>
                </>
              )}
            </button>
          </div>
        </div>
        {/* Search and Quick Add Member */}
        <div className="py-2 mt-2 flex w-full items-center gap-3">
          <div className="flex-1 min-w-0">
            <Input id="input-search-member-attendance" placeholder="Buscar por nome..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} iconLeft={<MaterialSymbol name="search" size={20} />} className="bg-surface-container-low border-transparent rounded-full w-full" />
          </div>
          <PrimaryButton id="btn-quick-add-member" onClick={() => setShowAddModal(true)} iconLeft="add" className="rounded-full h-11 px-5 shrink-0">Novo</PrimaryButton>
        </div>

        {/* Members List */}
        <div className="-mx-4 px-4 sm:mx-0 sm:px-0">
          <AttendanceMemberList
            searchResults={searchResults}
            attendanceMap={attendanceMap}
            handleToggle={handleToggle}
            currentGroupId={groupId}
            resetKey={`${deferredSearchTerm.trim()}::${presenceFilter}`}
            emptyTitle={
              !searchTerm.trim() && presenceFilter === 'present'
                ? 'Nenhum membro marcado'
                : !searchTerm.trim() && presenceFilter === 'absent'
                  ? 'Todos os membros marcados'
                  : undefined
            }
            emptyDescription={
              !searchTerm.trim() && presenceFilter === 'present'
                ? 'Toque no filtro ou busque um membro para marcar presenças.'
                : !searchTerm.trim() && presenceFilter === 'absent'
                  ? 'Todos os membros da lista já foram marcados como presentes.'
                  : undefined
            }
          />
        </div>
      </div>

      {/* Fixed Bottom Action Bar */}
      <AttendanceSummary showBottomNavInFocus={showBottomNavInFocus} setShowBottomNavInFocus={setShowBottomNavInFocus} total={total} nominalMembersLength={nominalMembers.length} handleSave={handleSave} />

      {/* Confirm Save Modal com Conferência Prévia e Detecção de Divergências */}
      <AppDialog
        isOpen={showConfirmSave}
        onClose={() => setShowConfirmSave(false)}
        title="Conferir e finalizar frequência"
      >
        <div className="space-y-5">
          <div className="bg-surface-container-low p-3.5 rounded-2xl border border-outline-variant/20 space-y-2 text-sm">
            <div className="flex justify-between items-center">
              <span className="text-on-surface-variant font-medium">Membros da unidade:</span>
              <span className="font-bold text-on-surface tabular-nums">{nominalPresentCount}</span>
            </div>
            {(friendsPresentCount > 0 || (visitors || 0) > 0) && (
              <div className="flex justify-between items-center">
                <span className="text-on-surface-variant font-medium">Visitantes / Amigos:</span>
                <span className="font-bold text-on-surface tabular-nums">{friendsPresentCount + (visitors || 0)}</span>
              </div>
            )}
            {(onlineCount || 0) > 0 && (
              <div className="flex justify-between items-center">
                <span className="text-on-surface-variant font-medium">Transmissão (Online):</span>
                <span className="font-bold text-on-surface tabular-nums">{onlineCount}</span>
              </div>
            )}
            <div className="pt-2 border-t border-outline-variant/20 flex justify-between items-center">
              <span className="font-bold text-on-surface">Total de participantes:</span>
              <span className="font-extrabold text-primary text-base tabular-nums">{total}</span>
            </div>
          </div>

          {/* Análise de Divergência com Contagem Manual do Púlpito */}
          {Boolean(numericCount && numericCount > 0) && (() => {
            const physicalSum = nominalPresentCount + friendsPresentCount + (visitors || 0);
            const diff = Math.abs(physicalSum - (numericCount || 0));
            const diffPct = (((diff / (numericCount || 1)) * 100)).toFixed(1).replace('.', ',');

            if (diff === 0) {
              return (
                <div className="p-3 rounded-xl bg-primary/10 text-primary border border-primary/20 text-xs sm:text-sm flex items-center gap-2">
                  <MaterialSymbol name="check_circle" size={18} className="shrink-0" />
                  <span>A contagem física bate exatamente com a contagem manual ({numericCount} pessoas).</span>
                </div>
              );
            }

            return (
              <div className="p-3 rounded-xl bg-warning-container text-on-warning-container border border-warning-border text-xs sm:text-sm flex items-start gap-2.5">
                <MaterialSymbol name="info" size={18} className="shrink-0 text-on-warning-container mt-0.5" />
                <div className="space-y-0.5">
                  <div className="font-semibold">
                    Diferença de {diff} {diff === 1 ? 'pessoa' : 'pessoas'} ({diffPct}%)
                  </div>
                  <div className="text-xs text-on-warning-container tabular-nums">
                    Contagem física apurada: {physicalSum} · Contagem manual: {numericCount}
                  </div>
                </div>
              </div>
            );
          })()}

          <div className="flex flex-col gap-2.5 pt-1">
            <PrimaryButton
              onClick={executeConfirmedSave}
              isLoading={isSaving}
              disabled={isSaving}
              className="w-full justify-center rounded-xl py-3 font-semibold shadow-xs"
            >
              Confirmar e salvar
            </PrimaryButton>
            <TextButton onClick={() => setShowConfirmSave(false)} className="w-full justify-center text-xs font-semibold py-2">
              Voltar e revisar lista
            </TextButton>
          </div>
        </div>
      </AppDialog>

      {/* Modals bottom sheet for Notes */}
      <JustificationSheet showNotesSheet={showNotesSheet} setShowNotesSheet={setShowNotesSheet} justifyingAbsence={justifyingAbsence} setJustifyingAbsence={setJustifyingAbsence} textoJustificativa={textoJustificativa} setTextoJustificativa={setTextoJustificativa} justificationError={justificationError} setJustificationError={setJustificationError} addingObservation={addingObservation} setAddingObservation={setAddingObservation} textoObservacao={textoObservacao} setTextoObservacao={setTextoObservacao} setIsDirty={setIsDirty} showConfirmJustify={showConfirmJustify} setShowConfirmJustify={setShowConfirmJustify} date={date} isRetroactive={isRetroactive} formatBrDate={formatBrDate} attemptSaveWithDate={attemptSaveWithDate} handleSaveNotes={handleSaveNotes} handleCancelNotes={handleCancelNotes} />

      {/* Popover for Info (Bottom Sheet Style) */}
      <AppDialog
        isOpen={activePopover === "info"}
        onClose={() => setActivePopover(null)}
        title="Entenda os campos"
      >
        <div className="space-y-4 mb-4 text-sm text-on-surface">
          <div className="p-3 bg-surface-container-low rounded-lg">
            <h4 className="font-bold flex items-center gap-2">
              <MaterialSymbol name="public" size={20} className="text-primary" />{" "}
              Transmissão
            </h4>
            <p className="mt-1 text-on-surface-variant">
              Pessoas acompanhando a transmissão através do Zoom ou Youtube.
              Esse número é registrado separadamente, mas entra na soma da
              contagem geral da reunião.
            </p>
          </div>
          <div className="p-3 bg-surface-container-low rounded-lg">
            <h4 className="font-bold flex items-center gap-2">
              <MaterialSymbol name="fact_check" size={20} className="text-primary" />{" "}
              Contagem Manual
            </h4>
            <p className="mt-1 text-on-surface-variant">
              Contagem numérica usada para comparação com a lista nominal. Não é
              somada ao total de participantes.
            </p>
          </div>
        </div>
      </AppDialog>

      {/* Inline Add Member Modal */}
      <AppDialog
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        title="Adicionar Pessoa Rápido"
      >
        <div className="space-y-6">
            <div className="space-y-4">
              <div className="flex bg-surface-container-low p-1 rounded-full" role="group" aria-label="Tipo de cadastro">
                <button type="button" aria-pressed={!newMemberIsVisitor} className={cn("flex-1 min-h-[44px] py-2 text-sm font-semibold rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary", !newMemberIsVisitor ? "bg-surface shadow-sm text-on-surface" : "text-on-surface-variant")} onClick={() => setNewMemberIsVisitor(false)}>Membro</button>
                <button type="button" aria-pressed={newMemberIsVisitor} className={cn("flex-1 min-h-[44px] py-2 text-sm font-semibold rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary", newMemberIsVisitor ? "bg-surface shadow-sm text-on-surface" : "text-on-surface-variant")} onClick={() => setNewMemberIsVisitor(true)}>Visitante</button>
              </div>
              <div>
                <label className="block text-sm font-semibold text-on-surface mb-1">
                  Nome Completo
                </label>
                <Input
                  id="input-quick-member-name"
                  autoCapitalize="words"
                  value={newMemberName}
                  onChange={(e) => setNewMemberName(e.target.value)}
                  onBlur={() => {
                    if (newMemberName.trim()) {
                      setNewMemberName(formatBrazilianPersonName(newMemberName));
                    }
                  }}
                  placeholder={newMemberIsVisitor ? "Nome do visitante" : "Nome do membro"}
                  autoFocus
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-on-surface mb-1">
                    Sexo
                  </label>
                  <Select id="select-quick-member-gender" value={newMemberGender} onChange={(e) => setNewMemberGender(e.target.value as "M" | "F")} options={[{label: "Masculino", value: "M"}, {label: "Feminino", value: "F"}]} />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-on-surface mb-1">
                    Data de Nasc.
                  </label>
                  <Input id="input-quick-member-birth" type="text" inputMode="numeric" placeholder="DD/MM/AAAA" value={newMemberBirth} onChange={(e) => { let val = e.target.value.replace(/\D/g, ""); if (val.length > 2 && val.length <= 4) { val = `${val.slice(0, 2)}/${val.slice(2)}`; } else if (val.length > 4) { val = `${val.slice(0, 2)}/${val.slice(2, 4)}/${val.slice(4, 8)}`; } setNewMemberBirth(val); }} />
                </div>
              </div>
              <PrimaryButton
                id="btn-submit-quick-member"
                className="w-full mt-4"
                isLoading={isAddingMember}
                disabled={!newMemberName.trim() || isAddingMember}
                onClick={handleInlineAddMember}
              >
                {newMemberIsVisitor ? "Salvar visitante" : "Salvar membro"}
              </PrimaryButton>
            </div>
        </div>
      </AppDialog>


      <VisitorForm 
        showVisitorPrompt={showVisitorPrompt} 
        setShowVisitorPrompt={setShowVisitorPrompt} 
        showVisitorForm={showVisitorForm} 
        setShowVisitorForm={setShowVisitorForm} 
        visitors={visitors} 
        setVisitorFormData={setVisitorFormData} 
        visitorFormStep={visitorFormStep} 
        setVisitorFormStep={setVisitorFormStep} 
        visitorForms={visitorForms} 
        setVisitorForms={setVisitorForms} 
        currentVisitorForm={currentVisitorForm} 
        updateCurrentVisitor={updateCurrentVisitor} 
        visitorExitType={visitorExitType} 
        setVisitorExitType={setVisitorExitType} 
        nominalMembers={nominalMembers} 
        onFinish={() => { 
          setIsDirty(false);
          setShowVisitorPrompt(false);
          setShowVisitorForm(false);
          if (pendingSummaryData) { 
            setSummaryData(pendingSummaryData); 
            setPendingSummaryData(null); 
          } else { 
            router.push("/unidade/frequencia"); 
          } 
        }} 
        onSaveAndFinish={handleSaveVisitors} 
      />

      <AttendanceDialogs groupId={groupId} initBlockAction={initBlockAction} setInitBlockAction={setInitBlockAction} handleAlreadyExistsEdit={handleAlreadyExistsEdit} formatBrDate={formatBrDate} setDate={setDate} router={router} duplicateDateRedirect={duplicateDateRedirect} setDuplicateDateRedirect={setDuplicateDateRedirect} invalidDayModal={invalidDayModal} setInvalidDayModal={setInvalidDayModal} futureDateModal={futureDateModal} setFutureDateModal={setFutureDateModal} pendingPreviousModal={pendingPreviousModal} setPendingPreviousModal={setPendingPreviousModal} attemptSaveWithDate={attemptSaveWithDate} date={date} saveValidation={saveValidation} setSaveValidation={setSaveValidation} handleNotSundayUsePrevious={handleNotSundayUsePrevious} handleNotSundayUseNextAvailable={handleNotSundayUseNextAvailable} handleDuplicateEdit={handleDuplicateEdit} handleDuplicateContinue={handleDuplicateContinue} handleDistantOption={handleDistantOption} handleDistantKeep={handleDistantKeep} summaryData={summaryData} setSummaryData={setSummaryData} showLeaveConfirm={showLeaveConfirm} setShowLeaveConfirm={setShowLeaveConfirm} pendingNavigationTarget={pendingNavigationTarget} setPendingNavigationTarget={setPendingNavigationTarget} isEditing={isEditing} setIsDirty={setIsDirty} onDiscardDraft={() => { draftBlockedRef.current = true; if (draftKey) clearAttendanceDraft(draftKey); }} />
    </div>
  );
}
