import test, { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Member, UnitCalling } from '@/lib/types';
import { getMemberBaptismDate } from '@/lib/analytics/new-member-retention';

describe('Card Membros novos com Sacerdócio Aarônico', () => {
  const mockMaleMembers: Member[] = [
    {
      id: 'm1',
      unitId: 'u1',
      fullName: 'Carlos Silva',
      gender: 'M',
      baptismDate: '2026-01-15',
      hasAaronicPriesthood: false,
      participatesInAttendance: true,
      createdAt: '2026-01-15',
      updatedAt: '2026-01-15',
    },
    {
      id: 'm2',
      unitId: 'u1',
      fullName: 'Lucas Rocha',
      gender: 'M',
      baptismDate: '2026-03-20',
      hasAaronicPriesthood: false,
      participatesInAttendance: true,
      createdAt: '2026-03-20',
      updatedAt: '2026-03-20',
    },
    {
      id: 'm3',
      unitId: 'u1',
      fullName: 'Marcos Souza',
      gender: 'M',
      baptismDate: '2025-10-10',
      hasAaronicPriesthood: true,
      aaronicPriesthoodDate: '2025-11-05',
      participatesInAttendance: true,
      createdAt: '2025-10-10',
      updatedAt: '2025-10-10',
    },
    {
      id: 'm4',
      unitId: 'u1',
      fullName: 'Beatriz Lima',
      gender: 'F',
      baptismDate: '2026-02-01',
      participatesInAttendance: true,
      createdAt: '2026-02-01',
      updatedAt: '2026-02-01',
    },
  ];

  it('1. Deve filtrar apenas homens e calcular totais e percentual de sacerdócio', () => {
    const maleOnly = mockMaleMembers.filter(m => m.gender === 'M' && !m.isFriendOfChurch);
    const withPriesthood = maleOnly.filter(m => Boolean(m.hasAaronicPriesthood));
    const withoutPriesthood = maleOnly.filter(m => !m.hasAaronicPriesthood);

    assert.equal(maleOnly.length, 3, 'Deve encontrar 3 homens batizados');
    assert.equal(withPriesthood.length, 1, 'Deve encontrar 1 homem com sacerdócio');
    assert.equal(withoutPriesthood.length, 2, 'Deve encontrar 2 homens sem sacerdócio');

    const pct = Math.round((withPriesthood.length / maleOnly.length) * 100);
    assert.equal(pct, 33, 'Taxa deve ser 33%');
  });

  it('2. Deve ordenar os que NÃO receberam o sacerdócio pela data de batismo mais recente primeiro', () => {
    const withoutPriesthood = mockMaleMembers
      .filter(m => m.gender === 'M' && !m.hasAaronicPriesthood)
      .sort((a, b) => {
        const dateA = getMemberBaptismDate(a) || '';
        const dateB = getMemberBaptismDate(b) || '';
        return dateB.localeCompare(dateA);
      });

    assert.equal(withoutPriesthood[0].fullName, 'Lucas Rocha', 'Mais recente primeiro (2026-03-20)');
    assert.equal(withoutPriesthood[1].fullName, 'Carlos Silva', 'Anterior depois (2026-01-15)');
  });

  it('3. Deve preservar a data de ordenação para quem recebeu o sacerdócio', () => {
    const withPriesthood = mockMaleMembers.filter(m => m.hasAaronicPriesthood);
    assert.equal(withPriesthood.length, 1);
    assert.equal(withPriesthood[0].aaronicPriesthoodDate, '2025-11-05');
  });
});

describe('Card Chamados da Unidade', () => {
  const mockCallings: UnitCalling[] = [
    {
      id: 'c1',
      unitId: 'u1',
      organization: 'Bispado e Secretários',
      title: 'Bispo',
      memberId: 'm-bispo',
      memberName: 'André Bispo',
      createdAt: '2025-01-01',
      updatedAt: '2025-01-01',
    },
    {
      id: 'c2',
      unitId: 'u1',
      organization: 'Bispado e Secretários',
      title: 'Presidente do Quórum de Sacerdotes',
      sameAsBispo: true,
      createdAt: '2025-01-01',
      updatedAt: '2025-01-01',
    },
    {
      id: 'c3',
      unitId: 'u1',
      organization: 'Sociedade de Socorro',
      title: 'Presidente',
      memberId: 'm-socorro',
      memberName: 'Carla Silva',
      createdAt: '2025-01-01',
      updatedAt: '2025-01-01',
    },
    {
      id: 'c4',
      unitId: 'u1',
      organization: 'Escola Dominical',
      title: 'Professor',
      memberId: 'm-socorro', // Carla tem 2 chamados!
      memberName: 'Carla Silva',
      createdAt: '2025-01-01',
      updatedAt: '2025-01-01',
    },
    {
      id: 'c5',
      unitId: 'u1',
      organization: 'Quórum de Élderes',
      title: 'Secretário',
      createdAt: '2025-01-01',
      updatedAt: '2025-01-01',
      // Chamado vago / sem membro
    },
  ];

  it('1. Deve sincronizar Bispo com Presidente do Quórum de Sacerdotes e calcular totais', () => {
    const bispoCalling = mockCallings.find(c => c.title.toLowerCase() === 'bispo');
    const processed = mockCallings.map(c => {
      if (c.sameAsBispo) {
        return {
          ...c,
          memberId: bispoCalling?.memberId || c.memberId,
          memberName: bispoCalling?.memberName || c.memberName,
        };
      }
      return c;
    });

    const total = processed.length;
    const occupied = processed.filter(c => Boolean(c.memberId)).length;
    const vacant = total - occupied;
    const rate = Math.round((occupied / total) * 100);

    assert.equal(total, 5, 'Total de chamados');
    assert.equal(occupied, 4, '4 chamados ocupados (Bispo ocupa 2, Carla ocupa 2)');
    assert.equal(vacant, 1, '1 chamado vago');
    assert.equal(rate, 80, 'Taxa de ocupação de 80%');
  });

  it('2. Deve identificar membros com mais de 1 chamado', () => {
    const memberMap = new Map<string, UnitCalling[]>();
    for (const c of mockCallings) {
      if (c.memberId) {
        const list = memberMap.get(c.memberId) || [];
        list.push(c);
        memberMap.set(c.memberId, list);
      }
    }

    const multiple = Array.from(memberMap.entries()).filter(([_, callings]) => callings.length > 1);
    assert.equal(multiple.length, 1, 'Apenas Carla Silva possui mais de 1 chamado');
    assert.equal(multiple[0][0], 'm-socorro');
    assert.equal(multiple[0][1].length, 2);
  });

  it('3. Deve ordenar por maior frequência registrada e depois ordem alfabética', () => {
    const memberStats: Record<string, { presentCount: number }> = {
      'm-socorro': { presentCount: 12 },
      'm-bispo': { presentCount: 10 },
      'm-outro': { presentCount: 12 },
    };

    const members = [
      { id: 'm-bispo', fullName: 'André Bispo' },
      { id: 'm-socorro', fullName: 'Carla Silva' },
      { id: 'm-outro', fullName: 'Bernardo Costa' },
    ];

    members.sort((a, b) => {
      const freqA = memberStats[a.id]?.presentCount ?? 0;
      const freqB = memberStats[b.id]?.presentCount ?? 0;
      if (freqB !== freqA) {
        return freqB - freqA;
      }
      return a.fullName.localeCompare(b.fullName, 'pt-BR');
    });

    // Bernardo Costa e Carla Silva têm 12 presenças -> Bernardo vem antes de Carla por ordem alfabética
    // André Bispo tem 10 presenças -> vem depois
    assert.equal(members[0].fullName, 'Bernardo Costa');
    assert.equal(members[1].fullName, 'Carla Silva');
    assert.equal(members[2].fullName, 'André Bispo');
  });

  it('4. Deve filtrar e ordenar membros presentes sem chamado designado (maior presença primeiro, desempate em ordem alfabética)', () => {
    // Membros que possuem chamado
    const memberMap = new Set<string>(['m-com-chamado']);

    const memberStats: Record<string, { presentCount: number }> = {
      'm-com-chamado': { presentCount: 15 },
      'm-sem-chamado-1': { presentCount: 8 },
      'm-sem-chamado-2': { presentCount: 12 },
      'm-sem-chamado-3': { presentCount: 12 },
      'm-sem-presenca': { presentCount: 0 },
      'm-amigo': { presentCount: 10 },
    };

    const allMembers = [
      { id: 'm-com-chamado', fullName: 'Carlos Líder', isFriendOfChurch: false },
      { id: 'm-sem-chamado-1', fullName: 'Zilda Santos', isFriendOfChurch: false },
      { id: 'm-sem-chamado-2', fullName: 'Bruna Mendes', isFriendOfChurch: false },
      { id: 'm-sem-chamado-3', fullName: 'Ana Paula', isFriendOfChurch: false },
      { id: 'm-sem-presenca', fullName: 'Marcos Inativo', isFriendOfChurch: false },
      { id: 'm-amigo', fullName: 'Visitante Amigo', isFriendOfChurch: true },
    ];

    const presentWithoutCalling = allMembers
      .filter((m) => !m.isFriendOfChurch && !memberMap.has(m.id))
      .filter((m) => (memberStats[m.id]?.presentCount ?? 0) > 0)
      .sort((a, b) => {
        const freqA = memberStats[a.id]?.presentCount ?? 0;
        const freqB = memberStats[b.id]?.presentCount ?? 0;
        if (freqB !== freqA) {
          return freqB - freqA;
        }
        return a.fullName.localeCompare(b.fullName, 'pt-BR');
      });

    // m-com-chamado está excluído (tem chamado)
    // m-sem-presenca está excluído (presentCount = 0)
    // m-amigo está excluído (isFriendOfChurch = true)
    // Sobram 3 membros:
    assert.equal(presentWithoutCalling.length, 3);

    // 12 presenças: 'Ana Paula' vem antes de 'Bruna Mendes' em ordem alfabética
    // 8 presenças: 'Zilda Santos' vem por último
    assert.equal(presentWithoutCalling[0].fullName, 'Ana Paula');
    assert.equal(presentWithoutCalling[1].fullName, 'Bruna Mendes');
    assert.equal(presentWithoutCalling[2].fullName, 'Zilda Santos');
  });
});
