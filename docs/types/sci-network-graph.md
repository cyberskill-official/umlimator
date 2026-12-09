---
title: "Weighted network graph"
description: "Weighted community network graphs with degree/centrality-scaled nodes and hulls: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Weighted network graph

<p class="ex-lead">Weighted community network graphs with degree/centrality-scaled nodes and hulls. A protein interaction network across Signaling Hub and Metabolic Module clusters, showing centrality-scaled hub halos and weighted directed edges. The page below opens on it, <a href="/umlimator/examples/types/sci-network-graph.html#view=network-graph" target="_self">Weighted PPI network</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/sci-network-graph.html" title="Weighted network graph, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/sci-network-graph.html" target="_self">Open full screen<span class="visually-hidden"> (Network graph)</span></a><a href="/umlimator/examples/types/sci-network-graph.pdf" target="_self">PDF<span class="visually-hidden"> (Network graph)</span></a><a href="/umlimator/examples/types/sci-network-graph.json" target="_self">Model<span class="visually-hidden"> (Network graph)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Community hulls grouping Signaling Hub and Metabolic Module nodes</li>
<li>Degree and centrality-scaled circular nodes with outer percentage arcs</li>
<li>Weighted directed edges highlighting shortest-path signaling bridges</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'sci.network-graph'`.

| Type | Values |
|---|---|
| `SciNetworkGraphElementType` | `sci.Cluster`, `sci.NetNode`, `uml.Comment` |
| `SciNetworkGraphLineType` | `sci.WeightedEdge`, `uml.CommentLink` |
| `sci.NetNode` | `centrality`, `cluster`, `tone` |
| `sci.WeightedEdge` | `weight`, `directed`, `shortestPath` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/sci-network-graph.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/sci`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"sci.network-graph"` is a weighted network graph. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sci` (or loaded on demand via `loadDiagramPack('sci.network-graph')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/sci-network-graph.json`](../../examples/types/sci-network-graph.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Community | `sci.Cluster`; props `tone` | community hull enclosing cluster member nodes with `var(--um-*)` skin tokens |
| Network node | `sci.NetNode`; props `centrality`, `cluster`, `tone` | degree/centrality-scaled circular node with hub halo and centrality arc ring |
| Comment | `uml.Comment` | comment note attached via comment link |
| Weighted edge | `sci.WeightedEdge`; props `weight`, `directed`, `shortestPath` | weighted connector with optional directional arrow and weight label |
| Comment link | `uml.CommentLink` | dashed connector styled for comment link |

Rules (`src/packs/sci.js`): `net-weight` (edge weight must be a positive finite number); `net-centrality` (node centrality must be between 0 and 1).

**Layout & flow:** Deterministic community-clustered layout honoring `direction`, `grid` snapping, and `view.layout` pins.

### Left out

Force-directed stochastic physics and external GraphML/GEXF vendor extensions outside the listed element/line types are left as plain cards or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

### Tests

`tests/phase4-m9b.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
