"use client";
import React from 'react';
import { MaterialSymbol } from '@/components/design-system';
import { useAuth } from '@/components/auth-provider';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { useLayoutControls } from './layout-context';
import { navigationForUser } from './navigation-items';
import { useDbSubscribe } from '@/lib/hooks/useDbSubscribe';

function BottomNavComponent() {
  const { user } = useAuth();
  const pathname = usePathname();
  const dbTick = useDbSubscribe();
  const { isFocusMode, showBottomNavInFocus, keyboardOffset, requestNavigation } = useLayoutControls();

  if (!user) return null;

  void dbTick;
  const area = user.role === 'estaca' ? '/estaca' : '/unidade';
  if (!pathname?.startsWith(area)) return null;
  const links = navigationForUser(user);
  if (links.length === 0) return null;

  return (
    <nav 
      aria-label="Navegação inferior"
      className={cn(
        "fixed left-0 right-0 bg-surface border-t border-outline-variant/30 pt-1 z-40 md:hidden transition-transform duration-300 ease-in-out",
        (!isFocusMode || showBottomNavInFocus) ? "translate-y-0" : "translate-y-full"
      )}
      style={{ 
        paddingBottom: 'max(env(safe-area-inset-bottom), 8px)',
        bottom: keyboardOffset > 0 ? `-${keyboardOffset}px` : '0px'
      }}
    >
      <div className="flex justify-around items-center px-2">
        {links.map((link) => {
          const isActive = pathname?.startsWith(link.href) ?? false;
          
          return (
            <Link
              key={link.href}
              href={link.href}
              prefetch={true}
              aria-current={isActive ? 'page' : undefined}
              onClick={(e) => {
                if (!requestNavigation(link.href)) {
                  e.preventDefault();
                }
              }}
              className={cn(
                "flex flex-col items-center justify-center w-full min-h-[48px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg",
                isActive ? "text-on-primary-container" : "text-on-surface-variant hover:text-on-surface"
              )}
            >
              <div className={cn(
                "flex items-center justify-center transition-colors w-14 h-7 rounded-full mb-0.5",
                isActive ? "bg-primary-container text-on-primary-container" : "bg-transparent text-on-surface-variant"
              )}>
                <MaterialSymbol name={link.icon} size={22} filled={isActive} />
              </div>
              <span className={cn(
                "text-[11px] sm:text-xs tracking-normal transition-colors leading-none mt-0.5",
                isActive ? "font-bold text-on-primary-container" : "font-medium text-on-surface-variant"
              )}>{link.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export const BottomNav = React.memo(BottomNavComponent);
