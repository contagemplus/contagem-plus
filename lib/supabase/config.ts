export interface SupabasePublicConfig {
  url: string;
  anonKey: string;
}

export interface SupabaseServiceRoleConfig {
  url: string;
  serviceRoleKey: string;
}

function isValidSupabaseUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:') return true;
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function isSupabaseBackendEnabled(): boolean {
  if (process.env.NEXT_PUBLIC_DATA_BACKEND !== 'supabase') {
    return false;
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || '';
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || '';
  return Boolean(url && anonKey && isValidSupabaseUrl(url));
}

export function getSupabasePublicConfig(): SupabasePublicConfig {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || '';
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || '';
  if (!url || !isValidSupabaseUrl(url) || !anonKey) {
    throw new Error('Configuração pública do Supabase ausente ou inválida.');
  }
  return { url, anonKey };
}

export function getSupabaseServiceRoleConfig(): SupabaseServiceRoleConfig {
  if (typeof window !== 'undefined') {
    throw new Error('SUPABASE_SERVICE_ROLE_KEY não pode ser acessada no navegador.');
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || '';
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || '';
  if (!url || !isValidSupabaseUrl(url) || !serviceRoleKey) {
    throw new Error('Configuração privilegiada do Supabase ausente ou inválida no servidor.');
  }
  return { url, serviceRoleKey };
}

export function getSupabaseOriginForCsp(): string | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || '';
  if (!url || !isValidSupabaseUrl(url)) return null;
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}
