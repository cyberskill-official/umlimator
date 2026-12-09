# Conformance: the cross-functional swimlanes

Release 2026.12.2 (v3 modular pack `@cyberskill/umlimator/ops`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ops.swimlane"` is a cross-functional swimlanes. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/ops` (or loaded on demand via `loadDiagramPack('ops.swimlane')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/ops-swimlane.json`](../../../examples/types/ops-swimlane.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Lane | `ops.Lane`; props `order`, `role` | drawn as cross-functional swimlanes lane shape with `var(--um-*)` skin tokens |
| Start | `ops.Start` | drawn as cross-functional swimlanes start shape with `var(--um-*)` skin tokens |
| Step | `ops.Step`; props `lane`, `sla`, `duration` | drawn as cross-functional swimlanes step shape with `var(--um-*)` skin tokens |
| Decision | `ops.Decision` | drawn as cross-functional swimlanes decision shape with `var(--um-*)` skin tokens |
| Handoff gate | `ops.HandoffGate` | drawn as cross-functional swimlanes handoff gate shape with `var(--um-*)` skin tokens |
| End | `ops.End` | drawn as cross-functional swimlanes end shape with `var(--um-*)` skin tokens |
| Handoff | `ops.Handoff`; props `sla`, `artifact` | routed connector styled for handoff |
| Escalation | `ops.Escalation` | routed connector styled for escalation |

Rules (`src/packs/ops.js`): `swimlane-assignment` (steps belong to a swimlane when lanes are defined); `swimlane-handoff` (cross-lane handoffs should name the artifact or SLA).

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
