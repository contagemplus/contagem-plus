import type { Member, StakeSumoProfile, Unit, UnitCalling, UnitProfile, UserAccount } from '../types';
import {
  ensureStandardLeadershipGroups,
  resolveUnitSumoAssignmentsFromData,
  syncCallingToLeadership,
} from '../services/callings';
import { formatBrazilianPersonName } from '../utils/name-formatting';
import { isFakeOrPlaceholderPhone, normalizarTelefoneBrasil } from '../utils/phone';

export interface ProfileHydrationContext {
  units?: Unit[];
  userAccounts?: UserAccount[];
  stakeSumoProfiles?: StakeSumoProfile[];
  members?: Member[];
  unitCallings?: UnitCalling[];
}

export function hydrateUnitProfileLeadership(
  profile: UnitProfile,
  unitId: string,
  context: ProfileHydrationContext
): UnitProfile {
  if (!profile.leadership) return profile;

  profile.leadership = ensureStandardLeadershipGroups(profile.leadership, unitId);

  const unit = context.units?.find((u) => u.id === unitId);
  if (unit?.stakeId) {
    const syncedSumo = resolveUnitSumoAssignmentsFromData(unitId, unit.stakeId, {
      units: context.units,
      userAccounts: context.userAccounts,
      stakeSumoProfiles: context.stakeSumoProfiles,
      members: context.members,
    });
    const hasStakeSumoDirectory =
      (context.userAccounts || []).some(
        (a) => a.accessArea === 'estaca' && (!a.stakeId || a.stakeId === unit.stakeId)
      ) ||
      (context.stakeSumoProfiles || []).some(
        (sp) => !sp.stakeId || sp.stakeId === unit.stakeId
      );

    const sumoGroup = profile.leadership.find((g) => g.groupName === 'Membros do Sumo');
    const unitSumoCallings = (context.unitCallings || []).filter(
      (c) =>
        c.unitId === unitId &&
        (c.organization || '').trim().toLowerCase() === 'membros do sumo' &&
        Boolean(c.memberName?.trim())
    );
    const resolveCallingPhone = (memberId?: string, memberName?: string): string => {
      if (!context.members || context.members.length === 0) return '';
      const matched = memberId
        ? context.members.find((m) => m.id === memberId)
        : memberName
        ? context.members.find(
            (m) => m.fullName.toLowerCase().trim() === memberName.toLowerCase().trim()
          )
        : undefined;
      if (matched?.phone && !isFakeOrPlaceholderPhone(matched.phone)) {
        return normalizarTelefoneBrasil(matched.phone);
      }
      return '';
    };

    if (sumoGroup) {
      sumoGroup.positions = sumoGroup.positions.map((pos) => {
        const normTitle = pos.title.trim().toUpperCase();
        if (normTitle === 'UNIDADE') {
          if (syncedSumo.unidade) {
            return {
              ...pos,
              name: syncedSumo.unidade.memberName,
              memberId: syncedSumo.unidade.memberId,
              phone: syncedSumo.unidade.phone || '',
              isOpen: false,
            };
          }
          if (!hasStakeSumoDirectory) {
            const fromUnitCalling = unitSumoCallings.find(
              (c) => c.title.trim().toUpperCase() === 'UNIDADE'
            );
            if (fromUnitCalling?.memberName) {
              return {
                ...pos,
                name: fromUnitCalling.memberName,
                memberId: fromUnitCalling.memberId,
                phone: resolveCallingPhone(fromUnitCalling.memberId, fromUnitCalling.memberName),
                isOpen: false,
              };
            }
          }
          if (hasStakeSumoDirectory) {
            return {
              ...pos,
              name: '',
              memberId: undefined,
              phone: '',
              isOpen: true,
            };
          }
        } else if (normTitle === 'QUÓRUM DE ÉLDERES' || normTitle === 'QUORUM DE ELDERES') {
          if (syncedSumo.quorumElderes) {
            return {
              ...pos,
              name: syncedSumo.quorumElderes.memberName,
              memberId: syncedSumo.quorumElderes.memberId,
              phone: syncedSumo.quorumElderes.phone || '',
              isOpen: false,
            };
          }
          if (!hasStakeSumoDirectory) {
            const fromUnitCalling = unitSumoCallings.find((c) => {
              const t = c.title.trim().toUpperCase();
              return t === 'QUÓRUM DE ÉLDERES' || t === 'QUORUM DE ELDERES';
            });
            if (fromUnitCalling?.memberName) {
              return {
                ...pos,
                name: fromUnitCalling.memberName,
                memberId: fromUnitCalling.memberId,
                phone: resolveCallingPhone(fromUnitCalling.memberId, fromUnitCalling.memberName),
                isOpen: false,
              };
            }
          }
          if (hasStakeSumoDirectory) {
            return {
              ...pos,
              name: '',
              memberId: undefined,
              phone: '',
              isOpen: true,
            };
          }
        }
        return pos;
      });
    }
  }

  const unitCallings = context.unitCallings?.filter((c) => c.unitId === unitId) || [];

  // Reaplica os chamados locais (exceto Membros do Sumo, já resolvidos acima) sobre a liderança
  // do perfil para garantir sincronização mesmo após reload do Supabase (`unit_profiles` sem coluna `leadership`).
  // Ordenação crítica: chamados em aberto rodam primeiro e preenchidos por último, evitando que
  // um template/duplicata aberta sobrescreva um chamado efetivamente preenchido.
  const nonSumoCallings = unitCallings.filter((c) => {
    const org = (c.organization || '').trim().toLowerCase();
    return (
      org !== 'membros do sumo' &&
      org !== 'membros do sumo conselho' &&
      org !== 'sumo conselho'
    );
  });
  const orderedCallings = [
    ...nonSumoCallings.filter((c) => !c.memberName?.trim()),
    ...nonSumoCallings.filter((c) => Boolean(c.memberName?.trim())),
  ];
  for (const calling of orderedCallings) {
    syncCallingToLeadership(calling, profile.leadership, context.members);
  }

  profile.leadership.forEach((group) => {
    if (!group.positions) return;
    group.positions.forEach((pos) => {
      if (pos.memberId) {
        const member = context.members?.find((m) => m.id === pos.memberId);
        if (member) {
          pos.name = member.fullName;
          if (member.phone && !isFakeOrPlaceholderPhone(member.phone)) {
            pos.phone = member.phone;
          }
        }
        if ((!pos.phone || isFakeOrPlaceholderPhone(pos.phone)) && context.userAccounts) {
          const account = context.userAccounts.find(
            (a) =>
              a.memberId === pos.memberId &&
              a.status !== 'inactive' &&
              a.phone &&
              !isFakeOrPlaceholderPhone(a.phone)
          );
          if (account?.phone) {
            pos.phone = account.phone;
          }
        }
      } else if (pos.name && !pos.isOpen) {
        const member = context.members?.find(
          (m) => m.unitId === unitId && m.fullName.toLowerCase().trim() === pos.name!.toLowerCase().trim()
        );
        if (member) {
          pos.memberId = member.id;
          if (member.phone && !isFakeOrPlaceholderPhone(member.phone) && !pos.phone) {
            pos.phone = member.phone;
          }
        }
      }
      if (pos.phone && isFakeOrPlaceholderPhone(pos.phone)) {
        pos.phone = '';
      }
      if (!pos.isOpen && !pos.designation && unitCallings.length > 0) {
        const matchedCalling = unitCallings.find(
          (c) =>
            c.designation &&
            ((pos.memberId && c.memberId === pos.memberId) ||
              (pos.name && c.memberName?.toLowerCase().trim() === pos.name.toLowerCase().trim())) &&
            c.title.toLowerCase().includes(pos.title.toLowerCase().split(' ')[0])
        );
        if (matchedCalling?.designation) {
          pos.designation = matchedCalling.designation;
        }
      }
    });
  });

  return profile;
}

export function prepareUnitProfileForSave(
  profile: UnitProfile,
  existingProfiles?: UnitProfile[]
): UnitProfile {
  const cleanProfile = JSON.parse(JSON.stringify(profile)) as UnitProfile;
  const currentProfile = existingProfiles?.find((item) => item.unitId === cleanProfile.unitId);
  if (cleanProfile.unitType === 'grupo' && currentProfile?.unitType !== 'grupo') {
    throw new Error('Novos grupos devem ser cadastrados como UnitGroup vinculado a uma unidade.');
  }
  if (cleanProfile.leadership) {
    cleanProfile.leadership.forEach((group) => {
      if (!group.positions) return;
      group.positions.forEach((pos) => {
        if (!pos.isOpen && pos.name && pos.name.trim() && pos.name.trim() !== 'Chamado em Aberto') {
          pos.name = formatBrazilianPersonName(pos.name);
        }
        if (pos.isOpen || !pos.phone || !pos.phone.trim() || isFakeOrPlaceholderPhone(pos.phone)) {
          pos.phone = '';
        } else {
          pos.phone = normalizarTelefoneBrasil(pos.phone);
        }
      });
    });
  }
  return cleanProfile;
}
