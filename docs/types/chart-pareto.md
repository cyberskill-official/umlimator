---
title: "Pareto Chart (Sorted Bars + Cumulative %)"
description: "Sorted frequency bars paired with cumulative percentage curve: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Pareto Chart (Sorted Bars + Cumulative %)

<p class="ex-lead">Sorted frequency bars paired with cumulative percentage curve. Production incident root causes ranked descending with cumulative percentage curve and 80% vital-few cutoff. The page below opens on it, <a href="/umlimator/examples/types/chart-pareto.html#view=pareto" target="_self">Incident root causes</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/chart-pareto.html" title="Pareto Chart (Sorted Bars + Cumulative %), live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/chart-pareto.html" target="_self">Open full screen<span class="visually-hidden"> (Pareto chart)</span></a><a href="/umlimator/examples/types/chart-pareto.pdf" target="_self">PDF<span class="visually-hidden"> (Pareto chart)</span></a><a href="/umlimator/examples/types/chart-pareto.json" target="_self">Model<span class="visually-hidden"> (Pareto chart)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Descending frequency bars distinguishing vital-few drivers</li>
<li>Dual-axis cumulative percentage polyline from 0% to 100%</li>
<li>Dashed 80% Pareto threshold guide line across the plot</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'chart.pareto'`.

| Type | Values |
|---|---|
| `ChartParetoElementType` | `chart.Category` |
| `ChartParetoLineType` | none |
| `chart.Category` | `value` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/chart-pareto.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/charts`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"chart.pareto"` is a Pareto chart with sorted frequency bars and cumulative percentage curve. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/charts` (or loaded on demand via `loadDiagramPack('chart.pareto')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/chart-pareto.json`](../../examples/types/chart-pareto.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Pareto Category | `chart.Category`; props `value` | descending sorted bar tinted for vital-few (<= 80%), paired with dual-axis cumulative `%` polyline and dashed 80% threshold guide |

Rules (`src/packs/charts.js`): `pareto-nonneg` (Pareto frequencies must be finite non-negative numbers).

**Layout & flow:** Deterministic descending sort with dual-axis scaling honoring `direction`, `grid` snapping, and `view.layout` pins.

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
