---
title: "Proportional unit / waffle grid"
description: "Proportional waffle and unit-grid charts: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Proportional unit / waffle grid

<p class="ex-lead">Proportional waffle and unit-grid charts. Service SLO health distribution across Passing (82%), Warning (12%) and Failing (6%) segments. The page below opens on it, <a href="/umlimator/examples/types/chart-unit-grid.html#view=unit-grid" target="_self">SLO waffle grid</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/chart-unit-grid.html" title="Proportional unit / waffle grid, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/chart-unit-grid.html" target="_self">Open full screen<span class="visually-hidden"> (Unit grid)</span></a><a href="/umlimator/examples/types/chart-unit-grid.pdf" target="_self">PDF<span class="visually-hidden"> (Unit grid)</span></a><a href="/umlimator/examples/types/chart-unit-grid.json" target="_self">Model<span class="visually-hidden"> (Unit grid)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>10x10 unit cells colored proportionally by segment values</li>
<li>Segment legend labels with counts</li>
<li>Deterministic cell fill order from Passing to Failing</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'chart.unit-grid'`.

| Type | Values |
|---|---|
| `ChartUnitGridElementType` | `chart.Segment` |
| `ChartUnitGridLineType` | none |
| `chart.Segment` | `value`, `category` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/chart-unit-grid.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/charts`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"chart.unit-grid"` is a proportional unit / waffle grid. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/charts` (or loaded on demand via `loadDiagramPack('chart.unit-grid')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/chart-unit-grid.json`](../../examples/types/chart-unit-grid.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Unit Segment | `chart.Segment`; props `value`, `category` | drawn as proportional unit / waffle grid unit segment shape with `var(--um-*)` skin tokens |

Rules (`src/packs/charts.js`): `unit-nonneg` (unit grid values must be non-negative finite numbers).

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
