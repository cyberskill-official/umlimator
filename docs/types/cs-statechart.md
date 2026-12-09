---
title: "Harel statechart"
description: "Hierarchical statecharts with dashed orthogonal parallel regions and (H)/(H*) history circles: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Harel statechart

<p class="ex-lead">Hierarchical statecharts with dashed orthogonal parallel regions and (H)/(H*) history circles. An Active Session superstate split into Transport and Heartbeat orthogonal regions with a shallow history pseudostate. The page below opens on it, <a href="/umlimator/examples/types/cs-statechart.html#view=statechart" target="_self">Parallel regions &amp; history</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/cs-statechart.html" title="Harel statechart, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/cs-statechart.html" target="_self">Open full screen<span class="visually-hidden"> (Harel statechart)</span></a><a href="/umlimator/examples/types/cs-statechart.pdf" target="_self">PDF<span class="visually-hidden"> (Harel statechart)</span></a><a href="/umlimator/examples/types/cs-statechart.json" target="_self">Model<span class="visually-hidden"> (Harel statechart)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Nested superstate enclosing dashed orthogonal parallel regions</li>
<li>Shallow history (H), initial, and final pseudostates</li>
<li>State entry and do activity compartments</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'cs.statechart'`.

| Type | Values |
|---|---|
| `CsStatechartElementType` | `cs.Superstate`, `cs.Region`, `cs.State`, `cs.Initial`, `cs.ShallowHistory`, `cs.DeepHistory`, `cs.Final`, `uml.Comment` |
| `CsStatechartLineType` | `cs.Transition`, `uml.CommentLink` |
| `cs.State` | `entry`, `do`, `exit` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/cs-statechart.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/cs`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"cs.statechart"` is a Harel statechart with orthogonal regions and history pseudostates. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/cs` (or loaded on demand via `loadDiagramPack('cs.statechart')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/cs-statechart.json`](../../examples/types/cs-statechart.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| State & region | `cs.Superstate`, `cs.Region`, `cs.State`, `cs.Initial`, `cs.ShallowHistory`, `cs.DeepHistory`, `cs.Final` | nested superstates, dashed orthogonal parallel regions, `(H)`/`(H*)` history circles, and state action compartments with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | comment card with `var(--um-*)` skin tokens |
| Transition | `cs.Transition` | directed transition edge with guard/action label |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/cs.js`): `statechart-history` (warns when a history pseudostate has no connected transition).

**Layout & flow:** Deterministic specialized pack geometry honoring `direction`, `grid` snapping, and `stableFrom` pins.

### Left out

External non-standard extensions outside the listed element/line types are left as plain cards or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

### Tests

`tests/phase4-m9a.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
