import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { db } from '../../storage';
import {
  getPendingSundaysForUnit,
  createRetroactiveLink,
  listRetroactivePermissions,
} from '../retroactive-attendance';
import { CONTAGEM_STAKE_ID } from '../stakes';
import { AttendanceSession } from '../../types';

describe('GESTÃO: Frequência Retroativa', () => {
  beforeEach(() => {
    db.resetDemoData();
  });

  it('1. getPendingSundaysForUnit retorna apenas domingos sem registro na unidade', () => {
    const unitId = 'u1'; // Ala Barreiro
    const pendingSundays = getPendingSundaysForUnit(unitId, 26);

    assert.ok(pendingSundays.length > 0, 'Deve retornar domingos pendentes');

    // Cada item retornado não deve ter sessão concluída
    for (const option of pendingSundays) {
      const existing = db.getSessionByDate(unitId, option.date);
      const isCompleted = Boolean(existing && (existing.status === 'completed' || existing.status === 'no_meeting'));
      assert.equal(isCompleted, false, `O domingo ${option.date} não deveria ter sessão concluída`);
      assert.ok(option.label.includes(option.displayDate));
    }
  });

  it('2. Salvar sessão em um domingo o remove da lista de pendentes daquela unidade', () => {
    const unitId = 'u2'; // Ala Eldorado
    const pendingBefore = getPendingSundaysForUnit(unitId, 26);
    assert.ok(pendingBefore.length > 0);

    const targetSunday = pendingBefore[0].date;

    // Criar uma sessão para esse domingo
    const session: AttendanceSession = {
      id: `session_retro_test_${Date.now()}`,
      unitId,
      sessionDate: targetSunday,
      visitorsCount: 0,
      numericCount: 0,
      onlineCount: 0,
      status: 'completed',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    db.saveSessionForUnit(session, [], unitId);

    const pendingAfter = getPendingSundaysForUnit(unitId, 26);
    const stillPending = pendingAfter.some((p) => p.date === targetSunday);
    assert.equal(stillPending, false, 'O domingo registrado não deve mais aparecer como pendente');
  });

  it('3. createRetroactiveLink gera o link com token, url direta, texto e link do WhatsApp', () => {
    const unitId = 'u1';
    const pending = getPendingSundaysForUnit(unitId, 26);
    assert.ok(pending.length > 0);

    const targetSunday = pending[0].date;
    const reason = 'Líder ausente por motivo de saúde';

    const result = createRetroactiveLink({
      stakeId: CONTAGEM_STAKE_ID,
      unitId,
      targetSunday,
      reason,
      originUrl: 'https://contagemplus.app',
    });

    assert.ok(result.permission.id);
    assert.ok(result.permission.token);
    assert.equal(result.permission.unitId, unitId);
    assert.equal(result.permission.targetSunday, targetSunday);
    assert.equal(result.permission.reason, reason);
    assert.equal(result.permission.status, 'active');

    // Verificar formato da URL direta
    assert.match(result.directUrl, /https:\/\/contagemplus\.app\/unidade\/frequencia\/nova\?/);
    assert.match(result.directUrl, /date=/);
    assert.match(result.directUrl, /retroativo=true/);
    assert.match(result.directUrl, /unitId=u1/);
    assert.match(result.directUrl, new RegExp(`token=${result.permission.token}`));

    // Verificar WhatsApp
    assert.match(result.whatsappUrl, /https:\/\/api\.whatsapp\.com\/send\?text=/);
    assert.match(result.whatsappMessageText, /Acesse o link direto para realizar o lançamento:/);
    assert.ok(result.whatsappMessageText.includes(result.directUrl));

    // Verificar persistência no storage
    const stored = db.getRetroactivePermissionByToken(result.permission.token);
    assert.ok(stored);
    assert.equal(stored?.id, result.permission.id);
  });

  it('4. markRetroactivePermissionUsed atualiza o status para used', () => {
    const unitId = 'u1';
    const pending = getPendingSundaysForUnit(unitId, 26);
    assert.ok(pending.length > 0);

    const result = createRetroactiveLink({
      stakeId: CONTAGEM_STAKE_ID,
      unitId,
      targetSunday: pending[0].date,
      reason: 'Teste de uso',
    });

    assert.equal(db.getRetroactivePermissionByToken(result.permission.token)?.status, 'active');

    const updated = db.markRetroactivePermissionUsed(result.permission.token);
    assert.ok(updated);
    assert.equal(updated?.status, 'used');
    assert.ok(updated?.usedAt);

    const reloaded = db.getRetroactivePermissionByToken(result.permission.token);
    assert.equal(reloaded?.status, 'used');
  });

  it('5. listRetroactivePermissions lista as permissões da Estaca com status enriquecido', () => {
    const unitId = 'u1';
    const pending = getPendingSundaysForUnit(unitId, 26);
    assert.ok(pending.length > 0);

    createRetroactiveLink({
      stakeId: CONTAGEM_STAKE_ID,
      unitId,
      targetSunday: pending[0].date,
      reason: 'Primeira permissão',
    });

    const list = listRetroactivePermissions(CONTAGEM_STAKE_ID);
    assert.ok(list.length >= 1);
    const item = list[0];
    assert.equal(item.unitName, 'Ala Barreiro');
    assert.ok(item.targetSundayDisplay);
    assert.ok(item.createdAtDisplay);
    assert.equal(item.isCompleted, false);
  });
});
