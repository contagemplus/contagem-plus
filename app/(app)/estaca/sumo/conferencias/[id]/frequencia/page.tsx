'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState, use } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  BackButton,
  Card,
  ConfirmDialog,
  EmptyState,
  FilterChip,
  IconBadge,
  IconButton,
  MaterialSymbol,
  PrimaryButton,
  RouteLoadingView,
  SecondaryButton,
  Select,
  StatusChip,
  SubtleNumber,
  toast,
} from '@/components/design-system';
import { AppDialog } from '@/components/design-system/modals/AppDialog';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { useSafeAuth } from '@/components/auth-provider';
import { useLayoutControls } from '@/components/layout/layout-context';
import { useDbSubscribe } from '@/lib/hooks/useDbSubscribe';
import {
  CONFERENCE_SECTOR_PRESETS,
  CONFERENCE_VISITORS_UNIT_ID,
  DEFAULT_UNIT_STICKER_COLORS,
  canManageStakeConference,
  canRecordStakeConferenceAttendance,
  findDuplicateUnitColors,
  getStakeConferenceDetail,
  recordStakeConferenceAttendanceBatch,
  resyncSundayConferenceAttendanceServer,
  summarizeConferenceSessionContributions,
  updateStakeConference,
} from '@/lib/services/stake-conferences';
import { db } from '@/lib/storage';
import { isSupabaseBackendEnabled } from '@/lib/supabase/config';
import { createSupabaseBrowserClient } from '@/lib/supabase/browser';
import { refreshConferenceAttendanceFromSupabase } from '@/lib/supabase/client-hydrator';
import {
  CONFERENCE_ATTENDANCE_SYNCED_EVENT,
  flushRemoteMutationQueue,
  getPendingConferenceBatchCount,
  toSupabaseUuid,
} from '@/lib/supabase/remote-sync-bridge';
import { SYNC_UPDATED_EVENT } from '@/lib/sync/outbox-store';
import { cn } from '@/lib/utils';

type ViewMode = 'aisle' | 'list';
type ModalityFilter = 'sede' | 'transmission' | 'all';
type RealtimeConnectionState = 'local' | 'connecting' | 'live' | 'reconnecting' | 'offline';

interface UndoEntry {
  unitId: string;
  label: string;
  step: number;
}

interface WakeLockSentinelLike {
  released?: boolean;
  release: () => Promise<void>;
}

const DRAFT_STORAGE_PREFIX = 'conf_att_draft_v2_';
const LEGACY_DRAFT_STORAGE_PREFIX = 'conf_att_draft_';
const SECTOR_STORAGE_PREFIX = 'conf_att_sector_v1_';

function getDraftKey(conferenceId: string, sessionId: string) {
  return `${DRAFT_STORAGE_PREFIX}${conferenceId}_${sessionId}`;
}

function getLegacyDraftKey(conferenceId: string, sessionId: string) {
  return `${LEGACY_DRAFT_STORAGE_PREFIX}${conferenceId}_${sessionId}`;
}

function parseDraftObject(raw: string | null): Record<string, number> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const clean: Record<string, number> = {};
    for (const [key, val] of Object.entries(parsed)) {
      if (typeof val === 'number' && Number.isFinite(val) && val !== 0) {
        clean[key] = Math.trunc(val);
      }
    }
    return clean;
  } catch {
    return {};
  }
}

function readDraftDeltas(conferenceId: string, sessionId: string): Record<string, number> {
  if (typeof window === 'undefined') return {};
  try {
    const durable = parseDraftObject(window.localStorage.getItem(getDraftKey(conferenceId, sessionId)));
    if (Object.keys(durable).length > 0) return durable;
    // Migração suave de rascunho anterior salvo em sessionStorage
    const legacy = parseDraftObject(
      window.sessionStorage.getItem(getLegacyDraftKey(conferenceId, sessionId))
    );
    if (Object.keys(legacy).length > 0) {
      window.localStorage.setItem(getDraftKey(conferenceId, sessionId), JSON.stringify(legacy));
      window.sessionStorage.removeItem(getLegacyDraftKey(conferenceId, sessionId));
      return legacy;
    }
    return {};
  } catch {
    return {};
  }
}

function writeDraftDeltas(conferenceId: string, sessionId: string, deltas: Record<string, number>) {
  if (typeof window === 'undefined') return;
  try {
    const clean: Record<string, number> = {};
    for (const [key, val] of Object.entries(deltas)) {
      if (val !== 0) clean[key] = val;
    }
    const key = getDraftKey(conferenceId, sessionId);
    if (Object.keys(clean).length === 0) {
      window.localStorage.removeItem(key);
      window.sessionStorage.removeItem(getLegacyDraftKey(conferenceId, sessionId));
    } else {
      window.localStorage.setItem(key, JSON.stringify(clean));
    }
  } catch {
    // Ignore storage quota errors
  }
}

function readSavedSector(userId?: string): string {
  if (typeof window === 'undefined') return '';
  try {
    return (window.localStorage.getItem(`${SECTOR_STORAGE_PREFIX}${userId || 'anon'}`) || '').trim();
  } catch {
    return '';
  }
}

function writeSavedSector(userId: string | undefined, sector: string) {
  if (typeof window === 'undefined') return;
  try {
    const key = `${SECTOR_STORAGE_PREFIX}${userId || 'anon'}`;
    if (!sector.trim()) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, sector.trim().slice(0, 80));
  } catch {
    // Ignore storage quota errors
  }
}

function formatContributionTime(iso: string): string {
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return '';
    return dt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function ConferenceAttendanceContent({ conferenceId }: { conferenceId: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedSessionId = searchParams.get('sessionId') || '';

  const { stake, units: stakeUnits } = useStakeScope();
  const { user } = useSafeAuth();
  const { registerNavigationGuard, unregisterNavigationGuard } = useLayoutControls();
  const dbTick = useDbSubscribe();
  const stakeId = stake?.id || 's1';

  const [mounted, setMounted] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [isSupabaseMode, setIsSupabaseMode] = useState(false);
  const [remoteInitialLoading, setRemoteInitialLoading] = useState(false);
  const [realtimeStatus, setRealtimeStatus] = useState<RealtimeConnectionState>('local');
  const [pendingQueueCount, setPendingQueueCount] = useState(0);
  const [contributorsOpen, setContributorsOpen] = useState(false);
  const [selectedSectorPreset, setSelectedSectorPreset] = useState<string>('');
  const [customSectorText, setCustomSectorText] = useState<string>('');
  const [isResyncing, setIsResyncing] = useState(false);

  const [selectedSessionId, setSelectedSessionId] = useState<string>('');
  const [viewMode, setViewMode] = useState<ViewMode>('aisle');
  const [modalityFilter, setModalityFilter] = useState<ModalityFilter>('all');

  const [baseValues, setBaseValues] = useState<Record<string, number>>({});
  const [deltas, setDeltas] = useState<Record<string, number>>({});
  const [undoStack, setUndoStack] = useState<UndoEntry[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  // Confirmação segura para troca de sessão ou saída com contagem não salva
  const [pendingSessionSwitchId, setPendingSessionSwitchId] = useState<string | null>(null);
  const [pendingNavHref, setPendingNavHref] = useState<string | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  // Modal de configuração de cores dos adesivos
  const [colorModalOpen, setColorModalOpen] = useState(false);
  const [tempUnitColors, setTempUnitColors] = useState<Record<string, string>>({});

  // Screen Wake Lock API (mantém tela acesa durante contagem no corredor)
  const [wakeLockSupported, setWakeLockSupported] = useState(false);
  const [wakeLockEnabled, setWakeLockEnabled] = useState(false);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);

  const loadedSessionIdRef = useRef<string>('');
  const [hydratedSessionId, setHydratedSessionId] = useState<string>('');

  useEffect(() => {
    setMounted(true);
    setWakeLockSupported(typeof navigator !== 'undefined' && 'wakeLock' in navigator);
    setIsSupabaseMode(isSupabaseBackendEnabled());
  }, []);

  // Restaura setor preferido do líder para agilizar contagem em múltiplos aparelhos
  useEffect(() => {
    if (!mounted) return;
    const saved = readSavedSector(user?.id);
    if (!saved) {
      setSelectedSectorPreset('');
      setCustomSectorText('');
      return;
    }
    const isPreset = (CONFERENCE_SECTOR_PRESETS as readonly string[]).includes(saved);
    if (isPreset) {
      setSelectedSectorPreset(saved);
      setCustomSectorText('');
    } else {
      setSelectedSectorPreset('__custom__');
      setCustomSectorText(saved);
    }
  }, [mounted, user?.id]);

  const effectiveSectorLabel = useMemo(() => {
    if (selectedSectorPreset === '__custom__') {
      return customSectorText.trim().slice(0, 80);
    }
    return selectedSectorPreset.trim().slice(0, 80);
  }, [selectedSectorPreset, customSectorText]);

  const handleSectorPresetChange = useCallback(
    (preset: string) => {
      setSelectedSectorPreset(preset);
      if (preset !== '__custom__') {
        setCustomSectorText('');
        writeSavedSector(user?.id, preset);
      } else {
        writeSavedSector(user?.id, customSectorText);
      }
    },
    [user?.id, customSectorText]
  );

  const handleCustomSectorChange = useCallback(
    (value: string) => {
      const trimmed = value.slice(0, 80);
      setCustomSectorText(trimmed);
      writeSavedSector(user?.id, trimmed);
    },
    [user?.id]
  );

  const updatePendingCount = useCallback(() => {
    if (!isSupabaseBackendEnabled()) {
      setPendingQueueCount(0);
      return;
    }
    setPendingQueueCount(getPendingConferenceBatchCount(user?.id, conferenceId));
  }, [user?.id, conferenceId]);

  // Carregamento direto por URL + assinatura Realtime (sem apagar deltas locais)
  useEffect(() => {
    if (!mounted || !conferenceId || !isSupabaseMode) {
      setRealtimeStatus('local');
      setPendingQueueCount(0);
      return;
    }

    let cancelled = false;
    let debounceTimer: number | null = null;
    let fallbackPollTimer: number | null = null;
    let currentChannelState: RealtimeConnectionState =
      typeof navigator !== 'undefined' && navigator.onLine === false
        ? 'offline'
        : 'connecting';

    const client = createSupabaseBrowserClient();
    const resolvedConferenceUuid = toSupabaseUuid(conferenceId);

    const hasLocalConference = Boolean(getStakeConferenceDetail(conferenceId).conference);
    if (!hasLocalConference) {
      setRemoteInitialLoading(true);
    }

    const performRemoteRefresh = async (clearInitialLoader = false) => {
      if (cancelled) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setRealtimeStatus('offline');
        if (clearInitialLoader) setRemoteInitialLoading(false);
        return;
      }
      const res = await refreshConferenceAttendanceFromSupabase(conferenceId, client);
      if (!cancelled) {
        if (res.ok) {
          setRefreshKey((k) => k + 1);
        }
        if (clearInitialLoader) {
          setRemoteInitialLoading(false);
        }
      }
    };

    const scheduleDebouncedRefresh = () => {
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
      }
      debounceTimer = window.setTimeout(() => {
        debounceTimer = null;
        void performRemoteRefresh(false);
      }, 300);
    };

    setRealtimeStatus(currentChannelState);
    updatePendingCount();
    void performRemoteRefresh(true);

    const channel = client
      .channel(`conference-attendance:${resolvedConferenceUuid}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'conference_attendance_entries',
          filter: `conference_id=eq.${resolvedConferenceUuid}`,
        },
        () => {
          scheduleDebouncedRefresh();
        }
      )
      .subscribe((status) => {
        if (cancelled) return;
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          currentChannelState = 'offline';
        } else if (status === 'SUBSCRIBED') {
          currentChannelState = 'live';
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          currentChannelState = 'reconnecting';
        } else {
          currentChannelState = 'connecting';
        }
        setRealtimeStatus(currentChannelState);
      });

    // Polling de segurança apenas quando não estiver em tempo real ativo
    fallbackPollTimer = window.setInterval(() => {
      if (cancelled) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      if (currentChannelState !== 'live') {
        void performRemoteRefresh(false);
      }
    }, 20000);

    const handleOnline = () => {
      if (cancelled) return;
      setRealtimeStatus('reconnecting');
      void flushRemoteMutationQueue(user?.id).finally(() => {
        updatePendingCount();
        void performRemoteRefresh(false);
      });
    };

    const handleOffline = () => {
      if (cancelled) return;
      currentChannelState = 'offline';
      setRealtimeStatus('offline');
      updatePendingCount();
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && navigator.onLine !== false) {
        updatePendingCount();
        void performRemoteRefresh(false);
      }
    };

    const handleSyncUpdated = () => {
      updatePendingCount();
    };

    const handleBatchSynced = (ev: Event) => {
      const detail = (ev as CustomEvent<{ conferenceId?: string }>).detail;
      if (!detail?.conferenceId || detail.conferenceId === conferenceId) {
        updatePendingCount();
        scheduleDebouncedRefresh();
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener(SYNC_UPDATED_EVENT, handleSyncUpdated);
    window.addEventListener(CONFERENCE_ATTENDANCE_SYNCED_EVENT, handleBatchSynced);

    return () => {
      cancelled = true;
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      if (fallbackPollTimer !== null) window.clearInterval(fallbackPollTimer);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener(SYNC_UPDATED_EVENT, handleSyncUpdated);
      window.removeEventListener(CONFERENCE_ATTENDANCE_SYNCED_EVENT, handleBatchSynced);
      void client.removeChannel(channel);
    };
  }, [mounted, conferenceId, isSupabaseMode, user?.id, updatePendingCount]);

  const canRecord = useMemo(() => {
    void dbTick;
    return Boolean(user && canRecordStakeConferenceAttendance(user, stakeId));
  }, [user, stakeId, dbTick]);

  const canConfigureColors = useMemo(() => {
    void dbTick;
    return Boolean(user && canManageStakeConference(user, stakeId));
  }, [user, stakeId, dbTick]);

  const detail = useMemo(() => {
    void refreshKey;
    void dbTick;
    if (!mounted || !conferenceId) return null;
    return getStakeConferenceDetail(conferenceId);
  }, [mounted, conferenceId, refreshKey, dbTick]);

  const conference = detail?.conference;
  const allSessions = useMemo(() => detail?.sessions ?? [], [detail?.sessions]);
  const attendances = useMemo(() => detail?.attendances ?? [], [detail?.attendances]);
  const allEntries = useMemo(() => detail?.entries ?? [], [detail?.entries]);
  const transmissions = useMemo(() => detail?.transmissions ?? [], [detail?.transmissions]);

  const formalSessions = useMemo(() => {
    return allSessions.filter((s) => s.type !== 'opening_event');
  }, [allSessions]);

  // Define sessão inicial (priorizando ?sessionId=... e depois Sessão Geral)
  useEffect(() => {
    if (formalSessions.length === 0 || selectedSessionId) return;
    if (requestedSessionId && formalSessions.some((s) => s.id === requestedSessionId)) {
      setSelectedSessionId(requestedSessionId);
      return;
    }
    const general = formalSessions.find((s) => s.type === 'general_session');
    setSelectedSessionId(general ? general.id : formalSessions[0].id);
  }, [formalSessions, selectedSessionId, requestedSessionId]);

  const activeSession = useMemo(() => {
    if (!selectedSessionId) return undefined;
    return formalSessions.find((s) => s.id === selectedSessionId) || formalSessions[0];
  }, [formalSessions, selectedSessionId]);

  // Unidades ativas da estaca ordenadas alfabeticamente
  const activeUnits = useMemo(() => {
    void dbTick;
    const base =
      stakeUnits && stakeUnits.length > 0
        ? stakeUnits
        : db.getUnitsByStake(stakeId);
    return base
      .filter((u) => u.active !== false)
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }, [stakeUnits, stakeId, dbTick]);

  const transmissionMap = useMemo(() => {
    const map = new Map<string, { isTransmission: boolean; responsibleLeaderName?: string }>();
    transmissions.forEach((t) =>
      map.set(t.unitId, {
        isTransmission: t.isTransmission,
        responsibleLeaderName: t.responsibleLeaderName,
      })
    );
    return map;
  }, [transmissions]);

  const unitColors = useMemo(() => {
    const map: Record<string, string> = { ...(conference?.unitColors || {}) };
    activeUnits.forEach((u, idx) => {
      if (!map[u.id]) {
        const option = DEFAULT_UNIT_STICKER_COLORS[idx % DEFAULT_UNIT_STICKER_COLORS.length];
        map[u.id] = option.name;
      }
    });
    return map;
  }, [conference?.unitColors, activeUnits]);

  const isSundayGeneralSession = useMemo(() => {
    if (!activeSession) return false;
    return activeSession.type === 'general_session';
  }, [activeSession]);

  const activeSessionIsSunday = useMemo(() => {
    if (!activeSession?.date) return false;
    try {
      const [y, m, d] = activeSession.date.split('-').map(Number);
      return new Date(y, m - 1, d).getDay() === 0;
    } catch {
      return false;
    }
  }, [activeSession]);

  const transmissionUnitsCount = useMemo(
    () => activeUnits.filter((u) => transmissionMap.get(u.id)?.isTransmission).length,
    [activeUnits, transmissionMap]
  );

  const sedeUnitsCount = Math.max(0, activeUnits.length - transmissionUnitsCount);

  // Ajusta filtro padrão de modalidade ao trocar de sessão
  const activeSessionId = activeSession?.id;
  const activeSessionType = activeSession?.type;
  useEffect(() => {
    if (!activeSessionId) return;
    if (activeSessionType === 'general_session' && transmissionUnitsCount > 0) {
      setModalityFilter('sede');
    } else {
      setModalityFilter('all');
    }
  }, [activeSessionId, activeSessionType, transmissionUnitsCount]);

  // Carrega baseValues sem sobrescrever deltas em curso quando houver refresh do mesmo sessionId
  useEffect(() => {
    if (!activeSession) return;

    const values: Record<string, number> = {};
    activeUnits.forEach((u) => {
      const item = attendances.find(
        (a) => a.sessionId === activeSession.id && a.unitId === u.id
      );
      values[u.id] = item?.quantity || 0;
    });
    const visitorItem = attendances.find(
      (a) => a.sessionId === activeSession.id && a.unitId === CONFERENCE_VISITORS_UNIT_ID
    );
    values[CONFERENCE_VISITORS_UNIT_ID] = visitorItem?.quantity || 0;

    setBaseValues(values);

    if (loadedSessionIdRef.current !== activeSession.id) {
      loadedSessionIdRef.current = activeSession.id;
      const restored = readDraftDeltas(conferenceId, activeSession.id);
      setDeltas(restored);
      setUndoStack([]);
      setHydratedSessionId(activeSession.id);
    }
  }, [activeSession, attendances, activeUnits, conferenceId]);

  // Persiste rascunho local dos deltas na sessão do navegador somente após restaurar a sessão ativa
  useEffect(() => {
    if (!activeSession || hydratedSessionId !== activeSession.id) return;
    writeDraftDeltas(conferenceId, activeSession.id, deltas);
  }, [conferenceId, activeSession, hydratedSessionId, deltas]);

  // Totais por unidade e gerais
  const unitDisplayIds = useMemo(
    () => [...activeUnits.map((u) => u.id), CONFERENCE_VISITORS_UNIT_ID],
    [activeUnits]
  );

  const attendanceValues = useMemo(() => {
    const res: Record<string, number> = {};
    unitDisplayIds.forEach((id) => {
      const base = baseValues[id] || 0;
      const delta = deltas[id] || 0;
      res[id] = Math.max(0, base + delta);
    });
    return res;
  }, [unitDisplayIds, baseValues, deltas]);

  const baseSessionTotal = useMemo(() => {
    return unitDisplayIds.reduce((sum, id) => sum + (baseValues[id] || 0), 0);
  }, [unitDisplayIds, baseValues]);

  const currentSessionTotal = useMemo(() => {
    return unitDisplayIds.reduce((sum, id) => sum + (attendanceValues[id] || 0), 0);
  }, [unitDisplayIds, attendanceValues]);

  const pendingStats = useMemo(() => {
    let unitsChanged = 0;
    let netDelta = 0;
    for (const val of Object.values(deltas)) {
      if (val !== 0) {
        unitsChanged++;
        netDelta += val;
      }
    }
    return { unitsChanged, netDelta, hasPending: unitsChanged > 0 };
  }, [deltas]);

  const hasPendingModifications = pendingStats.hasPending;

  const activeSessionEntries = useMemo(() => {
    if (!activeSession) return [];
    return allEntries.filter((entry) => entry.sessionId === activeSession.id);
  }, [allEntries, activeSession]);

  const contributorSummaries = useMemo(
    () => summarizeConferenceSessionContributions(activeSessionEntries),
    [activeSessionEntries]
  );

  // Totais salvos por sessão para exibir nas abas
  const sessionTotalsMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const sess of formalSessions) {
      const sum = attendances
        .filter((a) => a.sessionId === sess.id)
        .reduce((acc, a) => acc + (a.quantity || 0), 0);
      map.set(sess.id, sum);
    }
    return map;
  }, [formalSessions, attendances]);

  // Proteção contra perda acidental de contagem não salva (BottomNav + fechar aba)
  useEffect(() => {
    if (!hasPendingModifications) {
      unregisterNavigationGuard();
      return;
    }

    registerNavigationGuard((href: string) => {
      setPendingNavHref(href);
      return false;
    });

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      unregisterNavigationGuard();
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [hasPendingModifications, registerNavigationGuard, unregisterNavigationGuard]);

  // Wake Lock gerenciamento seguro
  const releaseWakeLock = useCallback(async () => {
    try {
      if (wakeLockRef.current && !wakeLockRef.current.released) {
        await wakeLockRef.current.release();
      }
    } catch {
      // Ignore release errors
    } finally {
      wakeLockRef.current = null;
    }
  }, []);

  const acquireWakeLock = useCallback(async () => {
    if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) return false;
    try {
      const navWithWakeLock = navigator as Navigator & {
        wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
      };
      if (!navWithWakeLock.wakeLock) return false;
      const sentinel = await navWithWakeLock.wakeLock.request('screen');
      wakeLockRef.current = sentinel;
      return true;
    } catch {
      return false;
    }
  }, []);

  useEffect(() => {
    if (!wakeLockEnabled) {
      void releaseWakeLock();
      return;
    }

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && wakeLockEnabled) {
        void acquireWakeLock();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      void releaseWakeLock();
    };
  }, [wakeLockEnabled, acquireWakeLock, releaseWakeLock]);

  const handleToggleWakeLock = async () => {
    if (wakeLockEnabled) {
      setWakeLockEnabled(false);
      await releaseWakeLock();
      toast.info('Bloqueio automático da tela restaurado.');
      return;
    }
    const ok = await acquireWakeLock();
    if (ok) {
      setWakeLockEnabled(true);
      toast.success('Tela mantida acesa para contagem no corredor.');
    } else {
      toast.info('Este navegador não permitiu manter a tela ativa.');
    }
  };

  // Ações de contagem
  const triggerVibration = (step: number) => {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    try {
      if (step >= 5) {
        navigator.vibrate([15, 25, 15]);
      } else if (step > 0) {
        navigator.vibrate(15);
      } else {
        navigator.vibrate(10);
      }
    } catch {
      // Ignore vibration errors
    }
  };

  const handleStep = (unitId: string, label: string, step: number, allowNegativeDelta: boolean) => {
    if (!canRecord) return;
    const base = baseValues[unitId] || 0;
    const currentDelta = deltas[unitId] || 0;
    const nextDelta = currentDelta + step;

    if (!allowNegativeDelta && nextDelta < 0) return;
    if (base + nextDelta < 0) return;

    triggerVibration(step);
    setDeltas((prev) => ({
      ...prev,
      [unitId]: nextDelta,
    }));
    setUndoStack((prev) => [...prev.slice(-29), { unitId, label, step }]);
  };

  const handleAdditiveInputChange = (unitId: string, rawVal: string) => {
    if (!canRecord) return;
    const parsed = rawVal.trim() === '' ? 0 : Math.max(0, parseInt(rawVal, 10) || 0);
    setDeltas((prev) => ({
      ...prev,
      [unitId]: parsed,
    }));
  };

  const handleUndoLast = () => {
    if (undoStack.length === 0) return;
    const last = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setDeltas((prev) => {
      const current = prev[last.unitId] || 0;
      const base = baseValues[last.unitId] || 0;
      const reverted = Math.max(-base, current - last.step);
      return {
        ...prev,
        [last.unitId]: reverted,
      };
    });
    toast.info(`Desfeito ${last.step > 0 ? `+${last.step}` : last.step} em ${last.label}`);
  };

  const handleDiscardDeltas = () => {
    if (!activeSession) return;
    setDeltas({});
    setUndoStack([]);
    writeDraftDeltas(conferenceId, activeSession.id, {});
    setConfirmClearOpen(false);
    toast.info('Contagem não salva descartada.');
  };

  const handleSaveAttendance = () => {
    if (!conferenceId || !activeSession || !canRecord) return;
    setIsSaving(true);
    try {
      const activeDeltas: Record<string, number> = {};
      let totalModified = 0;
      for (const [unitId, delta] of Object.entries(deltas)) {
        if (delta !== 0) {
          activeDeltas[unitId] = delta;
          totalModified++;
        }
      }

      if (totalModified === 0) {
        toast.info('Nenhuma nova alteração pendente para salvar.');
        setIsSaving(false);
        return;
      }

      const matchedAccount = user
        ? db
            .getUserAccounts()
            .find((a) => a.id === user.id || a.username === user.username)
        : undefined;
      const recordedByDisplayName =
        matchedAccount?.memberName?.trim() || user?.username || 'Líder da Estaca';

      const result = recordStakeConferenceAttendanceBatch({
        conferenceId,
        sessionId: activeSession.id,
        deltas: activeDeltas,
        recordedByUserId: user?.id,
        recordedByName: recordedByDisplayName,
        sectorLabel: effectiveSectorLabel || undefined,
      });

      if (result.queuedOffline) {
        toast.info(
          'Salvo na fila offline — será enviado automaticamente ao recuperar sinal.'
        );
      } else if (isSundayGeneralSession) {
        if (result.sundaySyncedUnits > 0) {
          toast.success(
            `Contagem somada e integrada à frequência dominical de ${result.sundaySyncedUnits} unidades!`
          );
        } else if (!activeSessionIsSunday) {
          toast.success(
            `Contagem da ${activeSession.title} salva! (ajuste a data para um domingo para sincronizar)`
          );
        } else {
          toast.success(`Contagem da ${activeSession.title} somada e salva!`);
        }
      } else {
        toast.success(`Frequência da ${activeSession.title} somada e salva!`);
      }

      setDeltas({});
      setUndoStack([]);
      writeDraftDeltas(conferenceId, activeSession.id, {});
      updatePendingCount();
      setRefreshKey((k) => k + 1);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao salvar frequência.';
      toast.error(msg);
    } finally {
      setIsSaving(false);
    }
  };

  const handleResyncSunday = async () => {
    if (!conferenceId || !activeSession || !canConfigureColors || isResyncing) return;
    setIsResyncing(true);
    try {
      const syncResult = await resyncSundayConferenceAttendanceServer(
        conferenceId,
        activeSession.id,
        {
          stakeId: conference?.stakeId,
          rpcClient: isSupabaseMode ? createSupabaseBrowserClient() : undefined,
        }
      );
      if (syncResult.synced) {
        toast.success(
          `Frequência dominical re-sincronizada para ${syncResult.count} unidades!`
        );
      } else {
        toast.info(syncResult.reason || 'Não foi possível sincronizar esta sessão.');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao sincronizar unidades.';
      toast.error(msg);
    } finally {
      setIsResyncing(false);
    }
  };

  // Troca de sessão com diálogo acessível
  const handleSelectSession = (nextSessionId: string) => {
    if (nextSessionId === selectedSessionId) return;
    if (hasPendingModifications) {
      setPendingSessionSwitchId(nextSessionId);
    } else {
      setSelectedSessionId(nextSessionId);
    }
  };

  const handleConfirmSessionSwitch = () => {
    if (!pendingSessionSwitchId) return;
    if (activeSession) {
      writeDraftDeltas(conferenceId, activeSession.id, {});
    }
    setDeltas({});
    setUndoStack([]);
    setSelectedSessionId(pendingSessionSwitchId);
    setPendingSessionSwitchId(null);
  };

  const handleConfirmLeaveNavigation = () => {
    if (!pendingNavHref) return;
    const target = pendingNavHref;
    if (activeSession) {
      writeDraftDeltas(conferenceId, activeSession.id, {});
    }
    setDeltas({});
    setUndoStack([]);
    setPendingNavHref(null);
    unregisterNavigationGuard();
    router.push(target);
  };

  // Configuração de cores dos adesivos
  const handleOpenColorModal = () => {
    if (!canConfigureColors) return;
    setTempUnitColors({ ...unitColors });
    setColorModalOpen(true);
  };

  const handleDistributeUniqueColors = () => {
    const next: Record<string, string> = {};
    activeUnits.forEach((u, idx) => {
      next[u.id] =
        DEFAULT_UNIT_STICKER_COLORS[idx % DEFAULT_UNIT_STICKER_COLORS.length].name;
    });
    setTempUnitColors(next);
  };

  const handleSaveColors = () => {
    if (!conference || !canConfigureColors) return;
    try {
      updateStakeConference({
        ...conference,
        unitColors: tempUnitColors,
      });
      toast.success('Cores dos adesivos atualizadas para esta conferência!');
      setColorModalOpen(false);
      setRefreshKey((k) => k + 1);
    } catch {
      toast.error('Erro ao salvar cores.');
    }
  };

  const duplicateColorWarnings = useMemo(() => {
    return findDuplicateUnitColors(tempUnitColors, activeUnits);
  }, [tempUnitColors, activeUnits]);

  const getColorMeta = (colorName: string) => {
    return (
      DEFAULT_UNIT_STICKER_COLORS.find(
        (c) => c.name.toLowerCase() === colorName.toLowerCase()
      ) || DEFAULT_UNIT_STICKER_COLORS[0]
    );
  };

  // Unidades filtradas pela aba de modalidade (Presencial Sede vs Transmissão)
  const visibleUnits = useMemo(() => {
    if (!isSundayGeneralSession || modalityFilter === 'all') {
      return activeUnits;
    }
    return activeUnits.filter((u) => {
      const isTrans = transmissionMap.get(u.id)?.isTransmission ?? false;
      return modalityFilter === 'transmission' ? isTrans : !isTrans;
    });
  }, [activeUnits, isSundayGeneralSession, modalityFilter, transmissionMap]);

  const showVisitorsCard = !isSundayGeneralSession || modalityFilter !== 'transmission';

  if (!mounted || (remoteInitialLoading && !conference)) {
    return (
      <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
        <div className="pt-1">
          <BackButton href={`/estaca/sumo/conferencias/${conferenceId}`} />
        </div>
        <RouteLoadingView title="Carregando frequência da conferência..." variant="detail" />
      </div>
    );
  }

  if (!conference) {
    return (
      <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
        <div className="pt-1">
          <BackButton href="/estaca/sumo/conferencias" />
        </div>
        <EmptyState
          icon="event_busy"
          title="Conferência não encontrada"
          description="Não foi possível localizar esta conferência neste dispositivo. Verifique se ela já foi criada ou acesse pela lista de conferências."
          action={
            <PrimaryButton
              type="button"
              onClick={() => router.push('/estaca/sumo/conferencias')}
              iconLeft="arrow_back"
            >
              Ir para Conferências
            </PrimaryButton>
          }
        />
      </div>
    );
  }

  const lastUndo = undoStack.length > 0 ? undoStack[undoStack.length - 1] : null;
  const visitorsBase = baseValues[CONFERENCE_VISITORS_UNIT_ID] || 0;
  const visitorsDelta = deltas[CONFERENCE_VISITORS_UNIT_ID] || 0;
  const visitorsTotal = attendanceValues[CONFERENCE_VISITORS_UNIT_ID] || 0;

  return (
    <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto min-w-0">
      {/* Botão Voltar */}
      <div className="pt-1">
        <BackButton
          href={`/estaca/sumo/conferencias/${conferenceId}`}
          onClick={(e) => {
            if (hasPendingModifications) {
              e.preventDefault();
              setPendingNavHref(`/estaca/sumo/conferencias/${conferenceId}`);
            }
          }}
        />
      </div>

      {/* Cabeçalho compacto mobile-first */}
      <header className="pb-3 border-b border-outline-variant/30 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="typography-caption font-bold uppercase tracking-wider text-management truncate">
            {conference.title}
          </span>
          {realtimeStatus === 'live' && (
            <StatusChip size="sm" variant="success" icon="wifi" label="Ao vivo" />
          )}
          {realtimeStatus === 'offline' && (
            <StatusChip
              size="sm"
              variant="warning"
              icon="wifi_off"
              label={
                pendingQueueCount > 0
                  ? `Offline · ${pendingQueueCount} na fila`
                  : 'Offline · salvo no aparelho'
              }
            />
          )}
          {(realtimeStatus === 'connecting' || realtimeStatus === 'reconnecting') && (
            <StatusChip
              size="sm"
              variant="warning"
              icon="sync"
              label={
                pendingQueueCount > 0
                  ? `Reconectando · ${pendingQueueCount} na fila`
                  : realtimeStatus === 'connecting'
                  ? 'Conectando...'
                  : 'Reconectando...'
              }
            />
          )}
          {realtimeStatus === 'local' && (
            <StatusChip size="sm" variant="neutral" icon="devices" label="Modo local" />
          )}
        </div>
        <h1 className="typography-headline text-on-surface">
          Frequência das Sessões
        </h1>
        <p className="typography-body-sm text-on-surface-variant">
          Contagem por adesivos coloridos no corredor, com soma segura sem sobrescrever outros líderes.
        </p>

        {(wakeLockSupported || canConfigureColors) && (
          <div className="flex flex-wrap items-center gap-2 pt-2">
            {canConfigureColors && (
              <SecondaryButton
                type="button"
                onClick={handleOpenColorModal}
                iconLeft="palette"
                className="px-3.5 text-xs font-semibold"
              >
                Adesivos
              </SecondaryButton>
            )}

            {wakeLockSupported && (
              <SecondaryButton
                type="button"
                onClick={handleToggleWakeLock}
                iconLeft={wakeLockEnabled ? 'visibility' : 'bedtime_off'}
                aria-pressed={wakeLockEnabled}
                className={cn(
                  'px-3.5 text-xs font-semibold',
                  wakeLockEnabled &&
                    'bg-info-container text-on-info-container border border-info-border hover:bg-info-container'
                )}
              >
                {wakeLockEnabled ? 'Tela ativa' : 'Manter tela'}
              </SecondaryButton>
            )}
          </div>
        )}
      </header>

      {/* Aviso de leitura caso usuário não tenha permissão */}
      {!canRecord && (
        <div
          role="status"
          className="flex items-start sm:items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-info-container text-on-info-container border border-info-border/70 text-xs font-medium"
        >
          <MaterialSymbol name="info" size={18} className="shrink-0 mt-0.5 sm:mt-0" />
          <span>
            Visualização em modo consulta. Apenas membros autorizados da Estaca podem registrar frequência.
          </span>
        </div>
      )}

      {/* Seletor de Sessões */}
      {formalSessions.length === 0 ? (
        <EmptyState
          icon="event_note"
          title="Nenhuma sessão formal cadastrada"
          description="Cadastre as sessões na página da conferência antes de lançar a frequência."
        />
      ) : (
        <>
          <div
            className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar"
            role="tablist"
            aria-label="Sessões da conferência"
          >
            {formalSessions.map((sess) => {
              const isSelected = sess.id === activeSession?.id;
              const isGeneral = sess.type === 'general_session';
              const sessSavedTotal = sessionTotalsMap.get(sess.id) || 0;

              return (
                <button
                  key={sess.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => handleSelectSession(sess.id)}
                  className={cn(
                    'min-h-[44px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 cursor-pointer border select-none shrink-0',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1',
                    isSelected
                      ? 'bg-primary-container text-on-primary-container border-primary/40 shadow-xs'
                      : 'bg-surface text-on-surface-variant border-outline-variant hover:bg-surface-container-low hover:text-on-surface'
                  )}
                >
                  <MaterialSymbol
                    name={isGeneral ? 'verified' : 'calendar_month'}
                    size={18}
                    className="shrink-0"
                  />
                  <span className="whitespace-nowrap">{sess.title}</span>
                  {isGeneral && (
                    <StatusChip size="sm" variant="success" label="Dominical" />
                  )}
                  {sessSavedTotal > 0 && (
                    <span className="px-2 py-0.5 rounded-full text-xs font-bold tabular-nums bg-surface text-on-surface border border-outline-variant/60">
                      {sessSavedTotal}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Banner compacto de integração */}
          {isSundayGeneralSession ? (
            <div className="px-3.5 py-2.5 rounded-xl bg-success-container text-on-success-container border border-success-border/70 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <MaterialSymbol name="sync" size={18} className="shrink-0" />
                <span className="leading-snug">
                  <strong>Integração Dominical:</strong> ao salvar, a contagem alimenta automaticamente a frequência de {activeSession?.date} nas unidades
                  {!activeSessionIsSunday && ' (ajuste a data para um domingo para sincronizar)'}.
                </span>
              </div>
              {canConfigureColors && !hasPendingModifications && baseSessionTotal > 0 && activeSessionIsSunday && (
                <button
                  type="button"
                  disabled={isResyncing}
                  onClick={() => void handleResyncSunday()}
                  className="min-h-[44px] px-3 py-1 rounded-lg bg-surface text-on-success-container border border-success-border font-bold text-xs shrink-0 hover:bg-surface-container-low cursor-pointer disabled:opacity-50 self-start sm:self-auto"
                >
                  {isResyncing ? 'Sincronizando...' : 'Re-sincronizar unidades'}
                </button>
              )}
            </div>
          ) : (
            <div className="px-3.5 py-2.5 rounded-xl bg-neutral-container text-on-neutral-container border border-neutral-border/80 text-xs flex items-center gap-2.5">
              <MaterialSymbol name="info" size={18} className="shrink-0" />
              <span>
                Fica registrada apenas no histórico desta conferência (não altera as atas dominicais das unidades).
              </span>
            </div>
          )}

          {/* Painel Resumo + Alternância de Modo e Filtro */}
          <Card className="p-4 bg-surface border border-outline-variant/40 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="space-y-1 min-w-0" aria-live="polite">
                <span className="typography-caption font-bold uppercase tracking-wider text-on-surface-variant block truncate">
                  {activeSession?.title} · Total ao vivo
                </span>
                <div className="flex flex-wrap items-baseline gap-2.5">
                  <p className="text-3xl font-extrabold text-management tabular-nums leading-none">
                    <SubtleNumber value={currentSessionTotal} />
                  </p>
                  <span className="text-sm font-semibold text-on-surface-variant">
                    participantes
                  </span>
                  {hasPendingModifications && (
                    <StatusChip
                      size="sm"
                      variant={pendingStats.netDelta >= 0 ? 'info' : 'error'}
                      icon="edit_note"
                      label={`${pendingStats.netDelta > 0 ? `+${pendingStats.netDelta}` : pendingStats.netDelta} neste aparelho`}
                    />
                  )}
                </div>
              </div>

              {canRecord && (
                <PrimaryButton
                  type="button"
                  onClick={handleSaveAttendance}
                  iconLeft="save"
                  disabled={isSaving || !hasPendingModifications}
                  className="w-full sm:w-auto font-bold shrink-0"
                >
                  {isSaving
                    ? 'Salvando...'
                    : hasPendingModifications
                    ? 'Salvar contagem'
                    : 'Tudo salvo'}
                </PrimaryButton>
              )}
            </div>

            {/* Controles de Modo de Contagem + Filtro Sede/Transmissão */}
            <div className="pt-3 border-t border-outline-variant/25 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 flex-wrap">
                <FilterChip
                  label="Modo Corredor"
                  isSelected={viewMode === 'aisle'}
                  onClick={() => setViewMode('aisle')}
                  className="min-h-[44px]"
                />
                <FilterChip
                  label="Modo Lista"
                  isSelected={viewMode === 'list'}
                  onClick={() => setViewMode('list')}
                  className="min-h-[44px]"
                />
              </div>

              {isSundayGeneralSession && transmissionUnitsCount > 0 && (
                <div className="flex items-center gap-2 flex-wrap">
                  <FilterChip
                    label={`Na Sede (${sedeUnitsCount})`}
                    isSelected={modalityFilter === 'sede'}
                    onClick={() => setModalityFilter('sede')}
                    className="min-h-[44px]"
                  />
                  <FilterChip
                    label={`Transmissão (${transmissionUnitsCount})`}
                    isSelected={modalityFilter === 'transmission'}
                    onClick={() => setModalityFilter('transmission')}
                    className="min-h-[44px]"
                  />
                  <FilterChip
                    label="Todas"
                    isSelected={modalityFilter === 'all'}
                    onClick={() => setModalityFilter('all')}
                    className="min-h-[44px]"
                  />
                </div>
              )}
            </div>

            {/* Seletor opcional de corredor/setor para evitar contagem dupla */}
            {canRecord && (
              <div className="pt-3 border-t border-outline-variant/25 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="typography-caption font-bold uppercase tracking-wider text-on-surface-variant">
                    Seu setor nesta sessão (opcional)
                  </span>
                  {effectiveSectorLabel && (
                    <span className="typography-caption font-semibold text-management">
                      Identificado como: {effectiveSectorLabel}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                  <FilterChip
                    label="Sem setor"
                    isSelected={selectedSectorPreset === ''}
                    onClick={() => handleSectorPresetChange('')}
                    className="min-h-[44px] shrink-0"
                  />
                  {CONFERENCE_SECTOR_PRESETS.map((preset) => (
                    <FilterChip
                      key={preset}
                      label={preset}
                      isSelected={selectedSectorPreset === preset}
                      onClick={() => handleSectorPresetChange(preset)}
                      className="min-h-[44px] shrink-0"
                    />
                  ))}
                  <FilterChip
                    label="Outro"
                    isSelected={selectedSectorPreset === '__custom__'}
                    onClick={() => handleSectorPresetChange('__custom__')}
                    className="min-h-[44px] shrink-0"
                  />
                </div>

                {selectedSectorPreset === '__custom__' && (
                  <input
                    type="text"
                    maxLength={80}
                    value={customSectorText}
                    onChange={(e) => handleCustomSectorChange(e.target.value)}
                    placeholder="Ex.: Mezanino, Sala de Mães, Capela..."
                    aria-label="Nome do setor personalizado"
                    className="w-full sm:max-w-sm min-h-[44px] px-3.5 rounded-xl border border-outline-variant bg-surface text-sm text-on-surface placeholder:text-on-surface-variant focus:border-management focus:ring-2 focus:ring-management/20 focus:outline-none"
                  />
                )}
              </div>
            )}
          </Card>

          {/* Resumo expansível de quem e quais setores já contribuíram na sessão */}
          {contributorSummaries.length > 0 && (
            <Card className="bg-surface border border-outline-variant/40 overflow-hidden">
              <h3 className="m-0">
                <button
                  type="button"
                  aria-expanded={contributorsOpen}
                  onClick={() => setContributorsOpen((prev) => !prev)}
                  className="w-full min-h-[48px] px-4 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-surface-container-low/60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span className="w-8 h-8 rounded-full bg-info-container text-on-info-container flex items-center justify-center shrink-0">
                      <MaterialSymbol name="group" size={18} />
                    </span>
                    <span className="text-xs sm:text-sm font-bold text-on-surface truncate">
                      Contribuições na sessão ({contributorSummaries.length}{' '}
                      {contributorSummaries.length === 1 ? 'registro' : 'registros'})
                    </span>
                  </span>
                  <MaterialSymbol
                    name={contributorsOpen ? 'expand_less' : 'expand_more'}
                    size={20}
                    className="text-on-surface-variant shrink-0"
                  />
                </button>
              </h3>

              {contributorsOpen && (
                <div className="border-t border-outline-variant/25 divide-y divide-outline-variant/20">
                  {contributorSummaries.map((item) => {
                    const timeStr = formatContributionTime(item.lastCreatedAt);
                    return (
                      <div
                        key={item.key}
                        className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-on-surface">
                              {item.recordedByName}
                            </span>
                            {item.sectorLabel && (
                              <StatusChip size="sm" variant="info" label={item.sectorLabel} />
                            )}
                          </div>
                          <p className="text-xs text-on-surface-variant tabular-nums">
                            {item.entryCount}{' '}
                            {item.entryCount === 1 ? 'lançamento' : 'lançamentos'}
                            {timeStr ? ` · último às ${timeStr}` : ''}
                          </p>
                        </div>

                        <StatusChip
                          size="sm"
                          variant={item.totalAdded >= 0 ? 'success' : 'error'}
                          label={
                            item.totalAdded > 0
                              ? `+${item.totalAdded}`
                              : String(item.totalAdded)
                          }
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          )}

          {/* MODO CORREDOR: Grade tátil mobile-first por cor de adesivo */}
          {viewMode === 'aisle' ? (
            <section aria-label="Contagem tátil por adesivo" className="space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 sm:gap-2 px-0.5">
                <h2 className="typography-caption font-bold uppercase tracking-wider text-on-surface-variant">
                  Toque no cartão do adesivo para somar +1
                </h2>
                <span className="typography-caption text-on-surface-variant tabular-nums">
                  {visibleUnits.length} {visibleUnits.length === 1 ? 'unidade' : 'unidades'}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                {visibleUnits.map((u) => {
                  const transInfo = transmissionMap.get(u.id);
                  const isTransmission = transInfo?.isTransmission ?? false;
                  const colorName = unitColors[u.id] || 'Azul';
                  const colorMeta = getColorMeta(colorName);
                  const saved = baseValues[u.id] || 0;
                  const delta = deltas[u.id] || 0;
                  const total = attendanceValues[u.id] || 0;

                  return (
                    <div
                      key={u.id}
                      className={cn(
                        'rounded-2xl border bg-surface shadow-xs overflow-hidden flex flex-col transition-all',
                        delta !== 0
                          ? 'border-management ring-2 ring-management/20'
                          : 'border-outline-variant/40'
                      )}
                    >
                      {/* Faixa de cor do adesivo para leitura rápida no corredor */}
                      <div
                        className="h-2.5 w-full border-b border-outline-variant/20"
                        style={{ backgroundColor: colorMeta.hex }}
                      />

                      {/* Área principal de toque (+1) */}
                      <button
                        type="button"
                        disabled={!canRecord}
                        onClick={() => handleStep(u.id, u.name, 1, false)}
                        aria-label={`Adicionar 1 participante de ${u.name}, adesivo ${colorName}. Total atual ${total}`}
                        className={cn(
                          'flex-1 min-h-[112px] p-3 text-left flex flex-col justify-between gap-2.5 transition-colors touch-manipulation select-none',
                          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary',
                          canRecord
                            ? 'hover:bg-surface-container-low/60 active:bg-primary-soft/70 cursor-pointer'
                            : 'cursor-default'
                        )}
                      >
                        <div className="flex items-start justify-between gap-2 w-full">
                          <span
                            className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 border border-outline-variant/50 shadow-2xs"
                            style={{
                              backgroundColor: colorMeta.hex,
                              color: colorMeta.onHex,
                            }}
                            aria-hidden="true"
                          >
                            <MaterialSymbol name="sell" size={18} />
                          </span>

                          {delta !== 0 && (
                            <span
                              className={cn(
                                'px-2 py-0.5 rounded-full text-xs font-extrabold tabular-nums border',
                                delta > 0
                                  ? 'bg-success-container text-on-success-container border-success-border'
                                  : 'bg-error-container text-on-error-container border-error-border'
                              )}
                            >
                              {delta > 0 ? `+${delta}` : delta}
                            </span>
                          )}
                        </div>

                        <div className="space-y-0.5 min-w-0 w-full">
                          <p className="text-sm font-bold text-on-surface leading-snug line-clamp-2">
                            {u.name}
                          </p>
                          <p className="text-xs font-semibold text-on-surface-variant flex items-center gap-1">
                            <span>Adesivo {colorName}</span>
                            {isTransmission && (
                              <span className="inline-flex items-center gap-0.5 text-on-friend-container font-bold">
                                · TV
                              </span>
                            )}
                          </p>
                        </div>

                        <div className="flex items-baseline justify-between gap-2 w-full pt-1">
                          <span className="text-2xl font-extrabold text-on-surface tabular-nums leading-none">
                            {total}
                          </span>
                          <span className="text-xs font-medium text-on-surface-variant tabular-nums">
                            Salvo: {saved}
                          </span>
                        </div>
                      </button>

                      {/* Rodapé tátil do cartão: -1 (somente sua contagem) e +5 */}
                      {canRecord && (
                        <div className="grid grid-cols-2 border-t border-outline-variant/25 divide-x divide-outline-variant/25 bg-surface-container-low/40">
                          <button
                            type="button"
                            disabled={delta <= 0}
                            onClick={() => handleStep(u.id, u.name, -1, false)}
                            aria-label={`Diminuir 1 da sua contagem para ${u.name}`}
                            className="min-h-[44px] flex items-center justify-center text-sm font-bold text-on-surface-variant hover:bg-surface-container-low active:bg-surface-container disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer touch-manipulation select-none"
                          >
                            -1
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStep(u.id, u.name, 5, false)}
                            aria-label={`Adicionar 5 participantes de ${u.name}`}
                            className="min-h-[44px] flex items-center justify-center text-sm font-extrabold text-management hover:bg-management-soft active:bg-management-container cursor-pointer touch-manipulation select-none"
                          >
                            +5
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Card dedicado: Visitantes / Sem adesivo */}
                {showVisitorsCard && (
                  <div
                    className={cn(
                      'rounded-2xl border bg-surface shadow-xs overflow-hidden flex flex-col transition-all',
                      visitorsDelta !== 0
                        ? 'border-warning ring-2 ring-warning/25'
                        : 'border-outline-variant/40'
                    )}
                  >
                    <div className="h-2.5 w-full bg-visitor-container border-b border-warning-border/60" />

                    <button
                      type="button"
                      disabled={!canRecord}
                      onClick={() =>
                        handleStep(
                          CONFERENCE_VISITORS_UNIT_ID,
                          'Visitantes / Sem adesivo',
                          1,
                          false
                        )
                      }
                      aria-label={`Adicionar 1 visitante ou participante sem adesivo. Total atual ${visitorsTotal}`}
                      className={cn(
                        'flex-1 min-h-[112px] p-3 text-left flex flex-col justify-between gap-2.5 transition-colors touch-manipulation select-none',
                        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary',
                        canRecord
                          ? 'hover:bg-surface-container-low/60 active:bg-visitor-container/60 cursor-pointer'
                          : 'cursor-default'
                      )}
                    >
                      <div className="flex items-start justify-between gap-2 w-full">
                        <span className="w-9 h-9 rounded-full bg-visitor-container text-on-visitor-container border border-warning-border flex items-center justify-center shrink-0">
                          <MaterialSymbol name="person_add" size={18} />
                        </span>

                        {visitorsDelta !== 0 && (
                          <span className="px-2 py-0.5 rounded-full text-xs font-extrabold tabular-nums bg-warning-container text-on-warning-container border border-warning-border">
                            {visitorsDelta > 0 ? `+${visitorsDelta}` : visitorsDelta}
                          </span>
                        )}
                      </div>

                      <div className="space-y-0.5 min-w-0 w-full">
                        <p className="text-sm font-bold text-on-surface leading-snug">
                          Visitantes / Sem adesivo
                        </p>
                        <p className="text-xs font-medium text-on-surface-variant">
                          Outras estacas ou sem identificação
                        </p>
                      </div>

                      <div className="flex items-baseline justify-between gap-2 w-full pt-1">
                        <span className="text-2xl font-extrabold text-on-surface tabular-nums leading-none">
                          {visitorsTotal}
                        </span>
                        <span className="text-xs font-medium text-on-surface-variant tabular-nums">
                          Salvo: {visitorsBase}
                        </span>
                      </div>
                    </button>

                    {canRecord && (
                      <div className="grid grid-cols-2 border-t border-outline-variant/25 divide-x divide-outline-variant/25 bg-surface-container-low/40">
                        <button
                          type="button"
                          disabled={visitorsDelta <= 0}
                          onClick={() =>
                            handleStep(
                              CONFERENCE_VISITORS_UNIT_ID,
                              'Visitantes / Sem adesivo',
                              -1,
                              false
                            )
                          }
                          aria-label="Diminuir 1 da sua contagem de visitantes"
                          className="min-h-[44px] flex items-center justify-center text-sm font-bold text-on-surface-variant hover:bg-surface-container-low active:bg-surface-container disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer touch-manipulation select-none"
                        >
                          -1
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleStep(
                              CONFERENCE_VISITORS_UNIT_ID,
                              'Visitantes / Sem adesivo',
                              5,
                              false
                            )
                          }
                          aria-label="Adicionar 5 visitantes"
                          className="min-h-[44px] flex items-center justify-center text-sm font-extrabold text-on-visitor-container hover:bg-visitor-container/60 cursor-pointer touch-manipulation select-none"
                        >
                          +5
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </section>
          ) : (
            /* MODO LISTA: Entrada numérica aditiva segura + capelas em transmissão */
            <section aria-label="Contagem detalhada em lista" className="space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 px-0.5">
                <h2 className="typography-caption font-bold uppercase tracking-wider text-on-surface-variant">
                  Contagem por Unidade (acréscimo neste aparelho)
                </h2>
                <span className="typography-caption text-on-surface-variant">
                  Digite quanto deseja somar ao total salvo
                </span>
              </div>

              <Card className="divide-y divide-outline-variant/25 bg-surface border border-outline-variant/40 overflow-hidden shadow-xs">
                {visibleUnits.map((u) => {
                  const transInfo = transmissionMap.get(u.id);
                  const isTransmission = transInfo?.isTransmission ?? false;
                  const leaderName = transInfo?.responsibleLeaderName;
                  const colorName = unitColors[u.id] || 'Azul';
                  const colorMeta = getColorMeta(colorName);
                  const saved = baseValues[u.id] || 0;
                  const delta = deltas[u.id] || 0;
                  const total = attendanceValues[u.id] || 0;

                  return (
                    <div
                      key={u.id}
                      className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-surface-container-low/30 transition-colors"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <span
                          className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 border border-outline-variant/50 shadow-2xs"
                          style={{
                            backgroundColor: colorMeta.hex,
                            color: colorMeta.onHex,
                          }}
                          title={`Adesivo ${colorName}`}
                          aria-hidden="true"
                        >
                          <MaterialSymbol name="sell" size={18} />
                        </span>

                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-sm sm:text-base text-on-surface">
                              {u.name}
                            </span>
                            <StatusChip size="sm" variant="neutral" label={colorName} />
                            {isSundayGeneralSession && (
                              <StatusChip
                                size="sm"
                                variant={isTransmission ? 'friend' : 'info'}
                                icon={isTransmission ? 'tv' : 'domain'}
                                label={isTransmission ? 'Transmissão' : 'Sede'}
                              />
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-on-surface-variant">
                            <span className="tabular-nums">
                              Salvo: <strong className="text-on-surface">{saved}</strong>
                            </span>
                            <span className="tabular-nums">
                              Total: <strong className="text-management">{total}</strong>
                            </span>
                            {isTransmission && leaderName && (
                              <span className="truncate">Resp.: {leaderName}</span>
                            )}
                            {delta < 0 && (
                              <StatusChip
                                size="sm"
                                variant="error"
                                label={`Ajuste ${delta} no salvo`}
                              />
                            )}
                          </div>
                        </div>
                      </div>

                      {canRecord ? (
                        <div className="flex items-center justify-between sm:justify-end gap-2 pt-2.5 sm:pt-0 border-t sm:border-t-0 border-outline-variant/20 shrink-0">
                          <button
                            type="button"
                            disabled={total <= 0}
                            onClick={() => handleStep(u.id, u.name, -1, true)}
                            aria-label={`Diminuir 1 em ${u.name}`}
                            className="w-12 h-12 rounded-full border border-outline-variant bg-surface hover:bg-surface-container-low active:scale-95 text-on-surface font-extrabold text-base flex items-center justify-center transition-all cursor-pointer select-none disabled:opacity-35 disabled:cursor-not-allowed touch-manipulation"
                          >
                            -1
                          </button>

                          <div className="relative w-24">
                            <input
                              type="number"
                              inputMode="numeric"
                              min="0"
                              value={delta > 0 ? delta : ''}
                              placeholder={delta < 0 ? String(delta) : '+0'}
                              aria-label={`Quantidade a somar para ${u.name} (salvo ${saved})`}
                              onChange={(e) => handleAdditiveInputChange(u.id, e.target.value)}
                              className="w-full h-12 text-center font-extrabold text-lg tabular-nums px-2 rounded-xl border border-outline-variant bg-surface text-on-surface focus:border-management focus:ring-2 focus:ring-management/20 focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                            />
                            {delta > 0 && (
                              <span className="absolute -top-2 -right-1 px-1.5 py-0.5 rounded-full text-xs font-bold bg-success-container text-on-success-container border border-success-border leading-none pointer-events-none">
                                +{delta}
                              </span>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => handleStep(u.id, u.name, 1, true)}
                            aria-label={`Adicionar 1 em ${u.name}`}
                            className="w-12 h-12 rounded-full bg-management-container hover:bg-management/20 active:scale-95 text-on-management-container border border-management/30 font-extrabold text-base flex items-center justify-center transition-all cursor-pointer select-none touch-manipulation"
                          >
                            +1
                          </button>

                          <button
                            type="button"
                            onClick={() => handleStep(u.id, u.name, 5, true)}
                            aria-label={`Adicionar 5 em ${u.name}`}
                            className="min-w-[48px] h-12 px-3 rounded-full bg-surface-container hover:bg-surface-container-high active:scale-95 text-on-surface font-bold text-sm flex items-center justify-center transition-all cursor-pointer select-none touch-manipulation"
                          >
                            +5
                          </button>
                        </div>
                      ) : (
                        <span className="text-lg font-extrabold text-on-surface tabular-nums">
                          {total} presentes
                        </span>
                      )}
                    </div>
                  );
                })}

                {showVisitorsCard && (
                  <div className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface-container-low/20">
                    <div className="flex items-start gap-3 min-w-0">
                      <IconBadge icon="person_add" variant="warning" size="md" />
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-sm sm:text-base text-on-surface">
                            Visitantes / Sem adesivo
                          </span>
                          <StatusChip size="sm" variant="visitor" label="Visitantes" />
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 text-xs text-on-surface-variant">
                          <span className="tabular-nums">
                            Salvo: <strong className="text-on-surface">{visitorsBase}</strong>
                          </span>
                          <span className="tabular-nums">
                            Total: <strong className="text-management">{visitorsTotal}</strong>
                          </span>
                          {visitorsDelta < 0 && (
                            <StatusChip
                              size="sm"
                              variant="error"
                              label={`Ajuste ${visitorsDelta} no salvo`}
                            />
                          )}
                        </div>
                      </div>
                    </div>

                    {canRecord ? (
                      <div className="flex items-center justify-between sm:justify-end gap-2 pt-2.5 sm:pt-0 border-t sm:border-t-0 border-outline-variant/20 shrink-0">
                        <button
                          type="button"
                          disabled={visitorsTotal <= 0}
                          onClick={() =>
                            handleStep(
                              CONFERENCE_VISITORS_UNIT_ID,
                              'Visitantes / Sem adesivo',
                              -1,
                              true
                            )
                          }
                          aria-label="Diminuir 1 visitante"
                          className="w-12 h-12 rounded-full border border-outline-variant bg-surface hover:bg-surface-container-low active:scale-95 text-on-surface font-extrabold text-base flex items-center justify-center transition-all cursor-pointer select-none disabled:opacity-35 disabled:cursor-not-allowed touch-manipulation"
                        >
                          -1
                        </button>

                        <div className="relative w-24">
                          <input
                            type="number"
                            inputMode="numeric"
                            min="0"
                            value={visitorsDelta > 0 ? visitorsDelta : ''}
                            placeholder={visitorsDelta < 0 ? String(visitorsDelta) : '+0'}
                            aria-label={`Quantidade a somar para Visitantes (salvo ${visitorsBase})`}
                            onChange={(e) =>
                              handleAdditiveInputChange(
                                CONFERENCE_VISITORS_UNIT_ID,
                                e.target.value
                              )
                            }
                            className="w-full h-12 text-center font-extrabold text-lg tabular-nums px-2 rounded-xl border border-outline-variant bg-surface text-on-surface focus:border-management focus:ring-2 focus:ring-management/20 focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                          />
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            handleStep(
                              CONFERENCE_VISITORS_UNIT_ID,
                              'Visitantes / Sem adesivo',
                              1,
                              true
                            )
                          }
                          aria-label="Adicionar 1 visitante"
                          className="w-12 h-12 rounded-full bg-visitor-container hover:bg-warning-container active:scale-95 text-on-visitor-container border border-warning-border font-extrabold text-base flex items-center justify-center transition-all cursor-pointer select-none touch-manipulation"
                        >
                          +1
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            handleStep(
                              CONFERENCE_VISITORS_UNIT_ID,
                              'Visitantes / Sem adesivo',
                              5,
                              true
                            )
                          }
                          aria-label="Adicionar 5 visitantes"
                          className="min-w-[48px] h-12 px-3 rounded-full bg-surface-container hover:bg-surface-container-high active:scale-95 text-on-surface font-bold text-sm flex items-center justify-center transition-all cursor-pointer select-none touch-manipulation"
                        >
                          +5
                        </button>
                      </div>
                    ) : (
                      <span className="text-lg font-extrabold text-on-surface tabular-nums">
                        {visitorsTotal} presentes
                      </span>
                    )}
                  </div>
                )}
              </Card>
            </section>
          )}

          {/* Card Fixo no Rodapé da Página (não flutuante) */}
          {canRecord && hasPendingModifications && (
            <div className="p-3 sm:p-3.5 rounded-2xl bg-surface border border-management/40 text-on-surface shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center justify-between gap-2 min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <IconBadge icon="edit_note" variant="management" size="sm" />
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-bold text-on-surface truncate">
                      {pendingStats.netDelta > 0
                        ? `+${pendingStats.netDelta} para somar`
                        : `${pendingStats.netDelta} de ajuste`}{' '}
                      ({pendingStats.unitsChanged}{' '}
                      {pendingStats.unitsChanged === 1 ? 'grupo' : 'grupos'})
                    </p>
                    <p className="text-xs text-on-surface-variant truncate">
                      Soma ao total sem apagar outros líderes
                    </p>
                  </div>
                </div>

                <IconButton
                  type="button"
                  icon="delete_sweep"
                  variant="surface"
                  aria-label="Descartar alterações não salvas"
                  onClick={() => setConfirmClearOpen(true)}
                  className="sm:hidden"
                />
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                {lastUndo && (
                  <SecondaryButton
                    type="button"
                    onClick={handleUndoLast}
                    iconLeft="undo"
                    className="px-3.5 text-xs font-semibold shrink-0"
                  >
                    Desfazer
                  </SecondaryButton>
                )}

                <IconButton
                  type="button"
                  icon="delete_sweep"
                  variant="surface"
                  aria-label="Descartar alterações não salvas"
                  onClick={() => setConfirmClearOpen(true)}
                  className="hidden sm:inline-flex"
                />

                <PrimaryButton
                  type="button"
                  onClick={handleSaveAttendance}
                  disabled={isSaving}
                  iconLeft="save"
                  className="flex-1 sm:flex-initial font-bold shadow-sm"
                >
                  {isSaving ? 'Salvando...' : 'Salvar contagem'}
                </PrimaryButton>
              </div>
            </div>
          )}
        </>
      )}

      {/* DIÁLOGO: CONFIGURAR CORES DOS ADESIVOS POR UNIDADE */}
      {canConfigureColors && (
        <AppDialog
          isOpen={colorModalOpen}
          onClose={() => setColorModalOpen(false)}
          title="Cores dos Adesivos da Conferência"
          className="max-w-md"
        >
          <div className="space-y-4 pt-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <p className="text-xs text-on-surface-variant">
                Atribua uma cor distinta de adesivo para cada unidade:
              </p>
              <SecondaryButton
                type="button"
                onClick={handleDistributeUniqueColors}
                iconLeft="auto_fix_high"
                className="px-3 text-xs font-semibold shrink-0 self-start sm:self-auto"
              >
                Distribuir únicas
              </SecondaryButton>
            </div>

            {duplicateColorWarnings.length > 0 && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-warning-container text-on-warning-container border border-warning-border text-xs space-y-1"
              >
                <p className="font-bold flex items-center gap-1.5">
                  <MaterialSymbol name="warning" size={16} />
                  <span>Existem cores repetidas entre unidades</span>
                </p>
                <p>
                  {duplicateColorWarnings
                    .map((d) => `${d.color}: ${d.unitNames.join(', ')}`)
                    .join(' · ')}
                </p>
              </div>
            )}

            <div className="divide-y divide-outline-variant/25 max-h-80 overflow-y-auto pr-1">
              {activeUnits.map((u) => {
                const currentColor = tempUnitColors[u.id] || unitColors[u.id] || 'Azul';
                const colorMeta = getColorMeta(currentColor);

                return (
                  <div key={u.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-7 h-7 rounded-full border border-outline-variant/60 shrink-0"
                        style={{ backgroundColor: colorMeta.hex }}
                        aria-hidden="true"
                      />
                      <span className="font-bold text-sm text-on-surface truncate">
                        {u.name}
                      </span>
                    </div>
                    <div className="w-40 shrink-0">
                      <Select
                        aria-label={`Cor do adesivo para ${u.name}`}
                        value={currentColor}
                        onChange={(e) =>
                          setTempUnitColors({
                            ...tempUnitColors,
                            [u.id]: e.target.value,
                          })
                        }
                        options={DEFAULT_UNIT_STICKER_COLORS.map((col) => ({
                          value: col.name,
                          label: col.name,
                        }))}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-outline-variant/20">
              <SecondaryButton type="button" onClick={() => setColorModalOpen(false)}>
                Cancelar
              </SecondaryButton>
              <PrimaryButton type="button" onClick={handleSaveColors}>
                Salvar Cores
              </PrimaryButton>
            </div>
          </div>
        </AppDialog>
      )}

      {/* DIÁLOGOS DE CONFIRMAÇÃO SEGURA */}
      <ConfirmDialog
        isOpen={pendingSessionSwitchId !== null}
        title="Trocar de sessão sem salvar?"
        description="Existem contagens registradas neste aparelho que ainda não foram salvas. Se trocar de sessão agora, elas serão descartadas."
        confirmText="Trocar e descartar"
        cancelText="Continuar contando"
        isDestructive={true}
        onConfirm={handleConfirmSessionSwitch}
        onCancel={() => setPendingSessionSwitchId(null)}
      />

      <ConfirmDialog
        isOpen={pendingNavHref !== null}
        title="Sair sem salvar contagem?"
        description="Há contagens pendentes neste aparelho. Deseja sair da página mesmo assim e descartar essas adições?"
        confirmText="Sair e descartar"
        cancelText="Voltar e salvar"
        isDestructive={true}
        onConfirm={handleConfirmLeaveNavigation}
        onCancel={() => setPendingNavHref(null)}
      />

      <ConfirmDialog
        isOpen={confirmClearOpen}
        title="Descartar alterações não salvas?"
        description="Isso zerará apenas a contagem feita neste aparelho desde o último salvamento. Os valores já salvos serão preservados."
        confirmText="Descartar"
        cancelText="Cancelar"
        isDestructive={true}
        onConfirm={handleDiscardDeltas}
        onCancel={() => setConfirmClearOpen(false)}
      />
    </div>
  );
}

export default function ConferenceAttendancePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const resolvedParams = use(params);
  const conferenceId = resolvedParams.id;

  return (
    <Suspense
      fallback={
        <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
          <div className="pt-1">
            <BackButton href={`/estaca/sumo/conferencias/${conferenceId}`} />
          </div>
          <RouteLoadingView title="Carregando frequência da conferência..." variant="detail" />
        </div>
      }
    >
      <ConferenceAttendanceContent conferenceId={conferenceId} />
    </Suspense>
  );
}
