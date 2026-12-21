'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  BackButton,
  Card,
  PrimaryButton,
  SecondaryButton,
  Input,
  Select,
  MaterialSymbol,
  toast,
} from '@/components/design-system';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import {
  createConferenceWithStandardSessions,
  createStakeConference,
} from '@/lib/services/stake-conferences';
import { CouncilEditGuard } from '@/components/stake/council/council-edit-guard';

export default function NovaConferenciaPage() {
  const router = useRouter();
  const { stake } = useStakeScope();
  const stakeId = stake?.id || 's1';

  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState<number>(currentYear);
  const [month, setMonth] = useState<5 | 11>(11);
  const [title, setTitle] = useState(`Conferência da Estaca — Novembro de ${currentYear}`);
  const [theme, setTheme] = useState('');
  const [scripture, setScripture] = useState('');
  const [authority, setAuthority] = useState('');
  const [authorityRole, setAuthorityRole] = useState('Setenta de Área');
  const [autoGenerateSessions, setAutoGenerateSessions] = useState(true);

  const handleMonthChange = (newMonth: 5 | 11) => {
    setMonth(newMonth);
    const monthName = newMonth === 5 ? 'Maio' : 'Novembro';
    setTitle(`Conferência da Estaca — ${monthName} de ${year}`);
  };

  const handleYearChange = (newYear: number) => {
    setYear(newYear);
    const monthName = month === 5 ? 'Maio' : 'Novembro';
    setTitle(`Conferência da Estaca — ${monthName} de ${newYear}`);
  };

  const handleSave = () => {
    if (!stakeId) {
      toast.error('Estaca não identificada.');
      return;
    }

    try {
      const monthName = month === 5 ? 'Maio' : 'Novembro';
      const input = {
        title: title.trim() || `Conferência da Estaca — ${monthName} de ${year}`,
        year,
        month,
        theme: theme.trim() || undefined,
        scripture: scripture.trim() || undefined,
        presidingAuthority: authority.trim() || undefined,
        presidingAuthorityRole: authorityRole.trim() || undefined,
      };

      let created;
      if (autoGenerateSessions) {
        created = createConferenceWithStandardSessions(stakeId, input);
      } else {
        created = createStakeConference(stakeId, input);
      }

      toast.success('Conferência planejada com sucesso!');
      router.push(`/estaca/sumo/conferencias/${created.id}`);
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao planejar conferência.');
    }
  };

  return (
    <CouncilEditGuard cardId="conferencias" backHref="/estaca/sumo/conferencias">
      <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
      {/* Botão Voltar */}
      <div className="pt-1">
        <BackButton href="/estaca/sumo/conferencias" />
      </div>

      <header className="pb-2 border-b border-outline-variant/20">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-on-surface tracking-tight">
          Planejar Nova Conferência da Estaca
        </h1>
        <p className="text-xs sm:text-sm text-on-surface-variant mt-0.5">
          Cadastre o tema, autoridade presidente e configure a programação das sessões.
        </p>
      </header>

      <Card className="p-5 sm:p-6 bg-surface border border-outline-variant/30 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Select
            label="Mês da Conferência"
            value={String(month)}
            onChange={(e) => handleMonthChange(Number(e.target.value) as 5 | 11)}
            options={[
              { value: '5', label: 'Maio (1º Semestre)' },
              { value: '11', label: 'Novembro (2º Semestre)' },
            ]}
          />

          <Input
            label="Ano"
            type="number"
            value={year}
            onChange={(e) => handleYearChange(Number(e.target.value) || currentYear)}
          />
        </div>

        <Input
          label="Título Oficial da Conferência"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="Tema Principal"
            placeholder="Ex: Prosseguir com Firmeza em Cristo"
            value={theme}
            onChange={(e) => setTheme(e.target.value)}
          />

          <Input
            label="Escritura de Referência"
            placeholder="Ex: 2 Néfi 31:20"
            value={scripture}
            onChange={(e) => setScripture(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="Autoridade Presidente"
            placeholder="Ex: Élder Carlos A. Godoy"
            value={authority}
            onChange={(e) => setAuthority(e.target.value)}
          />

          <Select
            label="Cargo da Autoridade"
            value={authorityRole}
            onChange={(e) => setAuthorityRole(e.target.value)}
            options={[
              { value: 'Presidente da Estaca', label: 'Presidente da Estaca' },
              { value: 'Setenta de Área', label: 'Setenta de Área' },
              { value: 'Autoridade Geral', label: 'Autoridade Geral' },
              { value: 'Conselheiro da Presidência da Estaca', label: 'Conselheiro da Presidência da Estaca' },
              { value: 'Líder Designado', label: 'Líder Designado' },
            ]}
          />
        </div>

        <div className="p-3.5 bg-surface-container-low rounded-xl border border-outline-variant/30 flex items-start gap-3">
          <input
            type="checkbox"
            id="chk-auto-sessions-page"
            checked={autoGenerateSessions}
            onChange={(e) => setAutoGenerateSessions(e.target.checked)}
            className="mt-1 w-4 h-4 rounded text-management accent-management cursor-pointer"
          />
          <label htmlFor="chk-auto-sessions-page" className="text-xs text-on-surface cursor-pointer space-y-0.5">
            <span className="font-bold block">Adicionar sessões recomendadas do Manual Geral</span>
            <span className="text-on-surface-variant block">
              Gera automaticamente a atividade de abertura na sexta, a sessão de liderança no sábado 16h, a sessão de adultos no sábado 19h e a sessão geral no domingo 10h.
            </span>
          </label>
        </div>

        <div className="flex items-center justify-end gap-3 pt-3 border-t border-outline-variant/20">
          <SecondaryButton type="button" onClick={() => router.push('/estaca/sumo/conferencias')}>
            Cancelar
          </SecondaryButton>
          <PrimaryButton type="button" onClick={handleSave} iconLeft="check">
            Criar Conferência
          </PrimaryButton>
        </div>
      </Card>
      </div>
    </CouncilEditGuard>
  );
}
