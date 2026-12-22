# Conformance: the circular chord flow diagram

Release 2026.12.8 (v3 modular pack `@cyberskill/umlimator/charts`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"chart.chord"` is a circular chord flow diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/charts` (or loaded on demand via `loadDiagramPack('chart.chord')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/chart-chord.json`](../../../examples/types/chart-chord.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Entity | `chart.Entity`; props `value` | outer circular `arcSlice` perimeter arc and non-overlapping entity callout node |
| Chord Flow | `chart.Chord`; `from`, `to`, props `value` | internal cubic-Bezier weighted ribbon connecting source and target arc slices |

Rules (`src/packs/charts.js`): `chord-value` (chord flow values must be finite positive numbers).

**Layout & flow:** Deterministic radial perimeter allocation and interior Bezier chord routing honoring `direction` and `grid` snapping. An entity's arc is placed in the order of the view's `nodeIds`, its card beside its arc. The view holds no pins: a drag on the canvas is put back, Alt + an arrow moves nothing, and a pin in `view.layout` is not read.

## Left out

External non-standard vendor extensions outside the listed element/line types are left as plain cards or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

## Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

## Accessibility

Every drawn node carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

## Tests

`tests/phase4-m6.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
