---
title: "Meta-analysis forest plot"
description: "Meta-analysis forest plot with study confidence whiskers, weight-scaled squares, null line, and pooled diamond: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Meta-analysis forest plot

<p class="ex-lead">Meta-analysis forest plot with study confidence whiskers, weight-scaled squares, null line, and pooled diamond. A treatment effect synthesis across four clinical studies with 95% confidence intervals and a pooled summary diamond. The page below opens on it, <a href="/umlimator/examples/types/chart-forest.html#view=forest" target="_self">Treatment effect synthesis</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/chart-forest.html" title="Meta-analysis forest plot, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/chart-forest.html" target="_self">Open full screen<span class="visually-hidden"> (Forest plot)</span></a><a href="/umlimator/examples/types/chart-forest.pdf" target="_self">PDF<span class="visually-hidden"> (Forest plot)</span></a><a href="/umlimator/examples/types/chart-forest.json" target="_self">Model<span class="visually-hidden"> (Forest plot)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Study table labels and formatted effect [CI] readouts</li>
<li>Weight-scaled study effect squares with horizontal 95% CI whiskers</li>
<li>Vertical dashed null reference line and bottom pooled summary diamond</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'chart.forest'`.

| Type | Values |
|---|---|
| `ChartForestElementType` | `chart.Study`, `chart.Summary` |
| `ChartForestLineType` | none |
| `chart.Study` | `effect`, `ciLow`, `ciHigh`, `weight` |
| `chart.Summary` | `effect`, `ciLow`, `ciHigh` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/chart-forest.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/charts2`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"chart.forest"` is a meta-analysis forest plot. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/charts2` (or loaded on demand via `loadDiagramPack('chart.forest')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/chart-forest.json`](../../examples/types/chart-forest.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Study | `chart.Study`; props `effect`, `ciLow`, `ciHigh`, `weight` | weight-scaled square with horizontal confidence interval whiskers |
| Pooled Summary | `chart.Summary`; props `effect`, `ciLow`, `ciHigh` | pooled summary diamond spanning overall confidence bounds |

Rules (`src/packs/charts2.js`): `forest-ci` (forest plot studies must satisfy ciLow <= effect <= ciHigh).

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
