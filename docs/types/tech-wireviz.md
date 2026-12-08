---
title: "WireViz harness & pinout"
description: "Electrical cable harnesses, connector pinouts and color-coded wires: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# WireViz harness &amp; pinout

<p class="ex-lead">Electrical cable harnesses, connector pinouts and color-coded wires. A 4-pin USB-style shielded harness linking J1 Host connector through a 24AWG cable to J2 Device connector. The page below opens on it, <a href="/umlimator/examples/types/tech-wireviz.html#view=wireviz" target="_self">USB harness pinout</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/tech-wireviz.html" title="WireViz harness &amp; pinout, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/tech-wireviz.html" target="_self">Open full screen<span class="visually-hidden"> (WireViz harness)</span></a><a href="/umlimator/examples/types/tech-wireviz.pdf" target="_self">PDF<span class="visually-hidden"> (WireViz harness)</span></a><a href="/umlimator/examples/types/tech-wireviz.json" target="_self">Model<span class="visually-hidden"> (WireViz harness)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Pin-indexed connector blocks and multi-core cable</li>
<li>Validated pin-to-pin Wire links with color labels</li>
<li>24AWG gauge and connector gender metadata</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'tech.wireviz'`.

| Type | Values |
|---|---|
| `TechWirevizElementType` | `tech.Connector`, `tech.Cable`, `uml.Comment` |
| `TechWirevizLineType` | `tech.Wire`, `uml.CommentLink` |
| `tech.Connector` | `pinCount`, `gender` |
| `tech.Cable` | `wireCount`, `gauge` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/tech-wireviz.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/tech`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"tech.wireviz"` is a wireviz harness & pinout. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/tech` (or loaded on demand via `loadDiagramPack('tech.wireviz')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/tech-wireviz.json`](../../examples/types/tech-wireviz.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Connector | `tech.Connector`; props `pinCount`, `gender` | drawn as wireviz harness & pinout connector shape with `var(--um-*)` skin tokens |
| Cable | `tech.Cable`; props `wireCount`, `gauge` | drawn as wireviz harness & pinout cable shape with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | drawn as wireviz harness & pinout comment shape with `var(--um-*)` skin tokens |
| Wire | `tech.Wire` | routed connector styled for wire |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/tech.js`): `wireviz-pin` (wire endpoint pin must be within connector pin list); `wireviz-ends` (wires must connect valid connectors or cables).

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
