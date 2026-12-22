import { NextRequest, NextResponse } from 'next/server';
import { ADMIN_COOKIE_NAME } from '@/lib/server/conference-forms-security';
import { handleConferenceSessionPost } from '@/lib/server/auth-handlers';

export async function POST(request: NextRequest) {
  const response = await handleConferenceSessionPost(request);
  // Mantém explícito o atributo secure alinhado ao protocolo HTTPS em produção (POST e DELETE).
  const hasCookie = response.cookies.get(ADMIN_COOKIE_NAME);
  if (hasCookie) {
    response.cookies.set({
      ...hasCookie,
      httpOnly: true,
      sameSite: 'lax',
      path: '/api/conference-forms',
      secure: process.env.NODE_ENV === 'production' && request.nextUrl.protocol === 'https:',
      maxAge: 12 * 3600,
    });
  }
  return response;
}

export async function DELETE(request: NextRequest) {
  const response = NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  response.cookies.set({
    name: ADMIN_COOKIE_NAME,
    value: '',
    httpOnly: true,
    sameSite: 'lax',
    path: '/api/conference-forms',
    secure: process.env.NODE_ENV === 'production' && request.nextUrl.protocol === 'https:',
    maxAge: 0,
  });
  return response;
}
