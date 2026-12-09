---
title: "Railroad syntax diagram"
description: "EBNF syntax railroad diagrams with stadium terminals, non-terminals, and curved turnouts: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Railroad syntax diagram

<p class="ex-lead">EBNF syntax railroad diagrams with stadium terminals, non-terminals, and curved turnouts. A JSON array EBNF grammar diagram with start/end double-bars, terminal tokens, non-terminal rule value, and a repeat loop. The page below opens on it, <a href="/umlimator/examples/types/cs-railroad.html#view=railroad" target="_self">JSON array grammar</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/cs-railroad.html" title="Railroad syntax diagram, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/cs-railroad.html" target="_self">Open full screen<span class="visually-hidden"> (Railroad grammar)</span></a><a href="/umlimator/examples/types/cs-railroad.pdf" target="_self">PDF<span class="visually-hidden"> (Railroad grammar)</span></a><a href="/umlimator/examples/types/cs-railroad.json" target="_self">Model<span class="visually-hidden"> (Railroad grammar)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Double-bar Start and End markers framing the grammar track</li>
<li>Stadium-shaped terminal pills and square non-terminal rule references</li>
<li>Smooth curved railroadTurn loop and branch rails</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'cs.railroad'`.

| Type | Values |
|---|---|
| `CsRailroadElementType` | `cs.Start`, `cs.Terminal`, `cs.NonTerminal`, `cs.End`, `uml.Comment` |
| `CsRailroadLineType` | `cs.Sequence`, `cs.Branch`, `cs.Loop`, `uml.CommentLink` |
| `cs.Terminal` | `lane`, `tone` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/cs-railroad.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/cs`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"cs.railroad"` is an EBNF railroad syntax diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/cs` (or loaded on demand via `loadDiagramPack('cs.railroad')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/cs-railroad.json`](../../examples/types/cs-railroad.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Grammar token | `cs.Start`, `cs.End`, `cs.Terminal`, `cs.NonTerminal` | double-bar markers, stadium terminal pills, and square non-terminal boxes with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | comment card with `var(--um-*)` skin tokens |
| Grammar track | `cs.Sequence`, `cs.Branch`, `cs.Loop` | orthogonal syntax tracks and smooth `TYPED_SHAPES.railroadTurn` bends |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/cs.js`): `railroad-empty` (warns when the grammar view has no terminal or non-terminal tokens).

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
