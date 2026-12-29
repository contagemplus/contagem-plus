'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

const AUTH_ROUTE_PREFIXES = ['/login', '/esqueci-senha', '/convite', '/redefinir-senha'] as const;

export const AUTH_THEME_COLOR = '#07191A';
export const APP_THEME_COLOR = '#FFFFFF';

export function resolveThemeColorForPath(pathname: string | null): string {
  if (!pathname) return APP_THEME_COLOR;
  const isAuthRoute = AUTH_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  return isAuthRoute ? AUTH_THEME_COLOR : APP_THEME_COLOR;
}

export function DynamicThemeColor() {
  const pathname = usePathname();

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const color = resolveThemeColorForPath(pathname);
    let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'theme-color');
      document.head.appendChild(meta);
    }
    meta.setAttribute('content', color);
  }, [pathname]);

  return null;
}
