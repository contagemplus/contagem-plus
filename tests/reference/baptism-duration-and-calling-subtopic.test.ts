import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { formatMembershipDurationLabel } from '@/lib/analytics/member-status';
import { computeOverlayViewportLayout } from '@/lib/hooks/useMobileKeyboardScroll';
import {
  groupCallingsHierarchical,
  resolveCanonicalCallingSubtopic,
} from '@/lib/services/callings';
import type { UnitCalling } from '@/lib/types';

const ROOT = process.cwd();

describe('Tempo de membro (data de batismo) e subtópico automático/obrigatório em chamados', () => {
  it('1. formatMembershipDurationLabel calcula meses e anos corretamente (ex.: "Membro há 8 meses")', () => {
    const ref = new Date(2026, 11, 29); // 29/12/2026

    assert.equal(formatMembershipDurationLabel('10/04/2026', ref), 'Membro há 8 meses');
    assert.equal(formatMembershipDurationLabel('2026-04-10', ref), 'Membro há 8 meses');
    assert.equal(formatMembershipDurationLabel('29/11/2026', ref), 'Membro há 1 mês');
    assert.equal(formatMembershipDurationLabel('20/12/2026', ref), 'Membro há menos de 1 mês');
    assert.equal(formatMembershipDurationLabel('29/12/2025', ref), 'Membro há 1 ano');
    assert.equal(formatMembershipDurationLabel('29/10/2025', ref), 'Membro há 1 ano e 2 meses');
    assert.equal(formatMembershipDurationLabel('29/12/2024', ref), 'Membro há 2 anos');

    // Data futura, sem ano ou vazia
    assert.equal(formatMembershipDurationLabel('10/01/2027', ref), null);
    assert.equal(formatMembershipDurationLabel('10/04', ref), null);
    assert.equal(formatMembershipDurationLabel('', ref), null);
    assert.equal(formatMembershipDurationLabel(null, ref), null);
  });

  it('2. resolveCanonicalCallingSubtopic vincula secretários e chamados com subtópico obrigatório', () => {
    assert.deepEqual(
      resolveCanonicalCallingSubtopic('Bispado e Secretários', 'Secretário da Ala'),
      {
        canonicalSubtopic: 'Secretários',
        requiresSubtopic: true,
        allowedSubtopics: ['Secretários'],
      }
    );

    assert.deepEqual(
      resolveCanonicalCallingSubtopic('Presidência do Ramo e Secretários', 'Secretário do Ramo', true),
      {
        canonicalSubtopic: 'Secretários',
        requiresSubtopic: true,
        allowedSubtopics: ['Secretários'],
      }
    );

    assert.deepEqual(
      resolveCanonicalCallingSubtopic('Bispado e Secretários', 'Secretário Adjunto Personalizado'),
      {
        canonicalSubtopic: 'Secretários',
        requiresSubtopic: true,
        allowedSubtopics: ['Secretários'],
      }
    );

    assert.deepEqual(
      resolveCanonicalCallingSubtopic('Bispado e Secretários', 'Bispo'),
      {
        canonicalSubtopic: undefined,
        requiresSubtopic: false,
        allowedSubtopics: [],
      }
    );

    const rapazesSec = resolveCanonicalCallingSubtopic('Rapazes', 'Secretário');
    assert.equal(rapazesSec.requiresSubtopic, true);
    assert.equal(rapazesSec.canonicalSubtopic, undefined);
    assert.ok(rapazesSec.allowedSubtopics.length >= 2);
  });

  it('3. groupCallingsHierarchical move Secretário da Ala salvo sem subtópico para dentro de "Secretários"', () => {
    const callings: UnitCalling[] = [
      {
        id: 'c1',
        unitId: 'u_synth',
        organization: 'Bispado e Secretários',
        title: 'Bispo',
        order: 1,
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'c2',
        unitId: 'u_synth',
        organization: 'Bispado e Secretários',
        title: 'Primeiro Conselheiro no Bispado',
        order: 2,
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'c3',
        unitId: 'u_synth',
        organization: 'Bispado e Secretários',
        title: 'Secretário da Ala',
        subtopic: undefined,
        order: 3,
        createdAt: '',
        updatedAt: '',
      },
    ];

    const grouped = groupCallingsHierarchical(callings);
    const bispado = grouped.find((g) => g.topic === 'Bispado e Secretários');
    assert.ok(bispado);
    assert.equal(
      bispado.directCallings.some((c) => c.id === 'c3'),
      false,
      'Secretário da Ala não deve ficar em directCallings abaixo dos conselheiros'
    );
    const secretariosSub = bispado.subgroups.find((s) => s.subtopic === 'Secretários');
    assert.ok(secretariosSub, 'Subtópico Secretários deve existir');
    assert.equal(secretariosSub.callings.some((c) => c.id === 'c3'), true);
  });

  it('4. Telas e componentes integram formatMembershipDurationLabel, filtro por subtópico e bloqueio de salvamento', () => {
    const memberForm = fs.readFileSync(
      path.join(ROOT, 'app', '(app)', 'unidade', 'membros', '[id]', 'page.tsx'),
      'utf8'
    );
    assert.match(memberForm, /formatMembershipDurationLabel/);
    assert.match(memberForm, /baptismDurationLabel/);

    const profileSheet = fs.readFileSync(
      path.join(ROOT, 'components', 'MemberProfileSheet.tsx'),
      'utf8'
    );
    assert.match(profileSheet, /formatMembershipDurationLabel/);
    assert.match(profileSheet, /membershipDurationLabel/);

    const autocomplete = fs.readFileSync(
      path.join(ROOT, 'components', 'unit', 'calling-autocomplete.tsx'),
      'utf8'
    );
    assert.match(autocomplete, /onSelectSuggestion/);
    assert.match(autocomplete, /selectedSubtopic/);
    assert.match(autocomplete, /matchesSelectedScope/);

    const editSheet = fs.readFileSync(
      path.join(ROOT, 'components', 'members', 'CallingEditSheet.tsx'),
      'utf8'
    );
    assert.match(editSheet, /resolveCanonicalCallingSubtopic/);
    assert.match(editSheet, /não pode ser salvo sem subtópico/);
    assert.match(editSheet, /disabled=\{canonicalSubtopicInfo\.requiresSubtopic\}/);
    assert.match(editSheet, /bg-info-container text-on-info-container/);
  });

  it('5. computeOverlayViewportLayout adapta AppBottomSheet e AppDialog ao teclado virtual mobile', () => {
    // Teclado fechado
    assert.deepEqual(
      computeOverlayViewportLayout({
        innerHeight: 800,
        visualViewportHeight: 800,
        visualViewportOffsetTop: 0,
        visualViewportScale: 1,
        virtualKeyboardHeight: 0,
      }),
      {
        isKeyboardOpen: false,
        top: 0,
        height: 800,
        maxSheetHeight: 720,
      }
    );

    // Android resizes-visual
    assert.deepEqual(
      computeOverlayViewportLayout({
        innerHeight: 800,
        visualViewportHeight: 460,
        visualViewportOffsetTop: 0,
        visualViewportScale: 1,
        virtualKeyboardHeight: 0,
      }),
      {
        isKeyboardOpen: true,
        top: 0,
        height: 460,
        maxSheetHeight: 448,
      }
    );

    // iOS Safari com offsetTop > 0
    assert.deepEqual(
      computeOverlayViewportLayout({
        innerHeight: 844,
        visualViewportHeight: 500,
        visualViewportOffsetTop: 24,
        visualViewportScale: 1,
        virtualKeyboardHeight: 0,
      }),
      {
        isKeyboardOpen: true,
        top: 24,
        height: 500,
        maxSheetHeight: 488,
      }
    );

    // VirtualKeyboard API
    assert.deepEqual(
      computeOverlayViewportLayout({
        innerHeight: 800,
        visualViewportHeight: 800,
        visualViewportOffsetTop: 0,
        visualViewportScale: 1,
        virtualKeyboardHeight: 320,
      }),
      {
        isKeyboardOpen: true,
        top: 0,
        height: 480,
        maxSheetHeight: 468,
      }
    );

    // Pinch-zoom não é teclado
    assert.equal(
      computeOverlayViewportLayout({
        innerHeight: 800,
        visualViewportHeight: 460,
        visualViewportScale: 1.5,
      }).isKeyboardOpen,
      false
    );
  });

  it('6. AppBottomSheet, AppDialog e FloatingDropdownPortal integram visualViewport e regras permanentes', () => {
    const sheetSrc = fs.readFileSync(
      path.join(ROOT, 'components', 'design-system', 'sheets', 'AppBottomSheet.tsx'),
      'utf8'
    );
    assert.match(sheetSrc, /useOverlayVisualViewport/);
    assert.match(sheetSrc, /style=\{containerStyle\}/);
    assert.match(sheetSrc, /style=\{panelStyle\}/);
    assert.match(sheetSrc, /data-floating-dropdown/);
    assert.match(sheetSrc, /data-sheet-close/);
    assert.match(sheetSrc, /touch-pan-y/);

    const dialogSrc = fs.readFileSync(
      path.join(ROOT, 'components', 'design-system', 'modals', 'AppDialog.tsx'),
      'utf8'
    );
    assert.match(dialogSrc, /useOverlayVisualViewport/);
    assert.match(dialogSrc, /style=\{containerStyle\}/);
    assert.match(dialogSrc, /style=\{panelStyle\}/);
    assert.match(dialogSrc, /data-floating-dropdown/);

    const dropdownSrc = fs.readFileSync(
      path.join(ROOT, 'components', 'design-system', 'forms', 'FloatingDropdownPortal.tsx'),
      'utf8'
    );
    assert.match(dropdownSrc, /data-floating-dropdown="true"/);
  });
});
