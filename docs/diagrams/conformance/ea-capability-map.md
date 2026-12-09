# Conformance: the capability heatmap

Release 2026.12.2 (v3 modular pack `@cyberskill/umlimator/ea`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ea.capability-map"` is a capability heatmap. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/ea` (or loaded on demand via `loadDiagramPack('ea.capability-map')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/ea-capability-map.json`](../../../examples/types/ea-capability-map.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Capability Domain | `ea.CapabilityGroup`; props `owner` | drawn as capability heatmap capability domain shape with `var(--um-*)` skin tokens |
| Capability | `ea.Capability`; props `level`, `maturity`, `heat`, `status`, `owner` | drawn as capability heatmap capability shape with `var(--um-*)` skin tokens |
| Dependency | `ea.Dependency` | routed connector styled for dependency |

Rules (`src/packs/ea.js`): `capability-maturity` (capability maturity is between 1 and 5); `capability-heat` (capability heat/criticality is low, medium, high or critical (or 0..1)); `capability-unique` (sibling capability names under the same parent are unique).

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

Every drawn node and line carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

## Tests

`tests/packs-1.test.mjs`, `tests/packs-2.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
