---
title: "Ridgeline density chart"
description: "Staggered overlapping density curves comparing distributions across cohorts or periods: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Ridgeline density chart

<p class="ex-lead">Staggered overlapping density curves comparing distributions across cohorts or periods. A latency distribution ridgeline across four quarters showing modal latency shifting downward from Q1 Baseline to Q4 Steady State. The page below opens on it, <a href="/umlimator/examples/types/chart-ridgeline.html#view=ridgeline" target="_self">Latency shift ridgeline</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/chart-ridgeline.html" title="Ridgeline density chart, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/chart-ridgeline.html" target="_self">Open full screen<span class="visually-hidden"> (Ridgeline plot)</span></a><a href="/umlimator/examples/types/chart-ridgeline.pdf" target="_self">PDF<span class="visually-hidden"> (Ridgeline plot)</span></a><a href="/umlimator/examples/types/chart-ridgeline.json" target="_self">Model<span class="visually-hidden"> (Ridgeline plot)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Staggered overlapping filled density ridges from Q1 Baseline to Q4 Steady State</li>
<li>Peak crest accent stroke and peak marker dot on each ridge curve</li>
<li>Percentage domain grid lines and baseline reference ticks</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'chart.ridgeline'`.

| Type | Values |
|---|---|
| `ChartRidgelineElementType` | `chart.Ridge` |
| `ChartRidgelineLineType` | none |
| `chart.Ridge` | `values`, `peak`, `group` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/chart-ridgeline.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/charts2`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"chart.ridgeline"` is a ridgeline density chart. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/charts2` (or loaded on demand via `loadDiagramPack('chart.ridgeline')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/chart-ridgeline.json`](../../examples/types/chart-ridgeline.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Density Ridge | `chart.Ridge`; props `values`, `peak`, `group` | staggered overlapping filled density ridge curve with crest accent and `var(--um-*)` skin tokens |

Rules (`src/packs/charts2.js`): `ridgeline-values` (ridgeline series values should contain at least 2 non-negative finite numbers).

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
