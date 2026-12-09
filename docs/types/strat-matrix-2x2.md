---
title: "Configurable N x M Strategy Matrix"
description: "Configurable N x M strategic portfolio matrices such as GE-McKinsey and Effort/Impact: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Configurable N x M Strategy Matrix

<p class="ex-lead">Configurable N x M strategic portfolio matrices such as GE-McKinsey and Effort/Impact. A 3x3 GE-McKinsey portfolio matrix mapping platform initiatives across Competitive Strength and Market Attractiveness with a modernization move arrow. The page below opens on it, <a href="/umlimator/examples/types/strat-matrix-2x2.html#view=matrix-2x2" target="_self">3x3 Strategy Matrix</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/strat-matrix-2x2.html" title="Configurable N x M Strategy Matrix, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/strat-matrix-2x2.html" target="_self">Open full screen<span class="visually-hidden"> (N x M strategy matrix)</span></a><a href="/umlimator/examples/types/strat-matrix-2x2.pdf" target="_self">PDF<span class="visually-hidden"> (N x M strategy matrix)</span></a><a href="/umlimator/examples/types/strat-matrix-2x2.json" target="_self">Model<span class="visually-hidden"> (N x M strategy matrix)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Configurable 3x3 grid with custom column and row labels</li>
<li>Sticky items stacked cleanly inside target priority cells</li>
<li>Strategic Move arrow from Batch ETL toward AI Copilot</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'strat.matrix-2x2'`.

| Type | Values |
|---|---|
| `StratMatrixElementType` | `strat.Item`, `strat.Sticky`, `uml.Comment` |
| `StratMatrixLineType` | `strat.Move`, `uml.CommentLink` |
| `StratMatrixProps` | `col`, `row`, `score`, `tone`; view `cols`, `rows`, `colLabels`, `rowLabels`, `xLabel`, `yLabel` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/strat-matrix-2x2.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/strategy`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"strat.matrix-2x2"` is a configurable N×M strategy matrix. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/strategy`. The example is [`examples/types/strat-matrix-2x2.json`](../../examples/types/strat-matrix-2x2.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Matrix Item | `strat.Item`, `strat.Sticky`; props `col`, `row`, `score`, `tone` | sticky note placed in cell `(col, row)` with non-overlapping stacking |
| Move | `strat.Move` | strategic transition arrow between matrix cells |
| Comment | `uml.Comment`, `uml.CommentLink` | folded-corner note and dashed connector |

Rules (`src/packs/strategy.js`): `matrix-bounds` (item `col` and `row` indices must lie within `[0, cols-1]` and `[0, rows-1]`).

**Layout & flow:** Configurable N×M matrix honoring `direction`, `grid` snapping, and `view.layout` pins.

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
