"use client";

import { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/auth-provider';
import { db } from '@/lib/storage';
import { Input, PrimaryButton, MaterialSymbol, UnitIcon } from '@/components/design-system';
import { verifyUserPassword } from '@/lib/services/account-management';
import {
  getUserAccessSwitchInfo,
  switchActiveUnit,
  switchActiveToStake,
} from '@/lib/services/access-switching';
import { User } from '@/lib/types';

export default function Login() {
  const router = useRouter();
  const { login } = useAuth();
  const [username, setUsername] = useState('barreiro');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isConfidentialityAccepted, setIsConfidentialityAccepted] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Controle de etapa: credenciais ou escolha de base (Estaca vs Unidade)
  const [step, setStep] = useState<'credentials' | 'select_base'>('credentials');
  const [authenticatedStakeUser, setAuthenticatedStakeUser] = useState<User | null>(null);
  const [isSelecaoMode, setIsSelecaoMode] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('contagem_last_login_unit');
      if (saved) {
        setUsername(saved);
      }
    } catch {
      // Ignora erro de localStorage
    }

    // Se acessado diretamente via ?selecao=1 do menu da liderança
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('selecao') === '1') {
        const currentRaw = localStorage.getItem('auth_user');
        const stakeRaw = localStorage.getItem('contagem_stake_user');
        let candidate: User | null = null;
        if (stakeRaw) {
          candidate = JSON.parse(stakeRaw);
        } else if (currentRaw) {
          const u: User = JSON.parse(currentRaw);
          if (u.role === 'estaca') candidate = u;
        }
        if (!candidate) {
          candidate = db.getUser('estaca') || null;
        }
        if (candidate) {
          setAuthenticatedStakeUser(candidate);
          setIsSelecaoMode(true);
          setStep('select_base');
        }
      }
    }
  }, []);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const targetUsername = username.trim().replace(/^@+/, '');
    const targetPassword = password.trim();

    if (!targetUsername) {
      setError('Por favor, informe seu usuário.');
      return;
    }

    if (!targetPassword) {
      setError('Por favor, digite a senha.');
      return;
    }

    const targetAccount = db.getUserAccountByUsername(targetUsername);
    if (targetAccount && targetAccount.status === 'inactive') {
      setError('Esta conta foi desativada pela liderança da Estaca. Entre em contato com a administração para reativar seu acesso.');
      return;
    }

    if (!verifyUserPassword(targetUsername, targetPassword)) {
      setError('Senha incorreta. Verifique suas credenciais.');
      return;
    }

    if (!isConfidentialityAccepted) {
      setError('É necessário confirmar a ciência sobre a confidencialidade dos dados para continuar.');
      return;
    }

    setIsSubmitting(true);
    try {
      const success = login(targetUsername);
      if (success) {
        if (typeof window !== 'undefined') {
          localStorage.setItem('contagem_last_login_unit', targetUsername);
        }
        const loggedUser = db.getUser(targetUsername);
        const userAccount = db.getUserAccountByUsername(targetUsername);
        const isStakeLeader =
          loggedUser?.role === 'estaca' ||
          userAccount?.accessArea === 'estaca' ||
          targetUsername.toLowerCase() === 'estaca';

        if (isStakeLeader && loggedUser) {
          // Líder da Estaca: direcionado para a tela de escolha de base
          setAuthenticatedStakeUser(loggedUser);
          setStep('select_base');
          setIsSubmitting(false);
        } else {
          // Líder de unidade que cuida de apenas uma unidade: direcionado diretamente
          const destination = '/unidade/dashboard';
          window.location.href = destination;
        }
      } else {
        setError('Usuário não encontrado. Digite sua unidade ou estaca.');
        setIsSubmitting(false);
      }
    } catch (err) {
      console.error('Erro no login:', err);
      setError('Ocorreu um erro ao entrar. Tente novamente.');
      setIsSubmitting(false);
    }
  };

  const switchInfo = useMemo(() => {
    return getUserAccessSwitchInfo(authenticatedStakeUser);
  }, [authenticatedStakeUser]);

  const availableUnits = useMemo(() => {
    return switchInfo.responsibleUnits.length > 0
      ? switchInfo.responsibleUnits
      : db.getUnits().filter(u => u.active !== false);
  }, [switchInfo]);

  return (
    <main className="min-h-screen bg-slate-100/80 dark:bg-background flex flex-col items-center justify-center p-3 sm:p-4 md:p-6">
      {/* Container principal responsivo: no desktop é split card (2 colunas), no mobile é empilhado */}
      <div className="w-full max-w-md md:max-w-4xl bg-surface rounded-2xl sm:rounded-3xl shadow-xl border border-outline-variant/30 overflow-hidden flex flex-col md:flex-row transition-all duration-300">
        
        {/* ========================================================================= */}
        {/* HERO / BANNER (ÁREA ONDE UMA IMAGEM PODERÁ SER INSERIDA POSTERIORMENTE)   */}
        {/* ========================================================================= */}
        <div className="relative w-full md:w-5/12 bg-gradient-to-br from-[#01575a] via-[#026c70] to-[#003638] text-white p-4 sm:p-6 md:p-8 lg:p-10 flex flex-col justify-between overflow-hidden">
          
          {/* Espaço reservado para imagem de fundo personalizada */}
          {/* Para inserir uma imagem no futuro, descomente a tag <img> abaixo ou configure o background: */}
          {/* 
          <img 
            src="/images/login-banner.jpg" 
            alt="Contagem+" 
            className="absolute inset-0 w-full h-full object-cover mix-blend-overlay opacity-30 pointer-events-none" 
          /> 
          */}

          {/* Formas geométricas / iluminação ambiente sutil */}
          <div className="absolute -top-16 -right-16 w-56 h-56 rounded-full bg-white/10 blur-3xl pointer-events-none" />
          <div className="absolute -bottom-16 -left-16 w-56 h-56 rounded-full bg-teal-400/15 blur-3xl pointer-events-none" />

          {/* Conteúdo do Banner */}
          <div className="relative z-10 space-y-4 sm:space-y-6">
            {/* Logo Marca estilizada (modelo similar ao 'Inter' do exemplo) */}
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-white/15 backdrop-blur-md border border-white/25 flex items-center justify-center p-1.5 shadow-sm">
                <svg width="100%" height="100%" viewBox="0 0 1254 1254" version="1.1" xmlns="http://www.w3.org/2000/svg" style={{ fillRule: "evenodd", clipRule: "evenodd", strokeLinejoin: "round", strokeMiterlimit: 2 }}>
                  <g>
                    <g id="Fundo" transform="matrix(1.224609,0,0,1.224609,0,0)">
                      <path d="M1023.999,217.5L1023.999,1023.999C1021.76,1024.745 1021.69,1023.999 994.5,1023.999L-0,1023.999C-1.061,1022.939 0,1021 0,1019.5L0,719.5C0.542,719.447 1.074,719.788 1.616,719.735C3.036,719.597 46.332,685.8 190.236,584.119C199.373,577.663 295.084,510.036 304.239,503.128C311.496,497.652 421.965,418.368 432.213,411.013C462.467,389.299 491.065,367.82 496.141,364.007C595.534,289.353 673.798,228.258 690.209,216.108C694.516,212.919 694.248,212.627 743.412,175.398C751.998,168.897 752.212,168.98 753.455,166.233L754.462,166.256C757.08,166.162 756.945,166.64 759.578,167.113C761.816,167.515 779.409,170.678 787.534,172.307C829.987,180.818 879.756,190.039 900.564,194.19C929.512,199.964 956.689,205.171 961.573,206.106C1018.95,217.1 1018.938,217.099 1023.999,217.5Z" fill="rgb(1,109,112)"/>
                      <path d="M-0,719.5L0,391.5C2.408,390.828 228.431,297.121 266.432,282.318C269.603,281.083 331.279,255.858 388.303,233.069C464.122,202.769 463.825,202.167 539.687,171.967C545.692,169.576 612.236,143.085 614.48,141.429C614.838,141.164 615.152,140.841 615.51,140.576C617.325,140.218 617.905,140.638 621.382,139.078C621.873,139.547 621.975,140.332 622.466,140.801C623.004,141.316 631.725,142.872 632.537,143.017C637.578,143.916 658.217,147.597 695.463,154.714C748.918,164.927 748.98,164.7 753.455,166.233C752.212,168.98 751.998,168.897 743.412,175.398C694.248,212.627 694.516,212.919 690.209,216.108C673.798,228.258 595.534,289.353 496.141,364.007C491.065,367.82 462.467,389.299 432.213,411.013C421.965,418.368 311.496,497.652 304.239,503.128C295.084,510.036 199.373,577.663 190.236,584.119C46.332,685.8 3.036,719.597 1.616,719.735C1.074,719.788 0.542,719.447 -0,719.5Z" fill="rgb(1,122,124)"/>
                      <path d="M0,391.5L0,17.5C8.617,18.453 284.983,73.31 314.517,79.428C589.264,136.344 589.609,134.565 613.488,139.564C614.162,139.901 614.836,140.238 615.51,140.576C615.152,140.841 614.838,141.164 614.48,141.429C612.236,143.085 545.692,169.576 539.687,171.967C463.825,202.167 464.122,202.769 388.303,233.069C331.279,255.858 269.603,281.083 266.432,282.318C228.431,297.121 2.408,390.828 0,391.5Z" fill="rgb(4,143,143)"/>
                      <path d="M966.5,0C962.877,3.687 962.203,2.459 957.455,4.392C885.292,33.775 884.752,32.312 812.605,61.752C795.558,68.708 628.245,134.967 621.382,139.078C617.905,140.638 617.325,140.218 615.51,140.576C614.836,140.238 614.162,139.901 613.488,139.564C589.609,134.565 589.264,136.344 314.517,79.428C284.983,73.31 8.617,18.453 0,17.5L0,0C1.364,-0.758 1.492,0 19.5,0L966.5,0Z" fill="rgb(26,164,160)"/>
                      <path d="M971.5,0L1023.999,0C1024.756,1.364 1023.999,1.492 1023.999,19.5L1023.999,217.5C1018.938,217.099 1018.95,217.1 961.573,206.106C956.689,205.171 929.512,199.964 900.564,194.19C879.756,190.039 829.987,180.818 787.534,172.307C779.409,170.678 761.816,167.515 759.578,167.113C756.945,166.64 757.08,166.162 754.462,166.256C755.494,165.547 755.3,165.314 756.5,164.855C757.077,164.634 756.937,164.516 757.5,164.286C758.309,163.956 796.971,134.002 800.39,131.353C826.227,111.335 861.087,83.78 927.591,33.625C964.34,5.91 964.17,5.713 967.513,3.517C970.748,1.392 970.419,1.048 971.5,0Z" fill="rgb(2,128,130)"/>
                      <path d="M966.5,0L971.5,0C970.419,1.048 970.748,1.392 967.513,3.517C964.17,5.713 964.34,5.91 927.591,33.625C861.087,83.78 826.227,111.335 800.39,131.353C796.971,134.002 758.309,163.956 757.5,164.286C756.937,164.516 757.077,164.634 756.5,164.855C755.3,165.314 755.494,165.547 754.462,166.256L753.455,166.233C748.98,164.7 748.918,164.927 695.463,154.714C658.217,147.597 637.578,143.916 632.537,143.017C631.725,142.872 623.004,141.316 622.466,140.801C621.975,140.332 621.873,139.547 621.382,139.078C628.245,134.967 795.558,68.708 812.605,61.752C884.752,32.312 885.292,33.775 957.455,4.392C962.203,2.459 962.877,3.687 966.5,0Z" fill="rgb(4,142,143)"/>
                    </g>
                    <g transform="matrix(0.962157,0,0,0.962157,169.622561,193.517023)">
                      <path d="M443.506,3.039C465.885,2.846 465.85,3.575 469.445,3.951C473.209,4.346 474.954,3.571 479.413,4.762C480.193,4.971 480.213,4.476 489.437,5.969C498.666,7.462 504.247,8.073 505.54,8.214C507.987,8.482 542.971,15.602 557.525,20.437C581.62,28.441 594.56,32.625 630.354,50.782C633.019,52.134 632.723,52.589 640.534,56.443C641.725,57.032 641.359,57.605 654.713,65.097C661.006,68.628 668.814,75.028 671.537,76.442C673.466,77.443 672.956,78.087 675.538,79.44C677.489,80.463 676.983,81.086 679.539,82.439C680.454,82.922 686.846,88.548 688.539,89.44C688.715,89.533 713.286,110.076 716.909,116.257C720.894,123.054 721.679,124.126 722.151,124.771C723.163,126.152 725.327,132.766 725.56,133.476C728.243,141.676 728.75,157.732 724.937,165.693C724.12,167.397 723.225,171.711 719.253,177.35C718.492,178.431 712.217,188.213 702.355,193.218C687.705,200.654 686.897,198.011 681.522,199.565C679.482,200.155 665.41,199.458 658.306,195.92C653.666,193.609 648.884,191.93 641.776,185.208C639.986,183.516 639.616,184.028 635.79,180.209C633.904,178.327 632.965,176.827 630.462,175.558C629.367,175.002 625.226,169.955 620.464,167.556C620.463,167.555 608.873,158.441 604.648,156.22C601.862,154.754 601.001,153.296 595.466,150.556C593.254,149.461 593.76,148.619 568.3,135.923C563.21,133.385 562.887,134.019 552.3,128.939C549.611,127.648 523.551,119 520.596,118.244C473.734,106.254 454.496,108.518 449.582,107.243C449.358,107.185 427.927,106.329 423.519,107.558C420.609,108.369 414.641,107.135 409.518,108.555C407.458,109.126 405.202,108.217 400.519,109.558C397.645,110.381 377.718,110.096 333.582,124.826C324.273,127.933 295.6,139.83 291.229,143.155C289.62,144.379 280.205,148.118 276.227,151.155C275.745,151.523 257.902,161.781 247.222,170.157C243.242,173.278 243.086,172.969 239.214,176.164C238.997,176.343 238.26,176.174 234.638,179.649C232.469,181.73 232.139,181.282 228.637,184.647C227.434,185.802 226.899,185.418 222.652,189.657C220.126,192.179 220.194,192.163 217.345,194.263C214.548,196.324 185.806,225.585 183.921,228.759C182.038,231.928 181.21,231.268 179.557,234.536C178.884,235.866 178.235,235.37 168.255,249.347C165.746,252.861 165.79,252.826 163.261,256.35C160.904,259.634 151.595,274.441 150.261,276.354C147.92,279.71 144.05,287.537 143.557,288.534C143.082,289.496 142.752,289.301 137.228,300.362C131.762,311.308 119.673,342.803 117.236,352.401C114.11,364.717 111.34,373.17 109.801,383.545C108.759,390.577 108.136,390.417 107.041,397.44C106.373,401.722 103.303,431.197 103.245,431.418C103.063,432.114 102.084,470.186 103.557,475.482C104.404,478.528 103.094,485.339 104.563,490.479C105.175,492.622 104.304,495.102 105.566,499.478C106.122,501.405 105.217,501.855 106.559,506.48C107.098,508.337 106.255,509.011 107.566,513.477C108.34,516.114 107.588,516.213 108.568,519.476C108.743,520.059 109.708,527.414 111.565,533.476C111.64,533.721 113.782,544.976 121.573,568.472C124.288,576.657 137.22,608.599 141.155,613.771C142.383,615.386 145.104,622.785 148.155,626.773C150.3,629.577 152.199,636.182 164.16,650.788C164.667,651.407 164.328,651.649 170.159,658.788C170.338,659.008 172.735,663.214 176.203,666.788C176.757,667.359 176.294,667.748 182.647,674.363C183.713,675.473 183.669,676.372 187.653,680.352C191.271,683.968 190.707,684.406 194.651,688.35C215.424,709.119 215.272,709.285 217.539,710.441C219.462,711.421 221.993,715.589 225.538,717.442C227.413,718.421 226.519,719.494 246.346,733.746C303.282,774.676 347.821,783.555 362.407,787.756C363.433,788.052 363.532,787.433 375.41,790.757C376.487,791.058 381.033,791.253 386.41,792.757C387.657,793.105 387.708,792.685 402.441,794.962C404.123,795.222 443.175,798.746 451.482,796.445C454.53,795.601 461.203,796.91 466.482,795.444C468.556,794.869 470.762,795.796 475.481,794.442C476.882,794.04 479.524,794.583 483.479,793.436C484.281,793.203 493.569,792.158 494.447,792.059C495.417,791.95 522.901,785.994 531.417,783.169C574.719,768.798 575.953,766.161 601.268,753.062C601.938,752.715 601.698,752.341 609.285,748.09C634.973,733.697 663.692,706.997 664.345,706.344C689.682,681.025 689.149,680.552 691.351,678.354C697.63,672.089 700.916,664.092 717.643,655.782C718.387,655.412 719.343,654.938 727.475,652.431C729.469,651.816 743.273,649.934 751.523,652.437C763.491,656.067 763.288,656.618 770.348,661.737C790.108,676.068 790.287,702.007 788.239,709.409C788.036,710.14 787.861,717.316 780.905,729.715C776.197,738.105 769.241,743.261 767.559,746.538C766.537,748.528 760.424,752.953 758.559,756.539C758.047,757.523 743.491,771.909 734.683,780.684C733.406,781.956 733.474,781.964 732.212,783.209C716.503,798.699 688.093,819.618 680.734,823.918C677.773,825.647 677.898,826.694 669.744,830.943C668.819,831.425 669.129,831.875 658.731,837.922C650.437,842.745 650.848,843.366 623.695,856.913C602.025,867.725 561.198,882.418 543.562,885.922C539.494,886.73 539.033,887.743 530.554,888.942C526.732,889.482 517.449,892.596 502.548,893.949C502.175,893.983 500.001,894.752 499.541,894.788C488.79,895.641 488.896,896.169 484.535,896.769C481.749,897.153 478.181,896.247 473.52,897.56C470.353,898.452 460.799,897.104 455.518,898.557C454.904,898.726 430.522,899.523 425.581,898.244C422.758,897.513 411.777,898.625 406.586,897.24C403.505,896.418 401.923,897.664 396.586,896.24C395.729,896.011 395.724,896.636 385.561,895.038C382.052,894.485 382.104,894.607 378.563,894.03C374.188,893.318 370.189,892.877 369.458,892.797C368.067,892.643 340.288,887.171 335.469,885.583C330.817,884.05 309.719,879.001 303.309,875.938C302.215,875.415 284.144,869.142 282.474,868.563C273.976,865.613 232.407,845.717 227.343,841.708C226.63,841.144 218.098,836.361 217.288,835.907C213.173,833.6 187.983,817.439 176.329,807.706C175.829,807.289 172.029,804.533 171.653,804.261C162.446,797.585 163.25,796.55 159.461,794.559C157.522,793.54 155.88,790.321 152.462,788.558C150.468,787.53 142.937,778.34 139.46,776.56C137.69,775.654 109.142,746.777 95.741,728.346C90.231,720.768 69.251,697.561 43.783,646.357C42.246,643.266 41.911,640.948 37.787,633.359C35.466,629.087 16.892,579.921 14.067,560.557C13.478,556.523 11.517,554.634 10.053,541.552C10.008,541.147 9.716,541.284 9.06,536.552C9.004,536.148 8.727,536.262 8.068,531.551C8.007,531.116 7.253,529.021 7.216,528.54C7.117,527.265 7.597,526.542 6.442,522.519C6.219,521.74 5.038,506.633 4.442,504.519C3.653,501.716 4.879,498.619 3.442,493.519C2.534,490.295 3.913,479.845 2.442,474.518C2.183,473.582 1.435,438.638 2.756,433.582C3.531,430.617 2.393,421.805 3.76,416.584C4.508,413.727 3.358,410.839 4.761,405.587C4.99,404.73 4.358,404.727 5.965,394.561C6.523,391.032 6.406,391.063 6.968,387.562C7.764,382.596 8.15,378.271 8.222,377.46C8.233,377.33 10.108,369.703 11.186,362.451C11.732,358.78 19.917,326.054 25.438,309.476C35.218,280.11 54.477,239.425 59.292,233.343C59.731,232.789 68.373,216.848 72.743,210.65C74.01,208.854 77.484,202.637 81.74,196.65C87.935,187.934 103.619,162.948 132.778,133.778C138.54,128.015 138.035,127.593 144.31,122.284C148.791,118.492 149.987,115.364 157.655,109.74C161.452,106.956 167.355,100.396 180.652,90.738C183.068,88.983 189.978,83.173 195.262,80.081C199.951,77.337 209.442,70.604 210.652,69.746C222.234,61.529 268.692,35.944 304.477,24.439C317.903,20.123 317.995,20.668 331.478,16.441C332.737,16.046 332.884,16.737 347.479,12.441C347.962,12.299 353.602,11.586 357.479,10.441C359.509,9.842 359.58,10.404 361.596,9.767C365.048,8.677 397.922,4.601 398.481,4.442C401.042,3.717 403.592,4.83 408.48,3.438C411.689,2.525 423.113,3.912 428.482,2.444C432.004,1.481 442.314,2.878 443.506,3.039ZM452.649,419.877C466.759,420.377 492.194,428.586 510.228,446.476C514.905,451.116 528.244,462.344 536.44,488.533C536.489,488.689 537.977,495.609 539.528,500.944C540.168,503.146 539.242,505.603 540.559,510.249C540.884,511.395 540.88,511.387 540.877,730.444C540.877,737.653 542.59,741.75 530.232,744.306C529.505,744.457 515.673,749.277 509.547,750.502C497.798,752.852 494.997,754.595 482.662,755.71C481.866,755.781 480.659,756.577 478.495,756.643C474.838,756.754 474.828,756.371 471.262,757.378C471.09,757.426 432.608,760.145 424.813,758.088C419.972,756.811 419.736,758.863 399.98,755.812C399.654,755.762 389.423,754.616 388.505,754.513C385.023,754.123 350.74,746.545 341.829,742.266C339.571,741.181 336.559,741.41 336.458,737.705C336.433,736.779 336.337,519 336.497,511.29C336.587,506.95 341.076,486.672 344.395,480.435C349.729,470.411 349.061,470.088 355.719,460.809C363.737,449.633 367.296,447.284 379.541,437.226C380.847,436.152 387.595,432.662 388.31,432.292C390.576,431.12 390.375,430.812 392.795,429.905C394.704,429.19 402.052,424.621 415.362,421.977C415.949,421.86 419.798,421.096 422.639,420.276C424.12,419.849 426.749,420.432 430.906,419.235C436.598,417.595 450.926,419.632 452.649,419.877ZM724.5,290.034C727.918,289.923 728.261,289.836 728.579,289.756C733.999,288.394 773.366,289.728 776.323,289.002C778.42,288.488 778.053,287.495 778.062,247.5C778.066,227.222 776.391,216.308 788.784,203.781C795.092,197.406 795.61,198.155 797.646,196.743C805.668,191.181 818.461,191.856 820.519,192.442C823.475,193.284 823.683,192.394 826.363,193.787C833.762,197.633 840.547,197.957 848.219,213.64C851.68,220.714 850.622,222.292 851.24,224.587C852.992,231.1 850.865,287.069 852.404,288.591C854.088,290.255 899.712,288.144 905.419,289.758C910.17,291.101 927.469,286.033 940.26,303.653C942.814,307.171 943.312,306.87 944.56,310.474C950.27,326.959 947.595,329.827 946.923,334.551C946.404,338.2 945.958,338.007 944.82,341.59C942.918,347.578 936.653,353.996 935.538,354.559C932.797,355.942 933.325,356.678 931.534,357.556C927.676,359.447 927.593,359.062 923.692,360.934C921.197,362.131 921.056,361.511 918.409,362.237C913.571,363.566 894.646,362.687 876.5,362.924C854.301,363.214 851.929,362.042 851.892,366.507C851.328,433.968 855.6,437.029 839.217,453.214C825.728,466.541 807.927,462.66 804.471,461.578C794.985,458.607 794.633,457.162 794.259,456.947C793.558,456.544 787.86,453.267 786.441,450.539C785.032,447.829 784.34,448.337 783.445,446.534C778.02,435.608 777.998,434.549 777.994,421.5C777.977,364.705 778.261,364.01 776.602,363.299C774.246,362.29 713.709,363.528 710.482,362.554C701.835,359.942 693.294,356.838 687.083,345.714C682.28,337.111 683.5,336.124 682.756,333.413C679.565,321.782 686.538,308.469 687.841,306.772C700.093,290.813 707.8,289.66 724.5,290.034ZM615.959,492.235C617.037,492.24 628.067,492.297 629.435,492.412C629.97,492.457 632.154,493.232 632.546,493.274C633.469,493.372 638.052,493.863 643.891,495.739C644.022,495.781 656.467,501.927 657.022,502.355C657.387,502.636 660.243,504.837 661.701,505.697C665.831,508.135 677,520.559 677.004,520.569C681.624,529.936 690.696,536.923 690.783,568.154C690.899,610.08 690.307,610.179 689.055,612.455C681.295,626.562 681.574,626.715 680.725,627.826C678.858,630.269 679.462,630.587 677.624,632.995C668.917,644.397 668.426,650.731 636.331,682.59C620.355,698.448 590.49,717.426 587.051,719.131C582.039,721.616 582.315,722.019 581.882,722.232C572.214,726.983 566.729,730.168 565.308,730.184C561.947,730.22 562.887,723.645 562.887,718.039C562.887,519.462 562.897,519.47 563.187,518.517C563.874,516.253 583.41,491.242 615.959,492.235ZM260.369,492.225C261.2,492.229 271.708,492.23 272.818,492.396C275.946,492.865 275.865,493.125 279.023,493.431C281.505,493.671 295.799,499.36 298.334,501.321C306.388,507.55 306.397,507.435 307.032,508.043C314.007,514.718 314.462,515.07 314.463,524.74C314.47,710.204 314.671,710.198 314.458,726.323C314.43,728.481 314.182,728.831 312.056,728.8C306.612,728.72 275.444,708.627 275.128,708.381C271.24,705.354 262.779,700.135 259.636,697.06C257.759,695.224 257.531,695.596 255.5,693.916C255.051,693.544 250.114,689.46 249.893,689.248C242.974,682.582 237.212,680.129 212.139,649.518C209.893,646.776 196.383,626.399 196.224,626.076C190.305,613.986 187.263,614.752 187.568,602.267C187.891,589.043 186.579,559.584 188.975,551.591C189.746,549.02 189.197,548.967 190.015,546.423C198.188,521.009 204.93,519.545 207.59,514.361C208.212,513.149 216.362,506.502 217.732,505.695C227.684,499.832 235.099,491.806 260.369,492.225ZM432.984,231.756C434.565,231.527 434.506,231.552 436.079,231.116C439.849,230.068 461.038,230.69 479.365,239.734C485.429,242.727 497.865,251.809 499.579,254.674C502.944,260.303 506.091,258.174 516.439,278.868C525.621,297.233 524.225,317.267 524.017,318.021C523.401,320.259 522.537,329.627 521.955,331.463C519.759,338.403 518.184,344.32 515.399,349.898C513.921,352.859 513.509,352.562 512.008,355.459C507.257,364.625 504.805,364.51 502.685,367.894C499.089,373.634 496.47,374.011 493.699,376.619C487.074,382.855 486.222,381.597 482.767,384.362C475.922,389.838 457.43,395.014 449.576,395.829C418.623,399.038 395.703,382.571 391.808,379.772C387.529,376.698 387.654,376.543 387.26,376.312C381.667,373.036 373.033,361.551 372.984,361.454C371.338,358.201 369.496,355.554 369.156,355.065C364.86,348.891 363.871,344.143 362.972,341.671C356.88,324.924 357.669,305.666 359.537,299.373C360.926,294.694 360.444,294.605 360.572,294.203C364.787,280.984 366.058,279.894 369.197,273.703C375.017,262.225 385.906,251.556 387.474,250.752C389.658,249.631 408.373,232.503 432.984,231.756ZM260.363,356.807C265.14,356.16 265.144,356.093 265.556,356.196C271.532,357.684 271.699,356.612 273.829,357.223C281.672,359.473 282.739,359.023 288.133,361.707C297.914,366.571 297.385,367.395 299.689,368.593C301.791,369.686 311.273,380.382 312.112,382.055C320.709,399.184 321.228,400.174 320.689,421.389C320.61,424.487 316.721,437.303 315.895,438.798C312.614,444.733 312.206,444.437 310.424,447.467C307.744,452.026 306.239,450.835 303.848,455.524C303.174,456.846 293.875,463.617 293.484,463.81C285.005,467.997 278.672,472.341 262.439,472.388C258.335,472.4 258.488,471.67 256.191,471.471C249.827,470.917 249.992,470.363 243.77,469.23C241.583,468.832 228.069,461.542 226.556,460.301C220.388,455.247 220.318,455.112 219.996,454.49C218.658,451.906 195.402,431.161 207.326,395.442C208.98,390.486 214.92,380.704 215.236,380.321C221.088,373.24 221.357,373.101 222.084,372.727C225.436,371.002 225.302,369.624 227.251,368.589C229.707,367.284 229.182,366.6 231.393,365.495C243.609,359.391 248.222,356.643 260.363,356.807ZM557.599,414.136C557.607,413.389 557.685,405.901 558.011,404.81C558.159,404.314 559.404,400.144 559.724,398.567C561.701,388.818 572.924,367.494 597.323,359.276C617.172,352.591 633.61,358.998 636.723,360.042C644.223,362.555 653.599,369.853 654.348,370.571C662.822,378.695 661.519,379.718 665.779,385.036C668.78,388.781 672.998,402.956 673.121,403.751C676.15,423.377 670.283,433.439 669.446,435.731C667.456,441.183 666.94,440.895 664.252,446.027C662.816,448.768 660.545,450.357 659.804,451.61C654.781,460.108 638.58,467.645 637.694,467.955C617.484,475.026 612.154,472.341 600.398,470.269C594.405,469.212 581.243,462.531 574.913,456.214C555.657,436.993 557.549,418.05 557.599,414.136Z" fill="rgb(253,253,253)" fillOpacity={1}/>
                    </g>
                  </g>
                </svg>
              </div>
              <div>
                <span className="text-2xl font-bold tracking-tight text-white block">Contagem+</span>
                <span className="text-[11px] font-medium uppercase tracking-widest text-emerald-200/80 block">Estaca Contagem</span>
              </div>
            </div>

            {/* Texto de apresentação do ambiente */}
            <div className="space-y-4 pt-2">
              <p className="text-sm text-white/90 leading-relaxed font-normal">
                Acesse o sistema com seu usuário e senha. Após o login, se necessário, você poderá selecionar a unidade de trabalho.
              </p>

              {/* Tópicos com pontos sutis */}
              <ul className="space-y-2.5 pt-1 text-xs text-white/85">
                <li className="flex items-center gap-2.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 shrink-0" />
                  <span>Caso tenha dúvidas, contate o suporte.</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 shrink-0" />
                  <span>Em caso de bloqueio, contate o gestor do sistema.</span>
                </li>
              </ul>
            </div>
          </div>

          {/* Citação ou detalhe inferior no banner */}
          <div className="relative z-10 pt-6 mt-4 border-t border-white/15 hidden md:block">
            <p className="text-xs text-emerald-100/70 italic leading-snug">
              &ldquo;Eu sou o bom pastor, e conheço as minhas ovelhas.&rdquo;
            </p>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* FORMULÁRIO DE AUTENTICAÇÃO                                               */}
        {/* ========================================================================= */}
        <div className="w-full md:w-7/12 p-4 sm:p-6 md:p-8 lg:p-10 bg-surface flex flex-col justify-between">
          {step === 'credentials' ? (
            <div>
              {/* Título e subtítulo */}
              <h1 className="text-2xl sm:text-3xl font-bold text-on-surface tracking-tight">
                Entrar
              </h1>
              <p className="text-sm text-on-surface-variant mt-1.5 mb-4 sm:mb-6">
                Informe suas credenciais para acessar o ambiente Contagem+.
              </p>

              <form onSubmit={handleLogin} noValidate className="space-y-4 sm:space-y-5">
                {/* Alerta de erro com visual suave */}
                {error && (
                  <div 
                    role="alert" 
                    className="p-3.5 bg-error-container/50 border border-error-container text-error-deep rounded-xl text-sm font-medium flex items-center gap-2.5 animate-fadeIn"
                  >
                    <MaterialSymbol name="error" size={20} className="text-error shrink-0" />
                    <span className="flex-1 leading-snug">{error}</span>
                  </div>
                )}

                {/* Campo USUÁRIO (sem seta de expansão e com label padrão) */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-on-surface uppercase tracking-wider" htmlFor="username">
                    USUÁRIO
                  </label>
                  <div className="relative">
                    <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-on-surface-variant flex items-center justify-center pointer-events-none z-10">
                      <MaterialSymbol name="person" size={20} />
                    </div>
                    <input
                      id="username"
                      type="text"
                      autoComplete="username"
                      placeholder="Digite seu usuário"
                      value={username}
                      onChange={(e) => {
                        setUsername(e.target.value);
                        if (error) setError('');
                      }}
                      className="w-full h-12 pl-11 pr-4 rounded-xl border border-outline-variant bg-surface text-on-surface placeholder:text-on-surface-variant/60 text-base focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all outline-none"
                    />
                  </div>
                </div>

                {/* Campo SENHA com a MESMA fonte da palavra USUÁRIO e cadeado preenchido */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-on-surface uppercase tracking-wider" htmlFor="password">
                    SENHA
                  </label>
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Digite sua senha"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError('');
                    }}
                    className="h-12 text-base"
                    // Ícone de cadeado PREENCHIDO
                    iconLeft={<MaterialSymbol name="lock" filled size={20} className="text-on-surface-variant" />}
                    iconRight={
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        tabIndex={-1}
                        className="p-1.5 text-on-surface-variant hover:text-on-surface transition-colors flex items-center justify-center rounded-lg"
                        title={showPassword ? "Ocultar senha" : "Ver senha"}
                        aria-label={showPassword ? "Ocultar senha" : "Ver senha"}
                      >
                        <MaterialSymbol name={showPassword ? "visibility_off" : "visibility"} size={20} />
                      </button>
                    }
                  />

                  <div className="flex items-center justify-between pt-1">
                    <span className="text-xs text-on-surface-variant">
                      Senha padrão: <strong className="text-primary font-mono font-semibold">1234</strong>
                    </span>
                    <a 
                      href={`https://wa.me/5531983431316?text=${encodeURIComponent('Olá Irmão, tudo bom? Esqueci a senha para acessar o Contagem+, pode me passar a senha novamente?')}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-semibold text-primary hover:underline"
                    >
                      Esqueceu a senha?
                    </a>
                  </div>
                </div>

                {/* Caixa de seleção de ciência de confidencialidade (conforme Manual Geral) */}
                <label 
                  htmlFor="confidentiality" 
                  className="flex items-start gap-3 p-3.5 rounded-xl border border-outline-variant/40 bg-surface-container-lowest/60 hover:bg-surface-container-lowest transition-colors cursor-pointer select-none"
                >
                  <input
                    type="checkbox"
                    id="confidentiality"
                    checked={isConfidentialityAccepted}
                    onChange={(e) => {
                      setIsConfidentialityAccepted(e.target.checked);
                      if (error) setError('');
                    }}
                    className="mt-0.5 w-4 h-4 rounded border-outline-variant text-primary focus:ring-primary/20 accent-primary cursor-pointer shrink-0"
                  />
                  <span className="text-xs text-on-surface-variant leading-relaxed font-normal">
                    Estou ciente que este aplicativo não é oficial e que os dados não devem ser compartilhados.
                  </span>
                </label>

                {/* Botão de Entrar */}
                <PrimaryButton 
                  type="submit" 
                  isLoading={isSubmitting}
                  className="w-full h-12 text-base font-semibold shadow-sm flex items-center justify-center gap-2 mt-3"
                >
                  {!isSubmitting && <MaterialSymbol name="login" size={20} />}
                  <span>Entrar</span>
                </PrimaryButton>
              </form>
            </div>
          ) : (
            <div>
              {/* Título e subtítulo da seleção de base */}
              <h1 className="text-2xl sm:text-3xl font-bold text-on-surface tracking-tight" id="title-escolha-base">
                Escolha a base para acessar
              </h1>
              <p className="text-sm text-on-surface-variant mt-1.5 mb-5">
                Selecione se deseja acessar como Estaca ou em uma unidade específica.
              </p>

              <div className="space-y-3">
                {/* Opção 1: Base Estaca Contagem */}
                <div
                  onClick={() => {
                    if (authenticatedStakeUser) {
                      localStorage.removeItem('contagem_stake_user');
                      localStorage.setItem('auth_user', JSON.stringify(authenticatedStakeUser));
                    }
                    window.location.href = '/estaca/inicio';
                  }}
                  className="p-3.5 sm:p-4 rounded-2xl border border-primary/40 bg-primary/5 hover:bg-primary/10 hover:border-primary transition-all cursor-pointer flex items-center justify-between group shadow-sm"
                  id="card-base-estaca"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-primary text-on-primary flex items-center justify-center shrink-0 shadow-sm">
                      <MaterialSymbol name="admin_panel_settings" size={24} />
                    </div>
                    <div>
                      <h2 className="font-bold text-on-surface text-base group-hover:text-primary transition-colors leading-snug">
                        Estaca Contagem
                      </h2>
                      <span className="text-xs text-on-surface-variant block mt-0.5 font-medium">
                        Sede Administrativa · Painel Geral
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 text-primary text-sm font-semibold">
                    <span className="hidden sm:inline">Acessar</span>
                    <MaterialSymbol name="arrow_forward" size={18} className="group-hover:translate-x-0.5 transition-transform" />
                  </div>
                </div>

                {/* Divisor com título */}
                <div className="pt-2 flex items-center justify-between">
                  <span className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                    Unidades Disponíveis ({availableUnits.length})
                  </span>
                </div>

                {/* Lista de Unidades */}
                <div className="space-y-2 max-h-[290px] overflow-y-auto pr-1">
                  {availableUnits.map((unit) => {
                    const isRamo = unit.name.toLowerCase().startsWith('ramo');

                    return (
                      <div
                        key={unit.id}
                        onClick={() => {
                          switchActiveUnit(unit.id);
                        }}
                        className="p-3 rounded-xl border border-outline-variant/30 hover:border-primary/50 hover:bg-surface-container-low transition-all cursor-pointer flex items-center justify-between group"
                        id={`card-unit-${unit.id}`}
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-primary-container/60 text-primary flex items-center justify-center shrink-0">
                            <UnitIcon size={20} />
                          </div>
                          <div>
                            <h3 className="font-semibold text-on-surface text-sm group-hover:text-primary transition-colors leading-tight">
                              {unit.name}
                            </h3>
                            <span className="text-xs text-on-surface-variant block mt-0.5">
                              {isRamo ? 'Ramo' : 'Ala'}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 text-primary text-sm font-semibold">
                          <span className="text-xs hidden sm:inline">Acessar</span>
                          <MaterialSymbol name="arrow_forward" size={16} className="group-hover:translate-x-0.5 transition-transform" />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Botão para Voltar */}
                <div className="pt-3 border-t border-outline-variant/20">
                  <button
                    type="button"
                    onClick={() => {
                      if (isSelecaoMode) {
                        window.location.href = '/estaca/inicio';
                      } else {
                        setStep('credentials');
                      }
                    }}
                    className="text-xs font-semibold text-primary hover:text-primary-hover flex items-center gap-1.5 transition-colors py-1"
                    id="btn-voltar-selecao-base"
                  >
                    <MaterialSymbol name="arrow_back" size={16} />
                    <span>{isSelecaoMode ? 'Voltar para a Estaca' : 'Voltar para o login'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Rodapé institucional */}
          <div className="pt-8 text-center">
            <p className="text-xs text-on-surface-variant/70">
              © 2026 Contagem+ • Aplicativo não oficial
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
