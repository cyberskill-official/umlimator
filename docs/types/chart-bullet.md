---
title: "Stephen Few Bullet KPI Gauge"
description: "Stephen Few bullet KPI gauges with qualitative bands: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Stephen Few Bullet KPI Gauge

<p class="ex-lead">Stephen Few bullet KPI gauges with qualitative bands. Executive Q4 KPI scorecard benchmarking actual performance against targets and qualitative Poor/Satisfactory/Good bands. The page below opens on it, <a href="/umlimator/examples/types/chart-bullet.html#view=bullet" target="_self">Executive KPI scorecard</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/chart-bullet.html" title="Stephen Few Bullet KPI Gauge, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/chart-bullet.html" target="_self">Open full screen<span class="visually-hidden"> (Bullet gauge)</span></a><a href="/umlimator/examples/types/chart-bullet.pdf" target="_self">PDF<span class="visually-hidden"> (Bullet gauge)</span></a><a href="/umlimator/examples/types/chart-bullet.json" target="_self">Model<span class="visually-hidden"> (Bullet gauge)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Three-tier qualitative background bands (Poor, Satisfactory, Good)</li>
<li>Thick actual performance bar anchored at zero baseline</li>
<li>Perpendicular target tick marker and before/after compare mode</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'chart.bullet'`.

| Type | Values |
|---|---|
| `ChartBulletElementType` | `chart.Metric` |
| `ChartBulletLineType` | none |
| `chart.Metric` | `actual`, `target`, `prev`, `ranges` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/chart-bullet.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/charts`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"chart.bullet"` is a Stephen Few bullet KPI gauge. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/charts` (or loaded on demand via `loadDiagramPack('chart.bullet')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/chart-bullet.json`](../../examples/types/chart-bullet.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Bullet Metric | `chart.Metric`; props `actual`, `target`, `prev`, `ranges` | qualitative Poor/Satisfactory/Good background bands, thick actual bar, and perpendicular target tick marker |

Rules (`src/packs/charts.js`): `bullet-ranges` (bullet bands and values must be finite non-negative numbers).

**Layout & flow:** Deterministic stacked or vertical bullet tracks honoring `direction`, `grid` snapping, `compare` simulation, and `view.layout` pins.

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
