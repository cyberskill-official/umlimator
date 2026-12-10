# Conformance: the M/M/c queuing network

Release 2026.12.3 (v3 modular pack `@cyberskill/umlimator/sysml2`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"sys.queuing"` is a queuing network (M/M/c). It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sysml2` (or loaded on demand via `loadDiagramPack('sys.queuing')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/sys-queuing.json`](../../../examples/types/sys-queuing.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Arrival source | `sys.Arrival`; props `rate` | chevron arrival block showing arrival rate `λ` |
| Buffered queue | `sys.Queue`; props `rho`, `discipline` | open-fronted buffer tray with slot bars and utilization gauge |
| Server | `sys.Server`; props `mu`, `servers`, `rho` | circular server node `(μ)` with radial utilization arc |
| Router | `sys.Router` | diamond probabilistic routing fork |
| Departure sink | `sys.Sink` | chamfered octagon sink block |
| Arrival / Service flow | `sys.ArrivalFlow`, `sys.ServiceFlow` | directed solid flow arrow |
| Route / Feedback flow | `sys.RouteFlow`, `sys.FeedbackFlow`; props `prob` | solid route or dashed retry feedback arrow |

Rules (`src/packs/sysml2.js`): `queuing-rate` (arrival rate, service rate (`mu`), and utilization (`rho`) must be positive finite numbers).

**Layout & flow:** Deterministic layered layout honoring `direction`, `grid` snapping, and `view.layout` pins, with interactive `fault` bottleneck overload highlighting.

## Left out

Transient discrete-event Monte Carlo sampling is left to external solvers; the diagram visualizes steady-state `λ`, `μ`, `c`, `ρ`, and queue bottleneck behavior. Styling uses `var(--um-*)` CSS custom properties exclusively.

## Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

## Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

## Tests

`tests/phase4-m2.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
