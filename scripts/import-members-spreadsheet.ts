#!/usr/bin/env node
/**
 * CLI offline para importação de planilhas de membros (.xlsx ou .csv, 1 arquivo por ala).
 * - Padrão: --dry-run (valida a planilha localmente sem conectar ao banco).
 * - --db-dry-run: testa a transação no PostgreSQL e executa ROLLBACK real (0 linhas gravadas).
 * - --apply: executa BEGIN ... COMMIT atômico e idempotente (lê DATABASE_URL exclusivamente de env).
 * - Nunca aceita nem imprime credenciais, nomes ou telefones reais nos relatórios.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildSpreadsheetImportSql,
  generateMembersSpreadsheetTemplate,
  parseMembersSpreadsheetFile,
} from '@/lib/migration/spreadsheet-members';

const FORBIDDEN_SECRET_FLAGS = new Set([
  '--db-url',
  '--database-url',
  '--connection-string',
  '--password',
  '--pass',
  '--token',
  '--service-role-key',
  '--secret',
]);

interface CliOptions {
  inputPath: string;
  unitName: string;
  defaultDdd: string;
  stakeName?: string;
  createUnit: boolean;
  classifyYearlessAsAdult: boolean;
  mode: 'dry-run' | 'db-dry-run' | 'apply';
  showIssues: boolean;
  generateTemplatePath?: string;
}

export function parseSpreadsheetCliArgs(argv: string[]): CliOptions {
  let inputPath = '';
  let unitName = '';
  let defaultDdd = '31';
  let stakeName: string | undefined;
  let createUnit = false;
  let classifyYearlessAsAdult = true;
  let wantsApply = false;
  let wantsDbDryRun = false;
  let wantsDryRun = false;
  let showIssues = false;
  let generateTemplatePath: string | undefined;

  const readNextValue = (index: number, flag: string): string => {
    const val = (argv[index + 1] || '').trim();
    if (!val) throw new Error(`Informe um valor para ${flag}.`);
    return val;
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const flagName = arg.includes('=') ? arg.slice(0, arg.indexOf('=')) : arg;

    if (FORBIDDEN_SECRET_FLAGS.has(flagName.toLowerCase())) {
      throw new Error(
        `Argumento proibido "${flagName}": nunca passe credenciais ou URLs de banco pela linha de comando. Use a variável de ambiente DATABASE_URL.`
      );
    }

    if (arg === '--input') {
      inputPath = readNextValue(i, '--input');
      i += 1;
    } else if (arg.startsWith('--input=')) {
      inputPath = arg.slice('--input='.length).trim();
    } else if (arg === '--unit') {
      unitName = readNextValue(i, '--unit');
      i += 1;
    } else if (arg.startsWith('--unit=')) {
      unitName = arg.slice('--unit='.length).trim();
    } else if (arg === '--default-ddd') {
      defaultDdd = readNextValue(i, '--default-ddd');
      i += 1;
    } else if (arg.startsWith('--default-ddd=')) {
      defaultDdd = arg.slice('--default-ddd='.length).trim();
    } else if (arg === '--stake-name') {
      stakeName = readNextValue(i, '--stake-name');
      i += 1;
    } else if (arg.startsWith('--stake-name=')) {
      stakeName = arg.slice('--stake-name='.length).trim();
    } else if (arg === '--generate-template') {
      generateTemplatePath = readNextValue(i, '--generate-template');
      i += 1;
    } else if (arg.startsWith('--generate-template=')) {
      generateTemplatePath = arg.slice('--generate-template='.length).trim();
    } else if (arg === '--create-unit') {
      createUnit = true;
    } else if (arg === '--no-adult-fallback') {
      classifyYearlessAsAdult = false;
    } else if (arg === '--dry-run') {
      wantsDryRun = true;
    } else if (arg === '--db-dry-run') {
      wantsDbDryRun = true;
    } else if (arg === '--apply') {
      wantsApply = true;
    } else if (arg === '--show-issues') {
      showIssues = true;
    } else {
      throw new Error(`Argumento desconhecido: "${arg}"`);
    }
  }

  const modeCount = [wantsDryRun, wantsDbDryRun, wantsApply].filter(Boolean).length;
  if (modeCount > 1) {
    throw new Error('Use apenas um modo por execução: --dry-run, --db-dry-run ou --apply.');
  }

  if (!generateTemplatePath) {
    if (!inputPath) {
      throw new Error('Informe --input <caminho-da-planilha.xlsx|.csv> (ou --generate-template <destino.xlsx>).');
    }
    if (!unitName) {
      throw new Error('Informe --unit "<Nome da Ala ou Ramo>".');
    }
  }

  return {
    inputPath,
    unitName,
    defaultDdd,
    stakeName,
    createUnit,
    classifyYearlessAsAdult,
    mode: wantsApply ? 'apply' : wantsDbDryRun ? 'db-dry-run' : 'dry-run',
    showIssues,
    generateTemplatePath,
  };
}

function resolvePsqlBinary(): string {
  const candidates = [
    'psql',
    'C:\\Program Files\\PostgreSQL\\17\\bin\\psql.exe',
    'C:\\Program Files\\PostgreSQL\\16\\bin\\psql.exe',
    'C:\\Program Files\\PostgreSQL\\18\\bin\\psql.exe',
  ];
  for (const candidate of candidates) {
    if (candidate === 'psql') {
      const check = spawnSync(candidate, ['--version'], { encoding: 'utf8' });
      if (check.status === 0) return candidate;
    } else if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  throw new Error(
    'psql não encontrado. Instale o PostgreSQL 17 client ou adicione C:\\Program Files\\PostgreSQL\\17\\bin ao PATH.'
  );
}

function buildPsqlEnv(databaseUrl: string): { args: string[]; env: NodeJS.ProcessEnv } {
  const env: NodeJS.ProcessEnv = { ...process.env };
  delete env.DATABASE_URL;
  try {
    const u = new URL(databaseUrl);
    env.PGHOST = u.hostname;
    env.PGPORT = u.port || '5432';
    env.PGDATABASE = decodeURIComponent(u.pathname.replace(/^\//, '') || 'postgres');
    env.PGUSER = decodeURIComponent(u.username);
    env.PGPASSWORD = decodeURIComponent(u.password);
    const sslMode = u.searchParams.get('sslmode');
    if (sslMode) {
      env.PGSSLMODE = sslMode;
    } else if (u.hostname !== 'localhost' && u.hostname !== '127.0.0.1' && u.hostname !== '::1') {
      env.PGSSLMODE = 'require';
    }
    return { args: ['-v', 'ON_ERROR_STOP=1', '-t', '-A'], env };
  } catch {
    return { args: ['-v', 'ON_ERROR_STOP=1', '-t', '-A', '-d', databaseUrl], env };
  }
}

function executeSqlViaPsql(databaseUrl: string, sql: string): Record<string, unknown> {
  const psqlBin = resolvePsqlBinary();
  const { args, env } = buildPsqlEnv(databaseUrl);
  const res = spawnSync(psqlBin, args, {
    input: sql,
    env,
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024,
  });
  if (res.status !== 0) {
    const errText = (res.stderr || '').trim().split(/\r?\n/).slice(0, 5).join(' | ');
    throw new Error(`Falha na execução PostgreSQL via psql: ${errText || `exit ${res.status}`}`);
  }
  const lines = (res.stdout || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.startsWith('{') && l.endsWith('}'));
  if (lines.length === 0) {
    throw new Error('psql não retornou o resumo JSON esperado.');
  }
  return JSON.parse(lines[lines.length - 1]) as Record<string, unknown>;
}

async function main(): Promise<void> {
  const opts = parseSpreadsheetCliArgs(process.argv.slice(2));

  if (opts.generateTemplatePath) {
    const out = await generateMembersSpreadsheetTemplate(opts.generateTemplatePath);
    console.log(JSON.stringify({ ok: true, templateCreated: path.basename(out) }, null, 2));
    return;
  }

  const parsed = await parseMembersSpreadsheetFile(opts.inputPath, {
    unitName: opts.unitName,
    defaultDdd: opts.defaultDdd,
    classifyYearlessAsAdult: opts.classifyYearlessAsAdult,
  });

  const report: Record<string, unknown> = {
    ok: true,
    mode: opts.mode,
    unitName: parsed.unitName,
    defaultDdd: parsed.defaultDdd,
    classifyYearlessAsAdult: parsed.classifyYearlessAsAdult,
    summary: parsed.summary,
    issuesCount: parsed.issues.length,
    ...(opts.showIssues ? { issues: parsed.issues } : {}),
  };

  if (opts.mode === 'dry-run') {
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  const databaseUrl = (process.env.DATABASE_URL || '').trim();
  if (!databaseUrl) {
    throw new Error('Defina a variável de ambiente DATABASE_URL antes de usar --db-dry-run ou --apply.');
  }

  const sql = buildSpreadsheetImportSql(parsed, {
    stakeName: opts.stakeName,
    createUnit: opts.createUnit,
    dryRun: opts.mode === 'db-dry-run',
  });

  const dbResult = executeSqlViaPsql(databaseUrl, sql);
  report.database = dbResult;
  console.log(JSON.stringify(report, null, 2));
}

const isDirectExecution =
  process.argv[1] &&
  path.resolve(process.argv[1]).toLowerCase().endsWith('import-members-spreadsheet.ts');

if (isDirectExecution) {
  main().catch((err: unknown) => {
    const message = err instanceof Error ? err.message : 'Erro desconhecido.';
    console.error(JSON.stringify({ ok: false, error: message }));
    process.exit(1);
  });
}
