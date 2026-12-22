---
title: "Axonometric isometric stack"
description: "Isometric / axonometric multi-tier architecture stacks: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Axonometric isometric stack

<p class="ex-lead">Isometric / axonometric multi-tier architecture stacks. A three-tier isometric platform stack from Edge Ingress down through Service Mesh to Storage Tier. The page below opens on it, <a href="/examples/types/sci-axonometric.html#view=axonometric" target="_self">Isometric platform stack</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/examples/types/sci-axonometric.html" title="Axonometric isometric stack, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/examples/types/sci-axonometric.html" target="_self">Open full screen<span class="visually-hidden"> (Axonometric stack)</span></a><a href="/examples/types/sci-axonometric.pdf" target="_self">PDF<span class="visually-hidden"> (Axonometric stack)</span></a><a href="/examples/types/sci-axonometric.json" target="_self">Model<span class="visually-hidden"> (Axonometric stack)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Isometric slabs stacked by tier elevation</li>
<li>Vertical inter-tier links</li>
<li>Numeric tier validation across Layer and Block elements</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'sci.axonometric'`.

| Type | Values |
|---|---|
| `SciAxonometricElementType` | `sci.Layer`, `sci.Block`, `uml.Comment` |
| `SciAxonometricLineType` | `sci.VerticalLink`, `uml.CommentLink` |
| `sci.Layer` | `tier`, `ix`, `iy` |
| `sci.Block` | `tier`, `ix`, `iy` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/sci-axonometric.md -->

Release 2026.12.9 (v3 modular pack `@cyberskill/umlimator/sci`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"sci.axonometric"` is a axonometric isometric stack. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sci` (or loaded on demand via `loadDiagramPack('sci.axonometric')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/sci-axonometric.json`](../../examples/types/sci-axonometric.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Layer | `sci.Layer`; props `tier`, `ix`, `iy` | drawn as axonometric isometric stack layer shape with `var(--um-*)` skin tokens |
| Block | `sci.Block`; props `tier`, `ix`, `iy` | drawn as axonometric isometric stack block shape with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | drawn as axonometric isometric stack comment shape with `var(--um-*)` skin tokens |
| Vertical link | `sci.VerticalLink` | routed connector styled for vertical link |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/sci.js`): `axo-layer` (elevation / tier must be a finite number).

**Layout & flow:** Deterministic specialized pack geometry honoring `direction` and `grid` snapping. A block is placed by its `ix`, `iy` and `iz`. The view holds no pins: a drag on the canvas is put back, Alt + an arrow moves nothing, and a pin in `view.layout` is not read.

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
