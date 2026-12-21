'use client';

import React, { useState } from 'react';
import {
  AppAccordion,
  BackButton,
  Card,
  MetricCard,
  InsightCard,
  PrimaryButton,
  SecondaryButton,
  TextButton,
  IconButton,
  ContactActionButton,
  StatusChip,
  FilterChip,
  CategoryChip,
  Input,
  Select,
  AppBottomSheet,
  AppDialog,
  MaterialSymbol,
  MatrixLoader,
  ShimmerText,
  SlidingTabs,
  SubtleNumber,
  CopyFeedbackButton,
} from '@/components/design-system';

const COLOR_PAIRS = [
  {
    role: 'Primary (Unidade / Estaca)',
    bgClass: 'bg-primary',
    textClass: 'text-on-primary',
    bgHex: '#004F92 / #0F766E',
    fgHex: '#FFFFFF',
    ratio: '8.33:1 / 5.45:1',
  },
  {
    role: 'Info / Primary Container',
    bgClass: 'bg-info-container border border-info-border',
    textClass: 'text-on-info-container',
    bgHex: '#E5EDF4',
    fgHex: '#004F92',
    ratio: '7.02:1 (AAA)',
  },
  {
    role: 'Success Container',
    bgClass: 'bg-success-container border border-success-border',
    textClass: 'text-on-success-container',
    bgHex: '#DCFCE7',
    fgHex: '#166534',
    ratio: '6.78:1 (AA+)',
  },
  {
    role: 'Warning Container',
    bgClass: 'bg-warning-container border border-warning-border',
    textClass: 'text-on-warning-container',
    bgHex: '#FFF4DF',
    fgHex: '#92400E',
    ratio: '6.82:1 (AA+)',
  },
  {
    role: 'Error Container',
    bgClass: 'bg-error-container border border-error-border',
    textClass: 'text-on-error-container',
    bgHex: '#FEE2E2',
    fgHex: '#B91C1C',
    ratio: '5.29:1 (AA)',
  },
  {
    role: 'Neutral Container',
    bgClass: 'bg-neutral-container border border-neutral-border',
    textClass: 'text-on-neutral-container',
    bgHex: '#F1F5F9',
    fgHex: '#475569',
    ratio: '6.90:1 (AA+)',
  },
];

const STANDARD_STATUS_TAGS = [
  { label: 'Designado', variant: 'success' as const, icon: 'check' },
  { label: 'Em aberto', variant: 'warning' as const, icon: 'person_add' },
  { label: 'Realizada', variant: 'success' as const, icon: 'check_circle' },
  { label: 'Não realizada', variant: 'error' as const, icon: 'cancel' },
  { label: 'Pendente', variant: 'warning' as const, icon: 'schedule' },
  { label: 'Concluído', variant: 'success' as const, icon: 'task_alt' },
  { label: 'Em andamento', variant: 'info' as const, icon: 'sync' },
  { label: 'Não informado', variant: 'neutral' as const, icon: 'help_outline' },
  { label: 'Efetividade', variant: 'success' as const, icon: 'trending_up' },
  { label: 'Precisam de ajustes', variant: 'warning' as const, icon: 'build' },
  { label: 'Amigo da Igreja', variant: 'friend' as const, icon: 'favorite' },
  { label: 'Novo Membro', variant: 'new-member' as const, icon: 'star' },
];

/**
 * Referência Visual Interna do Design System Contagem+ (Material Design 3 + WCAG 2.2 AA).
 * Rota interna (não adicionada ao menu principal) para inspeção visual e validação de consistência.
 */
export default function DesignSystemReferencePage() {
  const [selectedChip, setSelectedChip] = useState<'todos' | 'designados' | 'pendentes'>('todos');
  const [accordionOpen, setAccordionOpen] = useState(true);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [demoTab, setDemoTab] = useState('mes');
  const [demoCount, setDemoCount] = useState(1284);

  return (
    <div className="flex flex-col pb-8 gap-6 w-full max-w-5xl mx-auto">
      <header className="space-y-2 pt-1">
        <BackButton href="/estaca/inicio" />
        <h1 className="typography-headline text-management">
          Referência Visual — Design System Contagem+
        </h1>
        <p className="typography-body-sm text-on-surface-variant max-w-2xl">
          Catálogo interno de tokens semânticos Material Design 3, escala tipográfica, tags padronizadas,
          botões, indicadores, formulários e modais com contraste mínimo WCAG 2.2 AA.
        </p>
      </header>

      {/* 1. Paleta Semântica */}
      <section className="space-y-3" aria-labelledby="ds-colors">
        <h2 id="ds-colors" className="typography-title text-on-surface">
          1. Pares Semânticos de Cores (MD3 + WCAG 2.2 AA)
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {COLOR_PAIRS.map((pair) => (
            <div key={pair.role} className={`p-4 rounded-2xl ${pair.bgClass} space-y-1.5`}>
              <p className={`text-sm font-bold ${pair.textClass}`}>{pair.role}</p>
              <p className={`text-xs font-medium ${pair.textClass}`}>
                Fundo: {pair.bgHex} · Texto: {pair.fgHex}
              </p>
              <p className={`text-xs font-semibold ${pair.textClass}`}>
                Contraste: {pair.ratio}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 2. Tipografia */}
      <section className="space-y-3" aria-labelledby="ds-typography">
        <h2 id="ds-typography" className="typography-title text-on-surface">
          2. Escala Tipográfica
        </h2>
        <Card className="p-4 sm:p-5 space-y-3">
          <div className="typography-headline text-on-surface">Headline — Título Principal de Página</div>
          <div className="typography-title text-on-surface">Title — Título de Seção ou Card</div>
          <div className="typography-subtitle text-on-surface">Subtitle — Subtítulo de apoio claro</div>
          <div className="typography-body text-on-surface">
            Body — Texto principal confortável para leitura em celular durante reuniões.
          </div>
          <div className="typography-body-sm text-on-surface-variant">
            Body Small — Informações secundárias e descrições com contraste AAA (7.58:1).
          </div>
          <div className="typography-caption text-on-surface-variant">
            Caption — Metadados compactos e rótulos auxiliares (mínimo 12px legível).
          </div>
        </Card>
      </section>

      {/* 3. Tags, Badges e Chips Padronizados */}
      <section className="space-y-3" aria-labelledby="ds-chips">
        <h2 id="ds-chips" className="typography-title text-on-surface">
          3. Tags, Badges e Chips Padronizados
        </h2>
        <Card className="p-4 sm:p-5 space-y-4">
          <div className="space-y-2">
            <p className="text-xs font-semibold text-on-surface-variant">StatusChip (Estados oficiais)</p>
            <div className="flex flex-wrap gap-2">
              {STANDARD_STATUS_TAGS.map((tag) => (
                <StatusChip
                  key={tag.label}
                  label={tag.label}
                  variant={tag.variant}
                  icon={tag.icon}
                />
              ))}
            </div>
          </div>

          <div className="space-y-2 pt-3 border-t border-outline-variant/40">
            <p className="text-xs font-semibold text-on-surface-variant">FilterChip (Selecionado vs. Normal)</p>
            <div className="flex flex-wrap gap-2">
              <FilterChip
                label="Todos"
                isSelected={selectedChip === 'todos'}
                onClick={() => setSelectedChip('todos')}
              />
              <FilterChip
                label="Designados"
                isSelected={selectedChip === 'designados'}
                onClick={() => setSelectedChip('designados')}
              />
              <FilterChip
                label="Em aberto"
                isSelected={selectedChip === 'pendentes'}
                onClick={() => setSelectedChip('pendentes')}
              />
              <FilterChip label="Desabilitado" isDisabled />
            </div>
          </div>

          <div className="space-y-2 pt-3 border-t border-outline-variant/40">
            <p className="text-xs font-semibold text-on-surface-variant">CategoryChip (Neutro)</p>
            <div className="flex flex-wrap gap-2">
              <CategoryChip label="Sumo Conselho" icon="groups" />
              <CategoryChip label="Presidência da Estaca" icon="shield_person" />
            </div>
          </div>
        </Card>
      </section>

      {/* 4. Botões e Contato */}
      <section className="space-y-3" aria-labelledby="ds-buttons">
        <h2 id="ds-buttons" className="typography-title text-on-surface">
          4. Botões e Ações de Contato (Toque mínimo 44px)
        </h2>
        <Card className="p-4 sm:p-5 flex flex-wrap items-center gap-3">
          <PrimaryButton iconLeft="save">Ação Principal</PrimaryButton>
          <SecondaryButton iconLeft="menu_book">Ação Secundária</SecondaryButton>
          <TextButton iconLeft="filter_alt">Ação de Texto</TextButton>
          <IconButton icon="edit" aria-label="Editar exemplo" variant="surface" />
          <ContactActionButton phone="(31) 99876-5432" label="Contato" />
          <ContactActionButton phone="(31) 3333-4444" label="Telefone Fixo" />
        </Card>
      </section>

      {/* 5. Indicadores e Alertas */}
      <section className="space-y-3" aria-labelledby="ds-cards">
        <h2 id="ds-cards" className="typography-title text-on-surface">
          5. Indicadores (MetricCard) e Alertas (InsightCard)
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <MetricCard
            icon="groups"
            label="Participação Consolidada"
            value="470"
            trend="up"
            trendValue="+4 pessoas"
            description="em relação ao domingo anterior"
          />
          <MetricCard
            icon="task_alt"
            label="Efetividade"
            value="86%"
            trend="up"
            trendValue="Alcançado"
            description="metas concluídas"
          />
          <MetricCard
            icon="warning"
            label="Precisam de Ajustes"
            value="3"
            trend="neutral"
            description="ações em acompanhamento"
          />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <InsightCard
            intent="success"
            icon="task_alt"
            title="Frequências concluídas"
            description="Todas as unidades concluíram o lançamento dominical."
          />
          <InsightCard
            intent="warning"
            icon="info"
            title="Pendência em acompanhamento"
            description="Fundo suave (#FFF4DF) com texto escuro (#92400E) garantindo alta legibilidade."
          />
          <InsightCard
            intent="info"
            icon="menu_book"
            title="Orientação do Manual Geral"
            description="Informação contextual azul institucional com contraste AAA."
          />
          <InsightCard
            intent="error"
            icon="error"
            title="Ação necessária"
            description="Indicação clara de erro combinando cor, ícone e texto objetivo."
          />
        </div>
      </section>

      {/* 6. Campos de Formulário, Acordeão e Modais */}
      <section className="space-y-3" aria-labelledby="ds-inputs">
        <h2 id="ds-inputs" className="typography-title text-on-surface">
          6. Formulários, Acordeão Acessível e Modais
        </h2>
        <Card className="p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Nome do líder"
              placeholder="Ex.: Roberto Alves de Souza"
              helperText="Texto de apoio claro com contraste acessível."
            />
            <Select
              label="Unidade"
              options={[
                { value: 'u1', label: 'Ala Barreiro' },
                { value: 'u2', label: 'Ala Eldorado' },
              ]}
            />
          </div>

          <AppAccordion
            isOpen={accordionOpen}
            onToggle={setAccordionOpen}
            title="Exemplo de componente expansível (Botão dentro de Heading)"
          >
            <p className="text-sm text-on-surface-variant">
              Conteúdo expansível acessível com navegação por cabeçalhos preservada e animação suave sem medição em JS.
            </p>
          </AppAccordion>

          <div className="flex flex-wrap gap-2">
            <SecondaryButton onClick={() => setSheetOpen(true)}>
              Testar Bottom Sheet (Regra Permanente)
            </SecondaryButton>
            <SecondaryButton onClick={() => setDialogOpen(true)}>
              Testar Dialog
            </SecondaryButton>
          </div>
        </Card>
      </section>

      <section className="space-y-3" aria-labelledby="ds-motion">
        <h2 id="ds-motion" className="typography-title text-on-surface">
          7. Carregamento Sem Spinner e Micro-Feedbacks (transitions-dev)
        </h2>
        <Card className="p-4 sm:p-5 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/40 space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                Matrix Loader + Shimmer Text
              </p>
              <div className="flex items-center gap-3 text-sm font-medium">
                <MatrixLoader variant="scan" size="md" className="text-primary" label="Carregando exemplo" />
                <ShimmerText>Carregando dados da congregação...</ShimmerText>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-surface-container-low border border-outline-variant/40 space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                Cópia com Feedback (IconSwap + TextSwap)
              </p>
              <div className="flex items-center gap-3">
                <CopyFeedbackButton
                  variant="pill"
                  value="https://contagem.plus/exemplo"
                  label="Copiar link"
                  copiedLabel="Copiado"
                />
                <span className="text-xs text-on-surface-variant">
                  Alterna ícone e rótulo sem alerta intrusivo
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-outline-variant/30">
            <div className="flex items-center gap-2.5">
              <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                Contador Sutil:
              </span>
              <SubtleNumber value={demoCount} className="text-2xl font-extrabold text-primary" />
              <div className="flex items-center gap-1 ml-1">
                <button
                  type="button"
                  onClick={() => setDemoCount((c) => Math.max(0, c - 1))}
                  aria-label="Diminuir contador de exemplo"
                  className="min-w-[36px] min-h-[36px] rounded-lg border border-outline-variant/50 bg-surface-container-low hover:bg-surface-container text-sm font-bold text-on-surface cursor-pointer"
                >
                  -1
                </button>
                <button
                  type="button"
                  onClick={() => setDemoCount((c) => c + 1)}
                  aria-label="Aumentar contador de exemplo"
                  className="min-w-[36px] min-h-[36px] rounded-lg border border-outline-variant/50 bg-surface-container-low hover:bg-surface-container text-sm font-bold text-on-surface cursor-pointer"
                >
                  +1
                </button>
              </div>
            </div>
            <SlidingTabs
              ariaLabel="Exemplo de abas deslizantes"
              activeId={demoTab}
              onChange={setDemoTab}
              items={[
                { id: 'mes', label: 'Mês' },
                { id: 'trimestre', label: 'Trimestre' },
                { id: 'ano', label: 'Ano' },
              ]}
            />
          </div>
        </Card>
      </section>

      <AppBottomSheet
        isOpen={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="Bottom Sheet Padronizado"
        subtitle="Sem barra de arraste, sem fechamento por clique no fundo — fecha pelo botão X"
      >
        <p className="text-sm text-on-surface-variant leading-relaxed">
          O conteúdo interno rola normalmente sem disparos acidentais de fechamento. Para fechar pela
          interface, utilize exclusivamente o botão X no canto superior direito.
        </p>
      </AppBottomSheet>

      <AppDialog
        isOpen={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title="Dialog Padronizado"
      >
        <p className="text-sm text-on-surface-variant leading-relaxed">
          Exemplo de diálogo curto para decisões pontuais com contraste e foco acessíveis.
        </p>
      </AppDialog>
    </div>
  );
}
