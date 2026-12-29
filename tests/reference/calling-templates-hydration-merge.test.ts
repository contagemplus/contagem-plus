import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  OFFICIAL_CALLING_TEMPLATES,
  calculateCallingOrder,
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
});
