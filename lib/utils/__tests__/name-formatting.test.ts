import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatBrazilianPersonName,
  formatBrazilianFamilyName,
  formatCallingTitle,
} from '../name-formatting';
import { db } from '../../storage';
import { CONTAGEM_STAKE_ID } from '../../services/stakes';
import type { Member, UnitCalling, UnitFamily, UserAccount } from '../../types';

describe('Padronização de Nomes Pessoais, Famílias e Chamados Brasileiros', () => {
  beforeEach(() => {
    (db as any).data = undefined;
    (db as any).memoryData = null;
  });

  it('1. formatBrazilianPersonName padroniza nomes em maiúsculas, minúsculas e preposições brasileiras', () => {
    assert.equal(
      formatBrazilianPersonName('JOÃO DOS SANTOS DE ARAÚJO'),
      'João dos Santos de Araújo'
    );
    assert.equal(
      formatBrazilianPersonName('maria da silva e souza'),
      'Maria da Silva e Souza'
    );
    assert.equal(
      formatBrazilianPersonName('  ANA   CLARA   DAS   GRAÇAS  '),
      'Ana Clara das Graças'
    );
    assert.equal(
      formatBrazilianPersonName('DE ARAÚJO'),
      'De Araújo'
    );
    assert.equal(
      formatBrazilianPersonName("JOSÉ SANT'ANA D'ÁVILA"),
      "José Sant'Ana D'Ávila"
    );
    assert.equal(
      formatBrazilianPersonName('CARLOS CASTELO-BRANCO III'),
      'Carlos Castelo-Branco III'
    );
    assert.equal(formatBrazilianPersonName(''), '');
    assert.equal(formatBrazilianPersonName(null), '');
  });

  it('2. formatBrazilianFamilyName padroniza sobrenomes simples e compostos', () => {
    assert.equal(formatBrazilianFamilyName('SILVA'), 'Silva');
    assert.equal(formatBrazilianFamilyName('lopes'), 'Lopes');
    assert.equal(formatBrazilianFamilyName("D'ÁVILA"), "D'Ávila");
    assert.equal(
      formatBrazilianFamilyName('FAMÍLIA DOS SANTOS DE OLIVEIRA'),
      'Família dos Santos de Oliveira'
    );
  });

  it('3. formatCallingTitle padroniza títulos de chamados preservando preposições, siglas e marcadores', () => {
    assert.equal(formatCallingTitle('SECRETÁRIO DA ALA'), 'Secretário da Ala');
    assert.equal(
      formatCallingTitle('LÍDER DE TEMPLO E HISTÓRIA DA FAMÍLIA DA ALA'),
      'Líder de Templo e História da Família da Ala'
    );
    assert.equal(
      formatCallingTitle('PROFESSOR(A) DA ESCOLA DOMINICAL'),
      'Professor(a) da Escola Dominical'
    );
    assert.equal(
      formatCallingTitle('PRIMEIRO (A) CONSELHEIRO (A)'),
      'Primeiro (a) Conselheiro (a)'
    );
    assert.equal(formatCallingTitle('REPRESENTANTE DO FSY'), 'Representante do FSY');
    assert.equal(formatCallingTitle('LÍDER DO MAS'), 'Líder do MAS');
    assert.equal(
      formatCallingTitle('MEMBRO DA AUDITORIA (ECA)'),
      'Membro da Auditoria (ECA)'
    );
    assert.equal(
      formatCallingTitle('PIANISTA/ORGANISTA DE CORO'),
      'Pianista/Organista de Coro'
    );
    assert.equal(
      formatCallingTitle('REPRESENTANTE DE A LIAHONA'),
      'Representante de A Liahona'
    );
    assert.equal(
      formatCallingTitle('PRIMEIRO CONSELHEIRO NO BISPADO'),
      'Primeiro Conselheiro no Bispado'
    );
    // Preserva identificadores canônicos de Membros do Sumo
    assert.equal(formatCallingTitle('UNIDADE'), 'UNIDADE');
    assert.equal(formatCallingTitle('QUÓRUM DE ÉLDERES'), 'QUÓRUM DE ÉLDERES');
  });

  it('4. camada de persistência (db) corrige automaticamente nomes de membros, famílias, chamados e contas', () => {
    const unitId = 'u1';
    const now = new Date().toISOString();

    const member: Member = {
      id: 'mem_norm_test_1',
      unitId,
      fullName: 'PEDRO HENRIQUE DOS SANTOS DE ARAÚJO',
      gender: 'M',
      participatesInAttendance: true,
      isFriendOfChurch: true,
      friendInfo: {
        invitedByName: 'CARLOS DA SILVA',
      },
      createdAt: now,
      updatedAt: now,
    };
    db.saveMember(member);
    const savedMember = db.getMember('mem_norm_test_1');
    assert.equal(savedMember?.fullName, 'Pedro Henrique dos Santos de Araújo');
    assert.equal(savedMember?.friendInfo?.invitedByName, 'Carlos da Silva');

    const family: UnitFamily = {
      id: 'fam_norm_test_1',
      unitId,
      name: 'ARAUJO',
      leaderMemberId: 'mem_norm_test_1',
      members: [{ memberId: 'mem_norm_test_1', role: 'pai' }],
      createdAt: now,
      updatedAt: now,
    };
    db.saveFamily(family);
    const savedFamily = db.getFamily('fam_norm_test_1');
    assert.equal(savedFamily?.name, 'Araujo');

    const unitCalling: UnitCalling = {
      id: 'call_norm_test_1',
      unitId,
      organization: 'ESCOLA DOMINICAL',
      subtopic: 'PROFESSORES NÃO DESIGNADOS',
      title: 'PROFESSOR(A) DA ESCOLA DOMINICAL',
      memberId: 'mem_norm_test_1',
      memberName: 'PEDRO HENRIQUE DOS SANTOS DE ARAÚJO',
      createdAt: now,
      updatedAt: now,
    };
    db.saveUnitCalling(unitCalling);
    const savedCalling = db
      .getUnitCallings(unitId)
      .find((c) => c.id === 'call_norm_test_1');
    assert.equal(savedCalling?.organization, 'Escola Dominical');
    assert.equal(savedCalling?.subtopic, 'Professores Não Designados');
    assert.equal(savedCalling?.title, 'Professor(a) da Escola Dominical');
    assert.equal(savedCalling?.memberName, 'Pedro Henrique dos Santos de Araújo');

    const stakeCalling: UnitCalling = {
      id: 'sc_norm_test_1',
      unitId: CONTAGEM_STAKE_ID,
      organization: 'PRIMÁRIA DA ESTACA',
      title: 'LÍDER DE MÚSICA',
      memberId: 'mem_norm_test_1',
      memberName: 'MARIA DAS GRAÇAS E SOUZA',
      createdAt: now,
      updatedAt: now,
    };
    db.saveStakeLeadershipCalling(stakeCalling);
    const savedStakeCalling = db
      .getStakeLeadershipCallings(CONTAGEM_STAKE_ID)
      .find((c) => c.id === 'sc_norm_test_1');
    assert.equal(savedStakeCalling?.organization, 'Primária da Estaca');
    assert.equal(savedStakeCalling?.title, 'Líder de Música');
    assert.equal(savedStakeCalling?.memberName, 'Maria das Graças e Souza');

    const account: UserAccount = {
      id: 'acc_norm_test_1',
      memberId: 'mem_norm_test_1',
      memberName: 'JOÃO PAULO DOS REIS E SILVA',
      memberUnitId: unitId,
      memberUnitName: 'Ala Barreiro',
      username: 'joao.reis.teste',
      accessArea: 'unidade',
      callingTitle: 'SECRETÁRIO EXECUTIVO DA ALA',
      stakeId: CONTAGEM_STAKE_ID,
      unitId,
      status: 'active',
      createdAt: now,
      updatedAt: now,
    };
    db.saveUserAccount(account);
    const savedAccount = db.getUserAccount('acc_norm_test_1');
    assert.equal(savedAccount?.memberName, 'João Paulo dos Reis e Silva');
    assert.equal(savedAccount?.callingTitle, 'Secretário Executivo da Ala');
  });
});
