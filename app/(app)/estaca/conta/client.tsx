"use client";

import { useCallback, useEffect, useState } from 'react';
import {
  Card,
  ConfirmDialog,
  Input,
  MaterialSymbol,
  PrimaryButton,
  SecondaryButton,
  StatusChip,
  toast,
} from '@/components/design-system';
import { useAuth } from '@/components/auth-provider';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { isSupabaseBackendEnabled } from '@/lib/supabase/config';

interface MfaFactorItem {
  id: string;
  friendlyName: string;
  status: 'verified' | 'unverified';
  createdAt?: string;
}

interface MfaEnrollmentState {
  factorId: string;
  qrCode: string;
  secret: string;
  uri: string;
}

export default function EstacaContaClient() {
  const { user, logout } = useAuth();
  const { stake, units } = useStakeScope();
  const supabaseMode = isSupabaseBackendEnabled();

  const [mfaLoading, setMfaLoading] = useState(false);
  const [mfaEnabled, setMfaEnabled] = useState(false);
  const [mfaAalLevel, setMfaAalLevel] = useState<string | null>(null);
  const [mfaFactors, setMfaFactors] = useState<MfaFactorItem[]>([]);
  const [enrollment, setEnrollment] = useState<MfaEnrollmentState | null>(null);
  const [verifyCode, setVerifyCode] = useState('');
  const [mfaBusy, setMfaBusy] = useState(false);
  const [mfaError, setMfaError] = useState('');
  const [factorToRemove, setFactorToRemove] = useState<MfaFactorItem | null>(null);

  const loadMfaStatus = useCallback(async () => {
    if (!supabaseMode) return;
    setMfaLoading(true);
    try {
      const res = await fetch('/api/auth/mfa', { cache: 'no-store' });
      const data = (await res.json().catch(() => ({}))) as {
        enabled?: boolean;
        aal?: { currentLevel?: string | null };
        factors?: MfaFactorItem[];
      };
      if (res.ok) {
        setMfaEnabled(Boolean(data.enabled));
        setMfaAalLevel(data.aal?.currentLevel ?? null);
        setMfaFactors(Array.isArray(data.factors) ? data.factors : []);
      }
    } catch {
      // Silencioso — mantém estado anterior
    } finally {
      setMfaLoading(false);
    }
  }, [supabaseMode]);

  useEffect(() => {
    if (user?.role === 'estaca' && supabaseMode) {
      void loadMfaStatus();
    }
  }, [user?.role, supabaseMode, loadMfaStatus]);

  const handleStartEnroll = async () => {
    setMfaError('');
    setMfaBusy(true);
    try {
      const res = await fetch('/api/auth/mfa/enroll', { method: 'POST' });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        factorId?: string;
        qrCode?: string;
        secret?: string;
        uri?: string;
      };
      if (!res.ok || !data.factorId || !data.qrCode || !data.secret) {
        setMfaError(data.error || 'Não foi possível iniciar a ativação do 2 fatores.');
        return;
      }
      setEnrollment({
        factorId: data.factorId,
        qrCode: data.qrCode,
        secret: data.secret,
        uri: data.uri || '',
      });
      setVerifyCode('');
    } catch {
      setMfaError('Falha de conexão ao iniciar configuração de 2 fatores.');
    } finally {
      setMfaBusy(false);
    }
  };

  const handleConfirmEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enrollment) return;
    const cleanCode = verifyCode.replace(/\D/g, '');
    if (cleanCode.length !== 6) {
      setMfaError('Digite o código de 6 dígitos exibido no aplicativo autenticador.');
      return;
    }

    setMfaError('');
    setMfaBusy(true);
    try {
      const res = await fetch('/api/auth/mfa/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          factorId: enrollment.factorId,
          code: cleanCode,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setMfaError(data.error || 'Código inválido ou expirado. Tente novamente.');
        return;
      }

      setEnrollment(null);
      setVerifyCode('');
      toast.success('Autenticação em 2 fatores (TOTP) ativada com sucesso!');
      await loadMfaStatus();
    } catch {
      setMfaError('Falha de conexão ao validar o código.');
    } finally {
      setMfaBusy(false);
    }
  };

  const handleCopySecret = async () => {
    if (!enrollment?.secret || typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(enrollment.secret);
      toast.success('Chave secreta copiada.');
    } catch {
      toast.info('Selecione e copie a chave manualmente.');
    }
  };

  const handleRemoveFactor = async () => {
    if (!factorToRemove) return;
    setMfaBusy(true);
    setMfaError('');
    try {
      const res = await fetch('/api/auth/mfa/unenroll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ factorId: factorToRemove.id }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setMfaError(data.error || 'Não foi possível desativar o 2 fatores.');
        return;
      }
      toast.info('Autenticação em 2 fatores desativada.');
      setFactorToRemove(null);
      await loadMfaStatus();
    } catch {
      setMfaError('Falha de conexão ao desativar o 2 fatores.');
    } finally {
      setMfaBusy(false);
    }
  };

  if (!user || user.role !== 'estaca') return null;

  return (
    <div className="flex flex-col pb-8 gap-4 w-full max-w-2xl mx-auto">
      <div>
        <h1 className="typography-headline text-on-surface">Minha Conta</h1>
        <p className="typography-body-sm text-on-surface-variant">
          Gerencie seu acesso e a segurança da conta da estaca
        </p>
      </div>

      <Card className="p-5 sm:p-6">
        <div className="flex items-center gap-4 mb-6 pb-6 border-b border-outline-variant/40">
          <div className="w-14 h-14 bg-primary-container rounded-full flex items-center justify-center text-on-primary-container shrink-0">
            <MaterialSymbol name="person" size={28} />
          </div>
          <div className="min-w-0 space-y-1">
            <h2 className="text-lg sm:text-xl font-bold text-on-surface truncate">
              {user.username}
            </h2>
            <StatusChip size="sm" variant="info" icon="shield" label="Usuário da Estaca" />
          </div>
        </div>

        <div className="space-y-4 mb-6">
          <div>
            <div className="typography-caption font-bold text-on-surface-variant uppercase tracking-wider mb-1">
              ID do Usuário
            </div>
            <div className="text-sm text-on-surface font-medium break-all">{user.id}</div>
          </div>
          <div>
            <div className="typography-caption font-bold text-on-surface-variant uppercase tracking-wider mb-1">
              Unidades Vinculadas
            </div>
            <div className="text-sm text-on-surface font-medium">
              {units.length} unidades de {stake?.name || 'Estaca Contagem'}
            </div>
          </div>
        </div>

        <SecondaryButton
          className="w-full min-h-[44px] text-on-error-container border-error-border hover:bg-error-container gap-2 flex items-center justify-center"
          onClick={logout}
        >
          <MaterialSymbol name="logout" size={18} />
          Sair da Conta
        </SecondaryButton>
      </Card>

      {/* Card de Segurança: Autenticação em 2 Fatores (TOTP) */}
      <Card className="p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <span className="w-10 h-10 rounded-full bg-info-container text-on-info-container flex items-center justify-center shrink-0">
              <MaterialSymbol name="verified_user" size={20} />
            </span>
            <div className="space-y-0.5 min-w-0">
              <h2 className="typography-subtitle text-on-surface font-bold">
                Autenticação em 2 fatores (TOTP)
              </h2>
              <p className="typography-body-sm text-on-surface-variant">
                Adiciona um código temporário de 6 dígitos (Google Authenticator, Authy ou Microsoft Authenticator) no login.
              </p>
            </div>
          </div>

          {supabaseMode && (
            <StatusChip
              size="sm"
              variant={mfaEnabled ? 'success' : 'warning'}
              icon={mfaEnabled ? 'check_circle' : 'warning'}
              label={
                mfaLoading
                  ? 'Verificando...'
                  : mfaEnabled
                  ? mfaAalLevel === 'aal2'
                    ? 'Ativa (aal2)'
                    : 'Ativa'
                  : 'Não configurada'
              }
            />
          )}
        </div>

        {mfaError && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-error-container border border-error-border text-on-error-container text-xs sm:text-sm font-medium flex items-center gap-2"
          >
            <MaterialSymbol name="error" size={18} className="shrink-0" />
            <span>{mfaError}</span>
          </div>
        )}

        {!supabaseMode ? (
          <div className="p-3 rounded-xl bg-neutral-container text-on-neutral-container border border-neutral-border text-xs">
            Disponível no ambiente conectado ao Supabase.
          </div>
        ) : mfaEnabled && !enrollment ? (
          <div className="space-y-3">
            {mfaFactors.map((factor) => (
              <div
                key={factor.id}
                className="p-3.5 rounded-xl bg-success-container text-on-success-container border border-success-border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="space-y-0.5 min-w-0">
                  <p className="text-sm font-bold">{factor.friendlyName}</p>
                  <p className="text-xs">
                    Proteção em duas etapas ativa para esta conta.
                  </p>
                </div>
                <SecondaryButton
                  type="button"
                  disabled={mfaBusy}
                  onClick={() => setFactorToRemove(factor)}
                  className="min-h-[44px] px-3.5 text-xs font-semibold shrink-0 self-start sm:self-auto"
                >
                  Desativar
                </SecondaryButton>
              </div>
            ))}
          </div>
        ) : enrollment ? (
          <form onSubmit={handleConfirmEnroll} className="space-y-4 pt-2 border-t border-outline-variant/30">
            <div className="space-y-2">
              <p className="text-sm font-semibold text-on-surface">
                1. Escaneie este QR Code no aplicativo autenticador:
              </p>
              <div className="p-4 rounded-2xl bg-surface border border-outline-variant inline-flex items-center justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={enrollment.qrCode}
                  alt="QR Code para configurar autenticação em dois fatores"
                  className="w-48 h-48"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-on-surface-variant">
                Ou digite a chave manualmente no aplicativo:
              </p>
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <code className="px-3 py-2.5 rounded-xl bg-neutral-container text-on-neutral-container text-xs font-mono break-all flex-1">
                  {enrollment.secret}
                </code>
                <SecondaryButton
                  type="button"
                  onClick={() => void handleCopySecret()}
                  iconLeft="content_copy"
                  className="min-h-[44px] px-3.5 text-xs font-semibold shrink-0"
                >
                  Copiar chave
                </SecondaryButton>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="enroll-totp-code" className="block text-sm font-semibold text-on-surface">
                2. Digite o código de 6 dígitos gerado pelo aplicativo:
              </label>
              <Input
                id="enroll-totp-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="000000"
                value={verifyCode}
                onChange={(e) => {
                  setVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                  if (mfaError) setMfaError('');
                }}
                className="h-12 text-center text-lg font-bold tracking-[0.3em] tabular-nums max-w-[220px]"
              />
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <PrimaryButton
                type="submit"
                isLoading={mfaBusy}
                disabled={verifyCode.length !== 6}
                className="min-h-[44px]"
              >
                Confirmar ativação
              </PrimaryButton>
              <SecondaryButton
                type="button"
                disabled={mfaBusy}
                onClick={() => {
                  setEnrollment(null);
                  setVerifyCode('');
                  setMfaError('');
                }}
                className="min-h-[44px]"
              >
                Cancelar
              </SecondaryButton>
            </div>
          </form>
        ) : (
          <PrimaryButton
            type="button"
            iconLeft="qr_code_2"
            isLoading={mfaBusy}
            disabled={mfaLoading}
            onClick={() => void handleStartEnroll()}
            className="min-h-[44px] w-full sm:w-auto"
          >
            Ativar 2 fatores (TOTP)
          </PrimaryButton>
        )}
      </Card>

      <ConfirmDialog
        isOpen={factorToRemove !== null}
        title="Desativar autenticação em 2 fatores?"
        description="Sua conta passará a entrar apenas com usuário e senha. Você poderá reativar o TOTP a qualquer momento."
        confirmText="Desativar 2 fatores"
        cancelText="Manter ativa"
        isDestructive={true}
        onConfirm={() => void handleRemoveFactor()}
        onCancel={() => setFactorToRemove(null)}
      />
    </div>
  );
}
