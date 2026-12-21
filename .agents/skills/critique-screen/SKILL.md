---
name: critique-screen
description: >-
  Run all seven visual critiques on a screen (hierarchy, brand consistency,
  composition, typography, colour, affordance, and information density) and
  output a prioritised fix list (P1/P2/P3). Adapted from
  Owl-Listener/designer-skills (`visual-critique:critique-screen`).
license: MIT
metadata:
  source: Owl-Listener/designer-skills
  original_path: visual-critique/commands/critique-screen.md
  commit: 42241ae
---

# critique-screen

Run a full visual critique of a screen across hierarchy, brand, composition, typography, colour, affordance, and information density.

## Steps

1. **Visual hierarchy** — Analyse entry point, eye flow, weight, and emphasis using [critique-visual-hierarchy](./references/critique-visual-hierarchy/SKILL.md).
2. **Brand consistency** — Check mood, voice, and token alignment using [critique-brand-consistency](./references/critique-brand-consistency/SKILL.md).
3. **Composition** — Evaluate balance, whitespace, rhythm, and gestalt using [critique-composition](./references/critique-composition/SKILL.md).
4. **Typography** — Audit scale, readability, consistency, and token compliance using [critique-typography](./references/critique-typography/SKILL.md).
5. **Colour** — Audit contrast ratios, palette coherence, semantic colour use, and accessibility using [critique-color](./references/critique-color/SKILL.md).
6. **Affordance** — Evaluate clickability signals, state visibility, CTA clarity, and action discoverability using [critique-affordance](./references/critique-affordance/SKILL.md).
7. **Information density** — Assess cognitive load, content priority, scanning patterns, and progressive disclosure using [critique-information-density](./references/critique-information-density/SKILL.md).
8. **Prioritise** — Collect every flagged issue from all seven critiques and rank them:
   - **P1 — Critical**: Breaks usability, accessibility, or brand compliance; fix before shipping.
   - **P2 — Important**: Degrades experience or creates inconsistency; fix in current sprint.
   - **P3 — Polish**: Minor visual refinement; address when capacity allows.

## Output

A single prioritised fix list grouped by priority level. Each item includes:
- **Issue**: what is wrong
- **Dimension**: which critique area it belongs to (Hierarchy / Brand / Composition / Typography / Colour / Affordance / Density)
- **Fix**: the specific change required

Conclude with a one-paragraph overall assessment noting the strongest and weakest dimension.
