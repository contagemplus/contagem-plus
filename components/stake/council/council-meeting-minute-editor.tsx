'use client';

import React, { useEffect, useState } from 'react';
import {
  AppBottomSheet,
  Card,
  Input,
  MaterialSymbol,
  PrimaryButton,
  SecondaryButton,
  Select,
  StatusChip,
  TextArea,
} from '@/components/design-system';
import type {
  CouncilCallingAction,
  CouncilMeetingTopicItem,
  StakeCouncilMeeting,
  Unit,
} from '@/lib/types';
import {
  getCouncilPotentialAttendees,
  type CouncilPotentialAttendee,
  type UpdateStakeCouncilMeetingInput,
} from '@/lib/services/stake-council';
import { formatMeetingDateDisplay } from '@/lib/services/stake-summary';

interface CouncilMeetingMinuteEditorProps {
  stakeId: string;
  meeting: StakeCouncilMeeting | null;
  units: Unit[];
  isOpen: boolean;
  onClose: () => void;
  onSave: (meetingId: string, changes: UpdateStakeCouncilMeetingInput) => void;
  isLoading?: boolean;
}

type MinuteEditorSection = 'general' | 'spiritual' | 'topics' | 'callings';

export function CouncilMeetingMinuteEditor({
  stakeId,
  meeting,
  units,
  isOpen,
  onClose,
  onSave,
  isLoading = false,
}: CouncilMeetingMinuteEditorProps) {
  // 1. Informações Gerais
  const [presidedBy, setPresidedBy] = useState('');
  const [conductedBy, setConductedBy] = useState('');
  const [selectedAttendeeIds, setSelectedAttendeeIds] = useState<string[]>([]);
  const [potentialAttendees, setPotentialAttendees] = useState<CouncilPotentialAttendee[]>([]);

  // 2. Mensagem Espiritual
  const [spiritualMessageSpeaker, setSpiritualMessageSpeaker] = useState('');
  const [spiritualMessage, setSpiritualMessage] = useState('');

  // 3. Assuntos Tratados
  const [topics, setTopics] = useState<CouncilMeetingTopicItem[]>([]);

  // 4. Chamados Tratados
  const [callingsSustained, setCallingsSustained] = useState<CouncilCallingAction[]>([]);
  const [callingsReleased, setCallingsReleased] = useState<CouncilCallingAction[]>([]);

  // 5. Orações & Notas
  const [firstPrayer, setFirstPrayer] = useState('');
  const [closingPrayer, setClosingPrayer] = useState('');
  const [notes, setNotes] = useState('');

  // Seção ativa
  const [activeSection, setActiveSection] = useState<MinuteEditorSection>('general');

  useEffect(() => {
    if (isOpen && meeting) {
      setPresidedBy(meeting.presidedBy || '');
      setConductedBy(meeting.conductedBy || '');
      setSelectedAttendeeIds(meeting.attendeeMemberIds ? [...meeting.attendeeMemberIds] : []);

      setSpiritualMessageSpeaker(meeting.spiritualMessageSpeaker || meeting.spiritualMessageSpeakerId || '');
      setSpiritualMessage(meeting.spiritualMessage || '');

      if (meeting.minuteTopics && meeting.minuteTopics.length > 0) {
        setTopics(meeting.minuteTopics.map(t => ({ ...t })));
      } else if (meeting.agendaTopics && meeting.agendaTopics.length > 0) {
        setTopics(meeting.agendaTopics.map(title => ({ title, discussion: '', direction: '' })));
      } else {
        setTopics([{ title: '', discussion: '', direction: '' }]);
      }

      setCallingsSustained(meeting.callingsSustained ? meeting.callingsSustained.map(c => ({ ...c })) : []);
      setCallingsReleased(meeting.callingsReleased ? meeting.callingsReleased.map(c => ({ ...c })) : []);

      setFirstPrayer(meeting.firstPrayer || meeting.firstPrayerMemberId || '');
      setClosingPrayer(meeting.closingPrayer || meeting.closingPrayerMemberId || '');
      setNotes(meeting.notes || '');

      const leaders = getCouncilPotentialAttendees(stakeId);
      setPotentialAttendees(leaders);
      setActiveSection('general');
    }
  }, [isOpen, meeting, stakeId]);

  // Manipuladores de Assuntos
  const handleAddTopic = () => {
    setTopics(prev => [...prev, { title: '', discussion: '', direction: '' }]);
  };

  const handleUpdateTopic = (index: number, field: keyof CouncilMeetingTopicItem, value: string) => {
    setTopics(prev => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: value };
      return copy;
    });
  };

  const handleRemoveTopic = (index: number) => {
    setTopics(prev => {
      const next = prev.filter((_, i) => i !== index);
      return next.length > 0 ? next : [{ title: '', discussion: '', direction: '' }];
    });
  };

  // Manipuladores de Apoios
  const handleAddSustained = () => {
    setCallingsSustained(prev => [
      ...prev,
      {
        personName: '',
        callingName: '',
        type: 'unit',
        unitId: units[0]?.id,
        unitName: units[0]?.name,
      },
    ]);
  };

  const handleUpdateSustained = (index: number, field: keyof CouncilCallingAction, value: any) => {
    setCallingsSustained(prev => {
      const copy = [...prev];
      const current = { ...copy[index], [field]: value };
      if (field === 'type' && value === 'stake') {
        current.unitId = undefined;
        current.unitName = undefined;
      } else if (field === 'unitId') {
        const foundUnit = units.find(u => u.id === value);
        current.unitName = foundUnit?.name;
      }
      copy[index] = current;
      return copy;
    });
  };

  const handleRemoveSustained = (index: number) => {
    setCallingsSustained(prev => prev.filter((_, i) => i !== index));
  };

  // Manipuladores de Desobrigações
  const handleAddReleased = () => {
    setCallingsReleased(prev => [
      ...prev,
      {
        personName: '',
        callingName: '',
        type: 'unit',
        unitId: units[0]?.id,
        unitName: units[0]?.name,
      },
    ]);
  };

  const handleUpdateReleased = (index: number, field: keyof CouncilCallingAction, value: any) => {
    setCallingsReleased(prev => {
      const copy = [...prev];
      const current = { ...copy[index], [field]: value };
      if (field === 'type' && value === 'stake') {
        current.unitId = undefined;
        current.unitName = undefined;
      } else if (field === 'unitId') {
        const foundUnit = units.find(u => u.id === value);
        current.unitName = foundUnit?.name;
      }
      copy[index] = current;
      return copy;
    });
  };

  const handleRemoveReleased = (index: number) => {
    setCallingsReleased(prev => prev.filter((_, i) => i !== index));
  };

  // Presença
  const handleToggleAttendee = (memberId: string) => {
    setSelectedAttendeeIds(prev =>
      prev.includes(memberId)
        ? prev.filter(id => id !== memberId)
        : [...prev, memberId]
    );
  };

  const handleSave = () => {
    if (!meeting) return;

    const cleanTopics = topics
      .filter(t => t.title.trim())
      .map(t => ({
        title: t.title.trim(),
        discussion: t.discussion?.trim() || undefined,
        direction: t.direction?.trim() || undefined,
      }));

    const cleanSustained = callingsSustained
      .filter(c => c.personName.trim() && c.callingName.trim())
      .map(c => ({
        ...c,
        personName: c.personName.trim(),
        callingName: c.callingName.trim(),
      }));

    const cleanReleased = callingsReleased
      .filter(c => c.personName.trim() && c.callingName.trim())
      .map(c => ({
        ...c,
        personName: c.personName.trim(),
        callingName: c.callingName.trim(),
      }));

    const changes: UpdateStakeCouncilMeetingInput = {
      presidedBy,
      conductedBy,
      attendeeMemberIds: selectedAttendeeIds,
      spiritualMessageSpeaker,
      spiritualMessage,
      minuteTopics: cleanTopics,
      callingsSustained: cleanSustained,
      callingsReleased: cleanReleased,
      firstPrayer,
      closingPrayer,
      notes,
    };

    onSave(meeting.id, changes);
  };

  const sections: { id: MinuteEditorSection; title: string; shortTitle: string; count?: number }[] = [
    { id: 'general', title: '1. Geral', shortTitle: '1. Geral', count: selectedAttendeeIds.length },
    { id: 'spiritual', title: '2. Mensagem Espiritual', shortTitle: '2. Mensagem' },
    { id: 'topics', title: '3. Assuntos Tratados', shortTitle: '3. Assuntos', count: topics.filter(t => t.title.trim()).length },
    { id: 'callings', title: '4. Apoios & Desobrigações', shortTitle: '4. Apoios', count: callingsSustained.length + callingsReleased.length },
  ];

  const currentSectionIndex = sections.findIndex(s => s.id === activeSection);
  const isFirstSection = currentSectionIndex === 0;
  const isLastSection = currentSectionIndex === sections.length - 1;

  const goToNextSection = () => {
    if (!isLastSection) {
      setActiveSection(sections[currentSectionIndex + 1].id);
    }
  };

  const goToPrevSection = () => {
    if (!isFirstSection) {
      setActiveSection(sections[currentSectionIndex - 1].id);
    }
  };

  const presidencyLeaders = potentialAttendees.filter(p => p.group === 'presidencia');
  const councilLeaders = potentialAttendees.filter(p => p.group === 'sumo_conselho');

  return (
    <AppBottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title={`Ata da Reunião · ${meeting ? formatMeetingDateDisplay(meeting.date) : ''}`}
      actions={
        <div className="flex flex-col sm:flex-row items-center justify-between w-full gap-3">
          {/* Botão Cancelar */}
          <div className="w-full sm:w-1/3 flex justify-start order-2 sm:order-1">
            <SecondaryButton onClick={onClose} className="w-full sm:w-auto min-w-[110px] justify-center">
              Cancelar
            </SecondaryButton>
          </div>

          {/* Grupo de navegação centralizado: Anterior e Próximo lado a lado com mesmo tamanho */}
          <div className="w-full sm:w-1/3 flex items-center justify-center gap-2 order-1 sm:order-2">
            {!isFirstSection ? (
              <SecondaryButton
                onClick={goToPrevSection}
                iconLeft="chevron_left"
                className="flex-1 sm:w-28 justify-center text-xs"
              >
                Anterior
              </SecondaryButton>
            ) : (
              <div className="flex-1 sm:w-28 hidden sm:block" />
            )}

            {!isLastSection && (
              <PrimaryButton
                onClick={goToNextSection}
                iconRight="chevron_right"
                className="flex-1 sm:w-28 justify-center text-xs"
              >
                Próximo
              </PrimaryButton>
            )}
          </div>

          {/* Botão Salvar ata */}
          <div className="w-full sm:w-1/3 flex justify-end order-3">
            <PrimaryButton
              onClick={handleSave}
              isLoading={isLoading}
              iconLeft="check"
              className="w-full sm:w-auto min-w-[130px] justify-center"
            >
              Salvar ata
            </PrimaryButton>
          </div>
        </div>
      }
    >
      <div className="space-y-4 py-2">
        {/* Navegação por abas responsivas limpa (sem Etapa X de Y) */}
        <div className="space-y-2">
          <div className="flex border-b border-outline-variant/30 overflow-x-auto pb-3.5 mb-2 gap-1.5 -mx-2 px-2 scrollbar-none">
            {sections.map(sec => {
              const isActive = activeSection === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setActiveSection(sec.id)}
                  className={`min-h-10 px-2.5 sm:px-3 py-1.5 text-xs font-bold rounded-xl whitespace-nowrap transition flex items-center gap-1.5 ${
                    isActive
                      ? 'bg-management text-white shadow-sm'
                      : 'text-on-surface-variant hover:bg-surface-container-low'
                  }`}
                >
                  <span className="sm:hidden">{sec.shortTitle}</span>
                  <span className="hidden sm:inline">{sec.title}</span>
                  {sec.count !== undefined && sec.count > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                        isActive ? 'bg-white/20 text-white' : 'bg-surface-container-high text-management'
                      }`}
                    >
                      {sec.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* 1. INFORMAÇÕES GERAIS: Presidida por, Dirigida por, Participantes */}
        {activeSection === 'general' && (
          <div className="space-y-6">
            <div className="space-y-3">
              <h3 className="text-sm font-bold uppercase tracking-wider text-management flex items-center gap-1.5">
                <MaterialSymbol name="badge" size={18} />
                Liderança da reunião
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Quem presidiu"
                  value={presidedBy}
                  onChange={e => setPresidedBy(e.target.value)}
                  placeholder="Ex: Presidente da Estaca"
                />
                <Input
                  label="Quem dirigiu"
                  value={conductedBy}
                  onChange={e => setConductedBy(e.target.value)}
                  placeholder="Ex: 1º Conselheiro na Presidência"
                />
              </div>

              {/* Orações da Reunião (integradas à aba Geral) */}
              <div className="pt-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-management mb-2 flex items-center gap-1.5">
                  <MaterialSymbol name="volunteer_activism" size={16} />
                  Orações da reunião
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    label="Quem orou na abertura"
                    value={firstPrayer}
                    onChange={e => setFirstPrayer(e.target.value)}
                    placeholder="Nome"
                  />
                  <Input
                    label="Quem orou no encerramento"
                    value={closingPrayer}
                    onChange={e => setClosingPrayer(e.target.value)}
                    placeholder="Nome"
                  />
                </div>
              </div>

              {/* Anotações e Deliberações Gerais */}
              <div className="pt-2">
                <TextArea
                  label="Observações institucionais e diretrizes (opcional)"
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  placeholder="Informações adicionais que devam constar no registro da reunião..."
                  rows={2}
                />
              </div>
            </div>

            {/* Participantes: lista dinâmica dos líderes cadastrados */}
            <div className="space-y-4 pt-2 border-t border-outline-variant/30">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold uppercase tracking-wider text-management flex items-center gap-1.5">
                    <MaterialSymbol name="group" size={18} />
                    Participantes da reunião
                  </h3>
                  <p className="text-xs text-on-surface-variant">
                    Marque os líderes que estiveram presentes no Conselho.
                  </p>
                </div>
                <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-management/10 text-management">
                  {selectedAttendeeIds.length} presentes
                </span>
              </div>

              {/* Presidência e Secretários */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                  Presidência da Estaca & Secretários
                </h4>
                {presidencyLeaders.length === 0 ? (
                  <p className="text-xs text-on-surface-variant italic py-1">
                    Nenhum líder cadastrado na Presidência da Estaca.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {presidencyLeaders.map(leader => {
                      const isChecked = selectedAttendeeIds.includes(leader.memberId);
                      return (
                        <label
                          key={leader.memberId}
                          className={`flex items-center justify-between p-3 rounded-xl border transition cursor-pointer select-none ${
                            isChecked
                              ? 'border-management bg-management/5'
                              : 'border-outline-variant/40 bg-surface hover:border-outline'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0 pr-2">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => handleToggleAttendee(leader.memberId)}
                              className="h-4 w-4 rounded border-outline-variant text-management focus:ring-management"
                            />
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-on-surface truncate">{leader.name}</p>
                              <p className="text-xs text-on-surface-variant truncate">{leader.callingTitle}</p>
                            </div>
                          </div>
                          {isChecked && <StatusChip label="Presente" variant="success" />}
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Sumo Conselho */}
              <div className="space-y-2 pt-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                  Sumo Conselho
                </h4>
                {councilLeaders.length === 0 ? (
                  <p className="text-xs text-on-surface-variant italic py-1">
                    Nenhum membro do Sumo Conselho cadastrado na liderança.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {councilLeaders.map(leader => {
                      const isChecked = selectedAttendeeIds.includes(leader.memberId);
                      return (
                        <label
                          key={leader.memberId}
                          className={`flex items-center justify-between p-3 rounded-xl border transition cursor-pointer select-none ${
                            isChecked
                              ? 'border-management bg-management/5'
                              : 'border-outline-variant/40 bg-surface hover:border-outline'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0 pr-2">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => handleToggleAttendee(leader.memberId)}
                              className="h-4 w-4 rounded border-outline-variant text-management focus:ring-management"
                            />
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-on-surface truncate">{leader.name}</p>
                              <p className="text-xs text-on-surface-variant truncate">{leader.callingTitle}</p>
                            </div>
                          </div>
                          {isChecked && <StatusChip label="Presente" variant="success" />}
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 2. MENSAGEM ESPIRITUAL: Quem deixou a mensagem e Texto/Resumo */}
        {activeSection === 'spiritual' && (
          <div className="space-y-4">
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-management flex items-center gap-1.5">
                <MaterialSymbol name="auto_stories" size={18} />
                Mensagem Espiritual
              </h3>
              <p className="text-xs text-on-surface-variant">
                Registre os ensinamentos, escrituras citadas ou mensagens devocionais compartilhadas.
              </p>
            </div>

            <Input
              label="Quem deixou a mensagem"
              value={spiritualMessageSpeaker}
              onChange={e => setSpiritualMessageSpeaker(e.target.value)}
              placeholder="Ex: Élder Carlos Souza (Sumo Conselho)"
            />

            <TextArea
              label="Texto / Resumo da mensagem espiritual"
              value={spiritualMessage}
              onChange={e => setSpiritualMessage(e.target.value)}
              placeholder="Principais princípios, escrituras compartilhadas ou orientações espirituais..."
              rows={5}
            />
          </div>
        )}

        {/* 3. ASSUNTOS TRATADOS: Título, Discussão e Direcionamento */}
        {activeSection === 'topics' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold uppercase tracking-wider text-management flex items-center gap-1.5">
                  <MaterialSymbol name="format_list_bulleted" size={18} />
                  Assuntos tratados na reunião
                </h3>
                <p className="text-xs text-on-surface-variant">
                  Registre as deliberações e orientações definidas pelo conselho.
                </p>
              </div>
              <SecondaryButton iconLeft="add" onClick={handleAddTopic}>
                Adicionar assunto
              </SecondaryButton>
            </div>

            <div className="space-y-4">
              {topics.map((topic, index) => (
                <Card
                  key={`minute-topic-edit-${index}`}
                  className="p-4 sm:p-5 border border-outline-variant/40 space-y-3.5 bg-surface-container-low"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-management text-xs font-bold text-white">
                      {index + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveTopic(index)}
                      className="text-xs text-error font-semibold flex items-center gap-1 hover:underline p-1"
                    >
                      <MaterialSymbol name="delete" size={16} />
                      Remover assunto
                    </button>
                  </div>

                  <Input
                    label="Título do assunto"
                    required
                    value={topic.title}
                    onChange={e => handleUpdateTopic(index, 'title', e.target.value)}
                    placeholder="Ex: Acompanhamento da Ala Barreiro"
                  />

                  <TextArea
                    label="Discussão realizada"
                    value={topic.discussion || ''}
                    onChange={e => handleUpdateTopic(index, 'discussion', e.target.value)}
                    placeholder="Resumo dos pontos apresentados, análises e considerações do Conselho..."
                    rows={3}
                  />

                  <TextArea
                    label="Direcionamento definido pelo conselho"
                    value={topic.direction || ''}
                    onChange={e => handleUpdateTopic(index, 'direction', e.target.value)}
                    placeholder="Decisão tomada, orientações institucionais ou direcionamento formal do conselho..."
                    helperText="Registro de orientação institucional (sem tarefas ou prazos)."
                    rows={3}
                  />
                </Card>
              ))}
            </div>
          </div>
        )}

        {/* 4. CHAMADOS TRATADOS: Apoios e Desobrigações */}
        {activeSection === 'callings' && (
          <div className="space-y-7">
            {/* Bloco 1: Apoios */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold uppercase tracking-wider text-management flex items-center gap-1.5">
                    <MaterialSymbol name="how_to_reg" size={18} />
                    Apoios
                  </h3>
                  <p className="text-xs text-on-surface-variant">
                    Chamados aprovados para apoio na Estaca ou nas Unidades.
                  </p>
                </div>
                <SecondaryButton iconLeft="add" onClick={handleAddSustained}>
                  Novo apoio
                </SecondaryButton>
              </div>

              {callingsSustained.length === 0 ? (
                <div className="text-center py-4 border border-dashed border-outline-variant/50 rounded-xl text-xs text-on-surface-variant italic">
                  Nenhum apoio adicionado. Clique em &quot;Novo apoio&quot; se houver chamados aprovados.
                </div>
              ) : (
                <div className="space-y-3">
                  {callingsSustained.map((calling, index) => (
                    <div
                      key={`sustained-item-${index}`}
                      className="rounded-xl border border-outline-variant/40 p-3.5 sm:p-4 bg-surface-container-low space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-management">
                          Apoio #{index + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveSustained(index)}
                          className="text-xs text-error hover:underline flex items-center gap-1 p-1"
                        >
                          <MaterialSymbol name="delete" size={16} />
                          Excluir
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <Input
                          label="Nome da pessoa"
                          required
                          value={calling.personName}
                          onChange={e => handleUpdateSustained(index, 'personName', e.target.value)}
                          placeholder="Nome completo do membro"
                        />
                        <Input
                          label="Chamado recebido"
                          required
                          value={calling.callingName}
                          onChange={e => handleUpdateSustained(index, 'callingName', e.target.value)}
                          placeholder="Ex: Presidente do Quórum de Élderes"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <Select
                          label="Tipo de chamado"
                          value={calling.type}
                          onChange={e => handleUpdateSustained(index, 'type', e.target.value as 'unit' | 'stake')}
                          options={[
                            { value: 'unit', label: 'Chamado da Unidade' },
                            { value: 'stake', label: 'Chamado da Estaca' },
                          ]}
                        />
                        {calling.type === 'unit' && (
                          <Select
                            label="Selecionar Unidade"
                            value={calling.unitId || ''}
                            onChange={e => handleUpdateSustained(index, 'unitId', e.target.value)}
                            options={units.map(u => ({ value: u.id, label: u.name }))}
                          />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Bloco 2: Desobrigações */}
            <div className="space-y-3 pt-3 border-t border-outline-variant/30">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold uppercase tracking-wider text-on-surface-variant flex items-center gap-1.5">
                    <MaterialSymbol name="person_remove" size={18} />
                    Desobrigações
                  </h3>
                  <p className="text-xs text-on-surface-variant">
                    Desobrigações tratadas e reconhecidas pelo Conselho.
                  </p>
                </div>
                <SecondaryButton iconLeft="add" onClick={handleAddReleased}>
                  Nova desobrigação
                </SecondaryButton>
              </div>

              {callingsReleased.length === 0 ? (
                <div className="text-center py-4 border border-dashed border-outline-variant/50 rounded-xl text-xs text-on-surface-variant italic">
                  Nenhuma desobrigação adicionada. Clique em &quot;Nova desobrigação&quot; caso aplicável.
                </div>
              ) : (
                <div className="space-y-3">
                  {callingsReleased.map((calling, index) => (
                    <div
                      key={`released-item-${index}`}
                      className="rounded-xl border border-outline-variant/40 p-3.5 sm:p-4 bg-surface-container-low space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-on-surface-variant">
                          Desobrigação #{index + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveReleased(index)}
                          className="text-xs text-error hover:underline flex items-center gap-1 p-1"
                        >
                          <MaterialSymbol name="delete" size={16} />
                          Excluir
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <Input
                          label="Nome da pessoa"
                          required
                          value={calling.personName}
                          onChange={e => handleUpdateReleased(index, 'personName', e.target.value)}
                          placeholder="Nome completo do membro"
                        />
                        <Input
                          label="Chamado anterior"
                          required
                          value={calling.callingName}
                          onChange={e => handleUpdateReleased(index, 'callingName', e.target.value)}
                          placeholder="Ex: 1º Conselheiro no Bispado"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <Select
                          label="Tipo de chamado"
                          value={calling.type}
                          onChange={e => handleUpdateReleased(index, 'type', e.target.value as 'unit' | 'stake')}
                          options={[
                            { value: 'unit', label: 'Unidade' },
                            { value: 'stake', label: 'Estaca' },
                          ]}
                        />
                        {calling.type === 'unit' && (
                          <Select
                            label="Selecionar Unidade"
                            value={calling.unitId || ''}
                            onChange={e => handleUpdateReleased(index, 'unitId', e.target.value)}
                            options={units.map(u => ({ value: u.id, label: u.name }))}
                          />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}


      </div>
    </AppBottomSheet>
  );
}
