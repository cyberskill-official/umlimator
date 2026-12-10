# Conformance: the pert / cpm schedule network

Release 2026.12.3 (v3 modular pack `@cyberskill/umlimator/ops`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ops.schedule-network"` is a pert / cpm schedule network. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/ops` (or loaded on demand via `loadDiagramPack('ops.schedule-network')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/ops-schedule-network.json`](../../../examples/types/ops-schedule-network.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Start Milestone | `ops.StartMilestone` | drawn as PERT / CPM schedule network start milestone shape with `var(--um-*)` skin tokens |
| Activity | `ops.Activity`; props `duration`, `optimistic`, `mostLikely`, `pessimistic` | drawn as PERT / CPM schedule network activity shape with `var(--um-*)` skin tokens |
| End Milestone | `ops.EndMilestone` | drawn as PERT / CPM schedule network end milestone shape with `var(--um-*)` skin tokens |
| Precedence | `ops.Precedence`; props `lag` | routed connector styled for precedence |

Rules (`src/packs/ops.js`): `pert-cycle` (schedule network must be a DAG); `pert-estimates` (PERT estimates satisfy Optimistic <= Most Likely <= Pessimistic).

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
