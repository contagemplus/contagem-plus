#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const SECRET_OR_DATA_EXT_RE = /\.(pem|key|p12|pfx|dump|bak|sqlite|db)$/i;
const EXPORT_BINARY_EXT_RE = /\.(xlsx|xls|csv|tsv|pdf)$/i;
const ALLOWED_JSON_BASENAMES = new Set([
  'package.json',
  'package-lock.json',
  'tsconfig.json',
]);

function isAllowedJsonPath(normalizedPath) {
  if (ALLOWED_JSON_BASENAMES.has(normalizedPath)) return true;
  if (normalizedPath === 'public/manifest.json') return true;
  if (normalizedPath.startsWith('tests/')) return true;
  if (normalizedPath.startsWith('supabase/')) return true;
  if (normalizedPath.startsWith('.agents/')) return true;
  if (normalizedPath.startsWith('.reversa/context/')) return true;
  return false;
}

function isAllowedSkillCatalogCsv(normalizedPath) {
  return (
    normalizedPath.toLowerCase().endsWith('.csv') &&
    normalizedPath.startsWith('.agents/skills/ui-ux-pro-max/')
  );
}

function listTrackedFiles(rootDir) {
  const out = execFileSync('git', ['ls-files'], {
    cwd: rootDir,
    encoding: 'utf8',
  });
  return out
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

/**
 * Guardião somente leitura contra publicação acidental de segredos, backups,
 * dumps ou exportações reais em repositório GitHub público.
 */
export function verifyPublicRepoSafety(rootDir = process.cwd(), options = {}) {
  const resolvedRoot = path.resolve(rootDir);
  let files;
  if (Array.isArray(options.files)) {
    files = options.files;
  } else {
    try {
      files = listTrackedFiles(resolvedRoot);
    } catch {
      return {
        ok: false,
        rootDir: resolvedRoot,
        checkedFiles: 0,
        violations: [
          {
            code: 'GIT_LS_FILES_FAILED',
            path: '.',
            message: 'Não foi possível listar arquivos rastreados com git ls-files.',
          },
        ],
      };
    }
  }

  const readFileContent =
    typeof options.readFileContent === 'function'
      ? options.readFileContent
      : (relPath) => {
          const fullPath = path.join(resolvedRoot, relPath);
          if (!fs.existsSync(fullPath)) return null;
          return fs.readFileSync(fullPath, 'utf8');
        };

  const violations = [];

  for (const rawFile of files) {
    const normalized = rawFile.replace(/\\/g, '/');
    const lower = normalized.toLowerCase();
    const base = path.posix.basename(lower);

    // 1. Segredos, .env (exceto .env.example), .data/ e extensões sensíveis
    const isEnvFile =
      (base === '.env' || base.startsWith('.env.')) && base !== '.env.example';
    if (
      isEnvFile ||
      /(^|\/)\.data(\/|$)/i.test(normalized) ||
      SECRET_OR_DATA_EXT_RE.test(normalized)
    ) {
      violations.push({
        code: 'FORBIDDEN_SECRET_OR_DATA_PATH',
        path: normalized,
        message: `Caminho sensível ou de dados/segredos não permitido em repositório público: ${normalized}`,
      });
      continue;
    }

    // 2. Exportações binárias / planilhas / PDFs reais não devem ser versionados
    if (EXPORT_BINARY_EXT_RE.test(normalized) && !isAllowedSkillCatalogCsv(normalized)) {
      violations.push({
        code: 'FORBIDDEN_EXPORT_BINARY',
        path: normalized,
        message: `Arquivo de exportação (${path.posix.extname(normalized)}) não permitido no repositório público: ${normalized}`,
      });
      continue;
    }

    // 3. Arquivos .sql fora de supabase/ (evita commit acidental de dumps SQL)
    if (lower.endsWith('.sql') && !lower.startsWith('supabase/')) {
      violations.push({
        code: 'FORBIDDEN_OUTSIDE_SQL',
        path: normalized,
        message: `Arquivo .sql fora de supabase/ não permitido no repositório público: ${normalized}`,
      });
      continue;
    }

    // 4. JSON com assinatura de backup/exportação local
    if (lower.endsWith('.json') && !isAllowedJsonPath(normalized)) {
      let content = null;
      try {
        content = readFileContent(normalized);
      } catch {
        content = null;
      }
      if (typeof content === 'string') {
        const hasDbKey = content.includes('contagem_plus_data_v3');
        const hasUnifiedBackupShape =
          content.includes('"schemaVersion"') &&
          content.includes('"members"') &&
          content.includes('"sessions"');
        if (hasDbKey || hasUnifiedBackupShape) {
          violations.push({
            code: 'FORBIDDEN_BACKUP_JSON',
            path: normalized,
            message: `JSON com assinatura de backup do Contagem+ não permitido no repositório público: ${normalized}`,
          });
        }
      }
    }
  }

  return {
    ok: violations.length === 0,
    rootDir: resolvedRoot,
    checkedFiles: files.length,
    checkedAt: new Date().toISOString(),
    violations,
  };
}

const isMain =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMain) {
  const result = verifyPublicRepoSafety(process.cwd());
  console.log(JSON.stringify(result, null, 2));
  process.exit(result.ok ? 0 : 1);
}
