import type {
  MigrationAggregateReport,
  MigrationCliOptions,
  MigrationRunResult,
} from './types';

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

export function parseMigrationCliArgs(argv: string[]): MigrationCliOptions {
  let inputPath = '';
  let wantsApply = false;
  let wantsDryRun = false;
  let targetRef: string | undefined;
  let confirmTarget: string | undefined;
  let reportPath: string | undefined;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const flagName = arg.includes('=') ? arg.slice(0, arg.indexOf('=')) : arg;

    if (FORBIDDEN_SECRET_FLAGS.has(flagName.toLowerCase())) {
      throw new Error(
        `Argumento proibido "${flagName}": não passe credenciais, tokens ou URLs de banco pela linha de comando. Use a variável de ambiente SUPABASE_DB_URL.`
      );
    }

    if (arg === '--input') {
      inputPath = (argv[i + 1] || '').trim();
      i += 1;
      continue;
    }
    if (arg.startsWith('--input=')) {
      inputPath = arg.slice('--input='.length).trim();
      continue;
    }
    if (arg === '--apply') {
      wantsApply = true;
      continue;
    }
    if (arg === '--dry-run') {
      wantsDryRun = true;
      continue;
    }
    if (arg === '--target-ref') {
      targetRef = (argv[i + 1] || '').trim() || undefined;
      i += 1;
      continue;
    }
    if (arg.startsWith('--target-ref=')) {
      targetRef = arg.slice('--target-ref='.length).trim() || undefined;
      continue;
    }
    if (arg === '--confirm-target') {
      confirmTarget = (argv[i + 1] || '').trim() || undefined;
      i += 1;
      continue;
    }
    if (arg.startsWith('--confirm-target=')) {
      confirmTarget = arg.slice('--confirm-target='.length).trim() || undefined;
      continue;
    }
    if (arg === '--report') {
      reportPath = (argv[i + 1] || '').trim() || undefined;
      i += 1;
      continue;
    }
    if (arg.startsWith('--report=')) {
      reportPath = arg.slice('--report='.length).trim() || undefined;
      continue;
    }

    throw new Error(`Argumento desconhecido: "${arg}"`);
  }

  if (!inputPath) {
    throw new Error('O parâmetro obrigatório --input <caminho.json> não foi informado.');
  }

  if (wantsApply && wantsDryRun) {
    throw new Error('Não combine --apply e --dry-run na mesma execução.');
  }

  const dryRun = !wantsApply;

  if (!dryRun) {
    if (!confirmTarget) {
      throw new Error(
        'O modo --apply exige confirmação inequívoca do destino via --confirm-target <project_ref>.'
      );
    }
    if (targetRef && targetRef !== confirmTarget) {
      throw new Error(
        'O valor de --target-ref não corresponde a --confirm-target. Operação abortada.'
      );
    }
  }

  return {
    inputPath,
    dryRun,
    targetRef: targetRef || confirmTarget,
    confirmTarget,
    reportPath,
  };
}

export function assertSafeDatabaseUrl(
  dbUrl: string | undefined,
  expectedTargetRef?: string,
  envTargetRef?: string
): string {
  const trimmed = (dbUrl || '').trim();
  if (!trimmed) {
    throw new Error(
      'A variável de ambiente SUPABASE_DB_URL não está definida. Configure-a em memória no terminal seguro antes de executar.'
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(
      'SUPABASE_DB_URL inválida: não foi possível interpretar a URL de conexão (valor omitido por segurança).'
    );
  }

  if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
    throw new Error(
      'SUPABASE_DB_URL inválida: o protocolo deve ser postgres:// ou postgresql:// (valor omitido por segurança).'
    );
  }

  if (!parsed.hostname) {
    throw new Error(
      'SUPABASE_DB_URL inválida: host ausente (valor omitido por segurança).'
    );
  }

  const expected = (expectedTargetRef || '').trim();
  const declaredEnvRef = (envTargetRef || '').trim();

  if (expected && declaredEnvRef && expected !== declaredEnvRef) {
    throw new Error(
      'Destino divergente: --confirm-target não corresponde à variável MIGRATION_TARGET_REF (URL omitida por segurança).'
    );
  }

  if (expected) {
    const hostLower = parsed.hostname.toLowerCase();
    const userLower = decodeURIComponent(parsed.username || '').toLowerCase();
    const expectedLower = expected.toLowerCase();
    const isSupabaseHost =
      hostLower.endsWith('.supabase.co') || hostLower.endsWith('.supabase.com');

    if (
      isSupabaseHost &&
      !hostLower.includes(expectedLower) &&
      !userLower.includes(expectedLower)
    ) {
      throw new Error(
        'Destino divergente: o host/usuário Supabase configurado não corresponde ao project_ref confirmado (URL omitida por segurança).'
      );
    }
  }

  return trimmed;
}

export function formatRedactedAggregateReport(
  result: MigrationRunResult,
  meta: { targetRef: string; executedAt?: string }
): MigrationAggregateReport {
  return {
    status: result.reconciliation.matched ? 'ok' : 'mismatch',
    dryRun: result.dryRun,
    executedAt: meta.executedAt || new Date().toISOString(),
    targetRef: meta.targetRef || 'unspecified',
    schemaVersion: result.validation.schemaVersion,
    strippedForbiddenKeysCount: result.validation.strippedForbiddenKeys.length,
    warningsCount: result.validation.warnings.length,
    counts: result.reconciliation.counts,
    totals: result.reconciliation.totals,
    sampleChecks: result.reconciliation.sampleChecks,
    mismatches: [...result.reconciliation.mismatches],
  };
}
