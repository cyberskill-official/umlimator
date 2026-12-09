# Conformance: the boxplot & violin distribution chart

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/charts`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"chart.boxplot"` is a boxplot and violin distribution chart. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/charts` (or loaded on demand via `loadDiagramPack('chart.boxplot')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/chart-boxplot.json`](../../../examples/types/chart-boxplot.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Distribution | `chart.Distribution`; props `min`, `q1`, `median`, `q3`, `max`, `outliers`, `violin`, `samples` | min–max whiskers, Q1–Q3 IQR box, Q2 median accent bar, optional KDE violin envelope, and outlier dots using `var(--um-*)` tokens |

Rules (`src/packs/charts.js`): `boxplot-order` (boxplot quantiles must satisfy `min <= q1 <= median <= q3 <= max`).

**Layout & flow:** Deterministic shared-scale distribution layout honoring `direction`, `grid` snapping, and `view.layout` pins.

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
