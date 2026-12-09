# Conformance: the donut, pie & semi-circle gauge chart

Release 2026.12.2 (v3 modular pack `@cyberskill/umlimator/charts`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"chart.donut"` is a donut, pie, or semi-circle gauge chart. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/charts` (or loaded on demand via `loadDiagramPack('chart.donut')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/chart-donut.json`](../../../examples/types/chart-donut.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Slice | `chart.Slice`; props `value`, `category`, `variant` | proportional `arcSlice` ring, pie, or semi-circle sector with leader line and callout card using `var(--um-*)` tokens |
| Gauge Metric | `chart.Gauge`; props `value`, `variant` | semi-circle gauge arc with center KPI readout |

Rules (`src/packs/charts.js`): `donut-value` (donut slice values must be finite non-negative numbers).

**Layout & flow:** Deterministic radial slice geometry starting at 12 o'clock, honoring `direction`, `grid` snapping, and `view.layout` pins.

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
