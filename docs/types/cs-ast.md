---
title: "Abstract syntax tree (AST)"
description: "Balanced Reingold-Tilford abstract syntax trees with operator circles and source spans: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Abstract syntax tree (AST)

<p class="ex-lead">Balanced Reingold-Tilford abstract syntax trees with operator circles and source spans. A balanced AST for total = qty * 2 with circular operator nodes, stadium identifier/literal leaves, and source spans. The page below opens on it, <a href="/examples/types/cs-ast.html#view=ast" target="_self">total = qty * 2 AST</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/examples/types/cs-ast.html" title="Abstract syntax tree (AST), live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/examples/types/cs-ast.html" target="_self">Open full screen<span class="visually-hidden"> (Abstract syntax tree)</span></a><a href="/examples/types/cs-ast.pdf" target="_self">PDF<span class="visually-hidden"> (Abstract syntax tree)</span></a><a href="/examples/types/cs-ast.json" target="_self">Model<span class="visually-hidden"> (Abstract syntax tree)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Circular operator nodes (=, *) and rounded identifier/literal leaves</li>
<li>Balanced Reingold-Tilford tree spacing with source span tags</li>
<li>Acyclic syntax tree validation</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'cs.ast'`.

| Type | Values |
|---|---|
| `CsAstElementType` | `cs.Statement`, `cs.Expression`, `cs.Operator`, `cs.Identifier`, `cs.Literal`, `uml.Comment` |
| `CsAstLineType` | `cs.Child`, `cs.Left`, `cs.Right`, `uml.CommentLink` |
| `cs.Operator` | `span`, `tone` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/cs-ast.md -->

Release 2026.12.8 (v3 modular pack `@cyberskill/umlimator/cs`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"cs.ast"` is an abstract syntax tree diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/cs` (or loaded on demand via `loadDiagramPack('cs.ast')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/cs-ast.json`](../../examples/types/cs-ast.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| AST node | `cs.Statement`, `cs.Expression`, `cs.Operator`, `cs.Identifier`, `cs.Literal` | operator circles, chamfered statements, and stadium leaf pills in a balanced tree with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | comment card with `var(--um-*)` skin tokens |
| Tree edge | `cs.Child`, `cs.Left`, `cs.Right` | balanced orthogonal parent-to-child connector |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/cs.js`): `ast-cycle` (abstract syntax tree must be acyclic).

**Layout & flow:** Deterministic Reingold-Tilford tree geometry honoring `direction` and `grid` snapping. A node is placed by its depth and its order among its parent's children. The view holds no pins: a drag on the canvas is put back, Alt + an arrow moves nothing, and a pin in `view.layout` is not read.

### Left out

External non-standard extensions outside the listed element/line types are left as plain cards or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

### Tests

`tests/phase4-m9a.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
