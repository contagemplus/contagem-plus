"use client";

import React, { useState, useRef, useEffect } from 'react';
import { MaterialSymbol, IconButton, UnitIcon } from '@/components/design-system';
import { useAuth } from '@/components/auth-provider';
import { db } from '@/lib/storage';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { useLayoutControls } from './layout-context';
import { navigationForRole } from './navigation-items';
import { resolveStakeScope } from '@/lib/services/stake-scope';
import {
  getUserAccessSwitchInfo,
  switchActiveUnit,
  switchActiveToStake,
} from '@/lib/services/access-switching';
import { AnimatePresence, motion } from 'motion/react';

function TopBarComponent() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsMenuOpen(false);
      }
    }
    if (isMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isMenuOpen]);
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const { isFocusMode } = useLayoutControls();

  if (!user || isFocusMode) return null;

  const unitName = user.role === 'unidade'
    ? (user.unitId ? db.getUnit(user.unitId)?.name : undefined) || 'Unidade'
    : resolveStakeScope(user)?.stake.name || 'Estaca';

  const links = navigationForRole(user.role);
  const switchInfo = getUserAccessSwitchInfo(user);

  return (
    <header className="relative z-30 shrink-0 w-full bg-surface/95 backdrop-blur-md border-b border-outline-variant/30">
      <div className="flex py-1.5 px-4 items-center justify-between relative min-h-[52px]">
        <Link href="/" className="flex-col flex items-start leading-none rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary shrink-0 z-10">
          <span className="text-lg font-extrabold text-primary tracking-tight">Contagem+</span>
          <span className="text-sm font-semibold text-on-surface-variant truncate max-w-[130px] sm:max-w-[200px]">{unitName}</span>
        </Link>
        
        {/* Desktop & Tablet Navigation */}
        <nav className="hidden md:flex items-center gap-1.5 lg:gap-2 absolute left-1/2 -translate-x-1/2">
          {links.map((link) => {
            const isActive = pathname?.startsWith(link.href) ?? false;
            
            return (
              <Link
                key={link.href}
                href={link.href}
                prefetch={true}
                className={cn(
                  "flex items-center gap-2 px-3.5 py-1.5 rounded-full transition-all text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                  isActive 
                    ? "bg-primary-container text-primary-hover font-bold shadow-xs" 
                    : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container font-medium"
                )}
              >
                <MaterialSymbol 
                  name={link.icon} 
                  size={19} 
                  filled={isActive} 
                  className={cn("transition-colors", isActive ? "text-primary-hover" : "text-on-surface-variant")} 
                />
                <span className={cn("transition-colors", isActive ? "text-primary-hover" : "text-on-surface-variant")}>
                  {link.label}
                </span>
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <div className="relative" ref={menuRef}>
            <IconButton 
              icon="more_vert"
              onClick={() => setIsMenuOpen(!isMenuOpen)}
              aria-label="Abrir menu"
              variant="ghost"
            />
            
            <AnimatePresence>
              {isMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.95, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: 10 }}
                  transition={{ duration: 0.15, ease: "easeOut" }}
                  className="absolute right-0 top-full mt-1 w-64 sm:w-72 bg-surface-container-low rounded-xl shadow-floating overflow-hidden z-[55] flex flex-col py-2"
                >
                  {user?.role === 'unidade' && (
                    <Link 
                      href="/unidade/perfil"
                      onClick={() => setIsMenuOpen(false)}
                      className="flex items-center gap-3 px-4 py-3 text-on-surface hover:bg-surface-container transition-colors focus-visible:outline-none focus-visible:bg-surface-container w-full text-left"
                    >
                      <UnitIcon size={22} className="text-primary" />
                      <span className="text-sm font-medium">Perfil da Unidade</span>
                    </Link>
                  )}
                  
                  {/* Botão de Trocar para Outra Unidade / Seleção de Acesso */}
                  {switchInfo.canSwitch && (
                    <>
                      {switchInfo.isDirectSwitch ? (
                        <button
                          onClick={() => {
                            setIsMenuOpen(false);
                            if (switchInfo.directActionType === 'to_stake') {
                              switchActiveToStake();
                            } else if (switchInfo.singleUnitId) {
                              switchActiveUnit(switchInfo.singleUnitId);
                            }
                          }}
                          className="flex items-center gap-3 px-4 py-3 text-on-surface hover:bg-surface-container transition-colors focus-visible:outline-none focus-visible:bg-surface-container w-full text-left"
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
                          onClick={() => setIsMenuOpen(false)}
                          className="flex items-center gap-3 px-4 py-3 text-on-surface hover:bg-surface-container transition-colors focus-visible:outline-none focus-visible:bg-surface-container w-full text-left"
                          id="btn-menu-switch-unit"
                        >
                          <MaterialSymbol name="swap_horiz" size={22} className="text-primary" />
                          <span className="text-sm font-medium">{switchInfo.buttonLabel}</span>
                        </Link>
                      )}

                      {/* Opção para voltar para a Estaca se for líder de estaca visitando unidade com múltiplas unidades */}
                      {!switchInfo.isDirectSwitch && switchInfo.isVisitingUnit && (
                        <button
                          onClick={() => {
                            setIsMenuOpen(false);
                            switchActiveToStake();
                          }}
                          className="flex items-center gap-3 px-4 py-3 text-on-surface hover:bg-surface-container transition-colors focus-visible:outline-none focus-visible:bg-surface-container w-full text-left"
                          id="btn-menu-back-to-stake"
                        >
                          <MaterialSymbol name="admin_panel_settings" size={22} className="text-primary" />
                          <span className="text-sm font-medium">Estaca Contagem</span>
                        </button>
                      )}
                    </>
                  )}

                  <button 
                    onClick={() => setIsMenuOpen(false)}
                    className="flex items-center gap-3 px-4 py-3 text-on-surface hover:bg-surface-container transition-colors focus-visible:outline-none focus-visible:bg-surface-container w-full text-left"
                  >
                    <MaterialSymbol name="dark_mode" size={22} className="text-primary" filled={true} />
                    <span className="text-sm font-medium">Modo Escuro</span>
                  </button>

                  <div className="h-px bg-outline-variant/30 my-1 mx-4" />

                  <button 
                    onClick={() => {
                      setIsMenuOpen(false);
                      logout();
                    }}
                    className="flex items-center gap-3 px-4 py-3 text-on-surface hover:bg-surface-container transition-colors focus-visible:outline-none focus-visible:bg-surface-container w-full text-left"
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
