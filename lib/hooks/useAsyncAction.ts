'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export type AsyncViewState = 'idle' | 'loading' | 'success' | 'empty' | 'error';

export interface ActionGuardRunResult<T> {
  executed: boolean;
  value?: T;
}

export interface ActionGuard {
  run: <T>(fn: () => Promise<T> | T) => Promise<ActionGuardRunResult<T>>;
  isLocked: () => boolean;
}

/**
 * Trava síncrona de reentrância para impedir cliques duplos e envios concorrentes.
 * Sem atrasos artificiais: libera imediatamente no `finally`, tanto em sucesso quanto em erro.
 */
export function createActionGuard(): ActionGuard {
  let locked = false;

  return {
    isLocked: () => locked,
    async run<T>(fn: () => Promise<T> | T): Promise<ActionGuardRunResult<T>> {
      if (locked) {
        return { executed: false };
      }
      locked = true;
      try {
        const value = await fn();
        return { executed: true, value };
      } finally {
        locked = false;
      }
    },
  };
}

export interface UseAsyncActionReturn<Args extends unknown[], Result> {
  isPending: boolean;
  error: Error | null;
  status: AsyncViewState;
  execute: (...args: Args) => Promise<ActionGuardRunResult<Result>>;
  reset: () => void;
}

/**
 * Hook padronizado para ações assíncronas ou síncronas com proteção contra reentrância.
 * Não simula confirmação de servidor nem insere atrasos artificiais.
 */
export function useAsyncAction<Args extends unknown[], Result>(
  fn: (...args: Args) => Promise<Result> | Result
): UseAsyncActionReturn<Args, Result> {
  const guardRef = useRef<ActionGuard | null>(null);
  const fnRef = useRef(fn);

  useEffect(() => {
    fnRef.current = fn;
  }, [fn]);

  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [status, setStatus] = useState<AsyncViewState>('idle');

  const execute = useCallback(async (...args: Args): Promise<ActionGuardRunResult<Result>> => {
    if (!guardRef.current) {
      guardRef.current = createActionGuard();
    }
    const guard = guardRef.current;
    if (guard.isLocked()) {
      return { executed: false };
    }

    setIsPending(true);
    setError(null);
    setStatus('loading');

    try {
      const result = await guard.run(() => fnRef.current(...args));
      if (result.executed) {
        setStatus('success');
      }
      return result;
    } catch (err) {
      const normalized = err instanceof Error ? err : new Error(String(err));
      setError(normalized);
      setStatus('error');
      throw normalized;
    } finally {
      setIsPending(false);
    }
  }, []);

  const reset = useCallback(() => {
    setError(null);
    setStatus('idle');
  }, []);

  return { isPending, error, status, execute, reset };
}
