import type { SupabaseClient } from '@supabase/supabase-js';
import { isSupabaseBackendEnabled } from '@/lib/supabase/config';
import { createLocalRepositories } from './local-repository';
import { createSupabaseRepositories } from './supabase-repository';
import type { DataRepositories } from './types';

export * from './types';
export * from './mappers';
export { createLocalRepositories } from './local-repository';
export { createSupabaseRepositories } from './supabase-repository';

export function getRepositories(options?: {
  backend?: 'local' | 'supabase';
  supabaseClient?: SupabaseClient;
}): DataRepositories {
  const mode =
    options?.backend ?? (isSupabaseBackendEnabled() ? 'supabase' : 'local');

  if (mode === 'supabase' && options?.supabaseClient) {
    return createSupabaseRepositories(options.supabaseClient);
  }

  return createLocalRepositories();
}
