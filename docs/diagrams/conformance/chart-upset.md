# Conformance: the UpSet set-intersection chart

Release 2026.12.3 (v3 modular pack `@cyberskill/umlimator/charts2`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"chart.upset"` is an UpSet set-intersection chart. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/charts2` (or loaded on demand via `loadDiagramPack('chart.upset')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/chart-upset.json`](../../../examples/types/chart-upset.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Set | `chart.Set`; props `size` | horizontal set-size bar aligned with matrix row |
| Intersection | `chart.Intersection`; props `sets`, `size` | vertical cardinality bar over connected membership dots |

Rules (`src/packs/charts2.js`): `upset-sets` (UpSet intersections must reference existing sets with non-negative sizes).

**Layout & flow:** Deterministic specialized pack geometry honoring `direction`, `grid` snapping, and `stableFrom` pins.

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

`tests/phase4-m7.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
