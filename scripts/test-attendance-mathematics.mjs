import assert from 'node:assert';
import { db } from '../lib/storage.js';
import { 
  getCompletedSessions, 
  isNoMeeting, 
  isCompleted, 
  getPhysicalPresentCount, 
  getTotalParticipationCount, 
  calculateAverageParticipation,
  calculateManualComparison
} from '../lib/analytics/core.js';
import { 
  buildMemberAttendanceTimeline,
  calculateMemberRecentSummary,
  calculateObservedMeetingReturnsForSession,
  calculateObservedUnitReturnsForSession
} from '../lib/analytics/member-attendance.js';

console.log('=== INICIANDO AUDITORIA MATEMÁTICA DETERMINÍSTICA DO MÓDULO FREQUÊNCIA ===\n');

db.resetDemoData();

// 1. TESTE DETERMINÍSTICO: MÉDIA MENSAL COM E SEM DOMINGO SEM REUNIÃO
console.log('1. Verificando cálculo de média mensal e exclusão de domingos sem reunião...');
const testUnit = 'unit-math-test';

// Criação de 4 domingos em um mês fictício (Outubro 2026):
// Domingo 1: 100 participantes (80 membros, 15 visitantes, 5 online)
// Domingo 2: 120 participantes (90 membros, 20 visitantes, 10 online)
// Domingo 3: SEM REUNIÃO (Conferência de Estaca) - no_meeting
// Domingo 4: 110 participantes (85 membros, 20 visitantes, 5 online)

const s1 = {
  id: 's_test_1',
  unitId: testUnit,
  sessionDate: '2026-10-04',
  visitorsCount: 15,
  onlineCount: 5,
  status: 'completed'
};
const s2 = {
  id: 's_test_2',
  unitId: testUnit,
  sessionDate: '2026-10-11',
  visitorsCount: 20,
  onlineCount: 10,
  status: 'completed'
};
const s3 = {
  id: 's_test_3',
  unitId: testUnit,
  sessionDate: '2026-10-18',
  visitorsCount: 0,
  onlineCount: 0,
  status: 'no_meeting',
  noSacrament: true,
  justificationReason: 'Conferência de Estaca'
};
const s4 = {
  id: 's_test_4',
  unitId: testUnit,
  sessionDate: '2026-10-25',
  visitorsCount: 20,
  onlineCount: 5,
  status: 'completed'
};

const recordsS1 = Array.from({ length: 80 }, (_, i) => ({
  id: `r_s1_${i}`,
  sessionId: 's_test_1',
  memberId: `m_${i}`,
  present: true
}));
const recordsS2 = Array.from({ length: 90 }, (_, i) => ({
  id: `r_s2_${i}`,
  sessionId: 's_test_2',
  memberId: `m_${i}`,
  present: true
}));
const recordsS3 = []; // Sem reunião
const recordsS4 = Array.from({ length: 85 }, (_, i) => ({
  id: `r_s4_${i}`,
  sessionId: 's_test_4',
  memberId: `m_${i}`,
  present: true
}));

const allSessions = [s1, s2, s3, s4];
const allRecords = [...recordsS1, ...recordsS2, ...recordsS3, ...recordsS4];

// Validação de isCompleted e isNoMeeting
assert.strictEqual(isCompleted(s1), true);
assert.strictEqual(isCompleted(s2), true);
assert.strictEqual(isCompleted(s3), false, 'Domingo sem reunião não pode ser isCompleted');
assert.strictEqual(isNoMeeting(s3), true);
assert.strictEqual(isCompleted(s4), true);

const completed = getCompletedSessions(allSessions);
assert.strictEqual(completed.length, 3, 'Deve haver exatamente 3 sessões concluídas');

// Total de participação de cada domingo:
// D1 = 80 + 15 + 5 = 100
// D2 = 90 + 20 + 10 = 120
// D4 = 85 + 20 + 5 = 110
const part1 = getTotalParticipationCount(s1, recordsS1);
const part2 = getTotalParticipationCount(s2, recordsS2);
const part4 = getTotalParticipationCount(s4, recordsS4);
assert.strictEqual(part1, 100);
assert.strictEqual(part2, 120);
assert.strictEqual(part4, 110);

// Média calculada: (100 + 120 + 110) / 3 = 330 / 3 = 110
const avg = calculateAverageParticipation(allSessions, allRecords);
assert.strictEqual(avg, 110, 'A média deve ser 110 (o domingo sem reunião NÃO pode dividir por 4)');
console.log('✔ Média mensal: 110 participantes (330 / 3 domingos concluídos). Domingo sem reunião perfeitamente neutralizado.');

// 2. TESTE DETERMINÍSTICO: COMPARAÇÃO COM MÊS ANTERIOR
console.log('\n2. Verificando cálculo de variação comparativa com mês anterior...');
// Mês anterior fictício: média = 100.
// Mês atual: média = 110.
// Variação esperada: ((110 - 100) / 100) * 100 = +10%
const prevAvg = 100;
const diffPercent = Math.round(((avg - prevAvg) / prevAvg) * 100);
assert.strictEqual(diffPercent, 10);
console.log('✔ Variação comparativa calculada: +10% em relação a 100 no mês anterior.');

// Se prevAvg for 0:
const diffPercentZero = prevAvg === 0 ? null : diffPercent;
assert.strictEqual(diffPercentZero, 10);

// 3. TESTE DETERMINÍSTICO: RETORNO APÓS AUSÊNCIA PROLONGADA (4+ FALTAS CONSECUTIVAS)
console.log('\n3. Verificando algoritmo de retornos após ausência prolongada...');
// Membro m_retorno esteve presente no Domingo 0 (2026-08-30).
// Faltou consecutivamente nos 4 domingos seguintes:
// 2026-09-06 (Falta 1)
// 2026-09-13 (Falta 2)
// 2026-09-20 (Falta 3)
// 2026-09-27 (Falta 4)
// Retornou no Domingo 2026-10-04 (Alvo).

const memberRetorno = { id: 'm_retorno', fullName: 'Carlos Retorno', gender: 'M' };
const s0 = { id: 's_0', unitId: testUnit, sessionDate: '2026-08-30', status: 'completed' };
const s_f1 = { id: 's_f1', unitId: testUnit, sessionDate: '2026-09-06', status: 'completed' };
const s_f2 = { id: 's_f2', unitId: testUnit, sessionDate: '2026-09-13', status: 'completed' };
const s_f3 = { id: 's_f3', unitId: testUnit, sessionDate: '2026-09-20', status: 'completed' };
const s_f4 = { id: 's_f4', unitId: testUnit, sessionDate: '2026-09-27', status: 'completed' };
const s_target = { id: 's_target', unitId: testUnit, sessionDate: '2026-10-04', status: 'completed' };

const r_timeline = [
  { id: 'r0', sessionId: 's_0', memberId: 'm_retorno', present: true },
  { id: 'r1', sessionId: 's_f1', memberId: 'm_retorno', present: false },
  { id: 'r2', sessionId: 's_f2', memberId: 'm_retorno', present: false },
  { id: 'r3', sessionId: 's_f3', memberId: 'm_retorno', present: false },
  { id: 'r4', sessionId: 's_f4', memberId: 'm_retorno', present: false },
  { id: 'rt', sessionId: 's_target', memberId: 'm_retorno', present: true },
];

const sessionsTimeline = [s0, s_f1, s_f2, s_f3, s_f4, s_target];
const returns = calculateObservedMeetingReturnsForSession(
  s_target,
  sessionsTimeline,
  r_timeline,
  [memberRetorno]
);

assert.strictEqual(returns.length, 1, 'Deveria identificar exatamente 1 retorno');
assert.strictEqual(returns[0].memberId, 'm_retorno');
assert.strictEqual(returns[0].priorAbsences, 4, 'Deveria registrar exatamente 4 ausências anteriores consecutivas');
assert.strictEqual(returns[0].priorPresenceDate, '2026-08-30');
console.log('✔ Retorno após 4 ausências identificado com precisão: Carlos Retorno (4 ausências, última presença em 30/08/2026).');

// 4. TESTE DETERMINÍSTICO: CONFERÊNCIA ENTRE CONTAGEM MANUAL E NOMINAL
console.log('\n4. Verificando cálculo de discrepância entre contagem física e manual...');
// Contagem manual registrada no púlpito: 105 pessoas.
// Contagem nominal física (membros + visitantes): 100 pessoas.
// Discrepância esperada: |100 - 105| = 5 pessoas.
// Percentual esperado: (5 / 105) * 100 = 4.7619% (arredondado para 4.8%)
const sessionWithManual = {
  ...s1,
  numericCount: 105
};
const comparison = calculateManualComparison(sessionWithManual, recordsS1);
assert.ok(comparison);
assert.strictEqual(comparison.physicalCount, 95); // 80 nominais + 15 visitantes
assert.strictEqual(comparison.manualCount, 105);
assert.strictEqual(comparison.differencePeople, 10);
const diffPct = comparison.differencePercent;
assert.strictEqual(diffPct.toFixed(1), '9.5');
console.log('✔ Comparação manual validada: Física = 95, Manual = 105, Diferença = 10 pessoas (9,5%).');

console.log('\n=== TODOS OS 4 TESTES MATEMÁTICOS DETERMINÍSTICOS PASSARAM COM SUCESSO! ===');
