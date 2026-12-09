---
title: "Marimekko mosaic chart"
description: "Two-dimensional mosaic chart where column width and segment height encode proportional totals: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Marimekko mosaic chart

<p class="ex-lead">Two-dimensional mosaic chart where column width and segment height encode proportional totals. A regional revenue mix Marimekko mosaic comparing Enterprise and Mid-Market shares across North America, Europe, and APAC. The page below opens on it, <a href="/umlimator/examples/types/chart-marimekko.html#view=marimekko" target="_self">Revenue mix by region</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/chart-marimekko.html" title="Marimekko mosaic chart, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/chart-marimekko.html" target="_self">Open full screen<span class="visually-hidden"> (Marimekko mosaic)</span></a><a href="/umlimator/examples/types/chart-marimekko.pdf" target="_self">PDF<span class="visually-hidden"> (Marimekko mosaic)</span></a><a href="/umlimator/examples/types/chart-marimekko.json" target="_self">Model<span class="visually-hidden"> (Marimekko mosaic)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Variable-width columns proportional to North America, Europe, and APAC totals</li>
<li>Variable-height stacked segment tiles with percentage and value readouts</li>
<li>Column percentage headers along the top mosaic edge</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'chart.marimekko'`.

| Type | Values |
|---|---|
| `ChartMarimekkoElementType` | `chart.Column`, `chart.Tile` |
| `ChartMarimekkoLineType` | none |
| `chart.Tile` | `column`, `row`, `value` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/chart-marimekko.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/charts2`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"chart.marimekko"` is a Marimekko variable-width mosaic chart. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/charts2` (or loaded on demand via `loadDiagramPack('chart.marimekko')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/chart-marimekko.json`](../../examples/types/chart-marimekko.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Mosaic Tile | `chart.Tile`; props `column`, `row`, `value` | 2D proportional tile with column-scaled width and share-scaled height |

Rules (`src/packs/charts2.js`): `marimekko-positive` (Marimekko mosaic tiles require positive finite numeric values).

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
