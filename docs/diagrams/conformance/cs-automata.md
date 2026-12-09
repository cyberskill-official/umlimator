# Conformance: the finite automaton (DFA / NFA)

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/cs`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"cs.automata"` is a finite automaton diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/cs` (or loaded on demand via `loadDiagramPack('cs.automata')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/cs-automata.json`](../../../examples/types/cs-automata.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| State | `cs.StartState`, `cs.State`, `cs.AcceptState`, `cs.RejectState` | circular state node, double-ring accepting state, and incoming start arrow with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | comment card with `var(--um-*)` skin tokens |
| Transition | `cs.Transition`, `cs.EpsilonTransition` | directed transition arc with symbol label |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/cs.js`): `automata-start` (warns when no initial state is designated), `automata-accept` (warns when no accepting state is designated), and `automata-symbol` (warns when a non-epsilon transition omits its symbol).

**Layout & flow:** Deterministic specialized pack geometry honoring `direction`, `grid` snapping, and `stableFrom` pins.

## Left out

External non-standard extensions outside the listed element/line types are left as plain cards or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

## Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

## Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

## Tests

`tests/phase4-m9a.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
