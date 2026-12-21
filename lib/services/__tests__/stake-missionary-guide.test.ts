import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  getMissionaryGuide,
  saveMissionaryGuide,
  resetMissionaryGuideTopic,
  resetAllOriginalMissionaryGuideTopics,
  canManageMissionaryGuide,
  searchMissionaryGuide,
  createEmptyGuideBlock,
  DEFAULT_MISSIONARY_GUIDE_TOPICS,
} from '../stake-missionary-guide';
import type { User } from '../../types';

describe('Stake Missionary Guide Service', () => {
  const STAKE_ID = 'test-stake-guide';

  beforeEach(() => {
    // Mock local storage
    if (typeof globalThis !== 'undefined') {
      (globalThis as any).localStorage = {
        _data: {} as Record<string, string>,
        getItem(key: string) {
          return this._data[key] || null;
        },
        setItem(key: string, val: string) {
          this._data[key] = String(val);
        },
        removeItem(key: string) {
          delete this._data[key];
        },
        clear() {
          this._data = {};
        },
      };
    }
  });

  test('1. Initial guide contains exactly 6 official topics with correct initial content', () => {
    const guide = getMissionaryGuide(STAKE_ID);
    assert.equal(guide.stakeId, STAKE_ID);
    assert.equal(guide.topics.length, 6);

    // Verify all topics are visible and have blocks
    for (const topic of guide.topics) {
      assert.equal(topic.visible, true);
      assert.ok(topic.blocks.length > 0, `Topic ${topic.id} should have content blocks`);
      assert.equal(topic.isOriginal, true);
    }

    // Verify Topic 1 has Papel do Sumo Conselheiro
    const topic1 = guide.topics[0];
    assert.match(topic1.title, /sumo conselheiro/i);
    assert.equal(topic1.id, 'topic-1-papel-sumo-conselheiro');

    // Verify Topic 6 has Referências e Recursos Oficiais
    const topic6 = guide.topics[5];
    assert.match(topic6.title, /coordenação eficaz/i);
    const refBlock = topic6.blocks.find((b) => b.type === 'references');
    assert.ok(refBlock, 'Topic 6 should contain a references block');
    assert.ok(refBlock.references && refBlock.references.length >= 2);
  });

  test('2. searchMissionaryGuide filters topics by keyword across titles, descriptions, and blocks', () => {
    const guide = getMissionaryGuide(STAKE_ID);

    // Search by title term
    const resultsTitle = searchMissionaryGuide(guide, 'sumo conselheiro');
    assert.ok(resultsTitle.length >= 1);
    assert.equal(resultsTitle[0].id, 'topic-1-papel-sumo-conselheiro');

    // Search by word inside paragraph/description
    const resultsSemanal = searchMissionaryGuide(guide, 'semanal');
    assert.ok(resultsSemanal.length >= 1);

    // Search by word inside questions/content
    const resultsQuorum = searchMissionaryGuide(guide, 'quórum');
    assert.ok(resultsQuorum.length >= 1);

    // Search by word inside list/steps
    const resultsDesignacoes = searchMissionaryGuide(guide, 'designações');
    assert.ok(resultsDesignacoes.length >= 1);

    // Search non-existing term
    const resultsNone = searchMissionaryGuide(guide, 'termo-totalmente-inexistente-xyz');
    assert.equal(resultsNone.length, 0);

    // Empty search returns all topics
    const resultsAll = searchMissionaryGuide(guide, '');
    assert.equal(resultsAll.length, guide.topics.length);
  });

  test('3. saveMissionaryGuide persists changes and retrieves them', () => {
    const guide = getMissionaryGuide(STAKE_ID);
    guide.title = 'Guia Customizado Estaca Teste';
    guide.topics[0].title = '1. Título Modificado pelo Usuário';

    saveMissionaryGuide(STAKE_ID, guide);

    const reloaded = getMissionaryGuide(STAKE_ID);
    assert.equal(reloaded.title, 'Guia Customizado Estaca Teste');
    assert.equal(reloaded.topics[0].title, '1. Título Modificado pelo Usuário');
  });

  test('4. Adding custom topic and reordering works properly', () => {
    const guide = getMissionaryGuide(STAKE_ID);

    const customTopic = {
      id: 'custom-topico-7',
      title: '7. Tópico Especial da Estaca',
      description: 'Diretriz local',
      icon: 'star',
      order: 7,
      visible: true,
      isOriginal: false,
      blocks: [
        {
          id: 'b1',
          type: 'paragraph' as const,
          order: 1,
          text: 'Conteúdo especial',
          isOriginal: false,
        },
      ],
    };

    guide.topics.push(customTopic);
    saveMissionaryGuide(STAKE_ID, guide);

    const reloaded = getMissionaryGuide(STAKE_ID);
    assert.equal(reloaded.topics.length, 7);
    const added = reloaded.topics.find((t) => t.id === 'custom-topico-7');
    assert.ok(added);
    assert.equal(added.isOriginal, false);
  });

  test('5. resetMissionaryGuideTopic restores only the target official topic', () => {
    const guide = getMissionaryGuide(STAKE_ID);
    guide.topics[0].title = 'Título Alterado Temporariamente';
    guide.topics[1].title = 'Tópico 2 Alterado';
    saveMissionaryGuide(STAKE_ID, guide);

    // Reset only topic 1
    const updated = resetMissionaryGuideTopic(STAKE_ID, 'topic-1-papel-sumo-conselheiro');
    assert.equal(updated.topics[0].title, DEFAULT_MISSIONARY_GUIDE_TOPICS[0].title);
    // Topic 2 should remain altered
    assert.equal(updated.topics[1].title, 'Tópico 2 Alterado');
  });

  test('6. resetAllOriginalMissionaryGuideTopics restores topics 1..6 but PRESERVES custom topics', () => {
    const guide = getMissionaryGuide(STAKE_ID);
    // Alter official topic
    guide.topics[0].title = 'Tópico 1 Alterado';
    // Add custom topic
    guide.topics.push({
      id: 'custom-t99',
      title: 'Meu Tópico Customizado',
      description: 'Não deve ser apagado',
      icon: 'handshake',
      order: 7,
      visible: true,
      isOriginal: false,
      blocks: [],
    });
    saveMissionaryGuide(STAKE_ID, guide);

    // Global reset of original topics
    const restored = resetAllOriginalMissionaryGuideTopics(STAKE_ID);

    // Official topic 1 is restored to default
    assert.equal(restored.topics[0].title, DEFAULT_MISSIONARY_GUIDE_TOPICS[0].title);

    // Custom topic MUST still exist!
    const customExists = restored.topics.find((t) => t.id === 'custom-t99');
    assert.ok(customExists, 'Custom topic must be preserved when resetting originals');
    assert.equal(customExists.title, 'Meu Tópico Customizado');
  });

  test('7. createEmptyGuideBlock initializes correct structure for all 7 block types', () => {
    const types = ['subtitle', 'paragraph', 'list', 'steps', 'highlight', 'questions', 'references'] as const;

    for (const type of types) {
      const block = createEmptyGuideBlock(type, 1);
      assert.equal(block.type, type);
      assert.ok(block.id);

      if (type === 'list') {
        assert.ok(Array.isArray(block.items));
        assert.equal(typeof block.ordered, 'boolean');
      } else if (type === 'steps') {
        assert.ok(Array.isArray(block.steps));
      } else if (type === 'questions') {
        assert.ok(Array.isArray(block.items));
      } else if (type === 'references') {
        assert.ok(Array.isArray(block.references));
      }
    }
  });

  test('8. canManageMissionaryGuide verifies leadership permissions', () => {
    const stakeAdminUser: User = {
      id: 'u-admin',
      username: 'estaca',
      role: 'estaca',
      unitId: 'u1',
      stakeId: STAKE_ID,
    };
    assert.equal(canManageMissionaryGuide(stakeAdminUser, STAKE_ID), true);

    const unitLeaderUser: User = {
      id: 'u-ward',
      username: 'bispo',
      role: 'unidade',
      unitId: 'u1',
    };
    assert.equal(canManageMissionaryGuide(unitLeaderUser, STAKE_ID), false);

    assert.equal(canManageMissionaryGuide(null, STAKE_ID), false);
  });
});
