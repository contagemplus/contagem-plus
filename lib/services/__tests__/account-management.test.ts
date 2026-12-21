import assert from 'node:assert';
import { test, beforeEach } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { db } from '../../storage';
import {
  generateSuggestedUsername,
  isValidUsernameFormat,
  isUsernameAvailable,
  isMemberAccountActive,
  createPendingAccount,
  getInviteByToken,
  activateAccount,
  formatInviteCopyMessage,
  verifyUserPassword,
  getStakePresidencyCounselors,
  listAssignedResponsibilities,
  deleteGeneratedInvite,
  updateUserAccount,
  deactivateUserAccount,
  reactivateUserAccount,
  createPasswordResetToken,
  getPasswordResetByToken,
  resetAccountPassword,
  formatPasswordResetCopyMessage,
  ensureDefaultLeaderAccounts,
  regenerateAccountInvite,
  findInactiveAccountByMemberId,
} from '../account-management';

beforeEach(() => {
  db.resetDemoData();
});

test('generateSuggestedUsername gera primeiroNome.ultimoSobrenome em minúsculas e sem acento', () => {
  assert.strictEqual(generateSuggestedUsername('Vinícius Gonçalves Lopes'), 'vinicius.lopes');
  assert.strictEqual(generateSuggestedUsername('Samuel Vilchez Gonçalves'), 'samuel.goncalves');
  assert.strictEqual(generateSuggestedUsername('João da Silva'), 'joao.silva');
  assert.strictEqual(generateSuggestedUsername('Maria'), 'maria');
});

test('isValidUsernameFormat valida caracteres e separadores', () => {
  assert.strictEqual(isValidUsernameFormat('vinicius.lopes'), true);
  assert.strictEqual(isValidUsernameFormat('vinicius.goncalves'), true);
  assert.strictEqual(isValidUsernameFormat('joao123'), true);
  assert.strictEqual(isValidUsernameFormat('vinicius lopes'), false); // sem espaço
  assert.strictEqual(isValidUsernameFormat('vinicius@lopes'), false); // sem caracteres especiais
  assert.strictEqual(isValidUsernameFormat('vi'), false); // mínimo 3 chars
  assert.strictEqual(isValidUsernameFormat('.vinicius'), false); // não iniciar com ponto
});

test('isUsernameAvailable detecta usuários existentes no sistema', () => {
  assert.strictEqual(isUsernameAvailable('barreiro'), false);
  assert.strictEqual(isUsernameAvailable('estaca'), false);
  assert.strictEqual(isUsernameAvailable('usuario.novo.123'), true);
});

test('getStakePresidencyCounselors retorna primeiro e segundo conselheiro ou Não registrado quando vazio', () => {
  const counselors = getStakePresidencyCounselors('s1');
  assert.ok(counselors.firstCounselor);
  assert.ok(counselors.secondCounselor);
  assert.strictEqual(counselors.firstCounselor.title, 'Primeiro Conselheiro da Estaca');
  assert.strictEqual(counselors.secondCounselor.title, 'Segundo Conselheiro da Estaca');
  assert.strictEqual(counselors.firstCounselor.name, 'Não registrado');
  assert.strictEqual(counselors.secondCounselor.name, 'Não registrado');
});

test('listAssignedResponsibilities retorna vazio quando não há contas com responsabilidades e mapeia contas ativas', () => {
  // Inicialmente vazio (sem registros fixos)
  const initial = listAssignedResponsibilities();
  assert.deepStrictEqual(initial, {});

  // Cria conta de Sumo Conselheiro com responsabilidades
  createPendingAccount({
    memberId: 'mem_sumo_1',
    memberName: 'Roberto Alves',
    memberUnitId: 'u2',
    memberUnitName: 'Ala Eldorado',
    username: 'roberto.alves',
    accessArea: 'estaca',
    callingTitle: 'Sumo Conselheiro',
    highCouncilDetails: {
      responsibleUnitId: 'u2',
      responsibleUnitName: 'Ala Eldorado',
      assignmentType: 'unidade',
      responsibleCounselorTitle: 'Primeiro Conselheiro da Estaca',
      responsibleCounselorName: 'Não registrado',
      responsibilities: ['VA1', 'Obra Missionária'],
      isAuditor: false,
    },
  });

  const updated = listAssignedResponsibilities();
  assert.ok(updated['VA1']);
  assert.ok(updated['Obra Missionária']);
  assert.strictEqual(updated['VA1'].memberName, 'Roberto Alves');
  assert.strictEqual(updated['Obra Missionária'].memberName, 'Roberto Alves');
});

test('fluxo completo de criação de convite e ativação de conta', () => {
  const input = {
    memberId: 'mem_test_1',
    memberName: 'Lucas Silva Pereira',
    memberUnitId: 'u1',
    memberUnitName: 'Ala Barreiro',
    username: 'lucas.pereira',
    phone: '31 98888-7777',
    supportDate: '2026-05-10',
    accessArea: 'unidade' as const,
    callingTitle: 'Bispo',
    unitId: 'u1',
  };

  // 1. Cria conta pendente e convite
  const { account, invite } = createPendingAccount(input);
  assert.strictEqual(account.username, 'lucas.pereira');
  assert.strictEqual(account.status, 'pending');
  assert.strictEqual(invite.status, 'Pendente');
  assert.ok(invite.token);

  // Regra: membro agora tem conta pendente/ativa
  assert.strictEqual(isMemberAccountActive('mem_test_1'), true);

  // Tentativa de duplicar conta para o mesmo membro deve falhar
  assert.throws(() => {
    createPendingAccount(input);
  }, /já possui uma conta ativa/);

  // Formato da mensagem copiada
  const copyText = formatInviteCopyMessage(invite.token, invite.expiresAt, 'https://contagem.plus');
  assert.match(copyText, /Utilize o link abaixo para concluir a criação da sua conta:/);
  assert.match(copyText, /https:\/\/contagem\.plus\/convite\//);
  assert.match(copyText, /Este convite expira hoje às/);

  // 2. Consulta convite
  const found = getInviteByToken(invite.token);
  assert.ok(found);
  assert.strictEqual(found.account.memberName, 'Lucas Silva Pereira');

  // 3. Ativação de conta
  const { account: activatedAcc, invite: usedInvite } = activateAccount(invite.token, {
    email: 'lucas.pereira@exemplo.com',
    password: 'SenhaForte123@',
  });

  assert.strictEqual(activatedAcc.status, 'active');
  assert.strictEqual(usedInvite.status, 'Utilizado');
  assert.ok(activatedAcc.passwordHash);

  // Não deve permitir reutilizar o convite
  assert.throws(() => {
    activateAccount(invite.token, {
      email: 'outro@exemplo.com',
      password: 'OutraSenha123',
    });
  }, /já foi utilizado/);

  // 4. Verificação de senha
  assert.strictEqual(verifyUserPassword('lucas.pereira', 'SenhaForte123@'), true);
  assert.strictEqual(verifyUserPassword('lucas.pereira', 'SenhaErrada'), false);

  // Usuários padrão continuam funcionando com 1234
  assert.strictEqual(verifyUserPassword('barreiro', '1234'), true);
  assert.strictEqual(verifyUserPassword('barreiro', 'errada'), false);
});

test('deleteGeneratedInvite exclui convite e remove conta pendente associada', () => {
  const { account, invite } = createPendingAccount({
    memberId: 'mem_del_1',
    memberName: 'Marcos Paulo Teste',
    memberUnitId: 'u1',
    memberUnitName: 'Ala Barreiro',
    username: 'marcos.teste',
    accessArea: 'unidade',
    callingTitle: 'Secretário da Ala',
    unitId: 'u1',
  });

  assert.strictEqual(db.getUserInvites().length, 1);
  assert.strictEqual(db.getUserAccounts().length, 1);
  assert.strictEqual(isMemberAccountActive('mem_del_1'), true);

  const deleted = deleteGeneratedInvite(invite.id);
  assert.strictEqual(deleted, true);

  assert.strictEqual(db.getUserInvites().length, 0);
  assert.strictEqual(db.getUserAccounts().length, 0);
  assert.strictEqual(isMemberAccountActive('mem_del_1'), false);
  assert.strictEqual(isUsernameAvailable('marcos.teste'), true);
});

test('updateUserAccount, deactivateUserAccount e reactivateUserAccount gerenciam o ciclo de vida e impedem login inativo', () => {
  const { account, invite } = createPendingAccount({
    memberId: 'mem_lifecycle_1',
    memberName: 'Gabriel Almeida Santos',
    memberUnitId: 'u1',
    memberUnitName: 'Ala Barreiro',
    username: 'gabriel.santos',
    phone: '(31) 91111-2222',
    supportDate: '01/01/2026',
    accessArea: 'unidade',
    callingTitle: '1º Conselheiro',
    unitId: 'u1',
  });

  activateAccount(invite.token, {
    email: 'gabriel@exemplo.com',
    password: 'MinhaSenhaSegura123',
  });

  // Login inicial deve funcionar
  assert.strictEqual(verifyUserPassword('gabriel.santos', 'MinhaSenhaSegura123'), true);

  // 1. Atualização de dados
  const updated = updateUserAccount(account.id, {
    phone: '(31) 99999-8888',
    supportDate: '15/02/2026',
    callingTitle: 'Bispo',
  });

  assert.strictEqual(updated.phone, '(31) 99999-8888');
  assert.strictEqual(updated.supportDate, '15/02/2026');
  assert.strictEqual(updated.callingTitle, 'Bispo');

  const reloaded = db.getUserAccount(account.id);
  assert.strictEqual(reloaded?.callingTitle, 'Bispo');

  // 2. Desativação de conta (remover acesso)
  const deactivated = deactivateUserAccount(account.id);
  assert.strictEqual(deactivated, true);

  const inactiveAccount = db.getUserAccount(account.id);
  assert.strictEqual(inactiveAccount?.status, 'inactive');

  // Conta inativa NÃO deve conseguir logar
  assert.strictEqual(verifyUserPassword('gabriel.santos', 'MinhaSenhaSegura123'), false);

  // 3. Reativação de conta
  const reactivated = reactivateUserAccount(account.id);
  assert.strictEqual(reactivated, true);

  const activeAgain = db.getUserAccount(account.id);
  assert.strictEqual(activeAgain?.status, 'active');

  // Conta reativada volta a conseguir logar normalmente
  assert.strictEqual(verifyUserPassword('gabriel.santos', 'MinhaSenhaSegura123'), true);
});

test('fluxo completo de redefinição de senha com link temporário de 30 minutos', () => {
  const { account, invite } = createPendingAccount({
    memberId: 'mem_reset_1',
    memberName: 'Matheus Costa Lima',
    memberUnitId: 'u1',
    memberUnitName: 'Ala Barreiro',
    username: 'matheus.costa',
    accessArea: 'unidade',
    callingTitle: 'Secretário Executivo',
    unitId: 'u1',
  });

  activateAccount(invite.token, {
    email: 'matheus.costa@exemplo.com',
    password: 'SenhaAntiga123',
  });

  // Confirma senha antiga funcionando
  assert.strictEqual(verifyUserPassword('matheus.costa', 'SenhaAntiga123'), true);

  // 1. Criação do token de redefinição pelo líder
  const { resetToken } = createPasswordResetToken(account.id);
  assert.ok(resetToken.token);
  assert.strictEqual(resetToken.username, 'matheus.costa');
  assert.strictEqual(resetToken.email, 'matheus.costa@exemplo.com');
  assert.strictEqual(resetToken.status, 'Pendente');

  // Verifica que expira em ~30 minutos
  const diffMinutes = (new Date(resetToken.expiresAt).getTime() - new Date(resetToken.createdAt).getTime()) / (60 * 1000);
  assert.strictEqual(Math.round(diffMinutes), 30);

  // Mensagem pré-escrita para cópia
  const copyMsg = formatPasswordResetCopyMessage(resetToken.token, resetToken.expiresAt, 'https://contagem.plus');
  assert.match(copyMsg, /Utilize o link abaixo para redefinir sua senha de acesso ao Contagem\+:/);
  assert.match(copyMsg, /https:\/\/contagem\.plus\/redefinir-senha\//);
  assert.match(copyMsg, /Este link é temporário e expira em 30 minutos/);

  // 2. Consulta do link público
  const found = getPasswordResetByToken(resetToken.token);
  assert.ok(found);
  assert.strictEqual(found.account.memberName, 'Matheus Costa Lima');
  assert.strictEqual(found.resetToken.email, 'matheus.costa@exemplo.com');

  // 3. Redefinição de senha com validação
  assert.throws(() => {
    resetAccountPassword(resetToken.token, '123'); // < 6 chars
  }, /mínimo 6 caracteres/);

  const resetResult = resetAccountPassword(resetToken.token, 'NovaSenhaSegura456');
  assert.strictEqual(resetResult.resetToken.status, 'Utilizado');
  assert.ok(resetResult.resetToken.usedAt);

  // 4. Nova senha funciona no login e antiga é rejeitada
  assert.strictEqual(verifyUserPassword('matheus.costa', 'NovaSenhaSegura456'), true);
  assert.strictEqual(verifyUserPassword('matheus.costa', 'SenhaAntiga123'), false);

  // 5. Link utilizado não pode mais ser reutilizado
  assert.throws(() => {
    resetAccountPassword(resetToken.token, 'OutraSenha789');
  }, /já foi utilizado/);
});

test('link de redefinição de senha expirado após 30 minutos é rejeitado', () => {
  const { account, invite } = createPendingAccount({
    memberId: 'mem_reset_exp_1',
    memberName: 'Lucas Expirado',
    memberUnitId: 'u1',
    memberUnitName: 'Ala Barreiro',
    username: 'lucas.expirado',
    accessArea: 'unidade',
    callingTitle: 'Líder',
    unitId: 'u1',
  });

  activateAccount(invite.token, {
    email: 'lucas@exemplo.com',
    password: 'SenhaOriginal123',
  });

  const { resetToken } = createPasswordResetToken(account.id);

  // Simula expiração (passado de 31 minutos)
  resetToken.expiresAt = new Date(Date.now() - 60 * 1000).toISOString();
  db.savePasswordResetToken(resetToken);

  const found = getPasswordResetByToken(resetToken.token);
  assert.ok(found);
  assert.strictEqual(found.resetToken.status, 'Expirado');

  assert.throws(() => {
    resetAccountPassword(resetToken.token, 'TentativaNova123');
  }, /expirou/);
});

test('activateAccount sincroniza o chamado da unidade quando ativado para líder de unidade', () => {
  db.saveUnitCalling({
    id: 'cal_sec_u1',
    unitId: 'u1',
    organization: 'Bispado e Secretários',
    title: 'Secretário da Ala',
    createdAt: '',
    updatedAt: '',
  });

  const { invite } = createPendingAccount({
    memberId: 'mem_sec_1',
    memberName: 'Rafael Costa',
    memberUnitId: 'u1',
    memberUnitName: 'Ala Barreiro',
    username: 'rafael.costa',
    accessArea: 'unidade',
    callingTitle: 'Secretário',
    unitId: 'u1',
  });

  activateAccount(invite.token, {
    email: 'rafael@exemplo.com',
    password: 'SenhaSegura123',
  });

  const synced = db.getUnitCallings('u1').find((c) => c.id === 'cal_sec_u1');
  assert.strictEqual(synced?.memberId, 'mem_sec_1');
  assert.strictEqual(synced?.memberName, 'Rafael Costa');
});

test('updateUserAccount permite migrar líder entre Estaca e Unidade preservando login e senha', () => {
  // Prepara chamado de Bispo na u2 para validar sincronização após migração
  db.saveUnitCalling({
    id: 'cal_bispo_u2_mig',
    unitId: 'u2',
    organization: 'Bispado e Secretários',
    title: 'Bispo',
    createdAt: '',
    updatedAt: '',
  });

  // 1. Cria e ativa conta na Estaca (Sumo Conselheiro)
  const { account, invite } = createPendingAccount({
    memberId: 'mem_mig_1',
    memberName: 'Henrique Oliveira Santos',
    memberUnitId: 'u2',
    memberUnitName: 'Ala Eldorado',
    username: 'henrique.santos',
    accessArea: 'estaca',
    callingTitle: 'Sumo Conselheiro',
    highCouncilDetails: {
      responsibleUnitId: 'u2',
      responsibleUnitName: 'Ala Eldorado',
      assignmentType: 'unidade',
      responsibleCounselorTitle: 'Primeiro Conselheiro da Estaca',
      responsibleCounselorName: 'Não registrado',
      responsibilities: ['VA1', 'Obra Missionária'],
      isAuditor: true,
    },
  });

  activateAccount(invite.token, {
    email: 'henrique@exemplo.com',
    password: 'SenhaForte123',
  });

  // 2. Migra da Estaca para Unidade (Bispo em u2) usando a mesma conta
  const migratedToUnit = updateUserAccount(account.id, {
    accessArea: 'unidade',
    unitId: 'u2',
    callingTitle: 'Bispo',
  });

  assert.strictEqual(migratedToUnit.id, account.id);
  assert.strictEqual(migratedToUnit.username, 'henrique.santos');
  assert.strictEqual(migratedToUnit.email, 'henrique@exemplo.com');
  assert.strictEqual(migratedToUnit.accessArea, 'unidade');
  assert.strictEqual(migratedToUnit.unitId, 'u2');
  assert.strictEqual(migratedToUnit.callingTitle, 'Bispo');
  assert.strictEqual(migratedToUnit.highCouncilDetails, undefined);
  assert.strictEqual(verifyUserPassword('henrique.santos', 'SenhaForte123'), true);

  const authUserUnit = db.getUser('henrique.santos');
  assert.strictEqual(authUserUnit?.role, 'unidade');
  assert.strictEqual(authUserUnit?.unitId, 'u2');

  const syncedCalling = db.getUnitCallings('u2').find((c) => c.id === 'cal_bispo_u2_mig');
  assert.strictEqual(syncedCalling?.memberId, 'mem_mig_1');
  assert.strictEqual(syncedCalling?.memberName, 'Henrique Oliveira Santos');

  // 3. Migra de volta da Unidade para a Estaca (Sumo Conselheiro) mantendo a mesma conta
  const migratedToStake = updateUserAccount(account.id, {
    accessArea: 'estaca',
    callingTitle: 'Sumo Conselheiro',
    highCouncilDetails: {
      responsibleUnitId: 'u1',
      responsibleUnitName: 'Ala Barreiro',
      assignmentType: 'unidade',
      responsibleCounselorTitle: 'Segundo Conselheiro da Estaca',
      responsibleCounselorName: 'Não registrado',
      responsibilities: ['VA2'],
      isAuditor: false,
    },
  });

  assert.strictEqual(migratedToStake.accessArea, 'estaca');
  assert.strictEqual(migratedToStake.unitId, undefined);
  assert.strictEqual(migratedToStake.callingTitle, 'Sumo Conselheiro');
  assert.strictEqual(migratedToStake.highCouncilDetails?.responsibleUnitId, 'u1');

  const authUserStake = db.getUser('henrique.santos');
  assert.strictEqual(authUserStake?.role, 'estaca');
  assert.strictEqual(authUserStake?.unitId, 'u1');
});

test('página /estaca/gestao/contas/editar inclui troca de área acima do chamado, confirmação ao salvar e zero dark:*', () => {
  const editarPagePath = path.join(
    process.cwd(),
    'app',
    '(app)',
    'estaca',
    'gestao',
    'contas',
    'editar',
    'page.tsx'
  );
  const source = fs.readFileSync(editarPagePath, 'utf8');

  assert.match(source, /handleEditAreaChange/);
  assert.match(source, /editUnitSelectId/);
  assert.match(source, /Confirmar alterações\?/);
  assert.match(source, /Confirmar e salvar/);
  assert.doesNotMatch(source, /\bdark:/);

  const editAreaPos = source.indexOf('id={editAreaSelectId}');
  const callingSelectPos = source.indexOf('id={callingSelectId}');
  assert.ok(editAreaPos > 0 && callingSelectPos > editAreaPos, 'Área de atuação deve aparecer acima de Chamado');
});

test('activateAccount faz trim da senha, normaliza e-mail e verifyUserPassword bloqueia conta pending', () => {
  const { account, invite } = createPendingAccount({
    memberId: 'mem_trim_1',
    memberName: 'Pedro Henrique Alves',
    memberUnitId: 'u1',
    memberUnitName: 'Ala Barreiro',
    username: 'pedro.alves',
    accessArea: 'unidade',
    callingTitle: 'Secretário da Ala',
    unitId: 'u1',
  });

  // Conta pendente nunca deve conseguir logar (nem com senha padrão '1234')
  assert.strictEqual(verifyUserPassword('pedro.alves', '1234'), false);

  const { account: activated } = activateAccount(invite.token, {
    email: '  PEDRO.Alves@Exemplo.COM ',
    password: '  SenhaTrim123  ',
  });

  assert.strictEqual(activated.id, account.id);
  assert.strictEqual(activated.email, 'pedro.alves@exemplo.com');
  assert.strictEqual(verifyUserPassword('pedro.alves', 'SenhaTrim123'), true);
});

test('resetAccountPassword sincroniza db.saveUser quando registro de login está ausente e bloqueia conta inativa', () => {
  const defaults = ensureDefaultLeaderAccounts();
  assert.ok(defaults.length > 0);

  db.saveUserAccount({
    id: 'acc_sync_manual',
    memberId: 'mem_sync_manual',
    memberName: 'Daniela Souza',
    memberUnitId: 'u1',
    memberUnitName: 'Ala Barreiro',
    username: 'daniela.souza',
    accessArea: 'estaca',
    callingTitle: 'Secretária',
    stakeId: 'stake_contagem',
    email: 'daniela@exemplo.com',
    passwordHash: 'h_old',
    status: 'active',
    createdAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-01-01T10:00:00.000Z',
  });
  assert.strictEqual(
    db.getUsers().find((u) => u.username === 'daniela.souza'),
    undefined
  );

  const { resetToken } = createPasswordResetToken('acc_sync_manual');
  resetAccountPassword(resetToken.token, 'NovaSenhaLider123');

  assert.strictEqual(verifyUserPassword('daniela.souza', 'NovaSenhaLider123'), true);
  const syncedUser = db.getUsers().find((u) => u.username === 'daniela.souza');
  assert.ok(syncedUser);
  assert.strictEqual(syncedUser.role, 'estaca');

  deactivateUserAccount('acc_sync_manual');
  assert.throws(() => createPasswordResetToken('acc_sync_manual'), /desativada/);
});

test('regenerateAccountInvite cancela convite pendente anterior e gera novo link válido por 2 horas', () => {
  const { account, invite: firstInvite } = createPendingAccount({
    memberId: 'mem_regen_1',
    memberName: 'Thiago Martins',
    memberUnitId: 'u2',
    memberUnitName: 'Ala Eldorado',
    username: 'thiago.martins',
    accessArea: 'unidade',
    callingTitle: '2º Conselheiro',
    unitId: 'u2',
  });

  const { invite: secondInvite } = regenerateAccountInvite(account.id);
  assert.notStrictEqual(secondInvite.token, firstInvite.token);
  assert.strictEqual(secondInvite.status, 'Pendente');

  const reloadedFirst = db.getUserInvite(firstInvite.token);
  assert.strictEqual(reloadedFirst?.status, 'Cancelado');

  const activeLookup = getInviteByToken(secondInvite.token);
  assert.ok(activeLookup);
  assert.strictEqual(activeLookup.invite.status, 'Pendente');
});

test('syncAccountUnitCalling suporta 1º Conselheiro, limpa chamado ao desativar/migrar, revoga tokens pendentes e sincroniza telefone', () => {
  db.saveMember({
    id: 'mem_sync_tel_1',
    unitId: 'u1',
    fullName: 'André Luiz Ferreira',
    gender: 'M',
    birthDate: '1988-04-12',
    participatesInAttendance: true,
    memberStatus: 'membro',
    phone: '(31) 91234-5678',
    createdAt: '',
    updatedAt: '',
  });
  db.saveUnitCalling({
    id: 'cal_1c_u1',
    unitId: 'u1',
    organization: 'Bispado e Secretários',
    title: 'Primeiro Conselheiro no Bispado',
    createdAt: '',
    updatedAt: '',
  });

  const { account, invite } = createPendingAccount({
    memberId: 'mem_sync_tel_1',
    memberName: 'André Luiz Ferreira',
    memberUnitId: 'u1',
    memberUnitName: 'Ala Barreiro',
    username: 'andre.ferreira',
    accessArea: 'unidade',
    callingTitle: '1º Conselheiro',
    unitId: 'u1',
  });

  activateAccount(invite.token, {
    email: 'andre@exemplo.com',
    password: 'SenhaSegura123',
  });

  // 1º Conselheiro deve sincronizar com o chamado na unidade
  const afterActivate = db.getUnitCallings('u1').find((c) => c.id === 'cal_1c_u1');
  assert.strictEqual(afterActivate?.memberId, 'mem_sync_tel_1');

  // Atualizar telefone sincroniza com o membro; migrar para Estaca limpa chamado na unidade
  updateUserAccount(account.id, {
    phone: '(31) 99999-0000',
    accessArea: 'estaca',
    callingTitle: 'Secretário',
  });
  assert.strictEqual(db.getMember('mem_sync_tel_1')?.phone, '31999990000');
  const afterMigrate = db.getUnitCallings('u1').find((c) => c.id === 'cal_1c_u1');
  assert.strictEqual(afterMigrate?.memberId, undefined);

  // Volta para unidade e cria token de recuperação pendente, depois desativa a conta
  updateUserAccount(account.id, {
    accessArea: 'unidade',
    unitId: 'u1',
    callingTitle: '1º Conselheiro',
  });
  assert.strictEqual(
    db.getUnitCallings('u1').find((c) => c.id === 'cal_1c_u1')?.memberId,
    'mem_sync_tel_1'
  );

  const { resetToken } = createPasswordResetToken(account.id);
  assert.strictEqual(resetToken.status, 'Pendente');

  deactivateUserAccount(account.id);

  assert.strictEqual(
    db.getUnitCallings('u1').find((c) => c.id === 'cal_1c_u1')?.memberId,
    undefined
  );
  assert.strictEqual(db.getPasswordResetToken(resetToken.token)?.status, 'Expirado');
  assert.strictEqual(findInactiveAccountByMemberId('mem_sync_tel_1')?.id, account.id);
});
