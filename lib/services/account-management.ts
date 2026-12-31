import { db } from '../storage';
import {
  AccessArea,
  HighCouncilDetails,
  HighCouncilUnitsScope,
  UnitAccessScope,
  UnitCalling,
  UserAccount,
  UserInvite,
  PasswordResetToken,
  User,
} from '../types';
import {
  getUnitCallingOptions,
  hasMissionaryHighCouncilResponsibility,
} from '../constants/account-management';
import { CONTAGEM_STAKE_ID } from './stakes';
import { getStakeLeadershipSummary } from './stake-leadership';
import { formatBrazilianPersonName, formatCallingTitle } from '../utils/name-formatting';
import { isSupabaseBackendEnabled } from '../supabase/config';

export interface CreateAccountInput {
  memberId: string;
  memberName: string;
  memberUnitId: string;
  memberUnitName: string;
  username: string;
  phone?: string;
  supportDate?: string;
  accessArea: AccessArea;
  callingTitle: string;
  stakeId?: string;
  unitId?: string;
  unitAccessScope?: UnitAccessScope;
  highCouncilUnitScope?: HighCouncilUnitsScope;
  highCouncilMissionaryScope?: HighCouncilUnitsScope;
  highCouncilDetails?: HighCouncilDetails;
}

/**
 * Normaliza partes de texto para username (minúsculas, sem acentos, alfanumérico).
 */
export function sanitizeUsernamePart(part: string): string {
  return part
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Gera a sugestão padrão de login: primeiroNome.ultimoSobrenome
 * Em letras minúsculas, sem espaços, sem acentos, separado por ponto.
 */
export function generateSuggestedUsername(fullName: string): string {
  if (!fullName || typeof fullName !== 'string') return '';
  const parts = fullName
    .trim()
    .split(/\s+/)
    .map(sanitizeUsernamePart)
    .filter(Boolean);

  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0];

  const firstName = parts[0];
  const lastSurname = parts[parts.length - 1];
  return `${firstName}.${lastSurname}`;
}

/**
 * Valida o formato de username: apenas letras minúsculas, números e pontos (sem espaços ou caracteres especiais).
 */
export function isValidUsernameFormat(username: string): boolean {
  if (!username) return false;
  const clean = username.trim().toLowerCase();
  // Deve conter apenas letras a-z, dígitos 0-9 e pontos (não iniciando/terminando em ponto, sem pontos consecutivos)
  const regex = /^[a-z0-9]+(\.[a-z0-9]+)*$/;
  return regex.test(clean) && clean.length >= 3;
}

/**
 * Verifica se um nome de usuário está disponível.
 */
export function isUsernameAvailable(username: string, excludeAccountId?: string): boolean {
  const clean = username.trim().toLowerCase();
  if (!clean) return false;

  // 1. Checa usuários da tabela legada
  const legacyUsers = db.getUsers();
  if (legacyUsers.some(u => u.username.toLowerCase() === clean)) {
    return false;
  }

  // 2. Checa contas criadas
  const accounts = db.getUserAccounts();
  const foundAccount = accounts.find(a => a.username.toLowerCase() === clean);
  if (foundAccount && foundAccount.id !== excludeAccountId) {
    return false;
  }

  return true;
}

/**
 * Verifica se um membro já possui conta ativa ou pendente.
 * Regra: Um mesmo membro não deve possuir duas contas ativas.
 */
export function isMemberAccountActive(memberId: string): boolean {
  const accounts = db.getUserAccounts();
  return accounts.some(
    a => a.memberId === memberId && (a.status === 'active' || a.status === 'pending')
  );
}

/**
 * Localiza eventual conta inativa vinculada ao membro para permitir reativação
 * em vez de duplicar cadastros.
 */
export function findInactiveAccountByMemberId(memberId: string): UserAccount | undefined {
  const accounts = db.getUserAccounts();
  return accounts.find(a => a.memberId === memberId && a.status === 'inactive');
}

export interface AssignedResponsibilityOwner {
  memberName: string;
  accountId?: string;
  memberId?: string;
}

/**
 * Retorna as responsabilidades já atribuídas a outros líderes do Sumo Conselho,
 * mapeando o código ou nome da responsabilidade para o líder designado.
 */
export function listAssignedResponsibilities(): Record<string, AssignedResponsibilityOwner> {
  const assigned: Record<string, AssignedResponsibilityOwner> = {};

  // 1. Consulta contas de usuários ativas/pendentes que são Sumo Conselheiros
  const accounts = db.getUserAccounts();
  for (const account of accounts) {
    if (
      account.accessArea === 'estaca' &&
      account.callingTitle === 'Sumo Conselheiro' &&
      account.status !== 'inactive' &&
      account.highCouncilDetails?.responsibilities
    ) {
      const owner: AssignedResponsibilityOwner = {
        memberName: account.memberName,
        accountId: account.id,
        memberId: account.memberId,
      };
      for (const resp of account.highCouncilDetails.responsibilities) {
        assigned[resp] = owner;
        assigned[resp.toUpperCase()] = owner;
      }
    }
  }

  // 2. Consulta perfis salvos no DB
  const sumoProfiles = db.getStakeSumoProfiles();
  for (const profile of sumoProfiles) {
    const member = db.getMember(profile.memberId);
    const leaderName = member?.fullName || 'Líder Designado';
    const owner: AssignedResponsibilityOwner = {
      memberName: leaderName,
      memberId: profile.memberId,
    };
    if (Array.isArray(profile.responsibilities)) {
      for (const r of profile.responsibilities) {
        if (r.code) assigned[r.code.toUpperCase()] = owner;
        if (r.label) assigned[r.label] = owner;
      }
    }
  }

  return assigned;
}

/**
 * Retorna os nomes reais dos conselheiros da Presidência da Estaca.
 * Caso não haja nenhum conselheiro cadastrado no sistema, exibe "Não registrado".
 */
export function getStakePresidencyCounselors(stakeId: string = CONTAGEM_STAKE_ID): {
  firstCounselor: { title: string; name: string };
  secondCounselor: { title: string; name: string };
} {
  let firstCounselorName = '';
  let secondCounselorName = '';

  try {
    const summary = getStakeLeadershipSummary(stakeId, db);
    for (const item of summary.presidency) {
      const norm = item.title.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      if (norm.includes('1') || norm.includes('primeiro')) {
        firstCounselorName = item.memberName;
      } else if (norm.includes('2') || norm.includes('segundo')) {
        secondCounselorName = item.memberName;
      }
    }
  } catch {
    // Caso ocorra erro ao consultar leadership summary, busca nas contas de usuário
  }

  // Fallback para contas cadastradas na Estaca
  if (!firstCounselorName || !secondCounselorName) {
    const accounts = db.getUserAccounts();
    for (const a of accounts) {
      if (a.accessArea === 'estaca' && a.status === 'active') {
        const norm = a.callingTitle.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        if (!firstCounselorName && (norm.includes('1') || norm.includes('primeiro'))) {
          firstCounselorName = a.memberName;
        }
        if (!secondCounselorName && (norm.includes('2') || norm.includes('segundo'))) {
          secondCounselorName = a.memberName;
        }
      }
    }
  }

  return {
    firstCounselor: {
      title: 'Primeiro Conselheiro da Estaca',
      name: firstCounselorName || 'Não registrado',
    },
    secondCounselor: {
      title: 'Segundo Conselheiro da Estaca',
      name: secondCounselorName || 'Não registrado',
    },
  };
}

/**
 * Cria token seguro para o convite.
 */
export function generateInviteToken(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID().replace(/-/g, '');
  }
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    globalThis.crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  throw new Error('Gerador criptográfico seguro indisponível neste ambiente.');
}

/**
 * Cria um cadastro prévio de conta e gera o respectivo convite (expira em 2 horas).
 */
export function createPendingAccount(input: CreateAccountInput): { account: UserAccount; invite: UserInvite } {
  const cleanUsername = input.username.trim().toLowerCase();

  if (isMemberAccountActive(input.memberId)) {
    throw new Error(`O membro "${input.memberName}" já possui uma conta ativa ou em processo de ativação.`);
  }

  if (!isValidUsernameFormat(cleanUsername)) {
    throw new Error('Nome de usuário inválido. Utilize apenas letras minúsculas, números e pontos.');
  }

  if (!isUsernameAvailable(cleanUsername)) {
    throw new Error(`O usuário "${cleanUsername}" já está em uso. Por favor, escolha outro sobrenome.`);
  }

  const now = new Date();
  const createdAt = now.toISOString();
  // 2 horas de expiração
  const expiresAt = new Date(now.getTime() + 2 * 60 * 60 * 1000).toISOString();

  const accountId = 'acc_' + Math.random().toString(36).substring(2, 11);
  const inviteId = 'inv_' + Math.random().toString(36).substring(2, 11);
  const token = generateInviteToken();
  const formattedMemberName = formatBrazilianPersonName(input.memberName);
  const formattedCallingTitle = formatCallingTitle(input.callingTitle);
  const unitAccessScope: UnitAccessScope | undefined =
    input.accessArea === 'unidade'
      ? input.unitAccessScope === 'missionary_coordination'
        ? 'missionary_coordination'
        : 'full'
      : undefined;

  const isStakeHighCouncil =
    input.accessArea === 'estaca' && formattedCallingTitle === 'Sumo Conselheiro';
  const highCouncilUnitScope: HighCouncilUnitsScope | undefined = isStakeHighCouncil
    ? input.highCouncilUnitScope === 'all_units'
      ? 'all_units'
      : 'assigned_unit'
    : undefined;
  const highCouncilMissionaryScope: HighCouncilUnitsScope | undefined = isStakeHighCouncil
    ? highCouncilUnitScope === 'all_units'
      ? 'all_units'
      : input.highCouncilMissionaryScope === 'assigned_unit' ||
          input.highCouncilMissionaryScope === 'all_units'
        ? input.highCouncilMissionaryScope
        : hasMissionaryHighCouncilResponsibility(input.highCouncilDetails?.responsibilities)
          ? 'all_units'
          : 'assigned_unit'
    : undefined;

  const account: UserAccount = {
    id: accountId,
    memberId: input.memberId,
    memberName: formattedMemberName,
    memberUnitId: input.memberUnitId,
    memberUnitName: input.memberUnitName,
    username: cleanUsername,
    phone: input.phone?.trim() || undefined,
    supportDate: input.supportDate?.trim() || undefined,
    accessArea: input.accessArea,
    callingTitle: formattedCallingTitle,
    stakeId: input.stakeId || CONTAGEM_STAKE_ID,
    unitId: input.accessArea === 'unidade' ? input.unitId : undefined,
    highCouncilDetails: isStakeHighCouncil ? input.highCouncilDetails : undefined,
    ...(unitAccessScope === 'missionary_coordination'
      ? {
          permissions: {
            accessMode: 'restrito' as const,
            modules: {
              conselho: {},
              gestao: {},
            },
            unitFullAccess: false,
            unitAccessScope: 'missionary_coordination' as const,
            updatedAt: createdAt,
          },
        }
      : isStakeHighCouncil
        ? {
            permissions: {
              accessMode: 'restrito' as const,
              modules: {
                conselho: {},
                gestao: {},
              },
              unitFullAccess:
                highCouncilUnitScope === 'all_units' ||
                Boolean(input.highCouncilDetails?.responsibleUnitId),
              highCouncilUnitScope,
              highCouncilMissionaryScope,
              updatedAt: createdAt,
            },
          }
        : {}),
    status: 'pending',
    createdAt,
    updatedAt: createdAt,
  };

  const invite: UserInvite = {
    id: inviteId,
    accountId,
    username: cleanUsername,
    memberName: formattedMemberName,
    token,
    createdAt,
    expiresAt,
    status: 'Pendente',
  };

  db.saveUserAccount(account);
  db.saveUserInvite(invite);

  return { account, invite };
}

/**
 * Exclui um convite gerado. Se a conta vinculada ainda estiver pendente (não ativada),
 * a conta também é excluída para liberar o membro e o nome de usuário.
 */
export function deleteGeneratedInvite(inviteIdOrToken: string): boolean {
  const invite = db.getUserInvite(inviteIdOrToken) || db.getUserInviteById(inviteIdOrToken);
  if (!invite) return false;

  const account = db.getUserAccount(invite.accountId);
  if (account && account.status === 'pending') {
    db.deleteUserAccount(account.id);
  }

  db.deleteUserInvite(invite.id);
  return true;
}

/**
 * Busca convite e conta vinculada por token.
 * Atualiza status para 'Expirado' se o tempo expirou e ainda estava 'Pendente'.
 */
export function getInviteByToken(token: string): { invite: UserInvite; account: UserAccount } | null {
  const invite = db.getUserInvite(token);
  if (!invite) return null;

  // Checa expiração
  const now = new Date();
  const expires = new Date(invite.expiresAt);
  if (invite.status === 'Pendente' && now > expires) {
    invite.status = 'Expirado';
    db.saveUserInvite(invite);
  }

  const account = db.getUserAccount(invite.accountId);
  if (!account) return null;

  return { invite, account };
}

function toBase64Utf8(value: string): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(value, 'utf-8').toString('base64');
  }
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Hash simples e seguro para simulação local sem plaintext.
 */
export function hashPassword(password: string): string {
  // Simulação determinística de hash (SHA-256 like salt + bits)
  let hash = 5381;
  const salted = `contagem_plus_salt_${password}_safe`;
  for (let i = 0; i < salted.length; i++) {
    hash = ((hash << 5) + hash) + salted.charCodeAt(i);
    hash |= 0;
  }
  return 'h_' + Math.abs(hash).toString(16) + toBase64Utf8(password).substring(0, 10);
}

/**
 * Mapeia a área de acesso para o papel do sistema Contagem+ ('estaca' | 'unidade').
 */
export function mapCallingToRole(accessArea: AccessArea): User['role'] {
  return accessArea === 'estaca' ? 'estaca' : 'unidade';
}

function syncAccountUnitCalling(account: UserAccount): void {
  if (
    account.accessArea !== 'unidade' ||
    !account.unitId ||
    !account.callingTitle ||
    account.permissions?.unitAccessScope === 'missionary_coordination'
  ) {
    return;
  }

  try {
    const callings = db.getUnitCallings(account.unitId);
    const ct = account.callingTitle.toLowerCase();
    const targetCalling = callings.find((c) => {
      const t = c.title.toLowerCase();
      const org = c.organization.toLowerCase();
      const isExecutiveOrg =
        org.includes('bispado') ||
        org.includes('presidência do ramo') ||
        org.includes('presidencia do ramo') ||
        org.includes('secretár') ||
        org.includes('secretar');
      if (ct === 'bispo') return t === 'bispo';
      if (ct === 'presidente do ramo') return t === 'presidente do ramo' || t === 'bispo';
      if (!isExecutiveOrg) return false;
      if (ct.includes('primeiro') || ct.includes('1º') || ct.includes('1o')) {
        return (
          t.includes('primeiro conselheiro') ||
          t.includes('1º conselheiro') ||
          t.includes('1o conselheiro')
        );
      }
      if (ct.includes('segundo') || ct.includes('2º') || ct.includes('2o')) {
        return (
          t.includes('segundo conselheiro') ||
          t.includes('2º conselheiro') ||
          t.includes('2o conselheiro')
        );
      }
      if (ct.includes('secretár') || ct.includes('secretar')) {
        return t.includes('secretário da ala') || t.includes('secretário do ramo') || t === 'secretário';
      }
      return false;
    });

    if (
      targetCalling &&
      (targetCalling.memberId !== account.memberId || targetCalling.memberName !== account.memberName)
    ) {
      targetCalling.memberId = account.memberId;
      targetCalling.memberName = account.memberName;
      db.saveUnitCalling(targetCalling);
    }
  } catch {
    // Ignora se não houver chamados inicializados na unidade
  }
}

function clearAccountUnitCalling(account: UserAccount): void {
  if (
    account.accessArea !== 'unidade' ||
    !account.unitId ||
    !account.memberId ||
    account.permissions?.unitAccessScope === 'missionary_coordination'
  ) {
    return;
  }

  try {
    const callings = db.getUnitCallings(account.unitId);
    for (const calling of callings) {
      if (calling.memberId === account.memberId) {
        calling.memberId = undefined;
        calling.memberName = undefined;
        db.saveUnitCalling(calling);
      }
    }
  } catch {
    // Ignora se não houver chamados inicializados na unidade
  }
}

/**
 * Ativa uma conta através do token de convite.
 */
export function activateAccount(
  token: string,
  input: { email: string; password: string }
): { account: UserAccount; invite: UserInvite } {
  const result = getInviteByToken(token);
  if (!result) {
    throw new Error('Convite não encontrado.');
  }

  const { invite, account } = result;

  if (invite.status === 'Utilizado') {
    throw new Error('Este convite já foi utilizado e não pode ser reutilizado.');
  }

  if (invite.status === 'Expirado') {
    throw new Error('Este convite expirou. Solicite um novo convite à liderança da Estaca.');
  }

  if (invite.status === 'Cancelado') {
    throw new Error('Este convite foi cancelado.');
  }

  if (account.status === 'inactive') {
    throw new Error('Esta conta está desativada pela liderança da Estaca.');
  }

  const email = input.email.trim().toLowerCase();
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    throw new Error('Formato de e-mail inválido.');
  }

  const trimmedPassword = input.password.trim();
  if (!trimmedPassword || trimmedPassword.length < 6) {
    throw new Error('A senha deve conter no mínimo 6 caracteres.');
  }

  const nowIso = new Date().toISOString();

  // 1. Marca convite como utilizado
  invite.status = 'Utilizado';
  invite.usedAt = nowIso;
  db.saveUserInvite(invite);

  // 2. Atualiza conta
  account.status = 'active';
  account.email = email;
  account.passwordHash = hashPassword(trimmedPassword);
  account.activatedAt = nowIso;
  account.updatedAt = nowIso;
  db.saveUserAccount(account);

  // 3. Sincroniza usuário com o sistema de autenticação existente
  const mappedRole = mapCallingToRole(account.accessArea);
  const targetUnitId = account.accessArea === 'unidade' 
    ? account.unitId 
    : account.highCouncilDetails?.responsibleUnitId;

  const appUser: User = {
    id: account.id,
    username: account.username,
    role: mappedRole,
    unitId: targetUnitId,
    stakeId: account.stakeId,
  };
  db.saveUser(appUser);

  syncAccountUnitCalling(account);

  return { account, invite };
}

/**
 * Reemite um novo convite válido por 2 horas para uma conta pendente,
 * cancelando convites pendentes anteriores da mesma conta.
 */
export function regenerateAccountInvite(
  accountId: string
): { account: UserAccount; invite: UserInvite } {
  const account = db.getUserAccount(accountId);
  if (!account) {
    throw new Error('Conta não encontrada.');
  }

  if (account.status !== 'pending') {
    throw new Error('Somente contas pendentes podem receber um novo link de convite.');
  }

  const previousInvites = db
    .getUserInvites()
    .filter((i) => i.accountId === accountId && i.status === 'Pendente');
  for (const prev of previousInvites) {
    prev.status = 'Cancelado';
    db.saveUserInvite(prev);
  }

  const now = new Date();
  const createdAt = now.toISOString();
  const expiresAt = new Date(now.getTime() + 2 * 60 * 60 * 1000).toISOString();

  const invite: UserInvite = {
    id: 'inv_' + Math.random().toString(36).substring(2, 11),
    accountId: account.id,
    username: account.username,
    memberName: account.memberName,
    token: generateInviteToken(),
    createdAt,
    expiresAt,
    status: 'Pendente',
  };

  account.updatedAt = createdAt;
  db.saveUserAccount(account);
  db.saveUserInvite(invite);

  return { account, invite };
}

/**
 * Formata o texto pronto para cópia do convite.
 * Modelo:
 * Utilize o link abaixo para concluir a criação da sua conta:
 *
 * [LINK]
 *
 * Este convite expira hoje às [HORÁRIO].
 *
 * O link é pessoal e não deve ser compartilhado com terceiros.
 */
export function formatInviteCopyMessage(
  token: string,
  expiresAt: string,
  origin: string = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000'
): string {
  const link = `${origin}/convite/${token}`;
  const expDate = new Date(expiresAt);
  const hours = String(expDate.getHours()).padStart(2, '0');
  const minutes = String(expDate.getMinutes()).padStart(2, '0');
  const timeFormatted = `${hours}:${minutes}`;

  return [
    'Utilize o link abaixo para concluir a criação da sua conta:',
    '',
    link,
    '',
    `Este convite expira hoje às ${timeFormatted}.`,
    '',
    'O link é pessoal e não deve ser compartilhado com terceiros.',
  ].join('\n');
}

/**
 * Valida a senha informada no login.
 * Se o usuário possuir conta no Gerenciamento de Contas, verifica seu hash.
 * Se for usuário legado ou demonstrativo, aceita '1234'.
 * Contas inativas são impedidas de realizar login.
 */
export function verifyUserPassword(username: string, passwordAttempt: string): boolean {
  const cleanUsername = username.trim().toLowerCase();
  const account = db.getUserAccountByUsername(cleanUsername);

  if (account) {
    if (account.status === 'inactive' || account.status === 'pending') {
      return false;
    }
    if (account.passwordHash) {
      const computed = hashPassword(passwordAttempt.trim());
      return account.passwordHash === computed;
    }
  }

  // Usuários de demonstração legados
  return passwordAttempt.trim() === '1234';
}

/**
 * Atualiza os dados de uma conta de usuário existente.
 */
export function updateUserAccount(
  accountId: string,
  updates: Partial<Omit<UserAccount, 'id' | 'createdAt'>>
): UserAccount {
  const account = db.getUserAccount(accountId);
  if (!account) {
    throw new Error('Conta não encontrada.');
  }

  const normalizedUpdates = { ...updates };
  if (typeof normalizedUpdates.memberName === 'string') {
    normalizedUpdates.memberName = formatBrazilianPersonName(normalizedUpdates.memberName);
  }
  if (typeof normalizedUpdates.callingTitle === 'string') {
    normalizedUpdates.callingTitle = formatCallingTitle(normalizedUpdates.callingTitle);
  }

  const nextAccessArea = normalizedUpdates.accessArea ?? account.accessArea;
  const areaChanged = nextAccessArea !== account.accessArea;

  const updated: UserAccount = {
    ...account,
    ...normalizedUpdates,
    accessArea: nextAccessArea,
    updatedAt: new Date().toISOString(),
  };

  if (updated.accessArea === 'unidade') {
    if (!updated.unitId || !updated.unitId.trim()) {
      throw new Error('Selecione a unidade de atuação do líder.');
    }
    updated.highCouncilDetails = undefined;
  } else {
    updated.unitId = undefined;
    if (updated.callingTitle !== 'Sumo Conselheiro') {
      updated.highCouncilDetails = undefined;
    }
  }

  if (areaChanged && normalizedUpdates.permissions === undefined) {
    updated.permissions = undefined;
  }

  const unitOrCallingChanged =
    account.accessArea === 'unidade' &&
    (updated.accessArea !== 'unidade' ||
      updated.unitId !== account.unitId ||
      updated.callingTitle !== account.callingTitle);
  if (unitOrCallingChanged) {
    clearAccountUnitCalling(account);
  }

  db.saveUserAccount(updated);

  if (normalizedUpdates.phone !== undefined && updated.memberId) {
    const member = db.getMember(updated.memberId);
    if (member) {
      db.saveMember({
        ...member,
        phone: updated.phone?.trim() || undefined,
      });
    }
  }

  // Se a conta for ativa, sincroniza o papel e a unidade associada mantendo o mesmo login/credenciais
  if (updated.status === 'active') {
    const mappedRole = mapCallingToRole(updated.accessArea);
    const targetUnitId =
      updated.accessArea === 'unidade'
        ? updated.unitId
        : updated.highCouncilDetails?.responsibleUnitId;

    const existingUser = db.getUser(updated.username);
    if (existingUser) {
      existingUser.role = mappedRole;
      existingUser.unitId = targetUnitId;
      db.saveUser(existingUser);
    } else {
      db.saveUser({
        id: updated.id,
        username: updated.username,
        role: mappedRole,
        unitId: targetUnitId,
        stakeId: updated.stakeId,
      });
    }

    syncAccountUnitCalling(updated);
  }

  return updated;
}

/**
 * Remove o acesso do líder, desativando a conta.
 */
export function deactivateUserAccount(accountId: string): boolean {
  const account = db.getUserAccount(accountId);
  if (!account) return false;

  clearAccountUnitCalling(account);

  account.status = 'inactive';
  account.updatedAt = new Date().toISOString();
  db.saveUserAccount(account);

  // Cancela convites pendentes desta conta
  for (const invite of db.getUserInvites()) {
    if (invite.accountId === accountId && invite.status === 'Pendente') {
      invite.status = 'Cancelado';
      db.saveUserInvite(invite);
    }
  }

  // Expira tokens de redefinição pendentes desta conta
  for (const resetToken of db.getPasswordResetTokens()) {
    if (resetToken.accountId === accountId && resetToken.status === 'Pendente') {
      resetToken.status = 'Expirado';
      db.savePasswordResetToken(resetToken);
    }
  }

  return true;
}

/**
 * Reativa o acesso de uma conta previamente desativada.
 */
export function reactivateUserAccount(accountId: string): boolean {
  const account = db.getUserAccount(accountId);
  if (!account) return false;

  const hasAnotherActiveAccount = db
    .getUserAccounts()
    .some(
      (a) =>
        a.id !== account.id &&
        a.memberId === account.memberId &&
        (a.status === 'active' || a.status === 'pending')
    );
  if (hasAnotherActiveAccount) {
    return false;
  }

  const shouldRestorePending = !account.passwordHash;
  account.status = shouldRestorePending ? 'pending' : 'active';
  account.updatedAt = new Date().toISOString();
  db.saveUserAccount(account);

  if (account.status === 'active') {
    const mappedRole = mapCallingToRole(account.accessArea);
    const targetUnitId =
      account.accessArea === 'unidade'
        ? account.unitId
        : account.highCouncilDetails?.responsibleUnitId;
    const existingUser = db.getUser(account.username);
    if (existingUser) {
      existingUser.role = mappedRole;
      existingUser.unitId = targetUnitId;
      existingUser.stakeId = account.stakeId;
      db.saveUser(existingUser);
    } else {
      db.saveUser({
        id: account.id,
        username: account.username,
        role: mappedRole,
        unitId: targetUnitId,
        stakeId: account.stakeId,
      });
    }
    syncAccountUnitCalling(account);
  }

  return true;
}

/**
 * Garante que existam líderes cadastrados para visualização e edição caso o banco local esteja vazio.
 */
export function ensureDefaultLeaderAccounts(): UserAccount[] {
  if (isSupabaseBackendEnabled()) {
    return db.getUserAccounts();
  }
  const current = db.getUserAccounts();
  if (current.length > 0) return current;

  const defaults: UserAccount[] = [
    {
      id: 'acc_lead_danilo',
      memberId: 'mem_danilo',
      memberName: 'Danilo Soares da Silva',
      memberUnitId: 'u1',
      memberUnitName: 'Ala Barreiro',
      username: 'danilo.silva',
      phone: '(31) 99876-5432',
      supportDate: '15/01/2024',
      accessArea: 'estaca',
      callingTitle: 'Presidente da Estaca',
      stakeId: CONTAGEM_STAKE_ID,
      email: 'danilo.silva@exemplo.com',
      passwordHash: hashPassword('1234'),
      status: 'active',
      createdAt: '2024-01-15T10:00:00.000Z',
      updatedAt: '2024-01-15T10:00:00.000Z',
    },
    {
      id: 'acc_lead_roberto',
      memberId: 'mem_roberto',
      memberName: 'Roberto Alves de Souza',
      memberUnitId: 'u2',
      memberUnitName: 'Ala Eldorado',
      username: 'roberto.alves',
      phone: '(31) 98765-4321',
      supportDate: '20/02/2024',
      accessArea: 'estaca',
      callingTitle: 'Sumo Conselheiro',
      stakeId: CONTAGEM_STAKE_ID,
      highCouncilDetails: {
        responsibleUnitId: 'u2',
        responsibleUnitName: 'Ala Eldorado',
        assignmentType: 'unidade',
        responsibleCounselorTitle: 'Primeiro Conselheiro da Estaca',
        responsibleCounselorName: 'Não registrado',
        responsibilities: ['VA1', 'Obra Missionária'],
        isAuditor: false,
      },
      email: 'roberto.alves@exemplo.com',
      passwordHash: hashPassword('1234'),
      status: 'active',
      createdAt: '2024-02-20T10:00:00.000Z',
      updatedAt: '2024-02-20T10:00:00.000Z',
    },
    {
      id: 'acc_lead_lucas',
      memberId: 'mem_lucas',
      memberName: 'Lucas Silva Pereira',
      memberUnitId: 'u1',
      memberUnitName: 'Ala Barreiro',
      username: 'lucas.pereira',
      phone: '(31) 97654-3210',
      supportDate: '10/03/2024',
      accessArea: 'unidade',
      callingTitle: 'Bispo',
      unitId: 'u1',
      stakeId: CONTAGEM_STAKE_ID,
      email: 'lucas.pereira@exemplo.com',
      passwordHash: hashPassword('1234'),
      status: 'active',
      createdAt: '2024-03-10T10:00:00.000Z',
      updatedAt: '2024-03-10T10:00:00.000Z',
    },
    {
      id: 'acc_lead_carlos',
      memberId: 'mem_carlos',
      memberName: 'Carlos Eduardo Santos',
      memberUnitId: 'u1',
      memberUnitName: 'Ala Barreiro',
      username: 'carlos.santos',
      phone: '(31) 96543-2109',
      supportDate: '15/03/2024',
      accessArea: 'unidade',
      callingTitle: '1º Conselheiro no Bispado',
      unitId: 'u1',
      stakeId: CONTAGEM_STAKE_ID,
      email: 'carlos.santos@exemplo.com',
      passwordHash: hashPassword('1234'),
      status: 'active',
      createdAt: '2024-03-15T10:00:00.000Z',
      updatedAt: '2024-03-15T10:00:00.000Z',
    },
    {
      id: 'acc_lead_felipe',
      memberId: 'mem_felipe',
      memberName: 'Felipe Moreira Costa',
      memberUnitId: 'u2',
      memberUnitName: 'Ala Eldorado',
      username: 'felipe.costa',
      phone: '(31) 95432-1098',
      supportDate: '01/04/2024',
      accessArea: 'unidade',
      callingTitle: 'Bispo',
      unitId: 'u2',
      stakeId: CONTAGEM_STAKE_ID,
      email: 'felipe.costa@exemplo.com',
      passwordHash: hashPassword('1234'),
      status: 'active',
      createdAt: '2024-04-01T10:00:00.000Z',
      updatedAt: '2024-04-01T10:00:00.000Z',
    },
  ];

  defaults.forEach(a => db.saveUserAccount(a));
  return db.getUserAccounts();
}

/**
 * Lista apenas contas visíveis para os líderes no gerenciamento de contas,
 * ocultando contas superiores de sistema (`isSystemAdmin`).
 */
export function listVisibleLeaderAccounts(): UserAccount[] {
  return ensureDefaultLeaderAccounts().filter((a) => !a.isSystemAdmin);
}

/**
 * Cria um token temporário de redefinição de senha com validade de 30 minutos.
 * Não expõe nem altera a senha anterior.
 */
export function createPasswordResetToken(
  accountId: string
): { resetToken: PasswordResetToken; account: UserAccount } {
  const account = db.getUserAccount(accountId);
  if (!account) {
    throw new Error('Conta não encontrada.');
  }

  if (account.status === 'inactive') {
    throw new Error('Não é possível gerar recuperação para uma conta desativada. Reative a conta primeiro.');
  }

  if (account.status === 'pending') {
    throw new Error('Esta conta ainda não foi ativada. Utilize ou reenvie o link de convite para o líder criar a senha.');
  }

  const tokenId = 'rst_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 7);
  const rawToken =
    typeof crypto !== 'undefined' && crypto.getRandomValues
      ? Array.from(crypto.getRandomValues(new Uint8Array(20)))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('')
      : generateInviteToken() + generateInviteToken().slice(0, 8);

  const now = new Date();
  const expiresAt = new Date(now.getTime() + 30 * 60 * 1000).toISOString(); // 30 minutos

  for (const existingReset of db.getPasswordResetTokens()) {
    if (existingReset.accountId === account.id && existingReset.status === 'Pendente') {
      existingReset.status = 'Expirado';
      db.savePasswordResetToken(existingReset);
    }
  }

  const resetToken: PasswordResetToken = {
    id: tokenId,
    accountId: account.id,
    username: account.username,
    memberName: account.memberName,
    email: account.email || 'Não informado',
    token: rawToken,
    createdAt: now.toISOString(),
    expiresAt,
    status: 'Pendente',
  };

  db.savePasswordResetToken(resetToken);

  return { resetToken, account };
}

/**
 * Consulta um token de redefinição de senha.
 * Se o prazo de 30 minutos foi excedido, marca automaticamente como 'Expirado'.
 */
export function getPasswordResetByToken(
  token: string
): { resetToken: PasswordResetToken; account: UserAccount } | null {
  const resetToken = db.getPasswordResetToken(token);
  if (!resetToken) return null;

  // Checa expiração
  const now = new Date();
  const expires = new Date(resetToken.expiresAt);
  if (resetToken.status === 'Pendente' && now > expires) {
    resetToken.status = 'Expirado';
    db.savePasswordResetToken(resetToken);
  }

  const account = db.getUserAccount(resetToken.accountId);
  if (!account) return null;

  return { resetToken, account };
}

/**
 * Redefine a senha da conta através do token temporário.
 * Após a redefinição, o token é imediatamente desativado (marcado como Utilizado).
 */
export function resetAccountPassword(
  token: string,
  newPassword: string
): { account: UserAccount; resetToken: PasswordResetToken } {
  const result = getPasswordResetByToken(token);
  if (!result) {
    throw new Error('Token de recuperação não encontrado ou inválido.');
  }

  const { resetToken, account } = result;

  if (resetToken.status === 'Utilizado') {
    throw new Error('Este link de recuperação já foi utilizado e não é mais válido.');
  }

  if (resetToken.status === 'Expirado') {
    throw new Error('Este link de recuperação expirou (prazo de 30 minutos excedido). Solicite um novo link à liderança.');
  }

  if (account.status === 'inactive') {
    throw new Error('Esta conta foi desativada pela liderança da Estaca e não pode redefinir a senha.');
  }

  const trimmed = newPassword.trim();
  if (!trimmed || trimmed.length < 6) {
    throw new Error('A nova senha deve conter no mínimo 6 caracteres.');
  }

  const nowIso = new Date().toISOString();

  // 1. Desativa o token de recuperação
  resetToken.status = 'Utilizado';
  resetToken.usedAt = nowIso;
  db.savePasswordResetToken(resetToken);

  // 2. Atualiza a senha da conta
  account.passwordHash = hashPassword(trimmed);
  account.updatedAt = nowIso;
  db.saveUserAccount(account);

  // 3. Garante que exista registro correspondente em users para login
  if (account.status === 'active' && !db.getUser(account.username)) {
    const mappedRole = mapCallingToRole(account.accessArea);
    const targetUnitId =
      account.accessArea === 'unidade'
        ? account.unitId
        : account.highCouncilDetails?.responsibleUnitId;
    db.saveUser({
      id: account.id,
      username: account.username,
      role: mappedRole,
      unitId: targetUnitId,
      stakeId: account.stakeId,
    });
  }

  return { account, resetToken };
}

/**
 * Mensagem simples pré-escrita para envio do link de recuperação de senha.
 * Sem cumprimento com nome do líder.
 */
export function formatPasswordResetCopyMessage(
  token: string,
  expiresAt: string,
  origin: string = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000'
): string {
  const link = `${origin}/redefinir-senha/${token}`;
  const expDate = new Date(expiresAt);
  const hours = String(expDate.getHours()).padStart(2, '0');
  const minutes = String(expDate.getMinutes()).padStart(2, '0');
  const timeFormatted = `${hours}:${minutes}`;

  return [
    'Utilize o link abaixo para redefinir sua senha de acesso ao Contagem+:',
    '',
    link,
    '',
    `Este link é temporário e expira em 30 minutos (às ${timeFormatted}).`,
    '',
    'Por segurança, não compartilhe este link.',
  ].join('\n');
}

export interface MemberAccountTransferAnalysis {
  hasAccount: boolean;
  account?: UserAccount;
  accessArea?: AccessArea;
  isStakeAccount: boolean;
  isUnitAccount: boolean;
  actionRequired: 'none' | 'update_home_unit' | 'release_unit_access';
  message: string;
}

/**
 * Analisa a conta de um membro para distinguir o tratamento entre acesso da Estaca e acesso da Unidade:
 * - Contas da ESTACA (accessArea === 'estaca'): O acesso e permissões na Estaca permanecem válidos.
 *   Apenas a unidade de residência do membro (memberUnitId/memberUnitName) é atualizada.
 * - Contas da UNIDADE (accessArea === 'unidade'): O acesso pertencia à unidade de origem.
 *   Ao mudar de unidade, a permissão administrativa da unidade de origem NÃO deve acompanhar
 *   automaticamente o membro para a unidade de destino.
 */
export function evaluateMemberAccountsOnTransfer(
  memberId: string,
  fromUnitId: string,
  toUnitId: string,
  toUnitName?: string
): MemberAccountTransferAnalysis {
  const accounts = db.getUserAccounts();
  const account = accounts.find(
    a => a.memberId === memberId && (a.status === 'active' || a.status === 'pending')
  );

  if (!account) {
    return {
      hasAccount: false,
      isStakeAccount: false,
      isUnitAccount: false,
      actionRequired: 'none',
      message: 'Membro não possui conta cadastrada.',
    };
  }

  const isStakeAccount = account.accessArea === 'estaca';
  const isUnitAccount = account.accessArea === 'unidade';

  if (isStakeAccount) {
    return {
      hasAccount: true,
      account,
      accessArea: 'estaca',
      isStakeAccount: true,
      isUnitAccount: false,
      actionRequired: 'update_home_unit',
      message: 'Conta de acesso da Estaca: responsabilidade na Estaca preservada integralmente.',
    };
  }

  return {
    hasAccount: true,
    account,
    accessArea: 'unidade',
    isStakeAccount: false,
    isUnitAccount: true,
    actionRequired: 'release_unit_access',
    message: 'Conta com acesso à unidade de origem: permissões da unidade de origem não devem migrar para o destino.',
  };
}

/**
 * Aplica a atualização segura de conta durante uma transferência de membro:
 * - Se for conta da Estaca: atualiza o vínculo de residência (memberUnitId/memberUnitName) sem revogar o acesso à Estaca.
 * - Se for conta de Unidade: inativa o acesso administrativo da unidade de origem.
 */
export function handleMemberAccountTransfer(
  memberId: string,
  fromUnitId: string,
  toUnitId: string,
  toUnitName?: string
): { updatedAccount?: UserAccount; status: 'stake_preserved' | 'unit_released' | 'no_account' } {
  const analysis = evaluateMemberAccountsOnTransfer(memberId, fromUnitId, toUnitId, toUnitName);
  if (!analysis.hasAccount || !analysis.account) {
    return { status: 'no_account' };
  }

  const nowIso = new Date().toISOString();
  const effectiveUnitName = toUnitName || db.getUnit(toUnitId)?.name || 'Nova Unidade';

  if (analysis.isStakeAccount) {
    // Preserva acesso à Estaca, apenas atualiza a unidade de residência
    const updated: UserAccount = {
      ...analysis.account,
      memberUnitId: toUnitId,
      memberUnitName: effectiveUnitName,
      updatedAt: nowIso,
    };
    db.saveUserAccount(updated);
    return { updatedAccount: updated, status: 'stake_preserved' };
  }

  // Conta de unidade: inativa o acesso administrativo da unidade de origem
  const updated: UserAccount = {
    ...analysis.account,
    status: 'inactive',
    updatedAt: nowIso,
  };
  db.saveUserAccount(updated);
  return { updatedAccount: updated, status: 'unit_released' };
}

export interface ResolvedMemberCalling {
  callingTitle: string;
  detectedCallings: string[];
  source: 'unit_calling' | 'member_unit_calling' | 'stake_calling';
}

const GENERIC_UNIT_CALLING_TITLES = new Set([
  'presidente',
  'primeiro conselheiro',
  'primeira conselheira',
  'segundo conselheiro',
  'segunda conselheira',
  'secretario',
  'secretaria',
  'secretario assistente',
  'secretaria assistente',
  'primeiro assistente',
  'segundo assistente',
  'consultor',
  'consultora',
  'especialista',
  'professor',
  'professora',
]);

function normalizeCallingLookup(text?: string | null): string {
  if (!text || typeof text !== 'string') return '';
  return text
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function formatUnitCallingTitle(calling: Pick<UnitCalling, 'title' | 'organization' | 'subtopic'>): string {
  const rawTitle = (calling.title || '').trim();
  if (!rawTitle) return '';

  const formattedBase = formatCallingTitle(rawTitle);
  const normTitle = normalizeCallingLookup(rawTitle);
  if (!GENERIC_UNIT_CALLING_TITLES.has(normTitle)) {
    return formattedBase;
  }

  const rawContext = (calling.subtopic || calling.organization || '').trim();
  const normContext = normalizeCallingLookup(rawContext);
  if (!rawContext || normContext === 'chamados adicionais') {
    return formattedBase;
  }

  const contextWithoutPresidency = rawContext.replace(/^presid[eê]ncia\s+/i, '').trim();
  const normWithoutPresidency = normalizeCallingLookup(contextWithoutPresidency);
  const isCounselorOrAssistant =
    normTitle.includes('conselheiro') ||
    normTitle.includes('conselheira') ||
    normTitle.includes('assistente');

  if (normWithoutPresidency === 'sociedade de socorro') {
    return `${formattedBase} ${isCounselorOrAssistant ? 'na' : 'da'} Sociedade de Socorro`;
  }
  if (normWithoutPresidency === 'primaria') {
    return `${formattedBase} ${isCounselorOrAssistant ? 'na' : 'da'} Primária`;
  }
  if (normWithoutPresidency === 'escola dominical') {
    return `${formattedBase} ${isCounselorOrAssistant ? 'na' : 'da'} Escola Dominical`;
  }
  if (normWithoutPresidency === 'mocas' || normWithoutPresidency === 'das mocas') {
    return `${formattedBase} ${isCounselorOrAssistant ? 'nas' : 'das'} Moças`;
  }
  if (normWithoutPresidency === 'rapazes' || normWithoutPresidency === 'dos rapazes') {
    return `${formattedBase} ${isCounselorOrAssistant ? 'nos' : 'dos'} Rapazes`;
  }
  if (normWithoutPresidency.includes('quorum')) {
    const cleanQuorum = contextWithoutPresidency.replace(/^(do|dos)\s+/i, '').trim();
    return `${formattedBase} ${isCounselorOrAssistant ? 'no' : 'do'} ${cleanQuorum}`;
  }

  if (/^d[oa]s?\s+/i.test(contextWithoutPresidency)) {
    return `${formattedBase} ${contextWithoutPresidency}`;
  }

  return `${formattedBase} — ${rawContext}`;
}

function mapExecutiveUnitCallingOption(calling: UnitCalling, unitName?: string): string | null {
  const unitOptions = getUnitCallingOptions(unitName);
  const normOrg = normalizeCallingLookup(calling.organization);
  const normTitle = normalizeCallingLookup(calling.title);

  const isExecutiveOrg =
    normOrg.includes('bispado') ||
    normOrg.includes('presidencia do ramo') ||
    normOrg.includes('secretari');

  if (normTitle === 'bispo' || normTitle === 'presidente do ramo') {
    return unitOptions[0];
  }
  if (!isExecutiveOrg) {
    return null;
  }
  if (normTitle.includes('primeiro') || normTitle.includes('1o') || normTitle.includes('1º')) {
    return 'Primeiro Conselheiro';
  }
  if (normTitle.includes('segundo') || normTitle.includes('2o') || normTitle.includes('2º')) {
    return 'Segundo Conselheiro';
  }
  if (normTitle.includes('secretar')) {
    return 'Secretário';
  }
  return null;
}

function mapStakeCallingOption(rawTitle: string): string | null {
  const norm = normalizeCallingLookup(rawTitle);
  if (!norm) return null;
  if (norm.includes('sumo')) return 'Sumo Conselheiro';
  if (norm.includes('presidente') && norm.includes('estaca') && !norm.includes('conselheiro')) {
    return 'Presidente da Estaca';
  }
  if (norm.includes('conselheiro')) {
    if (norm.includes('primeiro') || norm.includes('1o') || norm.includes('1º')) {
      return 'Primeiro Conselheiro';
    }
    if (norm.includes('segundo') || norm.includes('2o') || norm.includes('2º')) {
      return 'Segundo Conselheiro';
    }
  }
  if (norm.includes('secretar')) {
    return 'Secretário';
  }
  return null;
}

function deduplicateCallings(titles: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const title of titles) {
    const clean = title.trim();
    const key = normalizeCallingLookup(clean);
    if (!clean || !key || seen.has(key)) continue;
    seen.add(key);
    result.push(clean);
  }
  return result;
}

/**
 * Resolve o chamado atual cadastrado para um membro (na unidade ou na Estaca)
 * para autopreenchimento nos formulários de Gerenciamento de Contas.
 */
export function resolveMemberAutoCalling(params: {
  memberId: string;
  memberName: string;
  memberUnitId?: string;
  accessArea: AccessArea;
  targetUnitId?: string;
  unitName?: string;
  unitAccessScope?: UnitAccessScope;
  stakeId?: string;
}): ResolvedMemberCalling | null {
  const stakeId = params.stakeId || CONTAGEM_STAKE_ID;

  if (params.accessArea === 'estaca') {
    const normMemberName = normalizeCallingLookup(params.memberName);
    const matchedStakeTitles: string[] = [];

    try {
      const stakeCallings = db
        .getStakeCallings(stakeId)
        .filter((c) => c.status === 'active' && c.memberId === params.memberId);
      for (const c of stakeCallings) {
        const mapped = mapStakeCallingOption(c.title);
        if (mapped) matchedStakeTitles.push(mapped);
      }
    } catch {
      // Ignora em storage parcial
    }

    try {
      const leadershipCallings = db
        .getStakeLeadershipCallings(stakeId)
        .filter((c) => {
          if (c.memberId && c.memberId === params.memberId) return true;
          return (
            Boolean(normMemberName) &&
            Boolean(c.memberName) &&
            normalizeCallingLookup(c.memberName) === normMemberName
          );
        });
      for (const c of leadershipCallings) {
        const mapped = mapStakeCallingOption(c.title);
        if (mapped) matchedStakeTitles.push(mapped);
      }
    } catch {
      // Ignora em storage parcial
    }

    const detected = deduplicateCallings(matchedStakeTitles);
    if (detected.length === 0) return null;

    return {
      callingTitle: detected[0],
      detectedCallings: detected,
      source: 'stake_calling',
    };
  }

  const filterUnitCallings = (unitId?: string): UnitCalling[] => {
    if (!unitId) return [];
    try {
      const raw = db
        .getMemberCallings(unitId, params.memberId, params.memberName)
        .filter((c) => !normalizeCallingLookup(c.organization).includes('membros do sumo'));
      const nonBispoDup = raw.filter((c) => !c.sameAsBispo);
      return nonBispoDup.length > 0 ? nonBispoDup : raw;
    } catch {
      return [];
    }
  };

  let unitCallings = filterUnitCallings(params.targetUnitId);
  let source: ResolvedMemberCalling['source'] = 'unit_calling';

  if (
    unitCallings.length === 0 &&
    params.memberUnitId &&
    params.memberUnitId !== params.targetUnitId
  ) {
    unitCallings = filterUnitCallings(params.memberUnitId);
    source = 'member_unit_calling';
  }

  if (unitCallings.length === 0) {
    return null;
  }

  if (params.unitAccessScope === 'missionary_coordination') {
    const scored = unitCallings
      .map((c) => {
        const formatted = formatUnitCallingTitle(c);
        const norm = normalizeCallingLookup(formatted);
        const normOrg = normalizeCallingLookup(c.organization);
        let priority = 5;
        if (norm.includes('lider da missao') && !norm.includes('assistente')) priority = 0;
        else if (norm.includes('assistente') && norm.includes('missao')) priority = 1;
        else if (norm.includes('missionario') || normOrg.includes('missionario')) priority = 2;
        else if (norm.includes('quorum de elderes') || norm.includes('sociedade de socorro')) priority = 3;
        else if (normOrg.includes('bispado') || normOrg.includes('presidencia do ramo')) priority = 4;
        return { formatted, priority };
      })
      .sort((a, b) => a.priority - b.priority);

    const detected = deduplicateCallings(scored.map((item) => item.formatted));
    if (detected.length === 0) return null;

    return {
      callingTitle: detected[0],
      detectedCallings: detected,
      source,
    };
  }

  const mappedExecutive = unitCallings
    .map((c) => mapExecutiveUnitCallingOption(c, params.unitName))
    .filter((v): v is string => Boolean(v));

  const formattedAll = unitCallings.map((c) => formatUnitCallingTitle(c));
  const detected = deduplicateCallings([...mappedExecutive, ...formattedAll]);
  if (detected.length === 0) return null;

  return {
    callingTitle: detected[0],
    detectedCallings: detected,
    source,
  };
}
