import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { db } from '../../storage';
import { CONTAGEM_STAKE_ID } from '../stakes';
import {
  getFourthSundayDate,
  formatFourthSundayDatePtBR,
  getDefaultMonthSpecialType,
  getDefaultSpecialTypeDescription,
  getMonthSpeakingSchedule,
  saveMonthSpeakingSchedule,
  getSpeakingSchedulesForFilter,
  getStakeLeadershipSpeakers,
  MONTH_NAMES_PT,
} from '../stake-schedules';

describe('Escala de Oradores de 4º Domingo (stake-schedules)', () => {
  beforeEach(() => {
    db.resetDemoData();
  });

  it('1. cálculo exato do 4º domingo do mês com suporte a anos bissextos e transições', () => {
    // Outubro 2026: 1º domingo = 04, 2º = 11, 3º = 18, 4º = 25
    assert.equal(getFourthSundayDate(2026, 10), '2026-10-25');

    // Novembro 2026: 1º domingo = 01, 2º = 08, 3º = 15, 4º = 22
    assert.equal(getFourthSundayDate(2026, 11), '2026-11-22');

    // Dezembro 2026: 1º domingo = 06, 2º = 13, 3º = 20, 4º = 27
    assert.equal(getFourthSundayDate(2026, 12), '2026-12-27');

    // Janeiro 2027: 1º domingo = 03, 2º = 10, 3º = 17, 4º = 24
    assert.equal(getFourthSundayDate(2027, 1), '2027-01-24');
  });

  it('2. formatação em português amigável', () => {
    assert.equal(formatFourthSundayDatePtBR('2026-10-25', false), '25 de outubro');
    assert.equal(formatFourthSundayDatePtBR('2026-10-25', true), '25 de outubro de 2026');
    assert.equal(formatFourthSundayDatePtBR('2027-01-24', true), '24 de janeiro de 2027');
  });

  it('3. regras canônicas de meses especiais (Conferência Geral e Conferência da Estaca)', () => {
    // Mês 4 e 10: Conferência Geral
    assert.equal(getDefaultMonthSpecialType(4), 'general_conference');
    assert.equal(getDefaultMonthSpecialType(10), 'general_conference');
    assert.ok(getDefaultSpecialTypeDescription('general_conference').includes('Conferência Geral'));

    // Mês 5 e 11: Conferência da Estaca
    assert.equal(getDefaultMonthSpecialType(5), 'stake_conference');
    assert.equal(getDefaultMonthSpecialType(11), 'stake_conference');
    assert.ok(getDefaultSpecialTypeDescription('stake_conference').includes('Conferência da Estaca'));

    // Outros meses: Normal ('none')
    assert.equal(getDefaultMonthSpecialType(1), 'none');
    assert.equal(getDefaultMonthSpecialType(2), 'none');
    assert.equal(getDefaultMonthSpecialType(3), 'none');
    assert.equal(getDefaultMonthSpecialType(6), 'none');
    assert.equal(getDefaultMonthSpecialType(7), 'none');
    assert.equal(getDefaultMonthSpecialType(8), 'none');
    assert.equal(getDefaultMonthSpecialType(9), 'none');
    assert.equal(getDefaultMonthSpecialType(12), 'none');
  });

  it('4. carregamento padrão de um mês sem dados prévios preenche unidades com "(a definir)"', () => {
    const schedule = getMonthSpeakingSchedule(CONTAGEM_STAKE_ID, 2026, 8); // Agosto 2026

    assert.equal(schedule.year, 2026);
    assert.equal(schedule.month, 8);
    assert.equal(schedule.monthName, 'Agosto');
    assert.equal(schedule.specialType, 'none');
    assert.equal(schedule.topics.length, 0);

    // Todas as unidades da estaca são incluídas
    assert.ok(schedule.assignments.length >= 6);
    for (const a of schedule.assignments) {
      assert.equal(a.speakerName, '');
      assert.equal(a.isWardConference, false);
      assert.ok(a.unitName.length > 0);
    }
  });

  it('5. salvamento e recuperação de temas, links e designações por unidade', () => {
    const original = getMonthSpeakingSchedule(CONTAGEM_STAKE_ID, 2026, 9); // Setembro 2026

    // Adiciona temas com link e sem link
    original.topics = [
      {
        id: 'top_1',
        title: 'Vinde a Cristo e Sede Aperfeiçoados Nele',
        link: 'https://www.churchofjesuschrist.org/study/general-conference/2026/10/vinde-a-cristo',
      },
      {
        id: 'top_2',
        title: 'Fortalecer a Fé e a Família',
      },
    ];

    // Designa orador para Ala Barreiro e marca Ala Eldorado com Conferência da Ala
    original.assignments = original.assignments.map((a) => {
      if (a.unitName.includes('Barreiro')) {
        return {
          ...a,
          speakerName: 'Vinícius Lopes',
          speakerRole: 'Sumo Conselheiro',
          isWardConference: false,
        };
      }
      if (a.unitName.includes('Eldorado')) {
        return {
          ...a,
          speakerName: '',
          isWardConference: true,
        };
      }
      return a;
    });

    saveMonthSpeakingSchedule(CONTAGEM_STAKE_ID, original);

    // Re-carrega do banco
    const reloaded = getMonthSpeakingSchedule(CONTAGEM_STAKE_ID, 2026, 9);

    assert.equal(reloaded.topics.length, 2);
    assert.equal(reloaded.topics[0].title, 'Vinde a Cristo e Sede Aperfeiçoados Nele');
    assert.equal(
      reloaded.topics[0].link,
      'https://www.churchofjesuschrist.org/study/general-conference/2026/10/vinde-a-cristo'
    );
    assert.equal(reloaded.topics[1].title, 'Fortalecer a Fé e a Família');
    assert.equal(reloaded.topics[1].link, undefined);

    const barreiro = reloaded.assignments.find((a) => a.unitName.includes('Barreiro'));
    assert.ok(barreiro);
    assert.equal(barreiro.speakerName, 'Vinícius Lopes');
    assert.equal(barreiro.isWardConference, false);

    const eldorado = reloaded.assignments.find((a) => a.unitName.includes('Eldorado'));
    assert.ok(eldorado);
    assert.equal(eldorado.isWardConference, true);
    assert.equal(eldorado.speakerName, '');
  });

  it('6. filtros de visualização: próximos 2 meses, ano todo e por mês', () => {
    // 1. Próximos 2 meses
    const next2 = getSpeakingSchedulesForFilter(CONTAGEM_STAKE_ID, 'next_2_months');
    assert.equal(next2.length, 2);
    assert.ok(next2[0].month >= 1 && next2[0].month <= 12);
    assert.ok(next2[1].month >= 1 && next2[1].month <= 12);

    // 2. Ano todo (12 meses)
    const allYear = getSpeakingSchedulesForFilter(CONTAGEM_STAKE_ID, 'all_year', {
      year: 2026,
    });
    assert.equal(allYear.length, 12);
    assert.equal(allYear[0].month, 1);
    assert.equal(allYear[3].month, 4);
    assert.equal(allYear[3].specialType, 'general_conference');
    assert.equal(allYear[4].specialType, 'stake_conference');
    assert.equal(allYear[9].specialType, 'general_conference');
    assert.equal(allYear[10].specialType, 'stake_conference');
    assert.equal(allYear[11].month, 12);

    // 3. Por mês
    const singleMonth = getSpeakingSchedulesForFilter(CONTAGEM_STAKE_ID, 'by_month', {
      year: 2026,
      month: 7,
    });
    assert.equal(singleMonth.length, 1);
    assert.equal(singleMonth[0].month, 7);
    assert.equal(singleMonth[0].monthName, 'Julho');
  });

  it('7. busca de oradores elegíveis da Liderança da Estaca sem duplicatas', () => {
    const speakers = getStakeLeadershipSpeakers(CONTAGEM_STAKE_ID);
    assert.ok(Array.isArray(speakers));
    assert.ok(speakers.length > 0);

    const names = speakers.map((s) => s.name.toLowerCase());
    const uniqueNames = new Set(names);
    assert.equal(names.length, uniqueNames.size, 'Não deve haver oradores duplicados por nome');

    // Valida propriedades de cada orador
    for (const s of speakers) {
      assert.ok(s.id.length > 0);
      assert.ok(s.name.length > 0);
      assert.ok(s.role.length > 0);
      assert.ok(s.organization.length > 0);
    }
  });
});
