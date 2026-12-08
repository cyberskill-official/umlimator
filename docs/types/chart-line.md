---
title: "Line & slopegraph chart"
description: "Line and slopegraph series trends: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Line &amp; slopegraph chart

<p class="ex-lead">Line and slopegraph series trends. Monthly p95 API latency trend across four months rendered as a line chart. The page below opens on it, <a href="/umlimator/examples/types/chart-line.html#view=line" target="_self">P95 latency trend</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/chart-line.html" title="Line &amp; slopegraph chart, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/chart-line.html" target="_self">Open full screen<span class="visually-hidden"> (Line chart)</span></a><a href="/umlimator/examples/types/chart-line.pdf" target="_self">PDF<span class="visually-hidden"> (Line chart)</span></a><a href="/umlimator/examples/types/chart-line.json" target="_self">Model<span class="visually-hidden"> (Line chart)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Connected data points ordered by x-coordinate</li>
<li>Series polyline and point markers</li>
<li>Automatic y-axis range scaling from 48 to 120</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'chart.line'`.

| Type | Values |
|---|---|
| `ChartLineElementType` | `chart.Point`, `chart.Series` |
| `ChartLineLineType` | none |
| `chart.Point` | `series`, `x`, `y` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/chart-line.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/charts`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"chart.line"` is a line & slopegraph chart. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/charts` (or loaded on demand via `loadDiagramPack('chart.line')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/chart-line.json`](../../examples/types/chart-line.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Data Point | `chart.Point`; props `series`, `x`, `y` | drawn as line & slopegraph chart data point shape with `var(--um-*)` skin tokens |
| Series | `chart.Series` | drawn as line & slopegraph chart series shape with `var(--um-*)` skin tokens |

Rules (`src/packs/charts.js`): `line-numeric` (line chart coordinates must be finite numbers).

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
