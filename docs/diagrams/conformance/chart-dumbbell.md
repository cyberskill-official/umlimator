# Conformance: the dumbbell & dot range comparison chart

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/charts`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"chart.dumbbell"` is a dumbbell and dot range comparison chart. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/charts` (or loaded on demand via `loadDiagramPack('chart.dumbbell')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/chart-dumbbell.json`](../../../examples/types/chart-dumbbell.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Dumbbell Range | `chart.Range`; props `start`, `end` | hollow start dot and filled end dot linked by polarity-colored gap connector segment and delta readout |

Rules (`src/packs/charts.js`): `dumbbell-numeric` (dumbbell start and end values must be finite numbers).

**Layout & flow:** Deterministic shared-scale range rows or columns honoring `direction`, `grid` snapping, `compare` simulation, and `view.layout` pins.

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
