---
title: "Hierarchical treemap"
description: "Hierarchical area-proportional treemaps: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Hierarchical treemap

<p class="ex-lead">Hierarchical area-proportional treemaps. Monthly cloud spend partitioned by Compute, Storage and Egress tiles inside Cloud Spend. The page below opens on it, <a href="/umlimator/examples/types/chart-treemap.html#view=treemap" target="_self">Cloud spend treemap</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/chart-treemap.html" title="Hierarchical treemap, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/chart-treemap.html" target="_self">Open full screen<span class="visually-hidden"> (Treemap)</span></a><a href="/umlimator/examples/types/chart-treemap.pdf" target="_self">PDF<span class="visually-hidden"> (Treemap)</span></a><a href="/umlimator/examples/types/chart-treemap.json" target="_self">Model<span class="visually-hidden"> (Treemap)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Group container partitioning leaf tiles proportionally by positive value</li>
<li>Nested tile labels and area allocation</li>
<li>Automatic squarified layout across Compute, Storage and Egress</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'chart.treemap'`.

| Type | Values |
|---|---|
| `ChartTreemapElementType` | `chart.Group`, `chart.Tile` |
| `ChartTreemapLineType` | none |
| `chart.Tile` | `value` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/chart-treemap.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/charts`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"chart.treemap"` is a hierarchical treemap. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/charts` (or loaded on demand via `loadDiagramPack('chart.treemap')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/chart-treemap.json`](../../examples/types/chart-treemap.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Group | `chart.Group` | drawn as hierarchical treemap group shape with `var(--um-*)` skin tokens |
| Tile | `chart.Tile`; props `value` | drawn as hierarchical treemap tile shape with `var(--um-*)` skin tokens |

Rules (`src/packs/charts.js`): `treemap-positive` (treemap leaf tiles require positive numeric values).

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
