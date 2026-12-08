---
title: "Scatter & bubble plot"
description: "Two-dimensional scatter and sized bubble plots: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Scatter &amp; bubble plot

<p class="ex-lead">Two-dimensional scatter and sized bubble plots. Service risk versus business value plotted as sized bubbles colored by architectural tier. The page below opens on it, <a href="/umlimator/examples/types/chart-scatter.html#view=scatter" target="_self">Risk vs value</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/chart-scatter.html" title="Scatter &amp; bubble plot, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/chart-scatter.html" target="_self">Open full screen<span class="visually-hidden"> (Scatter &amp; bubble)</span></a><a href="/umlimator/examples/types/chart-scatter.pdf" target="_self">PDF<span class="visually-hidden"> (Scatter &amp; bubble)</span></a><a href="/umlimator/examples/types/chart-scatter.json" target="_self">Model<span class="visually-hidden"> (Scatter &amp; bubble)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>2D coordinate placement by x and y props</li>
<li>Bubble radius scaled by non-negative size prop</li>
<li>Category coloring across Core and Edge tiers</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'chart.scatter'`.

| Type | Values |
|---|---|
| `ChartScatterElementType` | `chart.Point`, `chart.Bubble` |
| `ChartScatterLineType` | none |
| `chart.Bubble` | `x`, `y`, `size`, `category` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/chart-scatter.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/charts`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"chart.scatter"` is a scatter & bubble plot. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/charts` (or loaded on demand via `loadDiagramPack('chart.scatter')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/chart-scatter.json`](../../examples/types/chart-scatter.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Point | `chart.Point` | drawn as scatter & bubble plot point shape with `var(--um-*)` skin tokens |
| Bubble | `chart.Bubble`; props `x`, `y`, `size`, `category` | drawn as scatter & bubble plot bubble shape with `var(--um-*)` skin tokens |

Rules (`src/packs/charts.js`): `scatter-size` (bubble size must be a non-negative number).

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
