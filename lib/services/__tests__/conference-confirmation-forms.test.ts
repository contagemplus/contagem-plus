import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { db } from '../../storage';
import { CONTAGEM_STAKE_ID } from '../stakes';
import {
  createStakeConference,
  createStakeConferenceSession,
  saveStakeConferenceTransmission,
} from '../stake-conferences';
import {
  applyConfirmedBirthDateToMember,
  createDefaultConferenceFormFields,
  createOrUpdateConferenceForm,
  deleteConferenceForm,
  deleteConferenceResponse,
  ensureSystemConferenceFormFields,
  getConferenceFormExpirationInfo,
  getConferenceTransmissionUnitNames,
  getEffectiveConferenceFormStatus,
  isConferenceFormExpired,
  listConferenceForms,
  listConferenceResponses,
  parseAndValidateBrazilianBirthDate,
  sanitizePublicHttpUrl,
  submitPublicConferenceForm,
  suggestOrganizationFromBirthDate,
  syncConferenceFormsTransmissionUnits,
  toggleConferenceFormStatus,
  toPublicConferenceForm,
  validateConferenceFormSubmission,
} from '../conference-confirmation-forms';
import {
  checkRateLimit,
  createAdminSessionToken,
  detectImageMimeFromBuffer,
  resetRateLimitsForTests,
  verifyAdminSessionToken,
} from '../../server/conference-forms-security';
import {
  resolveServerFormMemberByRef,
  searchServerFormDirectory,
} from '../../server/conference-forms-store';
import {
  buildConferenceResponseCallingsMap,
  classifyCallingCategory,
} from '../conference-confirmation-callings';
import {
  buildConferenceThemeBackgroundOptions,
  buildConferenceThemeCssVars,
  clampImagePosition,
  getContrastRatio,
  normalizeHexColor,
} from '../conference-form-theme';
import { buildConferenceConfirmationsExcelWorkbook } from '../../export/excel/conference-confirmations-generator';
import { selectConferenceOgImagePath } from '../../utils/image-optimization';
import { resolveMemberAttendanceGroup } from '../../utils';
import type { Member, User } from '../../types';

const leaderUser: User = {
  id: 'u_stake_leader',
  username: 'estaca',
  role: 'estaca',
  stakeId: CONTAGEM_STAKE_ID,
};

function getFutureDateIso(daysAhead: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

describe('Conference Confirmation Forms Service', () => {
  beforeEach(() => {
    db.resetDemoData();
    resetRateLimitsForTests();
  });

  it('1. createDefaultConferenceFormFields gera Unidade, Nome completo, Data de nascimento e Organização na ordem oficial', () => {
    const fields = createDefaultConferenceFormFields(['Ala Eldorado', 'Ala Barreiro']);
    assert.equal(fields.length, 4);

    assert.equal(fields[0].systemRole, 'unit');
    assert.equal(fields[0].type, 'select');
    assert.equal(fields[0].required, true);
    assert.deepEqual(fields[0].options, [
      'Ala Barreiro',
      'Ala Eldorado',
      'Visitante / Outra unidade',
    ]);

    assert.equal(fields[1].systemRole, 'full_name');
    assert.equal(fields[1].type, 'short_text');
    assert.equal(fields[1].required, true);

    assert.equal(fields[2].systemRole, 'birth_date');
    assert.equal(fields[2].type, 'birth_date');
    assert.equal(fields[2].required, true);

    assert.equal(fields[3].systemRole, 'organization');
    assert.equal(fields[3].type, 'select');
    assert.equal(fields[3].required, false);
  });

  it('2. ensureSystemConferenceFormFields migra formulário V1 mantendo ordem dos líderes e bloqueando tipos estruturais', () => {
    const legacyFields = [
      { id: 'field_full_name', label: 'Nome completo', type: 'paragraph' as const, required: false, systemRole: 'full_name' as const },
      { id: 'field_unit', label: 'Unidade', type: 'short_text' as const, required: true, systemRole: 'unit' as const },
      { id: 'field_custom', label: 'Carona?', type: 'short_text' as const, required: false },
      { id: 'field_organization', label: 'Organização', type: 'short_text' as const, required: false, systemRole: 'organization' as const },
    ];

    const normalized = ensureSystemConferenceFormFields(legacyFields, ['Ala Barreiro']);
    assert.equal(normalized.length, 5);
    assert.equal(normalized[0].systemRole, 'full_name');
    assert.equal(normalized[0].type, 'short_text');
    assert.equal(normalized[0].required, true);
    assert.equal(normalized[1].systemRole, 'unit');
    assert.equal(normalized[1].type, 'select');
    assert.equal(normalized[3].systemRole, 'birth_date');
    assert.equal(normalized[3].type, 'birth_date');
    assert.equal(normalized[4].systemRole, 'organization');
    assert.equal(normalized[4].type, 'select');
  });

  it('3. cria formulário para sessão individual, remove diretório da projeção pública e registra envio com nascimento válido', async () => {
    const conf = createStakeConference(CONTAGEM_STAKE_ID, {
      title: 'Conferência Semestral',
      year: 2026,
      month: 11,
      semester: 'second',
    });
    const session = createStakeConferenceSession(conf.id, {
      title: 'Sessão Geral de Domingo',
      type: 'general_session',
      date: getFutureDateIso(10),
      startTime: '10:00',
    });

    const form = createOrUpdateConferenceForm(
      {
        stakeId: CONTAGEM_STAKE_ID,
        conferenceId: conf.id,
        title: 'Confirmação Domingo',
        headerImageUrl: '/api/conference-forms/image/img_header_test.jpg',
        sessionIds: [session.id],
        fields: createDefaultConferenceFormFields(['Ala Barreiro']),
      },
      leaderUser
    );

    assert.equal(form.sessionsSnapshot.length, 1);
    assert.ok((form.unitDirectorySnapshot || []).length > 0);

    const pub = toPublicConferenceForm(form);
    assert.equal('stakeId' in pub, false);
    assert.equal('conferenceId' in pub, false);
    assert.equal('unitDirectorySnapshot' in pub, false);
    assert.equal(pub.headerImageUrl, '/api/conference-forms/image/img_header_test.jpg');

    const res = await submitPublicConferenceForm(form.token, {
      selectedSessionIds: [],
      answers: {
        field_unit: 'Ala Barreiro',
        field_full_name: 'Ana Carolina Souza',
        field_birth_date: '15/05/1994',
        field_organization: 'Sociedade de Socorro',
      },
    });

    assert.equal(res.ok, true);
    assert.equal(res.confirmedSessions?.length, 1);

    const list = listConferenceResponses(conf.id, form.id);
    assert.equal(list.length, 1);
    assert.equal(list[0].memberName, 'Ana Carolina Souza');
    assert.equal(list[0].unitName, 'Ala Barreiro');
    assert.equal(list[0].organization, 'Sociedade de Socorro');
    assert.equal(list[0].birthDateIso, '1994-05-15');
    assert.deepEqual(list[0].selectedSessionIds, [session.id]);
  });

  it('4. formulário com múltiplas sessões exige ao menos 1 sessão e valida datas inválidas', async () => {
    const conf = createStakeConference(CONTAGEM_STAKE_ID, {
      title: 'Conferência Completa',
      year: 2026,
      month: 11,
      semester: 'second',
    });
    const sLeadership = createStakeConferenceSession(conf.id, {
      title: 'Sessão de Liderança',
      type: 'leadership_session',
      date: getFutureDateIso(9),
      startTime: '16:00',
    });
    const sGeneral = createStakeConferenceSession(conf.id, {
      title: 'Sessão Geral',
      type: 'general_session',
      date: getFutureDateIso(10),
      startTime: '10:00',
    });

    const fields = [
      ...createDefaultConferenceFormFields(['Ala Barreiro']),
      {
        id: 'field_carona',
        label: 'Precisa de transporte?',
        type: 'single_choice' as const,
        required: true,
        options: ['Não', 'Sim'],
      },
    ];

    const form = createOrUpdateConferenceForm(
      {
        stakeId: CONTAGEM_STAKE_ID,
        conferenceId: conf.id,
        title: 'Confirmação Geral',
        sessionIds: [sLeadership.id, sGeneral.id],
        fields,
      },
      leaderUser
    );

    const missingSession = validateConferenceFormSubmission(form, [], {
      field_unit: 'Ala Barreiro',
      field_full_name: 'Carlos Henrique',
      field_birth_date: '10/08/1990',
      field_carona: 'Não',
    });
    assert.equal(missingSession.valid, false);

    const invalidDate = validateConferenceFormSubmission(form, [sGeneral.id], {
      field_unit: 'Ala Barreiro',
      field_full_name: 'Carlos Henrique',
      field_birth_date: '31/02/1990',
      field_carona: 'Não',
    });
    assert.equal(invalidDate.valid, false);

    const submitOk = await submitPublicConferenceForm(form.token, {
      selectedSessionIds: [sLeadership.id, sGeneral.id],
      answers: {
        field_unit: 'Ala Barreiro',
        field_full_name: 'Carlos Henrique',
        field_birth_date: '10/08/1990',
        field_carona: 'Sim',
      },
    });
    assert.equal(submitOk.ok, true);
    assert.equal(submitOk.confirmedSessions?.length, 2);

    const savedResponses = listConferenceResponses(conf.id);
    assert.equal(savedResponses.length, 1);
    assert.deepEqual(savedResponses[0].selectedSessionIds, [sLeadership.id, sGeneral.id]);

    const closed = toggleConferenceFormStatus(conf.id, form.id, leaderUser);
    assert.equal(closed.status, 'closed');

    const submitClosed = await submitPublicConferenceForm(form.token, {
      selectedSessionIds: [sGeneral.id],
      answers: {
        field_unit: 'Ala Barreiro',
        field_full_name: 'Outro Membro',
        field_birth_date: '10/08/1990',
        field_carona: 'Não',
      },
    });
    assert.equal(submitClosed.ok, false);

    deleteConferenceResponse(savedResponses[0].id, CONTAGEM_STAKE_ID, leaderUser);
    assert.equal(listConferenceResponses(conf.id).length, 0);

    deleteConferenceForm(conf.id, form.id, CONTAGEM_STAKE_ID, leaderUser);
    assert.equal(listConferenceForms(conf.id).length, 0);
  });

  it('5. suggestOrganizationFromBirthDate resolve Primária sem gênero e demais organizações com gênero implícito', () => {
    const refDate = new Date(2026, 11, 2, 12, 0, 0);
    assert.equal(suggestOrganizationFromBirthDate('10/04/2018', null, refDate), 'Primária');
    assert.equal(suggestOrganizationFromBirthDate('10/04/2011', 'M', refDate), 'Quóruns do Sacerdócio Aarônico');
    assert.equal(suggestOrganizationFromBirthDate('10/04/2011', 'F', refDate), 'Moças');
    assert.equal(suggestOrganizationFromBirthDate('10/04/1995', 'M', refDate), 'Quórum de Élderes');
    assert.equal(suggestOrganizationFromBirthDate('10/04/1995', 'F', refDate), 'Sociedade de Socorro');
    // Visitante/não listado com >= 12 anos e sem gênero não recebe sugestão automática
    assert.equal(suggestOrganizationFromBirthDate('10/04/1995', null, refDate), null);

    const parsedInvalid = parseAndValidateBrazilianBirthDate('30/02/2000', refDate);
    assert.equal(parsedInvalid.valid, false);
    const parsedFuture = parseAndValidateBrazilianBirthDate('10/01/2035', refDate);
    assert.equal(parsedFuture.valid, false);
  });

  it('6. applyConfirmedBirthDateToMember substitui sempre a data de nascimento e calcula organização interna por idade/gênero sem gravar a escolha do formulário', () => {
    const units = db.getUnitsByStake(CONTAGEM_STAKE_ID);
    const targetUnit = units[0];
    assert.ok(targetUnit);

    const member: Member = {
      id: 'm_conf_birth_test',
      unitId: targetUnit.id,
      fullName: 'João Pedro Almeida',
      gender: 'M',
      birthDay: 20,
      birthMonth: 6,
      // Sem birthYear e com override manual antigo proposital
      attendanceGroup: 'Primária',
      participatesInAttendance: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    db.saveMember(member);

    const applied = applyConfirmedBirthDateToMember({
      id: 'cresp_test_1',
      formId: 'cform_1',
      formToken: 'tok_1',
      conferenceId: 'conf_1',
      stakeId: CONTAGEM_STAKE_ID,
      memberName: member.fullName,
      unitName: targetUnit.name,
      // Usuário escolheu "Visitante / Outro" no formulário
      organization: 'Visitante / Outro',
      matchedMemberId: member.id,
      birthDateIso: '2000-03-14',
      selectedSessionIds: ['s1'],
      answers: {},
      submittedAt: new Date().toISOString(),
    });

    assert.equal(applied, true);
    const updated = db.getMember(member.id)!;
    assert.equal(updated.birthDate, '2000-03-14');
    assert.equal(updated.birthDay, 14);
    assert.equal(updated.birthMonth, 3);
    assert.equal(updated.birthYear, 2000);
    assert.equal(updated.attendanceGroup, undefined);
    assert.equal(resolveMemberAttendanceGroup(updated), 'Quórum de élderes');

    // Novo envio com data completa diferente deve sempre substituir a anterior
    const replaced = applyConfirmedBirthDateToMember({
      id: 'cresp_test_2',
      formId: 'cform_1',
      formToken: 'tok_1',
      conferenceId: 'conf_1',
      stakeId: CONTAGEM_STAKE_ID,
      memberName: member.fullName,
      unitName: targetUnit.name,
      organization: 'Sociedade de Socorro',
      matchedMemberId: member.id,
      birthDateIso: '2012-07-08',
      selectedSessionIds: ['s1'],
      answers: {},
      submittedAt: new Date().toISOString(),
    });
    assert.equal(replaced, true);
    const replacedMember = db.getMember(member.id)!;
    assert.equal(replacedMember.birthDate, '2012-07-08');
    assert.equal(replacedMember.birthYear, 2012);
    assert.equal(replacedMember.attendanceGroup, undefined);
    assert.equal(resolveMemberAttendanceGroup(replacedMember), 'Quóruns do Sacerdócio Aarônico');
  });

  it('7. segurança de diretório, sessão HMAC, magic bytes de imagem e rate limiting funcionam corretamente', () => {
    const units = db.getUnitsByStake(CONTAGEM_STAKE_ID);
    const firstUnit = units[0];
    const unitMembers = db.getMembers(firstUnit.id);
    assert.ok(unitMembers.length > 0);
    const sample = unitMembers[0];

    const fakeForm = {
      unitDirectorySnapshot: [
        {
          unitId: firstUnit.id,
          unitName: firstUnit.name,
          members: [
            {
              ref: 'mref_secret_1',
              memberId: sample.id,
              fullName: 'Mariana Oliveira Silva',
              gender: 'F' as const,
            },
          ],
        },
      ],
    };

    // < 3 caracteres não retorna nada
    assert.deepEqual(searchServerFormDirectory(fakeForm, firstUnit.name, 'Ma'), []);
    const hits = searchServerFormDirectory(fakeForm, firstUnit.name, 'Mar');
    assert.equal(hits.length, 1);
    assert.equal(hits[0].ref, 'mref_secret_1');
    assert.equal('memberId' in hits[0], false);
    assert.equal('gender' in hits[0], false);

    const resolved = resolveServerFormMemberByRef(fakeForm, 'mref_secret_1', firstUnit.name);
    assert.equal(resolved?.memberId, sample.id);
    assert.equal(resolved?.gender, 'F');

    // HMAC cookie
    const token = createAdminSessionToken(
      { userId: 'u1', role: 'estaca', stakeId: CONTAGEM_STAKE_ID, canManage: true },
      'unit-test-secret-key-123456'
    );
    const valid = verifyAdminSessionToken(token, 'unit-test-secret-key-123456');
    assert.equal(valid.ok, true);
    const tampered = verifyAdminSessionToken(`${token}x`, 'unit-test-secret-key-123456');
    assert.equal(tampered.ok, false);

    // Magic bytes de upload
    const jpegBuf = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const svgBuf = Buffer.from('<svg onload="alert(1)"></svg>', 'utf-8');
    assert.equal(detectImageMimeFromBuffer(jpegBuf)?.ext, 'jpg');
    assert.equal(detectImageMimeFromBuffer(svgBuf), null);

    // Rate limiter
    assert.equal(checkRateLimit('test:ip', 2, 60000, 1000).allowed, true);
    assert.equal(checkRateLimit('test:ip', 2, 60000, 1001).allowed, true);
    assert.equal(checkRateLimit('test:ip', 2, 60000, 1002).allowed, false);
  });

  it('8. gera planilha Excel com 2 abas, Azul Estaca, datas reais, SUBTOTAL, autoFilter e sanitização anti-fórmula', async () => {
    const conf = createStakeConference(CONTAGEM_STAKE_ID, {
      title: 'Conferência Novembro',
      year: 2026,
      month: 11,
      semester: 'second',
    });
    const session = createStakeConferenceSession(conf.id, {
      title: 'Sessão Geral',
      type: 'general_session',
      date: getFutureDateIso(10),
      startTime: '10:00',
    });

    const form = createOrUpdateConferenceForm(
      {
        stakeId: CONTAGEM_STAKE_ID,
        conferenceId: conf.id,
        title: 'Confirmação Geral',
        sessionIds: [session.id],
        fields: [
          ...createDefaultConferenceFormFields(['Ala Barreiro']),
          {
            id: 'field_obs',
            label: 'Observação',
            type: 'short_text',
            required: false,
          },
        ],
      },
      leaderUser
    );

    const sampleCallingsMap = new Map([
      [
        'r1',
        [
          {
            id: 'c1',
            title: 'Presidente',
            organization: 'Sociedade de Socorro',
            displayLabel: 'Presidente — Sociedade de Socorro',
            category: 'Sociedade de Socorro' as const,
            isStakeCalling: false,
          },
        ],
      ],
    ]);

    const wb = await buildConferenceConfirmationsExcelWorkbook({
      stakeName: 'Estaca Contagem',
      conferenceTitle: conf.title,
      scopeLabel: 'Todas as confirmações',
      forms: [form],
      responseCallingsMap: sampleCallingsMap,
      responses: [
        {
          id: 'r1',
          formId: form.id,
          formToken: form.token,
          conferenceId: conf.id,
          stakeId: CONTAGEM_STAKE_ID,
          memberName: '=SUM(A1:A2)',
          unitName: 'Ala Barreiro',
          organization: 'Sociedade de Socorro',
          birthDateIso: '1991-04-22',
          selectedSessionIds: [session.id],
          answers: {
            field_obs: '+HYPERLINK("http://evil.test")',
          },
          submittedAt: '2026-11-10T14:30:00.000Z',
        },
      ],
    });

    assert.equal(wb.calcProperties.fullCalcOnLoad, true);
    const wsResumo = wb.getWorksheet('Resumo');
    const wsList = wb.getWorksheet('Confirmados');
    assert.ok(wsResumo);
    assert.ok(wsList);

    const headerFill = wsList.getRow(1).getCell(1).fill;
    assert.equal(
      headerFill && headerFill.type === 'pattern' ? headerFill.fgColor?.argb : undefined,
      'FF004F92'
    );

    // Chamado Atual e Categoria do Chamado nas colunas 6 e 7
    assert.equal(wsList.getRow(2).getCell(6).value, 'Presidente — Sociedade de Socorro');
    assert.equal(wsList.getRow(2).getCell(7).value, 'Sociedade de Socorro');

    // Formula Injection neutralizada com aspa simples (coluna 10 para pergunta extra)
    assert.equal(wsList.getRow(2).getCell(2).value, "'=SUM(A1:A2)");
    assert.equal(wsList.getRow(2).getCell(10).value, "'+HYPERLINK(\"http://evil.test\")");

    // Data de nascimento gravada como Date nativo no Excel
    assert.ok(wsList.getRow(2).getCell(4).value instanceof Date);

    // AutoFilter restrito até a última linha de dado (linha 2, 10 colunas)
    assert.deepEqual(wsList.autoFilter, {
      from: { row: 1, column: 1 },
      to: { row: 2, column: 10 },
    });

    // Linha em branco (row 3) + Total com SUBTOTAL (row 4)
    const totalCell = wsList.getRow(4).getCell(2).value as { formula?: string };
    assert.equal(totalCell.formula, 'SUBTOTAL(103, B2:B2)');
  });

  it('9. envio em lote (Adicionar pessoa) valida todas as pessoas atomicamente e registra toda a família', async () => {
    const conf = createStakeConference(CONTAGEM_STAKE_ID, {
      title: 'Conferência Família',
      year: 2026,
      month: 11,
      semester: 'second',
    });
    const sGeneral = createStakeConferenceSession(conf.id, {
      title: 'Sessão Geral',
      type: 'general_session',
      date: getFutureDateIso(10),
      startTime: '10:00',
    });

    const units = db.getUnitsByStake(CONTAGEM_STAKE_ID);
    const unit = units[0];
    const unitMembers = db.getMembers(unit.id);
    const p1 = unitMembers[0];
    const p2 = unitMembers[1];
    assert.ok(p1 && p2);

    const form = createOrUpdateConferenceForm(
      {
        stakeId: CONTAGEM_STAKE_ID,
        conferenceId: conf.id,
        title: 'Confirmação Família',
        sessionIds: [sGeneral.id],
        fields: createDefaultConferenceFormFields([unit.name]),
      },
      leaderUser
    );

    // Se a Pessoa 2 tiver data inválida, nenhuma das duas deve ser salva
    const invalidBatch = await submitPublicConferenceForm(form.token, {
      entries: [
        {
          selectedSessionIds: [sGeneral.id],
          matchedMemberRef: `local_${p1.id}`,
          answers: {
            field_unit: unit.name,
            field_full_name: p1.fullName,
            field_birth_date: '10/05/1990',
            field_organization: 'Quórum de Élderes',
          },
        },
        {
          selectedSessionIds: [sGeneral.id],
          matchedMemberRef: `local_${p2.id}`,
          answers: {
            field_unit: unit.name,
            field_full_name: p2.fullName,
            field_birth_date: '31/02/2015',
            field_organization: 'Primária',
          },
        },
      ],
    });
    assert.equal(invalidBatch.ok, false);
    assert.ok(invalidBatch.error?.includes('Pessoa 2:'));
    assert.equal(listConferenceResponses(conf.id, form.id).length, 0);

    // Lote válido salva ambas as pessoas e atualiza as duas datas no cadastro
    const validBatch = await submitPublicConferenceForm(form.token, {
      entries: [
        {
          selectedSessionIds: [sGeneral.id],
          matchedMemberRef: `local_${p1.id}`,
          answers: {
            field_unit: unit.name,
            field_full_name: p1.fullName,
            field_birth_date: '10/05/1990',
            field_organization: 'Quórum de Élderes',
          },
        },
        {
          selectedSessionIds: [sGeneral.id],
          matchedMemberRef: `local_${p2.id}`,
          answers: {
            field_unit: unit.name,
            field_full_name: p2.fullName,
            field_birth_date: '12/08/2016',
            field_organization: 'Primária',
          },
        },
      ],
    });
    assert.equal(validBatch.ok, true);
    assert.equal(validBatch.confirmedPeople?.length, 2);
    assert.equal(listConferenceResponses(conf.id, form.id).length, 2);
    assert.equal(db.getMember(p1.id)?.birthDate, '1990-05-10');
    assert.equal(db.getMember(p2.id)?.birthDate, '2016-08-12');
  });

  it('10. classifyCallingCategory categoriza corretamente chamados da Estaca e Unidade nas 12 categorias', () => {
    assert.equal(
      classifyCallingCategory({
        organization: 'Presidência da Estaca',
        subtopic: 'Secretários',
        title: 'Secretário da Estaca',
        isStakeCalling: true,
      }),
      'Presidência da Estaca'
    );
    assert.equal(
      classifyCallingCategory({
        organization: 'Sumo Conselho',
        title: 'Sumo Conselheiro',
        isStakeCalling: true,
      }),
      'Sumo Conselho'
    );
    assert.equal(
      classifyCallingCategory({
        organization: 'Bispado e Secretários',
        title: 'Bispo',
        isStakeCalling: false,
        isRamoUnit: false,
      }),
      'Bispado'
    );
    assert.equal(
      classifyCallingCategory({
        organization: 'Bispado e Secretários',
        title: 'Bispo',
        isStakeCalling: false,
        isRamoUnit: true,
      }),
      'Presidência do Ramo'
    );
    assert.equal(
      classifyCallingCategory({
        organization: 'Quórum de Élderes',
        title: 'Presidente do Quórum de Élderes',
        isStakeCalling: false,
      }),
      'Quórum de Élderes'
    );
    assert.equal(
      classifyCallingCategory({
        organization: 'Sociedade de Socorro',
        title: 'Presidente',
        isStakeCalling: true,
      }),
      'Sociedade de Socorro'
    );
    assert.equal(
      classifyCallingCategory({
        organization: 'Rapazes da Estaca',
        title: 'Primeiro Conselheiro',
        isStakeCalling: true,
      }),
      'Rapazes'
    );
    assert.equal(
      classifyCallingCategory({
        organization: 'Moças da Estaca',
        title: 'Presidente',
        isStakeCalling: true,
      }),
      'Moças'
    );
    assert.equal(
      classifyCallingCategory({
        organization: 'Primária da Estaca',
        title: 'Secretária',
        isStakeCalling: true,
      }),
      'Primária'
    );
    assert.equal(
      classifyCallingCategory({
        organization: 'Escola Dominical',
        title: 'Professor(a) da Escola Dominical',
        isStakeCalling: false,
      }),
      'Escola Dominical'
    );
    assert.equal(
      classifyCallingCategory({
        organization: 'Missionários de Ala',
        title: 'Líder da Missão da Ala',
        isStakeCalling: false,
      }),
      'Líder de Missão'
    );
    assert.equal(
      classifyCallingCategory({
        organization: 'Templo e História da Família',
        title: 'Consultor de Templo e História da Família',
        isStakeCalling: true,
      }),
      'Líder de Templo e História da Família'
    );
    assert.equal(
      classifyCallingCategory({
        organization: 'Música',
        title: 'Organista',
        isStakeCalling: false,
      }),
      'Outros chamados'
    );
  });

  it('11. buildConferenceResponseCallingsMap puxa chamados da Estaca e da Unidade inclusive adaptando Ramo', () => {
    const units = db.getUnitsByStake(CONTAGEM_STAKE_ID);
    const ward = units.find((u) => !u.name.toLowerCase().includes('ramo')) || units[0];
    const wardMembers = db.getMembers(ward.id);
    const wardBishopMember = wardMembers[0];
    assert.ok(wardBishopMember);

    const wardCallings = db.getUnitCallings(ward.id);
    const bishopSlot = wardCallings.find(
      (c) => c.organization.includes('Bispado') && c.title === 'Bispo'
    );
    assert.ok(bishopSlot);
    db.saveUnitCalling({
      ...bishopSlot,
      memberId: wardBishopMember.id,
      memberName: wardBishopMember.fullName,
    });

    const stakeCallings = db.getStakeLeadershipCallings(CONTAGEM_STAKE_ID);
    const stakeRsPres = stakeCallings.find(
      (c) => c.organization === 'Sociedade de Socorro' && c.title === 'Presidente'
    );
    assert.ok(stakeRsPres);
    const stakeMember = wardMembers[1];
    assert.ok(stakeMember);
    db.saveStakeLeadershipCalling({
      ...stakeRsPres,
      memberId: stakeMember.id,
      memberName: stakeMember.fullName,
      memberUnitId: ward.id,
      memberUnitName: ward.name,
    });

    const map = buildConferenceResponseCallingsMap(
      [
        {
          id: 'resp_bishop',
          formId: 'f1',
          formToken: 't1',
          conferenceId: 'c1',
          stakeId: CONTAGEM_STAKE_ID,
          memberName: wardBishopMember.fullName,
          unitName: ward.name,
          matchedMemberId: wardBishopMember.id,
          selectedSessionIds: ['s1'],
          answers: {},
          submittedAt: new Date().toISOString(),
        },
        {
          id: 'resp_stake_rs',
          formId: 'f1',
          formToken: 't1',
          conferenceId: 'c1',
          stakeId: CONTAGEM_STAKE_ID,
          memberName: stakeMember.fullName,
          unitName: ward.name,
          matchedMemberId: stakeMember.id,
          selectedSessionIds: ['s1'],
          answers: {},
          submittedAt: new Date().toISOString(),
        },
      ],
      CONTAGEM_STAKE_ID
    );

    const bishopResolved = map.get('resp_bishop') || [];
    assert.ok(bishopResolved.some((c) => c.category === 'Bispado' && c.displayLabel === 'Bispo'));

    const stakeResolved = map.get('resp_stake_rs') || [];
    assert.ok(
      stakeResolved.some(
        (c) =>
          c.category === 'Sociedade de Socorro' &&
          c.isStakeCalling &&
          c.displayLabel.includes('Sociedade de Socorro')
      )
    );
  });

  it('12. tema Google Forms e posição/enquadramento da imagem de topo são normalizados, garantem contraste WCAG AA e chegam na visão pública', () => {
    assert.equal(normalizeHexColor('#abc'), '#AABBCC');
    assert.equal(normalizeHexColor('invalido'), '#004F92');
    assert.equal(clampImagePosition(-20), 0);
    assert.equal(clampImagePosition(135), 100);
    assert.equal(clampImagePosition(undefined), 50);

    // Cor clara escolhe texto escuro (#0F172A) para manter contraste WCAG AA
    const brightVars = buildConferenceThemeCssVars('#FDE047', 'tinted');
    assert.equal(brightVars['--color-on-primary'], '#0F172A');
    assert.ok(
      getContrastRatio(brightVars['--color-on-primary'], brightVars['--color-primary']) >= 4.5
    );
    assert.ok(
      getContrastRatio(
        brightVars['--color-on-primary-container'],
        brightVars['--color-primary-container']
      ) >= 4.5
    );

    const bgOptions = buildConferenceThemeBackgroundOptions('#673AB7');
    assert.equal(bgOptions.length, 4);
    assert.equal(bgOptions[3].hex, '#F6F6F6');

    const conf = createStakeConference(CONTAGEM_STAKE_ID, {
      title: 'Conferência Tema',
      year: 2026,
      month: 5,
      semester: 'first',
    });
    const sess = createStakeConferenceSession(conf.id, {
      title: 'Sessão Geral',
      type: 'general_session',
      date: '2026-05-17',
    });

    const saved = createOrUpdateConferenceForm(
      {
        stakeId: CONTAGEM_STAKE_ID,
        conferenceId: conf.id,
        title: 'Formulário Personalizado',
        headerImageUrl: '/api/conference-forms/image/img_banner.jpg',
        headerImagePosition: 15,
        headerImageFit: 'contain',
        themeColor: '#673AB7',
        themeBackgroundTone: 'medium',
        sessionIds: [sess.id],
        fields: createDefaultConferenceFormFields(['Ala Barreiro']),
      },
      leaderUser
    );

    const pub = toPublicConferenceForm(saved);
    assert.equal(pub.themeColor, '#673AB7');
    assert.equal(pub.themeBackgroundTone, 'medium');
    assert.equal(pub.headerImagePosition, 15);
    assert.equal(pub.headerImageFit, 'contain');
  });

  it('13. link expira automaticamente após 1 dia da última sessão, bloqueando novas confirmações mas preservando os dados no sistema', async () => {
    const mockForm = {
      status: 'open' as const,
      sessionsSnapshot: [
        { id: 's1', title: 'Sábado', date: '2026-11-14', startTime: '16:00' },
        { id: 's2', title: 'Domingo', date: '2026-11-15', startTime: '10:00' },
      ],
    };

    const infoOnDay = getConferenceFormExpirationInfo(mockForm, new Date(2026, 10, 15, 18, 0, 0));
    assert.equal(infoOnDay.lastSessionDateIso, '2026-11-15');
    assert.equal(infoOnDay.deactivatesOnDateIso, '2026-11-17');
    assert.equal(infoOnDay.isExpired, false);
    assert.equal(getEffectiveConferenceFormStatus(mockForm, new Date(2026, 10, 15, 18, 0, 0)), 'open');

    // Ainda ativo durante todo o dia seguinte à última sessão (16/11)
    assert.equal(isConferenceFormExpired(mockForm, new Date(2026, 10, 16, 23, 0, 0)), false);
    assert.equal(getEffectiveConferenceFormStatus(mockForm, new Date(2026, 10, 16, 23, 0, 0)), 'open');

    // A partir do dia 17/11 00:01 (após 1 dia completo da última sessão) expira automaticamente
    assert.equal(isConferenceFormExpired(mockForm, new Date(2026, 10, 17, 0, 1, 0)), true);
    assert.equal(getEffectiveConferenceFormStatus(mockForm, new Date(2026, 10, 17, 0, 1, 0)), 'closed');

    // Teste ponta-a-ponta com formulário real cuja última sessão já passou há mais de 1 dia
    const conf = createStakeConference(CONTAGEM_STAKE_ID, {
      title: 'Conferência Passada',
      year: 2026,
      month: 5,
      semester: 'first',
    });
    const pastSession = createStakeConferenceSession(conf.id, {
      title: 'Sessão Geral',
      type: 'general_session',
      date: getFutureDateIso(-5),
      startTime: '10:00',
    });
    const expiredForm = createOrUpdateConferenceForm(
      {
        stakeId: CONTAGEM_STAKE_ID,
        conferenceId: conf.id,
        title: 'Confirmação Expirada',
        sessionIds: [pastSession.id],
        fields: createDefaultConferenceFormFields(['Ala Barreiro']),
      },
      leaderUser
    );

    // Simula uma confirmação prévia gravada antes da expiração
    db.saveConferenceConfirmationResponse({
      id: 'resp_before_exp',
      formId: expiredForm.id,
      formToken: expiredForm.token,
      conferenceId: conf.id,
      stakeId: CONTAGEM_STAKE_ID,
      memberName: 'Membro Confirmado Antes',
      unitName: 'Ala Barreiro',
      selectedSessionIds: [pastSession.id],
      answers: {},
      submittedAt: new Date(Date.now() - 86400 * 1000 * 6).toISOString(),
    });

    const pub = toPublicConferenceForm(expiredForm);
    assert.equal(pub.status, 'closed');
    assert.equal(pub.isExpired, true);

    const submitAttempt = await submitPublicConferenceForm(expiredForm.token, {
      selectedSessionIds: [pastSession.id],
      answers: {
        field_unit: 'Ala Barreiro',
        field_full_name: 'Tentativa Tardia',
        field_birth_date: '10/05/1990',
      },
    });
    assert.equal(submitAttempt.ok, false);

    const closedExpired = toggleConferenceFormStatus(conf.id, expiredForm.id, leaderUser);
    assert.equal(closedExpired.status, 'closed');

    // Não permite reabrir formulário expirado após 1 dia da última sessão
    assert.throws(() => {
      toggleConferenceFormStatus(conf.id, expiredForm.id, leaderUser);
    });

    // Dados históricos continuam acessíveis pelo sistema
    assert.equal(listConferenceForms(conf.id).length, 1);
    assert.equal(listConferenceResponses(conf.id, expiredForm.id).length, 1);
  });

  it('14. endereço do local e link do Google Maps são validados com segurança e expostos na visão pública', () => {
    assert.equal(sanitizePublicHttpUrl('maps.app.goo.gl/abc123'), 'https://maps.app.goo.gl/abc123');
    assert.equal(sanitizePublicHttpUrl('https://www.google.com/maps?q=-19.9,-44.0'), 'https://www.google.com/maps?q=-19.9,-44.0');
    assert.equal(sanitizePublicHttpUrl('javascript:alert(1)'), undefined);
    assert.equal(sanitizePublicHttpUrl('data:text/html,<script>'), undefined);

    const conf = createStakeConference(CONTAGEM_STAKE_ID, {
      title: 'Conferência Local',
      year: 2026,
      month: 5,
      semester: 'first',
    });
    const futureSess = createStakeConferenceSession(conf.id, {
      title: 'Sessão Geral',
      type: 'general_session',
      date: getFutureDateIso(12),
    });

    assert.throws(() => {
      createOrUpdateConferenceForm(
        {
          stakeId: CONTAGEM_STAKE_ID,
          conferenceId: conf.id,
          title: 'Link Inseguro',
          locationMapsUrl: 'javascript:alert(1)',
          sessionIds: [futureSess.id],
          fields: createDefaultConferenceFormFields(['Ala Barreiro']),
        },
        leaderUser
      );
    });

    const saved = createOrUpdateConferenceForm(
      {
        stakeId: CONTAGEM_STAKE_ID,
        conferenceId: conf.id,
        title: 'Conferência com Mapa',
        locationAddress: 'Av. João César de Oliveira, 1000 — Contagem/MG',
        locationMapsUrl: 'maps.app.goo.gl/xyz789',
        sessionIds: [futureSess.id],
        fields: createDefaultConferenceFormFields(['Ala Barreiro']),
      },
      leaderUser
    );

    const pub = toPublicConferenceForm(saved);
    assert.equal(pub.locationAddress, 'Av. João César de Oliveira, 1000 — Contagem/MG');
    assert.equal(pub.locationMapsUrl, 'https://maps.app.goo.gl/xyz789');
  });

  it('15. WebP é validado nos uploads e selectConferenceOgImagePath garante preview compatível com WhatsApp', () => {
    const webpBuf = Buffer.from([
      0x52, 0x49, 0x46, 0x46, // RIFF
      0x24, 0x00, 0x00, 0x00,
      0x57, 0x45, 0x42, 0x50, // WEBP
    ]);
    assert.deepEqual(detectImageMimeFromBuffer(webpBuf), {
      mime: 'image/webp',
      ext: 'webp',
    });

    // Prioriza headerOgImageUrl (JPEG) quando topo é WebP
    assert.equal(
      selectConferenceOgImagePath('tok_1', {
        headerImageUrl: '/api/conference-forms/image/img_header.webp',
        headerOgImageUrl: '/api/conference-forms/image/img_og.jpg',
      }),
      '/api/conference-forms/image/img_og.jpg'
    );

    // Se só existe headerImageUrl em WebP, cai no gerador PNG dinâmico para WhatsApp
    assert.equal(
      selectConferenceOgImagePath('tok_1', {
        headerImageUrl: '/api/conference-forms/image/img_header.webp',
      }),
      '/api/conference-forms/tok_1/og'
    );

    // Mantém headerImageUrl legado se já for JPEG/PNG
    assert.equal(
      selectConferenceOgImagePath('tok_1', {
        headerImageUrl: '/api/conference-forms/image/img_legacy.jpg',
      }),
      '/api/conference-forms/image/img_legacy.jpg'
    );

    const conf = createStakeConference(CONTAGEM_STAKE_ID, {
      title: 'Conferência WebP',
      year: 2027,
      month: 5,
      semester: 'first',
    });
    const futureSess = createStakeConferenceSession(conf.id, {
      title: 'Sessão Geral',
      type: 'general_session',
      date: getFutureDateIso(15),
    });

    const savedWithWebp = createOrUpdateConferenceForm(
      {
        stakeId: CONTAGEM_STAKE_ID,
        conferenceId: conf.id,
        title: 'Formulário WebP',
        headerImageUrl: '/api/conference-forms/image/img_header.webp',
        headerOgImageUrl: '/api/conference-forms/image/img_og.jpg',
        sessionIds: [futureSess.id],
        fields: createDefaultConferenceFormFields(['Ala Barreiro']),
      },
      leaderUser
    );
    assert.equal(savedWithWebp.headerImageUrl, '/api/conference-forms/image/img_header.webp');
    assert.equal(savedWithWebp.headerOgImageUrl, '/api/conference-forms/image/img_og.jpg');
    assert.equal(
      toPublicConferenceForm(savedWithWebp).headerOgImageUrl,
      '/api/conference-forms/image/img_og.jpg'
    );

    // Ao remover imagem de topo, limpa também headerOgImageUrl
    const cleared = createOrUpdateConferenceForm(
      {
        id: savedWithWebp.id,
        stakeId: CONTAGEM_STAKE_ID,
        conferenceId: conf.id,
        title: 'Formulário WebP',
        headerImageUrl: undefined,
        headerOgImageUrl: '/api/conference-forms/image/img_og.jpg',
        sessionIds: [futureSess.id],
        fields: createDefaultConferenceFormFields(['Ala Barreiro']),
      },
      leaderUser
    );
    assert.equal(cleared.headerImageUrl, undefined);
    assert.equal(cleared.headerOgImageUrl, undefined);
  });

  it('16. busca de nomes tolera acentos omitidos, Ç por C, maiúsculas/minúsculas e múltiplos termos parciais', () => {
    const units = db.getUnitsByStake(CONTAGEM_STAKE_ID);
    const firstUnit = units[0];
    assert.ok(firstUnit);

    const fakeForm = {
      unitDirectorySnapshot: [
        {
          unitId: firstUnit.id,
          unitName: firstUnit.name,
          members: [
            {
              ref: 'mref_1',
              memberId: 'mem_1',
              fullName: 'José Antônio da Silva',
              gender: 'M' as const,
            },
            {
              ref: 'mref_2',
              memberId: 'mem_2',
              fullName: 'Maria da Conceição Souza',
              gender: 'F' as const,
            },
            {
              ref: 'mref_3',
              memberId: 'mem_3',
              fullName: 'Luís Henrique França',
              gender: 'M' as const,
            },
            {
              ref: 'mref_4',
              memberId: 'mem_4',
              fullName: 'João Carlos da Silva',
              gender: 'M' as const,
            },
          ],
        },
      ],
    };

    // Menos de 3 caracteres úteis (desconsiderando espaços) continua bloqueado
    assert.deepEqual(searchServerFormDirectory(fakeForm, firstUnit.name, '  Jo '), []);

    // Acento omitido e maiúsculas/minúsculas
    const joseHits = searchServerFormDirectory(fakeForm, firstUnit.name, 'JOSE');
    assert.equal(joseHits.length, 1);
    assert.equal(joseHits[0].fullName, 'José Antônio da Silva');
    assert.equal('memberId' in joseHits[0], false);
    assert.equal('gender' in joseHits[0], false);

    // Ç trocado por C em diferentes variações de caixa
    const conceicaoHits = searchServerFormDirectory(fakeForm, firstUnit.name, 'conceicao');
    assert.equal(conceicaoHits.length, 1);
    assert.equal(conceicaoHits[0].fullName, 'Maria da Conceição Souza');

    const francaHits = searchServerFormDirectory(fakeForm, firstUnit.name, 'FRANCA');
    assert.equal(francaHits.length, 1);
    assert.equal(francaHits[0].fullName, 'Luís Henrique França');

    // Busca com Ç explícito também casa normalmente
    const mariaCedilhaHits = searchServerFormDirectory(fakeForm, firstUnit.name, 'MARIA CONCEIÇÃO');
    assert.equal(mariaCedilhaHits.length, 1);
    assert.equal(mariaCedilhaHits[0].fullName, 'Maria da Conceição Souza');

    // Múltiplos termos parciais não adjacentes sem acento
    const partialHits = searchServerFormDirectory(fakeForm, firstUnit.name, 'joao silva');
    assert.equal(partialHits.length, 1);
    assert.equal(partialHits[0].fullName, 'João Carlos da Silva');
  });

  it('17. unidades marcadas por transmissão em Responsabilidades são refletidas no formulário público e sincronizadas ao alternar', () => {
    const units = db.getUnitsByStake(CONTAGEM_STAKE_ID).filter((u) => u.active !== false);
    assert.ok(units.length >= 2);
    const transmissionUnit = units[0];
    const inPersonUnit = units[1];

    const conf = createStakeConference(CONTAGEM_STAKE_ID, {
      title: 'Conferência Transmissão Teste',
      year: 2027,
      month: 5,
      semester: 'first',
    });
    const session = createStakeConferenceSession(conf.id, {
      title: 'Sessão Geral',
      type: 'general_session',
      date: getFutureDateIso(20),
      startTime: '10:00',
    });

    saveStakeConferenceTransmission({
      conferenceId: conf.id,
      unitId: transmissionUnit.id,
      isTransmission: true,
    });
    saveStakeConferenceTransmission({
      conferenceId: conf.id,
      unitId: inPersonUnit.id,
      isTransmission: false,
    });

    assert.deepEqual(
      getConferenceTransmissionUnitNames(conf.id, CONTAGEM_STAKE_ID),
      [transmissionUnit.name]
    );

    const form = createOrUpdateConferenceForm(
      {
        stakeId: CONTAGEM_STAKE_ID,
        conferenceId: conf.id,
        title: 'Confirmação Transmissão',
        sessionIds: [session.id],
        fields: createDefaultConferenceFormFields(units.map((u) => u.name)),
      },
      leaderUser
    );

    let pub = toPublicConferenceForm(form);
    assert.deepEqual(pub.transmissionUnitNames, [transmissionUnit.name]);
    assert.equal(pub.transmissionUnitNames?.includes(inPersonUnit.name), false);

    // Alterna unidades: segunda unidade passa para transmissão e primeira volta para presencial
    saveStakeConferenceTransmission({
      conferenceId: conf.id,
      unitId: transmissionUnit.id,
      isTransmission: false,
    });
    saveStakeConferenceTransmission({
      conferenceId: conf.id,
      unitId: inPersonUnit.id,
      isTransmission: true,
    });
    syncConferenceFormsTransmissionUnits(conf.id, leaderUser);

    const updatedForm = listConferenceForms(conf.id).find((f) => f.id === form.id)!;
    pub = toPublicConferenceForm(updatedForm);
    assert.deepEqual(pub.transmissionUnitNames, [inPersonUnit.name]);
  });
});
