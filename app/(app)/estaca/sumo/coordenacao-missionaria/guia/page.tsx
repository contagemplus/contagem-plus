'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import {
  BackButton,
  Card,
  Input,
  MaterialSymbol,
} from '@/components/design-system';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { useAuth } from '@/components/auth-provider';
import { db } from '@/lib/storage';
import {
  getMissionaryGuide,
  canManageMissionaryGuide,
  searchMissionaryGuide,
} from '@/lib/services/stake-missionary-guide';
import type {
  MissionaryGuideTopic,
  MissionaryGuideBlock,
} from '@/lib/types';
import { cn } from '@/lib/utils';

export default function GuiaCoordenacaoMissionariaPage() {
  const { stake } = useStakeScope();
  const { user } = useAuth();
  const stakeId = stake?.id || 's1';

  const [mounted, setMounted] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedTopics, setExpandedTopics] = useState<Set<string>>(new Set());
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Listen to updates from storage and custom event
  useEffect(() => {
    const handleGuideUpdate = () => setRefreshKey((k) => k + 1);
    window.addEventListener('contagem_plus_missionary_guide_updated', handleGuideUpdate);
    const unsubscribe = db.subscribe ? db.subscribe(handleGuideUpdate) : () => {};

    return () => {
      window.removeEventListener('contagem_plus_missionary_guide_updated', handleGuideUpdate);
      unsubscribe();
    };
  }, []);

  const canManage = mounted && user ? canManageMissionaryGuide(user, stakeId) : false;

  const guide = useMemo(() => {
    void refreshKey;
    return getMissionaryGuide(stakeId);
  }, [stakeId, refreshKey]);

  // Filter active topics
  const activeTopics = useMemo(() => {
    return guide.topics.filter((t) => t.visible !== false);
  }, [guide]);

  // Search filtered topics
  const displayedTopics = useMemo(() => {
    if (!searchTerm.trim()) return activeTopics;
    const matches = searchMissionaryGuide(guide, searchTerm);
    return matches.filter((t) => t.visible !== false);
  }, [guide, activeTopics, searchTerm]);

  // Auto-expand on search
  useEffect(() => {
    if (searchTerm.trim()) {
      setExpandedTopics(new Set(displayedTopics.map((t) => t.id)));
    }
  }, [searchTerm, displayedTopics]);

  const toggleTopic = useCallback((topicId: string) => {
    setExpandedTopics((prev) => {
      const next = new Set(prev);
      if (next.has(topicId)) {
        next.delete(topicId);
      } else {
        next.add(topicId);
      }
      return next;
    });
  }, []);

  const expandAll = useCallback(() => {
    setExpandedTopics(new Set(displayedTopics.map((t) => t.id)));
  }, [displayedTopics]);

  const collapseAll = useCallback(() => {
    setExpandedTopics(new Set());
  }, []);

  // Helper renderer for block items
  const renderBlock = (block: MissionaryGuideBlock, idx: number) => {
    switch (block.type) {
      case 'subtitle':
        return (
          <div key={block.id || idx} className="pt-2 pb-1 border-b border-outline-variant/15">
            <h3 className="text-sm font-bold text-on-surface flex items-center gap-2">
              <span className="w-1.5 h-3.5 bg-management rounded-full inline-block" />
              {block.title || block.text || (block as any).content}
            </h3>
          </div>
        );

      case 'paragraph':
        return (
          <p
            key={block.id || idx}
            className="text-xs sm:text-sm text-on-surface-variant leading-relaxed"
          >
            {block.text || (block as any).content}
          </p>
        );

      case 'list': {
        const isNumbered = block.ordered ?? ((block as any).listStyle === 'numbered');
        const items = block.items || [];
        if (items.length === 0 && (block.text || (block as any).content)) {
          items.push(block.text || (block as any).content);
        }

        return (
          <div key={block.id || idx} className="space-y-1.5">
            {block.title && (
              <h4 className="text-xs font-bold text-on-surface uppercase tracking-wider text-on-surface-variant/90">
                {block.title}
              </h4>
            )}
            <ul className="space-y-1.5 pl-1">
              {items.map((item, itemIdx) => (
                <li
                  key={itemIdx}
                  className="flex items-start gap-2.5 text-xs sm:text-sm text-on-surface leading-relaxed"
                >
                  {isNumbered ? (
                    <span className="w-5 h-5 rounded-full bg-surface-container-high text-[11px] font-bold text-management flex items-center justify-center shrink-0 mt-0.5">
                      {itemIdx + 1}
                    </span>
                  ) : (
                    <span className="w-1.5 h-1.5 rounded-full bg-management shrink-0 mt-2" />
                  )}
                  <span className="flex-1">{item}</span>
                </li>
              ))}
            </ul>
          </div>
        );
      }

      case 'steps': {
        const steps = block.steps || [];
        return (
          <div key={block.id || idx} className="space-y-2.5 pt-1">
            {block.title && (
              <h4 className="text-xs font-bold text-on-surface uppercase tracking-wider text-on-surface-variant/90">
                {block.title}
              </h4>
            )}
            <div className="space-y-2">
              {steps.map((st, stepIdx) => (
                <div
                  key={stepIdx}
                  className="p-3 sm:p-3.5 rounded-xl bg-surface-container-low/70 border border-outline-variant/20 flex items-start gap-3"
                >
                  <div className="w-7 h-7 rounded-full bg-management text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-2xs">
                    {st.stepNumber || stepIdx + 1}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h5 className="font-bold text-xs sm:text-sm text-on-surface">
                      {st.title}
                    </h5>
                    <p className="text-xs text-on-surface-variant mt-1 leading-relaxed">
                      {st.description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      }

      case 'highlight':
        return (
          <div
            key={block.id || idx}
            className="p-3 sm:p-4 rounded-xl bg-warning-container border-l-4 border-warning text-on-warning-container space-y-1 shadow-2xs"
          >
            <div className="flex items-center gap-2">
              <MaterialSymbol name="lightbulb" size={18} className="text-on-warning-container shrink-0" />
              <h4 className="font-bold text-xs sm:text-sm">
                {block.title || 'Destaque Importante'}
              </h4>
            </div>
            {(block.text || (block as any).content) && (
              <p className="text-xs sm:text-sm text-on-warning-container leading-relaxed pl-6 whitespace-pre-line">
                {block.text || (block as any).content}
              </p>
            )}
          </div>
        );

      case 'questions': {
        const questions = block.items || [];
        if (questions.length === 0 && (block.text || (block as any).content)) {
          questions.push(block.text || (block as any).content);
        }

        return (
          <div
            key={block.id || idx}
            className="p-3 sm:p-4 rounded-xl bg-surface-container-lowest border border-management/20 space-y-2"
          >
            <div className="flex items-center gap-2 text-management">
              <MaterialSymbol name="help_outline" size={18} />
              <h4 className="font-bold text-xs sm:text-sm text-on-surface">
                {block.title || 'Perguntas Práticas para Análise'}
              </h4>
            </div>
            <ul className="space-y-2 pl-2 sm:pl-3">
              {questions.map((q, qIdx) => (
                <li
                  key={qIdx}
                  className="flex items-start gap-2 text-xs sm:text-sm text-on-surface-variant leading-relaxed"
                >
                  <span className="text-management font-bold text-xs mt-0.5">•</span>
                  <span className="italic">{q}</span>
                </li>
              ))}
            </ul>
          </div>
        );
      }

      case 'references': {
        const refs = block.references || [];
        return (
          <div key={block.id || idx} className="space-y-2 pt-1">
            <h4 className="text-xs font-bold text-on-surface uppercase tracking-wider text-on-surface-variant/90 flex items-center gap-1.5">
              <MaterialSymbol name="auto_stories" size={16} className="text-management" />
              {block.title || 'Referências Oficiais da Igreja'}
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {refs.map((ref, refIdx) => (
                <a
                  key={refIdx}
                  href={ref.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2.5 sm:p-3 rounded-xl bg-surface-container-low hover:bg-surface-container transition border border-outline-variant/30 flex items-center justify-between gap-2.5 no-underline group"
                >
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-semibold text-on-surface group-hover:text-management transition-colors truncate">
                      {ref.title || ref.source}
                    </p>
                    <p className="text-[11px] text-on-surface-variant truncate mt-0.5">
                      {ref.section ? `${ref.source} · Seção ${ref.section}` : ref.source}
                    </p>
                  </div>
                  <MaterialSymbol
                    name="open_in_new"
                    size={16}
                    className="text-on-surface-variant/70 group-hover:text-management shrink-0 transition-colors"
                  />
                </a>
              ))}
            </div>
          </div>
        );
      }

      default:
        return null;
    }
  };

  return (
    <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
      {/* Top Header Actions */}
      <div className="flex items-center justify-between gap-3">
        <BackButton href="/estaca/sumo/coordenacao-missionaria" />
        {canManage && (
          <Link
            href="/estaca/sumo/coordenacao-missionaria/guia/editar"
            id="btn-edit-missionary-guide"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-management/30 hover:border-management bg-management/10 text-management hover:bg-management/20 text-xs font-bold transition no-underline"
          >
            <MaterialSymbol name="edit" size={16} />
            <span>Editar conteúdo</span>
          </Link>
        )}
      </div>

      {/* Page Title Card */}
      <Card className="p-4 sm:p-5 bg-surface-container-lowest border border-outline-variant/30 space-y-1.5">
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-full bg-management/15 text-management flex items-center justify-center shrink-0">
            <MaterialSymbol name="menu_book" size={22} />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-bold text-on-surface">
              {guide.title && guide.title !== 'Guia Prático de Coordenação Missionária'
                ? guide.title
                : 'Guia de Coordenação Missionária'}
            </h1>
            <p className="text-xs text-on-surface-variant mt-0.5 leading-relaxed">
              {guide.subtitle && !guide.subtitle.includes('Orientações fundamentais')
                ? guide.subtitle
                : 'Orientações para sumos conselheiros e condução das reuniões nas alas.'}
            </p>
          </div>
        </div>
      </Card>

      {/* Search & Actions Bar */}
      <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between">
        <div className="relative flex-1">
          <Input
            id="input-search-guide"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar por palavra-chave (ex.: meta, calendário, bispo)..."
            className="w-full text-xs sm:text-sm"
            iconLeft={<MaterialSymbol name="search" size={18} className="leading-none" />}
            iconRight={
              searchTerm ? (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="w-9 h-9 inline-flex items-center justify-center rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors leading-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  aria-label="Limpar busca"
                >
                  <MaterialSymbol name="close" size={16} className="leading-none" />
                </button>
              ) : undefined
            }
          />
        </div>

        <div className="flex items-center gap-2 justify-end shrink-0">
          <button
            type="button"
            onClick={expandAll}
            className="px-3 py-1.5 rounded-lg border border-outline-variant/30 hover:bg-surface-container-low text-xs font-semibold text-on-surface transition cursor-pointer"
          >
            Expandir todos
          </button>
          <button
            type="button"
            onClick={collapseAll}
            className="px-3 py-1.5 rounded-lg border border-outline-variant/30 hover:bg-surface-container-low text-xs font-semibold text-on-surface transition cursor-pointer"
          >
            Recolher todos
          </button>
        </div>
      </div>

      {/* Search Result Counter Feedback */}
      <div className="flex items-center justify-between text-xs text-on-surface-variant px-1">
        <span>
          {searchTerm.trim() ? (
            displayedTopics.length === 1 ? (
              <>1 tópico encontrado para &quot;<strong>{searchTerm}</strong>&quot;</>
            ) : (
              <>{displayedTopics.length} tópicos encontrados para &quot;<strong>{searchTerm}</strong>&quot;</>
            )
          ) : (
            <>{displayedTopics.length} tópicos disponíveis</>
          )}
        </span>
        {searchTerm.trim() && (
          <button
            type="button"
            onClick={() => setSearchTerm('')}
            className="text-management font-semibold hover:underline cursor-pointer"
          >
            Limpar filtro
          </button>
        )}
      </div>

      {/* Empty State */}
      {displayedTopics.length === 0 && (
        <Card className="p-8 text-center space-y-3 bg-surface-container-lowest">
          <div className="w-12 h-12 rounded-full bg-surface-container-high text-on-surface-variant flex items-center justify-center mx-auto">
            <MaterialSymbol name="search_off" size={26} />
          </div>
          <div>
            <h3 className="font-bold text-on-surface text-sm sm:text-base">
              Nenhum tópico encontrado
            </h3>
            <p className="text-xs text-on-surface-variant mt-1">
              Não encontramos resultados correspondentes a &quot;{searchTerm}&quot;.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSearchTerm('')}
            className="inline-flex items-center justify-center px-4 py-2 rounded-xl bg-management text-white text-xs font-bold transition shadow-2xs hover:bg-management/90 cursor-pointer"
          >
            Ver todos os tópicos
          </button>
        </Card>
      )}

      {/* Topic Cards / Accordions */}
      <div className="space-y-3">
        {displayedTopics.map((topic) => {
          const isExpanded = expandedTopics.has(topic.id);

          return (
            <Card
              key={topic.id}
              id={`guide-topic-${topic.id}`}
              data-open={isExpanded ? 'true' : 'false'}
              className={cn(
                't-acc border transition-colors overflow-hidden bg-surface-container-lowest',
                isExpanded
                  ? 'border-management/40 shadow-xs'
                  : 'border-outline-variant/30 hover:border-outline-variant/60'
              )}
            >
              {/* Accordion Header */}
              <button
                type="button"
                onClick={() => toggleTopic(topic.id)}
                className="w-full p-4 sm:p-5 text-left flex items-start sm:items-center justify-between gap-3 cursor-pointer select-none group"
                aria-expanded={isExpanded}
              >
                <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                  <div
                    className={cn(
                      'w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-colors',
                      isExpanded
                        ? 'bg-management text-white shadow-2xs'
                        : 'bg-management/10 text-management group-hover:bg-management/20'
                    )}
                  >
                    <MaterialSymbol name={topic.icon || 'menu_book'} size={22} />
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-bold text-sm sm:text-base text-on-surface group-hover:text-management transition-colors">
                      {topic.title}
                    </h2>
                    {topic.description && (
                      <p className="text-xs text-on-surface-variant mt-1 line-clamp-2 leading-relaxed">
                        {topic.description}
                      </p>
                    )}
                  </div>
                </div>

                <span className="t-acc-chevron shrink-0 p-1 text-on-surface-variant group-hover:text-on-surface transition-colors mt-0.5 sm:mt-0" aria-hidden="true">
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M4 6.5L8 10.5L12 6.5" />
                  </svg>
                </span>
              </button>

              {/* Accordion Content (21-accordion: 0fr -> 1fr) */}
              <div className="t-acc-panel" aria-hidden={!isExpanded}>
                <div className="t-acc-panel-inner">
                  <div className="px-4 pb-5 sm:px-5 sm:pb-6 pt-1 border-t border-outline-variant/15 space-y-4">
                    {topic.blocks && topic.blocks.length > 0 ? (
                      topic.blocks.map((block, bIdx) => renderBlock(block, bIdx))
                    ) : (
                      <p className="text-xs text-on-surface-variant italic py-2">
                        Nenhum conteúdo detalhado cadastrado neste tópico ainda.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
