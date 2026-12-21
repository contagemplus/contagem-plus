import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { createActionGuard } from '@/lib/hooks/useAsyncAction';

function collectSourceFiles(dir: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectSourceFiles(fullPath));
    } else if (/\.(ts|tsx|js|jsx|mjs)$/.test(entry.name)) {
      results.push(fullPath);
    }
  }
  return results;
}

describe('01.07 — Skeleton, estados e proteção anti-duplicação', () => {
  it('createActionGuard bloqueia cliques concorrentes e libera após resolução', async () => {
    const guard = createActionGuard();
    let executions = 0;

    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });

    const slowTask = async () => {
      executions += 1;
      await gate;
      return 'ok';
    };

    const first = guard.run(slowTask);
    assert.equal(guard.isLocked(), true, 'trava deve ficar ativa durante execução');

    const second = await guard.run(slowTask);
    const third = await guard.run(slowTask);

    assert.equal(second.executed, false, 'segunda chamada concorrente deve ser ignorada');
    assert.equal(third.executed, false, 'terceira chamada concorrente deve ser ignorada');
    assert.equal(executions, 1, 'ação deve executar exatamente uma vez');

    release();
    const firstResult = await first;
    assert.equal(firstResult.executed, true);
    assert.equal(firstResult.value, 'ok');
    assert.equal(guard.isLocked(), false, 'trava deve ser liberada após sucesso');

    // Após concluir, nova tentativa deve ser permitida
    const retry = await guard.run(async () => {
      executions += 1;
      return 'retry-ok';
    });
    assert.equal(retry.executed, true);
    assert.equal(retry.value, 'retry-ok');
    assert.equal(executions, 2);
  });

  it('createActionGuard libera trava após rejeição permitindo nova tentativa', async () => {
    const guard = createActionGuard();
    let attempt = 0;

    await assert.rejects(
      guard.run(async () => {
        attempt += 1;
        await new Promise((r) => setTimeout(r, 15));
        throw new Error('falha transitória simulada');
      }),
      /falha transitória simulada/
    );

    assert.equal(guard.isLocked(), false, 'trava deve liberar mesmo após erro');

    const recovered = await guard.run(async () => {
      attempt += 1;
      return 'recuperado';
    });
    assert.equal(recovered.executed, true);
    assert.equal(recovered.value, 'recuperado');
    assert.equal(attempt, 2);
  });

  it('não há spinners animate-spin, ícones progress_activity ou animate-pulse cru em app/ e components/', () => {
    const files = [
      ...collectSourceFiles(path.resolve('app')),
      ...collectSourceFiles(path.resolve('components')),
    ];

    const spinHits: string[] = [];
    const progressHits: string[] = [];
    const rawPulseHits: string[] = [];

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      const rel = path.relative(process.cwd(), file);
      const lines = content.split(/\r?\n/);

      lines.forEach((line, idx) => {
        if (line.includes('animate-spin')) {
          spinHits.push(`${rel}:${idx + 1}: ${line.trim()}`);
        }
        if (line.includes('progress_activity')) {
          progressHits.push(`${rel}:${idx + 1}: ${line.trim()}`);
        }
        if (line.includes('animate-pulse') && !line.includes('t-skel-pulse')) {
          rawPulseHits.push(`${rel}:${idx + 1}: ${line.trim()}`);
        }
      });
    }

    assert.deepEqual(spinHits, [], `Encontrados animate-spin restantes:\n${spinHits.join('\n')}`);
    assert.deepEqual(progressHits, [], `Encontrados progress_activity restantes:\n${progressHits.join('\n')}`);
    assert.deepEqual(rawPulseHits, [], `Encontrados animate-pulse crus restantes:\n${rawPulseHits.join('\n')}`);
  });

  it('fronteiras de erro e página 404 existem com cópia honesta (local-first)', () => {
    const rootErrorPath = path.resolve('app/error.tsx');
    const appErrorPath = path.resolve('app/(app)/error.tsx');
    const notFoundPath = path.resolve('app/not-found.tsx');

    assert.equal(fs.existsSync(rootErrorPath), true, 'app/error.tsx deve existir');
    assert.equal(fs.existsSync(appErrorPath), true, 'app/(app)/error.tsx deve existir');
    assert.equal(fs.existsSync(notFoundPath), true, 'app/not-found.tsx deve existir');

    const rootError = fs.readFileSync(rootErrorPath, 'utf8');
    const appError = fs.readFileSync(appErrorPath, 'utf8');
    const notFound = fs.readFileSync(notFoundPath, 'utf8');

    assert.equal(
      rootError.includes('Nossa equipe já foi notificada'),
      false,
      'app/error.tsx não deve afirmar envio de notificação inexistente'
    );
    assert.equal(appError.includes('ErrorState'), true, 'app/(app)/error.tsx deve usar ErrorState');
    assert.equal(notFound.includes('EmptyState'), true, 'app/not-found.tsx deve usar EmptyState');
    assert.equal(notFound.includes('min-h-[44px]'), true, 'link em app/not-found.tsx deve ter alvo mínimo de 44px');
  });
});
