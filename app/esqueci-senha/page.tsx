'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Input,
  MaterialSymbol,
  PrimaryButton,
  SecondaryButton,
  StepTransition,
} from '@/components/design-system';
import { LoginHeroPanel } from '@/components/auth/LoginHeroPanel';
import { useMobileKeyboardScroll } from '@/lib/hooks/useMobileKeyboardScroll';
import { isSupabaseBackendEnabled } from '@/lib/supabase/config';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function EsqueciSenhaPage() {
  const [email, setEmail] = useState('');
  const [submittedEmail, setSubmittedEmail] = useState('');
  const [error, setError] = useState('');
  const [isSubmitted, setIsSubmitted] = useState(false);

  const emailInputRef = useRef<HTMLInputElement>(null);
  const { containerStyle, handleFieldFocus, handleFieldBlur } = useMobileKeyboardScroll();

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.removeAttribute('data-theme');
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = email.trim().toLowerCase();

    if (!cleaned) {
      setError('Por favor, informe o e-mail cadastrado na criação da sua conta.');
      emailInputRef.current?.focus();
      return;
    }

    if (!EMAIL_REGEX.test(cleaned)) {
      setError('Informe um endereço de e-mail válido.');
      emailInputRef.current?.focus();
      return;
    }

    setError('');
    if (isSupabaseBackendEnabled()) {
      await fetch('/api/auth/recovery/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleaned }),
      }).catch(() => {});
    }
    setSubmittedEmail(cleaned);
    setIsSubmitted(true);
  };

  return (
    <main
      data-theme="app"
      className="min-h-[100dvh] w-full bg-surface flex flex-col lg:flex-row"
    >
      <LoginHeroPanel
        badge="Recuperação de Acesso"
        headline="Recupere o acesso à sua conta com segurança."
        subtitle="Informe o e-mail cadastrado na criação da conta ou solicite apoio à Presidência da Estaca."
      />

      <section
        style={containerStyle}
        className="relative z-10 flex-1 bg-surface rounded-t-[28px] -mt-7 px-5 pt-7 pb-8 sm:px-8 sm:pt-9 shadow-[0_-10px_30px_rgba(7,25,26,0.22)] lg:mt-0 lg:rounded-none lg:shadow-none lg:flex lg:items-center lg:justify-center lg:px-12 lg:py-12 transition-[padding] duration-200"
      >
        <div className="w-full max-w-[400px] mx-auto">
          <StepTransition
            stepKey={isSubmitted ? 'sent' : 'form'}
            direction={isSubmitted ? 'forward' : 'backward'}
          >
            {!isSubmitted ? (
              <div>
                <h1 className="text-2xl sm:text-[28px] font-bold text-on-surface tracking-tight leading-tight">
                  Recuperar senha
                </h1>
                <p className="text-sm text-on-surface-variant mt-1.5 mb-6 leading-relaxed">
                  Digite o e-mail cadastrado na criação da sua conta para receber as instruções de redefinição de senha.
                </p>

                <form onSubmit={handleSubmit} noValidate className="space-y-4">
                  {error && (
                    <div
                      role="alert"
                      aria-live="polite"
                      className="p-3.5 bg-error-container border border-error-border text-on-error-container rounded-xl text-sm font-medium flex items-center gap-2.5 t-route-enter"
                    >
                      <MaterialSymbol name="error" size={20} className="text-on-error-container shrink-0" />
                      <span className="flex-1 leading-snug">{error}</span>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label className="block text-sm font-semibold text-on-surface" htmlFor="recovery-email">
                      E-mail cadastrado
                    </label>
                    <Input
                      ref={emailInputRef}
                      id="recovery-email"
                      name="email"
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      enterKeyHint="send"
                      required
                      aria-invalid={Boolean(error) || undefined}
                      placeholder="nome@exemplo.com"
                      value={email}
                      onFocus={handleFieldFocus}
                      onBlur={handleFieldBlur}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (error) setError('');
                      }}
                      className="h-12 text-base rounded-xl bg-surface-container-low/45 focus:bg-surface scroll-mt-24"
                      iconLeft={
                        <MaterialSymbol name="mail" filled={true} size={20} className="text-on-surface-variant" />
                      }
                    />
                  </div>

                  <div className="rounded-xl border border-info-border/70 bg-info-container/45 p-3.5 flex items-start gap-3">
                    <span className="w-8 h-8 rounded-full bg-info-container text-on-info-container flex items-center justify-center shrink-0">
                      <MaterialSymbol name="support_agent" size={18} />
                    </span>
                    <div className="text-xs text-on-surface leading-relaxed space-y-1">
                      <p className="font-semibold text-on-info-container">
                        Não lembra o e-mail cadastrado?
                      </p>
                      <p className="text-on-surface-variant">
                        Caso você não se lembre do e-mail informado na criação da conta, contate um líder da Presidência da Estaca para gerar um link temporário de recuperação.
                      </p>
                    </div>
                  </div>

                  <PrimaryButton
                    type="submit"
                    id="btn-enviar-recuperacao"
                    className="w-full h-12 rounded-xl text-base font-semibold shadow-md shadow-primary/20 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <MaterialSymbol name="send" size={18} />
                    <span>Enviar instruções</span>
                  </PrimaryButton>
                </form>

                <div className="pt-5 mt-5 border-t border-outline-variant/20">
                  <Link
                    href="/login"
                    id="link-voltar-login"
                    className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1.5 min-h-[44px]"
                  >
                    <MaterialSymbol name="arrow_back" size={16} />
                    <span>Voltar para o login</span>
                  </Link>
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="flex items-start gap-3">
                  <div className="w-12 h-12 rounded-full bg-success-container text-on-success-container flex items-center justify-center shrink-0">
                    <MaterialSymbol name="mark_email_read" filled={true} size={24} />
                  </div>
                  <div>
                    <h1 className="text-2xl font-bold text-on-surface tracking-tight leading-tight">
                      Solicitação recebida
                    </h1>
                    <p className="text-sm text-on-surface-variant mt-1.5 leading-relaxed">
                      Se o endereço <strong className="text-on-surface">{submittedEmail}</strong> estiver vinculado a uma conta cadastrada, você receberá as instruções para redefinir sua senha.
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border border-outline-variant/40 bg-surface-container-low p-4 text-xs text-on-surface-variant leading-relaxed space-y-2">
                  <p>
                    Verifique também a caixa de spam ou lixo eletrônico caso não encontre a mensagem em alguns minutos.
                  </p>
                  <p className="pt-2 border-t border-outline-variant/30">
                    <strong className="text-on-surface">Precisa de ajuda imediata?</strong> Se não receber o e-mail ou não lembrar qual endereço foi cadastrado, contate um líder da Presidência da Estaca para receber um link direto de redefinição.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-3 pt-1">
                  <SecondaryButton
                    type="button"
                    id="btn-outro-email"
                    className="w-full sm:w-auto min-h-[44px] rounded-xl cursor-pointer"
                    onClick={() => {
                      setIsSubmitted(false);
                      setError('');
                    }}
                  >
                    <MaterialSymbol name="edit" size={18} />
                    <span>Informar outro e-mail</span>
                  </SecondaryButton>

                  <Link href="/login" className="w-full sm:flex-1">
                    <PrimaryButton
                      type="button"
                      id="btn-retorno-login"
                      className="w-full min-h-[44px] rounded-xl cursor-pointer"
                    >
                      <MaterialSymbol name="login" size={18} />
                      <span>Voltar para o login</span>
                    </PrimaryButton>
                  </Link>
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
