---
title: "Donut / Pie / Semi-Circle Gauge"
description: "Donut, pie, and semi-circle gauge charts: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Donut / Pie / Semi-Circle Gauge

<p class="ex-lead">Donut, pie, and semi-circle gauge charts. Monthly cloud infrastructure spend partitioned across Compute, Storage, Egress and Observability slices. The page below opens on it, <a href="/umlimator/examples/types/chart-donut.html#view=donut" target="_self">Cloud spend breakdown</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/chart-donut.html" title="Donut / Pie / Semi-Circle Gauge, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/chart-donut.html" target="_self">Open full screen<span class="visually-hidden"> (Donut &amp; gauge)</span></a><a href="/umlimator/examples/types/chart-donut.pdf" target="_self">PDF<span class="visually-hidden"> (Donut &amp; gauge)</span></a><a href="/umlimator/examples/types/chart-donut.json" target="_self">Model<span class="visually-hidden"> (Donut &amp; gauge)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Proportional arcSlice ring slices starting at 12 o'clock</li>
<li>Center KPI total readout inside the donut hole</li>
<li>Leader lines linking each slice to its percentage callout card</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'chart.donut'`.

| Type | Values |
|---|---|
| `ChartDonutElementType` | `chart.Slice`, `chart.Gauge` |
| `ChartDonutLineType` | none |
| `chart.Slice` | `value`, `category`, `variant` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/chart-donut.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/charts`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"chart.donut"` is a donut, pie, or semi-circle gauge chart. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/charts` (or loaded on demand via `loadDiagramPack('chart.donut')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/chart-donut.json`](../../examples/types/chart-donut.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Slice | `chart.Slice`; props `value`, `category`, `variant` | proportional `arcSlice` ring, pie, or semi-circle sector with leader line and callout card using `var(--um-*)` tokens |
| Gauge Metric | `chart.Gauge`; props `value`, `variant` | semi-circle gauge arc with center KPI readout |

Rules (`src/packs/charts.js`): `donut-value` (donut slice values must be finite non-negative numbers).

**Layout & flow:** Deterministic radial slice geometry starting at 12 o'clock, honoring `direction`, `grid` snapping, and `view.layout` pins.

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

`tests/phase4-m6.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
