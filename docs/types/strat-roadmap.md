---
title: "Now / Next / Later Product Roadmap"
description: "Now / Next / Later theme swimlane roadmaps with cross-horizon dependencies: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Now / Next / Later Product Roadmap

<p class="ex-lead">Now / Next / Later theme swimlane roadmaps with cross-horizon dependencies. A platform engineering roadmap spanning Core Engine and Collaboration theme swimlanes across Now, Next and Later horizons with milestone diamonds and red-yarn dependencies. The page below opens on it, <a href="/umlimator/examples/types/strat-roadmap.html#view=roadmap" target="_self">Now / Next / Later Product Roadmap</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/strat-roadmap.html" title="Now / Next / Later Product Roadmap, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/strat-roadmap.html" target="_self">Open full screen<span class="visually-hidden"> (Product roadmap)</span></a><a href="/umlimator/examples/types/strat-roadmap.pdf" target="_self">PDF<span class="visually-hidden"> (Product roadmap)</span></a><a href="/umlimator/examples/types/strat-roadmap.json" target="_self">Model<span class="visually-hidden"> (Product roadmap)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Now, Next and Later horizon columns with theme swimlanes</li>
<li>Rounded initiative pills and GA milestone diamond marker</li>
<li>Dashed red-yarn dependency edges between initiatives</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'strat.roadmap'`.

| Type | Values |
|---|---|
| `StratRoadmapElementType` | `strat.Theme`, `strat.Initiative`, `strat.Milestone`, `uml.Comment` |
| `StratRoadmapLineType` | `strat.Dependency`, `uml.CommentLink` |
| `StratRoadmapProps` | `horizon`, `status`, `owner`, `horizons` (array on view props) |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/strat-roadmap.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/strategy`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"strat.roadmap"` is a horizon-based product roadmap. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/strategy`. The example is [`examples/types/strat-roadmap.json`](../../examples/types/strat-roadmap.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Theme Lane | `strat.Theme`; props `tone` | horizontal theme swimlane across horizons |
| Initiative / Milestone | `strat.Initiative`, `strat.Milestone`; props `horizon`, `status`, `owner` | stadium pill or diamond milestone placed in its horizon column |
| Dependency | `strat.Dependency` | dashed red-yarn dependency arc |

Rules (`src/packs/strategy.js`): `roadmap-horizon` (horizon should match declared horizons); `roadmap-cycle` (dependencies must be acyclic).

**Layout & flow:** Swimlanes × horizons grid honoring `direction`, `grid` snapping, and `view.layout` pins.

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
