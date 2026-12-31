import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  OFFICIAL_CALLING_TEMPLATES,
  calculateCallingOrder,
  getAvailableSubtopicsForTopic,
  groupCallingsHierarchical,
  mergeMissingOfficialUnitCallings,
} from '@/lib/services/callings';
import {
  OFFICIAL_STAKE_CALLING_TEMPLATES,
  mergeMissingOfficialStakeCallings,
} from '@/lib/services/stake-leadership-callings-seed';
import { db } from '@/lib/storage';
import {
  registerStorageMutationHandler,
  type StorageMutationEvent,
} from '@/lib/storage/mutation-bus';
import type { UnitCalling } from '@/lib/types';

function countNonCustomUnitSlots(): number {
  let count = 0;
  for (const tpl of OFFICIAL_CALLING_TEMPLATES) {
    if (!tpl.isCustom) {
      count += tpl.defaultCount || 1;
    }
  }
  return count;
}

function countAllUnitSlots(): number {
  let count = 0;
  for (const tpl of OFFICIAL_CALLING_TEMPLATES) {
    count += tpl.defaultCount || 1;
  }
  return count;
}

function countNonCustomStakeSlots(): number {
  return OFFICIAL_STAKE_CALLING_TEMPLATES.filter((tpl) => !tpl.isCustom).length;
}

describe('Preservação de chamados oficiais "Em aberto" após hidratação parcial do Supabase', () => {
  it('1. Unidade com apenas 6 chamados preenchidos restaura todos os demais chamados oficiais não personalizados sem duplicar (incluindo variante Ramo e subtópico ausente)', () => {
    const unitId = 'u_synth_partial_6';
    const now = '2026-12-29T12:00:00.000Z';
    const filledSix: UnitCalling[] = [
      {
        id: '11111111-1111-4111-8111-111111111101',
        unitId,
        organization: 'Bispado e Secretários',
        title: 'Bispo',
        memberId: 'm_synth_1',
        memberName: 'Pessoa Sintetica Um',
        order: 3,
        isCustom: false,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: '11111111-1111-4111-8111-111111111102',
        unitId,
        organization: 'Bispado e Secretários',
        title: 'Primeiro Conselheiro no Bispado',
        memberId: 'm_synth_2',
        memberName: 'Pessoa Sintetica Dois',
        order: 4,
        isCustom: false,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: '11111111-1111-4111-8111-111111111103',
        unitId,
        organization: 'Bispado e Secretários',
        title: 'Segundo Conselheiro no Bispado',
        memberId: 'm_synth_3',
        memberName: 'Pessoa Sintetica Tres',
        order: 5,
        isCustom: false,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: '11111111-1111-4111-8111-111111111104',
        unitId,
        organization: 'Bispado e Secretários',
        // Sem subtópico salvo (legado): deve casar com o template canônico "Secretários"
        title: 'Secretário da Ala',
        memberId: 'm_synth_4',
        memberName: 'Pessoa Sintetica Quatro',
        order: 8,
        isCustom: false,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: '11111111-1111-4111-8111-111111111105',
        unitId,
        organization: 'Bispado e Secretários',
        subtopic: 'Secretários',
        title: 'Secretário Executivo da Ala',
        memberId: 'm_synth_5',
        memberName: 'Pessoa Sintetica Cinco',
        order: 6,
        isCustom: false,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: '11111111-1111-4111-8111-111111111106',
        unitId,
        organization: 'Bispado e Secretários',
        subtopic: 'Secretários',
        title: 'Secretário Adjunto da Ala',
        memberId: 'm_synth_6',
        memberName: 'Pessoa Sintetica Seis',
        order: 9,
        isCustom: false,
        createdAt: now,
        updatedAt: now,
      },
    ];

    // Simula hidratação remota contendo apenas os 6 registros salvos
    for (const c of filledSix) {
      db.saveUnitCalling(c);
    }

    const firstRead = db.getUnitCallings(unitId);
    const expectedNonCustom = countNonCustomUnitSlots();

    assert.equal(firstRead.length, expectedNonCustom);
    const assigned = firstRead.filter((c) => Boolean(c.memberName?.trim()));
    assert.equal(assigned.length, 6);

    // Garante que nenhum dos 6 foi duplicado
    assert.equal(firstRead.filter((c) => c.title === 'Bispo').length, 1);
    assert.equal(firstRead.filter((c) => c.title === 'Secretário da Ala').length, 1);
    assert.equal(firstRead.filter((c) => c.title === 'Secretário Executivo da Ala').length, 1);
    assert.equal(firstRead.filter((c) => c.title === 'Secretário Adjunto da Ala').length, 1);

    // Preserva os IDs e nomes originais dos 6 preenchidos
    for (const original of filledSix) {
      const found = firstRead.find((c) => c.id === original.id);
      assert.ok(found, `Chamado preenchido ${original.id} deve ser preservado`);
      assert.equal(found?.memberName, original.memberName);
    }

    // Idempotência na segunda leitura
    const secondRead = db.getUnitCallings(unitId);
    assert.equal(secondRead.length, firstRead.length);

    // Variante Ramo: "Presidente do Ramo" + "Secretário do Ramo" casam com "Bispo" e "Secretário da Ala"
    const ramoMissing = mergeMissingOfficialUnitCallings('u_synth_ramo', [
      {
        id: 'ramo-uuid-1',
        unitId: 'u_synth_ramo',
        organization: 'Presidência do Ramo e Secretários',
        title: 'Presidente do Ramo',
        memberName: 'Lider Ramo Um',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'ramo-uuid-2',
        unitId: 'u_synth_ramo',
        organization: 'Presidência do Ramo e Secretários',
        title: 'Secretário do Ramo',
        memberName: 'Lider Ramo Dois',
        createdAt: now,
        updatedAt: now,
      },
    ]);
    assert.equal(ramoMissing.length, expectedNonCustom - 2);
    assert.equal(
      ramoMissing.some((c) => c.organization === 'Bispado e Secretários' && c.title === 'Bispo'),
      false
    );
    assert.equal(
      ramoMissing.some(
        (c) => c.organization === 'Bispado e Secretários' && c.title === 'Secretário da Ala'
      ),
      false
    );
  });

  it('2. Chamado personalizado (isCustom: true) excluído na unidade NÃO ressuscita em leituras seguintes', () => {
    const unitId = 'u_synth_delete_custom';
    const initial = db.getUnitCallings(unitId);
    assert.equal(initial.length, countAllUnitSlots());

    const customCalling = initial.find((c) => c.isCustom);
    assert.ok(customCalling, 'Deve existir ao menos um chamado inicial isCustom: true');

    db.deleteUnitCalling(customCalling.id);

    const afterDelete = db.getUnitCallings(unitId);
    assert.equal(
      afterDelete.some((c) => c.id === customCalling.id),
      false,
      'Chamado personalizado excluído não pode reaparecer'
    );
    assert.equal(afterDelete.length, countAllUnitSlots() - 1);

    // Mesmo que todos os demais isCustom sejam removidos, todos os oficiais não personalizados permanecem
    const expectedNonCustom = countNonCustomUnitSlots();
    assert.ok(afterDelete.filter((c) => !c.isCustom).length === expectedNonCustom);
  });

  it('3. Estaca com apenas 2 chamados preenchidos restaura todos os demais oficiais (incluindo o 2º Líder do Comitê JAS) e não ressuscita isCustom excluído', () => {
    const stakeId = 's_synth_partial_2';
    const now = '2026-12-29T12:00:00.000Z';

    db.saveStakeLeadershipCalling({
      id: '22222222-2222-4222-8222-222222222201',
      unitId: stakeId,
      organization: 'Patriarca',
      title: 'Patriarca',
      memberId: 'm_stake_1',
      memberName: 'Pessoa Estaca Um',
      order: 1,
      isCustom: false,
      createdAt: now,
      updatedAt: now,
    });
    db.saveStakeLeadershipCalling({
      id: '22222222-2222-4222-8222-222222222202',
      unitId: stakeId,
      organization: 'Jovens Adultos Solteiros',
      title: 'Líder do Comitê',
      memberId: 'm_stake_2',
      memberName: 'Pessoa Estaca Dois',
      order: 24,
      isCustom: false,
      createdAt: now,
      updatedAt: now,
    });

    const merged = db.getStakeLeadershipCallings(stakeId);
    const expectedNonCustom = countNonCustomStakeSlots();
    assert.equal(merged.length, expectedNonCustom);

    const patriarcas = merged.filter((c) => c.organization === 'Patriarca' && c.title === 'Patriarca');
    assert.equal(patriarcas.length, 1);
    assert.equal(patriarcas[0].memberName, 'Pessoa Estaca Um');

    const jasLeaders = merged.filter(
      (c) => c.organization === 'Jovens Adultos Solteiros' && c.title === 'Líder do Comitê'
    );
    assert.equal(jasLeaders.length, 2, 'Deve manter 1 preenchido e restaurar o 2º slot vago');
    assert.equal(jasLeaders.filter((c) => Boolean(c.memberName)).length, 1);
    assert.equal(jasLeaders.filter((c) => !c.memberName).length, 1);

    // Exclui/ausenta isCustom: não ressuscita no merge
    const stakeCustom = OFFICIAL_STAKE_CALLING_TEMPLATES.find((t) => t.isCustom);
    assert.ok(stakeCustom);
    const missingAfterCustomRemoved = mergeMissingOfficialStakeCallings(stakeId, merged);
    assert.equal(missingAfterCustomRemoved.length, 0);

    // Testa também exclusão explícita após seed completo da Estaca
    const stakeIdFull = 's_synth_delete_custom';
    const fullSeed = db.getStakeLeadershipCallings(stakeIdFull);
    assert.equal(fullSeed.length, OFFICIAL_STAKE_CALLING_TEMPLATES.length);
    const firstCustom = fullSeed.find((c) => c.isCustom);
    assert.ok(firstCustom);
    db.deleteStakeLeadershipCalling(firstCustom.id);
    const afterStakeDelete = db.getStakeLeadershipCallings(stakeIdFull);
    assert.equal(afterStakeDelete.some((c) => c.id === firstCustom.id), false);
    assert.equal(afterStakeDelete.length, OFFICIAL_STAKE_CALLING_TEMPLATES.length - 1);
  });

  it('4. saveUnitCallingsList emite mutação apenas para o chamado novo (sem tempestade de 100+ upserts de vagas oficiais)', () => {
    const unitId = 'u_synth_no_write_storm';
    const current = db.getUnitCallings(unitId);
    const newCalling: UnitCalling = {
      id: 'calling_custom_new_1',
      unitId,
      organization: 'Chamados Adicionais',
      title: 'Apoio Sintetico',
      isCustom: true,
      createdAt: '2026-12-29T12:00:00.000Z',
      updatedAt: '2026-12-29T12:00:00.000Z',
    };

    // Insere logo após o primeiro item para forçar reordenação dos demais templates vagos
    const { targetOrder, updatedCallings } = calculateCallingOrder(
      current,
      newCalling.organization,
      newCalling.subtopic,
      current[0]?.id
    );
    newCalling.order = targetOrder;

    const events: StorageMutationEvent[] = [];
    registerStorageMutationHandler((evt) => events.push(evt));
    try {
      db.saveUnitCallingsList(unitId, [...updatedCallings, newCalling]);
    } finally {
      registerStorageMutationHandler(null);
    }

    const callingEvents = events.filter((e) => e.type === 'save_unit_calling');
    assert.equal(callingEvents.length, 1);
    assert.equal(callingEvents[0].calling.id, newCalling.id);
  });

  it('5. Subtópico "Ministrar como o Salvador" não duplica no Select e permanece logo após "Professores" no Quórum de Élderes', () => {
    const unitId = 'u_synth_subtopic_order';
    const now = '2026-12-31T10:00:00.000Z';
    const corrupted: UnitCalling[] = [
      {
        id: 'qe_prof_1',
        unitId,
        organization: 'Quórum de Élderes',
        subtopic: 'Professores',
        title: 'Professor do Quórum de Élderes',
        createdAt: now,
        updatedAt: now,
        isCustom: false,
        order: 20,
      },
      {
        id: 'qe_min_upper',
        unitId,
        organization: 'Quórum de Élderes',
        subtopic: 'Ministrar Como o Salvador',
        title: 'Secretário de Ministração do Quórum de Élderes',
        memberName: 'Pessoa Sintetica Ministracao',
        createdAt: now,
        updatedAt: now,
        isCustom: false,
        order: 21,
      },
      {
        id: 'qe_min_lower',
        unitId,
        organization: 'Quórum de Élderes',
        subtopic: 'Ministrar como o Salvador',
        title: 'Coordenador de Limpeza da Capela',
        createdAt: now,
        updatedAt: now,
        isCustom: false,
        order: 22,
      },
      {
        id: 'qe_ativ_1',
        unitId,
        organization: 'Quórum de Élderes',
        subtopic: 'Atividades',
        title: 'Coordenador de Atividades',
        createdAt: now,
        updatedAt: now,
        isCustom: false,
        order: 23,
      },
      {
        id: 'qe_serv_1',
        unitId,
        organization: 'Quórum de Élderes',
        subtopic: 'Serviço',
        title: 'Coordenador de Serviço',
        createdAt: now,
        updatedAt: now,
        isCustom: false,
        order: 24,
      },
    ];

    const subtopics = getAvailableSubtopicsForTopic('Quórum de Élderes', corrupted);
    assert.deepEqual(subtopics, [
      'Professores',
      'Ministrar como o Salvador',
      'Atividades',
      'Serviço',
    ]);

    const grouped = groupCallingsHierarchical(corrupted);
    const qeGroup = grouped.find((g) => g.topic === 'Quórum de Élderes');
    assert.ok(qeGroup);
    assert.deepEqual(
      qeGroup.subgroups.map((s) => s.subtopic),
      ['Professores', 'Ministrar como o Salvador', 'Atividades', 'Serviço']
    );
    const minSub = qeGroup.subgroups.find((s) => s.subtopic === 'Ministrar como o Salvador');
    assert.equal(minSub?.callings.length, 2);

    // Garante que getUnitCallings também saneia o subtópico legado ao ler
    db.saveUnitCalling(corrupted[1]);
    const readBack = db.getUnitCallings(unitId).find((c) => c.id === 'qe_min_upper');
    assert.equal(readBack?.subtopic, 'Ministrar como o Salvador');
  });

  it('6. Chamado oficial fixo mantém/saneia isCustom=false ao editar, enquanto vaga extra e template personalizado permanecem excluíveis', () => {
    const unitId = 'u_synth_official_flag';
    const now = '2026-12-31T10:00:00.000Z';

    // Simula chamado oficial fixo corrompido com isCustom: true (como visto em produção)
    db.saveUnitCalling({
      id: 'fixed_corrupted_1',
      unitId,
      organization: 'Bispado e Secretários',
      subtopic: 'Secretários',
      title: 'Secretário Executivo da Ala',
      memberName: 'Lider Sintetico Exec',
      isCustom: true,
      order: 6,
      createdAt: now,
      updatedAt: now,
    });

    // Simula chamado oficial fixo com isCustom: undefined (registro legado)
    db.saveUnitCalling({
      id: 'fixed_undef_1',
      unitId,
      organization: 'Bispado e Secretários',
      title: 'Bispo',
      memberName: 'Lider Sintetico Bispo',
      order: 3,
      createdAt: now,
      updatedAt: now,
    });

    // Ao ler via getUnitCallings, ambos devem ser reconciliados para isCustom: false
    const listAfterRead = db.getUnitCallings(unitId);
    const execCalling = listAfterRead.find((c) => c.id === 'fixed_corrupted_1');
    const bishopCalling = listAfterRead.find((c) => c.id === 'fixed_undef_1');
    assert.equal(execCalling?.isCustom, false);
    assert.equal(bishopCalling?.isCustom, false);

    // Ao salvar novamente via saveUnitCalling (mesmo se viesse isCustom: true), vaga oficial única continua isCustom: false
    const emitted: StorageMutationEvent[] = [];
    registerStorageMutationHandler((evt) => emitted.push(evt));
    try {
      db.saveUnitCalling({
        ...execCalling!,
        isCustom: true,
        memberName: 'Lider Sintetico Exec Atualizado',
      });
    } finally {
      registerStorageMutationHandler(null);
    }
    const afterSave = db.getUnitCallings(unitId).find((c) => c.id === 'fixed_corrupted_1');
    assert.equal(afterSave?.isCustom, false);
    const saveEvt = emitted.find((e) => e.type === 'save_unit_calling');
    assert.ok(saveEvt && saveEvt.type === 'save_unit_calling');
    assert.equal(saveEvt.calling.isCustom, false);

    // Uma 2ª vaga extra de chamado oficial (ex.: 2º Professor do Quórum de Élderes) criada via + Novo continua isCustom: true
    const extraProfId = 'calling_extra_prof_2';
    db.saveUnitCalling({
      id: extraProfId,
      unitId,
      organization: 'Quórum de Élderes',
      subtopic: 'Professores',
      title: 'Professor do Quórum de Élderes',
      memberName: 'Professor Extra Sintetico',
      isCustom: true,
      order: 99,
      createdAt: '2026-12-31T10:05:00.000Z',
      updatedAt: '2026-12-31T10:05:00.000Z',
    });
    const afterExtraRead = db.getUnitCallings(unitId);
    const extraProf = afterExtraRead.find((c) => c.id === extraProfId);
    assert.equal(extraProf?.isCustom, true);
    db.deleteUnitCalling(extraProfId);
    assert.equal(
      db.getUnitCallings(unitId).some((c) => c.id === extraProfId),
      false,
      'Vaga extra personalizada deve poder ser excluída sem ressuscitar'
    );

    // Template oficial marcado como personalizado ("Líder Caravana ao Templo") continua isCustom: true e excluível
    const freshUnitId = 'u_synth_official_custom_tpl';
    const freshCallings = db.getUnitCallings(freshUnitId);
    const caravana = freshCallings.find((c) => c.title === 'Líder Caravana ao Templo');
    assert.ok(caravana);
    assert.equal(caravana.isCustom, true);
    db.saveUnitCalling({ ...caravana, memberName: 'Lider Caravana Sintetico' });
    const caravanaAfterSave = db.getUnitCallings(freshUnitId).find((c) => c.id === caravana.id);
    assert.equal(caravanaAfterSave?.isCustom, true);

    // Chamado oficial fixo da Estaca com isCustom: true também é reconciliado para isCustom: false
    const stakeId = 's_synth_official_flag';
    db.saveStakeLeadershipCalling({
      id: 'stake_fixed_corrupted_1',
      unitId: stakeId,
      organization: 'Patriarca',
      title: 'Patriarca',
      memberName: 'Patriarca Sintetico',
      isCustom: true,
      order: 1,
      createdAt: now,
      updatedAt: now,
    });
    const stakePatriarca = db
      .getStakeLeadershipCallings(stakeId)
      .find((c) => c.id === 'stake_fixed_corrupted_1');
    assert.equal(stakePatriarca?.isCustom, false);

    // Regressão estática: nenhum edit sheet pode promover isCustom undefined para true
    const unitSheet = fs.readFileSync(
      path.join(process.cwd(), 'components', 'members', 'CallingEditSheet.tsx'),
      'utf8'
    );
    const stakeSheet = fs.readFileSync(
      path.join(process.cwd(), 'components', 'stake', 'StakeCallingEditSheet.tsx'),
      'utf8'
    );
    assert.doesNotMatch(unitSheet, /calling\?\.isCustom \?\? true/);
    assert.doesNotMatch(stakeSheet, /calling\?\.isCustom \?\? true/);
    assert.match(unitSheet, /Boolean\(calling\?\.isCustom\)/);
    assert.match(stakeSheet, /Boolean\(calling\?\.isCustom\)/);
  });
});
