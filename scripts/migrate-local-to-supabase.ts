import fs from 'node:fs';
import path from 'node:path';
import {
  assertSafeDatabaseUrl,
  formatRedactedAggregateReport,
  parseMigrationCliArgs,
} from '@/lib/migration/cli-runner';
import { runTransactionalMigration } from '@/lib/migration/postgres-importer';
import {
  MigrationValidationError,
  ReconciliationMismatchError,
  type SqlExecutor,
  type SqlQueryable,
} from '@/lib/migration/types';

interface PgClientLike {
  connect(): Promise<void>;
  end(): Promise<void>;
  query<T = Record<string, unknown>>(
    sql: string,
    params?: unknown[]
  ): Promise<{ rows: T[]; rowCount?: number | null }>;
}

interface PgModuleLike {
  Client: new (config: { connectionString: string; ssl?: { rejectUnauthorized: boolean } }) => PgClientLike;
}

function isLocalHost(dbUrl: string): boolean {
  try {
    const { hostname } = new URL(dbUrl);
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
  } catch {
    return false;
  }
}

async function loadPgModule(): Promise<PgModuleLike> {
  const pkgName = 'pg';
  try {
    return (await import(pkgName)) as PgModuleLike;
  } catch {
    throw new Error(
      'Driver "pg" não encontrado neste ambiente. Instale-o apenas no ambiente isolado do operador (ex.: npm install --no-save pg) antes de executar este script.'
    );
  }
}

function createPgExecutor(client: PgClientLike): SqlExecutor {
  const queryFn = async <T = Record<string, unknown>>(sql: string, params?: unknown[]) => {
    const res = await client.query<T>(sql, params);
    return { rows: res.rows, rowCount: res.rowCount ?? res.rows.length };
  };

  return {
    query: queryFn,
    async transaction<T>(fn: (tx: SqlQueryable) => Promise<T>): Promise<T> {
      await client.query('BEGIN');
      try {
        const value = await fn({ query: queryFn });
        await client.query('COMMIT');
        return value;
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      }
    },
  };
}

async function main(): Promise<void> {
  const options = parseMigrationCliArgs(process.argv.slice(2));
  const dbUrl = assertSafeDatabaseUrl(
    process.env.SUPABASE_DB_URL,
    options.confirmTarget || options.targetRef,
    process.env.MIGRATION_TARGET_REF
  );

  const resolvedInput = path.resolve(options.inputPath);
  if (!fs.existsSync(resolvedInput)) {
    throw new Error('Arquivo de entrada informado em --input não encontrado.');
  }

  const rawJson = fs.readFileSync(resolvedInput, 'utf8');
  const pg = await loadPgModule();
  const client = new pg.Client({
    connectionString: dbUrl,
    ssl: isLocalHost(dbUrl) ? undefined : { rejectUnauthorized: true },
  });

  await client.connect();
  try {
    const executor = createPgExecutor(client);
    const result = await runTransactionalMigration(executor, rawJson, {
      dryRun: options.dryRun,
    });

    const report = formatRedactedAggregateReport(result, {
      targetRef: options.confirmTarget || options.targetRef || process.env.MIGRATION_TARGET_REF || 'unspecified',
    });
    const outputJson = JSON.stringify(report, null, 2);

    if (options.reportPath) {
      const resolvedReport = path.resolve(options.reportPath);
      fs.writeFileSync(resolvedReport, outputJson, 'utf8');
    }

    process.stdout.write(`${outputJson}\n`);
    process.exitCode = report.status === 'ok' ? 0 : 1;
  } finally {
    await client.end().catch(() => {});
  }
}

main().catch((error: unknown) => {
  if (error instanceof MigrationValidationError) {
    process.stderr.write(
      `${JSON.stringify(
        {
          status: 'validation_failed',
          errorsCount: error.report.errors.length,
          warningsCount: error.report.warnings.length,
          strippedForbiddenKeysCount: error.report.strippedForbiddenKeys.length,
        },
        null,
        2
      )}\n`
    );
    process.exitCode = 1;
    return;
  }

  if (error instanceof ReconciliationMismatchError) {
    process.stderr.write(
      `${JSON.stringify(
        {
          status: 'reconciliation_failed',
          mismatchesCount: error.report.mismatches.length,
          mismatches: error.report.mismatches,
        },
        null,
        2
      )}\n`
    );
    process.exitCode = 1;
    return;
  }

  const safeMessage =
    error instanceof Error ? error.message : 'Falha inesperada na execução do importador.';
  process.stderr.write(
    `${JSON.stringify({ status: 'error', message: safeMessage }, null, 2)}\n`
  );
  process.exitCode = 1;
});
