---
title: "2x2 quadrant matrix"
description: "2x2 strategic quadrant matrices with item sizing and movement arrows: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# 2x2 quadrant matrix

<p class="ex-lead">2x2 strategic quadrant matrices with item sizing and movement arrows. An engineering prioritization 2x2 matrix plotting initiatives by Impact vs Urgency with a movement arrow. The page below opens on it, <a href="/umlimator/examples/types/strat-quadrant.html#view=quadrant" target="_self">Prioritization matrix</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/strat-quadrant.html" title="2x2 quadrant matrix, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/strat-quadrant.html" target="_self">Open full screen<span class="visually-hidden"> (Quadrant matrix)</span></a><a href="/umlimator/examples/types/strat-quadrant.pdf" target="_self">PDF<span class="visually-hidden"> (Quadrant matrix)</span></a><a href="/umlimator/examples/types/strat-quadrant.json" target="_self">Model<span class="visually-hidden"> (Quadrant matrix)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Four labeled quadrants with normalized [0..1] x/y coordinates</li>
<li>Sized items and strategic Move arrow</li>
<li>Custom Impact and Urgency axis labels</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'strat.quadrant'`.

| Type | Values |
|---|---|
| `StratQuadrantElementType` | `strat.Item`, `uml.Comment` |
| `StratQuadrantLineType` | `strat.Move`, `uml.CommentLink` |
| `strat.Item` | `x`, `y`, `size` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/strat-quadrant.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/strategy`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"strat.quadrant"` is a 2x2 quadrant matrix. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/strategy` (or loaded on demand via `loadDiagramPack('strat.quadrant')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/strat-quadrant.json`](../../examples/types/strat-quadrant.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Item | `strat.Item`; props `x`, `y`, `size` | drawn as 2x2 quadrant matrix item shape with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | drawn as 2x2 quadrant matrix comment shape with `var(--um-*)` skin tokens |
| Move | `strat.Move` | routed connector styled for move |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/strategy.js`): `quadrant-range` (item coordinates x and y must be numbers in [0, 1]); `quadrant-ends` (movement lines must connect shown items).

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
