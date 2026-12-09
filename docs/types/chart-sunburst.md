---
title: "Hierarchical Radial Sunburst"
description: "Hierarchical radial sunburst ring charts: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Hierarchical Radial Sunburst

<p class="ex-lead">Hierarchical radial sunburst ring charts. Annual recurring revenue partitioned radially by region and customer segment from core to outer rings. The page below opens on it, <a href="/umlimator/examples/types/chart-sunburst.html#view=sunburst" target="_self">ARR by region and segment</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/chart-sunburst.html" title="Hierarchical Radial Sunburst, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/chart-sunburst.html" target="_self">Open full screen<span class="visually-hidden"> (Sunburst)</span></a><a href="/umlimator/examples/types/chart-sunburst.pdf" target="_self">PDF<span class="visually-hidden"> (Sunburst)</span></a><a href="/umlimator/examples/types/chart-sunburst.json" target="_self">Model<span class="visually-hidden"> (Sunburst)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Concentric arcSlice rings radiating from root regions outward</li>
<li>Parent-to-child angular proportion preservation</li>
<li>Depth-tagged sector callout cards aligned beside the ring</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'chart.sunburst'`.

| Type | Values |
|---|---|
| `ChartSunburstElementType` | `chart.Sector`, `chart.Root` |
| `ChartSunburstLineType` | none |
| `chart.Sector` | `value` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/chart-sunburst.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/charts`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"chart.sunburst"` is a hierarchical radial sunburst chart. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/charts` (or loaded on demand via `loadDiagramPack('chart.sunburst')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/chart-sunburst.json`](../../examples/types/chart-sunburst.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Sunburst Sector | `chart.Sector`; `parent`, props `value` | concentric `arcSlice` ring sector scaled proportionally within its parent's angular span |
| Root | `chart.Root`; props `value` | inner-ring sector anchoring descendant child arcs |

Rules (`src/packs/charts.js`): `sunburst-positive` (sunburst sector values must be finite positive numbers).

**Layout & flow:** Deterministic depth-first hierarchical arc partitioning honoring `direction`, `grid` snapping, and `view.layout` pins.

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
