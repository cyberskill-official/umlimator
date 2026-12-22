# Conformance: the Venn diagram

Release 2026.12.8 (v3 modular pack `@cyberskill/umlimator/strategy`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"strat.venn"` is a Venn set-intersection diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/strategy` (or loaded on demand via `loadDiagramPack('strat.venn')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. (The legacy unified id `"strat.loop-venn-pyramid"` remains supported as a backward-compatible alias.) The example is [`examples/types/strat-venn.json`](../../../examples/types/strat-venn.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Set | `strat.Set`, `strat.Node`; props `tone`, `weight` | overlapping translucent set circles (`color-mix` + `var(--um-*)`) with centered unboxed labels |
| Intersection / Relation | `strat.Intersection`, `strat.Relation` | routed connector between set regions |
| Comment | `uml.Comment`, `uml.CommentLink` | folded-corner note and dashed connector |

Rules (`src/packs/strategy.js`): `lvp-mode` (mode must be one of loop, venn, pyramid or funnel); `lvp-items` (diagram should contain at least 2 elements).

**Layout & flow:** Deterministic Venn set placement honoring `direction` and `grid` snapping. A set is placed by its order among the sets. The view holds no pins: a drag on the canvas is put back, Alt + an arrow moves nothing, and a pin in `view.layout` is not read.

## Left out

External non-standard vendor extensions outside the listed element/line types are left as plain cards or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

## Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

## Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

## Tests

`tests/packs-1.test.mjs`, `tests/packs-2.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
