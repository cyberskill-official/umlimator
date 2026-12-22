# Conformance: the sankey flow chart

Release 2026.12.8 (v3 modular pack `@cyberskill/umlimator/charts`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"chart.sankey"` is a sankey flow chart. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/charts` (or loaded on demand via `loadDiagramPack('chart.sankey')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/chart-sankey.json`](../../../examples/types/chart-sankey.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Stage | `chart.Stage`; props `column`, `value` | drawn as Sankey flow chart stage shape with `var(--um-*)` skin tokens |
| Proportional Flow | `chart.Flow`; props `value` | routed connector styled for proportional flow |

Rules (`src/packs/charts.js`): `sankey-value` (Sankey flow values must be positive finite numbers).

**Layout & flow:** Deterministic specialized pack geometry honoring `direction`, `grid` snapping, and `view.layout` pins. A stage's column is its `column`, or one after the stage that flows into it; a pin orders the bars of a column, by the pin's column and then its row. So a bar dragged up or down takes that place among the bars of its column, and a bar dragged toward another column stays in its own and goes to that end of it.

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
