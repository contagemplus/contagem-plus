import assert from 'node:assert';
import { test, beforeEach } from 'node:test';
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
