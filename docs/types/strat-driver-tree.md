---
title: "KPI / Metric Driver Tree"
description: "Arithmetic KPI and metric decomposition trees with baseline and target deltas: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# KPI / Metric Driver Tree

<p class="ex-lead">Arithmetic KPI and metric decomposition trees with baseline and target deltas. A Net Revenue Retention driver tree decomposing Net ARR through arithmetic operator junctions into New Logo ARR, Expansion ARR and operational leaf levers. The page below opens on it, <a href="/umlimator/examples/types/strat-driver-tree.html#view=driver-tree" target="_self">ARR KPI Driver Tree</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/strat-driver-tree.html" title="KPI / Metric Driver Tree, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/strat-driver-tree.html" target="_self">Open full screen<span class="visually-hidden"> (KPI driver tree)</span></a><a href="/umlimator/examples/types/strat-driver-tree.pdf" target="_self">PDF<span class="visually-hidden"> (KPI driver tree)</span></a><a href="/umlimator/examples/types/strat-driver-tree.json" target="_self">Model<span class="visually-hidden"> (KPI driver tree)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Chamfered root KPI card with value and delta badge</li>
<li>Arithmetic operator junctions (+, x) linking parent drivers to leaf levers</li>
<li>Balanced horizontal decomposition from Net ARR to leaf metrics</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'strat.driver-tree'`.

| Type | Values |
|---|---|
| `StratDriverElementType` | `strat.Kpi`, `strat.Driver`, `strat.Lever`, `uml.Comment` |
| `StratDriverLineType` | `strat.Formula`, `uml.CommentLink` |
| `StratDriverProps` | `value`, `delta`, `operator` (`+`, `-`, `*`, `×`, `/`, `=`) |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/strat-driver-tree.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/strategy`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"strat.driver-tree"` is a KPI / metric driver tree. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/strategy` (or loaded on demand via `loadDiagramPack('strat.driver-tree')`). The example is [`examples/types/strat-driver-tree.json`](../../examples/types/strat-driver-tree.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Root KPI / Driver / Lever | `strat.Kpi`, `strat.Driver`, `strat.Lever`; props `value`, `delta`, `operator` | chamfered root card or rounded driver card with metric readout and delta pill |
| Formula link | `strat.Formula` | orthogonal tree branch with arithmetic operator badge (`+`, `-`, `×`, `/`, `=`) |
| Comment | `uml.Comment`, `uml.CommentLink` | folded-corner note and dashed connector |

Rules (`src/packs/strategy.js`): `driver-operator` (operator must be one of `+`, `-`, `*`, `×`, `/`, `=`); `driver-cycle` (tree must be acyclic).

**Layout & flow:** Balanced hierarchical tree honoring `direction` (`right` or `down`), `grid` snapping, and `view.layout` pins.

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
