---
title: "Calendar heatmap grid"
description: "Seven-row weekday by week-column calendar grid shaded by quantized daily intensity: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Calendar heatmap grid

<p class="ex-lead">Seven-row weekday by week-column calendar grid shaded by quantized daily intensity. A release cadence heatmap spanning January and February weekdays with quantized intensity tiers and peak day indicators. The page below opens on it, <a href="/umlimator/examples/types/chart-calendar.html#view=calendar" target="_self">Release cadence heatmap</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/chart-calendar.html" title="Calendar heatmap grid, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/chart-calendar.html" target="_self">Open full screen<span class="visually-hidden"> (Calendar heatmap)</span></a><a href="/umlimator/examples/types/chart-calendar.pdf" target="_self">PDF<span class="visually-hidden"> (Calendar heatmap)</span></a><a href="/umlimator/examples/types/chart-calendar.json" target="_self">Model<span class="visually-hidden"> (Calendar heatmap)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Month headers (Jan, Feb) and Sun-Sat weekday gutter labels</li>
<li>Quantized day cells shaded by deployment count</li>
<li>Peak activity marker dots on high-frequency release days</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'chart.calendar'`.

| Type | Values |
|---|---|
| `ChartCalendarElementType` | `chart.Day` |
| `ChartCalendarLineType` | none |
| `chart.Day` | `date`, `value`, `week`, `day` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/chart-calendar.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/charts2`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"chart.calendar"` is a calendar heatmap grid. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/charts2` (or loaded on demand via `loadDiagramPack('chart.calendar')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/chart-calendar.json`](../../examples/types/chart-calendar.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Day Cell | `chart.Day`; props `date`, `value`, `week`, `day` | quantized intensity cell on a 7-row weekday × week-column grid |

Rules (`src/packs/charts2.js`): `calendar-date` (calendar cells require valid YYYY-MM-DD dates and non-negative numeric values).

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
