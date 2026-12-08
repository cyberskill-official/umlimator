---
title: "Loop / Venn / Pyramid diagram"
description: "Causal flywheel loops, Venn overlaps and tiered pyramids: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Loop / Venn / Pyramid diagram

<p class="ex-lead">Causal flywheel loops, Venn overlaps and tiered pyramids. A growth flywheel loop connecting Traffic, Signups, Retention and Referrals, with a pyramid alternative. The page below opens on it, <a href="/umlimator/examples/types/strat-loop-venn-pyramid.html#view=lvp-loop" target="_self">Growth flywheel (loop)</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/strat-loop-venn-pyramid.html" title="Loop / Venn / Pyramid diagram, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/strat-loop-venn-pyramid.html" target="_self">Open full screen<span class="visually-hidden"> (Loop / Venn / Pyramid)</span></a><a href="/umlimator/examples/types/strat-loop-venn-pyramid.pdf" target="_self">PDF<span class="visually-hidden"> (Loop / Venn / Pyramid)</span></a><a href="/umlimator/examples/types/strat-loop-venn-pyramid.json" target="_self">Model<span class="visually-hidden"> (Loop / Venn / Pyramid)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Circular flywheel layout in loop mode</li>
<li>Reinforcing edges around the cycle</li>
<li>Pyramid mode alternative on the same nodes</li>
</ol>

## In another setting {#alternatives}

<p>The same example, where a setting cannot share the picture above:</p>

<div class="ex-variants">
<article class="ex-variant" id="view-lvp-pyramid">
<h3><a href="/umlimator/examples/types/strat-loop-venn-pyramid.html#view=lvp-pyramid" target="_self">Growth tiers (pyramid)</a></h3>
<p>Alternative mode (Growth tiers (pyramid)) on the same elements and relationships.</p>
</article>
</div>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'strat.loop-venn-pyramid'`.

| Type | Values |
|---|---|
| `StratLoopVennPyramidElementType` | `strat.Node`, `strat.Stage`, `strat.Set`, `strat.Tier`, `uml.Comment` |
| `StratLoopVennPyramidLineType` | `strat.Reinforce`, `uml.CommentLink` |
| `strat.Node` | `tone`, `weight` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/strat-loop-venn-pyramid.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/strategy`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"strat.loop-venn-pyramid"` is a loop / venn / pyramid diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/strategy` (or loaded on demand via `loadDiagramPack('strat.loop-venn-pyramid')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/strat-loop-venn-pyramid.json`](../../examples/types/strat-loop-venn-pyramid.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Node | `strat.Node`; props `tone`, `weight` | drawn as loop / venn / pyramid diagram node shape with `var(--um-*)` skin tokens |
| Stage | `strat.Stage` | drawn as loop / venn / pyramid diagram stage shape with `var(--um-*)` skin tokens |
| Set | `strat.Set` | drawn as loop / venn / pyramid diagram set shape with `var(--um-*)` skin tokens |
| Tier | `strat.Tier` | drawn as loop / venn / pyramid diagram tier shape with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | drawn as loop / venn / pyramid diagram comment shape with `var(--um-*)` skin tokens |
| Reinforce | `strat.Reinforce` | routed connector styled for reinforce |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/strategy.js`): `lvp-mode` (mode must be one of loop, venn, pyramid or funnel); `lvp-items` (diagram should contain at least 2 elements).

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

`tests/packs-1.test.mjs`, `tests/packs-2.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
