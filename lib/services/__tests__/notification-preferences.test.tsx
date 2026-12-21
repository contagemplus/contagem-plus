import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  EXISTING_APP_NOTIFICATIONS,
  areNotificationPreferencesDefault,
  getNotificationPreferences,
  getNotificationPreferencesStorageKey,
  resetNotificationPreferences,
  resolveStakeSundayCompletionDelivery,
  saveNotificationPreferences,
} from '../notification-preferences';
import EstacaNotificacoesPage from '../../../app/(app)/estaca/notificacoes/page';

describe('Preferências e Página de Notificações (/estaca/notificacoes)', () => {
  const testUser = 'teste_lider_estaca';

  beforeEach(() => {
    resetNotificationPreferences(testUser);
  });

  it('1. catálogo lista exclusivamente a única notificação existente no aplicativo', () => {
    assert.equal(EXISTING_APP_NOTIFICATIONS.length, 1);
    assert.equal(EXISTING_APP_NOTIFICATIONS[0].id, 'stake_sunday_attendance_completion');
    assert.equal(EXISTING_APP_NOTIFICATIONS[0].scope, 'estaca');
    assert.equal(EXISTING_APP_NOTIFICATIONS[0].scheduleLabel, 'Somente aos domingos');
  });

  it('2. retorna todas as notificações e canais ativos por padrão', () => {
    const prefs = getNotificationPreferences(testUser);

    assert.equal(prefs.enabled, true);
    assert.equal(prefs.items.stakeSundayAttendanceCompletion, true);
    assert.equal(prefs.channels.inAppToast, true);
    assert.equal(prefs.channels.browserNotification, true);
    assert.equal(areNotificationPreferencesDefault(prefs), true);
    assert.equal(
      getNotificationPreferencesStorageKey(testUser),
      'contagem_plus_notification_prefs_v1_teste_lider_estaca'
    );
  });

  it('3. resolveStakeSundayCompletionDelivery respeita chave geral, item e canais', () => {
    assert.deepEqual(
      resolveStakeSundayCompletionDelivery(DEFAULT_NOTIFICATION_PREFERENCES),
      {
        shouldDeliver: true,
        deliverInAppToast: true,
        deliverBrowserNotification: true,
      }
    );

    // Chave geral desligada bloqueia todos os canais
    assert.deepEqual(
      resolveStakeSundayCompletionDelivery({
        ...DEFAULT_NOTIFICATION_PREFERENCES,
        enabled: false,
      }),
      {
        shouldDeliver: false,
        deliverInAppToast: false,
        deliverBrowserNotification: false,
      }
    );

    // Notificação específica desligada bloqueia todos os canais
    assert.deepEqual(
      resolveStakeSundayCompletionDelivery({
        ...DEFAULT_NOTIFICATION_PREFERENCES,
        items: { stakeSundayAttendanceCompletion: false },
      }),
      {
        shouldDeliver: false,
        deliverInAppToast: false,
        deliverBrowserNotification: false,
      }
    );

    // Somente canal do navegador ativo
    assert.deepEqual(
      resolveStakeSundayCompletionDelivery({
        ...DEFAULT_NOTIFICATION_PREFERENCES,
        channels: { inAppToast: false, browserNotification: true },
      }),
      {
        shouldDeliver: true,
        deliverInAppToast: false,
        deliverBrowserNotification: true,
      }
    );

    // Ambos os canais desativados não entregam
    assert.deepEqual(
      resolveStakeSundayCompletionDelivery({
        ...DEFAULT_NOTIFICATION_PREFERENCES,
        channels: { inAppToast: false, browserNotification: false },
      }),
      {
        shouldDeliver: false,
        deliverInAppToast: false,
        deliverBrowserNotification: false,
      }
    );
  });

  it('4. persiste alterações parciais e restaura o padrão corretamente', () => {
    const afterItemOff = saveNotificationPreferences(
      { items: { stakeSundayAttendanceCompletion: false } },
      testUser
    );
    assert.equal(afterItemOff.enabled, true);
    assert.equal(afterItemOff.items.stakeSundayAttendanceCompletion, false);
    assert.equal(afterItemOff.channels.inAppToast, true);
    assert.equal(areNotificationPreferencesDefault(afterItemOff), false);
    assert.ok(afterItemOff.updatedAt);

    const afterMasterOff = saveNotificationPreferences({ enabled: false }, testUser);
    assert.equal(afterMasterOff.enabled, false);
    assert.equal(afterMasterOff.items.stakeSundayAttendanceCompletion, false);

    const reloaded = getNotificationPreferences(testUser);
    assert.equal(reloaded.enabled, false);
    assert.equal(reloaded.items.stakeSundayAttendanceCompletion, false);

    const reset = resetNotificationPreferences(testUser);
    assert.equal(reset.enabled, true);
    assert.equal(reset.items.stakeSundayAttendanceCompletion, true);
    assert.equal(reset.channels.inAppToast, true);
    assert.equal(reset.channels.browserNotification, true);
    assert.equal(areNotificationPreferencesDefault(reset), true);
  });

  it('5. renderiza a página /estaca/notificacoes sem classes dark: e com os controles esperados', () => {
    const html = renderToStaticMarkup(<EstacaNotificacoesPage />);

    assert.match(html, /Notificações/);
    assert.match(html, /Receber notificações do aplicativo/);
    assert.match(html, /Notificações disponíveis \(1\)/);
    assert.match(html, /Conclusão da frequência de domingo/);
    assert.match(html, /Somente aos domingos/);
    assert.match(html, /Aviso dentro do aplicativo/);
    assert.match(html, /Notificação do navegador \/ dispositivo/);
    assert.match(html, /Permissão deste navegador/);
    assert.match(html, /Restaurar padrão/);
    assert.doesNotMatch(html, /\bdark:/);
  });

  it('6. menu de três pontos do cabeçalho e notificador dominical estão integrados às preferências', () => {
    const rootDir = process.cwd();
    const topBarSource = fs.readFileSync(
      path.join(rootDir, 'components', 'layout', 'top-bar.tsx'),
      'utf8'
    );
    const notifierSource = fs.readFileSync(
      path.join(rootDir, 'components', 'stake', 'StakeSundayCompletionNotifier.tsx'),
      'utf8'
    );

    assert.match(topBarSource, /href="\/estaca\/notificacoes"/);
    assert.match(topBarSource, /id="btn-menu-notificacoes"/);
    assert.match(topBarSource, /Notificações/);

    assert.match(notifierSource, /getNotificationPreferences/);
    assert.match(notifierSource, /resolveStakeSundayCompletionDelivery/);
    assert.match(notifierSource, /NOTIFICATION_PREFS_UPDATED_EVENT/);
  });
});
