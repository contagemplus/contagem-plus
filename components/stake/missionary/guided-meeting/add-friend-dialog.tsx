'use client';

import React, { useState } from 'react';
import {
  AppBottomSheet,
  PrimaryButton,
  SecondaryButton,
  Input,
  Select,
  Switch,
  TextArea,
  toast,
} from '@/components/design-system';
import { db } from '@/lib/storage';
import { generateId, normalizarTelefoneBrasil, formatBrazilianPersonName, calculateAge, formatAge } from '@/lib/utils';
import type { Member, Gender, AgeRange } from '@/lib/types';
import {
  resolvePersonEligibility,
  type GuidedEligiblePerson,
} from '@/lib/services/missionary-guided-service';

export interface AddFriendDialogProps {
  isOpen: boolean;
  onClose: () => void;
  unitId: string;
  onFriendCreated: (newFriend: GuidedEligiblePerson) => void;
}

export function AddFriendDialog({
  isOpen,
  onClose,
  unitId,
  onFriendCreated,
}: AddFriendDialogProps) {
  const [fullName, setFullName] = useState('');
  const [gender, setGender] = useState<Gender>('M');
  const [ageRange, setAgeRange] = useState<AgeRange>('18-30');
  const [birthYear, setBirthYear] = useState('');
  const [phone, setPhone] = useState('');
  const [howMet, setHowMet] = useState('Membro');
  const [invitedByName, setInvitedByName] = useState('');
  const [beingTaught, setBeingTaught] = useState(true);
  const [targetBaptismDate, setTargetBaptismDate] = useState('');
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const resetForm = () => {
    setFullName('');
    setGender('M');
    setAgeRange('18-30');
    setBirthYear('');
    setPhone('');
    setHowMet('Membro');
    setInvitedByName('');
    setBeingTaught(true);
    setTargetBaptismDate('');
    setNotes('');
  };

  const handleSave = () => {
    const trimmedName = formatBrazilianPersonName(fullName);
    if (!trimmedName) {
      toast.error('Informe o nome do amigo da Igreja.');
      return;
    }

    const formattedInvitedBy = invitedByName.trim()
      ? formatBrazilianPersonName(invitedByName)
      : undefined;

    setIsSubmitting(true);
    try {
      const nowIso = new Date().toISOString();
      const newMemberId = generateId();

      const parsedBirthYear = birthYear.trim() ? parseInt(birthYear.trim(), 10) : undefined;
      const validBirthYear =
        parsedBirthYear && parsedBirthYear >= 1910 && parsedBirthYear <= new Date().getFullYear()
          ? parsedBirthYear
          : undefined;

      const member: Member = {
        id: newMemberId,
        unitId,
        fullName: trimmedName,
        gender,
        ageRange,
        ...(validBirthYear ? { birthYear: validBirthYear } : {}),
        phone: phone ? normalizarTelefoneBrasil(phone) : undefined,
        participatesInAttendance: false,
        isFriendOfChurch: true,
        memberStatus: 'amigo_da_igreja',
        friendInfo: {
          beingTaughtByMissionaries: beingTaught,
          howMet: howMet === 'Outros' ? 'Outros' : howMet,
          invitedBy: howMet === 'Membro' ? 'Membros' : howMet,
          invitedByName: formattedInvitedBy,
          targetBaptismDate: targetBaptismDate || undefined,
          notes: notes.trim() || undefined,
        },
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      db.saveMemberForUnit(member, unitId);

      const eligibility = resolvePersonEligibility(member);
      const exactAge = calculateAge(member);
      const computedAgeText =
        exactAge !== null && exactAge !== undefined && !isNaN(exactAge)
          ? formatAge(exactAge) || undefined
          : member.ageRange !== 'Não informado'
            ? `${member.ageRange} anos`
            : undefined;

      const eligiblePerson: GuidedEligiblePerson = {
        id: member.id,
        fullName: member.fullName,
        category: 'amigo',
        gender: member.gender,
        ageRange: member.ageRange,
        ageText: computedAgeText,
        phone: member.phone,
        friendInfo: member.friendInfo,
        attendanceNotes: member.friendInfo?.notes || '',
        ...eligibility,
      };

      onFriendCreated(eligiblePerson);
      toast.success(
        `${trimmedName} ${gender === 'F' ? 'foi adicionada como Amiga da Igreja.' : 'foi adicionado como Amigo da Igreja.'}`
      );
      resetForm();
      onClose();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao cadastrar amigo da Igreja.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AppBottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title="Adicionar Amigo da Igreja"
      subtitle="Cadastro rápido para acompanhamento na coordenação missionária"
      actions={
        <div className="w-full flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
          <SecondaryButton
            onClick={onClose}
            disabled={isSubmitting}
            className="w-full sm:w-auto min-h-[44px] px-4 justify-center"
          >
            Cancelar
          </SecondaryButton>
          <PrimaryButton
            onClick={handleSave}
            disabled={isSubmitting}
            iconLeft="person_add"
            className="w-full sm:w-auto min-h-[44px] px-5 font-bold justify-center"
          >
            Adicionar à reunião
          </PrimaryButton>
        </div>
      }
    >
      <div className="space-y-4 text-xs sm:text-sm">

        {/* Nome Completo */}
        <Input
          label="Nome Completo *"
          placeholder="Nome do amigo ou amiga..."
          autoCapitalize="words"
          value={fullName}
          onChange={e => setFullName(e.target.value)}
          onBlur={() => {
            if (fullName.trim()) {
              setFullName(formatBrazilianPersonName(fullName));
            }
          }}
          autoFocus
        />

        {/* Gênero, Faixa Etária e Ano de Nascimento */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Select
            label="Gênero *"
            value={gender}
            onChange={e => setGender(e.target.value as Gender)}
            options={[
              { value: 'M', label: 'Masculino' },
              { value: 'F', label: 'Feminino' },
            ]}
          />

          <Select
            label="Faixa Etária"
            value={ageRange}
            onChange={e => setAgeRange(e.target.value as AgeRange)}
            options={[
              { value: '18-30', label: 'Jovem Adulto (18 a 30 anos)' },
              { value: '31-45', label: 'Adulto (31 a 45 anos)' },
              { value: '46-59', label: 'Adulto (46 a 59 anos)' },
              { value: '60+', label: '60 anos ou mais' },
              { value: '12-17', label: 'Jovem (12 a 17 anos)' },
              { value: '9-11', label: 'Criança (9 a 11 anos)' },
              { value: '0-8', label: 'Criança (0 a 8 anos)' },
              { value: 'Não informado', label: 'Prefiro não informar' },
            ]}
          />

          <Input
            label="Ano nasc. (opcional)"
            type="number"
            inputMode="numeric"
            min={1910}
            max={new Date().getFullYear()}
            placeholder="Ex.: 2009"
            value={birthYear}
            onChange={e => setBirthYear(e.target.value)}
          />
        </div>

        {/* Telefone / WhatsApp e Meta Batismal */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Telefone / WhatsApp (opcional)"
            type="tel"
            placeholder="(31) 99999-9999"
            value={phone}
            onChange={e => setPhone(e.target.value)}
          />

          <Input
            label="Data batismal prevista (opcional)"
            type="date"
            value={targetBaptismDate}
            onChange={e => setTargetBaptismDate(e.target.value)}
          />
        </div>

        {/* Como conheceu a Igreja */}
        <Select
          label="Como conheceu a Igreja?"
          value={howMet}
          onChange={e => setHowMet(e.target.value)}
          options={[
            { value: 'Membro', label: 'Por convite de um Membro' },
            { value: 'Missionários', label: 'Contatado pelos Missionários' },
            { value: 'Redes Sociais', label: 'Redes Sociais / Mídia da Igreja' },
            { value: 'Capela', label: 'Visitou a capela espontaneamente' },
            { value: 'Outros', label: 'Outro motivo' },
          ]}
        />

        {howMet === 'Membro' && (
          <Input
            label="Nome do membro que convidou (opcional)"
            placeholder="Ex: Irmão Silva..."
            autoCapitalize="words"
            value={invitedByName}
            onChange={e => setInvitedByName(e.target.value)}
            onBlur={() => {
              if (invitedByName.trim()) {
                setInvitedByName(formatBrazilianPersonName(invitedByName));
              }
            }}
          />
        )}

        {/* Sendo ensinado pelos missionários (Switch acessível min 44x44px) */}
        <div className="px-3 py-1 rounded-xl bg-surface-container-low/60 border border-outline-variant/30">
          <Switch
            checked={beingTaught}
            onCheckedChange={setBeingTaught}
            label="Recebendo lições dos missionários de tempo integral"
          />
        </div>

        {/* Observações breves */}
        <TextArea
          label="Observações ou necessidades iniciais (opcional)"
          rows={2}
          placeholder="Ex: Teve primeira conversa no domingo; mora com a família..."
          value={notes}
          onChange={e => setNotes(e.target.value)}
        />
      </div>
    </AppBottomSheet>
  );
}
