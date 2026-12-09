---
title: "Memory layout & alignment"
description: "Hex-addressed stack frames, struct alignment padding, and heap pointer layouts: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Memory layout &amp; alignment

<p class="ex-lead">Hex-addressed stack frames, struct alignment padding, and heap pointer layouts. A C struct stack frame showing u8 tag, hatched 7-byte alignment padding, and a pointer dereferencing a 64-byte heap block. The page below opens on it, <a href="/umlimator/examples/types/cs-memory.html#view=memory" target="_self">Struct alignment &amp; heap pointer</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/cs-memory.html" title="Memory layout &amp; alignment, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/cs-memory.html" target="_self">Open full screen<span class="visually-hidden"> (Memory layout)</span></a><a href="/umlimator/examples/types/cs-memory.pdf" target="_self">PDF<span class="visually-hidden"> (Memory layout)</span></a><a href="/umlimator/examples/types/cs-memory.json" target="_self">Model<span class="visually-hidden"> (Memory layout)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Hex address gutter and byte-span badges per field</li>
<li>Diagonally hatched padding slot showing struct alignment slack</li>
<li>Pointer edge connecting stack pointer field to heap allocation</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'cs.memory'`.

| Type | Values |
|---|---|
| `CsMemoryElementType` | `cs.Region`, `cs.Frame`, `cs.Field`, `cs.Padding`, `cs.HeapBlock`, `uml.Comment` |
| `CsMemoryLineType` | `cs.Pointer`, `cs.References`, `uml.CommentLink` |
| `cs.Field` | `offset`, `size`, `address`, `pointer` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/cs-memory.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/cs`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"cs.memory"` is a stack, heap, and struct alignment memory layout diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/cs` (or loaded on demand via `loadDiagramPack('cs.memory')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/cs-memory.json`](../../examples/types/cs-memory.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Region & slot | `cs.Region`, `cs.Frame`, `cs.Field`, `cs.Padding`, `cs.HeapBlock` | hex-addressed memory grid cells, hatched padding slots, and heap blocks with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | comment card with `var(--um-*)` skin tokens |
| Pointer | `cs.Pointer`, `cs.References` | routed pointer arrow from stack/struct slot to target block |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/cs.js`): `memory-size` (field size must be a positive byte count) and `memory-overlap` (explicit byte offsets within the same region must not overlap).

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
