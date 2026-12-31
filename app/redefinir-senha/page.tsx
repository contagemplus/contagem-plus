'use client';

import React, { Suspense, useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Input,
  MaterialSymbol,
  MatrixLoader,
  PrimaryButton,
  SecondaryButton,
  ShimmerText,
  StepTransition,
  toast,
} from '@/components/design-system';
import { LoginHeroPanel } from '@/components/auth/LoginHeroPanel';
import { useMobileKeyboardScroll } from '@/lib/hooks/useMobileKeyboardScroll';
import { MIN_PASSWORD_LENGTH, validatePasswordStrength } from '@/lib/security/password-policy';

type InvalidField = 'password' | 'confirmPassword' | null;
type RecoveryMode = 'token_hash' | 'implicit_hash' | 'session' | 'invalid';

function RedefinirSenhaContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [isLoading, setIsLoading] = useState(true);
  const [mode, setMode] = useState<RecoveryMode>('invalid');
  const [tokenHash, setTokenHash] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [refreshToken, setRefreshToken] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [formError, setFormError] = useState('');
  const [invalidField, setInvalidField] = useState<InvalidField>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  const passwordInputId = useId();
  const confirmPasswordInputId = useId();
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const confirmPasswordInputRef = useRef<HTMLInputElement>(null);

  const { containerStyle, handleFieldFocus, handleFieldBlur } = useMobileKeyboardScroll();

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.removeAttribute('data-theme');
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    const resolveRecoveryState = async () => {
      // 0. Detecta erro vindo de callback/hash do Supabase Auth e traduz para pt-BR
      const qError = searchParams.get('error') || searchParams.get('error_code');
      const qErrorDesc = searchParams.get('error_description');
      const hashParams =
        typeof window !== 'undefined' && window.location.hash
          ? new URLSearchParams(window.location.hash.replace(/^#/, ''))
          : null;
      const hError = hashParams?.get('error') || hashParams?.get('error_code');
      const hErrorDesc = hashParams?.get('error_description');

      if (qError || qErrorDesc || hError || hErrorDesc) {
        if (typeof window !== 'undefined' && window.location.hash) {
          window.history.replaceState(null, '', window.location.pathname + window.location.search);
        }
        if (!cancelled) {
          setErrorMessage(
            'Este link de recuperação é inválido ou expirou. Solicite um novo e-mail em "Esqueceu a senha?" ou peça um novo link à Presidência da Estaca.'
          );
          setMode('invalid');
          setIsLoading(false);
        }
        return;
      }

      // 1. Link de primeira parte com ?token_hash=...&type=recovery (imune a bots de prévia do WhatsApp)
      const qTokenHash = searchParams.get('token_hash')?.trim() || '';
      const qType = searchParams.get('type')?.trim() || 'recovery';
      if (qTokenHash && qType === 'recovery') {
        if (!cancelled) {
          setTokenHash(qTokenHash);
          setMode('token_hash');
          setIsLoading(false);
        }
        return;
      }

      // 2. Fallback para link implícito com #access_token=...&refresh_token=...&type=recovery
      if (hashParams) {
        const hAccess = hashParams.get('access_token')?.trim() || '';
        const hRefresh = hashParams.get('refresh_token')?.trim() || '';
        const hType = hashParams.get('type')?.trim() || '';
        if (hAccess && hRefresh && (!hType || hType === 'recovery')) {
          // Remove os tokens da barra de endereço imediatamente
          window.history.replaceState(null, '', window.location.pathname + window.location.search);
          if (!cancelled) {
            setAccessToken(hAccess);
            setRefreshToken(hRefresh);
            setMode('implicit_hash');
            setIsLoading(false);
          }
          return;
        }
      }

      // 3. Sessão de recuperação já trocada por /auth/callback?code=...&next=/redefinir-senha
      try {
        const res = await fetch('/api/auth/me', { cache: 'no-store' });
        if (res.ok && !cancelled) {
          setMode('session');
          setIsLoading(false);
          return;
        }
      } catch {
        // Sem sessão válida
      }

      if (!cancelled) {
        setErrorMessage(
          'Link de recuperação inválido ou expirado. Solicite um novo e-mail em "Esqueceu a senha?" ou peça um novo link à Presidência da Estaca.'
        );
        setMode('invalid');
        setIsLoading(false);
      }
    };

    void resolveRecoveryState();
    return () => {
      cancelled = true;
    };
  }, [searchParams]);

  const failValidation = (field: InvalidField, message: string) => {
    setFormError(message);
    setInvalidField(field);
    if (field === 'password') passwordInputRef.current?.focus();
    if (field === 'confirmPassword') confirmPasswordInputRef.current?.focus();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setInvalidField(null);

    const trimmedPassword = password.trim();
    const trimmedConfirm = confirmPassword.trim();

    if (!trimmedPassword) {
      failValidation('password', 'Por favor, digite sua nova senha.');
      return;
    }

    const pwdCheck = validatePasswordStrength(trimmedPassword);
    if (!pwdCheck.ok) {
      failValidation('password', pwdCheck.error);
      return;
    }

    if (trimmedPassword !== trimmedConfirm) {
      failValidation('confirmPassword', 'As senhas digitadas não coincidem.');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload: Record<string, string> = {
        password: trimmedPassword,
        confirmPassword: trimmedConfirm,
      };
      if (mode === 'token_hash' && tokenHash) {
        payload.tokenHash = tokenHash;
      } else if (mode === 'implicit_hash' && accessToken && refreshToken) {
        payload.accessToken = accessToken;
        payload.refreshToken = refreshToken;
      }

      const res = await fetch('/api/auth/recovery/update-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        recoverySessionActive?: boolean;
      };

      if (!res.ok) {
        if (data.recoverySessionActive) {
          // O token descartável já estabeleceu sessão autenticada de recuperação:
          // alterna para 'session' e limpa a query para que a próxima tentativa não reenvie o token já usado.
          setMode('session');
          setTokenHash('');
          setAccessToken('');
          setRefreshToken('');
          if (typeof window !== 'undefined' && (window.location.search || window.location.hash)) {
            window.history.replaceState(null, '', window.location.pathname);
          }
        }
        setFormError(data.error || 'Não foi possível redefinir a senha. Solicite um novo link.');
        setIsSubmitting(false);
        return;
      }

      setIsSuccess(true);
      toast.success('Senha redefinida com sucesso!');
    } catch {
      setFormError('Falha de conexão ao salvar sua nova senha. Tente novamente.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const stepKey = isLoading ? 'loading' : isSuccess ? 'success' : mode === 'invalid' ? 'error' : 'form';

  const trimmedPasswordCheck = password.trim();
  const hasMinLength = trimmedPasswordCheck.length >= MIN_PASSWORD_LENGTH;
  const passwordCharClasses =
    (/[a-z]/.test(trimmedPasswordCheck) ? 1 : 0) +
    (/[A-Z]/.test(trimmedPasswordCheck) ? 1 : 0) +
    (/[0-9]/.test(trimmedPasswordCheck) ? 1 : 0) +
    (/[^a-zA-Z0-9]/.test(trimmedPasswordCheck) ? 1 : 0);
  const hasEnoughClasses = passwordCharClasses >= 3;
  const passwordsMatch =
    trimmedPasswordCheck.length > 0 && trimmedPasswordCheck === confirmPassword.trim();

  return (
    <main
      data-theme="app"
      className="min-h-[100dvh] w-full bg-surface flex flex-col lg:flex-row"
    >
      <LoginHeroPanel
        badge="Nova Senha"
        headline="Defina uma nova senha segura."
        subtitle="Use uma senha forte que você ainda não utilize em outros serviços."
      />

      <section
        style={containerStyle}
        className="relative z-10 flex-1 bg-surface rounded-t-[28px] -mt-7 px-5 pt-7 pb-8 sm:px-8 sm:pt-9 shadow-[0_-10px_30px_rgba(7,25,26,0.22)] lg:mt-0 lg:rounded-none lg:shadow-none lg:flex lg:items-center lg:justify-center lg:px-12 lg:py-12 transition-[padding] duration-200"
      >
        <div className="w-full max-w-[400px] mx-auto">
          <StepTransition stepKey={stepKey} direction="forward">
            {isLoading ? (
              <div className="py-12 flex flex-col items-center gap-3 text-center">
                <MatrixLoader />
                <ShimmerText className="text-sm font-semibold text-on-surface-variant">
                  Validando link de recuperação...
                </ShimmerText>
              </div>
            ) : isSuccess ? (
              <div className="space-y-5">
                <div className="w-12 h-12 rounded-full bg-success-container text-on-success-container flex items-center justify-center">
                  <MaterialSymbol name="check_circle" size={26} />
                </div>
                <div className="space-y-1.5">
                  <h1 className="text-2xl font-bold text-on-surface tracking-tight">
                    Senha atualizada!
                  </h1>
                  <p className="text-sm text-on-surface-variant leading-relaxed">
                    Sua nova senha foi salva com sucesso. Entre novamente com seu usuário e a nova senha.
                  </p>
                </div>
                <PrimaryButton
                  type="button"
                  onClick={() => router.push('/login')}
                  className="w-full h-12 rounded-xl text-base font-semibold"
                >
                  Ir para o login
                </PrimaryButton>
              </div>
            ) : mode === 'invalid' ? (
              <div className="space-y-5">
                <div className="w-12 h-12 rounded-full bg-error-container text-on-error-container flex items-center justify-center">
                  <MaterialSymbol name="link_off" size={26} />
                </div>
                <div className="space-y-1.5">
                  <h1 className="text-2xl font-bold text-on-surface tracking-tight">
                    Link expirado ou inválido
                  </h1>
                  <p className="text-sm text-on-surface-variant leading-relaxed">
                    {errorMessage}
                  </p>
                </div>
                <div className="flex flex-col gap-2.5">
                  <Link href="/esqueci-senha" className="w-full">
                    <PrimaryButton type="button" className="w-full h-12 rounded-xl text-base font-semibold">
                      Solicitar novo link por e-mail
                    </PrimaryButton>
                  </Link>
                  <Link href="/login" className="w-full">
                    <SecondaryButton type="button" className="w-full min-h-[44px] rounded-xl text-sm font-semibold">
                      Voltar para o login
                    </SecondaryButton>
                  </Link>
                </div>
              </div>
            ) : (
              <div>
                <h1 className="text-2xl sm:text-[26px] font-bold text-on-surface tracking-tight leading-tight">
                  Criar nova senha
                </h1>
                <p className="text-sm text-on-surface-variant mt-1.5 mb-6 leading-relaxed">
                  Escolha uma senha forte (mínimo de 10 caracteres, combinando letras, números ou símbolos).
                </p>

                <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
                  {formError && (
                    <div
                      role="alert"
                      aria-live="polite"
                      className="p-3.5 bg-error-container border border-error-border text-on-error-container rounded-xl text-sm font-medium flex items-center gap-2.5"
                    >
                      <MaterialSymbol name="error" size={20} className="shrink-0" />
                      <span className="flex-1 leading-snug">{formError}</span>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label htmlFor={passwordInputId} className="block text-sm font-semibold text-on-surface">
                      Nova senha
                    </label>
                    <Input
                      ref={passwordInputRef}
                      id={passwordInputId}
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      enterKeyHint="next"
                      value={password}
                      aria-invalid={invalidField === 'password' || undefined}
                      placeholder="Digite a nova senha"
                      onFocus={handleFieldFocus}
                      onBlur={handleFieldBlur}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (formError) setFormError('');
                        if (invalidField === 'password') setInvalidField(null);
                      }}
                      className="h-12 text-base rounded-xl bg-surface-container-low/45 focus:bg-surface pr-12"
                      iconLeft={<MaterialSymbol name="lock" filled={true} size={20} className="text-on-surface-variant" />}
                      iconRight={
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Ocultar nova senha' : 'Ver nova senha'}
                          className="min-w-[44px] min-h-[44px] flex items-center justify-center text-on-surface-variant hover:text-on-surface rounded-lg cursor-pointer"
                        >
                          <MaterialSymbol name={showPassword ? 'visibility_off' : 'visibility'} size={20} />
                        </button>
                      }
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor={confirmPasswordInputId} className="block text-sm font-semibold text-on-surface">
                      Confirmar nova senha
                    </label>
                    <Input
                      ref={confirmPasswordInputRef}
                      id={confirmPasswordInputId}
                      type={showConfirmPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      enterKeyHint="done"
                      value={confirmPassword}
                      aria-invalid={invalidField === 'confirmPassword' || undefined}
                      placeholder="Repita a nova senha"
                      onFocus={handleFieldFocus}
                      onBlur={handleFieldBlur}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        if (formError) setFormError('');
                        if (invalidField === 'confirmPassword') setInvalidField(null);
                      }}
                      className="h-12 text-base rounded-xl bg-surface-container-low/45 focus:bg-surface pr-12"
                      iconLeft={<MaterialSymbol name="lock" filled={true} size={20} className="text-on-surface-variant" />}
                      iconRight={
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword((prev) => !prev)}
                          aria-label={showConfirmPassword ? 'Ocultar confirmação' : 'Ver confirmação'}
                          className="min-w-[44px] min-h-[44px] flex items-center justify-center text-on-surface-variant hover:text-on-surface rounded-lg cursor-pointer"
                        >
                          <MaterialSymbol name={showConfirmPassword ? 'visibility_off' : 'visibility'} size={20} />
                        </button>
                      }
                    />
                  </div>

                  <ul
                    aria-label="Requisitos da nova senha"
                    className="rounded-xl bg-surface-container-low/70 border border-outline-variant/30 p-3 space-y-1.5 text-xs"
                  >
                    <li
                      className={`flex items-center gap-2 ${
                        hasMinLength ? 'text-on-success-container font-semibold' : 'text-on-surface-variant'
                      }`}
                    >
                      <MaterialSymbol
                        name={hasMinLength ? 'check_circle' : 'radio_button_unchecked'}
                        size={16}
                        className="shrink-0"
                      />
                      <span>Pelo menos {MIN_PASSWORD_LENGTH} caracteres</span>
                    </li>
                    <li
                      className={`flex items-center gap-2 ${
                        hasEnoughClasses ? 'text-on-success-container font-semibold' : 'text-on-surface-variant'
                      }`}
                    >
                      <MaterialSymbol
                        name={hasEnoughClasses ? 'check_circle' : 'radio_button_unchecked'}
                        size={16}
                        className="shrink-0"
                      />
                      <span>Combine 3 tipos (maiúscula, minúscula, número ou símbolo)</span>
                    </li>
                    <li
                      className={`flex items-center gap-2 ${
                        passwordsMatch ? 'text-on-success-container font-semibold' : 'text-on-surface-variant'
                      }`}
                    >
                      <MaterialSymbol
                        name={passwordsMatch ? 'check_circle' : 'radio_button_unchecked'}
                        size={16}
                        className="shrink-0"
                      />
                      <span>As duas senhas coincidem</span>
                    </li>
                  </ul>

                  <PrimaryButton
                    type="submit"
                    isLoading={isSubmitting}
                    className="w-full h-12 rounded-xl text-base font-semibold"
                  >
                    Salvar nova senha
                  </PrimaryButton>
                </form>

                <div className="pt-5 mt-5 border-t border-outline-variant/20">
                  <Link
                    href="/login"
                    className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1.5 min-h-[44px]"
                  >
                    <MaterialSymbol name="arrow_back" size={16} />
                    <span>Voltar para o login</span>
                  </Link>
                </div>
              </div>
            )}
          </StepTransition>
        </div>
      </section>
    </main>
  );
}

export default function RedefinirSenhaRootPage() {
  return (
    <Suspense
      fallback={
        <main data-theme="app" className="min-h-[100dvh] w-full bg-surface flex items-center justify-center p-6">
          <div className="flex flex-col items-center gap-3">
            <MatrixLoader />
            <ShimmerText className="text-sm font-semibold text-on-surface-variant">
              Carregando recuperação de senha...
            </ShimmerText>
          </div>
        </main>
      }
    >
      <RedefinirSenhaContent />
    </Suspense>
  );
}
