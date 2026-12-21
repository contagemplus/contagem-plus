"use client";

import React, { useState, useRef, useEffect } from 'react';
import { MaterialSymbol, IconButton, UnitIcon, useSlidingIndicator } from '@/components/design-system';
import { useAuth } from '@/components/auth-provider';
import { db } from '@/lib/storage';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { useLayoutControls } from './layout-context';
import { navigationForUser } from './navigation-items';
import { useDbSubscribe } from '@/lib/hooks/useDbSubscribe';
import { resolveStakeScope } from '@/lib/services/stake-scope';
import {
  getUserAccessSwitchInfo,
  switchActiveUnit,
  switchActiveToStake,
} from '@/lib/services/access-switching';
import { isMissionaryCoordinationOnlyUser } from '@/lib/services/account-permissions';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { transitions } from '@/lib/design-system/motion';

function TopBarComponent() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [navMounted, setNavMounted] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    setNavMounted(true);
  }, []);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsMenuOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsMenuOpen(false);
      }
    }
    if (isMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMenuOpen]);
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const dbTick = useDbSubscribe();
  const { isFocusMode } = useLayoutControls();

  const links = user ? navigationForUser(user) : [];
  const activeNavHref = links.find((l) => pathname?.startsWith(l.href))?.href ?? null;
  const navPillRef = useSlidingIndicator(activeNavHref, navRef);

  const isMissionaryOnly = isMissionaryCoordinationOnlyUser(user, user?.stakeId);
  const isMemberHistoryPath = Boolean(
    pathname?.includes('/membros/') && pathname?.includes('/historico')
  );
  if (!user || isFocusMode || (isMissionaryOnly && isMemberHistoryPath)) return null;

  void dbTick;
  const unitName = user.role === 'unidade'
    ? (user.unitId ? db.getUnit(user.unitId)?.name : undefined) || 'Unidade'
    : resolveStakeScope(user)?.stake.name || 'Estaca';

  const switchInfo = getUserAccessSwitchInfo(user);

  return (
    <header className="relative z-30 shrink-0 w-full bg-surface/95 backdrop-blur-md border-b border-outline-variant/30 pt-[env(safe-area-inset-top)]">
      <div className="flex py-1.5 px-4 items-center justify-between relative min-h-[52px]">
        <Link
          href={isMissionaryOnly ? '/unidade/membros/missao' : '/'}
          className="flex-col flex items-start leading-none rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary shrink-0 z-10"
        >
          <span className="text-lg font-extrabold text-primary tracking-tight">Contagem+</span>
          <span className="text-sm font-semibold text-on-surface-variant truncate max-w-[130px] sm:max-w-[200px]">{unitName}</span>
        </Link>
        
        {/* Desktop & Tablet Navigation com indicador deslizante (16-tabs-sliding) */}
        {links.length > 0 && (
          <nav
            ref={navRef}
            aria-label="Navegação principal"
            className="hidden md:flex items-center gap-1.5 lg:gap-2 absolute left-1/2 -translate-x-1/2"
          >
            <span
              ref={navPillRef}
              aria-hidden="true"
              className={cn(
                "t-tabs-pill pointer-events-none absolute top-0 left-0 z-0 rounded-full bg-primary-container",
                !navMounted && "opacity-0"
              )}
            />
            {links.map((link) => {
              const isActive = pathname?.startsWith(link.href) ?? false;
              
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  prefetch={true}
                  data-tab-active={isActive ? 'true' : 'false'}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    "relative z-10 flex items-center gap-2 px-3.5 py-1.5 min-h-[38px] rounded-full transition-colors text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                    isActive
                      ? cn("text-on-primary-container font-bold", !navMounted && "bg-primary-container")
                      : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low/70 font-medium"
                  )}
                >
                  <MaterialSymbol
                    name={link.icon}
                    size={19}
                    filled={isActive}
                    className={cn("transition-colors", isActive ? "text-on-primary-container" : "text-on-surface-variant")}
                  />
                  <span className={cn("transition-colors", isActive ? "text-on-primary-container" : "text-on-surface-variant")}>
                    {link.label}
                  </span>
                </Link>
              );
            })}
          </nav>
        )}

        <div className="flex items-center gap-2">
          <div className="relative" ref={menuRef}>
            <IconButton 
              icon="more_vert"
              onClick={() => setIsMenuOpen(!isMenuOpen)}
              aria-label="Abrir menu"
              aria-expanded={isMenuOpen}
              variant="ghost"
            />
            
            <AnimatePresence>
              {isMenuOpen && (
                <motion.div
                  initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.97 }}
                  animate={{
                    opacity: 1,
                    scale: 1,
                    transition: prefersReducedMotion ? { duration: 0 } : transitions.dropdownEntry,
                  }}
                  exit={
                    prefersReducedMotion
                      ? { opacity: 0, transition: { duration: 0 } }
                      : { opacity: 0, scale: 0.99, transition: transitions.dropdownExit }
                  }
                  role="menu"
                  aria-label="Opções da conta"
                  style={{ transformOrigin: 'top right' }}
                  className="absolute right-0 top-full mt-1 w-64 sm:w-72 bg-surface-container-low rounded-xl shadow-floating border border-outline-variant/40 overflow-hidden z-[55] flex flex-col py-2"
                >
                  {user?.role === 'unidade' && (
                    <Link 
                      href="/unidade/perfil"
                      role="menuitem"
                      onClick={() => setIsMenuOpen(false)}
                      className="flex items-center gap-3 px-4 py-3 min-h-[44px] text-on-surface hover:bg-surface-container transition-colors focus-visible:outline-none focus-visible:bg-surface-container w-full text-left"
                    >
                      <UnitIcon size={22} className="text-primary" />
                      <span className="text-sm font-medium">Perfil da Unidade</span>
                    </Link>
                  )}
                  
                  {/* Botão de Trocar para Outra Unidade / Seleção de Acesso */}
                  {!isMissionaryOnly && switchInfo.canSwitch && (
                    <>
                      {switchInfo.isDirectSwitch ? (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setIsMenuOpen(false);
                            if (switchInfo.directActionType === 'to_stake') {
                              switchActiveToStake();
                            } else if (switchInfo.singleUnitId) {
                              switchActiveUnit(switchInfo.singleUnitId);
                            }
                          }}
                          className="flex items-center gap-3 px-4 py-3 min-h-[44px] text-on-surface hover:bg-surface-container transition-colors focus-visible:outline-none focus-visible:bg-surface-container w-full text-left"
                          id="btn-menu-switch-unit"
                        >
                          <MaterialSymbol
                            name={switchInfo.directActionType === 'to_stake' ? 'admin_panel_settings' : 'swap_horiz'}
                            size={22}
                            className="text-primary"
                          />
                          <span className="text-sm font-medium">{switchInfo.buttonLabel}</span>
                        </button>
                      ) : (
                        <Link
                          href={switchInfo.targetHref}
                          role="menuitem"
                          onClick={() => setIsMenuOpen(false)}
                          className="flex items-center gap-3 px-4 py-3 min-h-[44px] text-on-surface hover:bg-surface-container transition-colors focus-visible:outline-none focus-visible:bg-surface-container w-full text-left"
                          id="btn-menu-switch-unit"
                        >
                          <MaterialSymbol name="swap_horiz" size={22} className="text-primary" />
                          <span className="text-sm font-medium">{switchInfo.buttonLabel}</span>
                        </Link>
                      )}

                      {/* Opção para voltar para a Estaca se for líder de estaca visitando unidade com múltiplas unidades */}
                      {!switchInfo.isDirectSwitch && switchInfo.isVisitingUnit && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setIsMenuOpen(false);
                            switchActiveToStake();
                          }}
                          className="flex items-center gap-3 px-4 py-3 min-h-[44px] text-on-surface hover:bg-surface-container transition-colors focus-visible:outline-none focus-visible:bg-surface-container w-full text-left"
                          id="btn-menu-back-to-stake"
                        >
                          <MaterialSymbol name="admin_panel_settings" size={22} className="text-primary" />
                          <span className="text-sm font-medium">Estaca Contagem</span>
                        </button>
                      )}
                    </>
                  )}

                  {user?.role === 'estaca' && (
                    <Link
                      href="/estaca/notificacoes"
                      role="menuitem"
                      onClick={() => setIsMenuOpen(false)}
                      id="btn-menu-notificacoes"
                      className={cn(
                        "flex items-center gap-3 px-4 py-3 min-h-[44px] text-on-surface hover:bg-surface-container transition-colors focus-visible:outline-none focus-visible:bg-surface-container w-full text-left",
                        pathname === '/estaca/notificacoes' && "bg-primary-container/50 text-on-primary-container font-semibold"
                      )}
                    >
                      <MaterialSymbol
                        name="notifications"
                        size={22}
                        filled={pathname === '/estaca/notificacoes'}
                        className="text-primary shrink-0"
                      />
                      <span className="text-sm font-medium">Notificações</span>
                    </Link>
                  )}

                  {user?.role === 'unidade' && !isMissionaryOnly && (
                    <Link
                      href="/unidade/notificacoes"
                      role="menuitem"
                      onClick={() => setIsMenuOpen(false)}
                      id="btn-menu-notificacoes"
                      className={cn(
                        "flex items-center gap-3 px-4 py-3 min-h-[44px] text-on-surface hover:bg-surface-container transition-colors focus-visible:outline-none focus-visible:bg-surface-container w-full text-left",
                        pathname === '/unidade/notificacoes' && "bg-primary-container/50 text-on-primary-container font-semibold"
                      )}
                    >
                      <MaterialSymbol
                        name="notifications"
                        size={22}
                        filled={pathname === '/unidade/notificacoes'}
                        className="text-primary shrink-0"
                      />
                      <span className="text-sm font-medium">Notificações</span>
                    </Link>
                  )}

                  <div className="h-px bg-outline-variant/30 my-1 mx-4" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsMenuOpen(false);
                      logout();
                    }}
                    className="flex items-center gap-3 px-4 py-3 min-h-[44px] text-on-surface hover:bg-surface-container transition-colors focus-visible:outline-none focus-visible:bg-surface-container w-full text-left"
                  >
                    <MaterialSymbol name="logout" size={22} className="text-primary" />
                    <span className="text-sm font-medium">Sair</span>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </header>
  );
}
 
export const TopBar = React.memo(TopBarComponent);
