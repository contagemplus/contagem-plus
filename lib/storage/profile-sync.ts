import type { Member, StakeSumoProfile, Unit, UnitCalling, UnitProfile, UserAccount } from '../types';
import { ensureMembrosDoSumoGroup, resolveUnitSumoAssignmentsFromData } from '../services/callings';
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

  profile.leadership = ensureMembrosDoSumoGroup(profile.leadership, unitId);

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
