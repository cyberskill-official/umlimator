---
title: "Design Thinking Double Diamond"
description: "Design Thinking Double Diamond diverge-converge process diagrams: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Design Thinking Double Diamond

<p class="ex-lead">Design Thinking Double Diamond diverge-converge process diagrams. A checkout redesign Double Diamond tracing Discover, Define, Develop and Deliver phases across twin diverging and converging diamond polygons. The page below opens on it, <a href="/umlimator/examples/types/strat-double-diamond.html#view=double-diamond" target="_self">Design Thinking Double Diamond</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/strat-double-diamond.html" title="Design Thinking Double Diamond, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/strat-double-diamond.html" target="_self">Open full screen<span class="visually-hidden"> (Double Diamond)</span></a><a href="/umlimator/examples/types/strat-double-diamond.pdf" target="_self">PDF<span class="visually-hidden"> (Double Diamond)</span></a><a href="/umlimator/examples/types/strat-double-diamond.json" target="_self">Model<span class="visually-hidden"> (Double Diamond)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Twin adjoining diamond polygons for problem space and solution space</li>
<li>Phase deliverable pills and diamond synthesis gates across all four quarters</li>
<li>Sequential Flow arrows from Discover through Deliver</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'strat.double-diamond'`.

| Type | Values |
|---|---|
| `StratDiamondElementType` | `strat.Phase`, `strat.Deliverable`, `strat.Gate`, `uml.Comment` |
| `StratDiamondLineType` | `strat.Flow`, `uml.CommentLink` |
| `StratDiamondProps` | `phase` (`discover`/`define`/`develop`/`deliver`), `deliverable`, `tone` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/strat-double-diamond.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/strategy`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"strat.double-diamond"` is a Design Thinking Double Diamond diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/strategy`. The example is [`examples/types/strat-double-diamond.json`](../../examples/types/strat-double-diamond.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Phase / Deliverable | `strat.Phase`, `strat.Deliverable`; props `phase`, `deliverable` | stadium pill inside Discover, Define, Develop, or Deliver diamond |
| Synthesis Gate | `strat.Gate`; props `phase` | diamond milestone gate at convergence points |
| Phase Flow | `strat.Flow` | directed arrow across design phases |

Rules (`src/packs/strategy.js`): `diamond-phase` (items should target `discover`, `define`, `develop`, or `deliver`).

**Layout & flow:** Twin adjoining diamond polygons honoring `grid` snapping and `view.layout` pins.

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
