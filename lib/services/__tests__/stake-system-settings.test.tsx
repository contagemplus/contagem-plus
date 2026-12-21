import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { db } from '../../storage';
import { CONTAGEM_STAKE_ID } from '../stakes';
import {
  DEFAULT_ACTIVITY_MEETINGS_WINDOW,
  formatActivityWindowCriteria,
  getActivityMeetingsWindowForStake,
  getActivityMeetingsWindowForUnit,
  getStakeIndicatorSettings,
  resetStakeIndicatorSettings,
  updateStakeIndicatorSettings,
} from '../stake-system-settings';
import { getUnitNewMemberRetention } from '../../analytics/new-member-retention';
import { getStakeAnalytics } from '../../analytics/stake-metrics';
import { GESTAO_MODULE_CARDS } from '../account-permissions';
import { StakeScopeProvider } from '@/components/stake/management/stake-scope-provider';
import GestaoClient from '../../../app/(app)/estaca/gestao/gestao-client';
import BaseDadosBackupPage from '../../../app/(app)/estaca/gestao/base-dados/page';
import type { AttendanceRecord, AttendanceSession, Member } from '../../types';

function makeLocalSundays(count: number, endDateIso = '2026-11-22'): string[] {
  const [y, m, d] = endDateIso.split('-').map(Number);
  const dates: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const dt = new Date(Date.UTC(y, m - 1, d - i * 7));
    dates.push(dt.toISOString().slice(0, 10));
  }
  return dates;
}

describe('Gestão > Base de Dados & Backup e Configurações dos Indicadores', () => {
  beforeEach(() => {
    db.resetDemoData();
  });

  it('1. Usa 12 domingos como padrão para Estaca e Unidades e valida alterações', () => {
    assert.equal(DEFAULT_ACTIVITY_MEETINGS_WINDOW, 12);
    assert.equal(getActivityMeetingsWindowForStake(CONTAGEM_STAKE_ID), 12);
    assert.equal(getActivityMeetingsWindowForUnit('u1'), 12);
    assert.equal(
      getStakeIndicatorSettings(CONTAGEM_STAKE_ID).activityMeetingsWindow,
      12
    );

    // Salva novo valor válido
    const saved = updateStakeIndicatorSettings(CONTAGEM_STAKE_ID, {
      activityMeetingsWindow: 8,
    });
    assert.equal(saved.activityMeetingsWindow, 8);
    assert.equal(getActivityMeetingsWindowForStake(CONTAGEM_STAKE_ID), 8);
    assert.equal(getActivityMeetingsWindowForUnit('u1'), 8);
    assert.equal(
      formatActivityWindowCriteria(8),
      'Pelo menos 1 presença nas últimas 8 reuniões sacramentais'
    );

    // Valida limites (1..52, inteiro)
    assert.throws(() =>
      updateStakeIndicatorSettings(CONTAGEM_STAKE_ID, {
        activityMeetingsWindow: 0,
      })
    );
    assert.throws(() =>
      updateStakeIndicatorSettings(CONTAGEM_STAKE_ID, {
        activityMeetingsWindow: 53,
      })
    );
    assert.throws(() =>
      updateStakeIndicatorSettings(CONTAGEM_STAKE_ID, {
        activityMeetingsWindow: 10.5,
      })
    );

    // Restaura padrão 12
    const reset = resetStakeIndicatorSettings(CONTAGEM_STAKE_ID);
    assert.equal(reset.activityMeetingsWindow, 12);
    assert.equal(getActivityMeetingsWindowForStake(CONTAGEM_STAKE_ID), 12);
  });

  it('2. Alterar a quantidade de domingos muda imediatamente a classificação Ativo/Inativo nos Indicadores', () => {
    const unitId = 'u1';
    const sundays = makeLocalSundays(14, '2026-11-22'); // índice 0..13 (14 domingos)

    const testMember: Member = {
      id: 'mem_config_window_test',
      unitId,
      fullName: 'Lucas Configuracao Teste',
      gender: 'M',
      baptismDate: sundays[0],
      participatesInAttendance: true,
      createdAt: '2026-08-01T00:00:00.000Z',
      updatedAt: '2026-08-01T00:00:00.000Z',
    };
    db.saveMemberForUnit(testMember, unitId);

    // Presença única exatamente 10 reuniões atrás (índice 4 de 0..13; nos últimos 12 [índices 2..13], fora dos últimos 8 [índices 6..13])
    sundays.forEach((dateStr, idx) => {
      const sessionId = `sess_cfg_${idx}`;
      const session: AttendanceSession = {
        id: sessionId,
        unitId,
        sessionDate: dateStr,
        visitorsCount: 0,
        status: 'completed',
        createdAt: `${dateStr}T10:00:00.000Z`,
        updatedAt: `${dateStr}T12:00:00.000Z`,
      };
      const records: AttendanceRecord[] = [
        {
          id: `rec_${sessionId}_${testMember.id}`,
          sessionId,
          memberId: testMember.id,
          memberNameSnapshot: testMember.fullName,
          present: idx === 4,
        },
      ];
      db.saveSessionForUnit(session, records, unitId);
    });

    // Padrão (12 domingos): presença no índice 4 está dentro das últimas 12 reuniões -> ATIVO
    const defaultUnitRetention = getUnitNewMemberRetention(unitId, {
      referenceDate: '2026-11-22',
    });
    const defaultItem = defaultUnitRetention.nominalList.find(
      (m) => m.memberId === testMember.id
    );
    assert.ok(defaultItem);
    assert.equal(defaultItem.isActive, true);
    assert.equal(defaultUnitRetention.activityMeetingsWindow, 12);

    // Altera para 8 domingos na Estaca -> índice 4 fica fora das últimas 8 -> INATIVO na Unidade e na Estaca
    updateStakeIndicatorSettings(CONTAGEM_STAKE_ID, {
      activityMeetingsWindow: 8,
    });

    const unitAfterUpdate = getUnitNewMemberRetention(unitId, {
      referenceDate: '2026-11-22',
    });
    const itemAfterUpdate = unitAfterUpdate.nominalList.find(
      (m) => m.memberId === testMember.id
    );
    assert.ok(itemAfterUpdate);
    assert.equal(itemAfterUpdate.isActive, false);
    assert.equal(unitAfterUpdate.activityMeetingsWindow, 8);
    assert.equal(unitAfterUpdate.consideredMeetings.count, 8);

    const stakeAnalytics = getStakeAnalytics(CONTAGEM_STAKE_ID, {
      year: 2026,
      periodType: 'quarter',
      quarter: 4,
      month: 10,
      selectedUnitId: unitId,
    });
    assert.equal(stakeAnalytics.newMemberRetention.activityMeetingsWindow, 8);
    const stakeMember = stakeAnalytics.newMemberRetention.nominalList.find(
      (m) => m.memberId === testMember.id
    );
    assert.ok(stakeMember);
    assert.equal(stakeMember.isActive, false);

    // Restaura padrão (12) -> volta a ATIVO
    resetStakeIndicatorSettings(CONTAGEM_STAKE_ID);
    const restored = getUnitNewMemberRetention(unitId, {
      referenceDate: '2026-11-22',
    });
    const restoredItem = restored.nominalList.find(
      (m) => m.memberId === testMember.id
    );
    assert.ok(restoredItem);
    assert.equal(restoredItem.isActive, true);
  });

  it('3. Gestão remove Usuários & Acessos, ativa Base de Dados & Backup e renderiza página de configuração', () => {
    assert.equal(
      GESTAO_MODULE_CARDS.some((c) => c.id === 'usuarios_acessos'),
      false
    );
    assert.equal(
      GESTAO_MODULE_CARDS.some((c) => c.id === 'base_dados_backup'),
      true
    );

    const stake = db.getStake(CONTAGEM_STAKE_ID)!;
    const units = db.getUnitsByStake(CONTAGEM_STAKE_ID);

    const gestaoHtml = renderToStaticMarkup(
      <StakeScopeProvider scope={{ stake, units }}>
        <GestaoClient />
      </StakeScopeProvider>
    );

    assert.doesNotMatch(gestaoHtml, /Usuários &amp; Acessos/);
    assert.doesNotMatch(gestaoHtml, /card-usuarios-acessos/);
    assert.match(gestaoHtml, /card-base-dados/);
    assert.match(gestaoHtml, /\/estaca\/gestao\/base-dados/);

    const settingsHtml = renderToStaticMarkup(
      <StakeScopeProvider scope={{ stake, units }}>
        <BaseDadosBackupPage />
      </StakeScopeProvider>
    );

    assert.match(settingsHtml, /Base de Dados &amp; Backup/);
    assert.match(settingsHtml, /Configurações dos Indicadores/);
    assert.match(
      settingsHtml,
      /Domingos para definir membro Ativo ou Inativo/
    );
    assert.match(settingsHtml, /Atual: 12 domingos/);
    assert.match(settingsHtml, /Exportar backup/);
  });
});
