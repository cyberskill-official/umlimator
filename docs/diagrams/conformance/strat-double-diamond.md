# Conformance: Design Thinking Double Diamond

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/strategy`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"strat.double-diamond"` is a Design Thinking Double Diamond diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/strategy`. The example is [`examples/types/strat-double-diamond.json`](../../../examples/types/strat-double-diamond.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Phase / Deliverable | `strat.Phase`, `strat.Deliverable`; props `phase`, `deliverable` | stadium pill inside Discover, Define, Develop, or Deliver diamond |
| Synthesis Gate | `strat.Gate`; props `phase` | diamond milestone gate at convergence points |
| Phase Flow | `strat.Flow` | directed arrow across design phases |

Rules (`src/packs/strategy.js`): `diamond-phase` (items should target `discover`, `define`, `develop`, or `deliver`).

**Layout & flow:** Twin adjoining diamond polygons honoring `grid` snapping and `view.layout` pins.

## Left out

External non-standard extensions outside the listed element/line types are flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively.

## Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

## Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

## Tests

`tests/phase4-m8.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
