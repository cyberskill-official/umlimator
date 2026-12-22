---
title: "Packet bitfield header"
description: "Network protocol headers laid out by bit offset and width: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Packet bitfield header

<p class="ex-lead">Network protocol headers laid out by bit offset and width. An IPv4-style 32-bit protocol header showing Version, IHL, DSCP, Total Length and Flags fields. The page below opens on it, <a href="/examples/types/tech-packet.html#view=packet" target="_self">32-bit packet header</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/examples/types/tech-packet.html" title="Packet bitfield header, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/examples/types/tech-packet.html" target="_self">Open full screen<span class="visually-hidden"> (Packet bitfield)</span></a><a href="/examples/types/tech-packet.pdf" target="_self">PDF<span class="visually-hidden"> (Packet bitfield)</span></a><a href="/examples/types/tech-packet.json" target="_self">Model<span class="visually-hidden"> (Packet bitfield)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>32-bit-wide rows ruled with bit offset ticks</li>
<li>Non-overlapping fields sized proportionally to bit width</li>
<li>FieldRef link relating IHL to Total Length</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'tech.packet'`.

| Type | Values |
|---|---|
| `TechPacketElementType` | `tech.Field`, `uml.Comment` |
| `TechPacketLineType` | `tech.FieldRef`, `uml.CommentLink` |
| `tech.Field` | `bits`, `offset` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/tech-packet.md -->

Release 2026.12.8 (v3 modular pack `@cyberskill/umlimator/tech`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"tech.packet"` is a packet bitfield header. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/tech` (or loaded on demand via `loadDiagramPack('tech.packet')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/tech-packet.json`](../../examples/types/tech-packet.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Field | `tech.Field`; props `bits`, `offset` | drawn as packet bitfield header field shape with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | drawn as packet bitfield header comment shape with `var(--um-*)` skin tokens |
| Reference | `tech.FieldRef` | routed connector styled for reference |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/tech.js`): `packet-bits` (each protocol field must specify a positive integer bit width); `packet-overlap` (explicit bit offsets must not overlap another field).

**Layout & flow:** Deterministic specialized pack geometry honoring `direction` and `grid` snapping. A field is placed by its bit offset and its width. The view holds no pins: a drag on the canvas is put back, Alt + an arrow moves nothing, and a pin in `view.layout` is not read.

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
