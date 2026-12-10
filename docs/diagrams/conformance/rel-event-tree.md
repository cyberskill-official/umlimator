# Conformance: the event tree analysis

Release 2026.12.3 (v3 modular pack `@cyberskill/umlimator/sec`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"rel.event-tree"` is an Event Tree Analysis (ETA) diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sec` (or loaded on demand via `loadDiagramPack('rel.event-tree')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/rel-event-tree.json`](../../../examples/types/rel-event-tree.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Initiating event | `rel.InitiatingEvent`; props `freq` | chamfered left-side event node with annual frequency badge |
| Barrier branch | `rel.BarrierBranch`; props `prob` | diamond safety barrier split node |
| Outcome | `rel.Outcome`; props `severity`, `prob` | stadium consequence leaf tagged with severity and probability |
| Branch path | `rel.BranchPath`; props `branch`, `prob` | orthogonal upper success (green) or lower failure (rose dashed) elbow |

Rules (`src/packs/sec.js`): `eta-prob-range` (branch probability prob must be a number in `[0, 1]`); `eta-branch-sum` (outgoing branch probabilities from one node should sum to at most 1.0).

**Layout & flow:** Horizontal binary consequence tree with barrier header columns honoring `direction`, `grid` snapping, and `view.layout` pins.

## Left out

Dynamic continuous event simulation is left to external reliability tools. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

## Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

## Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

## Tests

`tests/phase4-m4.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
