'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
  PrimaryButton,
  SecondaryButton,
  Input,
  Select,
  MaterialSymbol,
  Switch,
  toast,
} from '@/components/design-system';
import { RichTextEditor } from './rich-text-editor';
import { CouncilMemberSearchInput } from './council-member-search-input';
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

export interface CouncilMeetingFormProps {
  stakeId: string;
  initialMeeting?: StakeCouncilMeeting | null;
  units: Unit[];
  allMembers: Member[];
  onSave: (data: CreateStakeCouncilMeetingInput | UpdateStakeCouncilMeetingInput) => void;
  onCancel: () => void;
  onDelete?: (meetingId: string) => void;
  isLoading?: boolean;
}

export function CouncilMeetingForm({
  stakeId,
  initialMeeting,
  units,
  allMembers,
  onSave,
  onCancel,
  onDelete,
  isLoading = false,
}: CouncilMeetingFormProps) {
  const router = useRouter();
  const isEditing = Boolean(initialMeeting?.id);

  // 1. Dados Básicos da Reunião
  const [date, setDate] = useState('');
  const [time, setTime] = useState('06:30');
  const [meetingFormat, setMeetingFormat] = useState<CouncilMeetingFormat>('online');
  const [location, setLocation] = useState('Centro da Estaca');
  const [onlineUrl, setOnlineUrl] = useState('');

  // 2. Presidência e Direção (com busca por nomes)
  const [presidedBy, setPresidedBy] = useState('');
  const [conductedBy, setConductedBy] = useState('');

  // 3. Orações (com busca por nomes)
  const [firstPrayer, setFirstPrayer] = useState('');
  const [closingPrayer, setClosingPrayer] = useState('');

  // 4. Ensinamento Doutrinário (com busca por nomes)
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

  // 7. Anúncios da Estaca (caixa de texto única)
  const [announcementsText, setAnnouncementsText] = useState('');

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

  // Inicializa o formulário
  useEffect(() => {
    if (initialMeeting) {
      setDate(initialMeeting.date || '');
      setTime(initialMeeting.time || '06:30');
      setMeetingFormat(
        initialMeeting.meetingFormat ||
          (initialMeeting.onlineUrl && !initialMeeting.location ? 'online' : 'in_person')
      );
      setLocation(initialMeeting.location || 'Centro da Estaca');
      setOnlineUrl(initialMeeting.onlineUrl || '');
      setPresidedBy(initialMeeting.presidedBy || '');
      setConductedBy(initialMeeting.conductedBy || '');
      setFirstPrayer(initialMeeting.firstPrayer || '');
      setClosingPrayer(initialMeeting.closingPrayer || '');
      setSpiritualMessageSpeaker(initialMeeting.spiritualMessageSpeaker || '');
      setSpiritualMessage(initialMeeting.spiritualMessage || '');
      setReleasesNote(initialMeeting.releasesNote || '');
      setCallingsReleased(
        initialMeeting.callingsReleased ? initialMeeting.callingsReleased.map((c) => ({ ...c })) : []
      );
      setSustainingsNote(initialMeeting.sustainingsNote || '');
      setCallingsSustained(
        initialMeeting.callingsSustained ? initialMeeting.callingsSustained.map((c) => ({ ...c })) : []
      );
      setSimplifiedAffairs(initialMeeting.simplifiedAffairs ?? false);
      // Converte anúncios antigos para texto único
      setAnnouncementsText(
        initialMeeting.announcements && initialMeeting.announcements.length > 0
          ? initialMeeting.announcements.join('\n')
          : ''
      );
      setMinuteTopics(
        initialMeeting.minuteTopics && initialMeeting.minuteTopics.length > 0
          ? initialMeeting.minuteTopics.map((t) => ({ ...t }))
          : initialMeeting.agendaTopics && initialMeeting.agendaTopics.length > 0
          ? initialMeeting.agendaTopics.map((title) => ({ title, discussion: '' }))
          : []
      );
      setAttendeeMemberIds(
        initialMeeting.attendeeMemberIds ? [...initialMeeting.attendeeMemberIds] : []
      );
      setNotes(initialMeeting.notes || '');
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
      setAnnouncementsText('');
      setMinuteTopics([]);
      setAttendeeMemberIds([]);
      setNotes('');
    }
  }, [initialMeeting, stakeId]);

  // Ao mudar a data, autopreencher horário, formato e transmissão com base no domingo
  const handleDateChange = (newDate: string) => {
    setDate(newDate);
    if (!newDate) return;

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
    }
  };

  // Detecção automática de gênero a partir do cadastro do membro
  const detectGender = (name: string, explicitGender?: string): 'M' | 'F' => {
    if (explicitGender === 'M' || explicitGender === 'F') return explicitGender;
    const match = allMembers.find(
      (m) => m.fullName.trim().toLowerCase() === name.trim().toLowerCase()
    );
    return match?.gender || 'M';
  };

  const handlePersonReleaseSelect = (
    idx: number,
    name: string,
    _memberId?: string,
    gender?: string,
    uName?: string
  ) => {
    const g = detectGender(name, gender);
    setCallingsReleased((prev) => {
      const copy = [...prev];
      copy[idx] = {
        ...copy[idx],
        personName: name,
        gender: g,
        ...(uName ? { unitName: uName } : {}),
      };
      return copy;
    });
  };

  const handlePersonSustainingSelect = (
    idx: number,
    name: string,
    _memberId?: string,
    gender?: string,
    uName?: string
  ) => {
    const g = detectGender(name, gender);
    setCallingsSustained((prev) => {
      const copy = [...prev];
      copy[idx] = {
        ...copy[idx],
        personName: name,
        gender: g,
        ...(uName ? { unitName: uName } : {}),
      };
      return copy;
    });
  };

  // Manipuladores de Desobrigações (como na ata sacramental)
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
        targetUnitIds: [],
        targetUnitNames: [],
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

  const handleToggleReleaseUnit = (index: number, unitId: string, unitName: string) => {
    setCallingsReleased((prev) => {
      const copy = [...prev];
      const item = copy[index];
      const currentIds = item.targetUnitIds || [];
      const currentNames = item.targetUnitNames || [];
      const exists = currentIds.includes(unitId);

      const nextIds = exists
        ? currentIds.filter((id) => id !== unitId)
        : [...currentIds, unitId];
      const nextNames = exists
        ? currentNames.filter((name) => name !== unitName)
        : [...currentNames, unitName];

      copy[index] = {
        ...item,
        targetUnitIds: nextIds,
        targetUnitNames: nextNames,
      };
      return copy;
    });
  };

  const handleToggleAllReleaseUnits = (index: number) => {
    setCallingsReleased((prev) => {
      const copy = [...prev];
      const item = copy[index];
      const currentIds = item.targetUnitIds || [];
      const allSelected = currentIds.length === units.length;

      copy[index] = {
        ...item,
        targetUnitIds: allSelected ? [] : units.map((u) => u.id),
        targetUnitNames: allSelected ? [] : units.map((u) => u.name),
      };
      return copy;
    });
  };

  const handleRemoveRelease = (index: number) => {
    setCallingsReleased((prev) => prev.filter((_, i) => i !== index));
  };

  // Manipuladores de Apoios (como na ata sacramental)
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
        targetUnitIds: [],
        targetUnitNames: [],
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

  const handleToggleSustainingUnit = (index: number, unitId: string, unitName: string) => {
    setCallingsSustained((prev) => {
      const copy = [...prev];
      const item = copy[index];
      const currentIds = item.targetUnitIds || [];
      const currentNames = item.targetUnitNames || [];
      const exists = currentIds.includes(unitId);

      const nextIds = exists
        ? currentIds.filter((id) => id !== unitId)
        : [...currentIds, unitId];
      const nextNames = exists
        ? currentNames.filter((name) => name !== unitName)
        : [...currentNames, unitName];

      copy[index] = {
        ...item,
        targetUnitIds: nextIds,
        targetUnitNames: nextNames,
      };
      return copy;
    });
  };

  const handleToggleAllSustainingUnits = (index: number) => {
    setCallingsSustained((prev) => {
      const copy = [...prev];
      const item = copy[index];
      const currentIds = item.targetUnitIds || [];
      const allSelected = currentIds.length === units.length;

      copy[index] = {
        ...item,
        targetUnitIds: allSelected ? [] : units.map((u) => u.id),
        targetUnitNames: allSelected ? [] : units.map((u) => u.name),
      };
      return copy;
    });
  };

  const handleRemoveSustaining = (index: number) => {
    setCallingsSustained((prev) => prev.filter((_, i) => i !== index));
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

  // Salvamento
  const handleSave = () => {
    if (!date) {
      toast.error('Informe a data da reunião.');
      return;
    }

    const cleanReleases = callingsReleased.filter((r) => r.personName?.trim());
    const cleanSustainings = callingsSustained.filter((s) => s.personName?.trim());
    const cleanTopics = minuteTopics.filter((t) => t.title?.trim() || t.discussion?.trim());

    // Anúncios como string única preservando quebras
    const cleanAnnouncements = announcementsText.trim() ? [announcementsText.trim()] : undefined;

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
      announcements: cleanAnnouncements,
      minuteTopics: cleanTopics.length > 0 ? cleanTopics : undefined,
      attendeeMemberIds: attendeeMemberIds.length > 0 ? attendeeMemberIds : undefined,
      notes: notes.trim() || undefined,
    };

    onSave(payload);
  };

  const handleDelete = () => {
    if (!initialMeeting?.id || !onDelete) return;
    if (confirm('Tem certeza de que deseja excluir esta ata e reunião do Sumo Conselho?')) {
      onDelete(initialMeeting.id);
    }
  };

  return (
    <div className="space-y-5 pb-8 select-text">
      {/* 1. DATA, HORÁRIO, FORMATO E LINK DE TRANSMISSÃO */}
      <div className="p-3.5 sm:p-5 rounded-2xl bg-surface border border-outline-variant/60 shadow-xs space-y-4">
        <div className="flex items-center gap-2">
          <MaterialSymbol name="event" size={20} className="text-primary" />
          <h3 className="text-sm sm:text-base font-bold text-on-surface">1. Data, Horário e Transmissão</h3>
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
                { label: 'Online', value: 'online' },
                { label: 'Presencial', value: 'in_person' },
              ]}
            />
          </div>
        </div>

        {meetingFormat === 'online' ? (
          <Input
            label="Link da Transmissão"
            type="url"
            placeholder="https://zoom.us/..."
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

      {/* 2. DIREÇÃO E ABERTURA (COM PESQUISA DE NOMES) */}
      <div className="p-3.5 sm:p-5 rounded-2xl bg-surface border border-outline-variant/60 shadow-xs space-y-4">
        <div className="flex items-center gap-2">
          <MaterialSymbol name="how_to_reg" size={20} className="text-primary" />
          <h3 className="text-sm sm:text-base font-bold text-on-surface">2. Direção e Abertura</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
          <CouncilMemberSearchInput
            label="Presidida por"
            value={presidedBy}
            onChange={(name) => setPresidedBy(name)}
            occupiedLeaders={occupiedLeaders}
            allMembers={allMembers}
            units={units}
            priorityGroup="presidencia"
            placeholder="Pesquisar líder da presidência..."
          />

          <CouncilMemberSearchInput
            label="Dirigida por"
            value={conductedBy}
            onChange={(name) => setConductedBy(name)}
            occupiedLeaders={occupiedLeaders}
            allMembers={allMembers}
            units={units}
            placeholder="Pesquisar líder que dirigirá..."
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 pt-1">
          <CouncilMemberSearchInput
            label="Oração de Abertura"
            value={firstPrayer}
            onChange={(name) => setFirstPrayer(name)}
            occupiedLeaders={occupiedLeaders}
            allMembers={allMembers}
            units={units}
            placeholder="Pesquisar quem fará a oração..."
          />

          <CouncilMemberSearchInput
            label="Oração de Encerramento"
            value={closingPrayer}
            onChange={(name) => setClosingPrayer(name)}
            occupiedLeaders={occupiedLeaders}
            allMembers={allMembers}
            units={units}
            placeholder="Pesquisar quem fará o encerramento..."
          />
        </div>
      </div>

      {/* 3. ENSINAMENTO DOUTRINÁRIO (COM PESQUISA DE NOMES) */}
      <div className="p-3.5 sm:p-5 rounded-2xl bg-surface border border-outline-variant/60 shadow-xs space-y-3 sm:space-y-4">
        <div className="flex items-center gap-2">
          <MaterialSymbol name="menu_book" size={20} className="text-primary" />
          <h3 className="text-sm sm:text-base font-bold text-on-surface">3. Ensinamento Doutrinário</h3>
        </div>

        <CouncilMemberSearchInput
          label="Responsável pelo Ensinamento"
          value={spiritualMessageSpeaker}
          onChange={(name) => setSpiritualMessageSpeaker(name)}
          occupiedLeaders={occupiedLeaders}
          allMembers={allMembers}
          units={units}
          placeholder="Pesquisar líder ou membro responsável..."
        />

        <RichTextEditor
          label="Tema / Mensagem do Ensinamento"
          placeholder="Descreva o tema, referências de escrituras ou pontos ensinados..."
          value={spiritualMessage}
          onChange={setSpiritualMessage}
          minRows={3}
        />
      </div>

      {/* 4. DESOBRIGAÇÕES (Vem antes de Apoios, como na Sacramental) */}
      <div className="p-3.5 sm:p-5 rounded-2xl bg-surface border border-outline-variant/60 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-outline-variant/20 pb-3">
          <div className="flex items-center gap-2">
            <MaterialSymbol name="person_remove" size={20} className="text-amber-600" />
            <h3 className="text-sm sm:text-base font-bold text-on-surface">
              4. Desobrigações ({callingsReleased.length})
            </h3>
          </div>

          <SecondaryButton
            iconLeft="add"
            onClick={handleAddRelease}
            className="text-xs py-1.5 px-3 min-h-[38px] self-start sm:self-auto"
          >
            Adicionar Desobrigação
          </SecondaryButton>
        </div>

        {/* Observação antes do conteúdo de desobrigações */}
        <RichTextEditor
          label="Observações (opcional)"
          placeholder="Adicione uma observação sobre as desobrigações."
          value={releasesNote}
          onChange={setReleasesNote}
          minRows={2}
        />

        {callingsReleased.length === 0 ? (
          <p className="text-xs text-on-surface-variant italic py-2">
            Nenhuma desobrigação cadastrada nesta reunião.
          </p>
        ) : (
          <div className="space-y-3 pt-1">
            {callingsReleased.map((item, idx) => (
              <div
                key={item.id || idx}
                className="p-3.5 bg-surface-container-low/50 rounded-xl border border-outline-variant/50 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-amber-700 dark:text-amber-400 bg-amber-500/15 px-2 py-0.5 rounded-md">
                      #{idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleUpdateRelease(idx, 'gender', item.gender === 'F' ? 'M' : 'F')}
                      className={cn(
                        'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-semibold border transition-all cursor-pointer select-none active:scale-95',
                        item.gender === 'F'
                          ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30'
                          : 'bg-primary/10 text-primary border-primary/30'
                      )}
                      title="Alternar tratamento (Irmão / Irmã)"
                    >
                      <MaterialSymbol name={item.gender === 'F' ? 'female' : 'male'} size={14} />
                      <span>{item.gender === 'F' ? 'Irmã' : 'Irmão'}</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveRelease(idx)}
                    className="text-error hover:text-error/80 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <MaterialSymbol name="delete" size={16} />
                    <span>Remover</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <CouncilMemberSearchInput
                    label="Pessoa"
                    value={item.personName}
                    onChange={(name, memberId, gender, uName) =>
                      handlePersonReleaseSelect(idx, name, memberId, gender, uName)
                    }
                    allMembers={allMembers}
                    occupiedLeaders={occupiedLeaders}
                    units={units}
                    placeholder="Pesquisar membro a ser desobrigado..."
                  />

                  <Input
                    label="Chamado a ser desobrigado"
                    placeholder="Ex: Consultor de Templo e História da Família..."
                    value={item.callingName}
                    onChange={(e) => handleUpdateRelease(idx, 'callingName', e.target.value)}
                  />
                </div>

                {/* Seleção de Alas / Ramos que devem anunciar a desobrigação */}
                <div className="pt-2 border-t border-outline-variant/30 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs font-bold text-on-surface flex items-center gap-1.5">
                      <MaterialSymbol name="campaign" size={16} className="text-amber-600" />
                      <span>Anunciar desobrigação na(s) unidade(s): ({item.targetUnitIds?.length || 0} de {units.length})</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleToggleAllReleaseUnits(idx)}
                      className="text-xs font-bold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                    >
                      {(item.targetUnitIds?.length || 0) === units.length
                        ? 'Desmarcar Todas'
                        : 'Todas as Unidades'}
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {units.map((u) => {
                      const isSelected = item.targetUnitIds?.includes(u.id);
                      return (
                        <button
                          key={`rel-u-${idx}-${u.id}`}
                          type="button"
                          onClick={() => handleToggleReleaseUnit(idx, u.id, u.name)}
                          className={cn(
                            'inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border transition-all cursor-pointer select-none active:scale-95',
                            isSelected
                              ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200 border-amber-500/50 shadow-2xs font-bold'
                              : 'bg-surface text-on-surface-variant border-outline-variant/50 hover:bg-surface-container-high'
                          )}
                        >
                          <MaterialSymbol
                            name={isSelected ? 'check_circle' : 'add_circle'}
                            size={14}
                            className={isSelected ? 'text-amber-600 dark:text-amber-400' : 'text-on-surface-variant/50'}
                          />
                          <span>{u.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 5. APOIOS (Vem após Desobrigações, como na Sacramental) */}
      <div className="p-3.5 sm:p-5 rounded-2xl bg-surface border border-outline-variant/60 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-outline-variant/20 pb-3">
          <div className="flex items-center gap-2">
            <MaterialSymbol name="person_add" size={20} className="text-primary" />
            <h3 className="text-sm sm:text-base font-bold text-on-surface">
              5. Apoios ({callingsSustained.length})
            </h3>
          </div>

          <SecondaryButton
            iconLeft="add"
            onClick={handleAddSustaining}
            className="text-xs py-1.5 px-3 min-h-[38px] self-start sm:self-auto"
          >
            Adicionar Apoio
          </SecondaryButton>
        </div>

        {/* Observação antes do conteúdo de apoios */}
        <RichTextEditor
          label="Observações (opcional)"
          placeholder="Adicione uma observação sobre os apoios."
          value={sustainingsNote}
          onChange={setSustainingsNote}
          minRows={2}
        />

        {callingsSustained.length === 0 ? (
          <p className="text-xs text-on-surface-variant italic py-2">
            Nenhum apoio cadastrado nesta reunião.
          </p>
        ) : (
          <div className="space-y-3 pt-1">
            {callingsSustained.map((item, idx) => (
              <div
                key={item.id || idx}
                className="p-3.5 bg-surface-container-low/50 rounded-xl border border-outline-variant/50 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-primary bg-primary/15 px-2 py-0.5 rounded-md">
                      #{idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleUpdateSustaining(idx, 'gender', item.gender === 'F' ? 'M' : 'F')}
                      className={cn(
                        'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-semibold border transition-all cursor-pointer select-none active:scale-95',
                        item.gender === 'F'
                          ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30'
                          : 'bg-primary/10 text-primary border-primary/30'
                      )}
                      title="Alternar tratamento (Irmão / Irmã)"
                    >
                      <MaterialSymbol name={item.gender === 'F' ? 'female' : 'male'} size={14} />
                      <span>{item.gender === 'F' ? 'Irmã' : 'Irmão'}</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveSustaining(idx)}
                    className="text-error hover:text-error/80 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <MaterialSymbol name="delete" size={16} />
                    <span>Remover</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <CouncilMemberSearchInput
                    label="Pessoa"
                    value={item.personName}
                    onChange={(name, memberId, gender, uName) =>
                      handlePersonSustainingSelect(idx, name, memberId, gender, uName)
                    }
                    allMembers={allMembers}
                    occupiedLeaders={occupiedLeaders}
                    units={units}
                    placeholder="Pesquisar membro chamado..."
                  />

                  <Input
                    label="Chamado para o qual está sendo apoiado"
                    placeholder="Ex: Secretário de Comunicação da Estaca..."
                    value={item.callingName}
                    onChange={(e) => handleUpdateSustaining(idx, 'callingName', e.target.value)}
                  />
                </div>

                <CouncilMemberSearchInput
                  label="Responsável pela Designação"
                  value={item.responsibleLeaderName || ''}
                  onChange={(name) => handleUpdateSustaining(idx, 'responsibleLeaderName', name)}
                  occupiedLeaders={occupiedLeaders}
                  allMembers={allMembers}
                  units={units}
                  placeholder="Quem da Presidência ou Sumo..."
                />

                {/* Seleção de Alas / Ramos que devem anunciar o apoio */}
                <div className="pt-2 border-t border-outline-variant/30 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs font-bold text-on-surface flex items-center gap-1.5">
                      <MaterialSymbol name="campaign" size={16} className="text-primary" />
                      <span>Anunciar apoio na(s) unidade(s): ({item.targetUnitIds?.length || 0} de {units.length})</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleToggleAllSustainingUnits(idx)}
                      className="text-xs font-bold text-primary hover:underline cursor-pointer"
                    >
                      {(item.targetUnitIds?.length || 0) === units.length
                        ? 'Desmarcar Todas'
                        : 'Todas as Unidades'}
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {units.map((u) => {
                      const isSelected = item.targetUnitIds?.includes(u.id);
                      return (
                        <button
                          key={`sus-u-${idx}-${u.id}`}
                          type="button"
                          onClick={() => handleToggleSustainingUnit(idx, u.id, u.name)}
                          className={cn(
                            'inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border transition-all cursor-pointer select-none active:scale-95',
                            isSelected
                              ? 'bg-primary/20 text-primary border-primary/50 shadow-2xs font-bold'
                              : 'bg-surface text-on-surface-variant border-outline-variant/50 hover:bg-surface-container-high'
                          )}
                        >
                          <MaterialSymbol
                            name={isSelected ? 'check_circle' : 'add_circle'}
                            size={14}
                            className={isSelected ? 'text-primary' : 'text-on-surface-variant/50'}
                          />
                          <span>{u.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* BOTÃO SWITCH: MODO DE EXIBIÇÃO DE ASSUNTOS NA ATA (CORRIGIDO) */}
        <div className="p-3.5 sm:p-4 rounded-xl border border-outline-variant/40 bg-surface-container-low/70 mt-2">
          <Switch
            checked={simplifiedAffairs}
            onChange={(e) => setSimplifiedAffairs(e.target.checked)}
            label={simplifiedAffairs ? 'Modo Simplificado' : 'Modo Completo'}
            description={
              simplifiedAffairs
                ? 'Exibe apenas o nome e o cargo/chamado.'
                : 'Exibe o texto litúrgico completo para leitura ao púlpito.'
            }
          />
        </div>
      </div>

      {/* 6. ANÚNCIOS DA ESTACA (CAIXA DE TEXTO ÚNICA) */}
      <div className="p-3.5 sm:p-5 rounded-2xl bg-surface border border-outline-variant/60 shadow-xs space-y-3">
        <div className="flex items-center gap-2">
          <MaterialSymbol name="campaign" size={20} className="text-primary" />
          <h3 className="text-sm sm:text-base font-bold text-on-surface">6. Anúncios da Estaca</h3>
        </div>

        <RichTextEditor
          value={announcementsText}
          onChange={setAnnouncementsText}
          placeholder="Digite os anúncios e comunicados da Estaca (use negrito, marcadores ou listas à vontade)..."
          minRows={3}
        />
      </div>

      {/* 7. ASSUNTOS DA REUNIÃO / DELIBERAÇÕES */}
      <div className="p-3.5 sm:p-5 rounded-2xl bg-surface border border-outline-variant/60 shadow-xs space-y-4">
        <div className="flex items-center justify-between gap-2 border-b border-outline-variant/20 pb-3">
          <div className="flex items-center gap-2">
            <MaterialSymbol name="forum" size={20} className="text-primary" />
            <h3 className="text-sm sm:text-base font-bold text-on-surface">
              7. Assuntos da Reunião ({minuteTopics.length})
            </h3>
          </div>

          <SecondaryButton
            iconLeft="add"
            onClick={handleAddTopic}
            className="text-xs py-1.5 px-3 min-h-[38px]"
          >
            Adicionar Assunto
          </SecondaryButton>
        </div>

        {minuteTopics.length === 0 ? (
          <p className="text-xs text-on-surface-variant italic py-2">
            Nenhum assunto específico registrado ainda.
          </p>
        ) : (
          <div className="space-y-3">
            {minuteTopics.map((topic, idx) => (
              <div
                key={topic.id || idx}
                className="p-3.5 bg-surface-container-low/50 rounded-xl border border-outline-variant/50 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-on-surface">
                    Assunto #{idx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRemoveTopic(idx)}
                    className="text-error hover:text-error/80 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <MaterialSymbol name="delete" size={16} />
                    <span>Remover</span>
                  </button>
                </div>

                <Input
                  label="Título do Assunto"
                  placeholder="Ex: Conferência de Estaca / Metas Missionárias..."
                  value={topic.title}
                  onChange={(e) => handleUpdateTopic(idx, 'title', e.target.value)}
                />

                <RichTextEditor
                  label="Conteúdo"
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

      {/* 8. FREQUÊNCIA DOS LÍDERES (PRESIDÊNCIA E SUMO CONSELHO) */}
      <div className="p-3.5 sm:p-5 rounded-2xl bg-surface border border-outline-variant/60 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-outline-variant/20 pb-3">
          <div className="flex items-center gap-2">
            <MaterialSymbol name="fact_check" size={20} className="text-primary" />
            <h3 className="text-sm sm:text-base font-bold text-on-surface">
              8. Presença dos Líderes na Reunião
            </h3>
          </div>

          <div className="flex items-center gap-1.5 self-start sm:self-auto">
            <button
              type="button"
              onClick={handleMarkAllPresent}
              className="text-xs font-semibold text-primary bg-primary/10 hover:bg-primary/20 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer"
            >
              Marcar Todos
            </button>
            <button
              type="button"
              onClick={handleClearAllPresent}
              className="text-xs font-semibold text-on-surface-variant hover:bg-surface-container-high px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer"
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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-72 overflow-y-auto pr-1">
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
                    : 'bg-surface-container-low/40 border-outline-variant/40 text-on-surface hover:bg-surface-container-low'
                )}
              >
                <div className="min-w-0 pr-2">
                  <span className="text-xs sm:text-sm block truncate font-bold">
                    {leader.name}
                  </span>
                  <span className="text-xs text-on-surface-variant block truncate">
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

      {/* 9. NOTAS GERAIS */}
      <div className="p-3.5 sm:p-5 rounded-2xl bg-surface border border-outline-variant/60 shadow-xs space-y-2">
        <div className="flex items-center gap-2">
          <MaterialSymbol name="notes" size={20} className="text-primary" />
          <h3 className="text-sm sm:text-base font-bold text-on-surface">9. Notas e Anotações Gerais</h3>
        </div>
        <RichTextEditor
          placeholder="Anotações gerais e lembretes para a próxima reunião..."
          value={notes}
          onChange={setNotes}
          minRows={2}
        />
      </div>

      {/* BARRA DE AÇÕES NO FINAL DA PÁGINA */}
      <div className="pt-6 pb-2 border-t border-outline-variant/30 flex items-center justify-between gap-3 flex-wrap">
        {isEditing && onDelete ? (
          <button
            type="button"
            onClick={handleDelete}
            className="px-4 py-2.5 min-h-[44px] text-sm sm:text-base font-bold text-error hover:bg-error/10 active:bg-error/15 rounded-xl transition-colors cursor-pointer select-none"
          >
            Excluir
          </button>
        ) : (
          <div />
        )}

        <div className="flex items-center gap-3">
          <SecondaryButton
            onClick={onCancel}
            disabled={isLoading}
            className="text-sm sm:text-base font-bold min-h-[44px] px-5 py-2.5"
          >
            Cancelar
          </SecondaryButton>
          <PrimaryButton
            iconLeft="check"
            onClick={handleSave}
            isLoading={isLoading}
            className="text-sm sm:text-base font-bold min-h-[44px] px-6 py-2.5"
          >
            Salvar
          </PrimaryButton>
        </div>
      </div>
    </div>
  );
}
