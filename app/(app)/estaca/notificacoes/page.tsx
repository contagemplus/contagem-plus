'use client';

import React, { useEffect, useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import {
  BackButton,
  Card,
  InsightCard,
  MaterialSymbol,
  PrimaryButton,
  SecondaryButton,
  StatusChip,
  Switch,
  toast,
} from '@/components/design-system';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  EXISTING_APP_NOTIFICATIONS,
  areNotificationPreferencesDefault,
  getNotificationPreferences,
  resetNotificationPreferences,
  saveNotificationPreferences,
  type NotificationPreferences,
} from '@/lib/services/notification-preferences';
import {
  getActivePushSubscriptionStatus,
  getPwaNotificationCapabilities,
  requestNotificationPermissionAndSync,
  showNativeNotification,
  syncPushSubscription,
  type PwaNotificationCapabilities,
} from '@/lib/services/pwa-notifications';

type BrowserPermissionState = NotificationPermission | 'unsupported';

export default function EstacaNotificacoesPage() {
  const { user } = useAuth();
  const userIdentifier = user?.id || user?.username || 'estaca';

  const [prefs, setPrefs] = useState<NotificationPreferences>(
    DEFAULT_NOTIFICATION_PREFERENCES
  );
  const [browserPermission, setBrowserPermission] =
    useState<BrowserPermissionState>('default');
  const [isRequestingPermission, setIsRequestingPermission] = useState(false);
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [isManagingPush, setIsManagingPush] = useState(false);
  const [hasPushSubscription, setHasPushSubscription] = useState(false);
  const [pwaCapabilities, setPwaCapabilities] = useState<PwaNotificationCapabilities | null>(null);

  useEffect(() => {
    let active = true;
    setPrefs(getNotificationPreferences(userIdentifier));

    const caps = getPwaNotificationCapabilities();
    setPwaCapabilities(caps);
    setBrowserPermission(caps.permission);

    void getActivePushSubscriptionStatus().then((status) => {
      if (active) setHasPushSubscription(status.hasSubscription);
    });

    return () => {
      active = false;
    };
  }, [userIdentifier]);

  const sundayNotificationMeta = EXISTING_APP_NOTIFICATIONS[0];
  const isSundayActive =
    prefs.enabled && prefs.items.stakeSundayAttendanceCompletion;
  const hasNoChannelActive =
    isSundayActive &&
    !prefs.channels.inAppToast &&
    !prefs.channels.browserNotification;
  const isDefault = areNotificationPreferencesDefault(prefs);

  const syncPushWithFeedback = async (enabled: boolean) => {
    setIsManagingPush(true);
    try {
      const result = await syncPushSubscription({
        scope: 'estaca',
        userId: userIdentifier,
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
    const next = saveNotificationPreferences({ enabled: checked }, userIdentifier);
    setPrefs(next);
    toast.success(
      checked
        ? 'Notificações do aplicativo ativadas.'
        : 'Notificações do aplicativo desativadas.'
    );
    await syncPushWithFeedback(
      checked && next.items.stakeSundayAttendanceCompletion && next.channels.browserNotification
    );
  };

  const handleToggleSundayCompletion = async (checked: boolean) => {
    const next = saveNotificationPreferences(
      { items: { stakeSundayAttendanceCompletion: checked } },
      userIdentifier
    );
    setPrefs(next);
    toast.success(
      checked
        ? 'Notificação de conclusão da frequência de domingo ativada.'
        : 'Notificação de conclusão da frequência de domingo desativada.'
    );
    await syncPushWithFeedback(
      next.enabled && checked && next.channels.browserNotification
    );
  };

  const handleToggleChannel = async (
    channel: 'inAppToast' | 'browserNotification',
    checked: boolean
  ) => {
    const next = saveNotificationPreferences(
      { channels: { [channel]: checked } },
      userIdentifier
    );
    setPrefs(next);
    toast.success('Preferência de entrega atualizada.');
    if (channel === 'browserNotification') {
      await syncPushWithFeedback(
        next.enabled && next.items.stakeSundayAttendanceCompletion && checked
      );
    }
  };

  const handleCancelPushSubscription = async () => {
    const next = saveNotificationPreferences(
      { channels: { browserNotification: false } },
      userIdentifier
    );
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
        scope: 'estaca',
        userId: userIdentifier,
        stakeId: user?.stakeId,
        enabled:
          prefs.enabled &&
          prefs.items.stakeSundayAttendanceCompletion &&
          prefs.channels.browserNotification,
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
          toast.success('Notificações autorizadas no navegador.');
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
        title: 'Teste de notificação — Estaca',
        body: 'As notificações da Estaca estão prontas para exibição nativa neste dispositivo.',
        tag: `estaca-test-${userIdentifier}`,
        url: '/estaca/notificacoes',
        theme: 'stake_bell',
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
    const next = resetNotificationPreferences(userIdentifier);
    setPrefs(next);
    toast.success('Preferências de notificação restauradas para o padrão.');
    if (browserPermission === 'granted') {
      await syncPushWithFeedback(
        next.enabled && next.items.stakeSundayAttendanceCompletion && next.channels.browserNotification
      );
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
            'Este navegador está autorizado a exibir alertas do sistema quando o canal do navegador estiver ativo.',
        };
      case 'denied':
        return {
          variant: 'error' as const,
          label: 'Bloqueadas no navegador',
          icon: 'block',
          helper:
            'As notificações deste site estão bloqueadas no navegador. Caso deseje recebê-las fora do aplicativo, libere a permissão nas configurações do navegador.',
        };
      case 'unsupported':
        return {
          variant: 'neutral' as const,
          label: 'Indisponível neste dispositivo',
          icon: 'info',
          helper:
            'Este navegador não oferece suporte à API de notificações do sistema. O aviso dentro do aplicativo continua funcionando normalmente.',
        };
      case 'default':
      default:
        return {
          variant: 'warning' as const,
          label: 'Aguardando autorização',
          icon: 'notifications',
          helper:
            'Você ainda não autorizou notificações do sistema neste navegador. Autorize abaixo se quiser receber o alerta pelo navegador.',
        };
    }
  };

  const permissionInfo = getBrowserPermissionChip();

  return (
    <div
      className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto"
      id="stake-notifications-page"
    >
      {/* 1. Cabeçalho */}
      <header className="flex flex-col gap-1.5">
        <BackButton href="/estaca/inicio" label="Voltar" />
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pt-1">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-bold text-management tracking-tight">
              Notificações
            </h1>
            <p className="text-sm text-on-surface-variant leading-relaxed">
              Ative ou desative as notificações existentes na Base da Estaca e
              escolha por quais canais deseja recebê-las.
            </p>
          </div>
          <div className="shrink-0">
            <StatusChip
              variant={prefs.enabled ? 'success' : 'neutral'}
              icon={prefs.enabled ? 'notifications_active' : 'notifications_off'}
              label={prefs.enabled ? 'Notificações ativas' : 'Notificações desativadas'}
            />
          </div>
        </div>
      </header>

      {/* 2. Controle Geral */}
      <Card className="p-4 sm:p-5" id="card-notificacoes-geral">
        <div className="flex items-start gap-3 mb-3">
          <div className="w-10 h-10 rounded-full bg-info-container text-on-info-container flex items-center justify-center shrink-0">
            <MaterialSymbol
              name={prefs.enabled ? 'notifications_active' : 'notifications_off'}
              size={22}
            />
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-base font-bold text-on-surface">
              Controle geral
            </h2>
            <p className="text-xs sm:text-sm text-on-surface-variant">
              Configuração aplicada ao seu acesso nesta conta da Estaca.
            </p>
          </div>
        </div>

        <div className="pt-2 border-t border-outline-variant/40">
          <Switch
            id="switch-notificacoes-geral"
            label="Receber notificações do aplicativo"
            description="Desative para silenciar temporariamente todas as notificações existentes neste aparelho."
            checked={prefs.enabled}
            onCheckedChange={handleToggleMaster}
          />
        </div>
      </Card>

      {/* 3. Lista de Notificações Existentes no Aplicativo */}
      <section
        className="flex flex-col gap-3"
        id="section-notificacoes-existentes"
        aria-labelledby="heading-notificacoes-existentes"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 px-0.5">
          <h2
            id="heading-notificacoes-existentes"
            className="text-sm font-bold text-on-surface uppercase tracking-wide"
          >
            Notificações disponíveis ({EXISTING_APP_NOTIFICATIONS.length})
          </h2>
          <span className="text-xs text-on-surface-variant">
            Somente notificações já existentes no Contagem+
          </span>
        </div>

        <Card className="p-4 sm:p-5" id="card-notif-domingo-estaca">
          <div className="flex flex-col gap-3">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-10 h-10 rounded-full bg-info-container text-on-info-container flex items-center justify-center shrink-0">
                  <MaterialSymbol name="task_alt" size={22} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-on-surface leading-snug">
                    {sundayNotificationMeta.title}
                  </h3>
                  <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                    <StatusChip
                      size="sm"
                      variant={isSundayActive ? 'success' : 'neutral'}
                      icon={isSundayActive ? 'check_circle' : 'pause_circle'}
                      label={isSundayActive ? 'Ativa' : 'Desativada'}
                    />
                    <StatusChip
                      size="sm"
                      variant="info"
                      icon="event"
                      label={sundayNotificationMeta.scheduleLabel}
                    />
                    <StatusChip
                      size="sm"
                      variant="neutral"
                      label={sundayNotificationMeta.scopeLabel}
                    />
                  </div>
                </div>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
              {sundayNotificationMeta.description}
            </p>

            <div className="pt-2 border-t border-outline-variant/40">
              <Switch
                id="switch-notif-domingo-estaca"
                label="Ativar esta notificação"
                description="Avisar aos domingos assim que todas as alas e ramos lançarem a frequência."
                checked={prefs.items.stakeSundayAttendanceCompletion}
                disabled={!prefs.enabled}
                onCheckedChange={handleToggleSundayCompletion}
              />
            </div>

            {/* Canais existentes nesta notificação */}
            <div className="pt-3 border-t border-outline-variant/40 flex flex-col gap-2.5">
              <p className="text-xs font-semibold text-on-surface-variant uppercase tracking-wide">
                Canais de exibição
              </p>

              <Switch
                id="switch-canal-toast"
                label="Aviso dentro do aplicativo"
                description="Mostra o banner de confirmação na tela quando o líder estiver usando o Contagem+."
                checked={prefs.channels.inAppToast}
                disabled={!isSundayActive}
                onCheckedChange={(checked) =>
                  handleToggleChannel('inAppToast', checked)
                }
              />

              <Switch
                id="switch-canal-navegador"
                label="Notificação do navegador / dispositivo"
                description="Envia notificação do sistema pelo navegador quando a permissão estiver concedida."
                checked={prefs.channels.browserNotification}
                disabled={!isSundayActive}
                onCheckedChange={(checked) =>
                  handleToggleChannel('browserNotification', checked)
                }
              />
            </div>

            {hasNoChannelActive && (
              <InsightCard
                intent="warning"
                icon="warning"
                title="Nenhum canal selecionado"
                description="Esta notificação está ativada, mas os dois canais de exibição estão desmarcados. Ative ao menos um canal para receber o aviso aos domingos."
              />
            )}
          </div>
        </Card>
      </section>

      {/* 4. Permissão do Navegador */}
      <Card className="p-4 sm:p-5" id="card-permissao-navegador">
        <div className="flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-10 h-10 rounded-full bg-info-container text-on-info-container flex items-center justify-center shrink-0">
                <MaterialSymbol name="devices" size={20} />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-bold text-on-surface">
                  Permissão deste navegador
                </h2>
                <p className="text-xs sm:text-sm text-on-surface-variant">
                  Necessária apenas para notificações exibidas fora da tela do
                  aplicativo.
                </p>
              </div>
            </div>

            <div className="shrink-0 self-start sm:self-center">
              <StatusChip
                size="sm"
                variant={permissionInfo.variant}
                icon={permissionInfo.icon}
                label={permissionInfo.label}
              />
            </div>
          </div>

          <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
            {permissionInfo.helper}
          </p>

          {pwaCapabilities && !pwaCapabilities.isSecureContext && (
            <div className="rounded-xl bg-warning-container/40 border border-warning-border/60 p-3 text-xs text-on-warning-container leading-relaxed">
              <strong>Requisito de hospedagem:</strong> notificações nativas e em segundo plano no celular exigem o aplicativo publicado em <strong>HTTPS</strong>.
            </div>
          )}

          {pwaCapabilities?.requiresPwaInstallForPush && (
            <div className="rounded-xl bg-surface-container-low border border-outline-variant/50 p-3 text-xs text-on-surface-variant leading-relaxed">
              <strong>iPhone / iPad:</strong> toque em <strong>Compartilhar → Adicionar à Tela de Início</strong> e abra o Contagem+ como aplicativo para receber alertas no aparelho.
            </div>
          )}

          <div className="flex flex-col sm:flex-row flex-wrap gap-2 pt-1">
            {browserPermission === 'default' && (
              <PrimaryButton
                type="button"
                iconLeft="notifications_active"
                isLoading={isRequestingPermission}
                disabled={Boolean(pwaCapabilities?.requiresPwaInstallForPush)}
                onClick={handleRequestBrowserPermission}
                className="w-full sm:w-auto min-h-[44px]"
              >
                {pwaCapabilities?.requiresPwaInstallForPush
                  ? 'Instale o app para ativar push'
                  : 'Autorizar no navegador'}
              </PrimaryButton>
            )}
            {browserPermission === 'granted' && (
              <SecondaryButton
                type="button"
                iconLeft="notifications_active"
                isLoading={isSendingTest}
                onClick={handleSendTestNotification}
                className="w-full sm:w-auto min-h-[44px]"
              >
                Enviar notificação de teste
              </SecondaryButton>
            )}
            {hasPushSubscription && (
              <SecondaryButton
                type="button"
                iconLeft="notifications_off"
                isLoading={isManagingPush}
                onClick={handleCancelPushSubscription}
                className="w-full sm:w-auto min-h-[44px]"
              >
                Cancelar push neste dispositivo
              </SecondaryButton>
            )}
          </div>
        </div>
      </Card>

      {/* 5. Nota transparente e restauração */}
      <InsightCard
        intent="info"
        icon="info"
        title="Somente notificações existentes"
        description="Atualmente a conclusão da frequência de domingo das unidades é a única notificação ativa no Contagem+. Novas notificações implementadas futuramente aparecerão automaticamente aqui para controle individual."
      />

      <div className="flex flex-col sm:flex-row sm:justify-end pt-1">
        <SecondaryButton
          type="button"
          iconLeft="restart_alt"
          disabled={isDefault}
          onClick={handleResetDefaults}
          className="w-full sm:w-auto"
        >
          Restaurar padrão
        </SecondaryButton>
      </div>
    </div>
  );
}
