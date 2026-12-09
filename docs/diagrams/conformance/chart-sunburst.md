# Conformance: the hierarchical radial sunburst chart

Release 2026.12.2 (v3 modular pack `@cyberskill/umlimator/charts`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"chart.sunburst"` is a hierarchical radial sunburst chart. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/charts` (or loaded on demand via `loadDiagramPack('chart.sunburst')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/chart-sunburst.json`](../../../examples/types/chart-sunburst.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Sunburst Sector | `chart.Sector`; `parent`, props `value` | concentric `arcSlice` ring sector scaled proportionally within its parent's angular span |
| Root | `chart.Root`; props `value` | inner-ring sector anchoring descendant child arcs |

Rules (`src/packs/charts.js`): `sunburst-positive` (sunburst sector values must be finite positive numbers).

**Layout & flow:** Deterministic depth-first hierarchical arc partitioning honoring `direction`, `grid` snapping, and `view.layout` pins.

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
