# Conformance: IDEF0 functional modeling (ICOM)

Release 2026.12.2 (v3 modular pack `@cyberskill/umlimator/proc`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"proc.idef0"` is an **IDEF0 functional ICOM diagram** (stepped diagonal Function boxes labeled `A1`, `A2`, ... with strict 4-side ICOM arrow routing: Left Input, Top Control, Bottom Mechanism, and Right Output). It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/proc`. The example is [`examples/types/proc-idef0.json`](../../../examples/types/proc-idef0.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Function | `idef0.Function`; props `nodeNumber` | sharp rectangular A-node box with 4-side ICOM port indicators |
| ICOM Nodes | `idef0.Input`, `idef0.Control`, `idef0.Mechanism`, `idef0.Output` | dashed-border ICOM role boxes positioned on their respective sides |
| ICOM Arrows | `idef0.InputArrow`, `idef0.ControlArrow`, `idef0.MechanismArrow`, `idef0.OutputArrow`, `idef0.CallArrow` | orthogonal arrows entering Left (Input), Top (Control), Bottom (Mechanism), and exiting Right (Output) |

Rules (`src/packs/proc.js`): `idef0-icom-sides` (functions have at least one Control or Output arrow); `idef0-node-number` (function node numbers follow `A1`, `A2`, ... notation).

**Layout & flow:** Stepped diagonal A-box layout with strict 4-side ICOM routing honoring `direction`, `grid` snapping, `view.layout` pins, and `stableFrom` pins.

## Left out

External non-standard vendor extensions outside the listed element/line types are left as plain cards or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

## Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

## Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation, `describe()`, and `packet-flow` ICOM tours. Contrast meets WCAG 2.2 AA/AAA across all editorial skins.

## Tests

`tests/phase4-m5.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
