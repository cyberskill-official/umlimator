---
title: "Boxplot & Violin Distribution"
description: "Box-and-whisker and violin KDE distribution plots: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Boxplot &amp; Violin Distribution

<p class="ex-lead">Box-and-whisker and violin KDE distribution plots. Service latency distributions across Auth API, Search, Checkout and Edge Cache with IQR boxes, whiskers, medians and outliers. The page below opens on it, <a href="/umlimator/examples/types/chart-boxplot.html#view=boxplot" target="_self">API latency (ms)</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/chart-boxplot.html" title="Boxplot &amp; Violin Distribution, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/chart-boxplot.html" target="_self">Open full screen<span class="visually-hidden"> (Boxplot &amp; violin)</span></a><a href="/umlimator/examples/types/chart-boxplot.pdf" target="_self">PDF<span class="visually-hidden"> (Boxplot &amp; violin)</span></a><a href="/umlimator/examples/types/chart-boxplot.json" target="_self">Model<span class="visually-hidden"> (Boxplot &amp; violin)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Min-max whiskers, Q1-Q3 IQR box and Q2 median bar per service</li>
<li>Optional symmetric violin KDE density envelope behind boxes</li>
<li>Plotted outlier dots beyond whisker fences on a shared axis</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'chart.boxplot'`.

| Type | Values |
|---|---|
| `ChartBoxplotElementType` | `chart.Distribution` |
| `ChartBoxplotLineType` | none |
| `chart.Distribution` | `min`, `q1`, `median`, `q3`, `max`, `outliers`, `violin`, `samples` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/chart-boxplot.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/charts`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"chart.boxplot"` is a boxplot and violin distribution chart. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/charts` (or loaded on demand via `loadDiagramPack('chart.boxplot')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/chart-boxplot.json`](../../examples/types/chart-boxplot.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Distribution | `chart.Distribution`; props `min`, `q1`, `median`, `q3`, `max`, `outliers`, `violin`, `samples` | min–max whiskers, Q1–Q3 IQR box, Q2 median accent bar, optional KDE violin envelope, and outlier dots using `var(--um-*)` tokens |

Rules (`src/packs/charts.js`): `boxplot-order` (boxplot quantiles must satisfy `min <= q1 <= median <= q3 <= max`).

**Layout & flow:** Deterministic shared-scale distribution layout honoring `direction`, `grid` snapping, and `view.layout` pins.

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
