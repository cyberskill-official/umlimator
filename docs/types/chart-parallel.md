---
title: "Parallel coordinates plot"
description: "Multi-variate parallel vertical dimension axes crossed by series trajectories: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Parallel coordinates plot

<p class="ex-lead">Multi-variate parallel vertical dimension axes crossed by series trajectories. A compute tier comparison plotting Edge, Balanced, and Batch profiles across Throughput, P99 Latency, Memory, and Cost axes. The page below opens on it, <a href="/umlimator/examples/types/chart-parallel.html#view=parallel" target="_self">Compute tier trade-offs</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/chart-parallel.html" title="Parallel coordinates plot, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/chart-parallel.html" target="_self">Open full screen<span class="visually-hidden"> (Parallel coordinates)</span></a><a href="/umlimator/examples/types/chart-parallel.pdf" target="_self">PDF<span class="visually-hidden"> (Parallel coordinates)</span></a><a href="/umlimator/examples/types/chart-parallel.json" target="_self">Model<span class="visually-hidden"> (Parallel coordinates)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Vertical scaled axes for Throughput, P99 Latency, Memory, and Cost</li>
<li>Polyline trajectories connecting each tier's dimension values</li>
<li>Right-hand series legend cards with highlighted Edge Tier path</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'chart.parallel'`.

| Type | Values |
|---|---|
| `ChartParallelElementType` | `chart.Axis`, `chart.Series` |
| `ChartParallelLineType` | none |
| `chart.Axis` | `min`, `max`, `unit` |
| `chart.Series` | `values`, `highlight` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/chart-parallel.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/charts2`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"chart.parallel"` is a parallel coordinates multi-variate plot. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/charts2` (or loaded on demand via `loadDiagramPack('chart.parallel')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/chart-parallel.json`](../../examples/types/chart-parallel.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Dimension Axis | `chart.Axis`; props `min`, `max`, `unit` | vertical scaled axis header badge with min/max bounds |
| Data Series | `chart.Series`; props `values`, `highlight` | polyline trajectory across dimension axes with series legend card |

Rules (`src/packs/charts2.js`): `parallel-dims` (parallel coordinate series should specify values across at least 2 dimensions).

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

Every drawn node carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

### Tests

`tests/phase4-m7.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
