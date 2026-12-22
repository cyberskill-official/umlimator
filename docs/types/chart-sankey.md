---
title: "Sankey flow chart"
description: "Proportional multi-stage flow diagrams: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Sankey flow chart

<p class="ex-lead">Proportional multi-stage flow diagrams. A bookshop checkout funnel as a Sankey chart showing proportional traffic from Web and Mobile through Cart to Paid orders. The page below opens on it, <a href="/examples/types/chart-sankey.html#view=sankey" target="_self">Checkout funnel Sankey</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/examples/types/chart-sankey.html" title="Sankey flow chart, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/examples/types/chart-sankey.html" target="_self">Open full screen<span class="visually-hidden"> (Sankey)</span></a><a href="/examples/types/chart-sankey.pdf" target="_self">PDF<span class="visually-hidden"> (Sankey)</span></a><a href="/examples/types/chart-sankey.json" target="_self">Model<span class="visually-hidden"> (Sankey)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Stage columns ordered from source to sink</li>
<li>Proportional flow ribbons scaled by numeric value</li>
<li>Automatic drop-off accounting between Cart (100) and Paid (82)</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'chart.sankey'`.

| Type | Values |
|---|---|
| `ChartSankeyElementType` | `chart.Stage` |
| `ChartSankeyLineType` | `chart.Flow` |
| `chart.Stage` | `column`, `value` |
| `chart.Flow` | `value` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/chart-sankey.md -->

Release 2026.12.8 (v3 modular pack `@cyberskill/umlimator/charts`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"chart.sankey"` is a sankey flow chart. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/charts` (or loaded on demand via `loadDiagramPack('chart.sankey')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/chart-sankey.json`](../../examples/types/chart-sankey.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Stage | `chart.Stage`; props `column`, `value` | drawn as Sankey flow chart stage shape with `var(--um-*)` skin tokens |
| Proportional Flow | `chart.Flow`; props `value` | routed connector styled for proportional flow |

Rules (`src/packs/charts.js`): `sankey-value` (Sankey flow values must be positive finite numbers).

**Layout & flow:** Deterministic specialized pack geometry honoring `direction`, `grid` snapping, and `view.layout` pins. A stage's column is its `column`, or one after the stage that flows into it; a pin orders the bars of a column, by the pin's column and then its row. So a bar dragged up or down takes that place among the bars of its column, and a bar dragged toward another column stays in its own and goes to that end of it.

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
