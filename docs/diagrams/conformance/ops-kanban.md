# Conformance: the kanban wip board

Release 2026.12.3 (v3 modular pack `@cyberskill/umlimator/ops`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ops.kanban"` is a kanban wip board. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/ops` (or loaded on demand via `loadDiagramPack('ops.kanban')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/ops-kanban.json`](../../../examples/types/ops-kanban.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Column | `ops.Column`; props `order`, `wipLimit` | drawn as Kanban WIP board column shape with `var(--um-*)` skin tokens |
| Card | `ops.Card`; props `priority`, `blocked`, `blockedReason`, `assignee`, `points` | drawn as Kanban WIP board card shape with `var(--um-*)` skin tokens |
| Blocked By | `ops.BlockedBy` | routed connector styled for blocked by |
| Related | `ops.Related` | routed connector styled for related |

Rules (`src/packs/ops.js`): `kanban-wip` (column card count must not exceed WIP limit); `kanban-blocked-reason` (blocked cards specify a blockedReason).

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
