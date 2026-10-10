import { describe, it } from 'node:test';
import assert from 'node:assert';
import { matchesNormalizedSearch, normalizeSearchString, searchMembers } from '../member-search';
import { Member } from '../../types';

describe('normalizeSearchString', () => {
  it('should ignore uppercase/lowercase', () => {
    assert.strictEqual(normalizeSearchString('SAMUEL'), 'samuel');
    assert.strictEqual(normalizeSearchString('Samuel'), 'samuel');
  });

  it('should ignore accents and diacritics', () => {
    assert.strictEqual(normalizeSearchString('José Antônio'), 'jose antonio');
    assert.strictEqual(normalizeSearchString('Diêgo Felipe Cota Antão'), 'diego felipe cota antao');
  });

  it('should ignore cedilha (ç/Ç)', () => {
    assert.strictEqual(normalizeSearchString('Samuel Vilchez Gonçalves'), 'samuel vilchez goncalves');
    assert.strictEqual(normalizeSearchString('FRANÇA'), 'franca');
  });

  it('should trim leading/trailing spaces and collapse multiple spaces', () => {
    assert.strictEqual(normalizeSearchString('  Samuel   Vilchez  '), 'samuel vilchez');
    assert.strictEqual(normalizeSearchString('Samuel  Vilchez'), 'samuel vilchez');
  });

  it('should return empty string for null, undefined or empty input', () => {
    assert.strictEqual(normalizeSearchString(''), '');
    assert.strictEqual(normalizeSearchString(null), '');
    assert.strictEqual(normalizeSearchString(undefined), '');
  });

  it('should match names even when the query omits every space', () => {
    assert.strictEqual(matchesNormalizedSearch('João Gonçalves', 'JOAOGONCALVES'), true);
    assert.strictEqual(matchesNormalizedSearch('João Gonçalves', 'joao    goncalves'), true);
  });
});

describe('searchMembers', () => {
  const sampleMembers: Member[] = [
    {
      id: 'm1',
      unitId: 'u1',
      fullName: 'Samuel Vilchez Gonçalves',
      gender: 'M',
      phone: '31985253175',
      participatesInAttendance: true,
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'm2',
      unitId: 'u1',
      fullName: 'Samuel Silva Almeida',
      gender: 'M',
      phone: '31991234567',
      participatesInAttendance: true,
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'm3',
      unitId: 'u1',
      fullName: 'Samara Oliveira',
      gender: 'F',
      participatesInAttendance: true,
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'm4',
      unitId: 'u1',
      fullName: 'José Antônio',
      gender: 'M',
      phone: '31998765432',
      participatesInAttendance: true,
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'm5',
      unitId: 'u1',
      fullName: 'Diêgo Felipe Cota Antão',
      gender: 'M',
      participatesInAttendance: true,
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'm6',
      unitId: 'u1',
      fullName: 'Christopher Jonathan Teixeira Barreto',
      gender: 'M',
      phone: '31987654321',
      participatesInAttendance: true,
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'm7',
      unitId: 'u1',
      fullName: 'Samantha Ribeiro',
      gender: 'F',
      participatesInAttendance: true,
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'm8',
      unitId: 'u1',
      fullName: 'Samir Mendes',
      gender: 'M',
      participatesInAttendance: true,
      createdAt: '',
      updatedAt: '',
    },
  ];

  it('should start searching from the first letter', () => {
    const results = searchMembers(sampleMembers, 's');
    assert.ok(results.length > 0);
    assert.ok(results.length <= 5);
  });

  it('should return no results when query is empty or whitespace', () => {
    assert.deepStrictEqual(searchMembers(sampleMembers, ''), []);
    assert.deepStrictEqual(searchMembers(sampleMembers, '   '), []);
    assert.deepStrictEqual(searchMembers(sampleMembers, null), []);
  });

  it('should find members with prefix match e.g. "sam"', () => {
    const results = searchMembers(sampleMembers, 'sam');
    assert.strictEqual(results.length, 5); // limited to at most 5
    const names = results.map(m => m.fullName);
    assert.ok(names.includes('Samuel Vilchez Gonçalves'));
    assert.ok(names.includes('Samuel Silva Almeida'));
    assert.ok(names.includes('Samara Oliveira'));
  });

  it('should match ignoring accents and cedilha', () => {
    const res1 = searchMembers(sampleMembers, 'samuel vilchez goncalves');
    assert.strictEqual(res1.length, 1);
    assert.strictEqual(res1[0].fullName, 'Samuel Vilchez Gonçalves');

    const res2 = searchMembers(sampleMembers, 'jose antonio');
    assert.strictEqual(res2.length, 1);
    assert.strictEqual(res2[0].fullName, 'José Antônio');

    const res3 = searchMembers(sampleMembers, 'diego felipe');
    assert.strictEqual(res3.length, 1);
    assert.strictEqual(res3[0].fullName, 'Diêgo Felipe Cota Antão');
  });

  it('should match multiple extra spaces in search query', () => {
    const res = searchMembers(sampleMembers, '  Samuel   Vilchez  ');
    assert.strictEqual(res.length, 1);
    assert.strictEqual(res[0].fullName, 'Samuel Vilchez Gonçalves');
  });

  it('should find a member when the query omits spaces between names', () => {
    const res = searchMembers(sampleMembers, 'SAMUELVILCHEZGONCALVES');
    assert.strictEqual(res.length, 1);
    assert.strictEqual(res[0].fullName, 'Samuel Vilchez Gonçalves');
  });

  it('should allow partial word search (e.g. "jonathan")', () => {
    const res = searchMembers(sampleMembers, 'jonathan');
    assert.strictEqual(res.length, 1);
    assert.strictEqual(res[0].fullName, 'Christopher Jonathan Teixeira Barreto');
  });

  it('should allow partial multi-word search (e.g. "christopher bar")', () => {
    const res = searchMembers(sampleMembers, 'christopher bar');
    assert.strictEqual(res.length, 1);
    assert.strictEqual(res[0].fullName, 'Christopher Jonathan Teixeira Barreto');
  });

  it('should limit results to maximum 5 suggestions', () => {
    const res = searchMembers(sampleMembers, 's');
    assert.strictEqual(res.length, 5);
  });
});
