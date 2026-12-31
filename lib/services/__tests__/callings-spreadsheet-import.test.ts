import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { NextRequest } from 'next/server';
import {
  analyzeCallingsImport,
  buildCallingsImportApplyItems,
  buildCallingsImportMutations,
  cleanSpreadsheetCallingTitle,
  normalizeCallingMemberName,
  parseCallingDateAssigned,
  parseCallingsRows,
  parseClassAgeLabel,
} from '@/lib/migration/spreadsheet-callings-core';
import { handleCallingsSpreadsheetImportPost } from '@/lib/server/callings-spreadsheet-import';
import { groupCallingsHierarchical, seedDefaultCallingsForUnit } from '@/lib/services/callings';
import { seedDefaultStakeCallings } from '@/lib/services/stake-leadership-callings-seed';
import type { Member, Unit, UnitCalling, UserAccount } from '@/lib/types';

const IDS = {
  stake: '20000000-0000-4000-8000-0000000000aa',
  actor: '10000000-0000-4000-8000-0000000000aa',
  unitA: '30000000-0000-4000-8000-0000000000a1',
  unitB: '30000000-0000-4000-8000-0000000000a2',
};

const ALLOW_RATE = async () => ({ allowed: true, retryAfterSec: 0, source: 'memory' as const });

function makeSyntheticUnits(): Unit[] {
  return [
    { id: IDS.unitA, stakeId: IDS.stake, name: 'Ala Exemplo Norte', active: true },
    { id: IDS.unitB, stakeId: IDS.stake, name: 'Ala Exemplo Sul', active: true },
  ];
}

function makeSyntheticMembers(): Member[] {
  return [
    {
      id: '40000000-0000-4000-8000-000000000001',
      unitId: IDS.unitA,
      fullName: 'Joao Pedro Santos',
      gender: 'M',
      participatesInAttendance: true,
      createdAt: '',
      updatedAt: '',
    },
    {
      id: '40000000-0000-4000-8000-000000000002',
      unitId: IDS.unitA,
      fullName: 'Carlos Alberto Oliveira Jr',
      gender: 'M',
      participatesInAttendance: true,
      createdAt: '',
      updatedAt: '',
    },
    {
      id: '40000000-0000-4000-8000-000000000003',
      unitId: IDS.unitA,
      fullName: 'Maria Clara da Silva',
      gender: 'F',
      participatesInAttendance: true,
      createdAt: '',
      updatedAt: '',
    },
    {
      id: '40000000-0000-4000-8000-000000000004',
      unitId: IDS.unitA,
      fullName: 'Gabriel Lucas Mendes',
      gender: 'M',
      participatesInAttendance: true,
      createdAt: '',
      updatedAt: '',
    },
    {
      id: '40000000-0000-4000-8000-000000000005',
      unitId: IDS.unitA,
      fullName: 'Ana Paula Ferreira Souza',
      gender: 'F',
      participatesInAttendance: true,
      createdAt: '',
      updatedAt: '',
    },
    {
      id: '40000000-0000-4000-8000-000000000006',
      unitId: IDS.unitB,
      fullName: 'Rafael Costa Lima',
      gender: 'M',
      participatesInAttendance: true,
      createdAt: '',
      updatedAt: '',
    },
    {
      id: '40000000-0000-4000-8000-000000000007',
      unitId: IDS.unitA,
      fullName: 'Marcos Henrique Pereira',
      gender: 'M',
      participatesInAttendance: true,
      createdAt: '',
      updatedAt: '',
    },
  ];
}

describe('Importação de Chamados por Planilha (Estaca e Unidades)', () => {
  it('1. Utilitários de limpeza: datas EN/PT, nomes Sobrenome/Nome (Jr), sufixo Chamado personalizado e notas de idade', () => {
    assert.equal(parseCallingDateAssigned('8-Nov-26'), '2026-11-08');
    assert.equal(parseCallingDateAssigned('13-Dez-26'), '2026-12-13');
    assert.equal(parseCallingDateAssigned('19-Apr-26'), '2026-04-19');
    assert.equal(parseCallingDateAssigned('05/01/2025'), '2025-01-05');
    assert.equal(parseCallingDateAssigned('2026-03-01'), '2026-03-01');
    assert.equal(parseCallingDateAssigned(new Date('2026-07-12T00:00:00.000Z')), '2026-07-12');

    const cleaned = cleanSpreadsheetCallingTitle(
      'Especialista como fotógrafo/ videógrafo.Chamado personalizado'
    );
    assert.equal(cleaned.markedCustom, true);
    assert.equal(cleaned.title, 'Especialista como Fotógrafo/Videógrafo');

    const cleanedLower = cleanSpreadsheetCallingTitle('líder de patrimônio da alaChamado personalizado');
    assert.equal(cleanedLower.markedCustom, true);
    assert.equal(cleanedLower.title, 'Líder de Patrimônio da Ala');

    const memberRes = normalizeCallingMemberName('Santos, Joao Pedro');
    assert.equal(memberRes.isVacant, false);
    assert.equal(memberRes.formatted, 'Joao Pedro Santos');

    const jrRes = normalizeCallingMemberName('Oliveira, Carlos Alberto Jr');
    assert.equal(jrRes.formatted, 'Carlos Alberto Oliveira Jr');

    const vacantRes = normalizeCallingMemberName('Chamado em Aberto');
    assert.equal(vacantRes.isVacant, true);
    assert.equal(vacantRes.formatted, null);

    assert.equal(
      parseClassAgeLabel('Essa classe é uma divisão de Escola Dominical para adultos.'),
      'Adultos'
    );
    assert.equal(
      parseClassAgeLabel('Essa classe é uma combinação de: Curso 16, Curso 17.'),
      '16 e 17 anos'
    );
    assert.equal(
      parseClassAgeLabel(
        'Essa classe é uma combinação de: Escola Dominical Curso 11, Curso 12, Curso 13, Curso 14, Curso 15, Curso 16, Curso 17.'
      ),
      '11 a 17 anos'
    );
    assert.equal(
      parseClassAgeLabel('Essa classe é uma combinação de: Valorosos 8, Valorosos 9, Valorosos 10.'),
      'Valorosos 8 a 10'
    );
    assert.equal(
      parseClassAgeLabel('Essa classe é uma combinação de: CTR 4, CTR 5, CTR 6, CTR 7.'),
      'CTR 4 a 7'
    );
  });

  it('2. Planilha de Unidade: casa nomes encurtados, detecta redundância do Sacerdócio Aarônico, cria turmas por idade e respeita precedência do sistema', () => {
    const rawRows: unknown[][] = [
      ['Bispado'],
      ['Chamado', 'Nome', 'Apoiado'],
      ['Bispo', 'Santos, Joao Pedro', '27-Oct-24'],
      ['Secretário Executivo da AlaChamado personalizado', 'Oliveira, Carlos Alberto Jr', '12-Jul-26'],
      ['Contagem: 2'],
      ['Quóruns do Sacerdócio Aarônico'],
      ['Chamados'],
      ['Membros'],
      ['Presidência do Sacerdócio Aarônico'],
      ['Chamado', 'Nome', 'Apoiado'],
      ['Bispo', 'Santos, Joao Pedro', '27-Oct-24'],
      ['Contagem: 1'],
      ['Quórum de Sacerdotes'],
      ['Presidência do Quórum de Sacerdotes'],
      ['Chamado', 'Nome', 'Apoiado'],
      ['Presidente do Quórum de Sacerdotes', 'Santos, Joao Pedro', '27-Oct-24'],
      ['Primeiro Assistente do Quórum de Sacerdotes', 'Mendes, Gabriel Lucas', '25-Jan-26'],
      ['Contagem: 2'],
      ['Escola Dominical'],
      ['Doutrina do Evangelho Alfa'],
      ['Essa classe é uma divisão de Escola Dominical para adultos.'],
      ['Chamado', 'Nome', 'Apoiado'],
      ['Professor(a) da Escola Dominical', 'Silva, Maria Clara da', '08-Mar-25'],
      ['Professor(a) da Escola Dominical', 'Chamado em Aberto', ''],
      ['Contagem: 2'],
      ['Jovens Unificada'],
      ['Essa classe é uma combinação de: Escola Dominical Curso 11, Curso 12, Curso 13, Curso 14, Curso 15, Curso 16, Curso 17.'],
      ['Chamado', 'Nome', 'Apoiado'],
      ['Professor(a) da Escola Dominical', 'Souza, Ana Paula Ferreira', '15-Nov-26'],
      ['Contagem: 1'],
      ['Primária'],
      ['Valorosos 8 a 11'],
      ['Essa classe é uma combinação de: Valorosos 8, Valorosos 9, Valorosos 10.'],
      ['Chamado', 'Nome', 'Apoiado'],
      ['Professor(a) da Primária', 'Pereira, Marcos Henrique', '12-Oct-25'],
      ['Contagem: 1'],
      ['Outros Chamados'],
      ['Chamados Adicionais'],
      ['Chamado', 'Nome', 'Apoiado'],
      ['Recepcionista da Sociedade do Socorro', 'Silva, Maria Clara da', '17-Sep-23'],
      ['Contagem: 1'],
    ];

    const parsed = parseCallingsRows(rawRows);
    assert.equal(parsed.detectedScope, 'unit');

    const existingCallings = seedDefaultCallingsForUnit(IDS.unitA);
    const analysis = analyzeCallingsImport({
      parsed,
      scope: 'unit',
      unitId: IDS.unitA,
      unitName: 'Ala Exemplo Norte',
      existingCallings,
      members: makeSyntheticMembers(),
      units: makeSyntheticUnits(),
    });

    // Presidência do Sacerdócio Aarônico marcada como redundante e ignorada por padrão
    const redundantAaronic = analysis.items.find(
      (i) => i.rawSubSection?.includes('Sacerdócio Aarônico')
    );
    assert.ok(redundantAaronic);
    assert.equal(redundantAaronic.category, 'redundant');
    assert.equal(redundantAaronic.suggestedAction, 'ignore');

    // Secretário Executivo marcado como personalizado na planilha mantém Oficial do sistema
    const execSec = analysis.items.find((i) => i.cleanedTitle === 'Secretário Executivo da Ala');
    assert.ok(execSec);
    assert.equal(execSec.category, 'matched');
    assert.equal(execSec.effectiveIsCustom, false);
    assert.ok(execSec.customPrecedenceNote?.includes('Oficial'));
    assert.equal(execSec.matchedMemberId, '40000000-0000-4000-8000-000000000002');
    assert.equal(execSec.dateAssigned, '2026-07-12');

    // Recepcionista sem marcação na planilha mantém Personalizado do sistema
    const recep = analysis.items.find((i) => i.cleanedTitle === 'Recepcionista da Sociedade do Socorro');
    assert.ok(recep);
    assert.equal(recep.category, 'matched');
    assert.equal(recep.effectiveIsCustom, true);
    assert.ok(recep.customPrecedenceNote?.includes('Personalizado'));

    // Primeiro Assistente do Quórum de Sacerdotes casa com "Primeiro Assistente"
    const firstAsst = analysis.items.find((i) =>
      i.cleanedTitle.includes('Primeiro Assistente')
    );
    assert.ok(firstAsst);
    assert.equal(firstAsst.category, 'matched');
    assert.equal(firstAsst.suggestedTitle, 'Primeiro Assistente');

    // Turmas dinâmicas da Escola Dominical e Primária capturam faixa/descrição
    const adultoClass = analysis.items.find(
      (i) => i.rawSubSection === 'Doutrina do Evangelho Alfa' && !i.isVacant
    );
    assert.ok(adultoClass);
    assert.equal(adultoClass.category, 'dynamic_class');
    assert.equal(adultoClass.suggestedDesignation, 'Adultos');

    const jovensClass = analysis.items.find((i) => i.rawSubSection === 'Jovens Unificada');
    assert.ok(jovensClass);
    assert.equal(jovensClass.category, 'dynamic_class');
    assert.equal(jovensClass.suggestedDesignation, '11 a 17 anos');

    const valorososClass = analysis.items.find((i) => i.rawSubSection === 'Valorosos 8 a 11');
    assert.ok(valorososClass);
    assert.equal(valorososClass.category, 'dynamic_class');
    assert.equal(valorososClass.suggestedDesignation, 'Valorosos 8 a 10');

    // Aplica e verifica agrupamento hierárquico + descrição no subtópico + idempotência
    const applyItems = buildCallingsImportApplyItems(analysis, {});
    const applied = buildCallingsImportMutations({
      scope: 'unit',
      targetUnitOrStakeId: IDS.unitA,
      existingCallings,
      applyItems,
      nowIso: '2026-12-31T12:00:00.000Z',
    });
    assert.ok(applied.updatedCount >= 3);
    assert.ok(applied.createdCount >= 3);

    const grouped = groupCallingsHierarchical(applied.nextCallings);
    const edGroup = grouped.find((g) => g.topic === 'Escola Dominical');
    assert.ok(edGroup);
    const jovensSub = edGroup.subgroups.find((s) => s.subtopic === 'Jovens Unificada');
    assert.ok(jovensSub);
    assert.equal(jovensSub.description, '11 a 17 anos');
    // Turma dinâmica deve ficar antes de "Professores Não Designados"
    const jovensIdx = edGroup.subgroups.findIndex((s) => s.subtopic === 'Jovens Unificada');
    const naoDesIdx = edGroup.subgroups.findIndex((s) => s.subtopic === 'Professores Não Designados');
    assert.ok(jovensIdx >= 0 && naoDesIdx >= 0 && jovensIdx < naoDesIdx);

    // Reimportação é idempotente (não duplica turmas/vagas já preenchidas)
    const reapplied = buildCallingsImportMutations({
      scope: 'unit',
      targetUnitOrStakeId: IDS.unitA,
      existingCallings: applied.nextCallings,
      applyItems,
      nowIso: '2026-12-31T12:05:00.000Z',
    });
    assert.equal(reapplied.nextCallings.length, applied.nextCallings.length);
  });

  it('3. Planilha de Estaca: detecta escopo stake, ignora Presidência/Sumo (Contas), traduz YSA Chair e casa Missionários de Serviço', () => {
    const rawRows: unknown[][] = [
      ['Presidência da Estaca'],
      ['Chamado', 'Nome', 'Apoiado', 'Unidade Atual'],
      ['Presidente da Estaca', 'Santos, Joao Pedro', '8-Nov-26', 'Ala Exemplo Norte'],
      ['Contagem: 1'],
      ['Sumo Conselho'],
      ['Chamado', 'Nome', 'Apoiado', 'Unidade Atual'],
      ['Membro do Sumo Conselho da Estaca', 'Lima, Rafael Costa', '19-Apr-26', 'Ala Exemplo Sul'],
      ['Contagem: 1'],
      ['Escola Dominical da Estaca'],
      ['Chamado', 'Nome', 'Apoiado', 'Unidade Atual'],
      ['Presidente da Escola Dominical', 'Mendes, Gabriel Lucas', '29-Nov-26', 'Ala Exemplo Norte'],
      ['Contagem: 1'],
      ['Jovens Adultos Solteiros'],
      ['Chamado', 'Nome', 'Apoiado', 'Unidade Atual'],
      ['Young Single Adult Committee Chair', 'Souza, Ana Paula Ferreira', '1-Mar-26', 'Ala Exemplo Norte'],
      ['Contagem: 1'],
      ['Missionários de Serviço da Igreja'],
      ['Chamado', 'Nome', 'Apoiado', 'Unidade Atual'],
      ['Missionário de Serviço da Igreja da Estaca', 'Santos, Joao Pedro', '6-Feb-23', 'Ala Exemplo Norte'],
      ['Missionário de Serviço da Igreja da Estaca', 'Lima, Rafael Costa', '27-May-25', 'Ala Exemplo Sul'],
      ['Contagem: 2'],
    ];

    const parsed = parseCallingsRows(rawRows);
    assert.equal(parsed.detectedScope, 'stake');

    const stakeAccounts: UserAccount[] = [
      {
        id: 'acc_pres_synth',
        stakeId: IDS.stake,
        memberId: '40000000-0000-4000-8000-000000000001',
        memberName: 'Joao Pedro Santos',
        memberUnitId: IDS.unitA,
        memberUnitName: 'Ala Exemplo Norte',
        username: 'joao.pres',
        accessArea: 'estaca',
        callingTitle: 'Presidente da Estaca',
        status: 'active',
        createdAt: '',
        updatedAt: '',
      },
    ];

    const analysis = analyzeCallingsImport({
      parsed,
      scope: 'stake',
      existingCallings: seedDefaultStakeCallings(IDS.stake),
      members: makeSyntheticMembers(),
      units: makeSyntheticUnits(),
      stakeAccounts,
    });

    const pres = analysis.items.find((i) => i.rawSection === 'Presidência da Estaca');
    assert.ok(pres);
    assert.equal(pres.category, 'redundant');
    assert.ok(pres.redundancyReason?.includes('Contas de Usuários'));

    const edPres = analysis.items.find((i) => i.cleanedTitle === 'Presidente da Escola Dominical');
    assert.ok(edPres);
    assert.equal(edPres.category, 'matched');
    assert.equal(edPres.suggestedTopic, 'Escola Dominical');

    const ysa = analysis.items.find((i) => i.cleanedTitle === 'Young Single Adult Committee Chair');
    assert.ok(ysa);
    assert.equal(ysa.category, 'matched');
    assert.equal(ysa.suggestedTitle, 'Líder do Comitê');

    const miss = analysis.items.filter(
      (i) => i.rawSection === 'Missionários de Serviço da Igreja'
    );
    assert.equal(miss.length, 2);
    assert.equal(miss[0].category, 'matched');
    assert.equal(miss[0].matchKind !== 'extra_slot', true);
    assert.equal(miss[1].category, 'matched');
    assert.equal(miss[1].matchKind, 'extra_slot');
  });

  it('4. Sugestão fuzzy de membros quando há pequena divergência de grafia', () => {
    const parsed = parseCallingsRows([
      ['Bispado'],
      ['Chamado', 'Nome', 'Apoiado'],
      ['Bispo', 'Pereira, Marco Henrique', '10-May-26'],
    ]);
    const analysis = analyzeCallingsImport({
      parsed,
      scope: 'unit',
      unitId: IDS.unitA,
      unitName: 'Ala Exemplo Norte',
      existingCallings: seedDefaultCallingsForUnit(IDS.unitA),
      members: makeSyntheticMembers(),
      units: makeSyntheticUnits(),
    });
    assert.equal(analysis.items[0].memberMatchStatus, 'suggested');
    assert.equal(analysis.items[0].memberSuggestions[0]?.fullName, 'Marcos Henrique Pereira');
  });

  it('5. API server-side bloqueia acesso restrito (403) e cross-site (403) e aceita apply JSON válido', async () => {
    const crossSiteReq = new NextRequest('https://contagem.local/api/callings/import-spreadsheet', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Sec-Fetch-Site': 'cross-site',
        Origin: 'https://evil.example',
        Host: 'contagem.local',
      },
      body: JSON.stringify({ scope: 'stake', items: [] }),
    });
    const crossRes = await handleCallingsSpreadsheetImportPost(crossSiteReq, {
      useSupabase: true,
      rateLimitChecker: ALLOW_RATE,
    });
    assert.equal(crossRes.status, 403);

    const restrictedReq = new NextRequest('https://contagem.local/api/callings/import-spreadsheet', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scope: 'stake', items: [] }),
    });
    const restrictedRes = await handleCallingsSpreadsheetImportPost(restrictedReq, {
      useSupabase: true,
      rateLimitChecker: ALLOW_RATE,
      getSupabaseSession: async () => ({
        userId: IDS.actor,
        email: 'hc@example.test',
        aal: 'aal1' as const,
        profile: {
          stake_id: IDS.stake,
          unit_id: null,
          username: 'hc.teste',
          email: 'hc@example.test',
          role: 'estaca' as const,
          access_mode: 'restrito' as const,
          unit_access_scope: null,
          unit_full_access: true,
          permissions_override: null,
          status: 'active' as const,
        },
        delegatedUnitIds: [],
      }),
    });
    assert.equal(restrictedRes.status, 403);

    const audits: Array<Record<string, unknown>> = [];
    const applyReq = new NextRequest('https://contagem.local/api/callings/import-spreadsheet', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        scope: 'unit',
        unitId: IDS.unitA,
        items: [
          {
            mode: 'update_existing',
            targetCallingId: 'calling_tpl_1',
            organization: 'Bispado e Secretários',
            title: 'Bispo',
            memberId: '40000000-0000-4000-8000-000000000001',
            memberName: 'Joao Pedro Santos',
            dateAssigned: '2026-10-27',
            isCustom: false,
          },
        ],
      }),
    });
    const applyRes = await handleCallingsSpreadsheetImportPost(applyReq, {
      useSupabase: true,
      rateLimitChecker: ALLOW_RATE,
      getSupabaseSession: async () => ({
        userId: IDS.actor,
        email: 'admin@example.test',
        aal: 'aal1' as const,
        profile: {
          stake_id: IDS.stake,
          unit_id: null,
          username: 'estaca',
          email: 'admin@example.test',
          role: 'estaca' as const,
          access_mode: 'geral' as const,
          unit_access_scope: null,
          unit_full_access: true,
          permissions_override: null,
          status: 'active' as const,
        },
        delegatedUnitIds: [],
      }),
      persistApplyToSupabase: async () => ({
        ok: true,
        data: {
          scope: 'unit',
          unitId: IDS.unitA,
          unitName: 'Ala Exemplo Norte',
          updatedCount: 1,
          createdCount: 0,
        },
      }),
      writeAuditLog: async (entry) => {
        audits.push(entry);
      },
    });
    assert.equal(applyRes.status, 200);
    const json = (await applyRes.json()) as { ok: boolean; updatedCount: number };
    assert.equal(json.ok, true);
    assert.equal(json.updatedCount, 1);
    assert.equal(audits.length, 1);
    assert.equal(audits[0].action, 'CALLINGS_SPREADSHEET_IMPORTED');
    // Auditoria não deve vazar nomes de membros (PII)
    assert.equal(JSON.stringify(audits[0]).includes('Joao Pedro Santos'), false);
  });

  it('6. Conformidade MD3 e WCAG 2.2 AA na página /estaca/gestao/base-dados/importar-chamados', () => {
    const pagePath = path.join(
      process.cwd(),
      'app',
      '(app)',
      'estaca',
      'gestao',
      'base-dados',
      'importar-chamados',
      'page.tsx'
    );
    const source = fs.readFileSync(pagePath, 'utf8');
    assert.match(source, /GestaoModuleGuard/);
    assert.doesNotMatch(source, /\bdark:/);
    assert.doesNotMatch(source, /bg-emerald-600/);
    assert.doesNotMatch(source, /text-\[10px\]|text-\[11px\]/);
    assert.match(source, /<h3 className="m-0">\s*<button/);
  });
});
