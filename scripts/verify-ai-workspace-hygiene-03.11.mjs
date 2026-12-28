import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const REQUIRED_RULES = [
  'design-system-md3.md',
  'governanca-e-execucao-contagem-plus.md',
  'layout-containers.md',
];

const SENSITIVE_ROOT_NAMES = new Set([
  '.data',
  '.env',
  '.env.local',
  '.env.production',
  '.env.staging',
]);

const SENSITIVE_EXT_RE = /\.(pem|key|p12|pfx|dump)$/i;

const DANGEROUS_SKILL_PATTERNS = [
  ['prompt injection literal', /ignore\s+previous\s+instructions/i],
  ['curl pipe shell', /curl\s+[^|\r\n]+\|\s*(?:ba)?sh\b/i],
  ['wget pipe shell', /wget\s+[^|\r\n]+\|\s*(?:ba)?sh\b/i],
  ['webhook.site exfil', /webhook\.site/i],
  ['ngrok tunnel', /\bngrok\b/i],
];

function walkFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else {
      results.push(full);
    }
  }
  return results;
}

/**
 * Auditoria somente leitura de higiene e segurança do workspace acessível à IA.
 * Nunca lê nem imprime conteúdo de arquivos sensíveis; reporta apenas caminhos e códigos.
 */
export function auditWorkspaceHygiene(rootDir = process.cwd(), options = {}) {
  const checkGit = options.checkGit !== false;
  const resolvedRoot = path.resolve(rootDir);
  const violations = [];

  // 1. Arquivos/diretórios sensíveis na raiz do workspace
  if (fs.existsSync(resolvedRoot)) {
    for (const entry of fs.readdirSync(resolvedRoot, { withFileTypes: true })) {
      const name = entry.name;
      if (name === '.env.example') continue;
      if (SENSITIVE_ROOT_NAMES.has(name.toLowerCase()) || SENSITIVE_EXT_RE.test(name)) {
        violations.push({
          code: 'SENSITIVE_ROOT_ENTRY',
          message: `Entrada sensível presente na raiz do workspace: ${name}`,
          path: name,
        });
      }
    }
  }

  // 2. Arquivos sensíveis rastreados pelo Git
  if (checkGit) {
    try {
      const tracked = execFileSync('git', ['ls-files'], {
        cwd: resolvedRoot,
        encoding: 'utf8',
      })
        .split(/\r?\n/)
        .filter(Boolean);

      for (const file of tracked) {
        if (/(^|\/)\.env(\.(local|production|staging))?$/i.test(file)) {
          violations.push({
            code: 'TRACKED_ENV_FILE',
            message: `Arquivo .env rastreado no Git: ${file}`,
            path: file,
          });
        } else if (/(^|\/)\.data\//i.test(file)) {
          violations.push({
            code: 'TRACKED_DATA_DIR',
            message: `Arquivo em .data/ rastreado no Git: ${file}`,
            path: file,
          });
        } else if (SENSITIVE_EXT_RE.test(file)) {
          violations.push({
            code: 'TRACKED_SENSITIVE_EXT',
            message: `Arquivo com extensão sensível rastreado no Git: ${file}`,
            path: file,
          });
        }
      }
    } catch {
      violations.push({
        code: 'GIT_CHECK_FAILED',
        message: 'Não foi possível verificar arquivos rastreados com git ls-files.',
      });
    }
  }

  // 3. Regras permanentes obrigatórias
  for (const ruleName of REQUIRED_RULES) {
    const rulePath = path.join(resolvedRoot, '.agents', 'rules', ruleName);
    if (!fs.existsSync(rulePath)) {
      violations.push({
        code: 'MISSING_RULE',
        message: `Regra permanente ausente: .agents/rules/${ruleName}`,
        path: `.agents/rules/${ruleName}`,
      });
    }
  }

  // 4. Varredura estática de skills contra padrões maliciosos ou prompt injection
  const skillsDir = path.join(resolvedRoot, '.agents', 'skills');
  if (fs.existsSync(skillsDir)) {
    const skillFiles = walkFiles(skillsDir).filter((f) =>
      /\.(md|js|cjs|mjs|ts|py|sh|ps1|bat|cmd)$/i.test(f)
    );
    for (const filePath of skillFiles) {
      const content = fs.readFileSync(filePath, 'utf8');
      for (const [label, regex] of DANGEROUS_SKILL_PATTERNS) {
        if (
          label === 'prompt injection literal' &&
          filePath.endsWith(path.join('fix-layout-shift', 'SKILL.md'))
        ) {
          const nonDefensive = content
            .split(/\r?\n/)
            .filter((line) => !/tries to steer you/i.test(line))
            .join('\n');
          if (!regex.test(nonDefensive)) continue;
        }
        if (regex.test(content)) {
          const rel = path.relative(resolvedRoot, filePath).replace(/\\/g, '/');
          violations.push({
            code: 'SUSPICIOUS_SKILL_PATTERN',
            message: `Padrão suspeito (${label}) detectado em ${rel}`,
            path: rel,
          });
        }
      }
    }
  }

  // 5. Travas de segurança das CLIs de migração e backup
  const cliRunnerPath = path.join(resolvedRoot, 'lib', 'migration', 'cli-runner.ts');
  if (fs.existsSync(cliRunnerPath)) {
    const cliRunner = fs.readFileSync(cliRunnerPath, 'utf8');
    if (!cliRunner.includes('FORBIDDEN_SECRET_FLAGS') || !cliRunner.includes('--confirm-target')) {
      violations.push({
        code: 'MIGRATION_CLI_GUARD_MISSING',
        message: 'Travas FORBIDDEN_SECRET_FLAGS ou --confirm-target ausentes em lib/migration/cli-runner.ts',
        path: 'lib/migration/cli-runner.ts',
      });
    }
  }

  const backupScriptPath = path.join(resolvedRoot, 'scripts', 'backup-restore-postgres.mjs');
  if (fs.existsSync(backupScriptPath)) {
    const backupScript = fs.readFileSync(backupScriptPath, 'utf8');
    if (!backupScript.includes('FORBIDDEN_HOST_HINTS') || !backupScript.includes('confirmIsolatedTarget')) {
      violations.push({
        code: 'BACKUP_CLI_GUARD_MISSING',
        message: 'Travas FORBIDDEN_HOST_HINTS ou confirmIsolatedTarget ausentes em scripts/backup-restore-postgres.mjs',
        path: 'scripts/backup-restore-postgres.mjs',
      });
    }
  }

  return {
    ok: violations.length === 0,
    rootDir: resolvedRoot,
    checkedAt: new Date().toISOString(),
    violations,
  };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
  const result = auditWorkspaceHygiene(process.cwd(), { checkGit: true });
  console.log(JSON.stringify(result, null, 2));
  process.exit(result.ok ? 0 : 1);
}
