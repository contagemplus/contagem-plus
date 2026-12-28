#!/usr/bin/env node
/**
 * Portão automatizado pré-04.01 (Free-Tier $0, somente leitura).
 * - Modo padrão: valida higiene do workspace IA, segurança do repositório público
 *   e contabiliza pendências manuais/LGPD sem falhar por itens humanos ainda abertos.
 * - Modo --strict-prod: exige 0 marcadores [PREENCHER...] no kit LGPD e, quando
 *   --backup-file for informado, exige integridade SHA-256 + frescor dentro do RPO.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { verifyBackupIntegrity } from './backup-restore-postgres.mjs';
import { auditWorkspaceHygiene } from './verify-ai-workspace-hygiene-03.11.mjs';
import { verifyPublicRepoSafety } from './verify-public-repo-safety.mjs';

const LGPD_PLACEHOLDER_RE = /\[PREENCHER\b/g;

export function countLgpdPlaceholders(rootDir = process.cwd()) {
  const lgpdPath = path.join(path.resolve(rootDir), 'docs', 'governanca-lgpd-templates-03.09.md');
  if (!fs.existsSync(lgpdPath)) {
    return { exists: false, count: -1, path: 'docs/governanca-lgpd-templates-03.09.md' };
  }
  const content = fs.readFileSync(lgpdPath, 'utf8');
  const matches = content.match(LGPD_PLACEHOLDER_RE) || [];
  return {
    exists: true,
    count: matches.length,
    path: 'docs/governanca-lgpd-templates-03.09.md',
  };
}

export async function evaluatePre0401Gates(options = {}) {
  const rootDir = path.resolve(options.rootDir || process.cwd());
  const strictProd = Boolean(options.strictProd);
  const maxAgeDays =
    typeof options.maxAgeDays === 'number' && Number.isFinite(options.maxAgeDays) && options.maxAgeDays > 0
      ? options.maxAgeDays
      : 7;

  const hygiene = auditWorkspaceHygiene(rootDir, {
    checkGit: options.checkGit !== false,
  });
  const repoSafety = verifyPublicRepoSafety(rootDir, {
    files: options.repoFiles,
    readFileContent: options.readFileContent,
  });
  const lgpd =
    typeof options.lgpdPlaceholderCount === 'number'
      ? { exists: true, count: options.lgpdPlaceholderCount, path: 'docs/governanca-lgpd-templates-03.09.md' }
      : countLgpdPlaceholders(rootDir);

  let backup = { checked: false, ok: null, reason: 'Nenhum --backup-file informado.' };
  if (options.backupFile) {
    const check = verifyBackupIntegrity({
      file: options.backupFile,
      maxAgeDays,
    });
    backup = { checked: true, ...check };
  }

  let health = { checked: false, ok: null, reason: 'Nenhuma --health-url informada.' };
  if (options.healthUrl) {
    try {
      const parsed = new URL(options.healthUrl);
      if (parsed.protocol !== 'https:' && parsed.hostname !== '127.0.0.1' && parsed.hostname !== 'localhost') {
        throw new Error('URL de health check deve usar HTTPS (ou loopback local).');
      }
      const res = await fetch(parsed.toString(), { signal: AbortSignal.timeout(8000) });
      const body = await res.json().catch(() => null);
      health = {
        checked: true,
        ok: res.status === 200 && Boolean(body && body.ok === true),
        status: res.status,
      };
    } catch (err) {
      health = {
        checked: true,
        ok: false,
        error: err instanceof Error ? err.message : 'Falha ao consultar --health-url.',
      };
    }
  }

  const automatedGatesOk =
    hygiene.ok === true &&
    repoSafety.ok === true &&
    (!backup.checked || backup.ok === true) &&
    (!health.checked || health.ok === true);

  const pendingManualActions = [];
  if (!lgpd.exists || lgpd.count > 0) {
    pendingManualActions.push({
      id: 'LGPD_03_09',
      stage: '04.01/04.02',
      message: lgpd.exists
        ? `Restam ${lgpd.count} campo(s) [PREENCHER...] em ${lgpd.path} aguardando validação jurídica do controlador.`
        : `Arquivo obrigatório ausente: ${lgpd.path}.`,
    });
  }
  pendingManualActions.push(
    {
      id: 'MCP_ISOLATION_03_11',
      stage: '04.01',
      message:
        'Desconectar supabase_mcp e vercel-plugin_vercel (ou criar Produção em conta/organização separada) e restringir escopos de escrita do OAuth GitHub contagemplus.',
    },
    {
      id: 'HOBBY_TERMS_CONFIRM',
      stage: '04.01',
      message:
        'Confirmar enquadramento estrito de uso pessoal/não comercial da Vercel Hobby (ou planejar migração gratuita documentada no runbook).',
    },
    {
      id: 'PHYSICAL_MOBILE_03_07',
      stage: '04.04',
      message:
        'Concluir testes manuais em aparelhos físicos Android e iOS conforme docs/guia-validacao-fisica-android-ios-03.07.md antes do piloto.',
    }
  );

  const readyForProdStrict =
    automatedGatesOk &&
    lgpd.exists &&
    lgpd.count === 0 &&
    (!strictProd || backup.checked ? backup.ok !== false : true);

  return {
    checkedAt: new Date().toISOString(),
    strictProd,
    automatedGatesOk,
    readyForProdStrict,
    checks: {
      workspaceHygiene: { ok: hygiene.ok, violationsCount: hygiene.violations.length },
      publicRepoSafety: { ok: repoSafety.ok, checkedFiles: repoSafety.checkedFiles, violationsCount: repoSafety.violations.length },
      lgpdTemplates: lgpd,
      backup,
      health,
    },
    pendingManualActions,
  };
}

function parseArgs(argv) {
  const opts = {
    strictProd: false,
    backupFile: undefined,
    maxAgeDays: 7,
    healthUrl: undefined,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--strict-prod') {
      opts.strictProd = true;
    } else if (arg === '--backup-file') {
      opts.backupFile = argv[i + 1];
      i += 1;
    } else if (arg === '--max-age-days') {
      opts.maxAgeDays = Number(argv[i + 1]);
      i += 1;
    } else if (arg === '--health-url') {
      opts.healthUrl = argv[i + 1];
      i += 1;
    } else {
      throw new Error(`Argumento desconhecido: ${arg}`);
    }
  }
  return opts;
}

const isMain =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

async function main() {
  try {
    const opts = parseArgs(process.argv.slice(2));
    const report = await evaluatePre0401Gates(opts);
    console.log(JSON.stringify(report, null, 2));
    const ok = opts.strictProd ? report.readyForProdStrict : report.automatedGatesOk;
    process.exit(ok ? 0 : 1);
  } catch (err) {
    console.error(
      JSON.stringify({
        ok: false,
        error: err instanceof Error ? err.message : 'Erro inesperado em verify-pre-0401-gates.',
      })
    );
    process.exit(1);
  }
}

if (isMain) {
  void main();
}
