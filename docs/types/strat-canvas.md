---
title: "Business Model / Lean Canvas"
description: "Asymmetric 9-block Business Model and Lean Canvas boards with sticky notes: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Business Model / Lean Canvas

<p class="ex-lead">Asymmetric 9-block Business Model and Lean Canvas boards with sticky notes. A SaaS platform Business Model Canvas organizing Key Partners, Activities, Resources, Value Propositions, Customer Relationships, Channels, Segments, Cost Structure and Revenue Streams. The page below opens on it, <a href="/umlimator/examples/types/strat-canvas.html#view=canvas" target="_self">SaaS Business Model Canvas</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/strat-canvas.html" title="Business Model / Lean Canvas, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/strat-canvas.html" target="_self">Open full screen<span class="visually-hidden"> (Business / Lean Canvas)</span></a><a href="/umlimator/examples/types/strat-canvas.pdf" target="_self">PDF<span class="visually-hidden"> (Business / Lean Canvas)</span></a><a href="/umlimator/examples/types/strat-canvas.json" target="_self">Model<span class="visually-hidden"> (Business / Lean Canvas)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Canonical 9-block asymmetric BMC/Lean grid layout</li>
<li>Color-coded sticky notes placed inside each canvas block</li>
<li>Distinct Cost Structure and Revenue Streams bottom bands</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'strat.canvas'`.

| Type | Values |
|---|---|
| `StratCanvasElementType` | `strat.CanvasItem`, `strat.Sticky`, `uml.Comment` |
| `StratCanvasLineType` | `strat.Dependency`, `uml.CommentLink` |
| `StratCanvasProps` | `block` (`kp`/`ka`/`kr`/`vp`/`cr`/`ch`/`cs`/`cost`/`rev`), `tone`, `metric`, `mode` (`lean` on view) |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/strat-canvas.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/strategy`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"strat.canvas"` is a 9-block Business Model or Lean Canvas. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/strategy` (or loaded on demand via `loadDiagramPack('strat.canvas')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/strat-canvas.json`](../../examples/types/strat-canvas.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Canvas Item | `strat.CanvasItem`, `strat.Sticky`; props `block`, `tone`, `metric` | sticky note card inside its assigned canonical 9-block cell (`vp`, `cs`, `ch`, `cr`, `ka`, `kr`, `kp`, `cost`, `rev`) |
| Dependency | `strat.Dependency` | directed connector between canvas items |
| Comment | `uml.Comment`, `uml.CommentLink` | folded-corner note and dashed connector |

Rules (`src/packs/strategy.js`): `canvas-block` (items should map to one of the 9 canonical BMC/Lean blocks); `canvas-coverage` (at least 3 blocks populated).

**Layout & flow:** Canonical asymmetric 9-block grid honoring `direction`, `grid` snapping, and `view.layout` pins.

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

`tests/phase4-m8.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
