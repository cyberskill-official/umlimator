# Conformance: the architecture modernization delta

Release 2026.12.3 (v3 modular pack `@cyberskill/umlimator/ea`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ea.arch-delta"` is a architecture modernization delta. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/ea` (or loaded on demand via `loadDiagramPack('ea.arch-delta')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/ea-arch-delta.json`](../../../examples/types/ea-arch-delta.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Zone | `ea.Zone`; props `state` | drawn as architecture modernization delta zone shape with `var(--um-*)` skin tokens |
| System node | `ea.SystemNode`; props `state`, `phase`, `target` | drawn as architecture modernization delta system node shape with `var(--um-*)` skin tokens |
| Service node | `ea.ServiceNode`; props `state`, `phase`, `target` | drawn as architecture modernization delta service node shape with `var(--um-*)` skin tokens |
| Data node | `ea.DataNode`; props `state`, `phase` | drawn as architecture modernization delta data node shape with `var(--um-*)` skin tokens |
| Delta Flow | `ea.DeltaFlow`; props `state` | routed connector styled for delta flow |

Rules (`src/packs/ea.js`): `delta-state` (delta state is retain, modernize, introduce or decommission); `delta-retired-flow` (a decommissioned node does not originate new flows).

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
