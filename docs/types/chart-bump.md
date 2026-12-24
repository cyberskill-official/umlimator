---
title: "Multi-Period Rank Bump Chart"
description: "Multi-period rank trajectory bump charts: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Multi-Period Rank Bump Chart

<p class="ex-lead">Multi-period rank trajectory bump charts. Quarterly language ranking trajectories from Q1 through Q4 showing smooth S-curve rank swaps. The page below opens on it, <a href="/examples/types/chart-bump.html#view=bump" target="_self">Language ranking across quarters</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/examples/types/chart-bump.html" title="Multi-Period Rank Bump Chart, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/examples/types/chart-bump.html" target="_self">Open full screen<span class="visually-hidden"> (Bump chart)</span></a><a href="/examples/types/chart-bump.pdf" target="_self">PDF<span class="visually-hidden"> (Bump chart)</span></a><a href="/examples/types/chart-bump.json" target="_self">Model<span class="visually-hidden"> (Bump chart)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Period column grid lines from Q1 to Q4 with #1 rank at top</li>
<li>Smooth cubic-Bezier S-curve rank trajectory ribbons</li>
<li>Numbered circular rank markers and final rank badges</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'chart.bump'`.

| Type | Values |
|---|---|
| `ChartBumpElementType` | `chart.Series`, `chart.Point` |
| `ChartBumpLineType` | none |
| `chart.Series` | `ranks` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/chart-bump.md -->

Release 2026.12.9 (v3 modular pack `@cyberskill/umlimator/charts`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"chart.bump"` is a multi-period rank bump chart. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/charts` (or loaded on demand via `loadDiagramPack('chart.bump')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/chart-bump.json`](../../examples/types/chart-bump.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Ranked Series | `chart.Series`; props `ranks` | smooth S-curve rank trajectory across period columns with numbered rank dots and endpoint badge |
| Rank Point | `chart.Point`; props `ranks` | discrete period rank node inside the bump grid |

Rules (`src/packs/charts.js`): `bump-rank` (bump chart ranks must be positive numbers >= 1; a rank the properties panel wrote as text is read as its number).

**Layout & flow:** Deterministic period-column rank trajectory layout honoring `direction`, `grid` snapping, `compare` simulation, and `view.layout` pins.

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
