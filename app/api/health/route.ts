import { NextRequest, NextResponse } from 'next/server';
import { checkRateLimit, getClientIp } from '@/lib/server/conference-forms-security';
import { isSupabaseBackendEnabled } from '@/lib/supabase/config';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };

/**
 * Health check leve da aplicação sem ping artificial ao banco de dados.
 * Respeita integralmente a política de pausa automática de 7 dias do Supabase Free ($0).
 */
export async function GET(request: NextRequest) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`health:${ip}`, 60, 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, error: 'Muitas consultas em sequência.' },
      { status: 429, headers: { ...NO_STORE_HEADERS, 'Retry-After': String(limit.retryAfterSec) } }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      service: 'contagem-plus',
      backend: isSupabaseBackendEnabled() ? 'supabase' : 'local',
      region: process.env.VERCEL_REGION || 'local',
      timestamp: new Date().toISOString(),
    },
    { headers: NO_STORE_HEADERS }
  );
}
