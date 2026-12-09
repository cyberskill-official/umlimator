---
title: "Hexbin tile grid map"
description: "Tessellated axial (q, r) hexagonal tile grid colored by metric intensity tier: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Hexbin tile grid map

<p class="ex-lead">Tessellated axial (q, r) hexagonal tile grid colored by metric intensity tier. A global POP traffic hexbin map arranging eight regional edge nodes in tessellated axial coordinates tinted by traffic volume. The page below opens on it, <a href="/umlimator/examples/types/chart-hexmap.html#view=hexmap" target="_self">Global POP traffic hexmap</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/chart-hexmap.html" title="Hexbin tile grid map, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/chart-hexmap.html" target="_self">Open full screen<span class="visually-hidden"> (Hexbin tile map)</span></a><a href="/umlimator/examples/types/chart-hexmap.pdf" target="_self">PDF<span class="visually-hidden"> (Hexbin tile map)</span></a><a href="/umlimator/examples/types/chart-hexmap.json" target="_self">Model<span class="visually-hidden"> (Hexbin tile map)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Tessellated regular hexagons positioned by axial (q, r) coordinates</li>
<li>Region code and metric value labels inside each hex tile</li>
<li>Tiered accent borders and fills from baseline to hotspot traffic</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'chart.hexmap'`.

| Type | Values |
|---|---|
| `ChartHexmapElementType` | `chart.Hex` |
| `ChartHexmapLineType` | none |
| `chart.Hex` | `q`, `r`, `code`, `value`, `cluster` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/chart-hexmap.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/charts2`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"chart.hexmap"` is a hexbin tile grid map. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/charts2` (or loaded on demand via `loadDiagramPack('chart.hexmap')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/chart-hexmap.json`](../../examples/types/chart-hexmap.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Hex Tile | `chart.Hex`; props `q`, `r`, `code`, `value`, `cluster` | tessellated regular hexagon at axial `(q, r)` coordinates tinted by metric tier |

Rules (`src/packs/charts2.js`): `hexmap-dup` (hexmap tiles should use unique axial `(q, r)` coordinates).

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

Every drawn node carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

### Tests

`tests/phase4-m7.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
