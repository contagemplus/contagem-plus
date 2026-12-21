import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateParticipationAnalytics,
  calculateHymnsAnalytics,
  getMemberLastSacramentalParticipation,
} from '../sacramental-indicators';
import { SacramentalMeetingRecord, Member, Hymn } from '../../types';

test('calculateParticipationAnalytics: calcula oradores, orações e membros sugeridos corretamente', () => {
  const mockMembers: Member[] = [
    {
      id: 'm1',
      unitId: 'u1',
      fullName: 'Lucas Silva',
      gender: 'M',
      ageRange: '12-17', // Jovem
      attendanceGroup: 'Quóruns do Sacerdócio Aarônico',
      participatesInAttendance: true,
      phone: '11999990001',
      createdAt: '2025-01-01',
      updatedAt: '2025-01-01',
    },
    {
      id: 'm2',
      unitId: 'u1',
      fullName: 'Mariana Souza',
      gender: 'F',
      memberStatus: 'novo_membro',
      attendanceGroup: 'Sociedade de Socorro',
      participatesInAttendance: true,
      phone: '11999990002',
      createdAt: '2025-01-01',
      updatedAt: '2025-01-01',
    },
    {
      id: 'm3',
      unitId: 'u1',
      fullName: 'Carlos Pereira',
      gender: 'M',
      attendanceGroup: 'Quórum de élderes',
      participatesInAttendance: true,
      createdAt: '2025-01-01',
      updatedAt: '2025-01-01',
    },
    {
      id: 'm4',
      unitId: 'u1',
      fullName: 'Ana Oliveira',
      gender: 'F',
      attendanceGroup: 'Sociedade de Socorro',
      participatesInAttendance: true,
      phone: '11999990004',
      createdAt: '2025-01-01',
      updatedAt: '2025-01-01',
    },
    {
      id: 'm5_friend',
      unitId: 'u1',
      fullName: 'Visitante Amigo',
      gender: 'M',
      isFriendOfChurch: true,
      participatesInAttendance: true,
      createdAt: '2025-01-01',
      updatedAt: '2025-01-01',
    },
  ];

  const mockAtas: SacramentalMeetingRecord[] = [
    {
      id: 'ata1',
      unitId: 'u1',
      date: '2026-09-06',
      createdAt: '2026-09-06',
      updatedAt: '2026-09-06',
      openingPrayer: 'Lucas Silva',
      openingPrayerId: 'm1',
      closingPrayer: 'Mariana Souza',
      closingPrayerId: 'm2',
      messages: [
        { id: 'msg1', person: 'Lucas Silva', personId: 'm1', type: 'mensagem', theme: 'Fé em Cristo' },
        { id: 'msg2', person: 'Carlos Pereira', personId: 'm3', type: 'mensagem', theme: 'Serviço' },
      ],
    },
    {
      id: 'ata2',
      unitId: 'u1',
      date: '2026-09-13',
      createdAt: '2026-09-13',
      updatedAt: '2026-09-13',
      openingPrayer: 'Irmão Visitante Externo',
      closingPrayer: 'Lucas Silva',
      closingPrayerId: 'm1',
      messages: [
        { id: 'msg3', person: 'Mariana Souza', personId: 'm2', type: 'mensagem', theme: 'Oração' },
      ],
    },
  ];

  const analytics = calculateParticipationAnalytics(mockAtas, mockMembers);

  // Total de atas
  assert.equal(analytics.totalMeetings, 2);

  // Discursos: 3 mensagens no total (Lucas, Carlos, Mariana) -> 3 oradores únicos
  assert.equal(analytics.totalSpeechesCount, 3);
  assert.equal(analytics.uniqueSpeakersCount, 3);

  // Orações: 4 orações no total (Lucas x2, Mariana x1, Visitante Externo x1) -> 3 pessoas únicas
  assert.equal(analytics.totalPrayersCount, 4);
  assert.equal(analytics.uniquePrayersCount, 3);

  // Participantes únicos: Lucas (m1), Carlos (m3), Mariana (m2), Visitante Externo -> 4
  assert.equal(analytics.uniqueParticipantsCount, 4);

  // Jovens e novos conversos: Lucas (Jovem) + Mariana (Novo Membro) = 2
  assert.equal(analytics.youthAndConvertsCount, 2);

  // Sugeridos para convite:
  // Participaram: m1 (Lucas), m2 (Mariana), m3 (Carlos)
  // Amigo da igreja: m5_friend (ignorado)
  // Não participou: m4 (Ana Oliveira)
  assert.equal(analytics.suggestedMembers.length, 1);
  assert.equal(analytics.suggestedMembers[0].member.id, 'm4');
  assert.equal(analytics.suggestedMembers[0].hasPhone, true);
});

test('calculateHymnsAnalytics: agrega execuções, ranking, variedade e hinos não cantados', () => {
  const mockOfficialHymns: Hymn[] = [
    { id: '1', number: 1, title: 'A Alva Rompe', category: 'Sacramental', collection: 'Hinário' },
    { id: '2', number: 2, title: 'Tal Como um Facho', category: 'Sacramental', collection: 'Hinário' },
    { id: '114', number: 114, title: 'Vinde, Ó Santos', category: 'Louvor', collection: 'Hinário' },
    { id: '110', number: 110, title: 'Castelo Forte', category: 'Louvor', collection: 'Hinário' },
    { id: '187', number: 187, title: 'Assombro Me Causa', category: 'Sacramento', collection: 'Hinário' },
  ];

  const mockAtas: SacramentalMeetingRecord[] = [
    {
      id: 'ata1',
      unitId: 'u1',
      date: '2026-09-06',
      createdAt: '2026-09-06',
      updatedAt: '2026-09-06',
      openingHymn: 'Vinde, Ó Santos',
      openingHymnNumber: 114,
      sacramentHymn: 'Assombro Me Causa',
      sacramentHymnNumber: 187,
      closingHymn: 'A Alva Rompe',
      closingHymnNumber: 1,
    },
    {
      id: 'ata2',
      unitId: 'u1',
      date: '2026-09-13',
      createdAt: '2026-09-13',
      updatedAt: '2026-09-13',
      openingHymn: 'Vinde, Ó Santos',
      openingHymnNumber: 114,
      sacramentHymn: 'Assombro Me Causa',
      sacramentHymnNumber: 187,
      specialHymn: 'Tal Como um Facho',
      specialHymnNumber: 2,
      closingHymn: 'Castelo Forte',
      closingHymnNumber: 110,
    },
  ];

  const analytics = calculateHymnsAnalytics(mockAtas, mockOfficialHymns);

  // Execuções totais: 3 na ata 1 + 4 na ata 2 = 7
  assert.equal(analytics.totalExecutions, 7);

  // Hinos únicos: 114, 187, 1, 2, 110 = 5
  assert.equal(analytics.uniqueHymnsCount, 5);

  // Taxa de variedade: (5 / 7) * 100 = 71%
  assert.equal(analytics.varietyRate, 71);

  // Hino mais cantado: 114 (2x) ou 187 (2x)
  assert.ok(analytics.topHymn);
  assert.equal(analytics.topHymn.count, 2);

  // Execuções de sacramento: 2 (ata1 e ata2)
  assert.equal(analytics.sacramentExecutionsCount, 2);

  // Hinos não cantados: todos os mockOfficialHymns foram cantados exceto nenhum neste mock específico
  assert.equal(analytics.unsungHymns.length, 0);

  // Testando com um hino a mais não cantado:
  const mockWithUnsung = [...mockOfficialHymns, { id: '999', number: 999, title: 'Hino Não Cantado', category: 'Geral', collection: 'Hinário' }];
  const analytics2 = calculateHymnsAnalytics(mockAtas, mockWithUnsung);
  assert.equal(analytics2.unsungHymns.length, 1);
  assert.equal(analytics2.unsungHymns[0].number, 999);

  // Linha do tempo de reuniões: 2 reuniões no histórico
  assert.equal(analytics.meetingHistory.length, 2);
  assert.equal(analytics.meetingHistory[0].date, '2026-09-13'); // Mais recente primeiro
  assert.equal(analytics.meetingHistory[0].opening?.hymnNumber, 114);
});

test('getMemberLastSacramentalParticipation: extrai última oração e discurso sem colisão de homônimos e ignora testemunho', () => {
  const atas: SacramentalMeetingRecord[] = [
    {
      id: 'ata-antiga',
      unitId: 'u1',
      date: '2026-08-02',
      createdAt: '2026-08-02',
      updatedAt: '2026-08-02',
      openingPrayer: 'Maria Silva',
      openingPrayerId: 'm151',
      messages: [
        { id: 's1', person: 'Maria Silva', personId: 'm151', type: 'mensagem', theme: 'Gratidão' },
      ],
    },
    {
      id: 'ata-testemunho',
      unitId: 'u1',
      date: '2026-09-06',
      createdAt: '2026-09-06',
      updatedAt: '2026-09-06',
      closingPrayer: 'Maria Silva',
      // Sem closingPrayerId para validar fallback seguro por nome normalizado
      messages: [
        { id: 't1', person: 'Maria Silva', personId: 'm151', type: 'testemunho' },
      ],
    },
    {
      id: 'ata-homonimo',
      unitId: 'u1',
      date: '2026-10-04',
      createdAt: '2026-10-04',
      updatedAt: '2026-10-04',
      openingPrayer: 'Maria Silva',
      openingPrayerId: 'm999', // Outro membro com mesmo nome -> NÃO pode atribuir a m151
      messages: [
        { id: 's2', person: 'Maria Silva', personId: 'm999', type: 'mensagem', theme: 'Outro membro' },
      ],
    },
    {
      id: 'ata-apenas-oracao',
      unitId: 'u1',
      date: '2026-09-20',
      createdAt: '2026-09-20',
      updatedAt: '2026-09-20',
      openingPrayer: 'João Pedro',
      openingPrayerId: 'm200',
    },
  ];

  // Membro com oração e discurso (e testemunho mais recente ignorado para último discurso, mais proteção contra homônimo m999)
  const resM151 = getMemberLastSacramentalParticipation(
    { id: 'm151', fullName: 'Maria Silva' },
    atas
  );
  assert.equal(resM151.hasAnyParticipation, true);
  assert.deepEqual(resM151.lastPrayer, {
    ataId: 'ata-testemunho',
    date: '2026-09-06',
    detail: 'Encerramento',
  });
  assert.deepEqual(resM151.lastSpeech, {
    ataId: 'ata-antiga',
    date: '2026-08-02',
    detail: 'Gratidão',
  });

  // Membro somente com oração
  const resM200 = getMemberLastSacramentalParticipation(
    { id: 'm200', fullName: 'João Pedro' },
    atas
  );
  assert.equal(resM200.hasAnyParticipation, true);
  assert.equal(resM200.lastPrayer?.date, '2026-09-20');
  assert.equal(resM200.lastSpeech, null);

  // Membro sem participação (deve retornar hasAnyParticipation = false para ficar invisível)
  const resSem = getMemberLastSacramentalParticipation(
    { id: 'm300', fullName: 'Carlos Eduardo' },
    atas
  );
  assert.equal(resSem.hasAnyParticipation, false);
  assert.equal(resSem.lastPrayer, null);
  assert.equal(resSem.lastSpeech, null);
});
