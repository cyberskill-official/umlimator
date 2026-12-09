# Conformance: Configurable N×M Strategy Matrix

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/strategy`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"strat.matrix-2x2"` is a configurable N×M strategy matrix. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/strategy`. The example is [`examples/types/strat-matrix-2x2.json`](../../../examples/types/strat-matrix-2x2.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Matrix Item | `strat.Item`, `strat.Sticky`; props `col`, `row`, `score`, `tone` | sticky note placed in cell `(col, row)` with non-overlapping stacking |
| Move | `strat.Move` | strategic transition arrow between matrix cells |
| Comment | `uml.Comment`, `uml.CommentLink` | folded-corner note and dashed connector |

Rules (`src/packs/strategy.js`): `matrix-bounds` (item `col` and `row` indices must lie within `[0, cols-1]` and `[0, rows-1]`).

**Layout & flow:** Configurable N×M matrix honoring `direction`, `grid` snapping, and `view.layout` pins.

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
