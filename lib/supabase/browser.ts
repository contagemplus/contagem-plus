'use client';

import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabasePublicConfig } from './config';

let cachedBrowserClient: SupabaseClient | null = null;

export function createSupabaseBrowserClient(): SupabaseClient {
  if (cachedBrowserClient) return cachedBrowserClient;
  const { url, anonKey } = getSupabasePublicConfig();
  cachedBrowserClient = createBrowserClient(url, anonKey);
  return cachedBrowserClient;
}
