---
title: "Exploded subsystem view"
description: "Exploded mechanical or hardware subsystem assemblies: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Exploded subsystem view

<p class="ex-lead">Exploded mechanical or hardware subsystem assemblies. An exploded e-bike hub motor assembly separating Housing, Seal Gasket, Copper Rotor and Endcap along the explosion axis. The page below opens on it, <a href="/umlimator/examples/types/sci-exploded.html#view=exploded" target="_self">Exploded motor assembly</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/sci-exploded.html" title="Exploded subsystem view, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/sci-exploded.html" target="_self">Open full screen<span class="visually-hidden"> (Exploded view)</span></a><a href="/umlimator/examples/types/sci-exploded.pdf" target="_self">PDF<span class="visually-hidden"> (Exploded view)</span></a><a href="/umlimator/examples/types/sci-exploded.json" target="_self">Model<span class="visually-hidden"> (Exploded view)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Assembly and Part slabs spaced by numeric explosion offset</li>
<li>ExplodeAxis alignment lines and Fastener callout</li>
<li>Ordered subsystem separation along the assembly axis</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'sci.exploded'`.

| Type | Values |
|---|---|
| `SciExplodedElementType` | `sci.Assembly`, `sci.Part`, `uml.Comment` |
| `SciExplodedLineType` | `sci.ExplodeAxis`, `sci.Fastener`, `uml.CommentLink` |
| `sci.Part` | `offset` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/sci-exploded.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/sci`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"sci.exploded"` is a exploded subsystem view. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sci` (or loaded on demand via `loadDiagramPack('sci.exploded')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/sci-exploded.json`](../../examples/types/sci-exploded.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Assembly | `sci.Assembly` | drawn as exploded subsystem view assembly shape with `var(--um-*)` skin tokens |
| Part | `sci.Part`; props `offset` | drawn as exploded subsystem view part shape with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | drawn as exploded subsystem view comment shape with `var(--um-*)` skin tokens |
| Explode axis | `sci.ExplodeAxis` | routed connector styled for explode axis |
| Fastener | `sci.Fastener` | routed connector styled for fastener |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/sci.js`): `exploded-offset` (part explosion offset must be a finite number).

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
