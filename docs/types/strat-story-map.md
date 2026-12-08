---
title: "User story map"
description: "Agile user story maps organized by activities, tasks and release slices: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# User story map

<p class="ex-lead">Agile user story maps organized by activities, tasks and release slices. A bookshop backlog story map organized under Browse and Checkout activities with MVP and v1.1 release slices. The page below opens on it, <a href="/umlimator/examples/types/strat-story-map.html#view=story-map" target="_self">Backlog story map</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/strat-story-map.html" title="User story map, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/strat-story-map.html" target="_self">Open full screen<span class="visually-hidden"> (Story map)</span></a><a href="/umlimator/examples/types/strat-story-map.pdf" target="_self">PDF<span class="visually-hidden"> (Story map)</span></a><a href="/umlimator/examples/types/strat-story-map.json" target="_self">Model<span class="visually-hidden"> (Story map)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Backbone of Activities and Tasks across the top</li>
<li>Stories grouped into horizontal Release swimlanes (MVP, v1.1)</li>
<li>Story point badges and cross-story Dependency edge</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'strat.story-map'`.

| Type | Values |
|---|---|
| `StratStoryMapElementType` | `strat.Activity`, `strat.Task`, `strat.Story`, `strat.Release`, `uml.Comment` |
| `StratStoryMapLineType` | `strat.Dependency`, `uml.CommentLink` |
| `strat.Story` | `release`, `points` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/strat-story-map.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/strategy`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"strat.story-map"` is a user story map. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/strategy` (or loaded on demand via `loadDiagramPack('strat.story-map')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/strat-story-map.json`](../../examples/types/strat-story-map.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Activity | `strat.Activity` | drawn as user story map activity shape with `var(--um-*)` skin tokens |
| Task | `strat.Task` | drawn as user story map task shape with `var(--um-*)` skin tokens |
| Story | `strat.Story`; props `release`, `points` | drawn as user story map story shape with `var(--um-*)` skin tokens |
| Release | `strat.Release` | drawn as user story map release shape with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | drawn as user story map comment shape with `var(--um-*)` skin tokens |
| Dependency | `strat.Dependency` | routed connector styled for dependency |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/strategy.js`): `story-orphan` (stories should belong to a parent task or activity); `story-release` (story release should name a declared release when releases are listed).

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
