---
title: "Event tree analysis (ETA)"
description: "Horizontal binary event tree analysis across safety barriers to outcomes: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Event tree analysis (ETA)

<p class="ex-lead">Horizontal binary event tree analysis across safety barriers to outcomes. An Event Tree Analysis starting from a Pipe Leak initiating event and branching across Gas Detector and ESD Valve safety barriers to severity-tagged outcomes. The page below opens on it, <a href="/umlimator/examples/types/rel-event-tree.html#view=event-tree" target="_self">Event tree analysis (ETA)</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/rel-event-tree.html" title="Event tree analysis (ETA), live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/rel-event-tree.html" target="_self">Open full screen<span class="visually-hidden"> (Event tree (ETA))</span></a><a href="/umlimator/examples/types/rel-event-tree.pdf" target="_self">PDF<span class="visually-hidden"> (Event tree (ETA))</span></a><a href="/umlimator/examples/types/rel-event-tree.json" target="_self">Model<span class="visually-hidden"> (Event tree (ETA))</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>InitiatingEvent on the left with annual occurrence frequency</li>
<li>Binary Success (upper green) and Failure (lower rose) safety barrier branches</li>
<li>Outcome stadium leaves labeled with severity and path probability</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'rel.event-tree'`.

| Type | Values |
|---|---|
| `RelEventTreeElementType` | `rel.InitiatingEvent`, `rel.BarrierBranch`, `rel.Outcome` |
| `RelEventTreeLineType` | `rel.BranchPath` |
| `RelEventTreeProps` | `freq`, `severity` (`safe`, `minor`, `major`, `catastrophic`), `branch` (`success`, `failure`), `prob` (`0..1`) |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/rel-event-tree.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/sec`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"rel.event-tree"` is an Event Tree Analysis (ETA) diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sec` (or loaded on demand via `loadDiagramPack('rel.event-tree')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/rel-event-tree.json`](../../examples/types/rel-event-tree.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Initiating event | `rel.InitiatingEvent`; props `freq` | chamfered left-side event node with annual frequency badge |
| Barrier branch | `rel.BarrierBranch`; props `prob` | diamond safety barrier split node |
| Outcome | `rel.Outcome`; props `severity`, `prob` | stadium consequence leaf tagged with severity and probability |
| Branch path | `rel.BranchPath`; props `branch`, `prob` | orthogonal upper success (green) or lower failure (rose dashed) elbow |

Rules (`src/packs/sec.js`): `eta-prob-range` (branch probability prob must be a number in `[0, 1]`); `eta-branch-sum` (outgoing branch probabilities from one node should sum to at most 1.0).

**Layout & flow:** Horizontal binary consequence tree with barrier header columns honoring `direction`, `grid` snapping, and `view.layout` pins.

### Left out

Dynamic continuous event simulation is left to external reliability tools. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

### Tests

`tests/phase4-m4.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
