"use client";

import React, { useState, useEffect, useId } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  Card,
  Input,
  PrimaryButton,
  MaterialSymbol,
  toast,
} from "@/components/design-system";
import {
  getInviteByToken,
  activateAccount,
} from "@/lib/services/account-management";
import { UserAccount, UserInvite } from "@/lib/types";

export default function AtivacaoContaPage() {
  const params = useParams();
  const router = useRouter();
  const token = typeof params.token === "string" ? params.token : "";

  const [isLoading, setIsLoading] = useState(true);
  const [inviteData, setInviteData] = useState<{
    invite: UserInvite;
    account: UserAccount;
  } | null>(null);
  const [errorMessage, setErrorMessage] = useState<string>("");

  // Formulário
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  const emailInputId = useId();
  const passwordInputId = useId();
  const confirmPasswordInputId = useId();

  useEffect(() => {
    if (!token) {
      setErrorMessage("Token de convite não fornecido.");
      setIsLoading(false);
      return;
    }

    try {
      const result = getInviteByToken(token);
      if (!result) {
        setErrorMessage("Convite não encontrado ou inválido.");
      } else {
        if (result.invite.status === "Utilizado") {
          setErrorMessage("Este convite já foi utilizado e sua conta já se encontra ativa.");
        } else if (result.invite.status === "Expirado") {
          setErrorMessage("Este convite expirou (o prazo máximo de 2 horas foi excedido). Solicite um novo convite à liderança da Estaca.");
        } else if (result.invite.status === "Cancelado") {
          setErrorMessage("Este convite foi cancelado pela liderança da Estaca.");
        } else {
          setInviteData(result);
        }
      }
    } catch (err) {
      setErrorMessage("Ocorreu um erro ao validar o convite.");
    } finally {
      setIsLoading(false);
    }
  }, [token]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!email.trim()) {
      toast.error("Por favor, informe seu e-mail.");
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      toast.error("Por favor, informe um endereço de e-mail válido.");
      return;
    }

    if (!password) {
      toast.error("Por favor, crie uma senha.");
      return;
    }

    if (password.length < 6) {
      toast.error("A senha deve conter no mínimo 6 caracteres.");
      return;
    }

    if (password !== confirmPassword) {
      toast.error("As senhas digitadas não coincidem.");
      return;
    }

    setIsSubmitting(true);
    try {
      activateAccount(token, {
        email: email.trim(),
        password,
      });

      setIsSuccess(true);
      toast.success("Conta criada com sucesso!");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erro ao ativar conta.";
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-100/80 dark:bg-background flex flex-col items-center justify-center p-3 sm:p-4 md:p-6">
      <div className="w-full max-w-md md:max-w-4xl bg-surface rounded-2xl sm:rounded-3xl shadow-xl border border-outline-variant/30 overflow-hidden flex flex-col md:flex-row transition-all duration-300">
        
        {/* ========================================================================= */}
        {/* BANNER INSTITUCIONAL ESQUERDO (IDÊNTICO AO LOGIN DO CONTAGEM+)            */}
        {/* ========================================================================= */}
        <div className="relative w-full md:w-5/12 bg-gradient-to-br from-[#01575a] via-[#026c70] to-[#003638] text-white p-6 sm:p-8 md:p-10 flex flex-col justify-between overflow-hidden">
          <div className="absolute -top-16 -right-16 w-56 h-56 rounded-full bg-white/10 blur-3xl pointer-events-none" />
          <div className="absolute -bottom-16 -left-16 w-56 h-56 rounded-full bg-teal-400/15 blur-3xl pointer-events-none" />

          {/* Logo e cabeçalho do Banner */}
          <div className="relative z-10 space-y-6">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-white/15 backdrop-blur-md border border-white/25 flex items-center justify-center p-1.5 shadow-sm">
                <svg
                  width="100%"
                  height="100%"
                  viewBox="0 0 1254 1254"
                  version="1.1"
                  xmlns="http://www.w3.org/2000/svg"
                  style={{
                    fillRule: "evenodd",
                    clipRule: "evenodd",
                    strokeLinejoin: "round",
                    strokeMiterlimit: 2,
                  }}
                >
                  <g>
                    <g id="Fundo" transform="matrix(1.224609,0,0,1.224609,0,0)">
                      <path
                        d="M1023.999,217.5L1023.999,1023.999C1021.76,1024.745 1021.69,1023.999 994.5,1023.999L-0,1023.999C-1.061,1022.939 0,1021 0,1019.5L0,719.5C0.542,719.447 1.074,719.788 1.616,719.735C3.036,719.597 46.332,685.8 190.236,584.119C199.373,577.663 295.084,510.036 304.239,503.128C311.496,497.652 421.965,418.368 432.213,411.013C462.467,389.299 491.065,367.82 496.141,364.007C595.534,289.353 673.798,228.258 690.209,216.108C694.516,212.919 694.248,212.627 743.412,175.398C751.998,168.897 752.212,168.98 753.455,166.233L754.462,166.256C757.08,166.162 756.945,166.64 759.578,167.113C761.816,167.515 779.409,170.678 787.534,172.307C829.987,180.818 879.756,190.039 900.564,194.19C929.512,199.964 956.689,205.171 961.573,206.106C1018.95,217.1 1018.938,217.099 1023.999,217.5Z"
                        fill="rgb(1,109,112)"
                      />
                      <path
                        d="M-0,719.5L0,391.5C2.408,390.828 228.431,297.121 266.432,282.318C269.603,281.083 331.279,255.858 388.303,233.069C464.122,202.769 463.825,202.167 539.687,171.967C545.692,169.576 612.236,143.085 614.48,141.429C614.838,141.164 615.152,140.841 615.51,140.576C617.325,140.218 617.905,140.638 621.382,139.078C621.873,139.547 621.975,140.332 622.466,140.801C623.004,141.316 631.725,142.872 632.537,143.017C637.578,143.916 658.217,147.597 695.463,154.714C748.918,164.927 748.98,164.7 753.455,166.233C752.212,168.98 751.998,168.897 743.412,175.398C694.248,212.627 694.516,212.919 690.209,216.108C673.798,228.258 595.534,289.353 496.141,364.007C491.065,367.82 462.467,389.299 432.213,411.013C421.965,418.368 311.496,497.652 304.239,503.128C295.084,510.036 199.373,577.663 190.236,584.119C46.332,685.8 3.036,719.597 1.616,719.735C1.074,719.788 0.542,719.447 -0,719.5Z"
                        fill="rgb(1,122,124)"
                      />
                      <path
                        d="M0,391.5L0,17.5C8.617,18.453 284.983,73.31 314.517,79.428C589.264,136.344 589.609,134.565 613.488,139.564C614.162,139.901 614.836,140.238 615.51,140.576C615.152,140.841 614.838,141.164 614.48,141.429C612.236,143.085 545.692,169.576 539.687,171.967C463.825,202.167 464.122,202.769 388.303,233.069C331.279,255.858 269.603,281.083 266.432,282.318C228.431,297.121 2.408,390.828 0,391.5Z"
                        fill="rgb(4,143,143)"
                      />
                      <path
                        d="M966.5,0C962.877,3.687 962.203,2.459 957.455,4.392C885.292,33.775 884.752,32.312 812.605,61.752C795.558,68.708 628.245,134.967 621.382,139.078C617.905,140.638 617.325,140.218 615.51,140.576C614.836,140.238 614.162,139.901 613.488,139.564C589.609,134.565 589.264,136.344 314.517,79.428C284.983,73.31 8.617,18.453 0,17.5L0,0C1.364,-0.758 1.492,0 19.5,0L966.5,0Z"
                        fill="rgb(26,164,160)"
                      />
                      <path
                        d="M971.5,0L1023.999,0C1024.756,1.364 1023.999,1.492 1023.999,19.5L1023.999,217.5C1018.938,217.099 1018.95,217.1 961.573,206.106C956.689,205.171 929.512,199.964 900.564,194.19C879.756,190.039 829.987,180.818 787.534,172.307C779.409,170.678 761.816,167.515 759.578,167.113C756.945,166.64 757.08,166.162 754.462,166.256C755.494,165.547 755.3,165.314 756.5,164.855C757.077,164.634 756.937,164.516 757.5,164.286C758.309,163.956 796.971,134.002 800.39,131.353C826.227,111.335 861.087,83.78 927.591,33.625C964.34,5.91 964.17,5.713 967.513,3.517C970.748,1.392 970.419,1.048 971.5,0Z"
                        fill="rgb(2,128,130)"
                      />
                    </g>
                  </g>
                </svg>
              </div>
              <div>
                <span className="text-2xl font-bold tracking-tight text-white block">
                  Contagem+
                </span>
                <span className="text-[11px] font-medium uppercase tracking-widest text-emerald-200/80 block">
                  Ativação de Conta
                </span>
              </div>
            </div>

            <div className="space-y-4 pt-2">
              <p className="text-sm text-white/90 leading-relaxed font-normal">
                Você recebeu um convite individual da Presidência da Estaca para ativar seu acesso ao Contagem+.
              </p>

              <ul className="space-y-2.5 pt-1 text-xs text-white/85">
                <li className="flex items-center gap-2.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 shrink-0" />
                  <span>Seu login foi previamente configurado pela liderança.</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 shrink-0" />
                  <span>Cadastre um e-mail válido para segurança da conta.</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 shrink-0" />
                  <span>Crie uma senha pessoal segura e intransferível.</span>
                </li>
              </ul>
            </div>
          </div>

          <div className="relative z-10 pt-6 mt-4 border-t border-white/15 hidden md:block">
            <p className="text-xs text-emerald-100/70 italic leading-snug">
              &ldquo;Portanto, onde estiverem dois ou três reunidos em meu nome, aí estou eu no meio deles.&rdquo;
            </p>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* ÁREA DE CONTEÚDO / FORMULÁRIO                                             */}
        {/* ========================================================================= */}
        <div className="w-full md:w-7/12 p-6 sm:p-8 md:p-10 bg-surface flex flex-col justify-between">
          {isLoading ? (
            <div className="py-16 text-center space-y-3">
              <div className="w-8 h-8 border-3 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-sm text-on-surface-variant">
                Validando seu convite...
              </p>
            </div>
          ) : errorMessage ? (
            <div className="space-y-6 py-6 text-center">
              <div className="w-14 h-14 rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 mx-auto flex items-center justify-center">
                <MaterialSymbol name="warning" size={32} />
              </div>
              <div className="space-y-2">
                <h2 className="text-xl font-bold text-on-surface">
                  Convite Indisponível
                </h2>
                <p className="text-sm text-on-surface-variant max-w-sm mx-auto leading-relaxed">
                  {errorMessage}
                </p>
              </div>
              <div className="pt-4">
                <Link href="/login">
                  <PrimaryButton className="w-full py-2.5">
                    Ir para a tela de Login
                  </PrimaryButton>
                </Link>
              </div>
            </div>
          ) : isSuccess ? (
            <div className="space-y-6 py-8 text-center animate-in fade-in zoom-in-95 duration-200">
              <div className="w-16 h-16 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 mx-auto flex items-center justify-center">
                <MaterialSymbol name="check_circle" size={40} />
              </div>

              <div className="space-y-2">
                <h2 className="text-2xl font-bold text-on-surface">
                  Conta criada com sucesso
                </h2>
                <p className="text-base text-on-surface-variant">
                  Seu acesso ao Contagem+ está pronto.
                </p>
              </div>

              <div className="p-4 bg-surface-container-lowest rounded-2xl border border-outline-variant/30 text-xs text-on-surface-variant max-w-sm mx-auto text-left space-y-1">
                <p>
                  <strong>Usuário:</strong>{" "}
                  <span className="font-mono font-semibold text-on-surface">
                    {inviteData?.account.username}
                  </span>
                </p>
                <p>
                  <strong>E-mail de recuperação:</strong> {email}
                </p>
              </div>

              <div className="pt-4">
                <Link href="/login">
                  <PrimaryButton className="w-full py-3 text-base">
                    Ir para o login
                  </PrimaryButton>
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6">
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-on-surface">
                  Criar Minha Conta
                </h1>
                <p className="text-xs sm:text-sm text-on-surface-variant mt-1">
                  Confirme seus dados e defina sua senha pessoal de acesso.
                </p>
              </div>

              {/* Resumo do Acesso Concedido (Não editável) */}
              {inviteData && (
                <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/30 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-primary uppercase tracking-wider">
                    <MaterialSymbol name="badge" size={16} />
                    Resumo do Acesso Concedido
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-on-surface-variant block font-medium">Nome:</span>
                      <strong className="text-on-surface">{inviteData.account.memberName}</strong>
                    </div>

                    <div>
                      <span className="text-on-surface-variant block font-medium">Usuário:</span>
                      <strong className="text-on-surface font-mono">{inviteData.account.username}</strong>
                    </div>

                    <div>
                      <span className="text-on-surface-variant block font-medium">Chamado:</span>
                      <strong className="text-on-surface">{inviteData.account.callingTitle}</strong>
                    </div>

                    <div>
                      <span className="text-on-surface-variant block font-medium">Unidade / Estaca:</span>
                      <strong className="text-on-surface">
                        {inviteData.account.accessArea === "estaca"
                          ? "Estaca Contagem"
                          : inviteData.account.memberUnitName || "Unidade"}
                      </strong>
                    </div>

                    {inviteData.account.highCouncilDetails && (
                      <div className="col-span-2 pt-1 border-t border-outline-variant/20">
                        <span className="text-on-surface-variant block font-medium">Responsabilidades:</span>
                        <strong className="text-on-surface">
                          {inviteData.account.highCouncilDetails.responsibilities.join(", ")}
                        </strong>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Campos de Cadastro */}
              <div className="space-y-4">
                {/* E-mail */}
                <div className="space-y-1.5">
                  <Input
                    id={emailInputId}
                    type="email"
                    label="E-mail"
                    placeholder="seu.email@exemplo.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    iconLeft={<MaterialSymbol name="mail" size={20} className="text-on-surface-variant" />}
                  />
                  <p className="text-[11px] text-on-surface-variant leading-relaxed">
                    Este e-mail será utilizado para recuperação da sua conta caso você esqueça sua senha.
                  </p>
                </div>

                {/* Criar Senha */}
                <div className="space-y-1.5">
                  <Input
                    id={passwordInputId}
                    type={showPassword ? "text" : "password"}
                    label="Criar senha"
                    placeholder="Mínimo 6 caracteres"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    iconLeft={<MaterialSymbol name="lock" size={20} className="text-on-surface-variant" />}
                    iconRight={
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="text-on-surface-variant hover:text-on-surface p-1"
                      >
                        <MaterialSymbol
                          name={showPassword ? "visibility_off" : "visibility"}
                          size={20}
                        />
                      </button>
                    }
                  />
                </div>

                {/* Confirmar Senha */}
                <div className="space-y-1.5">
                  <Input
                    id={confirmPasswordInputId}
                    type={showConfirmPassword ? "text" : "password"}
                    label="Confirmar senha"
                    placeholder="Repita sua nova senha"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    iconLeft={<MaterialSymbol name="lock_clock" size={20} className="text-on-surface-variant" />}
                    iconRight={
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        className="text-on-surface-variant hover:text-on-surface p-1"
                      >
                        <MaterialSymbol
                          name={showConfirmPassword ? "visibility_off" : "visibility"}
                          size={20}
                        />
                      </button>
                    }
                  />
                </div>

                {/* Requisitos de Senha */}
                <div className="text-[11px] text-on-surface-variant bg-surface-container-lowest p-3 rounded-xl border border-outline-variant/30 space-y-1">
                  <p className="font-semibold text-on-surface">Requisitos de segurança:</p>
                  <ul className="list-disc pl-4 space-y-0.5">
                    <li className={password.length >= 6 ? "text-emerald-600 dark:text-emerald-400" : ""}>
                      No mínimo 6 caracteres
                    </li>
                    <li className={password && password === confirmPassword ? "text-emerald-600 dark:text-emerald-400" : ""}>
                      As duas senhas devem ser idênticas
                    </li>
                  </ul>
                </div>
              </div>

              {/* Botão de Finalização */}
              <div className="pt-2">
                <PrimaryButton
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-3 text-base flex items-center justify-center gap-2"
                >
                  <MaterialSymbol name="how_to_reg" size={20} />
                  {isSubmitting ? "Criando sua conta..." : "Criar minha conta"}
                </PrimaryButton>
              </div>
            </form>
          )}

          {/* Rodapé */}
          <div className="pt-6 border-t border-outline-variant/20 text-center">
            <Link
              href="/login"
              className="text-xs font-semibold text-on-surface-variant hover:text-primary transition-colors"
            >
              Já possui conta ativa? Entrar no Contagem+
            </Link>
          </div>
        </div>

      </div>
    </main>
  );
}
