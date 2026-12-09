---
title: "Two-Point Slope Graph"
description: "Two-point before-vs-after slope comparison graphs: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Two-Point Slope Graph

<p class="ex-lead">Two-point before-vs-after slope comparison graphs. Authentication method adoption shift from 2025 to 2026 showing upward Passkey/SSO gains and legacy decline. The page below opens on it, <a href="/umlimator/examples/types/chart-slope.html#view=slope" target="_self">Auth method adoption (2025 vs 2026)</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/chart-slope.html" title="Two-Point Slope Graph, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/chart-slope.html" target="_self">Open full screen<span class="visually-hidden"> (Slope graph)</span></a><a href="/umlimator/examples/types/chart-slope.pdf" target="_self">PDF<span class="visually-hidden"> (Slope graph)</span></a><a href="/umlimator/examples/types/chart-slope.json" target="_self">Model<span class="visually-hidden"> (Slope graph)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Left and right vertical period axes with labeled baselines</li>
<li>Polarity-colored slope segments indicating gain vs decline</li>
<li>De-overlapped endpoint delta badges on the right axis</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'chart.slope'`.

| Type | Values |
|---|---|
| `ChartSlopeElementType` | `chart.Slope` |
| `ChartSlopeLineType` | none |
| `chart.Slope` | `before`, `after` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/chart-slope.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/charts`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"chart.slope"` is a two-point slope graph. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/charts` (or loaded on demand via `loadDiagramPack('chart.slope')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/chart-slope.json`](../../examples/types/chart-slope.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Slope Series | `chart.Slope`; props `before`, `after` | paired vertical-axis endpoints joined by polarity-tinted slope segment with delta indicator badge |

Rules (`src/packs/charts.js`): `slope-numeric` (slope start and end values must be finite numbers).

**Layout & flow:** Deterministic two-period slope projection with collision-free endpoint badges honoring `direction`, `grid` snapping, `compare` simulation, and `view.layout` pins.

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
