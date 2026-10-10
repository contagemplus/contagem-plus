"use client";

import { useAuth } from '@/components/auth-provider';
import { useRouter } from 'next/navigation';
import { useState, useEffect, useRef, useMemo } from 'react';
import { 
  PageHeader, 
  MaterialSymbol, 
  Input, 
  Select, 
  Switch, 
  PrimaryButton, 
  SecondaryButton, 
  IconButton, 
  SectionCard,
  toast
} from '@/components/design-system';
import { BrandIcon } from '@/components/BrandIcon';
import { db } from '@/lib/storage';
import { UnitProfile, Unit, UnitType, LeadershipGroup, LeadershipPosition, UnitMeeting, Member, UnitGroup } from '@/lib/types';
import { cn } from '@/lib/utils';
import { detectPlatform } from '@/lib/utils/platform-detector';
import { getLeadershipGroupName, getLeadershipPositionTitle } from '@/lib/utils/unit-labels';
import { ensureMembrosDoSumoGroup } from '@/lib/services/callings';
import { 
  normalizarTelefoneBrasil, 
  formatarTelefoneBrasil, 
  formatarMascaraTelefone, 
  isFakeOrPlaceholderPhone 
} from '@/lib/utils/phone';
import { searchMembers } from '@/lib/utils/member-search';

// --- Reusable Sub-components ---

function PlatformPreview({ url }: { url?: string }) {
  if (!url) return null;
  const platform = detectPlatform(url);
  if (platform.iconType === 'material') {
    return (
      <div className="flex items-center gap-1.5 text-xs font-medium text-primary mt-1">
        <MaterialSymbol name={platform.iconName || 'link'} size={16} />
        <span>[{platform.name}] Link detectado</span>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-1.5 text-xs font-medium mt-1">
      <BrandIcon name={platform.iconName as any || 'zoom'} size={16} />
      <span>{platform.name} detectado</span>
    </div>
  );
}

interface CallingEditorProps {
  position: LeadershipPosition;
  unitType: UnitType;
  onChange: (pos: LeadershipPosition) => void;
  onRemove?: () => void;
  showTitleInput?: boolean;
  allowDesignation?: boolean;
  errors: Record<string, string>;
  unitMembers?: Member[];
}

function CallingEditor({ position, unitType, onChange, onRemove, showTitleInput, allowDesignation, errors, unitMembers = [] }: CallingEditorProps) {
  const nameError = errors[`pos_name_${position.id}`];
  const [showSuggestions, setShowSuggestions] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Suggestions derived from query (from the 1st character typed)
  const suggestions = useMemo(() => {
    if (!position.name || !position.name.trim()) return [];
    return searchMembers(unitMembers, position.name, 5);
  }, [unitMembers, position.name]);

  // Close suggestions when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setShowSuggestions(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const handleSelectMember = (member: Member) => {
    const formattedPhone = member.phone ? formatarMascaraTelefone(member.phone) : '';
    onChange({
      ...position,
      name: member.fullName,
      phone: formattedPhone,
      memberId: member.id,
      nameSnapshot: member.fullName,
      phoneSnapshot: member.phone || '',
    });
    setShowSuggestions(false);
  };

  const hasSuggestions = showSuggestions && suggestions.length > 0;

  return (
    <div className={cn("flex flex-col gap-3.5 py-4 first:pt-0 last:pb-0", hasSuggestions && "relative z-30")}>
      <div className="flex justify-between items-center gap-3">
        {showTitleInput ? (
          <div className="w-full sm:w-auto flex-1 max-w-md">
            <Select
              value={position.title}
              onChange={(e) => onChange({ ...position, title: e.target.value })}
            >
              <option value="Secretário da Ala">{getLeadershipPositionTitle("Secretário da Ala", unitType)}</option>
              <option value="Secretário Adjunto da Ala">{getLeadershipPositionTitle("Secretário Adjunto da Ala", unitType)}</option>
              <option value="Secretário Adjunto da Ala — Registros de Membros">{getLeadershipPositionTitle("Secretário Adjunto da Ala — Registros de Membros", unitType)}</option>
              <option value="Secretário Adjunto da Ala — Finanças">{getLeadershipPositionTitle("Secretário Adjunto da Ala — Finanças", unitType)}</option>
              <option value="Secretário Executivo da Ala">{getLeadershipPositionTitle("Secretário Executivo da Ala", unitType)}</option>
              <option value="Secretário Executivo Adjunto da Ala">{getLeadershipPositionTitle("Secretário Executivo Adjunto da Ala", unitType)}</option>
            </Select>
          </div>
        ) : (
          <h4 className="text-sm font-semibold text-primary uppercase tracking-wider">{getLeadershipPositionTitle(position.title, unitType)}</h4>
        )}
        {onRemove && (
          <IconButton 
            icon="delete" 
            variant="ghost" 
            onClick={onRemove} 
            title="Remover" 
            aria-label="Remover chamado"
            className="text-error shrink-0"
          />
        )}
      </div>

      <div className="flex items-center justify-between gap-4 bg-surface-container-low/70 hover:bg-surface-container-low px-3.5 py-2.5 rounded-xl border border-outline-variant/40 transition-colors">
        <label htmlFor={`open-${position.id}`} className="text-sm text-on-surface font-medium cursor-pointer select-none whitespace-nowrap">
          Chamado em aberto
        </label>
        <div className="shrink-0 flex items-center">
          <Switch 
            id={`open-${position.id}`}
            checked={!!position.isOpen}
            onChange={(e) => {
              const isOpen = e.target.checked;
              onChange({ 
                ...position, 
                isOpen,
                name: isOpen ? '' : (position.name === 'Chamado em Aberto' ? '' : position.name),
                phone: isOpen ? '' : (position.phone || ''),
                designation: isOpen ? '' : (position.designation || '')
              });
            }}
          />
        </div>
      </div>

      {!position.isOpen && (
        <div className="flex flex-col gap-3 pt-0.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div ref={containerRef} className={cn("relative", hasSuggestions && "z-40")}>
              <Input
                placeholder="Nome (obrigatório)"
                value={position.name || ''}
                onChange={(e) => {
                  const val = e.target.value;
                  onChange({ 
                    ...position, 
                    name: val,
                    memberId: val === position.nameSnapshot ? position.memberId : undefined
                  });
                  setShowSuggestions(true);
                }}
                onFocus={() => {
                  if (position.name && position.name.trim().length > 0) {
                    setShowSuggestions(true);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setShowSuggestions(false);
                  }
                }}
                error={nameError}
                id={`pos_name_${position.id}`}
                autoComplete="off"
              />
              {hasSuggestions && (
                <div 
                  className="absolute z-50 left-0 right-0 top-full mt-1.5 bg-surface bg-white border border-outline-variant rounded-xl shadow-floating overflow-hidden max-h-60 overflow-y-auto divide-y divide-surface-container"
                  role="listbox"
                >
                  {suggestions.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      role="option"
                      aria-selected={position.memberId === m.id}
                      className="w-full text-left px-3.5 py-2.5 text-sm font-medium text-on-surface hover:bg-surface-container-low transition-colors focus:bg-surface-container-low focus:outline-none cursor-pointer"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        handleSelectMember(m);
                      }}
                      onClick={() => {
                        handleSelectMember(m);
                      }}
                    >
                      {m.fullName}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <Input
              placeholder="WhatsApp (opcional)"
              value={position.phone ? formatarMascaraTelefone(position.phone) : ''}
              onChange={(e) => {
                const val = e.target.value;
                const formatted = formatarMascaraTelefone(val);
                onChange({ ...position, phone: formatted });
              }}
              type="tel"
              id={`pos_phone_${position.id}`}
            />
          </div>

          {allowDesignation && (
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

  useEffect(() => {
    if (user && user.role !== 'unidade') {
      router.replace('/');
    }
  }, [user, router]);

  useEffect(() => {
    if (user && user.unitId && user.role === 'unidade') {
      const dbUnit = db.getUnit(user.unitId);
      const dbProfile = db.getUnitProfile(user.unitId);
      const dbMembers = db.getMembers(user.unitId);
      const dbGroups = db.getActiveGroupsForUnit(user.unitId);
      
      if (dbUnit) setUnit({ ...dbUnit });
      if (dbMembers) setUnitMembers(dbMembers);
      setUnitGroups(dbGroups.map(group => ({ ...group })));
      if (dbProfile) {
        // Ensure basic groups exist
        const p = JSON.parse(JSON.stringify(dbProfile)) as UnitProfile;
        
        // Migrate 'Obra Missionária' to 'Conselho da Ala' if present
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
                isOpen: true
              });
            }
          });
        };

        ensureGroup('Membros do Sumo', ['UNIDADE', 'QUÓRUM DE ÉLDERES']);
        ensureGroup('Bispado', ['Bispo', 'Primeiro Conselheiro', 'Segundo Conselheiro']);
        ensureGroup('Quórum de Élderes', ['Presidente', 'Primeiro Conselheiro', 'Segundo Conselheiro', 'Secretário']);
        ensureGroup('Conselho da Ala', councilOrder);
        p.leadership = ensureMembrosDoSumoGroup(p.leadership, user.unitId);

        // Guarantee exact order for Conselho da Ala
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

        // Clean any placeholder or fake phones from initial data
        p.leadership.forEach(g => {
          g.positions.forEach(pos => {
            if (pos.phone && isFakeOrPlaceholderPhone(pos.phone)) {
              pos.phone = '';
            }
          });
        });

        if (!p.socialLinks) p.socialLinks = {};
        if (!p.otherMeetings) p.otherMeetings = [];
        if (!p.missionaryCoordination) p.missionaryCoordination = {};
        
        setProfile(p);
      }
    }
  }, [user]);

  if (!user || user.role !== 'unidade' || !profile || !unit) {
    return (
      <div className="flex h-full items-center justify-center p-4">
        <p className="text-on-surface-variant">Carregando...</p>
      </div>
    );
  }

  const handleSave = () => {
    const newErrors: Record<string, string> = {};
    if (!unit.name.trim()) newErrors.unitName = "Nome da unidade é obrigatório";
    if (!profile.unitType) newErrors.unitType = "Tipo é obrigatório";
    if (!profile.sacramentMeeting.dayOfWeek) newErrors.sacramentDay = "Dia é obrigatório";
    if (!profile.sacramentMeeting.time) newErrors.sacramentTime = "Horário é obrigatório";
    
    // Validar URLs
    const validateUrl = (url?: string) => {
      if (!url) return true;
      try { new URL(url); return true; } catch { return false; }
    };

    if (!validateUrl(profile.location.mapUrl)) newErrors.mapUrl = "URL inválida";
    if (!validateUrl(profile.sacramentMeeting.onlineUrl)) newErrors.sacramentUrl = "URL inválida";
    if (!validateUrl(profile.socialLinks?.instagram)) newErrors.instagramUrl = "URL inválida";
    if (!validateUrl(profile.socialLinks?.calendar)) newErrors.calendarUrl = "URL inválida";
    if (!validateUrl(profile.missionaryCoordination?.onlineUrl)) newErrors.missionaryUrl = "URL inválida";

    profile.otherMeetings.forEach((m, i) => {
      if (!m.name) newErrors[`meeting_${i}_name`] = "Nome é obrigatório";
      if (!validateUrl(m.onlineUrl)) newErrors[`meeting_${i}_url`] = "URL inválida";
    });

    unitGroups.forEach((group) => {
      if (!group.name.trim()) newErrors[`group_${group.id}_name`] = "Nome é obrigatório";
      if (!group.dayOfWeek.trim()) newErrors[`group_${group.id}_day`] = "Dia é obrigatório";
      if (!group.time.trim()) newErrors[`group_${group.id}_time`] = "Horário é obrigatório";
      if (!validateUrl(group.onlineUrl)) newErrors[`group_${group.id}_url`] = "URL inválida";
    });

    // Validar Chamados (não em aberto precisam de nome)
    profile.leadership.forEach(group => {
      group.positions.forEach(pos => {
        if (!pos.isOpen && (!pos.name || !pos.name.trim())) {
          newErrors[`pos_name_${pos.id}`] = "Nome é obrigatório";
        }
      });
    });

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      // scroll to first error
      const firstErrorId = Object.keys(newErrors)[0];
      const el = document.getElementById(firstErrorId);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    setIsSaving(true);
    
    try {
      // Normalize phones before saving
      const updatedProfile = JSON.parse(JSON.stringify(profile)) as UnitProfile;
      updatedProfile.leadership.forEach(group => {
        if (group.groupName === 'Secretarias') {
          group.groupName = 'Secretários';
        }
        if (group.groupName === 'Obra Missionária') {
          group.groupName = 'Conselho da Ala';
        }
        group.positions.forEach(pos => {
          if (pos.isOpen || !pos.name || !pos.name.trim()) {
            pos.name = pos.isOpen ? 'Chamado em Aberto' : '';
            pos.phone = '';
            pos.memberId = undefined;
            pos.nameSnapshot = undefined;
            pos.phoneSnapshot = undefined;
            pos.designation = undefined;
          } else {
            pos.name = pos.name.trim();
            if (pos.phone && !isFakeOrPlaceholderPhone(pos.phone)) {
              pos.phone = normalizarTelefoneBrasil(pos.phone);
            } else {
              pos.phone = '';
            }
            // Auto-link memberId se o nome foi selecionado ou digitado da lista
            if (!pos.memberId && unitMembers && pos.name) {
              const matched = unitMembers.find(m => m.fullName.toLowerCase().trim() === pos.name!.toLowerCase().trim());
              if (matched) {
                pos.memberId = matched.id;
              }
            }

            // Atualiza o telefone diretamente no perfil do membro se foi alterado aqui
            if (pos.memberId && pos.phone) {
              const memberRecord = db.getMember(pos.memberId);
              if (memberRecord && memberRecord.phone !== pos.phone) {
                memberRecord.phone = pos.phone;
                db.saveMember(memberRecord);
              }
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
              pos.designation = (pos.designation?.trim() && pos.designation.trim() !== 'Nenhuma') ? pos.designation.trim() : undefined;
            }
          }
        });
      });

      // Garante Membros do Sumo na liderança antes de persistir
      updatedProfile.leadership = ensureMembrosDoSumoGroup(updatedProfile.leadership, user.unitId);

      // Limpeza da Coordenação Missionária
      if (updatedProfile.missionaryCoordination) {
        const mc = updatedProfile.missionaryCoordination;
        const day = mc.dayOfWeek?.trim();
        const time = mc.time?.trim();
        const loc = mc.location?.trim();
        const url = mc.onlineUrl?.trim();
        const notes = mc.notes?.trim();
        if (!day && !time && !loc && !url && !notes) {
          delete updatedProfile.missionaryCoordination;
        } else {
          updatedProfile.missionaryCoordination = {
            dayOfWeek: day || undefined,
            time: time || undefined,
            location: loc || undefined,
            onlineUrl: url || undefined,
            notes: notes || undefined,
          };
        }
      }
      
      // Preserve stake affiliation
      updatedProfile.parentUnitName = updatedProfile.parentUnitName || 'Estaca Contagem';
      updatedProfile.updatedAt = new Date().toISOString();
      db.saveUnit(unit);
      db.saveUnitProfile(updatedProfile);
      unitGroups.forEach(group => {
        db.updateGroupForUnit(group.id, user.unitId!, {
          name: group.name.trim(),
          dayOfWeek: group.dayOfWeek.trim(),
          time: group.time.trim(),
          location: group.location.trim(),
          onlineUrl: group.onlineUrl ? group.onlineUrl.trim() : undefined,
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
    setUnitGroups(groups => groups.map(group => (
      group.id === groupId ? { ...group, ...updates } : group
    )));
  };

  const updateGroup = (groupName: string, positions: LeadershipPosition[]) => {
    updateProfile(p => {
      const group = p.leadership.find(g => 
        g.groupName === groupName || 
        (groupName === 'Conselho da Ala' && g.groupName === 'Obra Missionária')
      );
      if (group) {
        group.positions = positions;
      }
    });
  };

  const renderLeadershipGroup = (groupName: string) => {
    const group = profile.leadership.find(g => 
      g.groupName === groupName || 
      (groupName === 'Conselho da Ala' && g.groupName === 'Obra Missionária')
    );
    if (!group || group.positions.length === 0) return null;
    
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
                errors={errors}
                unitMembers={unitMembers}
                onChange={(newPos) => {
                  const newPositions = group.positions.map(p => p.id === newPos.id ? newPos : p);
                  updateGroup(group.groupName, newPositions);
                }}
              />
            );
          })}
        </div>
      </SectionCard>
    );
  };

  const secretariosGroup = profile.leadership.find(g => g.groupName === 'Secretários' || g.groupName === 'Secretarias');

  return (
    <div className="w-full max-w-3xl mx-auto flex flex-col min-h-full gap-6">
      <PageHeader title="Editar Perfil" />

      <div className="flex flex-col gap-6">
        
        {/* Informações da unidade */}
        <SectionCard title="Informações da unidade">
          <div className="flex flex-col gap-5">
            {/* Identificação */}
            <div className="flex flex-col gap-4">
              <Input 
                label="Nome da Unidade" 
                value={unit.name} 
                onChange={e => setUnit({ ...unit, name: e.target.value })} 
                error={errors.unitName}
                id="unitName"
              />
              
              <div className="w-full sm:w-1/2">
                <Select 
                  label="Tipo" 
                  value={profile.unitType} 
                  onChange={e => updateProfile(p => p.unitType = e.target.value as UnitType)}
                  error={errors.unitType}
                  id="unitType"
                >
                  <option value="ala">Ala</option>
                  <option value="ramo">Ramo</option>
                  {profile.unitType === 'grupo' && (
                    <option value="grupo">Grupo (perfil legado)</option>
                  )}
                </Select>
              </div>
            </div>

            <div className="h-px bg-outline-variant/30" />

            {/* Endereço */}
            <div className="flex flex-col gap-4">
              <h4 className="text-xs font-semibold text-on-surface-variant uppercase tracking-wider">Endereço</h4>
              
              <Input 
                label="Rua / Logradouro" 
                placeholder="Ex: Rua São Bento"
                value={profile.location.street || profile.location.addressLine1 || ''} 
                onChange={e => updateProfile(p => p.location.street = e.target.value)} 
              />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Input 
                  label="Número" 
                  value={profile.location.number || ''} 
                  onChange={e => updateProfile(p => p.location.number = e.target.value)} 
                />
                <div className="sm:col-span-2">
                  <Input 
                    label="Bairro" 
                    value={profile.location.neighborhood || ''} 
                    onChange={e => updateProfile(p => p.location.neighborhood = e.target.value)} 
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div className="sm:col-span-2">
                  <Input 
                    label="Cidade" 
                    value={profile.location.city || profile.location.addressLine2 || ''} 
                    onChange={e => updateProfile(p => p.location.city = e.target.value)} 
                  />
                </div>
                <Input 
                  label="UF" 
                  placeholder="Ex: MG"
                  value={profile.location.state || ''} 
                  onChange={e => updateProfile(p => p.location.state = e.target.value)} 
                />
                <Input 
                  label="CEP" 
                  value={profile.location.zipCode || ''} 
                  onChange={e => updateProfile(p => p.location.zipCode = e.target.value)} 
                />
              </div>
              <Input 
                label="Complemento (Opcional)" 
                value={profile.location.complement || ''} 
                onChange={e => updateProfile(p => p.location.complement = e.target.value)} 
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
                onChange={e => updateProfile(p => p.location.mapUrl = e.target.value)} 
                error={errors.mapUrl}
                id="mapUrl"
              />
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input 
                  label="Instagram (URL)" 
                  type="url"
                  placeholder="https://instagram.com/..."
                  value={profile.socialLinks?.instagram || ''} 
                  onChange={e => updateProfile(p => p.socialLinks!.instagram = e.target.value)} 
                  error={errors.instagramUrl}
                  id="instagramUrl"
                />
                <Input 
                  label="Calendário (URL)" 
                  type="url"
                  placeholder="https://..."
                  value={profile.socialLinks?.calendar || ''} 
                  onChange={e => updateProfile(p => p.socialLinks!.calendar = e.target.value)} 
                  error={errors.calendarUrl}
                  id="calendarUrl"
                />
              </div>
            </div>
          </div>
        </SectionCard>

        {/* Reunião Sacramental */}
        <SectionCard title="Reunião Sacramental">
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input 
                label="Dia" 
                value={profile.sacramentMeeting.dayOfWeek} 
                onChange={e => updateProfile(p => p.sacramentMeeting.dayOfWeek = e.target.value)} 
                placeholder="Ex: Domingo"
                error={errors.sacramentDay}
                id="sacramentDay"
              />
              <Input 
                label="Horário" 
                value={profile.sacramentMeeting.time} 
                onChange={e => updateProfile(p => p.sacramentMeeting.time = e.target.value)} 
                placeholder="Ex: 09:00"
                error={errors.sacramentTime}
                id="sacramentTime"
              />
            </div>
            
            <Input 
              label="Local (Opcional)" 
              value={profile.sacramentMeeting.location || ''} 
              onChange={e => updateProfile(p => p.sacramentMeeting.location = e.target.value)} 
              placeholder="Ex: Capela Principal"
            />

            <div className="flex flex-col gap-1.5">
              <Input 
                label="Link Online (Opcional)" 
                type="url"
                value={profile.sacramentMeeting.onlineUrl || ''} 
                onChange={e => updateProfile(p => p.sacramentMeeting.onlineUrl = e.target.value)} 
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
                    <MaterialSymbol name="groups" size={20} className="text-primary" />
                    <h4 className="font-semibold text-on-surface">
                      {group.name || `Grupo ${index + 1}`}
                    </h4>
                  </div>

                  <Input
                    id={`group_${group.id}_name`}
                    label="Nome do grupo"
                    value={group.name}
                    onChange={(event) => updateUnitGroup(group.id, { name: event.target.value })}
                    error={errors[`group_${group.id}_name`]}
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input
                      id={`group_${group.id}_day`}
                      label="Dia da reunião"
                      value={group.dayOfWeek}
                      onChange={(event) => updateUnitGroup(group.id, { dayOfWeek: event.target.value })}
                      error={errors[`group_${group.id}_day`]}
                      placeholder="Ex: Domingo"
                    />
                    <Input
                      id={`group_${group.id}_time`}
                      label="Horário"
                      value={group.time}
                      onChange={(event) => updateUnitGroup(group.id, { time: event.target.value })}
                      error={errors[`group_${group.id}_time`]}
                      placeholder="Ex: 18:00"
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
                      onChange={(event) => updateUnitGroup(group.id, { onlineUrl: event.target.value })}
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
              <Input 
                label="Dia (Opcional)" 
                value={profile.missionaryCoordination?.dayOfWeek || ''} 
                onChange={e => updateProfile(p => {
                  if (!p.missionaryCoordination) p.missionaryCoordination = {};
                  p.missionaryCoordination.dayOfWeek = e.target.value;
                })} 
                placeholder="Ex: Domingo"
                id="missionaryDay"
              />
              <Input 
                label="Horário (Opcional)" 
                value={profile.missionaryCoordination?.time || ''} 
                onChange={e => updateProfile(p => {
                  if (!p.missionaryCoordination) p.missionaryCoordination = {};
                  p.missionaryCoordination.time = e.target.value;
                })} 
                placeholder="Ex: 08:00"
                id="missionaryTime"
              />
            </div>
            
            <Input 
              label="Local (Opcional)" 
              value={profile.missionaryCoordination?.location || ''} 
              onChange={e => updateProfile(p => {
                if (!p.missionaryCoordination) p.missionaryCoordination = {};
                p.missionaryCoordination.location = e.target.value;
              })} 
              placeholder="Ex: Sala do Bispado"
            />

            <div className="flex flex-col gap-1.5">
              <Input 
                label="Link Online (Opcional)" 
                type="url"
                value={profile.missionaryCoordination?.onlineUrl || ''} 
                onChange={e => updateProfile(p => {
                  if (!p.missionaryCoordination) p.missionaryCoordination = {};
                  p.missionaryCoordination.onlineUrl = e.target.value;
                })} 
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
              <div key={meeting.id} className="flex flex-col gap-4 relative pb-5 border-b border-outline-variant/30 last:border-0 last:pb-0">
                <IconButton 
                  icon="delete" 
                  variant="ghost" 
                  onClick={() => updateProfile(p => p.otherMeetings.splice(i, 1))} 
                  className="absolute top-0 right-0 text-error"
                  title="Remover Reunião"
                  aria-label="Remover reunião"
                />
                <Input 
                  label="Nome da reunião" 
                  value={meeting.name} 
                  onChange={e => updateProfile(p => p.otherMeetings[i].name = e.target.value)} 
                  placeholder="Ex: Escola Dominical"
                  error={errors[`meeting_${i}_name`]}
                  id={`meeting_${i}_name`}
                  className="pr-10"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input 
                    label="Dia" 
                    value={meeting.dayOfWeek} 
                    onChange={e => updateProfile(p => p.otherMeetings[i].dayOfWeek = e.target.value)} 
                    placeholder="Ex: Domingo"
                  />
                  <Input 
                    label="Horário" 
                    value={meeting.time} 
                    onChange={e => updateProfile(p => p.otherMeetings[i].time = e.target.value)} 
                    placeholder="Ex: 10:00"
                  />
                </div>
                <Input 
                  label="Local (Opcional)" 
                  value={meeting.location || ''} 
                  onChange={e => updateProfile(p => p.otherMeetings[i].location = e.target.value)} 
                  placeholder="Ex: Sala 2"
                />
                <div className="flex flex-col gap-1.5">
                  <Input 
                    label="Link Online (Opcional)" 
                    type="url"
                    value={meeting.onlineUrl || ''} 
                    onChange={e => updateProfile(p => p.otherMeetings[i].onlineUrl = e.target.value)} 
                    placeholder="https://..."
                    error={errors[`meeting_${i}_url`]}
                    id={`meeting_${i}_url`}
                  />
                  <PlatformPreview url={meeting.onlineUrl} />
                </div>
                <Input 
                  label="Observação (Opcional)" 
                  value={meeting.notes || ''} 
                  onChange={e => updateProfile(p => p.otherMeetings[i].notes = e.target.value)} 
                />
              </div>
            ))}
            <SecondaryButton
              iconLeft="add"
              onClick={() => updateProfile(p => p.otherMeetings.push({ id: `m_${Date.now()}`, name: '', dayOfWeek: '', time: '' }))}
              className="self-start"
            >
              Adicionar reunião
            </SecondaryButton>
          </div>
        </SectionCard>

        {renderLeadershipGroup('Membros do Sumo')}
        {renderLeadershipGroup('Bispado')}
        
        <SectionCard 
          title={getLeadershipGroupName('Secretários', profile.unitType)}
          className="flex flex-col overflow-visible"
        >
          <div className="flex flex-col divide-y divide-outline-variant/30">
            {secretariosGroup?.positions.map(pos => (
              <CallingEditor
                key={pos.id}
                position={pos}
                unitType={profile.unitType}
                showTitleInput={true}
                errors={errors}
                unitMembers={unitMembers}
                onChange={(newPos) => {
                  updateProfile(p => {
                    const g = p.leadership.find(gr => gr.groupName === 'Secretários' || gr.groupName === 'Secretarias');
                    if (g) g.positions = g.positions.map(p => p.id === newPos.id ? newPos : p);
                  });
                }}
                onRemove={() => {
                  updateProfile(p => {
                    const g = p.leadership.find(gr => gr.groupName === 'Secretários' || gr.groupName === 'Secretarias');
                    if (g) g.positions = g.positions.filter(p => p.id !== pos.id);
                  });
                }}
              />
            ))}
          </div>
          <SecondaryButton
            iconLeft="add"
            onClick={() => updateProfile(p => {
              let g = p.leadership.find(gr => gr.groupName === 'Secretários' || gr.groupName === 'Secretarias');
              if (!g) {
                g = { id: `lg_${Date.now()}_Secretarios`, groupName: 'Secretários', positions: [] };
                p.leadership.push(g);
              }
              g.positions.push({ id: `pos_${Date.now()}`, title: 'Secretário da Ala', name: '', phone: '', isOpen: false });
            })}
            className="self-start mt-4"
          >
            Adicionar secretário
          </SecondaryButton>
        </SectionCard>

        {renderLeadershipGroup('Quórum de Élderes')}
        {renderLeadershipGroup('Conselho da Ala')}
        
        <div className="flex flex-row items-center justify-center gap-3 sm:gap-4 pt-6 border-t border-outline-variant/40 mt-2 pb-8 w-full">
          <SecondaryButton 
            onClick={() => router.push('/unidade/perfil')} 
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
    </div>
  );
}
