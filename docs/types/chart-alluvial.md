---
title: "Alluvial flow chart"
description: "Multi-stage cohort flow columns joined by smoothly tapered width-preserving ribbon bands: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Alluvial flow chart

<p class="ex-lead">Multi-stage cohort flow columns joined by smoothly tapered width-preserving ribbon bands. A user cohort lifecycle alluvial tracking Organic and Paid Search cohorts through Active Trial or Bounced into Pro Plan and Free Tier. The page below opens on it, <a href="/umlimator/examples/types/chart-alluvial.html#view=alluvial" target="_self">Cohort lifecycle alluvial</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/chart-alluvial.html" title="Alluvial flow chart, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/chart-alluvial.html" target="_self">Open full screen<span class="visually-hidden"> (Alluvial flow)</span></a><a href="/umlimator/examples/types/chart-alluvial.pdf" target="_self">PDF<span class="visually-hidden"> (Alluvial flow)</span></a><a href="/umlimator/examples/types/chart-alluvial.json" target="_self">Model<span class="visually-hidden"> (Alluvial flow)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Three sequential stage columns (Stage 1 to Stage 3) with proportional bar heights</li>
<li>Smoothly tapered cubic-Bezier ribbons preserving cohort flow quantities</li>
<li>Inline flow magnitude labels on wider cohort bands</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'chart.alluvial'`.

| Type | Values |
|---|---|
| `ChartAlluvialElementType` | `chart.Stage` |
| `ChartAlluvialLineType` | `chart.Flow` |
| `chart.Stage` | `step`, `cohort`, `value` |
| `chart.Flow` | `value` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/chart-alluvial.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/charts2`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"chart.alluvial"` is an alluvial multi-stage flow chart. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/charts2` (or loaded on demand via `loadDiagramPack('chart.alluvial')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/chart-alluvial.json`](../../examples/types/chart-alluvial.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Cohort Stage | `chart.Stage`; props `step`, `cohort`, `value` | vertical stage bar sized by total cohort mass |
| Cohort Flow | `chart.Flow`; props `value` | tapered cubic-Bezier ribbon preserving flow width across stages |

Rules (`src/packs/charts2.js`): `alluvial-flow` (alluvial cohort flows must have positive finite numeric values).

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

`tests/phase4-m7.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
