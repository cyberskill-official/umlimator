# Conformance: the it current-state landscape

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/ea`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ea.it-state"` is a it current-state landscape. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/ea` (or loaded on demand via `loadDiagramPack('ea.it-state')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/ea-it-state.json`](../../../examples/types/ea-it-state.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Domain | `ea.Domain`; props `owner` | drawn as IT current-state landscape domain shape with `var(--um-*)` skin tokens |
| Application | `ea.Application`; props `lifecycle`, `tech`, `owner` | drawn as IT current-state landscape application shape with `var(--um-*)` skin tokens |
| Platform | `ea.Platform`; props `lifecycle`, `tech` | drawn as IT current-state landscape platform shape with `var(--um-*)` skin tokens |
| Database | `ea.Database`; props `lifecycle`, `tech` | drawn as IT current-state landscape database shape with `var(--um-*)` skin tokens |
| Integration | `ea.Integration`; props `tech` | drawn as IT current-state landscape integration shape with `var(--um-*)` skin tokens |
| External system | `ea.ExternalSystem`; props `owner` | drawn as IT current-state landscape external system shape with `var(--um-*)` skin tokens |
| Legacy system | `ea.LegacySystem`; props `lifecycle`, `owner` | drawn as IT current-state landscape legacy system shape with `var(--um-*)` skin tokens |
| Integration Flow | `ea.IntegrationFlow`; props `protocol` | routed connector styled for integration flow |
| Data Feed | `ea.DataFeed`; props `protocol` | routed connector styled for data feed |

Rules (`src/packs/ea.js`): `it-lifecycle` (application lifecycle uses TIME values (invest, tolerate, migrate, eliminate)); `it-legacy-owner` (legacy or eliminate-tier systems name an owner).

**Layout & flow:** Supports `arrange: "flow"` via `flowRole`/`zoneOf`, `direction`, `grid` snapping, and `stableFrom` pins.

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
