"use client";

import React, { createContext, useContext, useState, useEffect, useRef, useCallback, useMemo } from 'react';

type NavigationGuard = (href: string) => boolean;

type LayoutContextType = {
  isFocusMode: boolean;
  setFocusMode: (v: boolean) => void;
  showBottomNavInFocus: boolean;
  setShowBottomNavInFocus: (v: boolean) => void;
  keyboardOffset: number;
  registerNavigationGuard: (guard: NavigationGuard) => void;
  unregisterNavigationGuard: () => void;
  requestNavigation: (href: string) => boolean;
};

const LayoutContext = createContext<LayoutContextType>({
  isFocusMode: false,
  setFocusMode: () => {},
  showBottomNavInFocus: false,
  setShowBottomNavInFocus: () => {},
  keyboardOffset: 0,
  registerNavigationGuard: () => {},
  unregisterNavigationGuard: () => {},
  requestNavigation: () => true,
});

export const LayoutProvider = ({ children }: { children: React.ReactNode }) => {
  const [isFocusMode, setIsFocusModeState] = useState(false);
  const [showBottomNavInFocus, setShowBottomNavInFocusState] = useState(false);
  const [keyboardOffset, setKeyboardOffset] = useState(0);

  const guardRef = useRef<NavigationGuard | null>(null);

  const setFocusMode = useCallback((v: boolean) => {
    setIsFocusModeState(v);
  }, []);

  const setShowBottomNavInFocus = useCallback((v: boolean) => {
    setShowBottomNavInFocusState(v);
  }, []);

  const registerNavigationGuard = useCallback((guard: NavigationGuard) => {
    guardRef.current = guard;
  }, []);

  const unregisterNavigationGuard = useCallback(() => {
    guardRef.current = null;
  }, []);

  const requestNavigation = useCallback((href: string) => {
    if (guardRef.current) {
      return guardRef.current(href);
    }
    return true;
  }, []);

  useEffect(() => {
    // 1. Virtual Keyboard API
    if (typeof navigator !== 'undefined' && 'virtualKeyboard' in navigator) {
      // @ts-ignore
      navigator.virtualKeyboard.overlaysContent = true;
    }

    // 2. Fallback logic for viewport resize with requestAnimationFrame
    let baseHeight = window.innerHeight;
    let rAFId: number | null = null;

    const handleResize = () => {
      if (rAFId !== null) {
        cancelAnimationFrame(rAFId);
      }
      rAFId = requestAnimationFrame(() => {
        const activeElement = document.activeElement;
        const isInputFocused = activeElement && (
          activeElement.tagName === 'INPUT' || 
          activeElement.tagName === 'TEXTAREA' || 
          (activeElement as HTMLElement).isContentEditable
        );

        const currentHeight = window.visualViewport ? window.visualViewport.height : window.innerHeight;

        // Update base height if no input is focused or current height is larger
        if (!isInputFocused || currentHeight > baseHeight) {
          baseHeight = Math.max(window.innerHeight, currentHeight);
        }

        const diff = baseHeight - currentHeight;

        if (diff > 150) {
          if (isInputFocused) {
            setKeyboardOffset(diff);
          }
        } else {
          setKeyboardOffset(0);
        }
      });
    };

    window.addEventListener('resize', handleResize);
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', handleResize);
    }

    handleResize();

    return () => {
      if (rAFId !== null) {
        cancelAnimationFrame(rAFId);
      }
      window.removeEventListener('resize', handleResize);
      if (window.visualViewport) {
        window.visualViewport.removeEventListener('resize', handleResize);
      }
    };
  }, []);

  const value = useMemo<LayoutContextType>(() => ({
    isFocusMode,
    setFocusMode,
    showBottomNavInFocus,
    setShowBottomNavInFocus,
    keyboardOffset,
    registerNavigationGuard,
    unregisterNavigationGuard,
    requestNavigation,
  }), [
    isFocusMode,
    setFocusMode,
    showBottomNavInFocus,
    setShowBottomNavInFocus,
    keyboardOffset,
    registerNavigationGuard,
    unregisterNavigationGuard,
    requestNavigation,
  ]);

  return (
    <LayoutContext.Provider value={value}>
      {children}
    </LayoutContext.Provider>
  );
};

export const useLayoutControls = () => useContext(LayoutContext);
