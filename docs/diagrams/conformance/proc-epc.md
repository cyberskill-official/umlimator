# Conformance: Event-Driven Process Chain (EPC)

Release 2026.12.2 (v3 modular pack `@cyberskill/umlimator/proc`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"proc.epc"` is an **Event-Driven Process Chain (EPC)** (hexagonal Events, rounded stadium Functions, circular AND/OR/XOR logic connectors, Organizational Units, and Data Objects). It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/proc`. The example is [`examples/types/proc-epc.json`](../../../examples/types/proc-epc.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Event | `epc.Event` | elongated hexagonal event card |
| Function | `epc.Function`; props `system` | rounded stadium activity card |
| Logic Connectors | `epc.And`, `epc.Or`, `epc.Xor` | circular connector nodes with `∧`, `∨`, and `×` symbols |
| OrgUnit / DataObject | `epc.OrgUnit`, `epc.DataObject` | side organizational unit and folded data artifact badges |
| Links | `epc.ControlFlow`, `epc.OrgAssign`, `epc.DataLink` | solid control flow arrows and dashed org/data associations |

Rules (`src/packs/proc.js`): `epc-alternation` (Events and Functions alternate along control flow); `epc-start-end-event` (EPC chain includes at least one Event).

**Layout & flow:** Deterministic alternating chain layout honoring `direction`, `grid` snapping, `view.layout` pins, and `stableFrom` pins.

## Left out

External non-standard vendor extensions outside the listed element/line types are left as plain cards or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

## Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

## Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation, `describe()`, and `packet-flow` tours. Contrast meets WCAG 2.2 AA/AAA across all editorial skins.

## Tests

`tests/phase4-m5.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
