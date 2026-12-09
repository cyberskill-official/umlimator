---
title: "User Empathy Map"
description: "Four-quadrant empathy maps around a central persona silhouette plus Pains and Gains: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# User Empathy Map

<p class="ex-lead">Four-quadrant empathy maps around a central persona silhouette plus Pains and Gains. A Staff Architect empathy map centering a persona silhouette surrounded by Says, Thinks, Does and Feels quadrants above a Pains and Gains split tray. The page below opens on it, <a href="/umlimator/examples/types/strat-empathy-map.html#view=empathy-map" target="_self">Staff Architect Empathy Map</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/strat-empathy-map.html" title="User Empathy Map, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/strat-empathy-map.html" target="_self">Open full screen<span class="visually-hidden"> (Empathy map)</span></a><a href="/umlimator/examples/types/strat-empathy-map.pdf" target="_self">PDF<span class="visually-hidden"> (Empathy map)</span></a><a href="/umlimator/examples/types/strat-empathy-map.json" target="_self">Model<span class="visually-hidden"> (Empathy map)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Central persona actor silhouette at the quadrant intersection</li>
<li>Four radial Says, Thinks, Does and Feels quadrants holding sticky notes</li>
<li>Bottom split Pains and Gains tray highlighting user friction and outcomes</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'strat.empathy-map'`.

| Type | Values |
|---|---|
| `StratEmpathyElementType` | `strat.Persona`, `strat.Insight`, `uml.Comment` |
| `StratEmpathyLineType` | `strat.Relation`, `uml.CommentLink` |
| `StratEmpathyProps` | `quadrant` (`says`/`thinks`/`does`/`feels`/`pains`/`gains`), `tone` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/strat-empathy-map.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/strategy`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"strat.empathy-map"` is a 4-quadrant User Empathy Map with a bottom Pains/Gains tray. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/strategy`. The example is [`examples/types/strat-empathy-map.json`](../../examples/types/strat-empathy-map.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Persona | `strat.Persona` | central actor silhouette at the quadrant intersection |
| Empathy Note | `strat.Insight`; props `quadrant` (`says`/`thinks`/`does`/`feels`/`pains`/`gains`) | sticky note packed inside its quadrant or Pains/Gains tray |
| Relation | `strat.Relation` | connector between empathy notes |

Rules (`src/packs/strategy.js`): `empathy-quadrant` (quadrant must be `says`, `thinks`, `does`, `feels`, `pains`, or `gains`).

**Layout & flow:** Central persona with 4 radial quadrants and Pains/Gains tray honoring `grid` snapping and `view.layout` pins.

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
