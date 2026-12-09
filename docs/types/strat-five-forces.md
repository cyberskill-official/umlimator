---
title: "Porter's Five Forces"
description: "Symmetrical N/S/W/E competitive force convergence around Industry Rivalry: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Porter's Five Forces

<p class="ex-lead">Symmetrical N/S/W/E competitive force convergence around Industry Rivalry. A competitive analysis of cloud developer tools showing New Entrants, Substitutes, Suppliers and Buyers converging onto central Industry Rivalry with 1..5 pressure gauges. The page below opens on it, <a href="/umlimator/examples/types/strat-five-forces.html#view=five-forces" target="_self">Porter's Five Forces</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/strat-five-forces.html" title="Porter's Five Forces, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/strat-five-forces.html" target="_self">Open full screen<span class="visually-hidden"> (Porter's Five Forces)</span></a><a href="/umlimator/examples/types/strat-five-forces.pdf" target="_self">PDF<span class="visually-hidden"> (Porter's Five Forces)</span></a><a href="/umlimator/examples/types/strat-five-forces.json" target="_self">Model<span class="visually-hidden"> (Porter's Five Forces)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Central beveled octagon for Industry Rivalry</li>
<li>Four surrounding N/S/W/E competitive forces with 1..5 pressure bars</li>
<li>Inward pressure arrows labeled with competitive drivers</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'strat.five-forces'`.

| Type | Values |
|---|---|
| `StratForcesElementType` | `strat.Rivalry`, `strat.Force`, `uml.Comment` |
| `StratForcesLineType` | `strat.Pressure`, `uml.CommentLink` |
| `StratForcesProps` | `force` (`rivalry`/`entrants`/`buyers`/`suppliers`/`substitutes`), `intensity` (`1..5`), `summary` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/strat-five-forces.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/strategy`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"strat.five-forces"` is a Porter's Five Forces competitive analysis diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/strategy`. The example is [`examples/types/strat-five-forces.json`](../../examples/types/strat-five-forces.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Industry Rivalry | `strat.Rivalry`; props `intensity`, `summary` | central beveled octagon with 5-segment pressure gauge |
| Competitive Force | `strat.Force`; props `force` (`entrants`/`buyers`/`suppliers`/`substitutes`), `intensity` | N/S/W/E force card with 1..5 intensity gauge |
| Force Pressure | `strat.Pressure` | inward-converging pressure arrow onto Rivalry |

Rules (`src/packs/strategy.js`): `forces-intensity` (intensity must be a finite number in `[1, 5]`).

**Layout & flow:** Symmetrical N/S/W/E radial convergence honoring `direction`, `grid` snapping, and `view.layout` pins.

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
