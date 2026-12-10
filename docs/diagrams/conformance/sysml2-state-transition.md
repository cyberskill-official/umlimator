# Conformance: the SysML v2 state transition view

Release 2026.12.3 (v3 modular pack `@cyberskill/umlimator/sysml2`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"sysml2.state-transition"` is a SysML v2 state transition view. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sysml2` (or loaded on demand via `loadDiagramPack('sysml2.state-transition')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/sysml2-state-transition.json`](../../../examples/types/sysml2-state-transition.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Initial state | `sysml2.InitialState` | solid-core initial pseudostate circle |
| State | `sysml2.State`; props `entry`, `do`, `exit` | rounded state frame with `entry` / `do` / `exit` compartments |
| Composite state | `sysml2.CompositeState` | nested `«state»` composite frame |
| Choice | `sysml2.Decision` | diamond choice pseudostate |
| Final state | `sysml2.FinalState` | bullseye final state circle |
| Transition | `sysml2.Transition`; props `trigger`, `guard`, `effect` | directed transition formatted as `trigger [guard] / effect` |
| Exhibits | `sysml2.Exhibits` | dashed `exhibits` dependency connector |

Rules (`src/packs/sysml2.js`): `state-initial-in` (initial state pseudostate cannot have incoming transitions).

**Layout & flow:** Deterministic layered layout with composite state frames honoring `direction`, `grid` snapping, and `view.layout` pins.

## Left out

Orthogonal multi-region history states are simplified to composite frames; use `cs.statechart` for Harel orthogonal parallel regions. Styling uses `var(--um-*)` CSS custom properties exclusively.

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
