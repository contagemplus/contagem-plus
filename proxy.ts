import { createServerClient } from '@supabase/ssr';
import { NextRequest, NextResponse } from 'next/server';
import { getSupabasePublicConfig, isSupabaseBackendEnabled } from '@/lib/supabase/config';

const PRIVATE_NO_STORE = 'private, no-store';
const NO_INDEX_HEADER = 'noindex, nofollow, noarchive';

const PUBLIC_API_PREFIXES = [
  '/api/auth/login',
  '/api/auth/logout',
  '/api/auth/recovery/request',
  '/api/auth/recovery/update-password',
  '/api/auth/invites/accept',
  '/api/conference-forms/image/',
];

function isPublicConferenceTokenApi(pathname: string): boolean {
  if (!pathname.startsWith('/api/conference-forms/')) return false;
  const rest = pathname.slice('/api/conference-forms/'.length);
  if (!rest || rest === 'session' || rest === 'upload') return false;
  return true;
}

function isProtectedAppRoute(pathname: string): boolean {
  return (
    pathname === '/unidade' ||
    pathname.startsWith('/unidade/') ||
    pathname === '/estaca' ||
    pathname.startsWith('/estaca/')
  );
}

function isPublicApiRoute(request: NextRequest, pathname: string): boolean {
  if (PUBLIC_API_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(prefix))) {
    return true;
  }
  if (pathname === '/api/health' && request.method === 'GET') {
    return true;
  }
  if (pathname === '/api/notifications/push/subscribe' && request.method === 'GET') {
    return true;
  }
  if (isPublicConferenceTokenApi(pathname)) {
    return true;
  }
  return false;
}

export async function proxy(request: NextRequest) {
  if (!isSupabaseBackendEnabled()) {
    return NextResponse.next();
  }

  const { url, anonKey } = getSupabasePublicConfig();
  let response = NextResponse.next({
    request: { headers: request.headers },
  });

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({
          request: { headers: request.headers },
        });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;

  if (!user && isProtectedAppRoute(pathname)) {
    const loginUrl = new URL('/login', request.url);
    const nextTarget = `${pathname}${request.nextUrl.search}`;
    if (nextTarget.startsWith('/') && !nextTarget.startsWith('//')) {
      loginUrl.searchParams.set('next', nextTarget);
    }
    const redirectRes = NextResponse.redirect(loginUrl);
    redirectRes.headers.set('Cache-Control', PRIVATE_NO_STORE);
    redirectRes.headers.set('X-Robots-Tag', NO_INDEX_HEADER);
    return redirectRes;
  }

  if (!user && pathname.startsWith('/api/') && !isPublicApiRoute(request, pathname)) {
    return NextResponse.json(
      { error: 'Autenticação necessária.' },
      { status: 401, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': NO_INDEX_HEADER } }
    );
  }

  if (isProtectedAppRoute(pathname)) {
    response.headers.set('Cache-Control', PRIVATE_NO_STORE);
    response.headers.set('X-Robots-Tag', NO_INDEX_HEADER);
  }

  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon\\.svg|favicon\\.ico|icon-.*|apple-touch-icon\\.png|manifest\\.json|sw\\.js|sw-bootstrap\\.js|offline\\.html).*)',
  ],
};
