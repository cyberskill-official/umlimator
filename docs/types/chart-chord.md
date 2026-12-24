---
title: "Circular Chord Flow Diagram"
description: "Circular chord diagrams for bilateral flows: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Circular Chord Flow Diagram

<p class="ex-lead">Circular chord diagrams for bilateral flows. Cross-region replication traffic across US-East, EU-West, AP-South and US-West connected by weighted Bezier ribbons. The page below opens on it, <a href="/examples/types/chart-chord.html#view=chord" target="_self">Inter-region replication traffic</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/examples/types/chart-chord.html" title="Circular Chord Flow Diagram, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/examples/types/chart-chord.html" target="_self">Open full screen<span class="visually-hidden"> (Chord flow)</span></a><a href="/examples/types/chart-chord.pdf" target="_self">PDF<span class="visually-hidden"> (Chord flow)</span></a><a href="/examples/types/chart-chord.json" target="_self">Model<span class="visually-hidden"> (Chord flow)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Outer perimeter arcSlice segments scaled by total entity flow</li>
<li>Cubic-Bezier weighted interior chord ribbons linking pairs</li>
<li>Non-overlapping entity callout cards with leader ticks</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'chart.chord'`.

| Type | Values |
|---|---|
| `ChartChordElementType` | `chart.Entity` |
| `ChartChordLineType` | `chart.Chord` |
| `chart.Entity` | `value` |
| `chart.Chord` | `value` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/chart-chord.md -->

Release 2026.12.9 (v3 modular pack `@cyberskill/umlimator/charts`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"chart.chord"` is a circular chord flow diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/charts` (or loaded on demand via `loadDiagramPack('chart.chord')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/chart-chord.json`](../../examples/types/chart-chord.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Entity | `chart.Entity`; props `value` | outer circular `arcSlice` perimeter arc and non-overlapping entity callout node |
| Chord Flow | `chart.Chord`; `from`, `to`, props `value` | internal cubic-Bezier weighted ribbon connecting source and target arc slices |

Rules (`src/packs/charts.js`): `chord-value` (chord flow values must be finite positive numbers).

**Layout & flow:** Deterministic radial perimeter allocation and interior Bezier chord routing honoring `direction` and `grid` snapping. An entity's arc is placed in the order of the view's `nodeIds`, its card beside its arc. The view holds no pins: a drag on the canvas is put back, Alt + an arrow moves nothing, and a pin in `view.layout` is not read.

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
