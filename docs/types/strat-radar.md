---
title: "Radar / spider chart"
description: "Multi-axis spider / radar comparison charts: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Radar / spider chart

<p class="ex-lead">Multi-axis spider / radar comparison charts. Comparing Current vs Target platform scores across four architecture quality axes. The page below opens on it, <a href="/examples/types/strat-radar.html#view=radar" target="_self">Platform quality radar</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/examples/types/strat-radar.html" title="Radar / spider chart, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/examples/types/strat-radar.html" target="_self">Open full screen<span class="visually-hidden"> (Radar chart)</span></a><a href="/examples/types/strat-radar.pdf" target="_self">PDF<span class="visually-hidden"> (Radar chart)</span></a><a href="/examples/types/strat-radar.json" target="_self">Model<span class="visually-hidden"> (Radar chart)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Concentric polygon grid across four named axes</li>
<li>Overlaid Current and Target series polygons</li>
<li>Compare edge linking baseline and target series</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'strat.radar'`.

| Type | Values |
|---|---|
| `StratRadarElementType` | `strat.Axis`, `strat.Series`, `uml.Comment` |
| `StratRadarLineType` | `strat.Compare`, `uml.CommentLink` |
| `strat.Axis` | `max` |
| `strat.Series` | `tone` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/strat-radar.md -->

Release 2026.12.8 (v3 modular pack `@cyberskill/umlimator/strategy`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"strat.radar"` is a radar / spider chart. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/strategy` (or loaded on demand via `loadDiagramPack('strat.radar')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/strat-radar.json`](../../examples/types/strat-radar.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Axis | `strat.Axis`; props `max` | drawn as radar / spider chart axis shape with `var(--um-*)` skin tokens |
| Series | `strat.Series`; props `tone` | drawn as radar / spider chart series shape with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | drawn as radar / spider chart comment shape with `var(--um-*)` skin tokens |
| Compare | `strat.Compare` | routed connector styled for compare |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/strategy.js`): `radar-axes` (a radar chart needs at least 3 axes to form a polygon); `radar-values` (series values must be finite numbers within [0, max]).

**Layout & flow:** Deterministic specialized pack geometry honoring `direction` and `grid` snapping. An axis label is placed on its axis, and a series' card in the legend column in its order. The view holds no pins: a drag on the canvas is put back, Alt + an arrow moves nothing, and a pin in `view.layout` is not read.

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
