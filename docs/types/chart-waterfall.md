---
title: "Cumulative waterfall chart"
description: "Cumulative bridge and waterfall charts: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Cumulative waterfall chart

<p class="ex-lead">Cumulative bridge and waterfall charts. Annual recurring revenue bridge from starting ARR through expansion and churn to ending total. The page below opens on it, <a href="/umlimator/examples/types/chart-waterfall.html#view=waterfall" target="_self">ARR bridge</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/chart-waterfall.html" title="Cumulative waterfall chart, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/chart-waterfall.html" target="_self">Open full screen<span class="visually-hidden"> (Waterfall)</span></a><a href="/umlimator/examples/types/chart-waterfall.pdf" target="_self">PDF<span class="visually-hidden"> (Waterfall)</span></a><a href="/umlimator/examples/types/chart-waterfall.json" target="_self">Model<span class="visually-hidden"> (Waterfall)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Running cumulative baseline across start, increase, decrease and total steps</li>
<li>Positive and negative step bars anchored to previous cumulative total</li>
<li>Connector ticks linking sequential step levels</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'chart.waterfall'`.

| Type | Values |
|---|---|
| `ChartWaterfallElementType` | `chart.Step` |
| `ChartWaterfallLineType` | none |
| `chart.Step` | `kind`, `value` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/chart-waterfall.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/charts`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"chart.waterfall"` is a cumulative waterfall chart. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/charts` (or loaded on demand via `loadDiagramPack('chart.waterfall')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/chart-waterfall.json`](../../examples/types/chart-waterfall.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Waterfall Step | `chart.Step`; props `kind`, `value` | drawn as cumulative waterfall chart waterfall step shape with `var(--um-*)` skin tokens |

Rules (`src/packs/charts.js`): `wf-kind` (waterfall step kind is start, increase, decrease, subtotal or total).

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
