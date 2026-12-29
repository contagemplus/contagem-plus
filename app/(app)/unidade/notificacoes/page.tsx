'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/components/auth-provider';
import {
  BackButton,
  Card,
  Input,
  InsightCard,
  MaterialSymbol,
  PrimaryButton,
  SecondaryButton,
  StatusChip,
  Switch,
  toast,
} from '@/components/design-system';
import { formatLocalDate } from '@/lib/attendance-utils';
import { useDbSubscribe } from '@/lib/hooks/useDbSubscribe';
import { CONTAGEM_STAKE_ID } from '@/lib/services/stakes';
import {
  DEFAULT_AFTER_SACRAMENT_MINUTES,
  DEFAULT_BEFORE_SACRAMENT_MINUTES,
  DEFAULT_DAILY_BIRTHDAY_TIME,
  MAX_NOTIFICATION_OFFSET_MINUTES,
  MIN_NOTIFICATION_OFFSET_MINUTES,
  clampNotificationMinutes,
  getDefaultUnitNotificationPreferences,
  getUnitNotificationPreferences,
  normalizeNotificationTime,
  resetUnitNotificationPreferences,
  saveUnitNotificationPreferences,
  type UnitNotificationPreferences,
} from '@/lib/services/unit-notification-preferences';
import {
  canReceiveUnitNotifications,
  formatMinutesToHHMM,
  getSundayConferenceException,
  getTodayCallListBirthdays,
  parseTimeToMinutes,
} from '@/lib/services/unit-notifications';
import {
  getActivePushSubscriptionStatus,
  getPwaNotificationCapabilities,
  requestNotificationPermissionAndSync,
  showNativeNotification,
  syncPushSubscription,
  type PwaNotificationCapabilities,
} from '@/lib/services/pwa-notifications';
import { db } from '@/lib/storage';

type BrowserPermissionState = NotificationPermission | 'unsupported';

export default function UnidadeNotificacoesPage() {
  const { user } = useAuth();
  const dbVersion = useDbSubscribe();
  const unitId = user?.unitId || '';
  const canReceive = canReceiveUnitNotifications(user);

  const [prefs, setPrefs] = useState<UnitNotificationPreferences>(() =>
    getDefaultUnitNotificationPreferences()
  );
  const [beforeMinutesDraft, setBeforeMinutesDraft] = useState(
    String(DEFAULT_BEFORE_SACRAMENT_MINUTES)
  );
  const [afterMinutesDraft, setAfterMinutesDraft] = useState(
    String(DEFAULT_AFTER_SACRAMENT_MINUTES)
  );
  const [birthdayTimeDraft, setBirthdayTimeDraft] = useState(DEFAULT_DAILY_BIRTHDAY_TIME);
  const [browserPermission, setBrowserPermission] =
    useState<BrowserPermissionState>('default');
  const [isRequestingPermission, setIsRequestingPermission] = useState(false);
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [isManagingPush, setIsManagingPush] = useState(false);
  const [hasPushSubscription, setHasPushSubscription] = useState(false);
  const [pwaCapabilities, setPwaCapabilities] = useState<PwaNotificationCapabilities | null>(null);

  useEffect(() => {
    let active = true;
    if (unitId) {
      const loaded = getUnitNotificationPreferences(unitId);
      setPrefs(loaded);
      setBeforeMinutesDraft(String(loaded.sacramentAttendance.minutesBeforeMeeting));
      setAfterMinutesDraft(String(loaded.sacramentAttendance.minutesAfterMeetingStart));
      setBirthdayTimeDraft(loaded.dailyBirthdays.time);
    }

    const caps = getPwaNotificationCapabilities();
    setPwaCapabilities(caps);
    setBrowserPermission(caps.permission);

    void getActivePushSubscriptionStatus().then((status) => {
      if (active) setHasPushSubscription(status.hasSubscription);
    });

    return () => {
      active = false;
    };
  }, [unitId]);

  const unitInfo = useMemo(() => {
    void dbVersion;
    if (!unitId) return null;
    const unit = db.getUnit(unitId);
    const profile = db.getUnitProfile(unitId);
    const meetingTime = normalizeNotificationTime(profile?.sacramentMeeting?.time, '09:00');
    const meetingMinutes = parseTimeToMinutes(meetingTime) ?? 9 * 60;
    const todayIso = formatLocalDate(new Date());
    const stakeId = unit?.stakeId || user?.stakeId || CONTAGEM_STAKE_ID;
    const todayConference = getSundayConferenceException(stakeId, todayIso);
    const todayBirthdays = getTodayCallListBirthdays(unitId, todayIso);

    return {
      unitName: unit?.name || 'Unidade',
      meetingTime,
      meetingMinutes,
      todayConference,
      todayBirthdays,
    };
  }, [unitId, user?.stakeId, dbVersion]);

  const beforePreviewTime = unitInfo
    ? formatMinutesToHHMM(
        Math.max(
          0,
          unitInfo.meetingMinutes -
            clampNotificationMinutes(
              beforeMinutesDraft,
              prefs.sacramentAttendance.minutesBeforeMeeting
            )
        )
      )
    : '--:--';

  const afterPreviewTime = unitInfo
    ? formatMinutesToHHMM(
        Math.min(
          23 * 60 + 59,
          unitInfo.meetingMinutes +
            clampNotificationMinutes(
              afterMinutesDraft,
              prefs.sacramentAttendance.minutesAfterMeetingStart
            )
        )
      )
    : '--:--';

  const hasNoChannelActive =
    prefs.enabled &&
    (prefs.sacramentAttendance.beforeMeetingEnabled ||
      prefs.sacramentAttendance.afterMeetingStartEnabled ||
      prefs.dailyBirthdays.enabled) &&
    !prefs.channels.inAppToast &&
    !prefs.channels.browserNotification;

  const isDefault =
    prefs.enabled &&
    prefs.sacramentAttendance.beforeMeetingEnabled &&
    prefs.sacramentAttendance.minutesBeforeMeeting === DEFAULT_BEFORE_SACRAMENT_MINUTES &&
    prefs.sacramentAttendance.afterMeetingStartEnabled &&
    prefs.sacramentAttendance.minutesAfterMeetingStart === DEFAULT_AFTER_SACRAMENT_MINUTES &&
    prefs.dailyBirthdays.enabled &&
    prefs.dailyBirthdays.time === DEFAULT_DAILY_BIRTHDAY_TIME &&
    prefs.channels.inAppToast &&
    prefs.channels.browserNotification;

  const syncPushWithFeedback = async (enabled: boolean) => {
    if (!unitId) return null;
    setIsManagingPush(true);
    try {
      const result = await syncPushSubscription({
        scope: 'unidade',
        userId: user?.id || user?.username || unitId,
        unitId,
        stakeId: user?.stakeId,
        enabled,
      });
      if (result.status === 'subscribed') {
        setHasPushSubscription(true);
      } else if (result.status === 'unsubscribed') {
        setHasPushSubscription(false);
      } else if (result.status === 'requires_pwa') {
        toast.info('No iPhone/iPad, adicione o Contagem+ à Tela de Início para ativar notificações push.');
      } else if (result.status === 'error') {
        toast.error('Não foi possível atualizar a assinatura push neste dispositivo agora.');
      }
      return result;
    } finally {
      setIsManagingPush(false);
    }
  };

  const handleToggleMaster = async (checked: boolean) => {
    if (!unitId) return;
    const next = saveUnitNotificationPreferences(unitId, { enabled: checked });
    setPrefs(next);
    toast.success(
      checked
        ? 'Notificações da unidade ativadas.'
        : 'Notificações da unidade desativadas.'
    );
    await syncPushWithFeedback(checked && next.channels.browserNotification);
  };

  const handleToggleBefore = (checked: boolean) => {
    if (!unitId) return;
    const next = saveUnitNotificationPreferences(unitId, {
      sacramentAttendance: {
        ...prefs.sacramentAttendance,
        beforeMeetingEnabled: checked,
      },
    });
    setPrefs(next);
    toast.success(
      checked
        ? 'Lembrete antes da Sacramental ativado.'
        : 'Lembrete antes da Sacramental desativado.'
    );
  };

  const handleSaveBeforeMinutes = () => {
    if (!unitId) return;
    const minutes = clampNotificationMinutes(
      beforeMinutesDraft,
      prefs.sacramentAttendance.minutesBeforeMeeting
    );
    const next = saveUnitNotificationPreferences(unitId, {
      sacramentAttendance: {
        ...prefs.sacramentAttendance,
        minutesBeforeMeeting: minutes,
      },
    });
    setPrefs(next);
    setBeforeMinutesDraft(String(minutes));
    toast.success(`Antecedência salva: ${minutes} minutos antes da Sacramental.`);
  };

  const handleToggleAfter = (checked: boolean) => {
    if (!unitId) return;
    const next = saveUnitNotificationPreferences(unitId, {
      sacramentAttendance: {
        ...prefs.sacramentAttendance,
        afterMeetingStartEnabled: checked,
      },
    });
    setPrefs(next);
    toast.success(
      checked
        ? 'Lembrete após o início da Sacramental ativado.'
        : 'Lembrete após o início da Sacramental desativado.'
    );
  };

  const handleSaveAfterMinutes = () => {
    if (!unitId) return;
    const minutes = clampNotificationMinutes(
      afterMinutesDraft,
      prefs.sacramentAttendance.minutesAfterMeetingStart
    );
    const next = saveUnitNotificationPreferences(unitId, {
      sacramentAttendance: {
        ...prefs.sacramentAttendance,
        minutesAfterMeetingStart: minutes,
      },
    });
    setPrefs(next);
    setAfterMinutesDraft(String(minutes));
    toast.success(`Tempo pós-início salvo: ${minutes} minutos após o início da Sacramental.`);
  };

  const handleToggleBirthdays = (checked: boolean) => {
    if (!unitId) return;
    const next = saveUnitNotificationPreferences(unitId, {
      dailyBirthdays: {
        ...prefs.dailyBirthdays,
        enabled: checked,
      },
    });
    setPrefs(next);
    toast.success(
      checked
        ? 'Notificação diária de aniversariantes ativada.'
        : 'Notificação diária de aniversariantes desativada.'
    );
  };

  const handleSaveBirthdayTime = () => {
    if (!unitId) return;
    const normalized = normalizeNotificationTime(
      birthdayTimeDraft,
      prefs.dailyBirthdays.time
    );
    const next = saveUnitNotificationPreferences(unitId, {
      dailyBirthdays: {
        ...prefs.dailyBirthdays,
        time: normalized,
      },
    });
    setPrefs(next);
    setBirthdayTimeDraft(normalized);
    toast.success(`Horário de aniversariantes salvo para ${normalized}.`);
  };

  const handleToggleChannel = async (
    channel: 'inAppToast' | 'browserNotification',
    checked: boolean
  ) => {
    if (!unitId) return;
    const next = saveUnitNotificationPreferences(unitId, {
      channels: {
        ...prefs.channels,
        [channel]: checked,
      },
    });
    setPrefs(next);
    toast.success('Canal de entrega atualizado.');
    if (channel === 'browserNotification') {
      await syncPushWithFeedback(next.enabled && checked);
    }
  };

  const handleCancelPushSubscription = async () => {
    if (!unitId) return;
    const next = saveUnitNotificationPreferences(unitId, {
      channels: {
        ...prefs.channels,
        browserNotification: false,
      },
    });
    setPrefs(next);
    const result = await syncPushWithFeedback(false);
    if (result?.status === 'unsubscribed') {
      toast.success('Notificações push canceladas neste dispositivo.');
    }
  };

  const handleRequestBrowserPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setBrowserPermission('unsupported');
      return;
    }

    setIsRequestingPermission(true);
    try {
      const { permission, pushSync } = await requestNotificationPermissionAndSync({
        scope: 'unidade',
        userId: user?.id || user?.username || unitId || 'unidade',
        unitId: unitId || undefined,
        stakeId: user?.stakeId,
        enabled: prefs.enabled && prefs.channels.browserNotification,
      });
      setBrowserPermission(permission);
      setPwaCapabilities(getPwaNotificationCapabilities());
      setHasPushSubscription(pushSync.status === 'subscribed');

      if (permission === 'granted') {
        if (pushSync.status === 'subscribed') {
          toast.success('Notificações autorizadas e push em segundo plano conectado.');
        } else if (pushSync.status === 'requires_pwa') {
          toast.info('No iPhone/iPad, adicione o app à Tela de Início para receber push.');
        } else if (pushSync.status === 'error') {
          toast.warning('Permissão concedida, mas não foi possível conectar o push agora.');
        } else {
          toast.success('Notificações autorizadas neste dispositivo.');
        }
      } else if (permission === 'denied') {
        toast.error('Permissão bloqueada nas configurações do navegador.');
      }
    } catch {
      toast.error('Não foi possível solicitar permissão ao navegador.');
    } finally {
      setIsRequestingPermission(false);
    }
  };

  const handleSendTestNotification = async () => {
    setIsSendingTest(true);
    try {
      const result = await showNativeNotification({
        title: `Teste de notificação — ${unitInfo?.unitName || 'Unidade'}`,
        body: 'As notificações da unidade estão prontas para aparecer na barra deste dispositivo.',
        tag: `unit-test-${unitId || 'default'}`,
        url: '/unidade/notificacoes',
        theme: 'unit_bell',
      });
      if (result === 'skipped') {
        toast.warning('Não foi possível exibir no sistema agora; verifique se o app está em HTTPS ou se a permissão está ativa.');
      } else {
        toast.success('Notificação de teste enviada para a barra do dispositivo.');
      }
    } finally {
      setIsSendingTest(false);
    }
  };

  const handleResetDefaults = async () => {
    if (!unitId) return;
    const next = resetUnitNotificationPreferences(unitId);
    setPrefs(next);
    setBeforeMinutesDraft(String(next.sacramentAttendance.minutesBeforeMeeting));
    setAfterMinutesDraft(String(next.sacramentAttendance.minutesAfterMeetingStart));
    setBirthdayTimeDraft(next.dailyBirthdays.time);
    toast.success('Preferências restauradas para o padrão da unidade.');
    if (browserPermission === 'granted') {
      await syncPushWithFeedback(next.enabled && next.channels.browserNotification);
    }
  };

  const getBrowserPermissionChip = () => {
    switch (browserPermission) {
      case 'granted':
        return {
          variant: 'success' as const,
          label: 'Permitidas no navegador',
          icon: 'check_circle',
          helper:
            'Este navegador está autorizado a exibir notificações da unidade quando o canal do navegador estiver ativo.',
        };
      case 'denied':
        return {
          variant: 'error' as const,
          label: 'Bloqueadas no navegador',
          icon: 'block',
          helper:
            'As notificações estão bloqueadas nas configurações deste navegador. Você ainda receberá os avisos dentro do aplicativo.',
        };
      case 'unsupported':
        return {
          variant: 'neutral' as const,
          label: 'Indisponível neste dispositivo',
          icon: 'info',
          helper:
            'Este navegador não oferece suporte a notificações do sistema. Os avisos dentro do aplicativo continuam ativos.',
        };
      case 'default':
      default:
        return {
          variant: 'warning' as const,
          label: 'Aguardando autorização',
          icon: 'notifications',
          helper:
            'Autorize abaixo se desejar receber os lembretes da unidade também como notificação do navegador.',
        };
    }
  };

  const permissionInfo = getBrowserPermissionChip();

  return (
    <div
      className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto"
      id="unit-notifications-page"
    >
      {/* 1. Cabeçalho */}
      <header className="flex flex-col gap-1.5">
        <BackButton href="/unidade/dashboard" label="Voltar" />
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pt-1">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-bold text-management tracking-tight">
              Notificações da Unidade
            </h1>
            <p className="text-sm text-on-surface-variant leading-relaxed">
              Configure os lembretes de frequência aos domingos e o aviso diário de
              aniversariantes da {unitInfo?.unitName || 'unidade'}.
            </p>
          </div>
          <div className="shrink-0">
            <StatusChip
              variant={
                !canReceive
                  ? 'neutral'
                  : prefs.enabled
                    ? 'success'
                    : 'neutral'
              }
              icon={
                !canReceive
                  ? 'shield'
                  : prefs.enabled
                    ? 'notifications_active'
                    : 'notifications_off'
              }
              label={
                !canReceive
                  ? 'Bloqueado para acesso da Estaca'
                  : prefs.enabled
                    ? 'Notificações ativas'
                    : 'Notificações desativadas'
              }
            />
          </div>
        </div>
      </header>

      {/* 2. Aviso de isolamento para líderes com acesso na base da Estaca */}
      {!canReceive && (
        <InsightCard
          intent="info"
          icon="admin_panel_settings"
          title="Líder da Estaca não recebe notificações da unidade"
          description="Você está acessando esta unidade com um perfil que possui acesso na base da Estaca. Por regra de isolamento, notificações referentes à base da unidade nunca são exibidas para líderes da Estaca."
        />
      )}

      {/* 3. Controle Geral */}
      <Card className="p-4 sm:p-5" id="card-unidade-notificacoes-geral">
        <div className="flex items-start gap-3 mb-3">
          <div className="w-10 h-10 rounded-full bg-info-container text-on-info-container flex items-center justify-center shrink-0">
            <MaterialSymbol
              name={prefs.enabled ? 'notifications_active' : 'notifications_off'}
              size={22}
            />
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-base font-bold text-on-surface">Controle geral</h2>
            <p className="text-xs text-on-surface-variant mt-0.5 leading-relaxed">
              Ative ou desative rapidamente todas as notificações automáticas da
              base da unidade.
            </p>
          </div>
        </div>

        <div className="rounded-xl bg-surface-container-low p-3.5">
          <Switch
            id="switch-unit-notifications-master"
            label="Receber notificações da unidade"
            description="Quando desativado, nenhum lembrete de frequência ou aniversariantes será disparado."
            checked={prefs.enabled}
            onCheckedChange={handleToggleMaster}
          />
        </div>
      </Card>

      {/* 4. Lembrete de frequência aos domingos */}
      <Card className="p-4 sm:p-5 flex flex-col gap-4" id="card-unidade-lembrete-sacramental">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-full bg-warning-container text-on-warning-container flex items-center justify-center shrink-0">
              <MaterialSymbol name="event_available" size={22} />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-on-surface">
                  Lembrete de frequência (Domingos)
                </h2>
                <StatusChip
                  variant={
                    prefs.enabled &&
                    (prefs.sacramentAttendance.beforeMeetingEnabled ||
                      prefs.sacramentAttendance.afterMeetingStartEnabled)
                      ? 'success'
                      : 'neutral'
                  }
                  label={
                    prefs.enabled &&
                    (prefs.sacramentAttendance.beforeMeetingEnabled ||
                      prefs.sacramentAttendance.afterMeetingStartEnabled)
                      ? 'Ativo'
                      : 'Desativado'
                  }
                />
              </div>
              <p className="text-xs text-on-surface-variant mt-1 leading-relaxed">
                Horário configurado da Reunião Sacramental:{' '}
                <strong className="text-on-surface">{unitInfo?.meetingTime || '09:00'}</strong>.{' '}
                <Link
                  href="/unidade/perfil/editar"
                  className="text-primary font-semibold underline underline-offset-2"
                >
                  Alterar horário da reunião
                </Link>
              </p>
            </div>
          </div>
        </div>

        <InsightCard
          intent={unitInfo?.todayConference ? 'warning' : 'info'}
          icon="church"
          title={
            unitInfo?.todayConference
              ? `Hoje há ${unitInfo.todayConference.reason} na base da Estaca`
              : 'Integração automática com o calendário da Estaca'
          }
          description="Aos domingos em que houver Conferência da Estaca ou Conferência Geral registrada na base da Estaca (ou 1º domingo de abril e outubro), os lembretes de frequência são suprimidos automaticamente."
        />

        {/* 4a. Antes da Sacramental */}
        <div className="rounded-xl bg-surface-container-low p-3.5 flex flex-col gap-3">
          <Switch
            id="switch-unit-sacrament-before"
            label="Lembrar antes do início da Reunião Sacramental"
            description={`Disparo previsto às ${beforePreviewTime} (padrão: 30 min antes).`}
            checked={prefs.sacramentAttendance.beforeMeetingEnabled}
            disabled={!prefs.enabled}
            onCheckedChange={handleToggleBefore}
          />

          <div className="flex flex-col sm:flex-row sm:items-end gap-2.5 pt-1">
            <div className="flex-1 min-w-0">
              <Input
                id="input-minutes-before-sacrament"
                type="number"
                min={MIN_NOTIFICATION_OFFSET_MINUTES}
                max={MAX_NOTIFICATION_OFFSET_MINUTES}
                label="Minutos antes de começar"
                helperText={`Entre ${MIN_NOTIFICATION_OFFSET_MINUTES} e ${MAX_NOTIFICATION_OFFSET_MINUTES} minutos (disparo às ${beforePreviewTime}).`}
                value={beforeMinutesDraft}
                disabled={!prefs.enabled || !prefs.sacramentAttendance.beforeMeetingEnabled}
                onChange={(e) => setBeforeMinutesDraft(e.target.value)}
              />
            </div>
            <SecondaryButton
              id="btn-save-minutes-before"
              className="w-full sm:w-auto min-h-[44px]"
              disabled={!prefs.enabled || !prefs.sacramentAttendance.beforeMeetingEnabled}
              onClick={handleSaveBeforeMinutes}
            >
              <MaterialSymbol name="save" size={18} />
              Salvar minutos
            </SecondaryButton>
          </div>
        </div>

        {/* 4b. Após início da Sacramental */}
        <div className="rounded-xl bg-surface-container-low p-3.5 flex flex-col gap-3">
          <Switch
            id="switch-unit-sacrament-after"
            label="Lembrar após o início da Reunião Sacramental"
            description={`Caso a frequência ainda não tenha sido salva, envia novo lembrete às ${afterPreviewTime} (padrão: 20 min após o início).`}
            checked={prefs.sacramentAttendance.afterMeetingStartEnabled}
            disabled={!prefs.enabled}
            onCheckedChange={handleToggleAfter}
          />

          <div className="flex flex-col sm:flex-row sm:items-end gap-2.5 pt-1">
            <div className="flex-1 min-w-0">
              <Input
                id="input-minutes-after-sacrament"
                type="number"
                min={MIN_NOTIFICATION_OFFSET_MINUTES}
                max={MAX_NOTIFICATION_OFFSET_MINUTES}
                label="Minutos após começar"
                helperText={`Entre ${MIN_NOTIFICATION_OFFSET_MINUTES} e ${MAX_NOTIFICATION_OFFSET_MINUTES} minutos (disparo às ${afterPreviewTime}).`}
                value={afterMinutesDraft}
                disabled={!prefs.enabled || !prefs.sacramentAttendance.afterMeetingStartEnabled}
                onChange={(e) => setAfterMinutesDraft(e.target.value)}
              />
            </div>
            <SecondaryButton
              id="btn-save-minutes-after"
              className="w-full sm:w-auto min-h-[44px]"
              disabled={!prefs.enabled || !prefs.sacramentAttendance.afterMeetingStartEnabled}
              onClick={handleSaveAfterMinutes}
            >
              <MaterialSymbol name="save" size={18} />
              Salvar minutos
            </SecondaryButton>
          </div>
        </div>
      </Card>

      {/* 5. Aniversariantes do dia (lista de chamada) */}
      <Card className="p-4 sm:p-5 flex flex-col gap-4" id="card-unidade-aniversariantes">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-full bg-success-container text-on-success-container flex items-center justify-center shrink-0">
            <MaterialSymbol name="cake" size={22} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-on-surface">
                Aniversariantes do dia
              </h2>
              <StatusChip
                variant={
                  prefs.enabled && prefs.dailyBirthdays.enabled ? 'success' : 'neutral'
                }
                label={
                  prefs.enabled && prefs.dailyBirthdays.enabled
                    ? `Às ${prefs.dailyBirthdays.time}`
                    : 'Desativado'
                }
              />
            </div>
            <p className="text-xs text-on-surface-variant mt-1 leading-relaxed">
              Lista apenas membros selecionados na <strong>lista de chamada</strong> que
              fazem aniversário hoje, exibindo a idade somente quando estiver
              cadastrada.
            </p>
          </div>
        </div>

        <div className="rounded-xl bg-surface-container-low p-3.5 flex flex-col gap-3">
          <Switch
            id="switch-unit-daily-birthdays"
            label="Receber notificação diária de aniversariantes"
            description="Enviada uma vez por dia no horário definido quando houver aniversariantes na lista de chamada."
            checked={prefs.dailyBirthdays.enabled}
            disabled={!prefs.enabled}
            onCheckedChange={handleToggleBirthdays}
          />

          <div className="flex flex-col sm:flex-row sm:items-end gap-2.5 pt-1">
            <div className="flex-1 min-w-0">
              <Input
                id="input-daily-birthday-time"
                type="time"
                label="Horário preferido da notificação"
                helperText="Horário padrão: 08:00."
                value={birthdayTimeDraft}
                disabled={!prefs.enabled || !prefs.dailyBirthdays.enabled}
                onChange={(e) => setBirthdayTimeDraft(e.target.value)}
              />
            </div>
            <PrimaryButton
              id="btn-save-birthday-time"
              className="w-full sm:w-auto min-h-[44px]"
              disabled={!prefs.enabled || !prefs.dailyBirthdays.enabled}
              onClick={handleSaveBirthdayTime}
            >
              <MaterialSymbol name="schedule" size={18} />
              Salvar horário
            </PrimaryButton>
          </div>
        </div>

        <div className="rounded-xl border border-outline-variant/60 bg-surface-container-lowest p-3.5">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="text-xs font-semibold text-on-surface">
              Prévia da lista de chamada para hoje
            </span>
            <StatusChip
              variant={unitInfo?.todayBirthdays.length ? 'info' : 'neutral'}
              label={
                unitInfo?.todayBirthdays.length
                  ? `${unitInfo.todayBirthdays.length} aniversariante(s)`
                  : 'Nenhum hoje'
              }
            />
          </div>
          {unitInfo && unitInfo.todayBirthdays.length > 0 ? (
            <ul className="text-xs text-on-surface-variant space-y-1">
              {unitInfo.todayBirthdays.map((item) => (
                <li key={item.memberId} className="flex items-center gap-1.5">
                  <MaterialSymbol name="celebration" size={14} className="text-primary shrink-0" />
                  <span className="font-medium text-on-surface">{item.displayText}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-on-surface-variant">
              Nenhum membro selecionado na lista de chamada faz aniversário hoje.
            </p>
          )}
        </div>
      </Card>

      {/* 6. Canais de entrega */}
      <Card className="p-4 sm:p-5 flex flex-col gap-3" id="card-unidade-canais-entrega">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-full bg-info-container text-on-info-container flex items-center justify-center shrink-0">
            <MaterialSymbol name="send" size={22} />
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-base font-bold text-on-surface">Canais de entrega</h2>
            <p className="text-xs text-on-surface-variant mt-0.5 leading-relaxed">
              Escolha como deseja visualizar os lembretes desta unidade.
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <div className="rounded-xl bg-surface-container-low p-3.5">
            <Switch
              id="switch-unit-channel-toast"
              label="Aviso dentro do aplicativo"
              description="Exibe alerta na tela quando você estiver acessando a base da unidade."
              checked={prefs.channels.inAppToast}
              disabled={!prefs.enabled}
              onCheckedChange={(checked) => handleToggleChannel('inAppToast', checked)}
            />
          </div>

          <div className="rounded-xl bg-surface-container-low p-3.5">
            <Switch
              id="switch-unit-channel-browser"
              label="Notificação do navegador / sistema"
              description="Envia alerta nativo do dispositivo quando permitido pelo navegador."
              checked={prefs.channels.browserNotification}
              disabled={!prefs.enabled}
              onCheckedChange={(checked) =>
                handleToggleChannel('browserNotification', checked)
              }
            />
          </div>
        </div>

        <div className="rounded-xl border border-outline-variant/60 bg-surface-container-lowest p-3.5 flex flex-col gap-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <span className="text-xs font-semibold text-on-surface">
              Permissão do navegador
            </span>
            <StatusChip
              variant={permissionInfo.variant}
              icon={permissionInfo.icon}
              label={permissionInfo.label}
            />
          </div>
          <p className="text-xs text-on-surface-variant leading-relaxed">
            {permissionInfo.helper}
          </p>
          {pwaCapabilities && !pwaCapabilities.isSecureContext && (
            <div className="rounded-xl bg-warning-container/40 border border-warning-border/60 p-3 text-xs text-on-warning-container leading-relaxed">
              <strong>Requisito de hospedagem:</strong> na barra do celular e em segundo plano, as notificações nativas ficam disponíveis automaticamente quando o aplicativo estiver publicado em <strong>HTTPS</strong>.
            </div>
          )}
          {pwaCapabilities?.requiresPwaInstallForPush && (
            <div className="rounded-xl bg-surface-container-low border border-outline-variant/50 p-3 text-xs text-on-surface-variant leading-relaxed">
              <strong>iPhone / iPad:</strong> para receber notificações na barra do sistema, toque em <strong>Compartilhar → Adicionar à Tela de Início</strong> e abra o Contagem+ instalado como aplicativo.
            </div>
          )}
          <div className="flex flex-col sm:flex-row flex-wrap gap-2">
            {browserPermission === 'default' && (
              <SecondaryButton
                id="btn-unit-request-browser-permission"
                className="w-full sm:w-auto min-h-[44px]"
                disabled={isRequestingPermission || Boolean(pwaCapabilities?.requiresPwaInstallForPush)}
                onClick={handleRequestBrowserPermission}
              >
                <MaterialSymbol name="notifications" size={18} />
                {isRequestingPermission
                  ? 'Solicitando...'
                  : pwaCapabilities?.requiresPwaInstallForPush
                    ? 'Instale o app para ativar push'
                    : 'Permitir notificações no navegador'}
              </SecondaryButton>
            )}
            {browserPermission === 'granted' && (
              <SecondaryButton
                id="btn-unit-test-browser-notification"
                className="w-full sm:w-auto min-h-[44px]"
                disabled={isSendingTest}
                onClick={handleSendTestNotification}
              >
                <MaterialSymbol name="notifications_active" size={18} />
                {isSendingTest ? 'Enviando...' : 'Enviar notificação de teste'}
              </SecondaryButton>
            )}
            {hasPushSubscription && (
              <SecondaryButton
                id="btn-unit-cancel-push-subscription"
                className="w-full sm:w-auto min-h-[44px]"
                disabled={isManagingPush}
                onClick={handleCancelPushSubscription}
              >
                <MaterialSymbol name="notifications_off" size={18} />
                {isManagingPush ? 'Cancelando...' : 'Cancelar push neste dispositivo'}
              </SecondaryButton>
            )}
          </div>
        </div>

        {hasNoChannelActive && (
          <InsightCard
            intent="warning"
            icon="warning"
            title="Nenhum canal de entrega ativo"
            description="Os lembretes estão ligados, mas os dois canais de entrega estão desativados. Ative ao menos um canal para receber os avisos."
          />
        )}
      </Card>

      {/* 7. Ações finais */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
        <p className="text-xs text-on-surface-variant">
          As preferências são salvas localmente para esta unidade neste dispositivo.
        </p>
        <SecondaryButton
          id="btn-unit-notifications-reset"
          className="w-full sm:w-auto min-h-[44px]"
          disabled={isDefault}
          onClick={handleResetDefaults}
        >
          <MaterialSymbol name="restart_alt" size={18} />
          Restaurar padrão
        </SecondaryButton>
      </div>
    </div>
  );
}
