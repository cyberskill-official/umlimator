---
title: "Data structures (List / B-Tree / Trie)"
description: "Partitioned linked list, B-tree, trie, and heap node diagrams with null-ground slashes: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Data structures (List / B-Tree / Trie)

<p class="ex-lead">Partitioned linked list, B-tree, trie, and heap node diagrams with null-ground slashes. A singly-linked list with a null-terminated tail alongside a sorted B-tree root node. The page below opens on it, <a href="/umlimator/examples/types/cs-data-struct.html#view=data-struct" target="_self">Linked list and B-tree</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/cs-data-struct.html" title="Data structures (List / B-Tree / Trie), live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/cs-data-struct.html" target="_self">Open full screen<span class="visually-hidden"> (Data structures)</span></a><a href="/umlimator/examples/types/cs-data-struct.pdf" target="_self">PDF<span class="visually-hidden"> (Data structures)</span></a><a href="/umlimator/examples/types/cs-data-struct.json" target="_self">Model<span class="visually-hidden"> (Data structures)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Split [val|next] list cells with pointer dots and null-ground slash</li>
<li>Multi-key partitioned B-tree node with child pointer slots</li>
<li>Ascending B-tree key order validation</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'cs.data-struct'`.

| Type | Values |
|---|---|
| `CsDataStructElementType` | `cs.ListNode`, `cs.BTreeNode`, `cs.TrieNode`, `cs.NullPtr`, `uml.Comment` |
| `CsDataStructLineType` | `cs.Pointer`, `cs.Child`, `uml.CommentLink` |
| `cs.ListNode` | `nextNull`, `index` |
| `cs.BTreeNode` | `keys` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/cs-data-struct.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/cs`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"cs.data-struct"` is a data structure node diagram (linked list, B-tree, trie, or heap). It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/cs` (or loaded on demand via `loadDiagramPack('cs.data-struct')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/cs-data-struct.json`](../../examples/types/cs-data-struct.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Structure node | `cs.ListNode`, `cs.BTreeNode`, `cs.TrieNode`, `cs.NullPtr` | partitioned `[val\|next]` boxes, multi-key B-tree cells, trie circles, and null-ground slashes with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | comment card with `var(--um-*)` skin tokens |
| Pointer link | `cs.Pointer`, `cs.Child` | directed pointer connector |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/cs.js`): `ds-btree-sorted` (B-tree node keys must be sorted in ascending order).

**Layout & flow:** Deterministic specialized pack geometry honoring `direction`, `grid` snapping, and `stableFrom` pins.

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
