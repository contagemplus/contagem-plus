import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatShortLeaderName,
  getTimeOfDayGreeting,
  resolveHomeGreetingHeader,
} from '../home-greeting';
import { buildDbDataFromSupabaseRows } from '../../supabase/client-hydrator';
import type { User, UserAccount } from '../../types';

function makeAccount(overrides: Partial<UserAccount>): UserAccount {
  return {
    id: 'acc_syn_1',
    memberId: 'mem_syn_1',
    memberName: 'Lucas Henrique Almeida',
    memberUnitId: 'u_syn_1',
    memberUnitName: 'Ala Sintética Um',
    username: 'lucas.almeida',
    accessArea: 'estaca',
    callingTitle: 'Sumo Conselheiro',
    stakeId: 'stake_syn',
    status: 'active',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('Home greeting helper (saudação personalizada)', () => {
  it('calcula Bom dia, Boa tarde e Boa noite por faixa de horário', () => {
    assert.equal(getTimeOfDayGreeting(new Date(2026, 0, 1, 5, 0)), 'Bom dia');
    assert.equal(getTimeOfDayGreeting(new Date(2026, 0, 1, 11, 59)), 'Bom dia');
    assert.equal(getTimeOfDayGreeting(new Date(2026, 0, 1, 12, 0)), 'Boa tarde');
    assert.equal(getTimeOfDayGreeting(new Date(2026, 0, 1, 17, 59)), 'Boa tarde');
    assert.equal(getTimeOfDayGreeting(new Date(2026, 0, 1, 18, 0)), 'Boa noite');
    assert.equal(getTimeOfDayGreeting(new Date(2026, 0, 1, 0, 30)), 'Boa noite');
    assert.equal(getTimeOfDayGreeting(new Date(2026, 0, 1, 4, 59)), 'Boa noite');
  });

  it('formata primeiro nome e último sobrenome preservando preposições e sufixos', () => {
    assert.equal(formatShortLeaderName('Lucas Henrique Almeida'), 'Lucas Almeida');
    assert.equal(formatShortLeaderName('Pedro Henrique da Costa'), 'Pedro da Costa');
    assert.equal(formatShortLeaderName('Ana Clara dos Santos'), 'Ana dos Santos');
    assert.equal(formatShortLeaderName('Maria Beatriz de Oliveira'), 'Maria de Oliveira');
    assert.equal(formatShortLeaderName('Carlos Alberto Souza Júnior'), 'Carlos Souza Júnior');
    assert.equal(formatShortLeaderName('Rafael Augusto da Silva Neto'), 'Rafael da Silva Neto');
    assert.equal(formatShortLeaderName('Marta Lima'), 'Marta Lima');
    assert.equal(formatShortLeaderName('Daniel'), 'Daniel');
    assert.equal(formatShortLeaderName('BRUNO PEREIRA DA ROCHA'), 'Bruno da Rocha');
    assert.equal(formatShortLeaderName(''), '');
  });

  it('exibe somente saudação, nome curto e chamado para líder da Estaca (sem ala/quórum)', () => {
    const stakeUser: User = {
      id: 'acc_syn_1',
      username: 'lucas.almeida',
      role: 'estaca',
      stakeId: 'stake_syn',
    };
    const account = makeAccount({
      memberName: 'Lucas Henrique Almeida',
      callingTitle: 'Sumo Conselheiro',
      highCouncilDetails: {
        responsibleUnitId: 'u_syn_1',
        responsibleUnitName: 'Ala Sintética Um',
        assignmentType: 'quorum_elderes',
        responsibleCounselorTitle: 'Primeiro Conselheiro',
        responsibleCounselorName: 'Conselheiro Sintético',
        responsibilities: ['Obra Missionária'],
        isAuditor: false,
      },
    });

    const header = resolveHomeGreetingHeader({
      user: stakeUser,
      stakeId: 'stake_syn',
      mounted: true,
      now: new Date(2026, 0, 1, 9, 0),
      accountOverride: account,
      visitingStakeUserOverride: null,
    });

    assert.deepEqual(header, {
      title: 'Bom dia, Lucas Almeida',
      subtitle: 'Sumo Conselheiro',
      isPersonalized: true,
    });
  });

  it('exibe somente o chamado para líder local da Unidade', () => {
    const unitUser: User = {
      id: 'acc_syn_2',
      username: 'pedro.costa',
      role: 'unidade',
      unitId: 'u_syn_2',
      stakeId: 'stake_syn',
    };
    const account = makeAccount({
      id: 'acc_syn_2',
      memberId: 'mem_syn_2',
      memberName: 'Pedro Henrique da Costa',
      memberUnitName: 'Ala Sintética Dois',
      accessArea: 'unidade',
      callingTitle: 'Secretário Adjunto da Ala – Registro de Membros',
    });

    const header = resolveHomeGreetingHeader({
      user: unitUser,
      stakeId: 'stake_syn',
      mounted: true,
      now: new Date(2026, 0, 1, 20, 15),
      accountOverride: account,
      visitingStakeUserOverride: null,
    });

    assert.deepEqual(header, {
      title: 'Boa noite, Pedro da Costa',
      subtitle: 'Secretário Adjunto da Ala – Registro de Membros',
      isPersonalized: true,
    });
  });

  it('mantém nome e chamado da Estaca quando líder da Estaca visita uma Unidade', () => {
    const visitingUser: User = {
      id: 'acc_syn_1',
      username: 'lucas.almeida',
      role: 'unidade',
      unitId: 'u_syn_2',
      stakeId: 'stake_syn',
    };
    const stakeUser: User = {
      id: 'acc_syn_1',
      username: 'lucas.almeida',
      role: 'estaca',
      stakeId: 'stake_syn',
    };
    const account = makeAccount({
      memberName: 'Lucas Henrique Almeida',
      callingTitle: 'Sumo Conselheiro',
    });

    const header = resolveHomeGreetingHeader({
      user: visitingUser,
      stakeId: 'stake_syn',
      mounted: true,
      now: new Date(2026, 0, 1, 14, 30),
      accountOverride: account,
      visitingStakeUserOverride: stakeUser,
    });

    assert.deepEqual(header, {
      title: 'Boa tarde, Lucas Almeida',
      subtitle: 'Sumo Conselheiro',
      isPersonalized: true,
    });
  });

  it('usa Olá antes da montagem (SSR) e recorre a Visão Geral para admin oculto ou sem nome real', () => {
    const user: User = { id: 'acc_syn_1', username: 'lucas.almeida', role: 'estaca', stakeId: 'stake_syn' };
    const ssrHeader = resolveHomeGreetingHeader({
      user,
      mounted: false,
      accountOverride: makeAccount({ memberName: 'Lucas Henrique Almeida', callingTitle: 'Bispo' }),
      visitingStakeUserOverride: null,
    });
    assert.deepEqual(ssrHeader, {
      title: 'Olá, Lucas Almeida',
      subtitle: 'Bispo',
      isPersonalized: true,
    });

    assert.deepEqual(
      resolveHomeGreetingHeader({
        user,
        mounted: true,
        accountOverride: makeAccount({ isSystemAdmin: true }),
        visitingStakeUserOverride: null,
      }),
      { title: 'Visão Geral', isPersonalized: false }
    );

    assert.deepEqual(
      resolveHomeGreetingHeader({
        user: null,
        mounted: true,
        accountOverride: null,
        visitingStakeUserOverride: null,
      }),
      { title: 'Visão Geral', isPersonalized: false }
    );

    assert.deepEqual(
      resolveHomeGreetingHeader({
        user,
        mounted: true,
        accountOverride: makeAccount({ memberId: '', memberName: 'lucas.almeida', username: 'lucas.almeida' }),
        visitingStakeUserOverride: null,
      }),
      { title: 'Visão Geral', isPersonalized: false }
    );

    // Mesmo com memberId preenchido, nunca duplica chamado ou username como nome
    assert.deepEqual(
      resolveHomeGreetingHeader({
        user,
        mounted: true,
        accountOverride: makeAccount({
          memberId: 'mem_fora_rls',
          memberName: 'Sumo Conselheiro',
          callingTitle: 'Sumo Conselheiro',
        }),
        visitingStakeUserOverride: null,
      }),
      { title: 'Visão Geral', isPersonalized: false }
    );
  });

  it('usa session.memberName na hidratação quando o próprio membro do Sumo Conselheiro está fora da RLS da unidade delegada', () => {
    const dbData = buildDbDataFromSupabaseRows(
      {
        userId: 'usr_sumo_syn',
        username: 'lucas.almeida',
        role: 'estaca',
        stakeId: 'stake_syn',
        accessMode: 'restrito',
        delegatedUnitIds: ['unit_delegada'],
        callingTitle: 'Sumo Conselheiro',
        memberName: 'Lucas Henrique de Almeida',
      },
      {
        stakes: [{ id: 'stake_syn', name: 'Estaca Sintética', status: 'active', created_at: '', updated_at: '' }],
        units: [{ id: 'unit_delegada', stake_id: 'stake_syn', name: 'Ala Delegada', active: true }],
        members: [], // RLS retornou apenas membros da ala delegada (o próprio membro pertence à ala de origem)
        userProfiles: [
          {
            id: 'usr_sumo_syn',
            stake_id: 'stake_syn',
            unit_id: null,
            member_id: 'mem_origem_fora_rls',
            username: 'lucas.almeida',
            email: 'lucas@exemplo.invalid',
            role: 'estaca',
            calling_title: 'Sumo Conselheiro',
            access_mode: 'restrito',
            unit_access_scope: null,
            unit_full_access: true,
            status: 'active',
            created_at: '2026-01-01T00:00:00.000Z',
            updated_at: '2026-01-01T00:00:00.000Z',
          },
        ],
        userDelegations: [{ user_id: 'usr_sumo_syn', unit_id: 'unit_delegada' }],
      }
    );

    const acc = (dbData.userAccounts || []).find((a) => a.id === 'usr_sumo_syn');
    assert.ok(acc);
    assert.equal(acc.memberName, 'Lucas Henrique de Almeida');

    const header = resolveHomeGreetingHeader({
      user: { id: 'usr_sumo_syn', username: 'lucas.almeida', role: 'estaca', stakeId: 'stake_syn' },
      mounted: true,
      now: new Date(2026, 0, 1, 20, 0),
      accountOverride: acc,
      visitingStakeUserOverride: null,
    });
    assert.deepEqual(header, {
      title: 'Boa noite, Lucas de Almeida',
      subtitle: 'Sumo Conselheiro',
      isPersonalized: true,
    });
  });
});
