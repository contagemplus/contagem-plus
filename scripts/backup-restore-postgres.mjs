#!/usr/bin/env node
/**
 * CLI seguro de backup e restauração lógica PostgreSQL para o operador autorizado (fora da IA).
 * - Padrão: --dry-run (não conecta nem escreve nada sem --apply).
 * - Lê DATABASE_URL exclusivamente de variável de ambiente; nunca aceita nem imprime credenciais.
 * - Em restore, exige --confirm-isolated-target e bloqueia alvos suspeitos de produção.
 * - Gera/valida manifesto SHA-256 para comprovar integridade do dump antes de restaurar.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const FORBIDDEN_HOST_HINTS = ['prod', 'production', 'producao'];

export function computeSha256Hex(filePath) {
  const hash = crypto.createHash('sha256');
  const data = fs.readFileSync(filePath);
  hash.update(data);
  return hash.digest('hex');
}

export function extractSafeHost(databaseUrl) {
  if (!databaseUrl || typeof databaseUrl !== 'string') return '';
  try {
    const parsed = new URL(databaseUrl);
    return parsed.hostname.toLowerCase();
  } catch {
    return '';
  }
}

export function validateRestoreTargetSafety({
  databaseUrl,
  confirmIsolatedTarget,
  allowUnknownHost = false,
}) {
  if (!confirmIsolatedTarget) {
    return {
      ok: false,
      error: 'Restauração exige a flag explícita --confirm-isolated-target.',
    };
  }
  const host = extractSafeHost(databaseUrl);
  if (!host && !allowUnknownHost) {
    return {
      ok: false,
      error: 'Variável DATABASE_URL ausente ou inválida para validar o alvo isolado.',
    };
  }
  if (FORBIDDEN_HOST_HINTS.some((hint) => host.includes(hint))) {
    return {
      ok: false,
      error: 'Alvo bloqueado: hostname indica possível ambiente de produção.',
    };
  }
  return { ok: true, host };
}

export function buildBackupPlan({ command, file, apply, confirmIsolatedTarget, databaseUrl }) {
  const normalizedFile = file ? path.resolve(file) : '';
  const manifestPath = normalizedFile ? `${normalizedFile}.sha256.json` : '';

  if (command !== 'backup' && command !== 'restore') {
    return { ok: false, error: 'Subcomando inválido. Use "backup" ou "restore".' };
  }
  if (!normalizedFile) {
    return { ok: false, error: 'Informe --file <caminho-do-dump>.' };
  }

  if (command === 'restore') {
    const safety = validateRestoreTargetSafety({
      databaseUrl,
      confirmIsolatedTarget: Boolean(confirmIsolatedTarget),
      allowUnknownHost: !apply && !databaseUrl,
    });
    if (!safety.ok) return safety;
  }

  const args =
    command === 'backup'
      ? ['--format=custom', '--no-owner', '--no-privileges', '--file', normalizedFile]
      : ['--clean', '--if-exists', '--no-owner', '--no-privileges', normalizedFile];

  return {
    ok: true,
    command,
    tool: command === 'backup' ? 'pg_dump' : 'pg_restore',
    apply: Boolean(apply),
    file: normalizedFile,
    manifestPath,
    args,
    host: extractSafeHost(databaseUrl) || '(definido apenas via env na execução)',
  };
}

function parseCliArgs(argv) {
  const command = argv[0] || '';
  const out = {
    command,
    file: '',
    apply: false,
    json: false,
    confirmIsolatedTarget: false,
  };
  for (let i = 1; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--apply') out.apply = true;
    else if (token === '--dry-run') out.apply = false;
    else if (token === '--json') out.json = true;
    else if (token === '--confirm-isolated-target') out.confirmIsolatedTarget = true;
    else if (token === '--file' && argv[i + 1]) {
      out.file = argv[i + 1];
      i += 1;
    } else if (token.startsWith('postgres://') || token.startsWith('postgresql://') || token.includes('password=')) {
      throw new Error('Proibido passar credenciais ou DATABASE_URL como argumento CLI. Use variável de ambiente.');
    }
  }
  return out;
}

function main() {
  const parsed = parseCliArgs(process.argv.slice(2));
  const databaseUrl = process.env.DATABASE_URL || '';
  const plan = buildBackupPlan({ ...parsed, databaseUrl });

  if (!plan.ok) {
    if (parsed.json) {
      console.error(JSON.stringify({ ok: false, error: plan.error }));
    } else {
      console.error(`ERRO: ${plan.error}`);
    }
    process.exit(1);
  }

  if (!plan.apply) {
    const dryRunReport = {
      ok: true,
      mode: 'dry-run',
      command: plan.command,
      tool: plan.tool,
      host: plan.host,
      file: plan.file,
      manifestPath: plan.manifestPath,
      note: 'Nenhuma conexão aberta nem alteração executada. Use --apply fora do ambiente da IA.',
    };
    console.log(JSON.stringify(dryRunReport, null, 2));
    return;
  }

  if (!databaseUrl) {
    console.error('ERRO: defina DATABASE_URL na sessão local do operador antes de usar --apply.');
    process.exit(1);
  }

  if (plan.command === 'restore') {
    if (!fs.existsSync(plan.file)) {
      console.error('ERRO: arquivo de dump não encontrado.');
      process.exit(1);
    }
    if (!fs.existsSync(plan.manifestPath)) {
      console.error('ERRO: manifesto SHA-256 obrigatório ausente para validar integridade do dump.');
      process.exit(1);
    }
    const manifest = JSON.parse(fs.readFileSync(plan.manifestPath, 'utf8'));
    const actualSha = computeSha256Hex(plan.file);
    if (!manifest?.sha256 || manifest.sha256 !== actualSha) {
      console.error('ERRO: checksum SHA-256 divergente — restauração abortada.');
      process.exit(1);
    }
  }

  const startedAt = Date.now();
  const cmdArgs = [...plan.args, '--dbname', databaseUrl];
  const result = spawnSync(plan.tool, cmdArgs, {
    stdio: 'inherit',
    env: { ...process.env },
  });

  if (result.status !== 0) {
    console.error(`ERRO: ${plan.tool} falhou com código ${result.status ?? 'desconhecido'}.`);
    process.exit(result.status || 1);
  }

  const durationMs = Date.now() - startedAt;
  if (plan.command === 'backup') {
    const sha256 = computeSha256Hex(plan.file);
    const sizeBytes = fs.statSync(plan.file).size;
    fs.writeFileSync(
      plan.manifestPath,
      JSON.stringify(
        {
          createdAt: new Date().toISOString(),
          file: path.basename(plan.file),
          sizeBytes,
          sha256,
          durationMs,
        },
        null,
        2
      ),
      'utf8'
    );
    console.log(JSON.stringify({ ok: true, mode: 'apply', command: 'backup', sizeBytes, sha256, durationMs }));
    return;
  }

  console.log(JSON.stringify({ ok: true, mode: 'apply', command: 'restore', durationMs }));
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  try {
    main();
  } catch (err) {
    console.error(err instanceof Error ? err.message : 'Erro inesperado.');
    process.exit(1);
  }
}
