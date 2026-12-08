---
title: "N-ary balanced tree"
description: "N-ary balanced hierarchies for taxonomies and command trees: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# N-ary balanced tree

<p class="ex-lead">N-ary balanced hierarchies for taxonomies and command trees. A balanced N-ary capability taxonomy tree branching from Platform to Core, Layout and Packs. The page below opens on it, <a href="/umlimator/examples/types/org-tree.html#view=org-tree" target="_self">Platform taxonomy tree</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/org-tree.html" title="N-ary balanced tree, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/org-tree.html" target="_self">Open full screen<span class="visually-hidden"> (Balanced tree)</span></a><a href="/umlimator/examples/types/org-tree.pdf" target="_self">PDF<span class="visually-hidden"> (Balanced tree)</span></a><a href="/umlimator/examples/types/org-tree.json" target="_self">Model<span class="visually-hidden"> (Balanced tree)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Balanced multi-way branching from root Platform</li>
<li>Subtitles and parent-child branch connectors</li>
<li>Cycle-free hierarchical validation</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'org.tree'`.

| Type | Values |
|---|---|
| `OrgTreeElementType` | `org.Node`, `uml.Comment` |
| `OrgTreeLineType` | `org.Branch`, `uml.CommentLink` |
| `org.Node` | `subtitle` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/org-tree.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/org`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"org.tree"` is a n-ary balanced tree. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/org` (or loaded on demand via `loadDiagramPack('org.tree')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/org-tree.json`](../../examples/types/org-tree.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Node | `org.Node`; props `subtitle` | drawn as N-ary balanced tree node shape with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | drawn as N-ary balanced tree comment shape with `var(--um-*)` skin tokens |
| Branch | `org.Branch` | routed connector styled for branch |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/org.js`): `tree-cycle` (a tree must not contain cycles); `tree-root` (multiple disconnected roots drawn as separate trees).

**Layout & flow:** Deterministic specialized pack geometry honoring `direction`, `grid` snapping, and `stableFrom` pins.

### Left out

External non-standard vendor extensions outside the listed element/line types are left as plain cards or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

### Tests

`tests/packs-1.test.mjs`, `tests/packs-2.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
