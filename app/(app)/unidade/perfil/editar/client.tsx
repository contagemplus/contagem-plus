"use client";

import { useAuth } from '@/components/auth-provider';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useState, useEffect, useMemo } from 'react';
import {
  BackButton,
  PageHeader,
  MaterialSymbol,
  Input,
  Select,
  PrimaryButton,
  SecondaryButton,
  IconButton,
  SectionCard,
  StatusChip,
  ConfirmDialog,
  RouteLoadingView,
  toast,
} from '@/components/design-system';
import { BrandIcon } from '@/components/BrandIcon';
import { db } from '@/lib/storage';
import { UnitProfile, Unit, UnitType, LeadershipPosition, Member, UnitGroup } from '@/lib/types';
import { cn, formatBrazilianPersonName } from '@/lib/utils';
import { detectPlatform, normalizeExternalUrl } from '@/lib/utils/platform-detector';
import { isMissionaryCoordinationOnlyUser } from '@/lib/services/account-permissions';
import {
  getLeadershipGroupName,
  getLeadershipPositionTitle,
  getSumoRoleDisplayTitle,
} from '@/lib/utils/unit-labels';
import { ensureMembrosDoSumoGroup } from '@/lib/services/callings';
import {
  MISSIONARY_COORDINATION_WEEKDAYS,
  normalizeMissionaryWeekday,
} from '@/lib/services/stake-management';
import {
  normalizarTelefoneBrasil,
  formatarMascaraTelefone,
  isFakeOrPlaceholderPhone,
  classifyBrazilPhone,
} from '@/lib/utils/phone';

// --- Reusable Sub-components ---

function PlatformPreview({ url }: { url?: string }) {
  if (!url || !url.trim()) return null;
  const platform = detectPlatform(url);
  if (!platform.isValidUrl) {
    return (
      <div className="flex items-center gap-1.5 text-xs font-medium text-error mt-1">
        <MaterialSymbol name="error_outline" size={16} />
        <span>Link inválido — informe um endereço completo (ex.: https://...)</span>
      </div>
    );
  }
  if (platform.iconType === 'brand' && platform.brandName) {
    return (
      <div className="flex items-center gap-1.5 text-xs font-medium text-on-surface-variant mt-1">
        <BrandIcon name={platform.brandName} size={16} color={platform.brandColor} />
        <span>{platform.name} detectado</span>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-1.5 text-xs font-medium text-primary mt-1">
      <MaterialSymbol name={platform.iconName || 'videocam'} size={16} />
      <span>{platform.name} detectado</span>
    </div>
  );
}

function normalizeInstagramUrl(raw?: string): string | null {
  if (!raw || !raw.trim()) return null;
  const trimmed = raw.trim();
  const candidate =
    /^https?:\/\//i.test(trimmed) || trimmed.includes('.')
      ? trimmed
      : `https://instagram.com/${trimmed.replace(/^@/, '')}`;
  return normalizeExternalUrl(candidate);
}

interface CallingEditorProps {
  position: LeadershipPosition;
  unitType: UnitType;
  onChange: (pos: LeadershipPosition) => void;
  allowDesignation?: boolean;
  unitMembers?: Member[];
  phoneError?: string;
}

function CallingEditor({
  position,
  unitType,
  onChange,
  allowDesignation,
  unitMembers = [],
  phoneError,
}: CallingEditorProps) {
  // Identifica o membro vinculado pelo memberId ou pelo nome
  const assignedMember = useMemo(() => {
    if (position.memberId) {
      const found = unitMembers.find(m => m.id === position.memberId);
      if (found) return found;
    }
    if (position.name && position.name.trim() && position.name.trim() !== 'Chamado em Aberto') {
      const found = unitMembers.find(m => m.fullName.toLowerCase().trim() === position.name!.toLowerCase().trim());
      if (found) return found;
    }
    return undefined;
  }, [position.memberId, position.name, unitMembers]);

  const isAssigned = Boolean(
    !position.isOpen &&
      ((position.name && position.name.trim() && position.name.trim() !== 'Chamado em Aberto') || position.memberId)
  );

  const memberDisplayName = assignedMember?.fullName || (isAssigned ? position.name : '');

  return (
    <div className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0">
      <div className="flex justify-between items-center gap-3">
        <h4 className="text-sm font-semibold text-primary uppercase tracking-wider">
          {getLeadershipPositionTitle(position.title, unitType)}
        </h4>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-0.5">
        {/* Visualização Somente-Leitura do Nome do Líder */}
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
            Pessoa designada
          </span>
          <div
            className={cn(
              'flex items-center gap-2.5 min-h-[44px] px-3.5 py-2 rounded-xl border select-none transition-colors',
              isAssigned && memberDisplayName
                ? 'bg-surface-container-low/60 border-outline-variant/60 text-on-surface'
                : 'bg-surface-container-low/30 border-dashed border-outline-variant/70 text-on-surface-variant'
            )}
          >
            <MaterialSymbol
              name={isAssigned && memberDisplayName ? 'person' : 'person_off'}
              size={18}
              className={isAssigned && memberDisplayName ? 'text-primary shrink-0' : 'text-on-surface-variant/70 shrink-0'}
            />
            {isAssigned && memberDisplayName ? (
              <span className="text-sm font-medium truncate">{memberDisplayName}</span>
            ) : (
              <span className="text-sm italic font-normal text-on-surface-variant">
                Chamado em aberto
              </span>
            )}
          </div>
        </div>

        {/* WhatsApp do Líder (Editável) */}
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor={`pos_phone_${position.id}`}
            className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant"
          >
            WhatsApp
          </label>
          <Input
            placeholder={isAssigned ? '(00) 00000-0000' : 'Disponível após designação'}
            value={position.phone ? formatarMascaraTelefone(position.phone) : ''}
            onChange={(e) => {
              const val = e.target.value;
              const formatted = formatarMascaraTelefone(val);
              onChange({
                ...position,
                phone: formatted,
                memberId: assignedMember?.id || position.memberId,
              });
            }}
            disabled={!isAssigned}
            type="tel"
            id={`pos_phone_${position.id}`}
            error={phoneError}
            iconLeft={<MaterialSymbol name="chat" size={18} className="text-on-surface-variant" />}
          />
        </div>
      </div>

      {allowDesignation && isAssigned && (
        <div className="w-full sm:w-1/2">
          <Select
            label="Designação"
            value={position.designation || ''}
            onChange={(e) => onChange({ ...position, designation: e.target.value })}
            id={`pos_designation_${position.id}`}
          >
            <option value="">Nenhuma</option>
            <option value="Obra Missionária">Obra Missionária</option>
            <option value="Templo e História da Família">Templo e História da Família</option>
          </Select>
        </div>
      )}
    </div>
  );
}

// --- Main Client Component ---

export function PerfilUnidadeEditarClient() {
  const { user } = useAuth();
  const router = useRouter();

  const [unit, setUnit] = useState<Unit | null>(null);
  const [profile, setProfile] = useState<UnitProfile | null>(null);
  const [unitMembers, setUnitMembers] = useState<Member[]>([]);
  const [unitGroups, setUnitGroups] = useState<UnitGroup[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [initialSnapshot, setInitialSnapshot] = useState<string>('');
  const isMissionaryOnly = isMissionaryCoordinationOnlyUser(user, user?.stakeId);

  useEffect(() => {
    if (user && user.role !== 'unidade') {
      router.replace('/');
    } else if (isMissionaryOnly) {
      router.replace('/unidade/perfil');
    }
  }, [user, router, isMissionaryOnly]);

  useEffect(() => {
    if (user && user.unitId && user.role === 'unidade' && !isMissionaryOnly) {
      const dbUnit = db.getUnit(user.unitId);
      const dbProfile = db.getUnitProfile(user.unitId);
      const dbMembers = db.getMembers(user.unitId);
      const dbGroups = db.getActiveGroupsForUnit(user.unitId);

      if (dbUnit) setUnit({ ...dbUnit });
      if (dbMembers) setUnitMembers(dbMembers);
      const clonedGroups = dbGroups.map(group => ({ ...group }));
      setUnitGroups(clonedGroups);

      if (dbProfile) {
        const p = JSON.parse(JSON.stringify(dbProfile)) as UnitProfile;

        // Migração segura de endereço legado para que edições parciais em Número/Bairro não sejam ocultadas
        if (!p.location) p.location = {};
        if (!p.location.street && p.location.addressLine1) {
          p.location.street = p.location.addressLine1;
        }
        if (!p.location.city && p.location.addressLine2) {
          p.location.city = p.location.addressLine2;
        }

        // Migrar 'Obra Missionária' para 'Conselho da Ala' se presente
        const oldMission = p.leadership.find(g => g.groupName === 'Obra Missionária');
        if (oldMission) {
          oldMission.groupName = 'Conselho da Ala';
        }

        const councilOrder = [
          'Líder da Missão da Ala',
          'Presidente da Sociedade de Socorro',
          'Presidente das Moças',
          'Presidente da Primária',
          'Presidente da Escola Dominical',
        ];

        const ensureGroup = (name: string, defaultPositions: string[]) => {
          let g = p.leadership.find(g => g.groupName === name);
          if (!g) {
            g = { id: `lg_${Date.now()}_${name.replace(/\s+/g, '')}`, groupName: name, positions: [] };
            p.leadership.push(g);
          }
          defaultPositions.forEach((posTitle, i) => {
            if (!g!.positions.find(pos => pos.title === posTitle)) {
              g!.positions.push({
                id: `pos_${g!.id}_${i}_${Date.now()}`,
                title: posTitle,
                name: '',
                isOpen: true,
              });
            }
          });
        };

        ensureGroup('Membros do Sumo', ['UNIDADE', 'QUÓRUM DE ÉLDERES']);
        ensureGroup('Bispado', ['Bispo', 'Primeiro Conselheiro', 'Segundo Conselheiro']);
        ensureGroup('Quórum de Élderes', ['Presidente', 'Primeiro Conselheiro', 'Segundo Conselheiro', 'Secretário']);
        ensureGroup('Conselho da Ala', councilOrder);
        p.leadership = ensureMembrosDoSumoGroup(p.leadership, user.unitId);

        const councilGroup = p.leadership.find(g => g.groupName === 'Conselho da Ala');
        if (councilGroup) {
          councilGroup.positions.sort((a, b) => {
            const idxA = councilOrder.indexOf(a.title);
            const idxB = councilOrder.indexOf(b.title);
            if (idxA !== -1 && idxB !== -1) return idxA - idxB;
            if (idxA !== -1) return -1;
            if (idxB !== -1) return 1;
            return 0;
          });
        }

        if (!p.leadership.find(g => g.groupName === 'Secretários' || g.groupName === 'Secretarias')) {
          p.leadership.push({ id: `lg_${Date.now()}_Secretarios`, groupName: 'Secretários', positions: [] });
        }

        const userAccounts = db.getUserAccounts();
        p.leadership.forEach(g => {
          g.positions.forEach(pos => {
            if (pos.phone && isFakeOrPlaceholderPhone(pos.phone)) {
              pos.phone = '';
            }

            let member = pos.memberId ? dbMembers?.find(m => m.id === pos.memberId) : undefined;
            if (!member && pos.name && pos.name.trim() && pos.name.trim() !== 'Chamado em Aberto') {
              member = dbMembers?.find(m => m.fullName.toLowerCase().trim() === pos.name!.toLowerCase().trim());
              if (member) {
                pos.memberId = member.id;
              }
            }

            if (member) {
              pos.name = member.fullName;
              if (member.phone && !isFakeOrPlaceholderPhone(member.phone)) {
                pos.phone = formatarMascaraTelefone(member.phone);
              }
            } else if (!pos.phone && pos.memberId) {
              const acc = userAccounts.find(
                a => a.memberId === pos.memberId && a.status !== 'inactive' && a.phone && !isFakeOrPlaceholderPhone(a.phone)
              );
              if (acc?.phone) {
                pos.phone = formatarMascaraTelefone(acc.phone);
              }
            }
          });
        });

        if (!p.socialLinks) p.socialLinks = {};
        if (!p.otherMeetings) p.otherMeetings = [];
        if (!p.missionaryCoordination) {
          p.missionaryCoordination = {};
        } else if (p.missionaryCoordination.dayOfWeek) {
          p.missionaryCoordination.dayOfWeek = normalizeMissionaryWeekday(p.missionaryCoordination.dayOfWeek);
        }

        setProfile(p);
        setInitialSnapshot(JSON.stringify({ profile: p, unitGroups: clonedGroups }));
      }
    }
  }, [user, isMissionaryOnly]);

  const isDirty = useMemo(() => {
    if (!profile || !initialSnapshot) return false;
    return JSON.stringify({ profile, unitGroups }) !== initialSnapshot;
  }, [profile, unitGroups, initialSnapshot]);

  if (!user || user.role !== 'unidade' || isMissionaryOnly || !profile || !unit) {
    return <RouteLoadingView title="Carregando editor do perfil..." variant="detail" />;
  }

  const scrollToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleCancelClick = () => {
    if (isDirty) {
      setConfirmCancelOpen(true);
    } else {
      router.push('/unidade/perfil');
    }
  };

  const handleSave = () => {
    const newErrors: Record<string, string> = {};
    if (!profile.sacramentMeeting.time?.trim()) {
      newErrors.sacramentTime = 'Horário é obrigatório';
    }

    const normalizedMapUrl = normalizeExternalUrl(profile.location.mapUrl);
    if (profile.location.mapUrl?.trim() && !normalizedMapUrl) {
      newErrors.mapUrl = 'URL inválida (use http:// ou https://)';
    }

    const normalizedSacramentUrl = normalizeExternalUrl(profile.sacramentMeeting.onlineUrl);
    if (profile.sacramentMeeting.onlineUrl?.trim() && !normalizedSacramentUrl) {
      newErrors.sacramentUrl = 'URL inválida (use http:// ou https://)';
    }

    const normalizedWhatsappGroupUrl = normalizeExternalUrl(profile.socialLinks?.whatsappGroup);
    if (profile.socialLinks?.whatsappGroup?.trim() && !normalizedWhatsappGroupUrl) {
      newErrors.whatsappGroupUrl = 'URL inválida (use http:// ou https://)';
    }

    const normalizedInstagramUrl = normalizeInstagramUrl(profile.socialLinks?.instagram);
    if (profile.socialLinks?.instagram?.trim() && !normalizedInstagramUrl) {
      newErrors.instagramUrl = 'URL ou @usuário inválido';
    }

    const normalizedCalendarUrl = normalizeExternalUrl(profile.socialLinks?.calendar);
    if (profile.socialLinks?.calendar?.trim() && !normalizedCalendarUrl) {
      newErrors.calendarUrl = 'URL inválida (use http:// ou https://)';
    }

    const normalizedMissionaryUrl = normalizeExternalUrl(profile.missionaryCoordination?.onlineUrl);
    if (profile.missionaryCoordination?.onlineUrl?.trim() && !normalizedMissionaryUrl) {
      newErrors.missionaryUrl = 'URL inválida (use http:// ou https://)';
    }

    profile.otherMeetings.forEach((m, i) => {
      if (!m.name?.trim()) newErrors[`meeting_${i}_name`] = 'Nome é obrigatório';
      if (m.onlineUrl?.trim() && !normalizeExternalUrl(m.onlineUrl)) {
        newErrors[`meeting_${i}_url`] = 'URL inválida (use http:// ou https://)';
      }
    });

    unitGroups.forEach((group) => {
      if (!group.name.trim()) newErrors[`group_${group.id}_name`] = 'Nome é obrigatório';
      if (!group.dayOfWeek.trim()) newErrors[`group_${group.id}_day`] = 'Dia é obrigatório';
      if (!group.time.trim()) newErrors[`group_${group.id}_time`] = 'Horário é obrigatório';
      if (group.onlineUrl?.trim() && !normalizeExternalUrl(group.onlineUrl)) {
        newErrors[`group_${group.id}_url`] = 'URL inválida (use http:// ou https://)';
      }
    });

    // Validar telefones preenchidos na liderança
    profile.leadership.forEach((group) => {
      const normGroup = group.groupName.trim().toLowerCase();
      if (normGroup === 'membros do sumo' || normGroup === 'membros do sumo conselho' || normGroup === 'sumo conselho') {
        return;
      }
      group.positions.forEach((pos) => {
        const isAssigned = Boolean(
          !pos.isOpen &&
            ((pos.name && pos.name.trim() && pos.name.trim() !== 'Chamado em Aberto') || pos.memberId)
        );
        if (isAssigned && pos.phone?.trim() && !isFakeOrPlaceholderPhone(pos.phone)) {
          if (classifyBrazilPhone(pos.phone) === 'invalid') {
            newErrors[`pos_phone_${pos.id}`] = 'Informe um telefone válido com DDD';
          }
        }
      });
    });

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      toast.error('Revise os campos destacados antes de salvar.');
      const firstErrorId = Object.keys(newErrors)[0];
      const el = document.getElementById(firstErrorId);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    setErrors({});
    setIsSaving(true);

    try {
      const updatedProfile = JSON.parse(JSON.stringify(profile)) as UnitProfile;

      // URLs normalizadas
      updatedProfile.location.mapUrl = normalizedMapUrl || undefined;
      updatedProfile.sacramentMeeting.onlineUrl = normalizedSacramentUrl || undefined;
      updatedProfile.socialLinks = {
        ...updatedProfile.socialLinks,
        whatsappGroup: normalizedWhatsappGroupUrl || undefined,
        instagram: normalizedInstagramUrl || undefined,
        calendar: normalizedCalendarUrl || undefined,
      };
      updatedProfile.otherMeetings = updatedProfile.otherMeetings.map((m) => ({
        ...m,
        name: m.name.trim(),
        dayOfWeek: m.dayOfWeek.trim(),
        time: m.time.trim(),
        location: m.location?.trim() || undefined,
        onlineUrl: normalizeExternalUrl(m.onlineUrl) || undefined,
        notes: m.notes?.trim() || undefined,
      }));

      updatedProfile.leadership.forEach(group => {
        if (group.groupName === 'Secretarias') {
          group.groupName = 'Secretários';
        }
        if (group.groupName === 'Obra Missionária') {
          group.groupName = 'Conselho da Ala';
        }
        group.positions.forEach(pos => {
          const isAssigned = Boolean(
            !pos.isOpen &&
              ((pos.name && pos.name.trim() && pos.name.trim() !== 'Chamado em Aberto') || pos.memberId)
          );

          if (!isAssigned) {
            pos.name = 'Chamado em Aberto';
            pos.isOpen = true;
            pos.phone = '';
            pos.memberId = undefined;
            pos.nameSnapshot = undefined;
            pos.phoneSnapshot = undefined;
            pos.designation = undefined;
          } else {
            pos.isOpen = false;
            let memberRecord = pos.memberId ? db.getMember(pos.memberId) : undefined;
            if (!memberRecord && pos.name) {
              const matched = unitMembers.find(m => m.fullName.toLowerCase().trim() === pos.name!.toLowerCase().trim());
              if (matched) {
                pos.memberId = matched.id;
                memberRecord = matched;
              }
            }

            if (memberRecord) {
              pos.name = formatBrazilianPersonName(memberRecord.fullName);
            } else if (pos.name) {
              pos.name = formatBrazilianPersonName(pos.name);
            }

            if (pos.phone && !isFakeOrPlaceholderPhone(pos.phone)) {
              pos.phone = normalizarTelefoneBrasil(pos.phone);
            } else {
              pos.phone = '';
            }

            const normGroupName = group.groupName.trim().toLowerCase();
            const isBispado =
              normGroupName === 'bispado' ||
              normGroupName === 'presidência do ramo' ||
              normGroupName === 'presidencia do ramo' ||
              normGroupName === 'presidência' ||
              normGroupName === 'presidencia';
            const isQuorum =
              normGroupName === 'quórum de élderes' ||
              normGroupName === 'quorum de elderes';
            const isCounselor = pos.title === 'Primeiro Conselheiro' || pos.title === 'Segundo Conselheiro';
            const canHaveDesignation = (isBispado || isQuorum) && isCounselor;

            if (!canHaveDesignation) {
              pos.designation = undefined;
            } else {
              pos.designation =
                pos.designation?.trim() && pos.designation.trim() !== 'Nenhuma'
                  ? pos.designation.trim()
                  : undefined;
            }
          }
        });
      });

      // Garante Membros do Sumo na liderança antes de persistir
      updatedProfile.leadership = ensureMembrosDoSumoGroup(updatedProfile.leadership, user.unitId);

      // Limpeza da Coordenação Missionária
      if (updatedProfile.missionaryCoordination) {
        const mc = updatedProfile.missionaryCoordination;
        const day = normalizeMissionaryWeekday(mc.dayOfWeek?.trim());
        const time = mc.time?.trim();
        const loc = mc.location?.trim();
        const url = normalizedMissionaryUrl || undefined;
        const notes = mc.notes?.trim();
        if (!day && !time && !loc && !url && !notes) {
          delete updatedProfile.missionaryCoordination;
        } else {
          updatedProfile.missionaryCoordination = {
            dayOfWeek: day || undefined,
            time: time || undefined,
            location: loc || undefined,
            onlineUrl: url,
            notes: notes || undefined,
          };
        }
      }

      // Preserva nome/tipo da unidade definidos pela Estaca e garante Reunião Sacramental aos domingos
      const storedProfile = db.getUnitProfile(user.unitId!);
      updatedProfile.unitType = storedProfile?.unitType || profile.unitType;
      updatedProfile.sacramentMeeting = {
        ...updatedProfile.sacramentMeeting,
        dayOfWeek: 'Domingo',
      };
      updatedProfile.parentUnitName = updatedProfile.parentUnitName || 'Estaca Contagem';
      updatedProfile.updatedAt = new Date().toISOString();

      db.saveUnitProfile(updatedProfile, {
        preserveCallingAssignments: true,
        allowClearMemberPhone: true,
      });

      unitGroups.forEach(group => {
        db.updateGroupForUnit(group.id, user.unitId!, {
          name: group.name.trim(),
          dayOfWeek: group.dayOfWeek.trim(),
          time: group.time.trim(),
          location: group.location.trim(),
          onlineUrl: normalizeExternalUrl(group.onlineUrl) || undefined,
        });
      });

      toast.success('Perfil da unidade atualizado com sucesso');
      router.push('/unidade/perfil');
    } catch (e) {
      console.error(e);
      toast.error('Erro ao salvar alterações');
      setIsSaving(false);
    }
  };

  const updateProfile = (updater: (p: UnitProfile) => void) => {
    const p = JSON.parse(JSON.stringify(profile)) as UnitProfile;
    updater(p);
    setProfile(p);
  };

  const updateUnitGroup = (groupId: string, updates: Partial<UnitGroup>) => {
    setUnitGroups(groups => groups.map(group => (group.id === groupId ? { ...group, ...updates } : group)));
  };

  const updateGroup = (groupName: string, positions: LeadershipPosition[]) => {
    updateProfile(p => {
      const group = p.leadership.find(
        g => g.groupName === groupName || (groupName === 'Conselho da Ala' && g.groupName === 'Obra Missionária')
      );
      if (group) {
        group.positions = positions;
      }
    });
  };

  const clearErrorKey = (key: string) => {
    if (errors[key]) {
      setErrors(prev => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const renderLeadershipGroup = (groupName: string) => {
    const group = profile.leadership.find(
      g => g.groupName === groupName || (groupName === 'Conselho da Ala' && g.groupName === 'Obra Missionária')
    );
    if (!group || group.positions.length === 0) return null;

    const normGroupName = group.groupName.trim().toLowerCase();
    const isBispado =
      normGroupName === 'bispado' ||
      normGroupName === 'presidência do ramo' ||
      normGroupName === 'presidencia do ramo' ||
      normGroupName === 'presidência' ||
      normGroupName === 'presidencia';
    const isQuorum = normGroupName === 'quórum de élderes' || normGroupName === 'quorum de elderes';

    return (
      <SectionCard
        title={getLeadershipGroupName(group.groupName, profile.unitType)}
        className="flex flex-col overflow-visible"
      >
        <div className="flex flex-col divide-y divide-outline-variant/30">
          {group.positions.map(pos => {
            const isCounselor = pos.title === 'Primeiro Conselheiro' || pos.title === 'Segundo Conselheiro';
            const allowDesignation = (isBispado || isQuorum) && isCounselor;
            return (
              <CallingEditor
                key={pos.id}
                position={pos}
                unitType={profile.unitType}
                allowDesignation={allowDesignation}
                unitMembers={unitMembers}
                phoneError={errors[`pos_phone_${pos.id}`]}
                onChange={(newPos) => {
                  clearErrorKey(`pos_phone_${pos.id}`);
                  const newPositions = group.positions.map(p => (p.id === newPos.id ? newPos : p));
                  updateGroup(group.groupName, newPositions);
                }}
              />
            );
          })}
        </div>
      </SectionCard>
    );
  };

  const sumoGroup = profile.leadership.find(g => g.groupName === 'Membros do Sumo');
  const secretariosGroup = profile.leadership.find(
    g => g.groupName === 'Secretários' || g.groupName === 'Secretarias'
  );

  return (
    <div className="w-full max-w-4xl mx-auto flex flex-col min-h-full gap-5">
      <div className="flex items-center gap-2">
        <BackButton onClick={handleCancelClick} label="Voltar para o perfil da unidade" />
        <PageHeader title="Editar Perfil" className="flex-1" />
      </div>

      {/* Atalhos rápidos por seção (mobile-friendly) */}
      <nav aria-label="Seções do formulário" className="flex flex-wrap gap-2">
        {[
          { id: 'sec-unidade', label: 'Unidade e Endereço', icon: 'location_on' },
          { id: 'sec-reunioes', label: 'Reuniões', icon: 'event' },
          { id: 'sec-lideranca', label: 'Liderança e WhatsApp', icon: 'groups' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => scrollToSection(item.id)}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-full text-xs sm:text-sm font-medium bg-surface-container hover:bg-surface-container-high text-on-surface border border-outline-variant/40 transition-colors"
          >
            <MaterialSymbol name={item.icon} size={18} className="text-primary" />
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      <div className="flex flex-col gap-6">
        {/* Informações da unidade */}
        <div id="sec-unidade" className="scroll-mt-4">
          <SectionCard title="Informações da unidade">
            <div className="flex flex-col gap-5">
              {/* Identificação (somente leitura — alteração exclusiva da Estaca) */}
              <div className="flex flex-col gap-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <span className="text-sm font-medium text-on-surface">
                      Nome da Unidade
                    </span>
                    <div
                      id="unitName"
                      className="flex items-center justify-between gap-2 min-h-[44px] px-3.5 py-2 rounded-xl border border-outline-variant/60 bg-surface-container-low/60 text-on-surface select-none"
                    >
                      <span className="text-sm font-semibold truncate">{unit.name}</span>
                      <MaterialSymbol
                        name="lock"
                        size={16}
                        className="text-on-surface-variant shrink-0"
                      />
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <span className="text-sm font-medium text-on-surface">
                      Tipo
                    </span>
                    <div
                      id="unitType"
                      className="flex items-center justify-between gap-2 min-h-[44px] px-3.5 py-2 rounded-xl border border-outline-variant/60 bg-surface-container-low/60 text-on-surface select-none"
                    >
                      <span className="text-sm font-semibold">
                        {profile.unitType === 'ramo'
                          ? 'Ramo'
                          : profile.unitType === 'grupo'
                            ? 'Grupo (perfil legado)'
                            : 'Ala'}
                      </span>
                      <MaterialSymbol
                        name="lock"
                        size={16}
                        className="text-on-surface-variant shrink-0"
                      />
                    </div>
                  </div>
                </div>

                <p className="text-xs text-on-surface-variant flex items-center gap-1.5">
                  <MaterialSymbol name="info" size={15} className="text-primary shrink-0" />
                  <span>
                    Nome e tipo da unidade são editados exclusivamente pela Estaca em Gestão › Unidades.
                  </span>
                </p>
              </div>

              <div className="h-px bg-outline-variant/30" />

              {/* Endereço */}
              <div className="flex flex-col gap-4">
                <h4 className="text-xs font-semibold text-on-surface-variant uppercase tracking-wider">Endereço</h4>

                <Input
                  label="Rua / Logradouro"
                  placeholder="Ex: Rua São Bento"
                  value={profile.location.street || ''}
                  onChange={e => updateProfile(p => { p.location.street = e.target.value; })}
                />
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <Input
                    label="Número"
                    value={profile.location.number || ''}
                    onChange={e => updateProfile(p => { p.location.number = e.target.value; })}
                  />
                  <div className="sm:col-span-2">
                    <Input
                      label="Bairro"
                      value={profile.location.neighborhood || ''}
                      onChange={e => updateProfile(p => { p.location.neighborhood = e.target.value; })}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                  <div className="sm:col-span-2">
                    <Input
                      label="Cidade"
                      value={profile.location.city || ''}
                      onChange={e => updateProfile(p => { p.location.city = e.target.value; })}
                    />
                  </div>
                  <Input
                    label="UF"
                    placeholder="Ex: MG"
                    value={profile.location.state || ''}
                    onChange={e => updateProfile(p => { p.location.state = e.target.value; })}
                  />
                  <Input
                    label="CEP"
                    value={profile.location.zipCode || ''}
                    onChange={e => updateProfile(p => { p.location.zipCode = e.target.value; })}
                  />
                </div>
                <Input
                  label="Complemento (Opcional)"
                  value={profile.location.complement || ''}
                  onChange={e => updateProfile(p => { p.location.complement = e.target.value; })}
                />
              </div>

              <div className="h-px bg-outline-variant/30" />

              {/* Links e Redes */}
              <div className="flex flex-col gap-4">
                <h4 className="text-xs font-semibold text-on-surface-variant uppercase tracking-wider">Links e Redes</h4>

                <Input
                  label="Link do Mapa (Google Maps, etc)"
                  type="url"
                  placeholder="https://..."
                  value={profile.location.mapUrl || ''}
                  onChange={e => {
                    clearErrorKey('mapUrl');
                    updateProfile(p => { p.location.mapUrl = e.target.value; });
                  }}
                  error={errors.mapUrl}
                  id="mapUrl"
                />

                <Input
                  label="Grupo de WhatsApp (URL)"
                  type="url"
                  placeholder="https://chat.whatsapp.com/..."
                  value={profile.socialLinks?.whatsappGroup || ''}
                  onChange={e => {
                    clearErrorKey('whatsappGroupUrl');
                    updateProfile(p => { p.socialLinks!.whatsappGroup = e.target.value; });
                  }}
                  error={errors.whatsappGroupUrl}
                  id="whatsappGroupUrl"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="Instagram (URL ou @usuário)"
                    type="text"
                    placeholder="https://instagram.com/..."
                    value={profile.socialLinks?.instagram || ''}
                    onChange={e => {
                      clearErrorKey('instagramUrl');
                      updateProfile(p => { p.socialLinks!.instagram = e.target.value; });
                    }}
                    error={errors.instagramUrl}
                    id="instagramUrl"
                  />
                  <Input
                    label="Calendário (URL)"
                    type="url"
                    placeholder="https://..."
                    value={profile.socialLinks?.calendar || ''}
                    onChange={e => {
                      clearErrorKey('calendarUrl');
                      updateProfile(p => { p.socialLinks!.calendar = e.target.value; });
                    }}
                    error={errors.calendarUrl}
                    id="calendarUrl"
                  />
                </div>
              </div>
            </div>
          </SectionCard>
        </div>

        {/* Reunião Sacramental */}
        <div id="sec-reunioes" className="scroll-mt-4 flex flex-col gap-6">
          <SectionCard title="Reunião Sacramental">
            <div className="flex flex-col gap-4">
              <div className="w-full sm:w-1/2">
                <Input
                  label="Horário"
                  type="time"
                  value={profile.sacramentMeeting.time}
                  onChange={e => {
                    clearErrorKey('sacramentTime');
                    updateProfile(p => { p.sacramentMeeting.time = e.target.value; });
                  }}
                  placeholder="Ex: 09:00"
                  helperText="Realizada aos domingos"
                  error={errors.sacramentTime}
                  id="sacramentTime"
                />
              </div>

              <Input
                label="Local (Opcional)"
                value={profile.sacramentMeeting.location || ''}
                onChange={e => updateProfile(p => { p.sacramentMeeting.location = e.target.value; })}
                placeholder="Ex: Capela Principal"
              />

              <div className="flex flex-col gap-1.5">
                <Input
                  label="Link Online (Opcional)"
                  type="url"
                  value={profile.sacramentMeeting.onlineUrl || ''}
                  onChange={e => {
                    clearErrorKey('sacramentUrl');
                    updateProfile(p => { p.sacramentMeeting.onlineUrl = e.target.value; });
                  }}
                  placeholder="https://..."
                  error={errors.sacramentUrl}
                  id="sacramentUrl"
                />
                <PlatformPreview url={profile.sacramentMeeting.onlineUrl} />
              </div>
            </div>
          </SectionCard>

          {unitGroups.length > 0 && (
            <SectionCard title="Grupos vinculados">
              <div className="flex flex-col gap-6">
                {unitGroups.map((group, index) => (
                  <div
                    key={group.id}
                    className="flex flex-col gap-4 pb-6 border-b border-outline-variant/30 last:border-0 last:pb-0"
                  >
                    <div className="flex items-center gap-2">
                      <span className="w-8 h-8 rounded-full bg-primary-container text-primary flex items-center justify-center shrink-0">
                        <MaterialSymbol name="groups" size={18} />
                      </span>
                      <h4 className="font-semibold text-on-surface">
                        {group.name || `Grupo ${index + 1}`}
                      </h4>
                    </div>

                    <Input
                      id={`group_${group.id}_name`}
                      label="Nome do grupo"
                      value={group.name}
                      onChange={(event) => {
                        clearErrorKey(`group_${group.id}_name`);
                        updateUnitGroup(group.id, { name: event.target.value });
                      }}
                      error={errors[`group_${group.id}_name`]}
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <Input
                        id={`group_${group.id}_day`}
                        label="Dia da reunião"
                        value={group.dayOfWeek}
                        onChange={(event) => {
                          clearErrorKey(`group_${group.id}_day`);
                          updateUnitGroup(group.id, { dayOfWeek: event.target.value });
                        }}
                        error={errors[`group_${group.id}_day`]}
                        placeholder="Ex: Domingo"
                      />
                      <Input
                        id={`group_${group.id}_time`}
                        label="Horário"
                        type="time"
                        value={group.time}
                        onChange={(event) => {
                          clearErrorKey(`group_${group.id}_time`);
                          updateUnitGroup(group.id, { time: event.target.value });
                        }}
                        error={errors[`group_${group.id}_time`]}
                      />
                    </div>

                    <Input
                      label="Localização"
                      value={group.location}
                      onChange={(event) => updateUnitGroup(group.id, { location: event.target.value })}
                      placeholder="Endereço ou descrição do local"
                    />

                    <div className="flex flex-col gap-1.5">
                      <Input
                        id={`group_${group.id}_url`}
                        label="Link Online (Opcional)"
                        type="url"
                        value={group.onlineUrl || ''}
                        onChange={(event) => {
                          clearErrorKey(`group_${group.id}_url`);
                          updateUnitGroup(group.id, { onlineUrl: event.target.value });
                        }}
                        placeholder="https://..."
                        error={errors[`group_${group.id}_url`]}
                      />
                      <PlatformPreview url={group.onlineUrl} />
                    </div>
                  </div>
                ))}
                <p className="text-xs text-on-surface-variant">
                  A criação, o encerramento e a reativação de grupos são administrados pela liderança da estaca.
                </p>
              </div>
            </SectionCard>
          )}

          {/* Coordenação Missionária */}
          <SectionCard title="Coordenação Missionária">
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Select
                  label="Dia (Opcional)"
                  value={profile.missionaryCoordination?.dayOfWeek || ''}
                  onChange={e =>
                    updateProfile(p => {
                      if (!p.missionaryCoordination) p.missionaryCoordination = {};
                      p.missionaryCoordination.dayOfWeek = e.target.value;
                    })
                  }
                  id="missionaryDay"
                >
                  <option value="">Não definido</option>
                  {MISSIONARY_COORDINATION_WEEKDAYS.map(day => (
                    <option key={day} value={day}>
                      {day}
                    </option>
                  ))}
                </Select>
                <Input
                  label="Horário (Opcional)"
                  type="time"
                  value={profile.missionaryCoordination?.time || ''}
                  onChange={e =>
                    updateProfile(p => {
                      if (!p.missionaryCoordination) p.missionaryCoordination = {};
                      p.missionaryCoordination.time = e.target.value;
                    })
                  }
                  id="missionaryTime"
                />
              </div>

              <Input
                label="Local (Opcional)"
                value={profile.missionaryCoordination?.location || ''}
                onChange={e =>
                  updateProfile(p => {
                    if (!p.missionaryCoordination) p.missionaryCoordination = {};
                    p.missionaryCoordination.location = e.target.value;
                  })
                }
                placeholder="Ex: Sala do Bispado"
              />

              <div className="flex flex-col gap-1.5">
                <Input
                  label="Link Online (Opcional)"
                  type="url"
                  value={profile.missionaryCoordination?.onlineUrl || ''}
                  onChange={e => {
                    clearErrorKey('missionaryUrl');
                    updateProfile(p => {
                      if (!p.missionaryCoordination) p.missionaryCoordination = {};
                      p.missionaryCoordination.onlineUrl = e.target.value;
                    });
                  }}
                  placeholder="https://..."
                  error={errors.missionaryUrl}
                  id="missionaryUrl"
                />
                <PlatformPreview url={profile.missionaryCoordination?.onlineUrl} />
              </div>
            </div>
          </SectionCard>

          {/* Outras reuniões */}
          <SectionCard title="Outras reuniões">
            <div className="flex flex-col gap-5">
              {profile.otherMeetings.map((meeting, i) => (
                <div
                  key={meeting.id}
                  className="flex flex-col gap-4 pb-5 border-b border-outline-variant/30 last:border-0 last:pb-0"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                      Reunião {i + 1}
                    </span>
                    <IconButton
                      icon="delete"
                      variant="ghost"
                      onClick={() => updateProfile(p => { p.otherMeetings.splice(i, 1); })}
                      className="text-error shrink-0 min-w-[44px] min-h-[44px]"
                      title="Remover Reunião"
                      aria-label={`Remover reunião ${meeting.name || i + 1}`}
                    />
                  </div>
                  <Input
                    label="Nome da reunião"
                    value={meeting.name}
                    onChange={e => {
                      clearErrorKey(`meeting_${i}_name`);
                      updateProfile(p => { p.otherMeetings[i].name = e.target.value; });
                    }}
                    placeholder="Ex: Escola Dominical"
                    error={errors[`meeting_${i}_name`]}
                    id={`meeting_${i}_name`}
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input
                      label="Dia"
                      value={meeting.dayOfWeek}
                      onChange={e => updateProfile(p => { p.otherMeetings[i].dayOfWeek = e.target.value; })}
                      placeholder="Ex: Domingo"
                    />
                    <Input
                      label="Horário"
                      type="time"
                      value={meeting.time}
                      onChange={e => updateProfile(p => { p.otherMeetings[i].time = e.target.value; })}
                    />
                  </div>
                  <Input
                    label="Local (Opcional)"
                    value={meeting.location || ''}
                    onChange={e => updateProfile(p => { p.otherMeetings[i].location = e.target.value; })}
                    placeholder="Ex: Sala 2"
                  />
                  <div className="flex flex-col gap-1.5">
                    <Input
                      label="Link Online (Opcional)"
                      type="url"
                      value={meeting.onlineUrl || ''}
                      onChange={e => {
                        clearErrorKey(`meeting_${i}_url`);
                        updateProfile(p => { p.otherMeetings[i].onlineUrl = e.target.value; });
                      }}
                      placeholder="https://..."
                      error={errors[`meeting_${i}_url`]}
                      id={`meeting_${i}_url`}
                    />
                    <PlatformPreview url={meeting.onlineUrl} />
                  </div>
                  <Input
                    label="Observação (Opcional)"
                    value={meeting.notes || ''}
                    onChange={e => updateProfile(p => { p.otherMeetings[i].notes = e.target.value; })}
                  />
                </div>
              ))}
              <SecondaryButton
                iconLeft="add"
                onClick={() =>
                  updateProfile(p => {
                    p.otherMeetings.push({ id: `m_${Date.now()}`, name: '', dayOfWeek: '', time: '' });
                  })
                }
                className="self-start"
              >
                Adicionar reunião
              </SecondaryButton>
            </div>
          </SectionCard>
        </div>

        {/* Liderança */}
        <div id="sec-lideranca" className="scroll-mt-4 flex flex-col gap-5">
          {/* Banner de autoridade da área de Chamados */}
          <div className="rounded-2xl border border-info-border/60 bg-info-container/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="w-9 h-9 rounded-full bg-info-container text-on-info-container flex items-center justify-center shrink-0">
                <MaterialSymbol name="badge" size={20} />
              </span>
              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-on-surface">
                  Nomes e posições são definidos na área de Chamados
                </p>
                <p className="text-xs text-on-surface-variant">
                  Aqui você pode atualizar o WhatsApp dos líderes (sincronizado com Membros e Contas) e as designações dos conselheiros.
                </p>
              </div>
            </div>
            <Link
              href="/unidade/membros/chamados"
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-full bg-surface text-primary border border-outline-variant/60 hover:bg-surface-container-low text-xs sm:text-sm font-semibold transition-colors shrink-0"
            >
              <span>Gerenciar em Chamados</span>
              <MaterialSymbol name="arrow_forward" size={16} />
            </Link>
          </div>

          {/* Membros do Sumo (somente leitura, sincronizado com a Estaca) */}
          {sumoGroup && sumoGroup.positions.length > 0 && (
            <SectionCard
              title="Membros do Sumo"
              description="Sincronizado automaticamente com a designação definida pela Estaca."
              headerAction={<StatusChip label="Sincronizado com a Estaca" variant="info" />}
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {sumoGroup.positions.map((pos) => {
                  const isAssigned = Boolean(
                    !pos.isOpen && pos.name?.trim() && pos.name.trim() !== 'Chamado em Aberto'
                  );
                  return (
                    <div
                      key={pos.id}
                      className="p-3.5 rounded-xl border border-outline-variant/50 bg-surface-container-low/50 space-y-1.5"
                    >
                      <span className="text-xs font-semibold text-primary uppercase tracking-wider block">
                        {getSumoRoleDisplayTitle(pos.title)}
                      </span>
                      {isAssigned ? (
                        <>
                          <p className="text-sm font-semibold text-on-surface">{pos.name}</p>
                          {pos.phone && !isFakeOrPlaceholderPhone(pos.phone) && (
                            <p className="text-xs text-on-surface-variant">
                              WhatsApp: {formatarMascaraTelefone(pos.phone)}
                            </p>
                          )}
                        </>
                      ) : (
                        <StatusChip label="Chamado em Aberto" variant="neutral" />
                      )}
                    </div>
                  );
                })}
              </div>
            </SectionCard>
          )}

          {renderLeadershipGroup('Bispado')}

          <SectionCard
            title={getLeadershipGroupName('Secretários', profile.unitType)}
            className="flex flex-col overflow-visible"
          >
            {secretariosGroup && secretariosGroup.positions.length > 0 ? (
              <div className="flex flex-col divide-y divide-outline-variant/30">
                {secretariosGroup.positions.map(pos => (
                  <CallingEditor
                    key={pos.id}
                    position={pos}
                    unitType={profile.unitType}
                    unitMembers={unitMembers}
                    phoneError={errors[`pos_phone_${pos.id}`]}
                    onChange={(newPos) => {
                      clearErrorKey(`pos_phone_${pos.id}`);
                      updateProfile(p => {
                        const g = p.leadership.find(
                          gr => gr.groupName === 'Secretários' || gr.groupName === 'Secretarias'
                        );
                        if (g) g.positions = g.positions.map(item => (item.id === newPos.id ? newPos : item));
                      });
                    }}
                  />
                ))}
              </div>
            ) : (
              <p className="text-xs text-on-surface-variant italic py-1">
                Nenhum secretário designado. Chamados de secretários são definidos na página de Chamados.
              </p>
            )}
          </SectionCard>

          {renderLeadershipGroup('Quórum de Élderes')}
          {renderLeadershipGroup('Conselho da Ala')}
        </div>

        <div className="flex flex-row items-center justify-center gap-3 sm:gap-4 pt-6 border-t border-outline-variant/40 mt-2 pb-8 w-full">
          <SecondaryButton
            onClick={handleCancelClick}
            className="flex-1 sm:flex-initial sm:w-44 justify-center"
          >
            Cancelar
          </SecondaryButton>
          <PrimaryButton
            onClick={handleSave}
            disabled={isSaving}
            className="flex-1 sm:flex-initial sm:w-44 justify-center"
          >
            {isSaving ? 'Salvando...' : 'Salvar alterações'}
          </PrimaryButton>
        </div>
      </div>

      <ConfirmDialog
        isOpen={confirmCancelOpen}
        title="Descartar alterações?"
        description="Existem alterações não salvas no perfil da unidade. Se sair agora, essas mudanças serão perdidas."
        confirmText="Descartar e sair"
        cancelText="Continuar editando"
        isDestructive
        onConfirm={() => {
          setConfirmCancelOpen(false);
          router.push('/unidade/perfil');
        }}
        onCancel={() => setConfirmCancelOpen(false)}
      />
    </div>
  );
}
