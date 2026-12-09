# Conformance: the attack tree

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/sec`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"sec.attack-tree"` is an AND / OR attack tree. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sec` (or loaded on demand via `loadDiagramPack('sec.attack-tree')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/sec-attack-tree.json`](../../../examples/types/sec-attack-tree.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Threat goal | `sec.ThreatGoal`; props `likelihood` | shield card with threat badge and `var(--um-*)` skin tokens |
| AND gate | `sec.AndGate` | IEC/ANSI boolean AND gate geometry (`TYPED_SHAPES.gatePath`) |
| OR gate | `sec.OrGate` | IEC/ANSI boolean OR gate geometry (`TYPED_SHAPES.gatePath`) |
| Attack step | `sec.AttackStep`; props `likelihood`, `cost`, `feasible` | chamfered step card with likelihood and cost tags |
| Countermeasure | `sec.Countermeasure` | dashed green mitigation shield card |
| Decomposes | `sec.Decomposes` | routed decomposition arrow |
| Requires | `sec.Requires` | dashed security dependency arrow into AND gate inputs |
| Mitigates | `sec.Mitigates` | dashed green control edge |

Rules (`src/packs/sec.js`): `attack-tree-cycle` (attack tree decomposition cannot contain cycles); `attack-tree-likelihood` (likelihood must be low, medium, high, or critical when specified); `attack-tree-gate-children` (AND/OR attack gates should decompose into at least 2 child nodes).

**Layout & flow:** Supports `arrange: "flow"` via `flowRole`/`zoneOf`, `direction`, `grid` snapping, and `stableFrom` pins.

## Left out

Quantitative Bayesian belief propagation is not auto-computed. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

## Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

## Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

## Tests

`tests/phase4-m4.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
