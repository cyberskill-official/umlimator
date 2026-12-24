# Conformance: the multi-period rank bump chart

Release 2026.12.9 (v3 modular pack `@cyberskill/umlimator/charts`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"chart.bump"` is a multi-period rank bump chart. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/charts` (or loaded on demand via `loadDiagramPack('chart.bump')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/chart-bump.json`](../../../examples/types/chart-bump.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Ranked Series | `chart.Series`; props `ranks` | smooth S-curve rank trajectory across period columns with numbered rank dots and endpoint badge |
| Rank Point | `chart.Point`; props `ranks` | discrete period rank node inside the bump grid |

Rules (`src/packs/charts.js`): `bump-rank` (bump chart ranks must be positive numbers >= 1; a rank the properties panel wrote as text is read as its number).

**Layout & flow:** Deterministic period-column rank trajectory layout honoring `direction`, `grid` snapping, `compare` simulation, and `view.layout` pins.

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
