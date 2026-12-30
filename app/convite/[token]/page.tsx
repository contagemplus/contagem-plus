'use client';

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  Input,
  MaterialSymbol,
  MatrixLoader,
  PrimaryButton,
  ShimmerText,
  StatusChip,
  StepTransition,
  toast,
} from '@/components/design-system';
import { useAuth } from '@/components/auth-provider';
import { LoginHeroPanel } from '@/components/auth/LoginHeroPanel';
import { useMobileKeyboardScroll } from '@/lib/hooks/useMobileKeyboardScroll';
import { db } from '@/lib/storage';
import { activateAccount, getInviteByToken } from '@/lib/services/account-management';
import { MIN_PASSWORD_LENGTH, validatePasswordStrength } from '@/lib/security/password-policy';
import { isSupabaseBackendEnabled } from '@/lib/supabase/config';
import { UnitAccessScope, UserAccount, UserInvite } from '@/lib/types';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type InvalidField = 'email' | 'password' | 'confirmPassword' | null;

export default function AtivacaoContaPage() {
  const params = useParams();
  const router = useRouter();
  const token = typeof params.token === 'string' ? params.token : '';
  const { logout } = useAuth();

  const [isLoading, setIsLoading] = useState(true);
  const [inviteData, setInviteData] = useState<{
    invite: UserInvite;
    account: UserAccount;
  } | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [isNotFoundError, setIsNotFoundError] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [formError, setFormError] = useState('');
  const [invalidField, setInvalidField] = useState<InvalidField>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  const emailInputId = useId();
  const passwordInputId = useId();
  const confirmPasswordInputId = useId();

  const emailInputRef = useRef<HTMLInputElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const confirmPasswordInputRef = useRef<HTMLInputElement>(null);

  const { containerStyle, handleFieldFocus, handleFieldBlur } = useMobileKeyboardScroll();

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.removeAttribute('data-theme');
    }
  }, []);

  useEffect(() => {
    if (!token) {
      setErrorMessage('Token de convite não fornecido.');
      setIsNotFoundError(true);
      setIsLoading(false);
      return;
    }

    if (isSupabaseBackendEnabled()) {
      let active = true;
      fetch(`/api/auth/invites/accept?token=${encodeURIComponent(token)}`, {
        cache: 'no-store',
      })
        .then(async (res) => {
          const data = (await res.json().catch(() => ({}))) as {
            error?: string;
            invite?: {
              id: string;
              status: UserInvite['status'];
              expiresAt: string;
              createdAt: string;
            };
            account?: {
              username: string;
              memberName: string;
              callingTitle: string;
              accessArea: 'estaca' | 'unidade';
              unitName: string | null;
              status: 'pending' | 'active' | 'inactive';
              unitAccessScope?: UnitAccessScope | null;
              highCouncilDetails?: {
                responsibleUnitName?: string;
                assignmentType: 'unidade' | 'quorum_elderes';
                responsibilities: string[];
              } | null;
            };
          };
          if (!active) return;
          if (!res.ok || !data.invite || !data.account) {
            setErrorMessage(data.error || 'Convite não encontrado ou inválido.');
            setIsNotFoundError(res.status === 404);
            return;
          }
          if (data.account.status === 'inactive') {
            setErrorMessage('Esta conta está desativada pela liderança da Estaca.');
            setIsNotFoundError(false);
          } else if (data.invite.status === 'Utilizado') {
            setErrorMessage('Este convite já foi utilizado e sua conta já se encontra ativa.');
            setIsNotFoundError(false);
          } else if (data.invite.status === 'Expirado') {
            setErrorMessage(
              'Este convite expirou (o prazo máximo de 2 horas foi excedido). Solicite um novo convite à liderança da Estaca.'
            );
            setIsNotFoundError(false);
          } else if (data.invite.status === 'Cancelado') {
            setErrorMessage('Este convite foi cancelado ou substituído pela liderança da Estaca.');
            setIsNotFoundError(false);
          } else {
            setInviteData({
              invite: {
                id: data.invite.id,
                accountId: '',
                username: data.account.username,
                memberName: data.account.memberName,
                token,
                createdAt: data.invite.createdAt,
                expiresAt: data.invite.expiresAt,
                status: data.invite.status,
              },
              account: {
                id: '',
                memberId: '',
                memberName: data.account.memberName,
                memberUnitId: '',
                memberUnitName: data.account.unitName || '',
                username: data.account.username,
                accessArea: data.account.accessArea,
                callingTitle: data.account.callingTitle,
                stakeId: '',
                status: data.account.status,
                ...(data.account.unitAccessScope
                  ? {
                      permissions: {
                        accessMode: 'restrito' as const,
                        modules: { conselho: {}, gestao: {} },
                        unitFullAccess: data.account.unitAccessScope === 'full',
                        unitAccessScope: data.account.unitAccessScope,
                      },
                    }
                  : {}),
                ...(data.account.highCouncilDetails
                  ? {
                      highCouncilDetails: {
                        responsibleUnitId: '',
                        responsibleUnitName: data.account.highCouncilDetails.responsibleUnitName || '',
                        assignmentType: data.account.highCouncilDetails.assignmentType,
                        responsibleCounselorTitle: '',
                        responsibleCounselorName: '',
                        responsibilities: data.account.highCouncilDetails.responsibilities || [],
                        isAuditor: false,
                      },
                    }
                  : {}),
                createdAt: data.invite.createdAt,
                updatedAt: data.invite.createdAt,
              },
            });
            setIsNotFoundError(false);
          }
        })
        .catch(() => {
          if (!active) return;
          setErrorMessage('Ocorreu um erro ao validar o convite.');
          setIsNotFoundError(false);
        })
        .finally(() => {
          if (active) setIsLoading(false);
        });
      return () => {
        active = false;
      };
    }

    try {
      const result = getInviteByToken(token);
      if (!result) {
        setErrorMessage('Convite não encontrado ou inválido.');
        setIsNotFoundError(true);
      } else if (result.account.status === 'inactive') {
        setErrorMessage('Esta conta está desativada pela liderança da Estaca.');
        setIsNotFoundError(false);
      } else if (result.invite.status === 'Utilizado') {
        setErrorMessage('Este convite já foi utilizado e sua conta já se encontra ativa.');
        setIsNotFoundError(false);
      } else if (result.invite.status === 'Expirado') {
        setErrorMessage(
          'Este convite expirou (o prazo máximo de 2 horas foi excedido). Solicite um novo convite à liderança da Estaca.'
        );
        setIsNotFoundError(false);
      } else if (result.invite.status === 'Cancelado') {
        setErrorMessage('Este convite foi cancelado ou substituído pela liderança da Estaca.');
        setIsNotFoundError(false);
      } else {
        setInviteData(result);
        setIsNotFoundError(false);
      }
    } catch {
      setErrorMessage('Ocorreu um erro ao validar o convite.');
      setIsNotFoundError(false);
    } finally {
      setIsLoading(false);
    }
  }, [token]);

  const expiresAtFormatted = useMemo(() => {
    if (!inviteData?.invite.expiresAt) return '';
    return new Date(inviteData.invite.expiresAt).toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    });
  }, [inviteData]);

  const failValidation = (field: InvalidField, message: string) => {
    setFormError(message);
    setInvalidField(field);
    toast.error(message);

    if (field === 'email') {
      emailInputRef.current?.focus();
    } else if (field === 'password') {
      passwordInputRef.current?.focus();
    } else if (field === 'confirmPassword') {
      confirmPasswordInputRef.current?.focus();
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setInvalidField(null);

    const trimmedEmail = email.trim().toLowerCase();
    const trimmedPassword = password.trim();
    const trimmedConfirm = confirmPassword.trim();

    if (!trimmedEmail) {
      failValidation('email', 'Por favor, informe seu e-mail.');
      return;
    }

    if (!EMAIL_REGEX.test(trimmedEmail)) {
      failValidation('email', 'Por favor, informe um endereço de e-mail válido.');
      return;
    }

    if (!trimmedPassword) {
      failValidation('password', 'Por favor, crie uma senha.');
      return;
    }

    const pwdCheck = validatePasswordStrength(trimmedPassword, {
      email: trimmedEmail,
      username: inviteData?.account.username ?? null,
    });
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
      if (isSupabaseBackendEnabled()) {
        const res = await fetch('/api/auth/invites/accept', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            token,
            email: trimmedEmail,
            password: trimmedPassword,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as { error?: string; username?: string };
        if (!res.ok) {
          throw new Error(data.error || 'Não foi possível ativar sua conta.');
        }
        setEmail(trimmedEmail);
        setIsSuccess(true);
        toast.success('Conta criada com sucesso!');
        return;
      }

      activateAccount(token, {
        email: trimmedEmail,
        password: trimmedPassword,
      });

      setEmail(trimmedEmail);
      setIsSuccess(true);
      toast.success('Conta criada com sucesso!');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao ativar conta.';
      setFormError(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoToLogin = () => {
    logout();
    router.push('/login');
  };

  const stepKey = isLoading
    ? 'loading'
    : errorMessage
      ? 'error'
      : isSuccess
        ? 'success'
        : 'form';

  const trimmedPassword = password.trim();
  const trimmedPasswordLength = trimmedPassword.length;
  const hasMinLength = trimmedPasswordLength >= MIN_PASSWORD_LENGTH;
  const passwordCharClasses =
    (/[a-z]/.test(trimmedPassword) ? 1 : 0) +
    (/[A-Z]/.test(trimmedPassword) ? 1 : 0) +
    (/[0-9]/.test(trimmedPassword) ? 1 : 0) +
    (/[^a-zA-Z0-9]/.test(trimmedPassword) ? 1 : 0);
  const hasEnoughClasses = passwordCharClasses >= 3;
  const passwordsMatch =
    trimmedPasswordLength > 0 && trimmedPassword === confirmPassword.trim();

  return (
    <main
      data-theme="app"
      className="min-h-[100dvh] w-full bg-surface flex flex-col lg:flex-row"
    >
      <LoginHeroPanel
        badge="Ativação de Conta"
        headline="Ative seu acesso ao Contagem+."
        subtitle="Confirme os dados do seu convite, informe seu e-mail de recuperação e defina uma senha pessoal."
        quote="Portanto, onde estiverem dois ou três reunidos em meu nome, aí estou eu no meio deles."
        quoteReference="Mateus 18:20"
      />

      <section
        style={containerStyle}
        className="relative z-10 flex-1 bg-surface rounded-t-[28px] -mt-7 px-5 pt-7 pb-8 sm:px-8 sm:pt-9 shadow-[0_-10px_30px_rgba(7,25,26,0.22)] lg:mt-0 lg:rounded-none lg:shadow-none lg:flex lg:items-center lg:justify-center lg:px-12 lg:py-12 transition-[padding] duration-200"
      >
        <div className="w-full max-w-[400px] mx-auto">
          <StepTransition stepKey={stepKey} direction="forward">
            {isLoading ? (
              <div className="py-16 flex flex-col items-center justify-center text-center gap-3">
                <MatrixLoader variant="scan" size="md" className="text-primary" label="Validando convite" />
                <ShimmerText className="text-sm font-medium">
                  Validando seu convite...
                </ShimmerText>
              </div>
            ) : errorMessage ? (
              <div className="space-y-5 py-4 text-center">
                <div className="w-14 h-14 rounded-full bg-warning-container text-on-warning-container mx-auto flex items-center justify-center">
                  <MaterialSymbol name="warning" size={30} />
                </div>
                <div className="space-y-2">
                  <h1 className="text-2xl font-bold text-on-surface tracking-tight">
                    Convite indisponível
                  </h1>
                  <p className="text-sm text-on-surface-variant leading-relaxed">
                    {errorMessage}
                  </p>
                </div>

                {isNotFoundError && (
                  <div className="rounded-xl border border-info-border/70 bg-info-container/45 p-3.5 text-left text-xs text-on-surface-variant leading-relaxed">
                    {isSupabaseBackendEnabled() ? (
                      <>
                        <strong className="text-on-info-container block mb-1">
                          Verifique o link recebido
                        </strong>
                        Verifique se o endereço do convite foi copiado por completo (sem cortes no final). Se necessário, solicite um novo convite a um líder da Presidência da Estaca.
                      </>
                    ) : (
                      <>
                        <strong className="text-on-info-container block mb-1">
                          Nota sobre acesso local
                        </strong>
                        Como o aplicativo ainda opera com armazenamento local, links gerados em outro navegador ou dispositivo não ficam visíveis aqui. Caso precise de um novo convite ou apoio para entrar, contate um líder da Presidência da Estaca.
                      </>
                    )}
                  </div>
                )}

                <div className="pt-2">
                  <Link href="/login">
                    <PrimaryButton className="w-full h-12 rounded-xl text-base font-semibold cursor-pointer">
                      Ir para a tela de login
                    </PrimaryButton>
                  </Link>
                </div>
              </div>
            ) : isSuccess ? (
              <div className="space-y-5 py-4 text-center">
                <div className="w-16 h-16 rounded-full bg-success-container text-on-success-container mx-auto flex items-center justify-center">
                  <MaterialSymbol name="check_circle" size={36} />
                </div>

                <div className="space-y-1.5">
                  <h1 className="text-2xl font-bold text-on-surface tracking-tight">
                    Conta criada com sucesso
                  </h1>
                  <p className="text-sm text-on-surface-variant leading-relaxed">
                    Seu acesso ao Contagem+ está pronto para uso.
                  </p>
                </div>

                <div className="p-4 bg-surface-container-low rounded-2xl border border-outline-variant/40 text-xs text-on-surface-variant text-left space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">Usuário (login)</span>
                    <strong className="font-mono text-on-surface text-sm">
                      {inviteData?.account.username}
                    </strong>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-outline-variant/25">
                    <span className="font-medium shrink-0">E-mail de recuperação</span>
                    <strong className="text-on-surface truncate">{email}</strong>
                  </div>
                </div>

                <div className="rounded-xl border border-info-border/70 bg-info-container/45 p-3.5 text-left text-xs text-on-surface-variant leading-relaxed">
                  Caso esqueça sua senha e não se lembre do e-mail cadastrado, contate um líder da Presidência da Estaca para recuperar o acesso.
                </div>

                <div className="pt-1">
                  <PrimaryButton
                    type="button"
                    onClick={handleGoToLogin}
                    className="w-full h-12 rounded-xl text-base font-semibold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>Ir para o login</span>
                    <MaterialSymbol name="arrow_forward" size={18} />
                  </PrimaryButton>
                </div>
              </div>
            ) : (
              <div>
                <h1 className="text-2xl sm:text-[28px] font-bold text-on-surface tracking-tight leading-tight">
                  Criar minha conta
                </h1>
                <p className="text-sm text-on-surface-variant mt-1.5 mb-5 leading-relaxed">
                  Confirme seus dados e defina sua senha pessoal de acesso.
                </p>

                {inviteData && (
                  <div className="mb-5 p-4 rounded-2xl bg-surface-container-low border border-outline-variant/40 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-primary uppercase tracking-wider">
                        <MaterialSymbol name="badge" size={16} />
                        <span>Resumo do acesso</span>
                      </div>
                      {expiresAtFormatted && (
                        <StatusChip
                          variant="info"
                          size="sm"
                          icon="timer"
                          label={`Válido até ${expiresAtFormatted}`}
                        />
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                      <div>
                        <span className="text-on-surface-variant block font-medium">Nome</span>
                        <strong className="text-on-surface text-sm">
                          {inviteData.account.memberName}
                        </strong>
                      </div>

                      <div>
                        <span className="text-on-surface-variant block font-medium">Usuário</span>
                        <strong className="text-on-surface font-mono text-sm">
                          {inviteData.account.username}
                        </strong>
                      </div>

                      <div>
                        <span className="text-on-surface-variant block font-medium">Chamado</span>
                        <strong className="text-on-surface">{inviteData.account.callingTitle}</strong>
                      </div>

                      <div>
                        <span className="text-on-surface-variant block font-medium">Unidade / Estaca</span>
                        <strong className="text-on-surface">
                          {inviteData.account.accessArea === 'estaca'
                            ? 'Estaca Contagem'
                            : (inviteData.account.unitId
                                ? db.getUnits().find((u) => u.id === inviteData.account.unitId)?.name
                                : undefined) ||
                              inviteData.account.memberUnitName ||
                              'Unidade'}
                        </strong>
                      </div>

                      {inviteData.account.accessArea === 'unidade' &&
                        inviteData.account.permissions?.unitAccessScope === 'missionary_coordination' && (
                          <div className="sm:col-span-2 pt-2 border-t border-outline-variant/25">
                            <span className="text-on-surface-variant block font-medium">
                              Escopo do acesso
                            </span>
                            <strong className="text-on-surface">
                              Somente Coordenação Missionária Guiada
                            </strong>
                          </div>
                        )}

                      {inviteData.account.highCouncilDetails && (
                        <>
                          {inviteData.account.highCouncilDetails.responsibleUnitName && (
                            <div className="sm:col-span-2 pt-2 border-t border-outline-variant/25">
                              <span className="text-on-surface-variant block font-medium">
                                Unidade responsável
                              </span>
                              <strong className="text-on-surface">
                                {inviteData.account.highCouncilDetails.responsibleUnitName}
                                {' — '}
                                {inviteData.account.highCouncilDetails.assignmentType === 'quorum_elderes'
                                  ? 'Quórum de Élderes'
                                  : 'Unidade (Ala/Ramo)'}
                              </strong>
                            </div>
                          )}
                          {inviteData.account.highCouncilDetails.responsibilities.length > 0 && (
                            <div className="sm:col-span-2 pt-2 border-t border-outline-variant/25">
                              <span className="text-on-surface-variant block font-medium">
                                Responsabilidades
                              </span>
                              <strong className="text-on-surface">
                                {inviteData.account.highCouncilDetails.responsibilities.join(', ')}
                              </strong>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                )}

                <form onSubmit={handleSubmit} noValidate className="space-y-4">
                  {formError && (
                    <div
                      role="alert"
                      aria-live="polite"
                      className="p-3.5 bg-error-container border border-error-border text-on-error-container rounded-xl text-sm font-medium flex items-center gap-2.5 t-route-enter"
                    >
                      <MaterialSymbol name="error" size={20} className="text-on-error-container shrink-0" />
                      <span className="flex-1 leading-snug">{formError}</span>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label className="block text-sm font-semibold text-on-surface" htmlFor={emailInputId}>
                      E-mail
                    </label>
                    <Input
                      ref={emailInputRef}
                      id={emailInputId}
                      name="email"
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      enterKeyHint="next"
                      required
                      aria-invalid={invalidField === 'email' || undefined}
                      placeholder="seu.email@exemplo.com"
                      value={email}
                      onFocus={handleFieldFocus}
                      onBlur={handleFieldBlur}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (formError) setFormError('');
                        if (invalidField === 'email') setInvalidField(null);
                      }}
                      className="h-12 text-base rounded-xl bg-surface-container-low/45 focus:bg-surface scroll-mt-24"
                      iconLeft={
                        <MaterialSymbol name="mail" filled={true} size={20} className="text-on-surface-variant" />
                      }
                    />
                    <p className="text-xs text-on-surface-variant leading-relaxed">
                      Este e-mail será utilizado para recuperação da sua conta caso você esqueça sua senha.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-sm font-semibold text-on-surface" htmlFor={passwordInputId}>
                      Criar senha
                    </label>
                    <Input
                      ref={passwordInputRef}
                      id={passwordInputId}
                      name="new-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      enterKeyHint="next"
                      required
                      aria-invalid={invalidField === 'password' || undefined}
                      placeholder={`Mínimo ${MIN_PASSWORD_LENGTH} caracteres`}
                      value={password}
                      onFocus={handleFieldFocus}
                      onBlur={handleFieldBlur}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (formError) setFormError('');
                        if (invalidField === 'password') setInvalidField(null);
                      }}
                      className="h-12 text-base rounded-xl bg-surface-container-low/45 focus:bg-surface scroll-mt-24 pr-12"
                      iconLeft={
                        <MaterialSymbol name="lock" filled={true} size={20} className="text-on-surface-variant" />
                      }
                      iconRight={
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-pressed={showPassword}
                          title={showPassword ? 'Ocultar senha' : 'Ver senha'}
                          aria-label={showPassword ? 'Ocultar senha' : 'Ver senha'}
                          className="min-w-[44px] min-h-[44px] text-on-surface-variant hover:text-on-surface transition-colors flex items-center justify-center rounded-lg cursor-pointer"
                        >
                          <MaterialSymbol
                            name={showPassword ? 'visibility_off' : 'visibility'}
                            size={20}
                          />
                        </button>
                      }
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-sm font-semibold text-on-surface" htmlFor={confirmPasswordInputId}>
                      Confirmar senha
                    </label>
                    <Input
                      ref={confirmPasswordInputRef}
                      id={confirmPasswordInputId}
                      name="confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      enterKeyHint="done"
                      required
                      aria-invalid={invalidField === 'confirmPassword' || undefined}
                      placeholder="Repita sua nova senha"
                      value={confirmPassword}
                      onFocus={handleFieldFocus}
                      onBlur={handleFieldBlur}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        if (formError) setFormError('');
                        if (invalidField === 'confirmPassword') setInvalidField(null);
                      }}
                      className="h-12 text-base rounded-xl bg-surface-container-low/45 focus:bg-surface scroll-mt-24 pr-12"
                      iconLeft={
                        <MaterialSymbol name="lock_clock" size={20} className="text-on-surface-variant" />
                      }
                      iconRight={
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword((prev) => !prev)}
                          aria-pressed={showConfirmPassword}
                          title={showConfirmPassword ? 'Ocultar confirmação de senha' : 'Ver confirmação de senha'}
                          aria-label={showConfirmPassword ? 'Ocultar confirmação de senha' : 'Ver confirmação de senha'}
                          className="min-w-[44px] min-h-[44px] text-on-surface-variant hover:text-on-surface transition-colors flex items-center justify-center rounded-lg cursor-pointer"
                        >
                          <MaterialSymbol
                            name={showConfirmPassword ? 'visibility_off' : 'visibility'}
                            size={20}
                          />
                        </button>
                      }
                    />
                  </div>

                  <div className="text-xs text-on-surface-variant bg-surface-container-low p-3.5 rounded-xl border border-outline-variant/40 space-y-1.5">
                    <p className="font-semibold text-on-surface">Requisitos de segurança:</p>
                    <ul className="space-y-1">
                      <li
                        className={`flex items-center gap-2 ${
                          hasMinLength ? 'text-on-success-container font-semibold' : ''
                        }`}
                      >
                        <MaterialSymbol
                          name={hasMinLength ? 'check_circle' : 'radio_button_unchecked'}
                          size={15}
                        />
                        <span>No mínimo {MIN_PASSWORD_LENGTH} caracteres</span>
                      </li>
                      <li
                        className={`flex items-center gap-2 ${
                          hasEnoughClasses ? 'text-on-success-container font-semibold' : ''
                        }`}
                      >
                        <MaterialSymbol
                          name={hasEnoughClasses ? 'check_circle' : 'radio_button_unchecked'}
                          size={15}
                        />
                        <span>Combinar pelo menos 3 tipos: maiúsculas, minúsculas, números ou símbolos</span>
                      </li>
                      <li
                        className={`flex items-center gap-2 ${
                          passwordsMatch ? 'text-on-success-container font-semibold' : ''
                        }`}
                      >
                        <MaterialSymbol
                          name={passwordsMatch ? 'check_circle' : 'radio_button_unchecked'}
                          size={15}
                        />
                        <span>As duas senhas devem ser idênticas</span>
                      </li>
                    </ul>
                  </div>

                  <div className="rounded-xl border border-info-border/70 bg-info-container/45 p-3.5 flex items-start gap-3">
                    <span className="w-8 h-8 rounded-full bg-info-container text-on-info-container flex items-center justify-center shrink-0">
                      <MaterialSymbol name="info" size={18} />
                    </span>
                    <p className="text-xs text-on-surface-variant leading-relaxed">
                      <strong className="text-on-info-container block mb-0.5">
                        Recuperação de acesso
                      </strong>
                      Caso esqueça sua senha no futuro e não lembre o e-mail cadastrado, você pode contatar um líder da Presidência da Estaca para recuperar o acesso.
                    </p>
                  </div>

                  <PrimaryButton
                    type="submit"
                    isLoading={isSubmitting}
                    className="w-full h-12 rounded-xl text-base font-semibold shadow-md shadow-primary/20 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <MaterialSymbol name="how_to_reg" size={20} />
                    <span>{isSubmitting ? 'Criando sua conta...' : 'Criar minha conta'}</span>
                  </PrimaryButton>
                </form>

                <div className="pt-5 mt-5 border-t border-outline-variant/20 text-center">
                  <Link
                    href="/login"
                    className="text-xs font-semibold text-primary hover:underline inline-flex items-center justify-center min-h-[44px]"
                  >
                    Já possui conta ativa? Entrar no Contagem+
                  </Link>
                </div>
              </div>
            )}
          </StepTransition>

          <div className="pt-4 text-center">
            <p className="text-xs text-on-surface-variant">
              © 2026 Contagem+ • Aplicativo não oficial
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
