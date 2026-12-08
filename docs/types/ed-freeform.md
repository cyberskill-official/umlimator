---
title: "Freeform whiteboard"
description: "Spatial whiteboards with frames, sticky notes and cards: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Freeform whiteboard

<p class="ex-lead">Spatial whiteboards with frames, sticky notes and cards. An architecture brainstorming board with a Frame enclosing Sticky notes and a Decision Card joined by a connector. The page below opens on it, <a href="/umlimator/examples/types/ed-freeform.html#view=freeform" target="_self">Architecture whiteboard</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/ed-freeform.html" title="Freeform whiteboard, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/ed-freeform.html" target="_self">Open full screen<span class="visually-hidden"> (Freeform whiteboard)</span></a><a href="/umlimator/examples/types/ed-freeform.pdf" target="_self">PDF<span class="visually-hidden"> (Freeform whiteboard)</span></a><a href="/umlimator/examples/types/ed-freeform.json" target="_self">Model<span class="visually-hidden"> (Freeform whiteboard)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Author-positioned Frame, Sticky and Card elements via x/y/w/h</li>
<li>Toned sticky note and freeform connector</li>
<li>Containment of Sticky and Card inside Checkout Workshop frame</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'ed.freeform'`.

| Type | Values |
|---|---|
| `EdFreeformElementType` | `ed.Sticky`, `ed.Card`, `ed.Frame`, `uml.Comment` |
| `EdFreeformLineType` | `ed.Connector`, `uml.CommentLink` |
| `ed.Sticky` | `x`, `y`, `tone` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/ed-freeform.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/sysml2`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ed.freeform"` is a freeform whiteboard. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sysml2` (or loaded on demand via `loadDiagramPack('ed.freeform')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/ed-freeform.json`](../../examples/types/ed-freeform.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Sticky | `ed.Sticky`; props `x`, `y`, `tone` | drawn as freeform whiteboard sticky shape with `var(--um-*)` skin tokens |
| Card | `ed.Card` | drawn as freeform whiteboard card shape with `var(--um-*)` skin tokens |
| Frame | `ed.Frame` | drawn as freeform whiteboard frame shape with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | drawn as freeform whiteboard comment shape with `var(--um-*)` skin tokens |
| Connector | `ed.Connector` | routed connector styled for connector |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/sysml2.js`): `freeform-bounds` (whiteboard node x, y, w, h must be finite numbers when provided).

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
