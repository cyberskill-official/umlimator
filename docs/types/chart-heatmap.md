---
title: "2D intensity heatmap"
description: "2D matrix intensity heatmaps: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# 2D intensity heatmap

<p class="ex-lead">2D matrix intensity heatmaps. Regional service latency across US and EU clusters for API and DB tiers. The page below opens on it, <a href="/umlimator/examples/types/chart-heatmap.html#view=heatmap" target="_self">Latency heatmap</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/chart-heatmap.html" title="2D intensity heatmap, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/chart-heatmap.html" target="_self">Open full screen<span class="visually-hidden"> (Heatmap)</span></a><a href="/umlimator/examples/types/chart-heatmap.pdf" target="_self">PDF<span class="visually-hidden"> (Heatmap)</span></a><a href="/umlimator/examples/types/chart-heatmap.json" target="_self">Model<span class="visually-hidden"> (Heatmap)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Row and column grid axes derived from cell coordinates</li>
<li>Color intensity scaled across min..max cell values</li>
<li>Direct latency readouts inside each cell</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'chart.heatmap'`.

| Type | Values |
|---|---|
| `ChartHeatmapElementType` | `chart.Cell` |
| `ChartHeatmapLineType` | none |
| `chart.Cell` | `row`, `col`, `value` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/chart-heatmap.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/charts`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"chart.heatmap"` is a 2d intensity heatmap. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/charts` (or loaded on demand via `loadDiagramPack('chart.heatmap')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/chart-heatmap.json`](../../examples/types/chart-heatmap.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Heatmap Cell | `chart.Cell`; props `row`, `col`, `value` | drawn as 2D intensity heatmap heatmap cell shape with `var(--um-*)` skin tokens |

Rules (`src/packs/charts.js`): `heatmap-dup` (heatmap cells should have unique (row, col) coordinates).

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
