'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  BackButton,
  Card,
  Input,
  TextArea,
  Select,
  Switch,
  PrimaryButton,
  SecondaryButton,
  MaterialSymbol,
  ConfirmDialog,
  AppDialog,
  toast,
} from '@/components/design-system';
import { useStakeScope } from '@/components/stake/management/stake-scope-provider';
import { useAuth } from '@/components/auth-provider';
import {
  getMissionaryGuide,
  saveMissionaryGuide,
  resetMissionaryGuideTopic,
  resetAllOriginalMissionaryGuideTopics,
  canManageMissionaryGuide,
  createEmptyGuideBlock,
} from '@/lib/services/stake-missionary-guide';
import type {
  MissionaryGuideData,
  MissionaryGuideTopic,
  MissionaryGuideBlock,
  MissionaryGuideBlockType,
  MissionaryGuideStepItem,
  MissionaryGuideReferenceItem,
} from '@/lib/types';
import { cn } from '@/lib/utils';

const SUGGESTED_ICONS = [
  { value: 'menu_book', label: 'Livro / Manual (menu_book)' },
  { value: 'groups', label: 'Reunião / Grupo (groups)' },
  { value: 'flag', label: 'Metas / Indicadores (flag)' },
  { value: 'handshake', label: 'Parceria / Integração (handshake)' },
  { value: 'assignment', label: 'Plano / Tarefas (assignment)' },
  { value: 'calendar_month', label: 'Calendário (calendar_month)' },
  { value: 'person_check', label: 'Acompanhamento (person_check)' },
  { value: 'school', label: 'Treinamento / Ensino (school)' },
  { value: 'church', label: 'Igreja / Ala (church)' },
  { value: 'lightbulb', label: 'Ideias / Destaques (lightbulb)' },
  { value: 'chat', label: 'Comunicação (chat)' },
  { value: 'star', label: 'Destaque Geral (star)' },
];

const BLOCK_TYPES: { type: MissionaryGuideBlockType; label: string; icon: string; desc: string }[] = [
  { type: 'subtitle', label: 'Subtítulo', icon: 'title', desc: 'Divisor de seção interna com barra de destaque' },
  { type: 'paragraph', label: 'Parágrafo', icon: 'notes', desc: 'Texto explicativo contínuo para leitura confortável' },
  { type: 'list', label: 'Lista de Pontos', icon: 'format_list_bulleted', desc: 'Lista com marcadores ou numerada' },
  { type: 'steps', label: 'Passo a Passo', icon: 'format_list_numbered', desc: 'Etapas sequenciais com número, título e descrição' },
  { type: 'highlight', label: 'Caixa de Destaque', icon: 'lightbulb', desc: 'Aviso ou princípio central em amarelo suave' },
  { type: 'questions', label: 'Perguntas Práticas', icon: 'help_outline', desc: 'Perguntas para análise e reflexão na reunião' },
  { type: 'references', label: 'Referências Oficiais', icon: 'auto_stories', desc: 'Links clicáveis para o Manual Geral ou Pregar Meu Evangelho' },
];

export default function EditarGuiaCoordenacaoMissionariaPage() {
  const router = useRouter();
  const { stake } = useStakeScope();
  const { user } = useAuth();
  const stakeId = stake?.id || 's1';

  const [mounted, setMounted] = useState(false);
  const [guide, setGuide] = useState<MissionaryGuideData | null>(null);
  const [selectedTopicId, setSelectedTopicId] = useState<string>('');
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Dialog states
  const [showResetAllConfirm, setShowResetAllConfirm] = useState(false);
  const [topicToReset, setTopicToReset] = useState<MissionaryGuideTopic | null>(null);
  const [topicToDelete, setTopicToDelete] = useState<MissionaryGuideTopic | null>(null);
  const [blockToDelete, setBlockToDelete] = useState<{ topicId: string; blockIndex: number } | null>(null);
  const [showAddTopicDialog, setShowAddTopicDialog] = useState(false);
  const [newTopicTitle, setNewTopicTitle] = useState('');
  const [newTopicDescription, setNewTopicDescription] = useState('');
  const [newTopicIcon, setNewTopicIcon] = useState('menu_book');
  const [showAddBlockDialog, setShowAddBlockDialog] = useState(false);

  useEffect(() => {
    setMounted(true);
    const initialGuide = getMissionaryGuide(stakeId);
    setGuide(initialGuide);
    if (initialGuide.topics.length > 0) {
      setSelectedTopicId(initialGuide.topics[0].id);
    }
  }, [stakeId]);

  // Warn on browser leave if dirty
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  const canManage = mounted && user ? canManageMissionaryGuide(user, stakeId) : false;

  const currentTopic = useMemo(() => {
    if (!guide) return null;
    return guide.topics.find((t) => t.id === selectedTopicId) || guide.topics[0] || null;
  }, [guide, selectedTopicId]);

  // Topic Helpers
  const handleSelectTopic = (topicId: string) => {
    setSelectedTopicId(topicId);
  };

  const handleUpdateTopicField = (field: keyof MissionaryGuideTopic, value: any) => {
    if (!guide || !currentTopic) return;
    setGuide((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        topics: prev.topics.map((t) => (t.id === currentTopic.id ? { ...t, [field]: value } : t)),
      };
    });
    setIsDirty(true);
  };

  const handleMoveTopic = (topicId: string, direction: 'up' | 'down') => {
    if (!guide) return;
    const index = guide.topics.findIndex((t) => t.id === topicId);
    if (index === -1) return;
    if (direction === 'up' && index === 0) return;
    if (direction === 'down' && index === guide.topics.length - 1) return;

    const newTopics = [...guide.topics];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    const temp = newTopics[index];
    newTopics[index] = newTopics[targetIndex];
    newTopics[targetIndex] = temp;

    // Recalculate orders
    const reordered = newTopics.map((t, i) => ({ ...t, order: i + 1 }));

    setGuide((prev) => (prev ? { ...prev, topics: reordered } : prev));
    setIsDirty(true);
  };

  const handleToggleTopicActive = (topicId: string) => {
    if (!guide) return;
    setGuide((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        topics: prev.topics.map((t) =>
          t.id === topicId ? { ...t, visible: !(t.visible ?? true) } : t
        ),
      };
    });
    setIsDirty(true);
  };

  const handleCreateTopic = () => {
    if (!guide || !newTopicTitle.trim()) return;
    const newTopic: MissionaryGuideTopic = {
      id: `custom-topic-${Date.now()}`,
      title: newTopicTitle.trim(),
      description: newTopicDescription.trim(),
      icon: newTopicIcon,
      order: guide.topics.length + 1,
      visible: true,
      isOriginal: false,
      blocks: [
        {
          id: `block-${Date.now()}-1`,
          type: 'paragraph',
          order: 1,
          text: 'Descreva aqui as orientações e diretrizes deste tópico.',
          isOriginal: false,
        },
      ],
    };

    setGuide((prev) => (prev ? { ...prev, topics: [...prev.topics, newTopic] } : prev));
    setSelectedTopicId(newTopic.id);
    setIsDirty(true);
    setShowAddTopicDialog(false);
    setNewTopicTitle('');
    setNewTopicDescription('');
    setNewTopicIcon('menu_book');
    toast.success('Novo tópico criado com sucesso!');
  };

  const handleDeleteCustomTopic = () => {
    if (!guide || !topicToDelete) return;
    const filtered = guide.topics
      .filter((t) => t.id !== topicToDelete.id)
      .map((t, idx) => ({ ...t, order: idx + 1 }));

    setGuide((prev) => (prev ? { ...prev, topics: filtered } : prev));
    if (selectedTopicId === topicToDelete.id) {
      setSelectedTopicId(filtered[0]?.id || '');
    }
    setIsDirty(true);
    setTopicToDelete(null);
    toast.success('Tópico personalizado excluído');
  };

  const handleResetTopic = () => {
    if (!guide || !topicToReset) return;
    const freshGuide = resetMissionaryGuideTopic(stakeId, topicToReset.id);
    setGuide(freshGuide);
    setIsDirty(false);
    setTopicToReset(null);
    toast.success(`Tópico "${topicToReset.title}" restaurado aos padrões oficiais.`);
  };

  const handleResetAllOriginals = () => {
    const freshGuide = resetAllOriginalMissionaryGuideTopics(stakeId);
    setGuide(freshGuide);
    setIsDirty(false);
    setShowResetAllConfirm(false);
    toast.success('Tópicos oficiais restaurados aos padrões da Igreja. Tópicos personalizados foram preservados.');
  };

  // Block Helpers
  const handleAddBlock = (type: MissionaryGuideBlockType) => {
    if (!guide || !currentTopic) return;
    const newBlock = createEmptyGuideBlock(type);
    const updatedBlocks = [...currentTopic.blocks, newBlock];

    handleUpdateTopicField('blocks', updatedBlocks);
    setShowAddBlockDialog(false);
    toast.success(`Bloco "${type}" adicionado.`);
  };

  const handleMoveBlock = (blockIndex: number, direction: 'up' | 'down') => {
    if (!currentTopic) return;
    if (direction === 'up' && blockIndex === 0) return;
    if (direction === 'down' && blockIndex === currentTopic.blocks.length - 1) return;

    const newBlocks = [...currentTopic.blocks];
    const targetIndex = direction === 'up' ? blockIndex - 1 : blockIndex + 1;
    const temp = newBlocks[blockIndex];
    newBlocks[blockIndex] = newBlocks[targetIndex];
    newBlocks[targetIndex] = temp;

    handleUpdateTopicField('blocks', newBlocks);
  };

  const handleUpdateBlock = (blockIndex: number, updated: MissionaryGuideBlock) => {
    if (!currentTopic) return;
    const newBlocks = [...currentTopic.blocks];
    newBlocks[blockIndex] = updated;
    handleUpdateTopicField('blocks', newBlocks);
  };

  const handleDeleteBlock = () => {
    if (!currentTopic || !blockToDelete) return;
    const newBlocks = currentTopic.blocks.filter((_, idx) => idx !== blockToDelete.blockIndex);
    handleUpdateTopicField('blocks', newBlocks);
    setBlockToDelete(null);
    toast.success('Bloco de conteúdo removido');
  };

  // Save changes
  const handleSaveAll = () => {
    if (!guide) return;
    setIsSaving(true);
    try {
      saveMissionaryGuide(stakeId, guide);
      setIsDirty(false);
      toast.success('Guia de Coordenação Missionária salvo com sucesso!');
    } catch {
      toast.error('Erro ao salvar alterações no guia.');
    } finally {
      setIsSaving(false);
    }
  };

  if (!mounted) return null;

  // Unauthorized guard
  if (!canManage) {
    return (
      <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
        <div className="flex items-center gap-3">
          <BackButton href="/estaca/sumo/coordenacao-missionaria/guia" />
        </div>
        <Card className="p-8 text-center space-y-4 bg-surface-container-lowest border border-outline-variant/30">
          <div className="w-12 h-12 rounded-full bg-rose-500/15 text-rose-600 flex items-center justify-center mx-auto">
            <MaterialSymbol name="lock" size={26} />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-on-surface">
              Acesso Restrito
            </h2>
            <p className="text-xs sm:text-sm text-on-surface-variant max-w-md mx-auto mt-1 leading-relaxed">
              Apenas membros da presidência da estaca e líderes autorizados do conselho têm permissão para editar os conteúdos do Guia de Coordenação Missionária.
            </p>
          </div>
          <Link
            href="/estaca/sumo/coordenacao-missionaria/guia"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-management text-white text-xs font-bold no-underline transition hover:bg-management/90 mx-auto"
          >
            <MaterialSymbol name="arrow_back" size={16} />
            <span>Voltar ao Guia</span>
          </Link>
        </Card>
      </div>
    );
  }

  if (!guide) return null;

  return (
    <div className="flex flex-col pb-8 gap-3.5 w-full max-w-5xl mx-auto">
      {/* Top Header & Global Actions */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <BackButton href="/estaca/sumo/coordenacao-missionaria/guia" />
          {isDirty && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-warning-container text-on-warning-container text-[11px] font-bold border border-warning-border">
              <span className="w-1.5 h-1.5 rounded-full bg-warning" aria-hidden="true" />
              Alterações não salvas
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 justify-end">
          <SecondaryButton
            onClick={() => setShowResetAllConfirm(true)}
            className="text-xs px-3 py-2 flex items-center gap-1.5"
            title="Restaura os 6 tópicos originais sem apagar os personalizados"
          >
            <MaterialSymbol name="restore" size={16} />
            <span className="hidden sm:inline">Restaurar padrões oficiais</span>
            <span className="sm:hidden">Padrões</span>
          </SecondaryButton>

          <PrimaryButton
            onClick={handleSaveAll}
            disabled={!isDirty || isSaving}
            className="text-xs px-4 py-2 flex items-center gap-1.5 shadow-2xs"
            id="btn-save-guide"
          >
            <MaterialSymbol name={isSaving ? 'hourglass_top' : 'save'} size={16} />
            <span>{isSaving ? 'Salvando...' : 'Salvar alterações'}</span>
          </PrimaryButton>
        </div>
      </div>

      {/* Page Title Card */}
      <Card className="p-4 sm:p-5 bg-surface-container-lowest border border-outline-variant/30 space-y-1.5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-management/15 text-management flex items-center justify-center shrink-0">
            <MaterialSymbol name="edit_note" size={22} />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-bold text-on-surface">
              Gerenciar Guia de Coordenação Missionária
            </h1>
            <p className="text-xs text-on-surface-variant leading-relaxed">
              Personalize tópicos, adicione blocos de orientação ou restaure os modelos oficiais conforme necessário.
            </p>
          </div>
        </div>
      </Card>

      {/* Main Grid: Topic Selector (Left) & Active Topic Editor (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
        {/* TOPIC LIST (Sidebar / Selector) */}
        <div className="lg:col-span-4 space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xs font-bold text-on-surface uppercase tracking-wider text-on-surface-variant">
              Tópicos do Guia ({guide.topics.length})
            </h2>
            <button
              type="button"
              onClick={() => setShowAddTopicDialog(true)}
              className="inline-flex items-center gap-1 text-xs font-bold text-management hover:underline cursor-pointer"
            >
              <MaterialSymbol name="add" size={16} />
              <span>Novo tópico</span>
            </button>
          </div>

          <div className="space-y-2">
            {guide.topics.map((topic, idx) => {
              const isSelected = currentTopic?.id === topic.id;
              const isOriginal = topic.isOriginal ?? topic.id.startsWith('topic-');

              return (
                <div
                  key={topic.id}
                  onClick={() => handleSelectTopic(topic.id)}
                  className={cn(
                    'p-3 rounded-2xl border transition-all cursor-pointer select-none space-y-2',
                    isSelected
                      ? 'border-management bg-surface-container-lowest shadow-2xs'
                      : 'border-outline-variant/30 bg-surface-container-lowest/60 hover:bg-surface-container-lowest hover:border-outline-variant/60',
                    topic.visible === false && 'opacity-60'
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={cn(
                          'w-7 h-7 rounded-full flex items-center justify-center text-xs shrink-0',
                          isSelected
                            ? 'bg-management text-white'
                            : 'bg-surface-container-high text-on-surface-variant'
                        )}
                      >
                        <MaterialSymbol name={topic.icon || 'menu_book'} size={16} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[10px] font-bold text-on-surface-variant">
                            #{topic.order || idx + 1}
                          </span>
                          <span
                            className={cn(
                              'text-[9px] px-1.5 py-0.2 rounded-full font-bold uppercase tracking-wider',
                              isOriginal
                                ? 'bg-primary-container text-on-primary-container'
                                : 'bg-success-container text-on-success-container'
                            )}
                          >
                            {isOriginal ? 'Padrão' : 'Personalizado'}
                          </span>
                        </div>
                        <h3 className="text-xs sm:text-sm font-bold text-on-surface truncate">
                          {topic.title}
                        </h3>
                      </div>
                    </div>

                    {/* Topic item quick actions */}
                    <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => handleMoveTopic(topic.id, 'up')}
                        disabled={idx === 0}
                        className="p-1 text-on-surface-variant hover:text-on-surface disabled:opacity-30 rounded cursor-pointer"
                        title="Mover para cima"
                      >
                        <MaterialSymbol name="arrow_upward" size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveTopic(topic.id, 'down')}
                        disabled={idx === guide.topics.length - 1}
                        className="p-1 text-on-surface-variant hover:text-on-surface disabled:opacity-30 rounded cursor-pointer"
                        title="Mover para baixo"
                      >
                        <MaterialSymbol name="arrow_downward" size={14} />
                      </button>
                    </div>
                  </div>

                  {/* Badges and controls bar */}
                  <div
                    className="flex items-center justify-between text-[11px] pt-1 border-t border-outline-variant/15 text-on-surface-variant"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleTopicActive(topic.id)}
                      className="inline-flex items-center gap-1 hover:text-on-surface cursor-pointer"
                    >
                      <MaterialSymbol
                        name={topic.visible !== false ? 'visibility' : 'visibility_off'}
                        size={14}
                        className={topic.visible !== false ? 'text-management' : 'text-on-surface-variant'}
                      />
                      <span>{topic.visible !== false ? 'Visível' : 'Oculto'}</span>
                    </button>

                    <div className="flex items-center gap-2">
                      {isOriginal ? (
                        <button
                          type="button"
                          onClick={() => setTopicToReset(topic)}
                          className="hover:text-management inline-flex items-center gap-0.5 cursor-pointer"
                          title="Restaurar este tópico original para a versão padrão de fábrica"
                        >
                          <MaterialSymbol name="restore" size={13} />
                          <span>Padrão</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setTopicToDelete(topic)}
                          className="hover:text-rose-600 inline-flex items-center gap-0.5 cursor-pointer text-rose-600/80"
                          title="Excluir tópico personalizado"
                        >
                          <MaterialSymbol name="delete" size={13} />
                          <span>Excluir</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* ACTIVE TOPIC DETAIL EDITOR (Right) */}
        <div className="lg:col-span-8 space-y-3.5">
          {currentTopic ? (
            <>
              {/* Topic Metadata Editor */}
              <Card className="p-4 sm:p-5 bg-surface-container-lowest border border-outline-variant/30 space-y-4">
                <div className="flex items-center justify-between gap-2 border-b border-outline-variant/15 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-management" />
                    <h2 className="text-sm font-bold text-on-surface">
                      Configurações do Tópico #{currentTopic.order}
                    </h2>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-on-surface-variant">Visível aos leitores</span>
                    <Switch
                      checked={currentTopic.visible !== false}
                      onChange={() => handleToggleTopicActive(currentTopic.id)}
                    />
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-on-surface mb-1">
                      Título do Tópico
                    </label>
                    <Input
                      value={currentTopic.title}
                      onChange={(e) => handleUpdateTopicField('title', e.target.value)}
                      placeholder="Ex.: 1. Natureza e Propósito da Reunião"
                      className="text-xs sm:text-sm"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-on-surface mb-1">
                        Ícone do Tópico
                      </label>
                      <Select
                        value={currentTopic.icon}
                        onChange={(e) => handleUpdateTopicField('icon', e.target.value)}
                        className="text-xs sm:text-sm"
                      >
                        {SUGGESTED_ICONS.map((ic) => (
                          <option key={ic.value} value={ic.value}>
                            {ic.label}
                          </option>
                        ))}
                      </Select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-on-surface mb-1">
                        Ordem de Exibição
                      </label>
                      <Input
                        type="number"
                        value={currentTopic.order}
                        onChange={(e) => handleUpdateTopicField('order', Number(e.target.value) || 1)}
                        className="text-xs sm:text-sm"
                        min={1}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-on-surface mb-1">
                      Descrição Resumida / Objetivo
                    </label>
                    <TextArea
                      value={currentTopic.description}
                      onChange={(e) => handleUpdateTopicField('description', e.target.value)}
                      placeholder="Breve resumo do que este tópico ensina..."
                      rows={2}
                      className="text-xs sm:text-sm"
                    />
                  </div>
                </div>
              </Card>

              {/* Topic Blocks Editor */}
              <div className="space-y-3">
                <div className="flex items-center justify-between px-1">
                  <div>
                    <h3 className="text-xs font-bold text-on-surface uppercase tracking-wider text-on-surface-variant">
                      Blocos de Conteúdo ({currentTopic.blocks.length})
                    </h3>
                    <p className="text-[11px] text-on-surface-variant">
                      Estruture o conteúdo combinando textos, passos, listas e referências.
                    </p>
                  </div>
                  <PrimaryButton
                    onClick={() => setShowAddBlockDialog(true)}
                    className="text-xs px-3 py-1.5 flex items-center gap-1"
                    id="btn-add-block"
                  >
                    <MaterialSymbol name="add" size={16} />
                    <span>Adicionar bloco</span>
                  </PrimaryButton>
                </div>

                {currentTopic.blocks.length === 0 && (
                  <Card className="p-6 text-center space-y-2 bg-surface-container-lowest border-dashed border-2 border-outline-variant/40">
                    <p className="text-xs text-on-surface-variant">
                      Nenhum bloco de conteúdo cadastrado neste tópico ainda.
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowAddBlockDialog(true)}
                      className="text-xs font-bold text-management hover:underline cursor-pointer"
                    >
                      Clique para adicionar o primeiro bloco
                    </button>
                  </Card>
                )}

                {/* List of Blocks */}
                <div className="space-y-3">
                  {currentTopic.blocks.map((block, bIdx) => (
                    <BlockEditorCard
                      key={block.id || bIdx}
                      block={block}
                      index={bIdx}
                      totalBlocks={currentTopic.blocks.length}
                      onUpdate={(updated) => handleUpdateBlock(bIdx, updated)}
                      onMove={(direction) => handleMoveBlock(bIdx, direction)}
                      onDelete={() => setBlockToDelete({ topicId: currentTopic.id, blockIndex: bIdx })}
                    />
                  ))}
                </div>
              </div>
            </>
          ) : (
            <Card className="p-8 text-center space-y-2 bg-surface-container-lowest">
              <p className="text-xs sm:text-sm text-on-surface-variant">
                Selecione um tópico na lista ao lado para editar seu conteúdo.
              </p>
            </Card>
          )}
        </div>
      </div>

      {/* MODAL: Adicionar Novo Tópico */}
      <AppDialog
        isOpen={showAddTopicDialog}
        onClose={() => setShowAddTopicDialog(false)}
        className="max-w-md p-5"
      >
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-management/15 text-management flex items-center justify-center shrink-0">
              <MaterialSymbol name="add_circle" size={22} />
            </div>
            <div>
              <h3 className="font-bold text-sm sm:text-base text-on-surface">
                Criar Novo Tópico
              </h3>
              <p className="text-xs text-on-surface-variant">
                Adicione um tópico personalizado ao guia de coordenação.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-on-surface mb-1">
                Título do Tópico *
              </label>
              <Input
                value={newTopicTitle}
                onChange={(e) => setNewTopicTitle(e.target.value)}
                placeholder="Ex.: Acompanhamento de Novas Gerações"
                className="text-xs sm:text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-on-surface mb-1">
                Ícone Sugerido
              </label>
              <Select
                value={newTopicIcon}
                onChange={(e) => setNewTopicIcon(e.target.value)}
                className="text-xs sm:text-sm"
              >
                {SUGGESTED_ICONS.map((ic) => (
                  <option key={ic.value} value={ic.value}>
                    {ic.label}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <label className="block text-xs font-bold text-on-surface mb-1">
                Descrição Resumida
              </label>
              <TextArea
                value={newTopicDescription}
                onChange={(e) => setNewTopicDescription(e.target.value)}
                placeholder="Objetivo principal e foco prático deste tópico..."
                rows={2}
                className="text-xs sm:text-sm"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-outline-variant/15">
            <SecondaryButton onClick={() => setShowAddTopicDialog(false)} className="text-xs">
              Cancelar
            </SecondaryButton>
            <PrimaryButton
              onClick={handleCreateTopic}
              disabled={!newTopicTitle.trim()}
              className="text-xs"
            >
              Criar Tópico
            </PrimaryButton>
          </div>
        </div>
      </AppDialog>

      {/* MODAL: Adicionar Novo Bloco de Conteúdo */}
      <AppDialog
        isOpen={showAddBlockDialog}
        onClose={() => setShowAddBlockDialog(false)}
        className="max-w-lg p-5"
      >
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-management/15 text-management flex items-center justify-center shrink-0">
              <MaterialSymbol name="widgets" size={22} />
            </div>
            <div>
              <h3 className="font-bold text-sm sm:text-base text-on-surface">
                Escolha o Tipo de Bloco
              </h3>
              <p className="text-xs text-on-surface-variant">
                Selecione o formato ideal para a orientação que deseja incluir.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[60vh] overflow-y-auto pr-1">
            {BLOCK_TYPES.map((bt) => (
              <button
                key={bt.type}
                type="button"
                onClick={() => handleAddBlock(bt.type)}
                className="p-3 rounded-xl border border-outline-variant/30 hover:border-management hover:bg-management/5 transition text-left space-y-1 group cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-full bg-surface-container-high group-hover:bg-management/20 group-hover:text-management flex items-center justify-center text-on-surface-variant shrink-0 transition-colors">
                    <MaterialSymbol name={bt.icon} size={16} />
                  </div>
                  <h4 className="font-bold text-xs sm:text-sm text-on-surface group-hover:text-management transition-colors">
                    {bt.label}
                  </h4>
                </div>
                <p className="text-[11px] text-on-surface-variant leading-relaxed pl-9">
                  {bt.desc}
                </p>
              </button>
            ))}
          </div>

          <div className="flex justify-end pt-2 border-t border-outline-variant/15">
            <SecondaryButton onClick={() => setShowAddBlockDialog(false)} className="text-xs">
              Cancelar
            </SecondaryButton>
          </div>
        </div>
      </AppDialog>

      {/* CONFIRM: Restaurar todos os tópicos originais */}
      <ConfirmDialog
        isOpen={showResetAllConfirm}
        title="Restaurar Modelos Oficiais da Igreja?"
        description="Esta ação redefinirá os 6 tópicos originais para o texto oficial padrão de fábrica. Tópicos personalizados que você criou NÃO serão excluídos."
        confirmText="Restaurar originais"
        cancelText="Cancelar"
        isDestructive={false}
        onConfirm={handleResetAllOriginals}
        onCancel={() => setShowResetAllConfirm(false)}
      />

      {/* CONFIRM: Restaurar tópico original individual */}
      <ConfirmDialog
        isOpen={!!topicToReset}
        title={`Restaurar "${topicToReset?.title}"?`}
        description="O conteúdo deste tópico será substituído pela versão oficial padrão da Igreja. Quaisquer edições personalizadas salvas nele serão perdidas."
        confirmText="Restaurar tópico"
        cancelText="Cancelar"
        isDestructive={false}
        onConfirm={handleResetTopic}
        onCancel={() => setTopicToReset(null)}
      />

      {/* CONFIRM: Excluir tópico personalizado */}
      <ConfirmDialog
        isOpen={!!topicToDelete}
        title={`Excluir "${topicToDelete?.title}"?`}
        description="Tem certeza de que deseja remover este tópico personalizado? Esta ação não pode ser desfeita."
        confirmText="Excluir tópico"
        cancelText="Cancelar"
        isDestructive={true}
        onConfirm={handleDeleteCustomTopic}
        onCancel={() => setTopicToDelete(null)}
      />

      {/* CONFIRM: Excluir bloco de conteúdo */}
      <ConfirmDialog
        isOpen={!!blockToDelete}
        title="Remover Bloco de Conteúdo?"
        description="Deseja remover este bloco do tópico selecionado?"
        confirmText="Remover bloco"
        cancelText="Cancelar"
        isDestructive={true}
        onConfirm={handleDeleteBlock}
        onCancel={() => setBlockToDelete(null)}
      />
    </div>
  );
}

/**
 * Subcomponent to edit a single content block based on its type
 */
function BlockEditorCard({
  block,
  index,
  totalBlocks,
  onUpdate,
  onMove,
  onDelete,
}: {
  block: MissionaryGuideBlock;
  index: number;
  totalBlocks: number;
  onUpdate: (updated: MissionaryGuideBlock) => void;
  onMove: (direction: 'up' | 'down') => void;
  onDelete: () => void;
}) {
  const meta = BLOCK_TYPES.find((t) => t.type === block.type) || BLOCK_TYPES[1];

  return (
    <Card className="p-3.5 sm:p-4 bg-surface-container-lowest border border-outline-variant/30 space-y-3">
      {/* Block Header */}
      <div className="flex items-center justify-between gap-2 border-b border-outline-variant/15 pb-2">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-full bg-management/10 text-management flex items-center justify-center shrink-0">
            <MaterialSymbol name={meta.icon} size={15} />
          </div>
          <span className="text-xs font-bold text-on-surface">
            {meta.label} <span className="text-on-surface-variant font-normal">#{index + 1}</span>
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onMove('up')}
            disabled={index === 0}
            className="p-1 text-on-surface-variant hover:text-on-surface disabled:opacity-30 rounded cursor-pointer"
            title="Mover bloco para cima"
          >
            <MaterialSymbol name="arrow_upward" size={14} />
          </button>
          <button
            type="button"
            onClick={() => onMove('down')}
            disabled={index === totalBlocks - 1}
            className="p-1 text-on-surface-variant hover:text-on-surface disabled:opacity-30 rounded cursor-pointer"
            title="Mover bloco para baixo"
          >
            <MaterialSymbol name="arrow_downward" size={14} />
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="p-1 text-rose-500 hover:text-rose-700 rounded cursor-pointer ml-1"
            title="Remover bloco"
          >
            <MaterialSymbol name="delete" size={15} />
          </button>
        </div>
      </div>

      {/* Block Body Editor depending on type */}
      {block.type === 'subtitle' && (
        <div>
          <label className="block text-[11px] font-bold text-on-surface mb-1">
            Texto do Subtítulo
          </label>
          <Input
            value={block.title || block.text || (block as any).content || ''}
            onChange={(e) => onUpdate({ ...block, title: e.target.value, text: e.target.value })}
            placeholder="Ex.: Antes da Reunião de Coordenação"
            className="text-xs"
          />
        </div>
      )}

      {block.type === 'paragraph' && (
        <div>
          <label className="block text-[11px] font-bold text-on-surface mb-1">
            Texto do Parágrafo
          </label>
          <TextArea
            value={block.text || (block as any).content || ''}
            onChange={(e) => onUpdate({ ...block, text: e.target.value })}
            placeholder="Digite o texto explicativo..."
            rows={3}
            className="text-xs"
          />
        </div>
      )}

      {block.type === 'list' && (
        <div className="space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-bold text-on-surface mb-1">
                Título da Lista (opcional)
              </label>
              <Input
                value={block.title || ''}
                onChange={(e) => onUpdate({ ...block, title: e.target.value })}
                placeholder="Ex.: Pontos a serem observados"
                className="text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-on-surface mb-1">
                Estilo da Lista
              </label>
              <Select
                value={block.ordered ? 'numbered' : 'bullet'}
                onChange={(e) => onUpdate({ ...block, ordered: e.target.value === 'numbered' })}
                className="text-xs"
              >
                <option value="bullet">Marcadores com pontos (•)</option>
                <option value="numbered">Numerada (1, 2, 3...)</option>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-[11px] font-bold text-on-surface">
              Itens da Lista ({(block.items || []).length})
            </label>
            {(block.items || []).map((item, itemIdx) => (
              <div key={itemIdx} className="flex items-center gap-2">
                <span className="text-xs text-on-surface-variant font-bold w-4 text-right">
                  {block.ordered ? `${itemIdx + 1}.` : '•'}
                </span>
                <Input
                  value={item}
                  onChange={(e) => {
                    const nextItems = [...(block.items || [])];
                    nextItems[itemIdx] = e.target.value;
                    onUpdate({ ...block, items: nextItems });
                  }}
                  className="text-xs flex-1"
                  placeholder="Texto do item..."
                />
                <button
                  type="button"
                  onClick={() => {
                    const nextItems = (block.items || []).filter((_, idx) => idx !== itemIdx);
                    onUpdate({ ...block, items: nextItems });
                  }}
                  className="p-1 text-on-surface-variant hover:text-rose-500 rounded cursor-pointer"
                  title="Remover item"
                >
                  <MaterialSymbol name="close" size={14} />
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() => {
                const nextItems = [...(block.items || []), ''];
                onUpdate({ ...block, items: nextItems });
              }}
              className="inline-flex items-center gap-1 text-xs font-bold text-management hover:underline cursor-pointer pt-1"
            >
              <MaterialSymbol name="add" size={14} />
              <span>Adicionar item à lista</span>
            </button>
          </div>
        </div>
      )}

      {block.type === 'steps' && (
        <div className="space-y-2.5">
          <div>
            <label className="block text-[11px] font-bold text-on-surface mb-1">
              Título da Sequência (opcional)
            </label>
            <Input
              value={block.title || ''}
              onChange={(e) => onUpdate({ ...block, title: e.target.value })}
              placeholder="Ex.: Ciclo Operacional Mensal"
              className="text-xs"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-[11px] font-bold text-on-surface">
              Etapas do Passo a Passo ({(block.steps || []).length})
            </label>
            {(block.steps || []).map((st, stepIdx) => (
              <div
                key={stepIdx}
                className="p-2.5 rounded-xl bg-surface-container-low/70 border border-outline-variant/20 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-management text-white text-[11px] font-bold flex items-center justify-center">
                      {st.stepNumber || stepIdx + 1}
                    </span>
                    <span className="text-xs font-bold text-on-surface">Etapa {st.stepNumber || stepIdx + 1}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const nextSteps = (block.steps || []).filter((_, idx) => idx !== stepIdx);
                      onUpdate({ ...block, steps: nextSteps });
                    }}
                    className="p-1 text-rose-500 hover:text-rose-700 rounded cursor-pointer"
                    title="Remover etapa"
                  >
                    <MaterialSymbol name="delete" size={14} />
                  </button>
                </div>

                <div className="space-y-1.5">
                  <Input
                    value={st.title}
                    onChange={(e) => {
                      const nextSteps = [...(block.steps || [])];
                      nextSteps[stepIdx] = { ...nextSteps[stepIdx], title: e.target.value };
                      onUpdate({ ...block, steps: nextSteps });
                    }}
                    placeholder="Título da etapa (ex.: Antes da reunião)"
                    className="text-xs font-semibold"
                  />
                  <TextArea
                    value={st.description}
                    onChange={(e) => {
                      const nextSteps = [...(block.steps || [])];
                      nextSteps[stepIdx] = { ...nextSteps[stepIdx], description: e.target.value };
                      onUpdate({ ...block, steps: nextSteps });
                    }}
                    placeholder="Descrição do que fazer nesta etapa..."
                    rows={2}
                    className="text-xs"
                  />
                </div>
              </div>
            ))}

            <button
              type="button"
              onClick={() => {
                const nextSteps: MissionaryGuideStepItem[] = [
                  ...(block.steps || []),
                  {
                    stepNumber: (block.steps || []).length + 1,
                    title: '',
                    description: '',
                  },
                ];
                onUpdate({ ...block, steps: nextSteps });
              }}
              className="inline-flex items-center gap-1 text-xs font-bold text-management hover:underline cursor-pointer pt-1"
            >
              <MaterialSymbol name="add" size={14} />
              <span>Adicionar etapa</span>
            </button>
          </div>
        </div>
      )}

      {block.type === 'highlight' && (
        <div className="space-y-2">
          <div>
            <label className="block text-[11px] font-bold text-on-surface mb-1">
              Título do Destaque
            </label>
            <Input
              value={block.title || ''}
              onChange={(e) => onUpdate({ ...block, title: e.target.value })}
              placeholder="Ex.: Atenção aos Indicadores"
              className="text-xs font-bold"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-on-surface mb-1">
              Texto da Caixa de Destaque
            </label>
            <TextArea
              value={block.text || (block as any).content || ''}
              onChange={(e) => onUpdate({ ...block, text: e.target.value })}
              placeholder="Digite a mensagem de alerta, lembrete ou princípio-chave..."
              rows={2}
              className="text-xs"
            />
          </div>
        </div>
      )}

      {block.type === 'questions' && (
        <div className="space-y-2.5">
          <div>
            <label className="block text-[11px] font-bold text-on-surface mb-1">
              Título da Seção de Perguntas
            </label>
            <Input
              value={block.title || ''}
              onChange={(e) => onUpdate({ ...block, title: e.target.value })}
              placeholder="Ex.: Perguntas para a Reunião"
              className="text-xs font-bold"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-[11px] font-bold text-on-surface">
              Perguntas Práticas ({(block.items || []).length})
            </label>
            {(block.items || []).map((q, qIdx) => (
              <div key={qIdx} className="flex items-center gap-2">
                <span className="text-xs text-management font-bold">?</span>
                <Input
                  value={q}
                  onChange={(e) => {
                    const nextItems = [...(block.items || [])];
                    nextItems[qIdx] = e.target.value;
                    onUpdate({ ...block, items: nextItems });
                  }}
                  className="text-xs flex-1"
                  placeholder="Ex.: Quem são os pesquisadores com data de batismo marcada?"
                />
                <button
                  type="button"
                  onClick={() => {
                    const nextItems = (block.items || []).filter((_, idx) => idx !== qIdx);
                    onUpdate({ ...block, items: nextItems });
                  }}
                  className="p-1 text-on-surface-variant hover:text-rose-500 rounded cursor-pointer"
                  title="Remover pergunta"
                >
                  <MaterialSymbol name="close" size={14} />
                </button>
              </div>
            ))}

            <button
              type="button"
              onClick={() => {
                const nextItems = [...(block.items || []), ''];
                onUpdate({ ...block, items: nextItems });
              }}
              className="inline-flex items-center gap-1 text-xs font-bold text-management hover:underline cursor-pointer pt-1"
            >
              <MaterialSymbol name="add" size={14} />
              <span>Adicionar pergunta</span>
            </button>
          </div>
        </div>
      )}

      {block.type === 'references' && (
        <div className="space-y-2.5">
          <div>
            <label className="block text-[11px] font-bold text-on-surface mb-1">
              Título da Seção de Referências
            </label>
            <Input
              value={block.title || ''}
              onChange={(e) => onUpdate({ ...block, title: e.target.value })}
              placeholder="Ex.: Referências Oficiais da Igreja"
              className="text-xs font-bold"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-[11px] font-bold text-on-surface">
              Links Oficiais ({(block.references || []).length})
            </label>
            {(block.references || []).map((ref, refIdx) => (
              <div
                key={refIdx}
                className="p-2.5 rounded-xl bg-surface-container-low/70 border border-outline-variant/20 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-on-surface">
                    Referência #{refIdx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const nextRefs = (block.references || []).filter((_, idx) => idx !== refIdx);
                      onUpdate({ ...block, references: nextRefs });
                    }}
                    className="p-1 text-rose-500 hover:text-rose-700 rounded cursor-pointer"
                    title="Remover referência"
                  >
                    <MaterialSymbol name="delete" size={14} />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  <Input
                    value={ref.title || ''}
                    onChange={(e) => {
                      const nextRefs = [...(block.references || [])];
                      nextRefs[refIdx] = { ...nextRefs[refIdx], title: e.target.value };
                      onUpdate({ ...block, references: nextRefs });
                    }}
                    placeholder="Título (ex.: Manual Geral 23.4)"
                    className="text-xs"
                  />
                  <Input
                    value={ref.source || ''}
                    onChange={(e) => {
                      const nextRefs = [...(block.references || [])];
                      nextRefs[refIdx] = { ...nextRefs[refIdx], source: e.target.value };
                      onUpdate({ ...block, references: nextRefs });
                    }}
                    placeholder="Fonte (ex.: Coordenação da Liderança)"
                    className="text-xs"
                  />
                </div>
                <Input
                  value={ref.url}
                  onChange={(e) => {
                    const nextRefs = [...(block.references || [])];
                    nextRefs[refIdx] = { ...nextRefs[refIdx], url: e.target.value };
                    onUpdate({ ...block, references: nextRefs });
                  }}
                  placeholder="URL (ex.: https://www.churchofjesuschrist.org/...)"
                  className="text-xs"
                />
              </div>
            ))}

            <button
              type="button"
              onClick={() => {
                const nextRefs: MissionaryGuideReferenceItem[] = [
                  ...(block.references || []),
                  {
                    title: '',
                    source: '',
                    url: 'https://www.churchofjesuschrist.org/study/manual/general-handbook?lang=por',
                  },
                ];
                onUpdate({ ...block, references: nextRefs });
              }}
              className="inline-flex items-center gap-1 text-xs font-bold text-management hover:underline cursor-pointer pt-1"
            >
              <MaterialSymbol name="add" size={14} />
              <span>Adicionar link de referência</span>
            </button>
          </div>
        </div>
      )}
    </Card>
  );
}
