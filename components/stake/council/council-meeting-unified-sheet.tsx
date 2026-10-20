'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  AppBottomSheet,
  PrimaryButton,
  SecondaryButton,
  Input,
  Select,
  MaterialSymbol,
  Card,
  Switch,
  toast,
} from '@/components/design-system';
import { RichTextEditor } from './rich-text-editor';
import { StakeMemberAutocomplete } from '@/components/stake/stake-member-autocomplete';
import type {
  CouncilCallingAction,
  CouncilMeetingFormat,
  CouncilMeetingTopicItem,
  Member,
  StakeCouncilMeeting,
  Unit,
} from '@/lib/types';
import {
  calculateSundayMeetingDefault,
  getCouncilPotentialAttendees,
  getDefaultCouncilMeetingUrl,
  type CouncilPotentialAttendee,
  type CreateStakeCouncilMeetingInput,
  type UpdateStakeCouncilMeetingInput,
} from '@/lib/services/stake-council';
import { generateId } from '@/lib/utils/id';
import { cn } from '@/lib/utils';

export interface CouncilMeetingUnifiedSheetProps {
  isOpen: boolean;
  onClose: () => void;
  stakeId: string;
  meeting: StakeCouncilMeeting | null;
  units: Unit[];
  allMembers: Member[];
  onSave: (data: CreateStakeCouncilMeetingInput | UpdateStakeCouncilMeetingInput) => void;
  onDelete?: (meetingId: string) => void;
  isLoading?: boolean;
}

export function CouncilMeetingUnifiedSheet({
  isOpen,
  onClose,
  stakeId,
  meeting,
  units,
  allMembers,
  onSave,
  onDelete,
  isLoading = false,
}: CouncilMeetingUnifiedSheetProps) {
  const isEditing = Boolean(meeting?.id);

  // 1. Dados Básicos da Reunião
  const [date, setDate] = useState('');
  const [time, setTime] = useState('06:30');
  const [meetingFormat, setMeetingFormat] = useState<CouncilMeetingFormat>('online');
  const [location, setLocation] = useState('Centro da Estaca');
  const [onlineUrl, setOnlineUrl] = useState('');
  const [sundayHelper, setSundayHelper] = useState<string | null>(null);

  // 2. Presidência e Direção
  const [presidedBy, setPresidedBy] = useState('');
  const [conductedBy, setConductedBy] = useState('');

  // 3. Orações
  const [firstPrayer, setFirstPrayer] = useState('');
  const [closingPrayer, setClosingPrayer] = useState('');

  // 4. Ensinamento Doutrinário
  const [spiritualMessageSpeaker, setSpiritualMessageSpeaker] = useState('');
  const [spiritualMessage, setSpiritualMessage] = useState('');

  // 5. Desobrigações (vem antes de Apoios)
  const [releasesNote, setReleasesNote] = useState('');
  const [callingsReleased, setCallingsReleased] = useState<CouncilCallingAction[]>([]);

  // 6. Apoios
  const [sustainingsNote, setSustainingsNote] = useState('');
  const [callingsSustained, setCallingsSustained] = useState<CouncilCallingAction[]>([]);

  // Opção de exibição (Guia completo vs Simplificado)
  const [simplifiedAffairs, setSimplifiedAffairs] = useState(false);

  // 7. Anúncios da Estaca (divididos em pontos)
  const [announcements, setAnnouncements] = useState<string[]>([]);

  // 8. Assuntos da Reunião / Deliberações
  const [minuteTopics, setMinuteTopics] = useState<CouncilMeetingTopicItem[]>([]);

  // 9. Frequência dos Líderes (apenas chamados ocupados)
  const [attendeeMemberIds, setAttendeeMemberIds] = useState<string[]>([]);
  const [occupiedLeaders, setOccupiedLeaders] = useState<CouncilPotentialAttendee[]>([]);

  // 10. Notas gerais
  const [notes, setNotes] = useState('');

  // Carrega líderes ocupados da Gestão e Estaca
  useEffect(() => {
    if (stakeId) {
      const leaders = getCouncilPotentialAttendees(stakeId);
      setOccupiedLeaders(leaders);
    }
  }, [stakeId]);

  // Inicializa o formulário ao abrir
  useEffect(() => {
    if (!isOpen) return;

    if (meeting) {
      setDate(meeting.date || '');
      setTime(meeting.time || '06:30');
      setMeetingFormat(
        meeting.meetingFormat ||
          (meeting.onlineUrl && !meeting.location ? 'online' : 'in_person')
      );
      setLocation(meeting.location || 'Centro da Estaca');
      setOnlineUrl(meeting.onlineUrl || '');
      setPresidedBy(meeting.presidedBy || '');
      setConductedBy(meeting.conductedBy || '');
      setFirstPrayer(meeting.firstPrayer || '');
      setClosingPrayer(meeting.closingPrayer || '');
      setSpiritualMessageSpeaker(meeting.spiritualMessageSpeaker || '');
      setSpiritualMessage(meeting.spiritualMessage || '');
      setReleasesNote(meeting.releasesNote || '');
      setCallingsReleased(
        meeting.callingsReleased ? meeting.callingsReleased.map((c) => ({ ...c })) : []
      );
      setSustainingsNote(meeting.sustainingsNote || '');
      setCallingsSustained(
        meeting.callingsSustained ? meeting.callingsSustained.map((c) => ({ ...c })) : []
      );
      setSimplifiedAffairs(meeting.simplifiedAffairs ?? false);
      setAnnouncements(
        meeting.announcements && meeting.announcements.length > 0
          ? [...meeting.announcements]
          : []
      );
      setMinuteTopics(
        meeting.minuteTopics && meeting.minuteTopics.length > 0
          ? meeting.minuteTopics.map((t) => ({ ...t }))
          : meeting.agendaTopics && meeting.agendaTopics.length > 0
          ? meeting.agendaTopics.map((title) => ({ title, discussion: '' }))
          : []
      );
      setAttendeeMemberIds(
        meeting.attendeeMemberIds ? [...meeting.attendeeMemberIds] : []
      );
      setNotes(meeting.notes || '');
      setSundayHelper(null);
    } else {
      // Nova Ata
      const defaultUrl = getDefaultCouncilMeetingUrl(stakeId);
      setDate('');
      setTime('06:30');
      setMeetingFormat('online');
      setLocation('Centro da Estaca');
      setOnlineUrl(defaultUrl);
      setPresidedBy('');
      setConductedBy('');
      setFirstPrayer('');
      setClosingPrayer('');
      setSpiritualMessageSpeaker('');
      setSpiritualMessage('');
      setReleasesNote('');
      setCallingsReleased([]);
      setSustainingsNote('');
      setCallingsSustained([]);
      setSimplifiedAffairs(false);
      setAnnouncements([]);
      setMinuteTopics([]);
      setAttendeeMemberIds([]);
      setNotes('');
      setSundayHelper(null);
    }
  }, [isOpen, meeting, stakeId]);

  // Ao mudar a data, autopreencher horário, formato e transmissão com base no domingo
  const handleDateChange = (newDate: string) => {
    setDate(newDate);
    if (!newDate) {
      setSundayHelper(null);
      return;
    }

    const defaultUrl = getDefaultCouncilMeetingUrl(stakeId);
    const calculation = calculateSundayMeetingDefault(newDate, defaultUrl);

    if (calculation.isSunday) {
      setTime(calculation.time);
      setMeetingFormat(calculation.format);
      if (calculation.format === 'online') {
        setOnlineUrl(calculation.onlineUrl || defaultUrl);
      } else {
        setLocation(calculation.location || 'Centro da Estaca');
      }
      setSundayHelper(calculation.message || calculation.badgeLabel);
    } else {
      setSundayHelper('Dia selecionado não é domingo.');
    }
  };

  // Manipuladores de Desobrigações
  const handleAddRelease = () => {
    setCallingsReleased((prev) => [
      ...prev,
      {
        id: generateId(),
        personName: '',
        callingName: '',
        gender: 'M',
        type: 'unit',
        unitId: units[0]?.id,
        unitName: units[0]?.name,
        responsibleLeaderName: '',
      },
    ]);
  };

  const handleUpdateRelease = (index: number, field: keyof CouncilCallingAction, value: any) => {
    setCallingsReleased((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: value };
      if (field === 'unitId') {
        const u = units.find((item) => item.id === value);
        copy[index].unitName = u?.name;
      }
      return copy;
    });
  };

  const handleRemoveRelease = (index: number) => {
    setCallingsReleased((prev) => prev.filter((_, i) => i !== index));
  };

  // Manipuladores de Apoios
  const handleAddSustaining = () => {
    setCallingsSustained((prev) => [
      ...prev,
      {
        id: generateId(),
        personName: '',
        callingName: '',
        gender: 'M',
        type: 'unit',
        unitId: units[0]?.id,
        unitName: units[0]?.name,
        responsibleLeaderName: '',
      },
    ]);
  };

  const handleUpdateSustaining = (index: number, field: keyof CouncilCallingAction, value: any) => {
    setCallingsSustained((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: value };
      if (field === 'unitId') {
        const u = units.find((item) => item.id === value);
        copy[index].unitName = u?.name;
      }
      return copy;
    });
  };

  const handleRemoveSustaining = (index: number) => {
    setCallingsSustained((prev) => prev.filter((_, i) => i !== index));
  };

  // Manipuladores de Anúncios da Estaca (Pontos)
  const handleAddAnnouncementPoint = () => {
    setAnnouncements((prev) => [...prev, '']);
  };

  const handleUpdateAnnouncementPoint = (index: number, text: string) => {
    setAnnouncements((prev) => {
      const copy = [...prev];
      copy[index] = text;
      return copy;
    });
  };

  const handleRemoveAnnouncementPoint = (index: number) => {
    setAnnouncements((prev) => prev.filter((_, i) => i !== index));
  };

  // Manipuladores de Assuntos da Reunião
  const handleAddTopic = () => {
    setMinuteTopics((prev) => [
      ...prev,
      { id: generateId(), title: '', discussion: '', direction: '' },
    ]);
  };

  const handleUpdateTopic = (
    index: number,
    field: keyof CouncilMeetingTopicItem,
    val: string
  ) => {
    setMinuteTopics((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: val };
      return copy;
    });
  };

  const handleRemoveTopic = (index: number) => {
    setMinuteTopics((prev) => prev.filter((_, i) => i !== index));
  };

  // Presença de Líderes
  const toggleLeaderPresence = (memberId: string) => {
    setAttendeeMemberIds((prev) => {
      if (prev.includes(memberId)) {
        return prev.filter((id) => id !== memberId);
      } else {
        return [...prev, memberId];
      }
    });
  };

  const handleMarkAllPresent = () => {
    const allOccupiedIds = occupiedLeaders.map((l) => l.memberId);
    setAttendeeMemberIds(allOccupiedIds);
  };

  const handleClearAllPresent = () => {
    setAttendeeMemberIds([]);
  };

  // Salvamento unificado em uma etapa
  const handleSave = () => {
    if (!date) {
      toast.error('Informe a data da reunião.');
      return;
    }

    const cleanReleases = callingsReleased.filter((r) => r.personName?.trim());
    const cleanSustainings = callingsSustained.filter((s) => s.personName?.trim());
    const cleanAnnouncements = announcements.map((a) => a.trim()).filter(Boolean);
    const cleanTopics = minuteTopics.filter((t) => t.title?.trim() || t.discussion?.trim());

    const payload: CreateStakeCouncilMeetingInput | UpdateStakeCouncilMeetingInput = {
      date,
      time,
      meetingFormat,
      location: meetingFormat === 'in_person' ? location.trim() : undefined,
      onlineUrl: meetingFormat === 'online' ? onlineUrl.trim() : undefined,
      presidedBy: presidedBy.trim() || undefined,
      conductedBy: conductedBy.trim() || undefined,
      firstPrayer: firstPrayer.trim() || undefined,
      closingPrayer: closingPrayer.trim() || undefined,
      spiritualMessageSpeaker: spiritualMessageSpeaker.trim() || undefined,
      spiritualMessage: spiritualMessage.trim() || undefined,
      releasesNote: releasesNote.trim() || undefined,
      callingsReleased: cleanReleases.length > 0 ? cleanReleases : undefined,
      sustainingsNote: sustainingsNote.trim() || undefined,
      callingsSustained: cleanSustainings.length > 0 ? cleanSustainings : undefined,
      simplifiedAffairs,
      announcements: cleanAnnouncements.length > 0 ? cleanAnnouncements : undefined,
      minuteTopics: cleanTopics.length > 0 ? cleanTopics : undefined,
      attendeeMemberIds: attendeeMemberIds.length > 0 ? attendeeMemberIds : undefined,
      notes: notes.trim() || undefined,
    };

    onSave(payload);
    onClose();
  };

  const handleDelete = () => {
    if (!meeting?.id || !onDelete) return;
    if (confirm('Tem certeza de que deseja excluir permanentemente esta reunião do Sumo Conselho?')) {
      onDelete(meeting.id);
      onClose();
    }
  };

  const presidencyLeaders = useMemo(
    () => occupiedLeaders.filter((l) => l.group === 'presidencia'),
    [occupiedLeaders]
  );
  const highCouncilLeaders = useMemo(
    () => occupiedLeaders.filter((l) => l.group === 'sumo_conselho'),
    [occupiedLeaders]
  );

  return (
    <AppBottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? 'Editar Ata do Sumo Conselho' : 'Criar Nova Ata do Sumo Conselho'}
      subtitle="Configuração completa da ata e reunião em uma única etapa"
      actions={
        <div className="flex items-center justify-between w-full gap-2">
          {isEditing && onDelete ? (
            <button
              type="button"
              onClick={handleDelete}
              className="px-3 py-2 text-xs font-semibold text-error hover:bg-error/10 rounded-xl transition-colors cursor-pointer"
            >
              Excluir Ata
            </button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2">
            <SecondaryButton onClick={onClose} disabled={isLoading}>
              Cancelar
            </SecondaryButton>
            <PrimaryButton
              iconLeft="check"
              onClick={handleSave}
              isLoading={isLoading}
            >
              Salvar Ata
            </PrimaryButton>
          </div>
        </div>
      }
    >
      <div className="space-y-6 pb-4">
        {/* ========================================================= */}
        {/* 1. DATA, HORÁRIO, FORMATO E LINK DE TRANSMISSÃO */}
        {/* ========================================================= */}
        <div className="p-4 rounded-2xl bg-surface-container-low/50 border border-outline-variant/40 space-y-4">
          <div className="flex items-center gap-2">
            <MaterialSymbol name="event" size={20} className="text-primary" />
            <h3 className="text-sm font-bold text-on-surface">Data, Horário e Transmissão</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <Input
                label="Data da Reunião"
                type="date"
                value={date}
                onChange={(e) => handleDateChange(e.target.value)}
                required
              />
              {sundayHelper && (
                <span className="text-[11px] font-semibold text-primary mt-1 block">
                  {sundayHelper}
                </span>
              )}
            </div>

            <div>
              <Input
                label="Horário"
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
              />
            </div>

            <div>
              <Select
                label="Formato"
                value={meetingFormat}
                onChange={(e) => setMeetingFormat(e.target.value as CouncilMeetingFormat)}
                options={[
                  { label: 'Online (Videoconferência)', value: 'online' },
                  { label: 'Presencial', value: 'in_person' },
                ]}
              />
            </div>
          </div>

          {meetingFormat === 'online' ? (
            <Input
              label="Link da Transmissão (Autopreenchido pelo link padrão)"
              type="url"
              placeholder="https://meet.google.com/..."
              value={onlineUrl}
              onChange={(e) => setOnlineUrl(e.target.value)}
              iconLeft={<MaterialSymbol name="videocam" size={20} className="text-primary" />}
            />
          ) : (
            <Input
              label="Local da Reunião"
              placeholder="Ex: Centro da Estaca, Sala do Sumo Conselho"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              iconLeft={<MaterialSymbol name="apartment" size={20} className="text-amber-600" />}
            />
          )}
        </div>

        {/* ========================================================= */}
        {/* 2. PRESIDÊNCIA, DIREÇÃO E ORAÇÕES */}
        {/* ========================================================= */}
        <div className="p-4 rounded-2xl bg-surface-container-low/50 border border-outline-variant/40 space-y-4">
          <div className="flex items-center gap-2">
            <MaterialSymbol name="how_to_reg" size={20} className="text-primary" />
            <h3 className="text-sm font-bold text-on-surface">Direção e Abertura</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-on-surface block mb-1">
                Presidida por
              </label>
              <input
                type="text"
                list="presidency-leaders-list"
                placeholder="Ex: Presidente da Estaca"
                value={presidedBy}
                onChange={(e) => setPresidedBy(e.target.value)}
                className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-outline-variant bg-surface text-on-surface focus:outline-none focus:border-primary"
              />
              <datalist id="presidency-leaders-list">
                {presidencyLeaders.map((l) => (
                  <option key={l.memberId} value={`${l.name} (${l.callingTitle})`} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="text-xs font-semibold text-on-surface block mb-1">
                Dirigida por
              </label>
              <input
                type="text"
                list="council-leaders-list"
                placeholder="Ex: 1º Conselheiro / Secretário"
                value={conductedBy}
                onChange={(e) => setConductedBy(e.target.value)}
                className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-outline-variant bg-surface text-on-surface focus:outline-none focus:border-primary"
              />
              <datalist id="council-leaders-list">
                {occupiedLeaders.map((l) => (
                  <option key={l.memberId} value={`${l.name} (${l.callingTitle})`} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <Input
              label="Oração de Abertura"
              placeholder="Nome de quem fará a oração..."
              value={firstPrayer}
              onChange={(e) => setFirstPrayer(e.target.value)}
              iconLeft={<MaterialSymbol name="record_voice_over" size={18} />}
            />

            <Input
              label="Oração de Encerramento"
              placeholder="Nome de quem fará a oração..."
              value={closingPrayer}
              onChange={(e) => setClosingPrayer(e.target.value)}
              iconLeft={<MaterialSymbol name="record_voice_over" size={18} />}
            />
          </div>
        </div>

        {/* ========================================================= */}
        {/* 3. ENSINAMENTO DOUTRINÁRIO */}
        {/* ========================================================= */}
        <div className="p-4 rounded-2xl bg-surface-container-low/50 border border-outline-variant/40 space-y-3">
          <div className="flex items-center gap-2">
            <MaterialSymbol name="menu_book" size={20} className="text-primary" />
            <h3 className="text-sm font-bold text-on-surface">Ensinamento Doutrinário</h3>
          </div>

          <Input
            label="Responsável pelo Ensinamento"
            placeholder="Nome de quem deixará o ensinamento..."
            value={spiritualMessageSpeaker}
            onChange={(e) => setSpiritualMessageSpeaker(e.target.value)}
          />

          <RichTextEditor
            label="Tema / Mensagem do Ensinamento"
            placeholder="Descreva o tema, referências de escrituras ou pontos ensinados..."
            value={spiritualMessage}
            onChange={setSpiritualMessage}
            minRows={3}
          />
        </div>

        {/* ========================================================= */}
        {/* 4. DESOBRIGAÇÕES (Vem antes de Apoios conforme solicitado) */}
        {/* ========================================================= */}
        <div className="p-4 rounded-2xl bg-surface-container-low/50 border border-outline-variant/40 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MaterialSymbol name="person_remove" size={20} className="text-amber-600" />
              <h3 className="text-sm font-bold text-on-surface">
                Desobrigações ({callingsReleased.length})
              </h3>
            </div>
            <button
              type="button"
              onClick={handleAddRelease}
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary bg-primary/10 hover:bg-primary/20 px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
            >
              <MaterialSymbol name="add" size={16} />
              <span>Adicionar Desobrigação</span>
            </button>
          </div>

          {/* Observação antes do conteúdo de desobrigações */}
          <RichTextEditor
            label="Observação antes das Desobrigações (opcional)"
            placeholder="Adicione uma observação prévia antes da leitura das desobrigações..."
            value={releasesNote}
            onChange={setReleasesNote}
            minRows={2}
          />

          {callingsReleased.length === 0 ? (
            <p className="text-xs text-on-surface-variant italic">
              Nenhuma desobrigação adicionada para esta reunião.
            </p>
          ) : (
            <div className="space-y-3 pt-1">
              {callingsReleased.map((item, idx) => (
                <div
                  key={item.id || idx}
                  className="p-3 bg-surface rounded-xl border border-outline-variant/50 space-y-2 relative"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-outline-variant/20 pb-2">
                    <span className="text-xs font-bold text-on-surface">
                      Desobrigação #{idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveRelease(idx)}
                      className="text-on-surface-variant hover:text-error transition-colors p-1"
                      title="Remover desobrigação"
                    >
                      <MaterialSymbol name="delete" size={18} />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <Input
                      label="Nome do Membro"
                      placeholder="Nome completo..."
                      value={item.personName}
                      onChange={(e) => handleUpdateRelease(idx, 'personName', e.target.value)}
                    />

                    <Input
                      label="Chamado a ser Desobrigado"
                      placeholder="Ex: Consultor de Templo..."
                      value={item.callingName}
                      onChange={(e) => handleUpdateRelease(idx, 'callingName', e.target.value)}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <Select
                      label="Gênero (Concordância)"
                      value={item.gender || 'M'}
                      onChange={(e) =>
                        handleUpdateRelease(idx, 'gender', e.target.value as 'M' | 'F')
                      }
                      options={[
                        { label: 'Masculino (Irmão desobrigado)', value: 'M' },
                        { label: 'Feminino (Irmã desobrigada)', value: 'F' },
                      ]}
                    />

                    <Select
                      label="Âmbito / Unidade"
                      value={item.type === 'stake' ? '__estaca__' : item.unitId || units[0]?.id || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === '__estaca__') {
                          handleUpdateRelease(idx, 'type', 'stake');
                        } else {
                          handleUpdateRelease(idx, 'type', 'unit');
                          handleUpdateRelease(idx, 'unitId', val);
                        }
                      }}
                      options={[
                        { label: 'Estaca', value: '__estaca__' },
                        ...units.map((u) => ({ label: u.name, value: u.id })),
                      ]}
                    />

                    <div>
                      <label className="text-xs font-semibold text-on-surface block mb-1">
                        Responsável pelo Agradecimento / Desobrigação
                      </label>
                      <input
                        type="text"
                        list={`responsible-released-${idx}`}
                        placeholder="Selecione ou digite..."
                        value={item.responsibleLeaderName || ''}
                        onChange={(e) =>
                          handleUpdateRelease(idx, 'responsibleLeaderName', e.target.value)
                        }
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-outline-variant bg-surface text-on-surface focus:outline-none focus:border-primary"
                      />
                      <datalist id={`responsible-released-${idx}`}>
                        {occupiedLeaders.map((l) => (
                          <option key={l.memberId} value={l.name} />
                        ))}
                      </datalist>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ========================================================= */}
        {/* 5. APOIOS (Vem após Desobrigações) */}
        {/* ========================================================= */}
        <div className="p-4 rounded-2xl bg-surface-container-low/50 border border-outline-variant/40 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MaterialSymbol name="person_add" size={20} className="text-primary" />
              <h3 className="text-sm font-bold text-on-surface">
                Apoios ({callingsSustained.length})
              </h3>
            </div>
            <button
              type="button"
              onClick={handleAddSustaining}
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary bg-primary/10 hover:bg-primary/20 px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
            >
              <MaterialSymbol name="add" size={16} />
              <span>Adicionar Apoio</span>
            </button>
          </div>

          {/* Observação antes do conteúdo de apoios */}
          <RichTextEditor
            label="Observação antes dos Apoios (opcional)"
            placeholder="Adicione uma observação prévia antes da leitura dos apoios..."
            value={sustainingsNote}
            onChange={setSustainingsNote}
            minRows={2}
          />

          {callingsSustained.length === 0 ? (
            <p className="text-xs text-on-surface-variant italic">
              Nenhum apoio adicionado para esta reunião.
            </p>
          ) : (
            <div className="space-y-3 pt-1">
              {callingsSustained.map((item, idx) => (
                <div
                  key={item.id || idx}
                  className="p-3 bg-surface rounded-xl border border-outline-variant/50 space-y-2 relative"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-outline-variant/20 pb-2">
                    <span className="text-xs font-bold text-on-surface">
                      Apoio #{idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveSustaining(idx)}
                      className="text-on-surface-variant hover:text-error transition-colors p-1"
                      title="Remover apoio"
                    >
                      <MaterialSymbol name="delete" size={18} />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <Input
                      label="Nome do Membro"
                      placeholder="Nome completo..."
                      value={item.personName}
                      onChange={(e) =>
                        handleUpdateSustaining(idx, 'personName', e.target.value)
                      }
                    />

                    <Input
                      label="Chamado para o qual está sendo apoiado"
                      placeholder="Ex: Secretário de Comunicação da Estaca..."
                      value={item.callingName}
                      onChange={(e) =>
                        handleUpdateSustaining(idx, 'callingName', e.target.value)
                      }
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <Select
                      label="Gênero (Concordância)"
                      value={item.gender || 'M'}
                      onChange={(e) =>
                        handleUpdateSustaining(idx, 'gender', e.target.value as 'M' | 'F')
                      }
                      options={[
                        { label: 'Masculino (Irmão apoiado)', value: 'M' },
                        { label: 'Feminino (Irmã apoiada)', value: 'F' },
                      ]}
                    />

                    <Select
                      label="Âmbito / Unidade"
                      value={item.type === 'stake' ? '__estaca__' : item.unitId || units[0]?.id || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === '__estaca__') {
                          handleUpdateSustaining(idx, 'type', 'stake');
                        } else {
                          handleUpdateSustaining(idx, 'type', 'unit');
                          handleUpdateSustaining(idx, 'unitId', val);
                        }
                      }}
                      options={[
                        { label: 'Estaca', value: '__estaca__' },
                        ...units.map((u) => ({ label: u.name, value: u.id })),
                      ]}
                    />

                    <div>
                      <label className="text-xs font-semibold text-on-surface block mb-1">
                        Responsável pela Designação
                      </label>
                      <input
                        type="text"
                        list={`responsible-sustained-${idx}`}
                        placeholder="Quem da Presidência ou Sumo..."
                        value={item.responsibleLeaderName || ''}
                        onChange={(e) =>
                          handleUpdateSustaining(idx, 'responsibleLeaderName', e.target.value)
                        }
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-outline-variant bg-surface text-on-surface focus:outline-none focus:border-primary"
                      />
                      <datalist id={`responsible-sustained-${idx}`}>
                        {occupiedLeaders.map((l) => (
                          <option key={l.memberId} value={l.name} />
                        ))}
                      </datalist>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Toggle de Modo de Exibição */}
          <div className="pt-2 border-t border-outline-variant/20 flex items-center justify-between gap-3">
            <div>
              <span className="text-xs font-semibold text-on-surface block">
                Modo de Leitura na Visualização
              </span>
              <span className="text-[11px] text-on-surface-variant">
                {simplifiedAffairs
                  ? 'Modo Simplificado (Apenas nome, chamado e responsável)'
                  : 'Modo Completo com Guia Oficial da Igreja (leitura integral de púlpito)'}
              </span>
            </div>
            <Switch
              checked={!simplifiedAffairs}
              onChange={(checked) => setSimplifiedAffairs(!checked)}
            />
          </div>
        </div>

        {/* ========================================================= */}
        {/* 6. ANÚNCIOS DA ESTACA (Divididos em pontos) */}
        {/* ========================================================= */}
        <div className="p-4 rounded-2xl bg-surface-container-low/50 border border-outline-variant/40 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MaterialSymbol name="campaign" size={20} className="text-primary" />
              <h3 className="text-sm font-bold text-on-surface">
                Anúncios da Estaca ({announcements.length})
              </h3>
            </div>
            <button
              type="button"
              onClick={handleAddAnnouncementPoint}
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary bg-primary/10 hover:bg-primary/20 px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
            >
              <MaterialSymbol name="add" size={16} />
              <span>Adicionar Ponto</span>
            </button>
          </div>

          {announcements.length === 0 ? (
            <p className="text-xs text-on-surface-variant italic">
              Nenhum anúncio cadastrado para esta reunião.
            </p>
          ) : (
            <div className="space-y-3">
              {announcements.map((text, idx) => (
                <div
                  key={idx}
                  className="p-3 bg-surface rounded-xl border border-outline-variant/40 space-y-2 relative"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-primary">
                      Ponto {idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveAnnouncementPoint(idx)}
                      className="text-on-surface-variant hover:text-error transition-colors p-1"
                      title="Remover ponto"
                    >
                      <MaterialSymbol name="delete" size={16} />
                    </button>
                  </div>

                  <RichTextEditor
                    value={text}
                    onChange={(val) => handleUpdateAnnouncementPoint(idx, val)}
                    placeholder={`Conteúdo do anúncio (Ponto ${idx + 1})...`}
                    minRows={2}
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ========================================================= */}
        {/* 7. ASSUNTOS DA REUNIÃO / DELIBERAÇÕES */}
        {/* ========================================================= */}
        <div className="p-4 rounded-2xl bg-surface-container-low/50 border border-outline-variant/40 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MaterialSymbol name="forum" size={20} className="text-primary" />
              <h3 className="text-sm font-bold text-on-surface">
                Assuntos da Reunião ({minuteTopics.length})
              </h3>
            </div>
            <button
              type="button"
              onClick={handleAddTopic}
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary bg-primary/10 hover:bg-primary/20 px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
            >
              <MaterialSymbol name="add" size={16} />
              <span>Adicionar Assunto</span>
            </button>
          </div>

          {minuteTopics.length === 0 ? (
            <p className="text-xs text-on-surface-variant italic">
              Nenhum assunto específico registrado ainda.
            </p>
          ) : (
            <div className="space-y-3">
              {minuteTopics.map((topic, idx) => (
                <div
                  key={topic.id || idx}
                  className="p-3 bg-surface rounded-xl border border-outline-variant/40 space-y-2 relative"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-on-surface">
                      Assunto #{idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveTopic(idx)}
                      className="text-on-surface-variant hover:text-error transition-colors p-1"
                      title="Remover assunto"
                    >
                      <MaterialSymbol name="delete" size={16} />
                    </button>
                  </div>

                  <Input
                    label="Título do Assunto"
                    placeholder="Ex: Conferência de Estaca / Metas Missionárias..."
                    value={topic.title}
                    onChange={(e) => handleUpdateTopic(idx, 'title', e.target.value)}
                  />

                  <RichTextEditor
                    label="Discussão / Deliberação / Decisão"
                    placeholder="Registre os pontos discutidos, decisões e encaminhamentos..."
                    value={topic.discussion || ''}
                    onChange={(val) => handleUpdateTopic(idx, 'discussion', val)}
                    minRows={3}
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ========================================================= */}
        {/* 8. FREQUÊNCIA DOS LÍDERES (Presidência e Sumo Conselho) */}
        {/* ========================================================= */}
        <div className="p-4 rounded-2xl bg-surface-container-low/50 border border-outline-variant/40 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <MaterialSymbol name="fact_check" size={20} className="text-primary" />
                <h3 className="text-sm font-bold text-on-surface">
                  Presença dos Líderes na Reunião
                </h3>
              </div>
              <p className="text-xs text-on-surface-variant mt-0.5">
                Mostrando apenas os chamados ocupados da Presidência e Sumo Conselho ({occupiedLeaders.length})
              </p>
            </div>

            <div className="flex items-center gap-1.5 self-end sm:self-center">
              <button
                type="button"
                onClick={handleMarkAllPresent}
                className="text-[11px] font-semibold text-primary bg-primary/10 hover:bg-primary/20 px-2 py-1 rounded-md transition-colors cursor-pointer"
              >
                Marcar Todos
              </button>
              <button
                type="button"
                onClick={handleClearAllPresent}
                className="text-[11px] font-semibold text-on-surface-variant hover:bg-surface-container-high px-2 py-1 rounded-md transition-colors cursor-pointer"
              >
                Limpar
              </button>
            </div>
          </div>

          <div className="text-xs font-semibold text-primary bg-primary/10 px-3 py-1.5 rounded-xl border border-primary/20 w-fit">
            {attendeeMemberIds.length} de {occupiedLeaders.length} presentes
            {occupiedLeaders.length > 0 && (
              <span className="font-normal opacity-85 ml-1">
                ({Math.round((attendeeMemberIds.length / occupiedLeaders.length) * 100)}%)
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1">
            {occupiedLeaders.map((leader) => {
              const isPresent = attendeeMemberIds.includes(leader.memberId);
              return (
                <div
                  key={leader.memberId}
                  role="button"
                  tabIndex={0}
                  onClick={() => toggleLeaderPresence(leader.memberId)}
                  className={cn(
                    'flex items-center justify-between p-2.5 rounded-xl border transition-all cursor-pointer select-none',
                    isPresent
                      ? 'bg-primary/10 border-primary text-primary font-semibold'
                      : 'bg-surface border-outline-variant/40 text-on-surface hover:bg-surface-container-low'
                  )}
                >
                  <div className="min-w-0 pr-2">
                    <span className="text-xs block truncate font-medium">
                      {leader.name}
                    </span>
                    <span className="text-[10px] text-on-surface-variant block truncate">
                      {leader.callingTitle}
                      {leader.unitName ? ` · ${leader.unitName}` : ''}
                    </span>
                  </div>

                  <span
                    className={cn(
                      'w-5 h-5 rounded-md flex items-center justify-center shrink-0 border transition-colors',
                      isPresent
                        ? 'bg-primary border-primary text-on-primary'
                        : 'border-outline-variant bg-surface'
                    )}
                  >
                    {isPresent && <MaterialSymbol name="check" size={14} />}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* ========================================================= */}
        {/* 9. NOTAS ADICIONAIS */}
        {/* ========================================================= */}
        <div className="p-4 rounded-2xl bg-surface-container-low/50 border border-outline-variant/40 space-y-2">
          <div className="flex items-center gap-2">
            <MaterialSymbol name="notes" size={20} className="text-primary" />
            <h3 className="text-sm font-bold text-on-surface">Notas e Anotações Gerais</h3>
          </div>
          <RichTextEditor
            placeholder="Anotações gerais e lembretes para a próxima reunião..."
            value={notes}
            onChange={setNotes}
            minRows={2}
          />
        </div>
      </div>
    </AppBottomSheet>
  );
}
