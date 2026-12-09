---
title: "Competitive Feature Comparison Matrix"
description: "Competitive feature comparison matrices with Harvey Ball support badges: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Competitive Feature Comparison Matrix

<p class="ex-lead">Competitive feature comparison matrices with Harvey Ball support badges. A competitive comparison matrix contrasting Umlimator against CanvasCloud and DrawLegacy across core runtime, design and workflow capabilities. The page below opens on it, <a href="/umlimator/examples/types/strat-feature-matrix.html#view=feature-matrix" target="_self">Competitive Feature Comparison</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/strat-feature-matrix.html" title="Competitive Feature Comparison Matrix, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/strat-feature-matrix.html" target="_self">Open full screen<span class="visually-hidden"> (Feature matrix)</span></a><a href="/umlimator/examples/types/strat-feature-matrix.pdf" target="_self">PDF<span class="visually-hidden"> (Feature matrix)</span></a><a href="/umlimator/examples/types/strat-feature-matrix.json" target="_self">Model<span class="visually-hidden"> (Feature matrix)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Highlighted Our Product column contrasted against competitor columns</li>
<li>Feature category rows with vector Full, Partial and None Harvey Ball badges</li>
<li>Interactive Before/After comparison toggle highlighting differentiators</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'strat.feature-matrix'`.

| Type | Values |
|---|---|
| `StratFeatureElementType` | `strat.Product`, `strat.Feature`, `uml.Comment` |
| `StratFeatureLineType` | `strat.Compare`, `uml.CommentLink` |
| `StratFeatureProps` | `isOurs`, `price` on `strat.Product`; `category`, `scores` (`full`/`partial`/`none` map) on `strat.Feature` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/strat-feature-matrix.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/strategy`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"strat.feature-matrix"` is a competitive feature comparison matrix. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/strategy`. The example is [`examples/types/strat-feature-matrix.json`](../../examples/types/strat-feature-matrix.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Product / Competitor | `strat.Product`; props `isOurs`, `price` | top column header pill with highlighted "Our Product" styling |
| Feature Row | `strat.Feature`; props `category`, `scores` | row label card paired with vector Harvey Balls (`✓` Full, `◐` Partial, `○` None) |
| Compare | `strat.Compare` | optional comparison link |

Rules (`src/packs/strategy.js`): `feature-support` (support values must be `full`, `partial`, `none`, boolean, or tier string).

**Layout & flow:** Column × row comparison grid honoring `grid` snapping, `view.layout` pins, and `compare` simulation control.

### Left out

External non-standard extensions outside the listed element/line types are flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively.

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

### Tests

`tests/phase4-m8.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
