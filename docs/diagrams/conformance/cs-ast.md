# Conformance: the abstract syntax tree (AST)

Release 2026.12.8 (v3 modular pack `@cyberskill/umlimator/cs`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"cs.ast"` is an abstract syntax tree diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/cs` (or loaded on demand via `loadDiagramPack('cs.ast')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/cs-ast.json`](../../../examples/types/cs-ast.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| AST node | `cs.Statement`, `cs.Expression`, `cs.Operator`, `cs.Identifier`, `cs.Literal` | operator circles, chamfered statements, and stadium leaf pills in a balanced tree with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | comment card with `var(--um-*)` skin tokens |
| Tree edge | `cs.Child`, `cs.Left`, `cs.Right` | balanced orthogonal parent-to-child connector |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/cs.js`): `ast-cycle` (abstract syntax tree must be acyclic).

**Layout & flow:** Deterministic Reingold-Tilford tree geometry honoring `direction` and `grid` snapping. A node is placed by its depth and its order among its parent's children. The view holds no pins: a drag on the canvas is put back, Alt + an arrow moves nothing, and a pin in `view.layout` is not read.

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
