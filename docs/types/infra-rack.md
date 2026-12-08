---
title: "Datacenter rack elevation"
description: "Datacenter rack cabinets with U-slot hardware placement and cabling: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Datacenter rack elevation

<p class="ex-lead">Datacenter rack cabinets with U-slot hardware placement and cabling. A 12U datacenter rack cabinet housing a top-of-rack switch, compute server and UPS unit with 25GbE fiber cabling. The page below opens on it, <a href="/umlimator/examples/types/infra-rack.html#view=rack" target="_self">Rack A1 elevation</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/infra-rack.html" title="Datacenter rack elevation, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/infra-rack.html" target="_self">Open full screen<span class="visually-hidden"> (Rack elevation)</span></a><a href="/umlimator/examples/types/infra-rack.pdf" target="_self">PDF<span class="visually-hidden"> (Rack elevation)</span></a><a href="/umlimator/examples/types/infra-rack.json" target="_self">Model<span class="visually-hidden"> (Rack elevation)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>12U rack cabinet frame with location metadata</li>
<li>Devices positioned strictly by uStart and uHeight with power draw</li>
<li>Physical fiber link connecting Compute-01 to ToR Switch</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'infra.rack'`.

| Type | Values |
|---|---|
| `InfraRackElementType` | `rack.Cabinet`, `rack.Device` |
| `InfraRackLineType` | `rack.Link` |
| `rack.Cabinet` | `totalU`, `location` |
| `rack.Device` | `deviceType`, `uStart`, `uHeight`, `powerW` |
| `rack.Link` | `speed`, `media` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/infra-rack.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/sec`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"infra.rack"` is a datacenter rack elevation. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sec` (or loaded on demand via `loadDiagramPack('infra.rack')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/infra-rack.json`](../../examples/types/infra-rack.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Rack Cabinet | `rack.Cabinet`; props `totalU`, `location` | drawn as datacenter rack elevation rack cabinet shape with `var(--um-*)` skin tokens |
| Rack Device | `rack.Device`; props `deviceType`, `uStart`, `uHeight`, `powerW` | drawn as datacenter rack elevation rack device shape with `var(--um-*)` skin tokens |
| Physical Link | `rack.Link`; props `speed`, `media` | routed connector styled for physical link |

Rules (`src/packs/sec.js`): `rack-u-bounds` (rack device U range fits within cabinet totalU (1..totalU)); `rack-u-overlap` (two devices in the same rack cabinet cannot occupy overlapping U slots).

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
