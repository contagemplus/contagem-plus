import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWhatsAppUrl,
  formatUnitLocation,
  getUnitProfileSummaryForConference,
  saveUnitConference,
  deleteUnitConference,
  getUnitConferencesGroupedByMonth,
  getAvailableConferenceYears,
  isSundayIsoDate,
  getUnitConferenceLabel,
  getUnitConferenceForDate,
  getUpcomingUnitConference,
} from '../unit-conferences';
import { evaluateNewFrequencyFlow } from '../../attendance-new-flow';
import { db } from '../../storage';
import { UnitConference, UnitProfile } from '../../types';

test('Unit Conferences - buildWhatsAppUrl', () => {
  assert.equal(buildWhatsAppUrl('31 98525-3175'), 'https://wa.me/5531985253175');
  assert.equal(buildWhatsAppUrl('(31) 98525-3175'), 'https://wa.me/5531985253175');
  assert.equal(buildWhatsAppUrl('+55 31 98525-3175'), 'https://wa.me/5531985253175');
  assert.equal(buildWhatsAppUrl(''), undefined);
  assert.equal(buildWhatsAppUrl(undefined), undefined);
});

test('Unit Conferences - formatUnitLocation', () => {
  const profileWithStructuredLocation: Partial<UnitProfile> = {
    location: {
      street: 'Rua das Flores',
      number: '123',
      neighborhood: 'Jardim',
      city: 'Contagem',
      state: 'MG',
      zipCode: '32000-000',
    },
  };
  const result = formatUnitLocation(profileWithStructuredLocation as UnitProfile);
  assert.ok(result.text.includes('Rua das Flores, 123'));
  assert.ok(result.text.includes('Contagem - MG'));
  assert.equal(result.isComplete, true);

  const profileLegacy: Partial<UnitProfile> = {
    location: {
      addressLine1: 'Av. Principal, 500',
      addressLine2: 'Belo Horizonte - MG',
    },
  };
  const legacyResult = formatUnitLocation(profileLegacy as UnitProfile);
  assert.ok(legacyResult.text.includes('Av. Principal, 500'));
  assert.equal(legacyResult.isComplete, true);
});

test('Unit Conferences - getUnitProfileSummaryForConference', () => {
  const summary = getUnitProfileSummaryForConference('u1');
  assert.equal(summary.unitId, 'u1');
  assert.ok(summary.unitName.includes('Barreiro'));
  assert.ok(summary.meetingTime.length > 0);
  assert.ok(summary.bishopricLeaders.length > 0);
  // O bispo deve ter WhatsApp no demo data
  const bispo = summary.bishopricLeaders.find(l => l.role.toLowerCase().includes('bispo'));
  assert.ok(bispo);
  assert.ok(bispo?.whatsappUrl?.startsWith('https://wa.me/'));
});

test('Unit Conferences - save, month grouping, multiple units per month and delete', () => {
  const testStakeId = 's_test_conf';

  // 1. Cadastrar duas conferências em Março de 2026 (mesmo mês!)
  const conf1 = saveUnitConference({
    stakeId: testStakeId,
    unitId: 'u1',
    date: '2026-03-15',
    time: '10:00',
  });

  const conf2 = saveUnitConference({
    stakeId: testStakeId,
    unitId: 'u2',
    date: '2026-03-22',
    time: '09:00',
  });

  // 2. Cadastrar uma conferência em Maio de 2026
  const conf3 = saveUnitConference({
    stakeId: testStakeId,
    unitId: 'u3',
    date: '2026-05-17',
    time: '10:00',
  });

  // 3. Verificar agrupamento por mês:
  // Só devem aparecer os meses com conferências cadastradas (Março e Maio, outros meses como Janeiro, Fevereiro, Abril NÃO devem aparecer)
  const grouped2026 = getUnitConferencesGroupedByMonth(testStakeId, 2026);
  assert.equal(grouped2026.length, 2, 'Devem existir apenas 2 meses no grupo (Março e Maio)');

  const marcoGroup = grouped2026.find(g => g.month === 3);
  assert.ok(marcoGroup, 'Grupo de Março deve existir');
  assert.equal(marcoGroup?.monthName, 'Março');
  assert.equal(marcoGroup?.conferences.length, 2, 'Março deve conter 2 unidades');

  const maioGroup = grouped2026.find(g => g.month === 5);
  assert.ok(maioGroup, 'Grupo de Maio deve existir');
  assert.equal(maioGroup?.monthName, 'Maio');
  assert.equal(maioGroup?.conferences.length, 1, 'Maio deve conter 1 unidade');

  // 4. Verificar anos disponíveis
  const years = getAvailableConferenceYears(testStakeId);
  assert.ok(years.includes(2026));

  // 5. Testar exclusão
  deleteUnitConference(conf1.id);
  deleteUnitConference(conf2.id);
  deleteUnitConference(conf3.id);

  const afterDelete = getUnitConferencesGroupedByMonth(testStakeId, 2026);
  assert.equal(afterDelete.length, 0);
});

test('Unit Conferences - validação de domingo, consulta por unidade e permissão normal de frequência', () => {
  // 1. Validação de domingo local
  assert.equal(isSundayIsoDate('2026-11-15'), true);
  assert.equal(isSundayIsoDate('2026-11-14'), false);
  assert.equal(isSundayIsoDate('invalid'), false);

  // 2. Rótulo Ala vs Ramo
  assert.equal(getUnitConferenceLabel('Ala Barreiro'), 'Conferência da Ala');
  assert.equal(getUnitConferenceLabel('Ramo Ibirité'), 'Conferência do Ramo');
  assert.equal(getUnitConferenceLabel('Unidade X', 'ramo'), 'Conferência do Ramo');

  // 3. Integração com a base da unidade (u1 pertence a s1)
  const confDate = '2026-10-18'; // Domingo
  const prevUnitConfs = (db as any).data.unitConferences || [];
  const prevSessions = (db as any).data.sessions || [];
  (db as any).data.unitConferences = [];
  (db as any).data.sessions = [];

  try {
    const unit1 = db.getUnit('u1')!;
    const created = saveUnitConference({
      stakeId: unit1.stakeId || 's1',
      unitId: 'u1',
      date: confDate,
      time: '09:30',
      notes: 'Presença da Presidência da Estaca',
    });

    const exact = getUnitConferenceForDate('u1', confDate);
    assert.ok(exact);
    assert.equal(exact?.conference.id, created.id);
    assert.equal(exact?.meetingTime, '09:30');
    assert.equal(getUnitConferenceForDate('u2', confDate), null);

    // Consulta de próxima conferência respeitando janela maxDaysAhead
    const withinWindow = getUpcomingUnitConference('u1', '2026-10-04', 30);
    assert.ok(withinWindow);
    assert.equal(withinWindow?.conference.id, created.id);
    const outOfWindow = getUpcomingUnitConference('u1', '2026-09-01', 30);
    assert.equal(outOfWindow, null);

    // Domingo de Conferência da Ala NÃO bloqueia o lançamento da frequência da unidade
    const flow = evaluateNewFrequencyFlow('u1', null, confDate);
    assert.equal(flow.type, 'navigate');
    if (flow.type === 'navigate') {
      assert.equal(flow.date, confDate);
    }

    db.saveSession(
      {
        id: 's_unit_conf_test',
        unitId: 'u1',
        sessionDate: confDate,
        visitorsCount: 2,
        numericCount: 110,
        onlineCount: 0,
        status: 'completed',
        createdAt: '',
        updatedAt: '',
      },
      []
    );
    const savedSess = db.getSessionByDate('u1', confDate);
    assert.ok(savedSess);
    assert.equal(savedSess?.numericCount, 110);
  } finally {
    (db as any).data.unitConferences = prevUnitConfs;
    (db as any).data.sessions = prevSessions;
  }
});
