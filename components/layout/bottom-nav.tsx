"use client";
import React from 'react';
import { MaterialSymbol } from '@/components/design-system';
import { useAuth } from '@/components/auth-provider';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { useLayoutControls } from './layout-context';
import { navigationForRole } from './navigation-items';

function BottomNavComponent() {
  const { user } = useAuth();
  const pathname = usePathname();
  const { isFocusMode, showBottomNavInFocus, keyboardOffset, requestNavigation } = useLayoutControls();

  if (!user) return null;

  const area = user.role === 'estaca' ? '/estaca' : '/unidade';
  if (!pathname?.startsWith(area)) return null;
  const links = navigationForRole(user.role);

  return (
    <nav 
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
              onClick={(e) => {
                if (!requestNavigation(link.href)) {
                  e.preventDefault();
                }
              }}
              className={cn(
                "flex flex-col items-center justify-center w-full min-h-[44px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg",
                isActive ? "text-primary-hover" : "text-outline hover:text-on-surface"
              )}
            >
              <div className={cn(
                "flex items-center justify-center transition-colors w-14 h-7 rounded-full mb-0.5",
                isActive ? "bg-primary-container text-primary-hover" : "bg-transparent text-outline"
              )}>
                <MaterialSymbol name={link.icon} size={24} filled={isActive} />
              </div>
              <span className={cn(
                "text-[11px] sm:text-[12px] tracking-wide transition-colors leading-none mt-0.5",
                isActive ? "font-bold" : "font-medium"
              )}>{link.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export const BottomNav = React.memo(BottomNavComponent);
