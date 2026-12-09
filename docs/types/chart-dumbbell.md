---
title: "Dumbbell / Dot Range Comparison"
description: "Dumbbell dot range and delta comparison charts: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Dumbbell / Dot Range Comparison

<p class="ex-lead">Dumbbell dot range and delta comparison charts. Customer onboarding duration reduction across Enterprise, Mid-Market, Self-Serve and Partner tiers. The page below opens on it, <a href="/umlimator/examples/types/chart-dumbbell.html#view=dumbbell" target="_self">Onboarding duration (days)</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/chart-dumbbell.html" title="Dumbbell / Dot Range Comparison, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/chart-dumbbell.html" target="_self">Open full screen<span class="visually-hidden"> (Dumbbell range)</span></a><a href="/umlimator/examples/types/chart-dumbbell.pdf" target="_self">PDF<span class="visually-hidden"> (Dumbbell range)</span></a><a href="/umlimator/examples/types/chart-dumbbell.json" target="_self">Model<span class="visually-hidden"> (Dumbbell range)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Hollow start baseline dot and filled end dot per category</li>
<li>Polarity-colored gap connector bar joining start and end</li>
<li>Direct numeric delta readout aligned at row end</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'chart.dumbbell'`.

| Type | Values |
|---|---|
| `ChartDumbbellElementType` | `chart.Range` |
| `ChartDumbbellLineType` | none |
| `chart.Range` | `start`, `end` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/chart-dumbbell.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/charts`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"chart.dumbbell"` is a dumbbell and dot range comparison chart. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/charts` (or loaded on demand via `loadDiagramPack('chart.dumbbell')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/chart-dumbbell.json`](../../examples/types/chart-dumbbell.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Dumbbell Range | `chart.Range`; props `start`, `end` | hollow start dot and filled end dot linked by polarity-colored gap connector segment and delta readout |

Rules (`src/packs/charts.js`): `dumbbell-numeric` (dumbbell start and end values must be finite numbers).

**Layout & flow:** Deterministic shared-scale range rows or columns honoring `direction`, `grid` snapping, `compare` simulation, and `view.layout` pins.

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
