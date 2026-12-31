'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import { useAuth } from '@/components/auth-provider';
import { db } from '@/lib/storage';
import { Input, PrimaryButton, SecondaryButton, MaterialSymbol, UnitIcon, StepTransition } from '@/components/design-system';
import { verifyUserPassword } from '@/lib/services/account-management';
import {
  canAccessAllStakeUnits,
  getHomePathForUser,
  getUserResponsibleUnitIds,
} from '@/lib/services/account-permissions';
import {
  extractUnitIdFromPath,
  resolveSafePostLoginPath,
} from '@/lib/utils/post-login-redirect';
import { setMemoryStakeUser } from '@/lib/services/access-switching';
import {
  getUserAccessSwitchInfo,
  switchActiveUnit,
} from '@/lib/services/access-switching';
import { useMobileKeyboardScroll } from '@/lib/hooks/useMobileKeyboardScroll';
import { useDbSubscribe } from '@/lib/hooks/useDbSubscribe';
import { LoginHeroPanel } from '@/components/auth/LoginHeroPanel';
import { isSupabaseBackendEnabled } from '@/lib/supabase/config';
import { hydrateLocalStoreFromSupabase } from '@/lib/supabase/client-hydrator';
import { initSupabaseRemoteSyncBridge } from '@/lib/supabase/remote-sync-bridge';
import { User } from '@/lib/types';

type InvalidField = 'username' | 'password' | 'confidentiality' | 'totp' | null;

function navigateTo(path: string) {
  if (typeof window !== 'undefined') {
    window.location.assign(path);
  }
}

export default function Login() {
  const { user, isLoading, login, logout, setSessionUser } = useAuth();
  const dbTick = useDbSubscribe();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [isConfidentialityAccepted, setIsConfidentialityAccepted] = useState(false);
  const supabaseMode = isSupabaseBackendEnabled();
  const [error, setError] = useState('');
  const [invalidField, setInvalidField] = useState<InvalidField>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const justLoggedInRef = useRef(false);

  const usernameInputRef = useRef<HTMLInputElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const confidentialityRef = useRef<HTMLInputElement>(null);

  // Controle de etapa: credenciais, verificação MFA TOTP ou escolha de base (Estaca vs Unidade)
  const [step, setStep] = useState<'credentials' | 'mfa_totp' | 'select_base'>('credentials');
  const [mfaFactorId, setMfaFactorId] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [authenticatedStakeUser, setAuthenticatedStakeUser] = useState<User | null>(null);
  const [isSelecaoMode, setIsSelecaoMode] = useState(false);

  const { containerStyle, handleFieldFocus, handleFieldBlur } = useMobileKeyboardScroll();

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.removeAttribute('data-theme');
    }

    try {
      localStorage.removeItem('contagem_last_login_unit');
    } catch {
      // Ignora erro de localStorage
    }

    // Se acessado diretamente via ?selecao=1 do menu da liderança
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('selecao') === '1') {
        const currentRaw = localStorage.getItem('auth_user') || sessionStorage.getItem('auth_user');
        const stakeRaw =
          localStorage.getItem('contagem_stake_user') ||
          sessionStorage.getItem('contagem_stake_user');
        let candidate: User | null = null;
        if (stakeRaw) {
          try {
            const parsedStake = JSON.parse(stakeRaw) as User;
            if (parsedStake?.role === 'estaca') candidate = parsedStake;
          } catch {
            // Ignora JSON inválido em contagem_stake_user
          }
        } else if (currentRaw) {
          try {
            const u = JSON.parse(currentRaw) as User;
            if (u?.role === 'estaca') candidate = u;
          } catch {
            // Ignora JSON inválido em auth_user
          }
        }
        if (candidate) {
          setAuthenticatedStakeUser(candidate);
          setIsSelecaoMode(true);
          setStep('select_base');
          if (isSupabaseBackendEnabled() && candidate.stakeId) {
            void hydrateLocalStoreFromSupabase({
              userId: candidate.id,
              username: candidate.username,
              role: candidate.role,
              stakeId: candidate.stakeId,
              unitId: candidate.unitId ?? null,
            }).then((res) => {
              if (res.ok && candidate?.stakeId) {
                initSupabaseRemoteSyncBridge({
                  userId: candidate.id,
                  stakeId: candidate.stakeId,
                });
              }
            });
          }
        }
      }
    }
  }, []);

  // Mantém o usuário conectado por padrão ao abrir o aplicativo/login,
  // exceto quando está escolhendo explicitamente a base via ?selecao=1 ou logo após logar na Estaca.
  useEffect(() => {
    if (isLoading || !user || justLoggedInRef.current || step !== 'credentials') return;
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('selecao') === '1') return;
      const safeNext = resolveSafePostLoginPath(params.get('next'), user);
      if (safeNext) {
        window.location.replace(safeNext);
      } else {
        window.location.replace(getHomePathForUser(user));
      }
    }
  }, [isLoading, user, step]);

  const redirectAfterSuccessfulLogin = (sessionUser: User, isStakeLeaderFlag: boolean): boolean => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    const safeNext = resolveSafePostLoginPath(params.get('next'), sessionUser);
    if (!safeNext) return false;

    if (sessionUser.role === 'unidade' || !isStakeLeaderFlag) {
      navigateTo(safeNext);
      return true;
    }

    if (safeNext.startsWith('/estaca/')) {
      navigateTo(safeNext);
      return true;
    }

    // Líder da Estaca acessando deep link de unidade (ex.: Frequência Retroativa)
    const targetUnitId = extractUnitIdFromPath(safeNext);
    if (targetUnitId) {
      const canAccess =
        canAccessAllStakeUnits(sessionUser, sessionUser.stakeId) ||
        getUserResponsibleUnitIds(sessionUser, sessionUser.stakeId).includes(targetUnitId);
      if (canAccess) {
        const storage = rememberMe ? localStorage : sessionStorage;
        const other = rememberMe ? sessionStorage : localStorage;
        const visitingUser: User = {
          id: sessionUser.id,
          username: sessionUser.username,
          role: 'unidade',
          stakeId: sessionUser.stakeId,
          unitId: targetUnitId,
        };
        other.removeItem('contagem_stake_user');
        other.removeItem('auth_user');
        storage.setItem('contagem_stake_user', JSON.stringify(sessionUser));
        storage.setItem('auth_user', JSON.stringify(visitingUser));
        setMemoryStakeUser(sessionUser);
        setSessionUser?.(visitingUser);
        navigateTo(safeNext);
        return true;
      }
    }

    return false;
  };

  const failValidation = (field: InvalidField, message: string) => {
    setError(message);
    setInvalidField(field);
    if (field === 'username') {
      usernameInputRef.current?.focus();
    } else if (field === 'password') {
      passwordInputRef.current?.focus();
    } else if (field === 'confidentiality') {
      confidentialityRef.current?.focus();
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInvalidField(null);

    const targetUsername = username.trim().replace(/^@+/, '');
    const targetPassword = password.trim();

    if (!targetUsername) {
      failValidation('username', 'Por favor, informe seu usuário.');
      return;
    }

    if (!targetPassword) {
      failValidation('password', 'Por favor, digite a senha.');
      return;
    }

    if (!supabaseMode) {
      const targetAccount = db.getUserAccountByUsername(targetUsername);
      if (targetAccount && targetAccount.status === 'inactive') {
        failValidation(
          'username',
          'Esta conta foi desativada pela liderança da Estaca. Entre em contato com a administração para reativar seu acesso.'
        );
        return;
      }

      if (!verifyUserPassword(targetUsername, targetPassword)) {
        failValidation('password', 'Senha incorreta. Verifique suas credenciais.');
        return;
      }
    }

    if (!isConfidentialityAccepted) {
      failValidation(
        'confidentiality',
        'É necessário confirmar a ciência sobre a confidencialidade dos dados para continuar.'
      );
      return;
    }

    setIsSubmitting(true);
    justLoggedInRef.current = true;
    try {
      if (supabaseMode) {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: targetUsername,
            password: targetPassword,
            rememberMe,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
          mfaRequired?: boolean;
          factorId?: string;
          user?: User & {
            email?: string | null;
            accessMode?: 'geral' | 'restrito';
            unitAccessScope?: 'full' | 'missionary_coordination' | null;
            unitFullAccess?: boolean;
          };
        };
        if (!res.ok) {
          justLoggedInRef.current = false;
          failValidation('password', data.error || 'Credenciais inválidas.');
          setIsSubmitting(false);
          return;
        }
        if (data.mfaRequired && data.factorId) {
          setMfaFactorId(data.factorId);
          setTotpCode('');
          setError('');
          setInvalidField(null);
          setStep('mfa_totp');
          setIsSubmitting(false);
          return;
        }
        if (!data.user) {
          justLoggedInRef.current = false;
          failValidation('password', data.error || 'Credenciais inválidas.');
          setIsSubmitting(false);
          return;
        }
        const hydration = await hydrateLocalStoreFromSupabase(
          {
            userId: data.user.id,
            username: data.user.username,
            email: data.user.email,
            role: data.user.role,
            stakeId: data.user.stakeId || '',
            unitId: data.user.unitId ?? null,
            accessMode: data.user.accessMode,
            unitAccessScope: data.user.unitAccessScope,
            unitFullAccess: data.user.unitFullAccess,
          },
          { force: true }
        );
        if (!hydration.ok) {
          justLoggedInRef.current = false;
          failValidation(
            'password',
            hydration.error || 'Não foi possível carregar os dados da estaca. Tente novamente.'
          );
          setIsSubmitting(false);
          return;
        }
        const sessionUser: User = {
          id: data.user.id,
          username: data.user.username,
          role: data.user.role,
          stakeId: data.user.stakeId,
          unitId: data.user.unitId,
        };
        if (typeof window !== 'undefined') {
          localStorage.removeItem('contagem_stake_user');
          sessionStorage.removeItem('contagem_stake_user');
          const targetStorage = rememberMe ? localStorage : sessionStorage;
          const otherStorage = rememberMe ? sessionStorage : localStorage;
          otherStorage.removeItem('auth_user');
          targetStorage.setItem('auth_user', JSON.stringify(sessionUser));
        }
        if (sessionUser.stakeId) {
          initSupabaseRemoteSyncBridge({
            userId: sessionUser.id,
            stakeId: sessionUser.stakeId,
          });
        }
        setSessionUser?.(sessionUser);
        if (redirectAfterSuccessfulLogin(sessionUser, sessionUser.role === 'estaca')) {
          setIsSubmitting(false);
          return;
        }
        if (sessionUser.role === 'estaca') {
          setAuthenticatedStakeUser(sessionUser);
          setStep('select_base');
          setIsSubmitting(false);
        } else {
          navigateTo(getHomePathForUser(sessionUser));
        }
        return;
      }

      const success = login(targetUsername);
      if (success) {
        const loggedUser = db.getUser(targetUsername);
        const userAccount = db.getUserAccountByUsername(targetUsername);
        if (typeof window !== 'undefined') {
          if (loggedUser) {
            const targetStorage = rememberMe ? localStorage : sessionStorage;
            const otherStorage = rememberMe ? sessionStorage : localStorage;
            otherStorage.removeItem('auth_user');
            targetStorage.setItem('auth_user', JSON.stringify(loggedUser));
            void fetch('/api/auth/login', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                userId: loggedUser.id,
                username: loggedUser.username,
                role: loggedUser.role,
                stakeId: loggedUser.stakeId || 'estaca-contagem',
                unitId: loggedUser.unitId || null,
                accessMode: userAccount?.permissions?.accessMode || (loggedUser.role === 'estaca' ? 'geral' : 'restrito'),
                unitAccessScope: userAccount?.permissions?.unitAccessScope || (loggedUser.role === 'unidade' ? 'full' : null),
                status: userAccount?.status || 'active',
                rememberMe,
              }),
            }).catch(() => {});
          }
        }
        const isStakeLeader =
          loggedUser?.role === 'estaca' ||
          userAccount?.accessArea === 'estaca' ||
          targetUsername.toLowerCase() === 'estaca';

        if (loggedUser && redirectAfterSuccessfulLogin(loggedUser, isStakeLeader)) {
          setIsSubmitting(false);
          return;
        }
        if (isStakeLeader && loggedUser) {
          setAuthenticatedStakeUser(loggedUser);
          setStep('select_base');
          setIsSubmitting(false);
        } else {
          navigateTo(getHomePathForUser(loggedUser || null));
        }
      } else {
        justLoggedInRef.current = false;
        failValidation('username', 'Usuário não encontrado. Digite sua unidade ou estaca.');
        setIsSubmitting(false);
      }
    } catch (err) {
      console.error('Erro no login:', err);
      justLoggedInRef.current = false;
      setError('Ocorreu um erro ao entrar. Tente novamente.');
      setIsSubmitting(false);
    }
  };

  const handleVerifyTotp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInvalidField(null);

    const cleanCode = totpCode.replace(/\D/g, '');
    if (!mfaFactorId || cleanCode.length !== 6) {
      setError('Digite o código de 6 dígitos exibido no aplicativo autenticador.');
      setInvalidField('totp');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/auth/mfa/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          factorId: mfaFactorId,
          code: cleanCode,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        user?: User & {
          email?: string | null;
          accessMode?: 'geral' | 'restrito';
          unitAccessScope?: 'full' | 'missionary_coordination' | null;
          unitFullAccess?: boolean;
        };
      };
      if (!res.ok || !data.user) {
        setError(data.error || 'Código inválido ou expirado. Tente novamente.');
        setInvalidField('totp');
        setIsSubmitting(false);
        return;
      }

      const hydration = await hydrateLocalStoreFromSupabase(
        {
          userId: data.user.id,
          username: data.user.username,
          email: data.user.email,
          role: data.user.role,
          stakeId: data.user.stakeId || '',
          unitId: data.user.unitId ?? null,
          accessMode: data.user.accessMode,
          unitAccessScope: data.user.unitAccessScope,
          unitFullAccess: data.user.unitFullAccess,
        },
        { force: true }
      );
      if (!hydration.ok) {
        setError(hydration.error || 'Não foi possível carregar os dados da estaca. Tente novamente.');
        setIsSubmitting(false);
        return;
      }

      const sessionUser: User = {
        id: data.user.id,
        username: data.user.username,
        role: data.user.role,
        stakeId: data.user.stakeId,
        unitId: data.user.unitId,
      };
      if (typeof window !== 'undefined') {
        localStorage.removeItem('contagem_stake_user');
        sessionStorage.removeItem('contagem_stake_user');
        const targetStorage = rememberMe ? localStorage : sessionStorage;
        const otherStorage = rememberMe ? sessionStorage : localStorage;
        otherStorage.removeItem('auth_user');
        targetStorage.setItem('auth_user', JSON.stringify(sessionUser));
      }
      if (sessionUser.stakeId) {
        initSupabaseRemoteSyncBridge({
          userId: sessionUser.id,
          stakeId: sessionUser.stakeId,
        });
      }
      setSessionUser?.(sessionUser);
      setMfaFactorId(null);
      setTotpCode('');
      if (redirectAfterSuccessfulLogin(sessionUser, sessionUser.role === 'estaca')) {
        setIsSubmitting(false);
        return;
      }
      if (sessionUser.role === 'estaca') {
        setAuthenticatedStakeUser(sessionUser);
        setStep('select_base');
        setIsSubmitting(false);
      } else {
        navigateTo(getHomePathForUser(sessionUser));
      }
    } catch {
      setError('Não foi possível validar o código agora. Tente novamente.');
      setIsSubmitting(false);
    }
  };

  const handleCancelMfa = async () => {
    setIsSubmitting(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignora erro de rede ao cancelar MFA
    } finally {
      justLoggedInRef.current = false;
      setMfaFactorId(null);
      setTotpCode('');
      setError('');
      setInvalidField(null);
      setStep('credentials');
      setIsSubmitting(false);
    }
  };

  const switchInfo = useMemo(() => {
    void dbTick;
    return getUserAccessSwitchInfo(authenticatedStakeUser);
  }, [authenticatedStakeUser, dbTick]);

  const activeStakeName = useMemo(() => {
    void dbTick;
    return (
      (authenticatedStakeUser?.stakeId ? db.getStake(authenticatedStakeUser.stakeId)?.name : undefined) ||
      'Estaca Contagem'
    );
  }, [authenticatedStakeUser?.stakeId, dbTick]);

  const availableUnits = useMemo(() => {
    void dbTick;
    if (switchInfo.isHighCouncil && !switchInfo.isPresidency) {
      return switchInfo.responsibleUnits;
    }
    return switchInfo.responsibleUnits.length > 0
      ? switchInfo.responsibleUnits
      : db
          .getUnits()
          .filter(
            (u) =>
              u.active !== false &&
              (!authenticatedStakeUser?.stakeId || u.stakeId === authenticatedStakeUser.stakeId)
          );
  }, [switchInfo, authenticatedStakeUser?.stakeId, dbTick]);

  return (
    <main
      data-theme="app"
      className="min-h-[100dvh] w-full bg-surface flex flex-col lg:flex-row"
    >
      <LoginHeroPanel />

      {/* ========================================================================= */}
      {/* FOLHA BRANCA (MOBILE) / COLUNA DIREITA (DESKTOP)                          */}
      {/* ========================================================================= */}
      <section
        style={containerStyle}
        className="relative z-10 flex-1 bg-surface rounded-t-[28px] -mt-7 px-5 pt-7 pb-8 sm:px-8 sm:pt-9 shadow-[0_-10px_30px_rgba(7,25,26,0.22)] lg:mt-0 lg:rounded-none lg:shadow-none lg:flex lg:items-center lg:justify-center lg:px-12 lg:py-12 transition-[padding] duration-200"
      >
        <div className="w-full max-w-[400px] mx-auto">
          <StepTransition
            stepKey={step}
            direction={step === 'select_base' ? 'forward' : 'backward'}
          >
            {step === 'credentials' ? (
              <div>
                <h1 className="text-2xl sm:text-[28px] font-bold text-on-surface tracking-tight leading-tight">
                  Bem-vindo de volta
                </h1>
                <p className="text-sm text-on-surface-variant mt-1.5 mb-6 leading-relaxed">
                  Entre com suas credenciais para acessar o Contagem+.
                </p>

                <form onSubmit={handleLogin} noValidate className="space-y-4">
                  {error && (
                    <div
                      id="login-error-alert"
                      role="alert"
                      aria-live="polite"
                      className="p-3.5 bg-error-container border border-error-border text-on-error-container rounded-xl text-sm font-medium flex items-center gap-2.5 t-route-enter"
                    >
                      <MaterialSymbol name="error" size={20} className="text-on-error-container shrink-0" />
                      <span className="flex-1 leading-snug">{error}</span>
                    </div>
                  )}

                  {/* Campo Usuário */}
                  <div className="space-y-1.5">
                    <label className="block text-sm font-semibold text-on-surface" htmlFor="username">
                      Usuário
                    </label>
                    <Input
                      ref={usernameInputRef}
                      id="username"
                      name="username"
                      type="text"
                      autoComplete="username"
                      autoCorrect="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      enterKeyHint="next"
                      required
                      aria-invalid={invalidField === 'username' || undefined}
                      aria-describedby={error && invalidField === 'username' ? 'login-error-alert' : undefined}
                      placeholder="Digite seu usuário"
                      value={username}
                      onFocus={handleFieldFocus}
                      onBlur={handleFieldBlur}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.nativeEvent.isComposing && !password.trim()) {
                          e.preventDefault();
                          passwordInputRef.current?.focus();
                        }
                      }}
                      onChange={(e) => {
                        setUsername(e.target.value);
                        if (error) setError('');
                        if (invalidField === 'username') setInvalidField(null);
                      }}
                      iconLeft={
                        <MaterialSymbol name="person" size={20} className="text-on-surface-variant" />
                      }
                      className="h-12 text-base rounded-xl bg-surface-container-low/45 focus:bg-surface scroll-mt-24"
                    />
                  </div>

                  {/* Campo Senha com link Esqueceu a senha? alinhado à direita */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="block text-sm font-semibold text-on-surface" htmlFor="password">
                        Senha
                      </label>
                      <Link
                        href="/esqueci-senha"
                        id="link-esqueci-senha"
                        className="text-xs font-semibold text-primary hover:underline inline-flex items-center min-h-[44px] px-1 -mr-1 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        Esqueceu a senha?
                      </Link>
                    </div>
                    <Input
                      ref={passwordInputRef}
                      id="password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      enterKeyHint="done"
                      required
                      aria-invalid={invalidField === 'password' || undefined}
                      aria-describedby={error && invalidField === 'password' ? 'login-error-alert' : undefined}
                      placeholder="Sua senha"
                      value={password}
                      onFocus={handleFieldFocus}
                      onBlur={handleFieldBlur}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (error) setError('');
                        if (invalidField === 'password') setInvalidField(null);
                      }}
                      className="h-12 text-base rounded-xl bg-surface-container-low/45 focus:bg-surface scroll-mt-24 pr-12"
                      iconLeft={
                        <MaterialSymbol name="lock" filled={true} size={20} className="text-on-surface-variant" />
                      }
                      iconRight={
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          aria-pressed={showPassword}
                          className="min-w-[44px] min-h-[44px] text-on-surface-variant hover:text-on-surface transition-colors flex items-center justify-center rounded-lg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                          title={showPassword ? 'Ocultar senha' : 'Ver senha'}
                          aria-label={showPassword ? 'Ocultar senha' : 'Ver senha'}
                        >
                          <MaterialSymbol name={showPassword ? 'visibility_off' : 'visibility'} size={20} />
                        </button>
                      }
                    />
                    {!supabaseMode && (
                      <p className="text-xs text-on-surface-variant pt-0.5">
                        Senha padrão: <strong className="text-primary font-mono font-semibold">1234</strong>
                      </p>
                    )}
                  </div>

                  {/* Opção Permanecer conectado */}
                  <label
                    htmlFor="remember-me"
                    className="flex items-center gap-3 px-3 py-2 min-h-[44px] rounded-xl border border-outline-variant/40 bg-surface-container-low/25 hover:bg-surface-container-low/55 transition-colors cursor-pointer select-none"
                  >
                    <input
                      type="checkbox"
                      id="remember-me"
                      name="rememberMe"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="w-4 h-4 rounded border-outline-variant text-primary focus:ring-primary/20 accent-primary cursor-pointer shrink-0"
                    />
                    <span className="text-xs text-on-surface-variant leading-relaxed font-medium">
                      Permanecer conectado neste dispositivo
                    </span>
                  </label>

                  {/* Checkbox de ciência de confidencialidade */}
                  <label
                    htmlFor="confidentiality"
                    className={`flex items-center gap-3 p-3 min-h-[44px] rounded-xl border transition-colors cursor-pointer select-none ${
                      invalidField === 'confidentiality'
                        ? 'border-error bg-error-container/30'
                        : 'border-outline-variant/50 bg-surface-container-low/35 hover:bg-surface-container-low/65'
                    }`}
                  >
                    <input
                      ref={confidentialityRef}
                      type="checkbox"
                      id="confidentiality"
                      name="confidentiality"
                      checked={isConfidentialityAccepted}
                      aria-invalid={invalidField === 'confidentiality' || undefined}
                      onChange={(e) => {
                        setIsConfidentialityAccepted(e.target.checked);
                        if (error) setError('');
                        if (invalidField === 'confidentiality') setInvalidField(null);
                      }}
                      className="w-4 h-4 rounded border-outline-variant text-primary focus:ring-primary/20 accent-primary cursor-pointer shrink-0"
                    />
                    <span className="text-xs text-on-surface-variant leading-relaxed font-normal">
                      Estou ciente que este aplicativo não é oficial e que os dados não devem ser compartilhados.
                    </span>
                  </label>

                  <PrimaryButton
                    type="submit"
                    isLoading={isSubmitting}
                    className="w-full h-12 rounded-xl text-base font-semibold shadow-md shadow-primary/20 flex items-center justify-center gap-2 mt-1 cursor-pointer"
                  >
                    <span>Entrar</span>
                    {!isSubmitting && <MaterialSymbol name="arrow_forward" size={18} />}
                  </PrimaryButton>
                </form>

                <p className="text-xs text-on-surface-variant text-center pt-5">
                  Acesso restrito à liderança da Estaca Contagem.
                </p>
              </div>
            ) : step === 'mfa_totp' ? (
              <div>
                <div className="w-12 h-12 rounded-full bg-info-container text-on-info-container flex items-center justify-center mb-4">
                  <MaterialSymbol name="verified_user" size={24} />
                </div>
                <h1 className="text-2xl sm:text-[26px] font-bold text-on-surface tracking-tight leading-tight">
                  Verificação em 2 fatores
                </h1>
                <p className="text-sm text-on-surface-variant mt-1.5 mb-6 leading-relaxed">
                  Abra seu aplicativo autenticador e digite o código de 6 dígitos para concluir o acesso.
                </p>

                <form onSubmit={handleVerifyTotp} noValidate className="space-y-4">
                  {error && (
                    <div
                      id="mfa-error-alert"
                      role="alert"
                      aria-live="polite"
                      className="p-3.5 bg-error-container border border-error-border text-on-error-container rounded-xl text-sm font-medium flex items-center gap-2.5"
                    >
                      <MaterialSymbol name="error" size={20} className="text-on-error-container shrink-0" />
                      <span className="flex-1 leading-snug">{error}</span>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label className="block text-sm font-semibold text-on-surface" htmlFor="totp-code">
                      Código de verificação
                    </label>
                    <Input
                      id="totp-code"
                      name="totpCode"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      placeholder="000000"
                      value={totpCode}
                      aria-invalid={invalidField === 'totp' || undefined}
                      aria-describedby={error && invalidField === 'totp' ? 'mfa-error-alert' : undefined}
                      onFocus={handleFieldFocus}
                      onBlur={handleFieldBlur}
                      onChange={(e) => {
                        setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                        if (error) setError('');
                        if (invalidField === 'totp') setInvalidField(null);
                      }}
                      className="h-12 text-center text-xl font-bold tracking-[0.35em] tabular-nums rounded-xl bg-surface-container-low/45 focus:bg-surface"
                    />
                  </div>

                  <PrimaryButton
                    type="submit"
                    isLoading={isSubmitting}
                    disabled={totpCode.length !== 6}
                    className="w-full h-12 rounded-xl text-base font-semibold"
                  >
                    Verificar e entrar
                  </PrimaryButton>

                  <SecondaryButton
                    type="button"
                    onClick={() => void handleCancelMfa()}
                    disabled={isSubmitting}
                    className="w-full min-h-[44px] rounded-xl text-sm font-semibold"
                  >
                    Voltar para login
                  </SecondaryButton>
                </form>
              </div>
            ) : (
              <div>
                <h1 className="text-2xl sm:text-[28px] font-bold text-on-surface tracking-tight leading-tight" id="title-escolha-base">
                  Escolha a base para acessar
                </h1>
                <p className="text-sm text-on-surface-variant mt-1.5 mb-5 leading-relaxed">
                  Selecione se deseja acessar como Estaca ou em uma unidade específica.
                </p>

                <div className="space-y-3">
                  {/* Opção 1: Base Estaca Contagem */}
                  <button
                    type="button"
                    onClick={() => {
                      if (authenticatedStakeUser) {
                        localStorage.removeItem('contagem_stake_user');
                        sessionStorage.removeItem('contagem_stake_user');
                        if (setSessionUser) {
                          setSessionUser(authenticatedStakeUser);
                        } else {
                          localStorage.setItem('auth_user', JSON.stringify(authenticatedStakeUser));
                        }
                      }
                      navigateTo('/estaca/inicio');
                    }}
                    className="w-full text-left p-3.5 sm:p-4 min-h-[56px] rounded-2xl border border-primary/40 bg-primary/5 hover:bg-primary/10 hover:border-primary transition-[background-color,border-color,box-shadow] cursor-pointer flex items-center justify-between group shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    id="card-base-estaca"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-full bg-primary text-on-primary flex items-center justify-center shrink-0 shadow-sm">
                        <MaterialSymbol name="admin_panel_settings" size={24} />
                      </div>
                      <div>
                        <h2 className="font-bold text-on-surface text-base group-hover:text-primary transition-colors leading-snug">
                          {activeStakeName}
                        </h2>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 text-primary text-sm font-semibold">
                      <span className="hidden sm:inline">Acessar</span>
                      <MaterialSymbol name="arrow_forward" size={18} className="group-hover:translate-x-0.5 transition-transform" />
                    </div>
                  </button>

                  <div className="pt-2 flex items-center justify-between">
                    <span className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                      Unidades Disponíveis ({availableUnits.length})
                    </span>
                  </div>

                  {/* Lista de Unidades */}
                  <div className="space-y-2 max-h-[290px] overflow-y-auto pr-1">
                    {availableUnits.map((unit) => (
                      <button
                        type="button"
                        key={unit.id}
                        onClick={() => {
                          switchActiveUnit(unit.id);
                        }}
                        className="w-full text-left p-3 min-h-[52px] rounded-xl border border-outline-variant/30 hover:border-primary/50 hover:bg-surface-container-low transition-[background-color,border-color,box-shadow] cursor-pointer flex items-center justify-between group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        id={`card-unit-${unit.id}`}
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
                            <UnitIcon size={20} />
                          </div>
                          <div>
                            <h3 className="font-semibold text-on-surface text-sm group-hover:text-primary transition-colors leading-tight">
                              {unit.name}
                            </h3>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 text-primary text-sm font-semibold">
                          <span className="text-xs hidden sm:inline">Acessar</span>
                          <MaterialSymbol name="arrow_forward" size={16} className="group-hover:translate-x-0.5 transition-transform" />
                        </div>
                      </button>
                    ))}
                  </div>

                  <div className="pt-3 border-t border-outline-variant/20">
                    <button
                      type="button"
                      onClick={() => {
                        if (isSelecaoMode) {
                          navigateTo('/estaca/inicio');
                        } else {
                          justLoggedInRef.current = false;
                          logout();
                          setAuthenticatedStakeUser(null);
                          setIsSelecaoMode(false);
                          setStep('credentials');
                        }
                      }}
                      className="text-xs font-semibold text-primary hover:text-primary-hover flex items-center gap-1.5 transition-colors min-h-[44px] cursor-pointer"
                      id="btn-voltar-selecao-base"
                    >
                      <MaterialSymbol name="arrow_back" size={16} />
                      <span>{isSelecaoMode ? 'Voltar para a Estaca' : 'Voltar para o login'}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </StepTransition>

          <div className="pt-6 text-center">
            <p className="text-xs text-on-surface-variant">
              © 2026 Contagem+ • Aplicativo não oficial
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
