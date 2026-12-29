"use client";
import { MaterialSymbol, StatusChip, toast } from '@/components/design-system';
import { useAuth } from '@/components/auth-provider';
import { db } from '@/lib/storage';
import { useEffect, useState, useRef, useMemo } from 'react';
import { Input, Select, Switch, Checkbox, TextArea, DateInput } from '@/components/design-system/forms';
import { PageHeader, SubpageHeader } from '@/components/design-system/navigation';
import { SectionCard } from '@/components/design-system/cards/SectionCard';
import { SectionHeader } from '@/components/design-system/navigation/SectionHeader';
import { PrimaryButton } from '@/components/design-system/buttons/PrimaryButton';
import { SecondaryButton } from '@/components/design-system/buttons/SecondaryButton';

import { useRouter, useParams } from 'next/navigation';
import { Member, Gender, AgeRange, Address } from '@/lib/types';
import { calculateMemberStatus, formatMembershipDurationLabel, getMemberBaptismDate, getNewMemberDurationText } from '@/lib/analytics/member-status';
import { parseMemberBirthData, calculateAge, formatAge, getAgeRangeFromAge, getGoogleMapsUrl, normalizarTelefoneBrasil, formatarTelefoneBrasil, resolveMemberAttendanceGroup, formatarMascaraData, validarDataBatismo, formatBrazilianPersonName } from '@/lib/utils';
import Link from 'next/link';
import { searchMembers } from '@/lib/utils/member-search';
import { MemberAutocomplete } from '@/components/unit/member-autocomplete';
import { MemberSacramentalParticipationInfo } from '@/components/members/MemberSacramentalParticipationInfo';
import { useLayoutControls } from '@/components/layout/layout-context';

export default function MembroForm() {
  const { user } = useAuth();
  const router = useRouter();
  const { setFocusMode } = useLayoutControls();
  const params = useParams();
  const rawId = Array.isArray(params?.id) ? params.id[0] : (params?.id as string | undefined);
  const isEditing = Boolean(rawId && rawId !== 'novo');
  const memberId = isEditing ? rawId! : null;

  useEffect(() => {
    setFocusMode(true);
    return () => setFocusMode(false);
  }, [setFocusMode]);

  const [formData, setFormData] = useState<Partial<Member>>({
    fullName: '',
    gender: 'M',
    phone: '',
    participatesInAttendance: true,
    birthDay: null,
    birthMonth: null,
    birthYear: null,
    attendanceGroup: 'Automático' as any,
    isFriendOfChurch: false,
    baptismDate: '',
    friendInfo: {},
    assignedGroupId: '',
    hasAaronicPriesthood: false,
  });

  const activeGroups = user?.unitId ? db.getActiveGroupsForUnit(user.unitId) : [];
  const [addressData, setAddressData] = useState<{
    street: string;
    number: string;
    complement: string;
    neighborhood: string;
    city: string;
    state: string;
    zipCode: string;
  }>({
    street: '',
    number: '',
    complement: '',
    neighborhood: '',
    city: '',
    state: '',
    zipCode: '',
  });
  const [allMembers, setAllMembers] = useState<Member[]>([]);
  
  const [birthDateStr, setBirthDateStr] = useState('');
  const [baptismDateStr, setBaptismDateStr] = useState('');
  const [aaronicPriesthoodDateStr, setAaronicPriesthoodDateStr] = useState('');

  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  
  const dateInputRef = useRef<HTMLInputElement>(null);
  const isSubmittingRef = useRef(false);

  useEffect(() => {
    if (user?.unitId) {
      setAllMembers(db.getMembers(user.unitId));
    }
  }, [user]);

  const eligibleUnitMembers = useMemo(() => {
    return allMembers.filter(member => !member.isFriendOfChurch);
  }, [allMembers]);

  const isRecentConvertMale = useMemo(() => {
    if (formData.isFriendOfChurch || formData.gender !== 'M') return false;
    if (!baptismDateStr || !baptismDateStr.trim()) return false;
    const val = validarDataBatismo(baptismDateStr);
    if (!val.isValid) return false;
    return calculateMemberStatus({
      ...formData,
      isFriendOfChurch: false,
      baptismDate: baptismDateStr,
    }) === 'novo_membro';
  }, [formData, baptismDateStr]);

  const baptismDurationLabel = useMemo(() => {
    if (formData.isFriendOfChurch) return null;
    if (!baptismDateStr || !baptismDateStr.trim()) return null;
    const val = validarDataBatismo(baptismDateStr);
    if (!val.isValid) return null;
    return formatMembershipDurationLabel(baptismDateStr);
  }, [formData.isFriendOfChurch, baptismDateStr]);

  // Informação auxiliar da organização determinada automaticamente por idade e gênero
  const autoOrgHelperText = useMemo(() => {
    const isAutoOrg = !formData.attendanceGroup || (formData.attendanceGroup as string) === 'Automático' || formData.attendanceGroup === 'Não definido';
    if (!isAutoOrg) return undefined;

    if (!formData.gender || (formData.gender !== 'M' && formData.gender !== 'F')) {
      return undefined;
    }

    const parsed = parseMemberBirthData({
      birthDate: birthDateStr,
      birthDay: formData.birthDay,
      birthMonth: formData.birthMonth,
      birthYear: formData.birthYear,
    });

    if (!parsed.day && !parsed.month && !parsed.year) {
      return undefined;
    }

    if (parsed.day && parsed.month && !parsed.year) {
      return 'Não é possível determinar a organização automaticamente sem o ano de nascimento.';
    }

    if (parsed.day && parsed.month && parsed.year) {
      const resolved = resolveMemberAttendanceGroup({
        ...formData,
        gender: formData.gender as Gender,
        birthDay: parsed.day,
        birthMonth: parsed.month,
        birthYear: parsed.year,
        birthDate: `${parsed.year}-${String(parsed.month).padStart(2, '0')}-${String(parsed.day).padStart(2, '0')}`,
        attendanceGroup: 'Não definido',
        memberStatus: formData.isFriendOfChurch ? 'amigo_da_igreja' : 'membro',
        friendInfo: formData.friendInfo,
      } as Member);

      if (resolved && resolved !== 'Não definido') {
        return `Organização automática: ${resolved}`;
      }
    }

    return undefined;
  }, [formData, birthDateStr]);

  useEffect(() => {
    const currentUnitId = user?.unitId;
    if (isEditing && memberId && currentUnitId) {
      const member = db.getMemberForUnit(memberId, currentUnitId);
      if (member) {
        setFormData({
          ...member,
          hasAaronicPriesthood: member.hasAaronicPriesthood ?? false,
          phone: member.phone ? formatarTelefoneBrasil(member.phone) : '',
          baptismDate: getMemberBaptismDate(member) || '',
          ageRange: member.ageRange || (member.birthYear ? getAgeRangeFromAge(calculateAge(member)) : 'Não informado'),
          contactAvailability: member.contactAvailability || '',
          attendanceGroup: (member.attendanceGroup === 'Não definido' || !member.attendanceGroup ? 'Automático' : member.attendanceGroup) as any,
          assignedGroupId: member.assignedGroupId || '',
        });

        // Populate Aaronic Priesthood Date String
        if (member.hasAaronicPriesthood && member.aaronicPriesthoodDate) {
          const aDate = member.aaronicPriesthoodDate;
          if (aDate.includes('/')) {
            setAaronicPriesthoodDateStr(aDate);
          } else {
            const parts = aDate.split('-');
            if (parts.length === 3) {
              setAaronicPriesthoodDateStr(`${parts[2]}/${parts[1]}/${parts[0]}`);
            } else {
              setAaronicPriesthoodDateStr(aDate);
            }
          }
        }

        // Populate structured address
        if (member.address) {
          if (typeof member.address === 'object' && member.address !== null) {
            setAddressData({
              street: member.address.street || '',
              number: member.address.number || '',
              complement: member.address.complement || '',
              neighborhood: member.address.neighborhood || '',
              city: member.address.city || '',
              state: member.address.state || '',
              zipCode: member.address.zipCode || '',
            });
          } else if (typeof member.address === 'string' && member.address.trim()) {
            setAddressData({
              street: member.address,
              number: '',
              complement: '',
              neighborhood: '',
              city: '',
              state: '',
              zipCode: '',
            });
          }
        }
        
        // Populate Baptism Date String
        const bDate = getMemberBaptismDate(member);
        if (bDate) {
          if (bDate.includes('/')) {
            setBaptismDateStr(bDate);
          } else {
            const parts = bDate.split('-');
            if (parts.length === 3) {
              setBaptismDateStr(`${parts[2]}/${parts[1]}/${parts[0]}`);
            } else {
              setBaptismDateStr(bDate);
            }
          }
        }
        
        // Reconstruct birthDateStr
        const parsed = parseMemberBirthData(member);
        if (parsed.day && parsed.month) {
          const dd = String(parsed.day).padStart(2, '0');
          const mm = String(parsed.month).padStart(2, '0');
          if (parsed.year) {
            setBirthDateStr(`${dd}/${mm}/${parsed.year}`);
          } else {
            setBirthDateStr(`${dd}/${mm}`);
          }
        }
      } else {
        router.replace('/unidade/membros');
      }
    }
    setLoading(false);
  }, [isEditing, memberId, router, user?.unitId]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value, type } = e.target;
    const checked = (e.target as HTMLInputElement).checked;
    
    setFormData(prev => {
      const updates: any = { [name]: type === 'checkbox' ? checked : value };
      if (name === 'isFriendOfChurch' && checked) {
        updates.participatesInAttendance = false;
      }
      return { ...prev, ...updates };
    });
  };

  const handleFriendInfoChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      friendInfo: {
        ...(prev.friendInfo || {}),
        [name]: value
      }
    }));
  };

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let digits = e.target.value.replace(/\D/g, '');
    if (digits.length > 11) digits = digits.slice(0, 11);
    
    let formatted = digits;
    if (digits.length > 0) {
      if (digits.length <= 2) {
        formatted = `(${digits}`;
      } else if (digits.length <= 6) {
        formatted = `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
      } else if (digits.length <= 10) {
        formatted = `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
      } else {
        formatted = `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
      }
    }
    
    setFormData(prev => ({ ...prev, phone: formatted }));
  };

  const handleAddressChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setAddressData(prev => ({ ...prev, [name]: value }));
  };

  const handleDateStringChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = formatarMascaraData(e.target.value);
    
    setBirthDateStr(val);
    
    const parsed = parseMemberBirthData({ birthDate: val });
    
    setFormData(prev => {
      let nextAgeRange = prev.ageRange;
      if (parsed.year) {
        const computedAge = calculateAge({ birthDay: parsed.day, birthMonth: parsed.month, birthYear: parsed.year });
        if (computedAge !== null) {
          nextAgeRange = getAgeRangeFromAge(computedAge);
        }
      }
      return {
        ...prev,
        birthDay: parsed.day,
        birthMonth: parsed.month,
        birthYear: parsed.year,
        ageRange: nextAgeRange,
      };
    });
  };

  const handleBaptismDateStringChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const formatted = formatarMascaraData(e.target.value);
    setBaptismDateStr(formatted);
  };
  
  const handleNativeDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value; // YYYY-MM-DD
    if (!val) return;
    
    const [yearStr, monthStr, dayStr] = val.split('-');
    const dd = dayStr;
    const mm = monthStr;
    const yyyy = yearStr;
    
    setBirthDateStr(`${dd}/${mm}/${yyyy}`);
    const yNum = parseInt(yyyy, 10);
    const computedAge = calculateAge({ birthDay: parseInt(dd, 10), birthMonth: parseInt(mm, 10), birthYear: yNum });
    setFormData(prev => ({
      ...prev,
      birthDay: parseInt(dd, 10),
      birthMonth: parseInt(mm, 10),
      birthYear: yNum,
      ageRange: computedAge !== null ? getAgeRangeFromAge(computedAge) : prev.ageRange,
    }));
  };

  const confirmSave = () => {
    if (!user?.unitId) return;
    const newId = isEditing && memberId ? memberId : `m_${Date.now()}`;
    const now = new Date().toISOString();
    const existing = isEditing && memberId ? db.getMemberForUnit(memberId, user.unitId) : null;
    
    let birthDay = formData.birthDay ?? null;
    let birthMonth = formData.birthMonth ?? null;
    let birthYear = formData.birthYear ?? null;

    if (birthDateStr && birthDateStr.trim().length > 0) {
      const parsed = parseMemberBirthData({ birthDate: birthDateStr });
      if (parsed.day) birthDay = parsed.day;
      if (parsed.month) birthMonth = parsed.month;
      birthYear = parsed.year;
    } else if (existing && !birthDateStr.trim()) {
      // User explicitly cleared the date field
      birthDay = null;
      birthMonth = null;
      birthYear = null;
    }

    let isoBirthDate: string | undefined = undefined;
    if (birthYear && birthMonth && birthDay) {
      isoBirthDate = `${birthYear}-${String(birthMonth).padStart(2, '0')}-${String(birthDay).padStart(2, '0')}`;
    } else if (birthDay && birthMonth) {
      isoBirthDate = `${String(birthDay).padStart(2, '0')}/${String(birthMonth).padStart(2, '0')}`;
    }

    let ageRangeToSave: AgeRange = formData.ageRange || 'Não informado';
    if (birthYear) {
      const computedAge = calculateAge({ birthDay, birthMonth, birthYear });
      if (computedAge !== null) {
        ageRangeToSave = getAgeRangeFromAge(computedAge);
      }
    }

    let finalBaptismDate: string | undefined = undefined;
    if (baptismDateStr && baptismDateStr.trim().length > 0) {
      const parts = baptismDateStr.trim().split('/');
      if (parts.length === 3) {
        finalBaptismDate = `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
      } else {
        finalBaptismDate = baptismDateStr.trim();
      }
    } else if (existing && !baptismDateStr.trim()) {
      finalBaptismDate = undefined;
    }

    let finalAaronicDate: string | undefined = undefined;
    if (formData.hasAaronicPriesthood && isRecentConvertMale && aaronicPriesthoodDateStr && aaronicPriesthoodDateStr.trim().length > 0) {
      const parts = aaronicPriesthoodDateStr.trim().split('/');
      if (parts.length === 3) {
        finalAaronicDate = `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
      } else {
        finalAaronicDate = aaronicPriesthoodDateStr.trim();
      }
    }

    let finalData = { ...formData };
    if (!finalData.isFriendOfChurch) {
      finalData.baptismDate = finalBaptismDate;
    }

    const calculatedStatus = calculateMemberStatus(finalData);

    const hasAddressInput = Object.values(addressData).some(v => v && v.trim().length > 0);
    let addressToSave: Address | undefined = undefined;

    if (hasAddressInput) {
      addressToSave = {
        street: addressData.street.trim() || undefined,
        number: addressData.number.trim() || undefined,
        complement: addressData.complement.trim() || undefined,
        neighborhood: addressData.neighborhood.trim() || undefined,
        city: addressData.city.trim() || undefined,
        state: addressData.state.trim() || undefined,
        zipCode: addressData.zipCode.trim() || undefined,
      };
    }

    let orgGroup = finalData.attendanceGroup;
    if ((orgGroup as any) === 'Automático' || !orgGroup) {
      orgGroup = 'Não definido';
    }

    if (finalData.isFriendOfChurch && finalData.friendInfo) {
      finalData.friendInfo = {
        ...finalData.friendInfo,
        responsibleOrg: orgGroup as any,
        invitedByName: finalData.friendInfo.invitedByName
          ? formatBrazilianPersonName(finalData.friendInfo.invitedByName)
          : undefined,
        invitedBy: finalData.friendInfo.invitedBy
          ? formatBrazilianPersonName(finalData.friendInfo.invitedBy)
          : undefined,
      };
    }

    const memberToSave: Member = {
      ...(existing || {}),
      id: newId,
      unitId: user.unitId,
      fullName: formatBrazilianPersonName(finalData.fullName),
      gender: finalData.gender as Gender,
      birthDate: isoBirthDate,
      birthDay: birthDay,
      birthMonth: birthMonth,
      birthYear: birthYear,
      ageRange: ageRangeToSave,
      address: addressToSave,
      adultOrganizationManual: existing?.adultOrganizationManual ?? null,
      attendanceGroup: orgGroup as any,
      phone: finalData.phone ? normalizarTelefoneBrasil(finalData.phone) : '',
      contactAvailability: finalData.contactAvailability?.trim(),
      participatesInAttendance: finalData.participatesInAttendance ?? true,
      createdAt: isEditing ? (existing?.createdAt || now) : now,
      updatedAt: now,
      isFriendOfChurch: finalData.isFriendOfChurch,
      friendInfo: finalData.friendInfo,
      baptismDate: finalData.baptismDate,
      memberStatus: calculatedStatus,
      hasAaronicPriesthood: isRecentConvertMale && formData.hasAaronicPriesthood ? true : undefined,
      aaronicPriesthoodDate: isRecentConvertMale && formData.hasAaronicPriesthood ? finalAaronicDate : undefined,
      assignedGroupId: finalData.assignedGroupId?.trim() ? finalData.assignedGroupId.trim() : undefined,
    };

    db.saveMemberForUnit(memberToSave, user.unitId);
    toast.success(isEditing ? `Cadastro de ${memberToSave.fullName.split(' ')[0]} atualizado.` : `${memberToSave.fullName.split(' ')[0]} cadastrado com sucesso.`);
    router.push('/unidade/membros');
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingRef.current) return;
    setError('');

    if (!user?.unitId) return;

    if (!formData.fullName || formData.fullName.trim().length < 3) {
      setError('O nome completo é obrigatório.');
      return;
    }
    
    // Validate date if partially entered
    if (birthDateStr && birthDateStr.trim().length > 0) {
      const parts = birthDateStr.split('/');
      if (parts.length < 2 || parts[0].length < 1 || parts[1].length < 1) {
        setError('Data de nascimento inválida. Use DD/MM ou DD/MM/AAAA.');
        return;
      }
      
      const parsed = parseMemberBirthData({ birthDate: birthDateStr });
      const d = parsed.day;
      const m = parsed.month;
      const y = parsed.year;
      
      if (!d || !m || m < 1 || m > 12) {
        setError('Mês inválido na data de nascimento.');
        return;
      }
      const daysInMonth = new Date(y || 2024, m, 0).getDate();
      if (d < 1 || d > daysInMonth) {
        setError(`Dia inválido. ${m === 2 ? 'Fevereiro' : 'O mês'} tem no máximo ${daysInMonth} dias.`);
        return;
      }
      if (y !== null && (y < 1900 || y > new Date().getFullYear())) {
        setError('Ano de nascimento inválido.');
        return;
      }
    }

    // Validate baptism date if entered
    if (!formData.isFriendOfChurch && baptismDateStr && baptismDateStr.trim().length > 0) {
      const validation = validarDataBatismo(baptismDateStr);
      if (!validation.isValid) {
        setError(validation.error || 'Data de batismo inválida.');
        return;
      }
    }

    // Validate aaronic priesthood date if entered
    if (isRecentConvertMale && formData.hasAaronicPriesthood && aaronicPriesthoodDateStr && aaronicPriesthoodDateStr.trim().length > 0) {
      const validation = validarDataBatismo(aaronicPriesthoodDateStr);
      if (!validation.isValid) {
        setError('Data da ordenação ao Sacerdócio Aarônico inválida.');
        return;
      }
    }

    isSubmittingRef.current = true;
    try {
      confirmSave();
    } catch (err) {
      isSubmittingRef.current = false;
      throw err;
    }
  };

  if (loading) return null;

  return (
    <div className="flex flex-col gap-4 pb-28 sm:pb-12 w-full max-w-3xl mx-auto px-3 sm:px-4">
      <SubpageHeader
        title={isEditing ? 'Editar pessoa' : 'Nova pessoa'}
        subtitle={isEditing && formData.fullName ? formData.fullName : 'Preencha os dados cadastrais'}
        backHref="/unidade/membros"
        backLabel="Voltar para a lista de membros"
      />

      <form onSubmit={handleSave} className="flex flex-col gap-3.5 sm:gap-4.5">
        {error && (
          <div className="bg-error-container/20 border border-error-container text-on-error-container p-4 rounded-xl text-sm font-medium flex gap-2 items-start">
            <MaterialSymbol name="error" size={18} className="shrink-0 mt-0.5 text-error" />
            <span>{error}</span>
          </div>
        )}

        <SectionCard title="Informações Pessoais">
          <div className="flex flex-col gap-4">
            <Input 
              id="fullName" 
              name="fullName" 
              label="Nome Completo" 
              autoCapitalize="words"
              value={formData.fullName || ''} 
              onChange={handleChange} 
              onBlur={() => {
                if (formData.fullName?.trim()) {
                  setFormData(prev => ({
                    ...prev,
                    fullName: formatBrazilianPersonName(prev.fullName),
                  }));
                }
              }}
              placeholder="Ex: João da Silva" 
              required 
            />
            
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <DateInput 
                id="birthDateStr" 
                name="birthDateStr" 
                label="Data de Nascimento" 
                inputMode="numeric"
                placeholder="DD/MM/AAAA ou DD/MM" 
                value={birthDateStr} 
                onChange={handleDateStringChange}
                description={
                  formData.birthYear && calculateAge({ birthDay: formData.birthDay || undefined, birthMonth: formData.birthMonth || undefined, birthYear: formData.birthYear }) !== null
                    ? `${formatAge(calculateAge({ birthDay: formData.birthDay || undefined, birthMonth: formData.birthMonth || undefined, birthYear: formData.birthYear }))} • Calculado automaticamente`
                    : 'Aceita DD/MM ou DD/MM/AAAA'
                }
              />
              
              <Select 
                id="gender" 
                name="gender" 
                label="Gênero"
                value={formData.gender || ''} 
                onChange={handleChange} 
                required
              >
                <option value="">Selecione...</option>
                <option value="M">Masculino</option>
                <option value="F">Feminino</option>
              </Select>
            </div>
          </div>
        </SectionCard>

        <SectionCard title="Organização">
          <div className="grid grid-cols-1 gap-4">
            <Select 
              id="attendanceGroup" 
              name="attendanceGroup" 
              label="Grupo de referência"
              value={formData.attendanceGroup || ''} 
              onChange={handleChange} 
              helperText={autoOrgHelperText}
            >
              <option value="Automático">Automático por idade e gênero</option>
              <option value="Primária">Primária</option>
              <option value="Moças">Moças</option>
              <option value="Quóruns do Sacerdócio Aarônico">Quóruns do Sacerdócio Aarônico</option>
              <option value="Sociedade de Socorro">Sociedade de Socorro</option>
              <option value="Quórum de élderes">Quórum de élderes</option>
            </Select>

            {activeGroups.length > 0 && (
              <div className="pt-3 border-t border-outline-variant/30 flex flex-col gap-2">
                <label className="text-xs font-semibold text-on-surface-variant uppercase tracking-wider">
                  Grupo Vinculado
                </label>
                {activeGroups.length === 1 ? (
                  <div className="flex items-center gap-3 bg-surface-container-low p-3.5 rounded-xl border border-outline-variant/40">
                    <Checkbox
                      id="assignedGroupId"
                      name="assignedGroupId"
                      label={`Designado para ${activeGroups[0].name}`}
                      checked={formData.assignedGroupId === activeGroups[0].id}
                      onChange={(e) => {
                        setFormData((prev) => ({
                          ...prev,
                          assignedGroupId: e.target.checked ? activeGroups[0].id : '',
                        }));
                      }}
                      description="Indica participação prioritária nesta reunião vinculada à unidade."
                    />
                  </div>
                ) : (
                  <Select
                    id="assignedGroupId"
                    name="assignedGroupId"
                    label="Designado para Reunião de Grupo"
                    value={formData.assignedGroupId || ''}
                    onChange={(e) => {
                      setFormData((prev) => ({
                        ...prev,
                        assignedGroupId: e.target.value,
                      }));
                    }}
                  >
                    <option value="">Nenhum (Reunião principal da unidade)</option>
                    {activeGroups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </Select>
                )}
              </div>
            )}
          </div>
        </SectionCard>

        <SectionCard title="Jornada">
          <div className="flex flex-col gap-5">
            <Select 
              id="isFriendOfChurch" 
              name="isFriendOfChurch" 
              label="Tipo de pessoa"
              value={formData.isFriendOfChurch ? 'amigo' : 'membro'} 
              onChange={(e) => {
                const isAmigo = e.target.value === 'amigo';
                setFormData(prev => ({ 
                  ...prev, 
                  isFriendOfChurch: isAmigo, 
                  friendInfo: isAmigo ? { ...prev.friendInfo } : undefined,
                  participatesInAttendance: isAmigo ? false : true
                }));
              }}
            >
              <option value="membro">Membro</option>
              <option value="amigo">Amigo da Igreja</option>
            </Select>

            {!formData.isFriendOfChurch && (
              <div className="flex flex-col gap-2">
                <DateInput 
                  id="baptismDate" 
                  name="baptismDate" 
                  label="Data de Batismo"
                  inputMode="numeric"
                  placeholder="DD/MM/AAAA"
                  value={baptismDateStr} 
                  onChange={handleBaptismDateStringChange}
                  description="Obrigatório DD/MM/AAAA. Usada para calcular o acompanhamento de recém-conversos."
                />
                {baptismDurationLabel && (
                  <div className="flex items-center">
                    <StatusChip
                      variant="info"
                      size="sm"
                      icon="water_drop"
                      label={baptismDurationLabel}
                    />
                  </div>
                )}
              </div>
            )}

            {!formData.isFriendOfChurch && isRecentConvertMale && (
              <div className="flex flex-col gap-3 p-3.5 bg-surface-container-low rounded-xl border border-outline-variant/40">
                <Checkbox
                  id="hasAaronicPriesthood"
                  name="hasAaronicPriesthood"
                  label="Recebeu o Sacerdócio Aarônico"
                  checked={formData.hasAaronicPriesthood || false}
                  onChange={(e) => {
                    setFormData(prev => ({
                      ...prev,
                      hasAaronicPriesthood: e.target.checked,
                    }));
                  }}
                />

                {formData.hasAaronicPriesthood && (
                  <div className="pt-1">
                    <DateInput
                      id="aaronicPriesthoodDate"
                      name="aaronicPriesthoodDate"
                      label="Data da ordenação"
                      inputMode="numeric"
                      placeholder="DD/MM/AAAA"
                      value={aaronicPriesthoodDateStr}
                      onChange={(e) => {
                        const formatted = formatarMascaraData(e.target.value);
                        setAaronicPriesthoodDateStr(formatted);
                      }}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        </SectionCard>

        <SectionCard title="Contato">
          <div className="flex flex-col gap-6">
            <Input 
              id="phone" 
              name="phone" 
              label="Telefone / WhatsApp" 
              value={formData.phone || ''} 
              onChange={handlePhoneChange} 
              placeholder="(31) 99999-9999" 
              type="tel"
            />
            
            <Input 
              id="contactAvailability" 
              name="contactAvailability" 
              label="Disponibilidade para contato" 
              value={formData.contactAvailability || ''} 
              onChange={handleChange} 
              placeholder="Ex.: terças após 19h, sábados pela manhã" 
              maxLength={120}
            />
            
            {formData.isFriendOfChurch && (
              <div className="flex flex-col gap-3 pt-2">
                <label className="text-sm font-semibold text-on-surface border-b border-outline-variant/30 pb-2">Endereço Completo</label>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <Input name="street" label="Logradouro / Rua" value={addressData.street} onChange={handleAddressChange} placeholder="Ex: Av. Afonso Pena" />
                  <Input name="number" label="Número" value={addressData.number} onChange={handleAddressChange} placeholder="S/N" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input name="complement" label="Complemento" value={addressData.complement} onChange={handleAddressChange} placeholder="Apto, Bloco..." />
                  <Input name="neighborhood" label="Bairro" value={addressData.neighborhood} onChange={handleAddressChange} placeholder="Bairro" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <Input name="city" label="Cidade" value={addressData.city} onChange={handleAddressChange} placeholder="Cidade" />
                  <Input name="state" label="UF" value={addressData.state} onChange={handleAddressChange} placeholder="MG" maxLength={2} />
                  <Input name="zipCode" label="CEP" value={addressData.zipCode} onChange={handleAddressChange} placeholder="00000-000" />
                </div>
              </div>
            )}
          </div>
        </SectionCard>

        {formData.isFriendOfChurch && (
          <SectionCard title="Acompanhamento do Amigo da Igreja">
             <div className="flex flex-col gap-4">
                <Input 
                  id="howMet" 
                  name="howMet" 
                  label="Como conheceu a Igreja?"
                  value={formData.friendInfo?.howMet || ''} 
                  onChange={handleFriendInfoChange} 
                  placeholder="Ex: Pesquisou na internet, evento..." 
                />
                <Select 
                  id="invitedBy" 
                  name="invitedBy" 
                  label="Foi convidado por?"
                  value={formData.friendInfo?.invitedBy || ''} 
                  onChange={(event) => {
                    setFormData(previous => ({
                      ...previous,
                      friendInfo: { ...previous.friendInfo, invitedBy: event.target.value, invitedByName: '' },
                    }));
                  }}
                >
                  <option value="">Selecione...</option>
                  <option value="Missionários">Missionários</option>
                  <option value="Membros">Membros da ala/unidade</option>
                  <option value="Outros">Outros</option>
                </Select>
                
                {formData.friendInfo?.invitedBy === 'Membros' && (
                  <MemberAutocomplete
                    id="invitedByName"
                    label="Qual membro?"
                    placeholder="Buscar membro por nome..."
                    value={formData.friendInfo?.invitedByName || ''}
                    members={eligibleUnitMembers}
                    onChange={(name) => {
                      setFormData(previous => ({
                        ...previous,
                        friendInfo: { ...previous.friendInfo, invitedByName: name },
                      }));
                    }}
                  />
                )}
                
                {formData.friendInfo?.invitedBy === 'Outros' && (
                  <Input 
                    id="invitedByName" 
                    name="invitedByName" 
                    label="Descreva"
                    value={formData.friendInfo?.invitedByName || ''} 
                    onChange={handleFriendInfoChange} 
                    placeholder="Ex: Evento comunitário..." 
                  />
                )}
                
                <div className="flex items-center gap-3 bg-surface-container-low p-3 rounded-xl border border-outline-variant/50 mt-1">
                  <Checkbox 
                    id="beingTaughtByMissionaries" 
                    name="beingTaughtByMissionaries"
                    label="Sendo ensinado pelos missionários"
                    checked={formData.friendInfo?.beingTaughtByMissionaries || false}
                    onChange={(e) => setFormData(prev => ({ ...prev, friendInfo: { ...prev.friendInfo, beingTaughtByMissionaries: e.target.checked } }))}
                  />
                </div>
                
                <TextArea 
                  id="notes" 
                  name="notes" 
                  label="Anotações do acompanhamento"
                  rows={3}
                  value={formData.friendInfo?.notes || ''}
                  onChange={handleFriendInfoChange}
                  placeholder="Adicione informações úteis sobre o progresso e visitas"
                />
             </div>
          </SectionCard>
        )}

        {!formData.isFriendOfChurch && (
          <SectionCard title="Preferências">
            <Switch 
              name="participatesInAttendance"
              label="Visível na Lista de frequência"
              description="Permite ser listado nas chamadas semanais"
              checked={formData.participatesInAttendance}
              onChange={handleChange}
            />
          </SectionCard>
        )}

        {isEditing && memberId && formData.fullName && (
          <MemberSacramentalParticipationInfo
            unitId={user?.unitId}
            member={{ id: memberId, fullName: formData.fullName }}
            variant="strip"
          />
        )}

        {/* Ações Desktop (inline no final do formulário) */}
        <div className="hidden sm:flex justify-end gap-3 pt-6 pb-6">
          <SecondaryButton type="button" onClick={() => router.back()} className="w-auto">
            Cancelar
          </SecondaryButton>
          <PrimaryButton type="submit" iconLeft="save" className="w-auto">
            {isEditing ? 'Salvar alterações' : 'Adicionar pessoa'}
          </PrimaryButton>
        </div>

        {/* Barra de Ações Fixa Mobile (Sticky Footer) */}
        <div className="sm:hidden fixed bottom-0 left-0 right-0 z-40 bg-surface/95 backdrop-blur-md border-t border-outline-variant/30 p-3 pb-[max(env(safe-area-inset-bottom),12px)] flex items-center gap-2.5 shadow-lg">
          <SecondaryButton type="button" onClick={() => router.back()} className="flex-1">
            Cancelar
          </SecondaryButton>
          <PrimaryButton type="submit" iconLeft="save" className="flex-1">
            {isEditing ? 'Salvar' : 'Adicionar'}
          </PrimaryButton>
        </div>
      </form>
    </div>
  );
}
