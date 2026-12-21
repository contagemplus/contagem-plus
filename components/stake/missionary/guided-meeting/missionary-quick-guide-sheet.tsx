'use client';

import React from 'react';
import { AppBottomSheet, MaterialSymbol, StatusChip } from '@/components/design-system';

export interface MissionaryQuickGuideSheetProps {
  isOpen: boolean;
  onClose: () => void;
}

/**
 * Guia rápido de bolso para consulta durante a Reunião de Coordenação Missionária.
 * Segue as regras permanentes do AppBottomSheet: sem barra superior de arraste,
 * sem fechamento por gesto ou clique no fundo, e fechamento somente pelo botão X / ESC / Voltar.
 */
export function MissionaryQuickGuideSheet({ isOpen, onClose }: MissionaryQuickGuideSheetProps) {
  return (
    <AppBottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title="Guia Rápido da Coordenação"
      subtitle="Manual Geral 23.2, 23.4, 23.5 e Pregar Meu Evangelho Cap. 13"
    >
      <div className="space-y-4 text-xs sm:text-sm pb-4">
        {/* Roteiro 15-30 min */}
        <section className="p-3.5 rounded-xl bg-primary-container/60 border border-primary/25 space-y-2">
          <div className="flex items-center gap-2 text-on-primary-container font-bold">
            <MaterialSymbol name="schedule" size={18} />
            <span>Reunião Semanal Breve (15 a 30 minutos)</span>
          </div>
          <p className="text-xs text-on-primary-container leading-relaxed">
            Conduzida pelo Líder de Missão da Ala (ou conselheiro designado do Quórum de Élderes).
            Foca nas pessoas pelo nome, evitando relatórios burocráticos longos.
          </p>
        </section>

        {/* Primeiros 15 dias pós-batismo */}
        <section className="p-3.5 rounded-xl bg-warning-container/70 border border-warning-border space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 text-on-warning-container font-bold">
              <MaterialSymbol name="water_drop" size={18} />
              <span>Janela Crítica: Primeiros 15 Dias Pós-Batismo</span>
            </div>
            <StatusChip size="sm" variant="warning" label="Prioridade" />
          </div>
          <ul className="space-y-1.5 text-xs text-on-warning-container leading-relaxed">
            <li>• <strong>1ª Semana:</strong> Secretário registra a confirmação (NRM); Bispado entrevista para <strong>Recomendação de Uso Limitado</strong> (11+ anos no ano dos 12) e <strong>Sacerdócio Aarônico</strong> (homens 11+ anos).</li>
            <li>• <strong>Até 15 dias:</strong> Consultor de Templo e História da Família ajuda a criar a <strong>Conta da Igreja</strong>, conectar o <strong>FamilySearch</strong>, emitir o <strong>Cartão de Ordenança</strong> e acompanhar a <strong>1ª ida ao batistério do templo</strong>.</li>
            <li>• <strong>Contínuo:</strong> Dupla de ministradores designada e <strong>4 lições pós-batismo</strong> reensinadas pelos missionários de tempo integral com participação de membros/ministradores.</li>
          </ul>
        </section>

        {/* Mapa de Responsabilidades */}
        <section className="space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
            Quem faz o quê na Ala
          </h3>
          <div className="space-y-2">
            {[
              {
                role: 'Bispo e Bispado',
                desc: 'Entrevistas de recomendação para o templo (uso limitado e investidura), Sacerdócio Aarônico, encaminhamento para Melquisedeque e extensão de chamados.',
              },
              {
                role: 'Quórum de Élderes e Sociedade de Socorro',
                desc: 'Lideram o trabalho diário de fortalecimento na ala, designam duplas de ministradores e ministradoras, apoiam famílias parciais e preparam adultos (18+) ao Sacerdócio de Melquisedeque.',
              },
              {
                role: 'Missionários de Tempo Integral + Ala / Ministradores',
                desc: 'Missionários de tempo integral lideram as 4 lições pós-batismo junto com missionários de ala ou dupla de ministradores para firmar amizades na congregação.',
              },
              {
                role: 'Templo e História da Família + Secretário',
                desc: 'Secretário garante o NRM; Consultores ajudam na Conta da Igreja, FamilySearch, cartão familiar e primeira caravana ao templo.',
              },
              {
                role: 'Primária, Rapazes e Moças',
                desc: 'Integram imediatamente crianças (8–11 anos) e jovens (11–17 anos) às classes, quóruns e atividades semanais.',
              },
            ].map(item => (
              <div
                key={item.role}
                className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/30 space-y-1"
              >
                <span className="font-bold text-xs text-primary block">{item.role}</span>
                <p className="text-xs text-on-surface-variant leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </AppBottomSheet>
  );
}
