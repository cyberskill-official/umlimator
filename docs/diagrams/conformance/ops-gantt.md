# Conformance: the gantt schedule & critical path

Release 2026.12.2 (v3 modular pack `@cyberskill/umlimator/ops`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ops.gantt"` is a gantt schedule & critical path. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/ops` (or loaded on demand via `loadDiagramPack('ops.gantt')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/ops-gantt.json`](../../../examples/types/ops-gantt.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Phase | `ops.Phase` | drawn as Gantt schedule & critical path phase shape with `var(--um-*)` skin tokens |
| Task | `ops.Task`; props `start`, `duration`, `progress`, `assignee` | drawn as Gantt schedule & critical path task shape with `var(--um-*)` skin tokens |
| Milestone | `ops.Milestone`; props `start` | drawn as Gantt schedule & critical path milestone shape with `var(--um-*)` skin tokens |
| Dependency | `ops.Dependency`; props `kind`, `lag` | routed connector styled for dependency |

Rules (`src/packs/ops.js`): `gantt-cycle` (Gantt dependencies must form an acyclic DAG); `gantt-duration` (task duration must be >= 0).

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
