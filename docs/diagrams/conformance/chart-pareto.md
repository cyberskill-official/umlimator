# Conformance: the Pareto chart

Release 2026.12.2 (v3 modular pack `@cyberskill/umlimator/charts`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"chart.pareto"` is a Pareto chart with sorted frequency bars and cumulative percentage curve. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/charts` (or loaded on demand via `loadDiagramPack('chart.pareto')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/chart-pareto.json`](../../../examples/types/chart-pareto.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Pareto Category | `chart.Category`; props `value` | descending sorted bar tinted for vital-few (<= 80%), paired with dual-axis cumulative `%` polyline and dashed 80% threshold guide |

Rules (`src/packs/charts.js`): `pareto-nonneg` (Pareto frequencies must be finite non-negative numbers).

**Layout & flow:** Deterministic descending sort with dual-axis scaling honoring `direction`, `grid` snapping, and `view.layout` pins.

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
