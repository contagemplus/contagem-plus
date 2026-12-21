'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Card, MaterialSymbol, toast } from '@/components/design-system';
import {
  getMissionaryCoordinationMonthlyDashboard,
  generateMonthSummaryCopyText,
} from '@/lib/services/stake-mission-coordination';
import { copyToClipboard } from '@/lib/utils/clipboard';
import { MissionaryStatusIndicator } from './missionary-status-indicator';

interface MissionaryCoordinationHomeCardProps {
  stakeId: string;
}

export function MissionaryCoordinationHomeCard({ stakeId }: MissionaryCoordinationHomeCardProps) {
  const [copied, setCopied] = useState(false);

  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;

  const dashboard = getMissionaryCoordinationMonthlyDashboard(stakeId, year, month);
  const firstWeek = dashboard.weeks[0];
  const lastWeek = dashboard.weeks[dashboard.weeks.length - 1];

  const handleCopyMonthSummary = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    try {
      const text = generateMonthSummaryCopyText(stakeId, year, month);
      const success = await copyToClipboard(text);

      if (success) {
        setCopied(true);
        toast.success('Mensagem copiada');
        setTimeout(() => setCopied(false), 2500);
      } else {
        toast.error('Não foi possível copiar a mensagem.');
      }
    } catch {
      toast.error('Erro ao copiar acompanhamento.');
    }
  };

  return (
    <Link
      href="/estaca/sumo/coordenacao-missionaria"
      className="block no-underline group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-2xl"
    >
      <Card
        id="smart-card-mission-coordination"
        className="p-4 sm:p-5 border border-management/30 hover:border-management bg-surface-container-lowest rounded-2xl transition-all group h-full flex flex-col justify-between cursor-pointer space-y-4"
      >
        {/* Topo do Card com Cabeçalho e Botão Copiar */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <div className="w-10 h-10 rounded-full bg-management/10 text-management flex items-center justify-center shrink-0 mt-0.5 group-hover:bg-management/15 transition-colors">
              <MaterialSymbol name="groups" size={22} />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="font-bold text-on-surface text-base sm:text-lg tracking-tight group-hover:text-management transition-colors truncate">
                Coordenação Missionária
              </h3>
              <p className="text-xs sm:text-sm text-on-surface-variant">
                Reuniões realizadas no mês
              </p>
              <p className="text-xs font-semibold text-management mt-0.5">
                {dashboard.monthName} {dashboard.year}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Botão Copiar Compacto no cabeçalho */}
            <button
              type="button"
              onClick={handleCopyMonthSummary}
              title="Copiar acompanhamento para WhatsApp"
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg border transition shadow-2xs active:scale-95 cursor-pointer ${
                copied
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-surface-container-low hover:bg-surface-container text-management border-outline-variant/30 hover:border-management/40'
              }`}
            >
              <MaterialSymbol
                name={copied ? 'check' : 'content_copy'}
                size={15}
                className={copied ? 'text-emerald-600' : 'text-management'}
              />
              <span>{copied ? 'Mensagem copiada' : 'Copiar'}</span>
            </button>
          </div>
        </div>

        {/* Tabela de Acompanhamento Mensal: Dinâmica (4, 5 ou 6 Semanas) */}
        {dashboard.units.length > 0 ? (
          <div className="space-y-2">
            <div className="w-full overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-outline-variant/20 text-on-surface-variant text-[11px] sm:text-xs">
                    <th className="py-2 pr-2 text-left font-semibold">Unidade</th>
                    {dashboard.weeks.map(w => (
                      <th
                        key={w.weekNumber}
                        className="py-2 px-1 text-center font-bold w-9 sm:w-12"
                        title={w.label}
                      >
                        {w.weekNumber}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/10">
                  {dashboard.units.map(unit => (
                    <tr
                      key={unit.unitId}
                      className="hover:bg-surface-container-low/40 transition-colors"
                    >
                      <td className="py-2.5 pr-2 font-medium text-on-surface truncate max-w-[140px] sm:max-w-none">
                        {unit.unitName}
                      </td>
                      {dashboard.weeks.map(w => {
                        const status =
                          unit.weekStatuses?.[w.weekNumber] ||
                          (unit as any)[`week${w.weekNumber}`] ||
                          'not_informed';
                        return (
                          <td key={w.weekNumber} className="py-2.5 px-1 text-center">
                            <div className="flex justify-center items-center">
                              <MissionaryStatusIndicator status={status} size="sm" />
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Informação do período no card inicial: Apenas 1ª e última semana do mês */}
            {firstWeek && (
              <div className="pt-2 border-t border-outline-variant/15 text-[11px] text-on-surface-variant flex items-center justify-between gap-2 flex-wrap">
                <span className="inline-block whitespace-nowrap">
                  <strong className="font-semibold text-on-surface">1ª semana:</strong> {firstWeek.compactLabel}
                </span>
                {lastWeek && lastWeek.weekNumber !== firstWeek.weekNumber && (
                  <span className="inline-block whitespace-nowrap">
                    <strong className="font-semibold text-on-surface">Última semana ({lastWeek.weekNumber}ª):</strong> {lastWeek.compactLabel}
                  </span>
                )}
              </div>
            )}
          </div>
        ) : (
          <p className="text-xs text-on-surface-variant italic py-2">
            Nenhuma unidade cadastrada
          </p>
        )}

        {/* Rodapé informativo com Legenda de status */}
        <div className="pt-2 border-t border-outline-variant/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-on-surface-variant">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block" /> Realizada
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-600 inline-block" /> Não realizada
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-surface-container-high border border-outline-variant/60 inline-block" /> Não informado
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-surface-container border border-outline-variant/40 inline-flex items-center justify-center text-[9px] text-on-surface-variant/70 leading-none">
                -
              </span>
              Não aplicável
            </span>
          </div>
        </div>
      </Card>
    </Link>
  );
}
