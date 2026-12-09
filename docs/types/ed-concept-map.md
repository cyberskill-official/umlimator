---
title: "Novak Concept Map"
description: "Hierarchical Novak concept maps with labeled linking phrases and cross-links: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Novak Concept Map

<p class="ex-lead">Hierarchical Novak concept maps with labeled linking phrases and cross-links. A distributed consistency Novak concept map linking Distributed Consistency to Quorum Consensus, Network Partitions, Raft Log and Read Availability. The page below opens on it, <a href="/umlimator/examples/types/ed-concept-map.html#view=concept-map" target="_self">Distributed Consistency Concept Map</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/ed-concept-map.html" title="Novak Concept Map, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/ed-concept-map.html" target="_self">Open full screen<span class="visually-hidden"> (Novak concept map)</span></a><a href="/umlimator/examples/types/ed-concept-map.pdf" target="_self">PDF<span class="visually-hidden"> (Novak concept map)</span></a><a href="/umlimator/examples/types/ed-concept-map.json" target="_self">Model<span class="visually-hidden"> (Novak concept map)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Double-ringed FocusQuestion capsule for the central concept</li>
<li>Solid hierarchical Proposition edges with explicit linking phrases</li>
<li>Dashed CrossLink edge connecting Network Partitions to Read Availability</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'ed.concept-map'`.

| Type | Values |
|---|---|
| `EdConceptElementType` | `ed.FocusQuestion`, `ed.Concept`, `ed.Note`, `uml.Comment` |
| `EdConceptLineType` | `ed.Proposition`, `ed.CrossLink`, `uml.CommentLink` |
| `EdConceptProps` | `domain`, `question`, `focus` (boolean), `crossLink` (boolean on edge) |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/ed-concept-map.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/org`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ed.concept-map"` is a Novak concept map with labeled linking phrases on propositions. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/org` (or loaded on demand via `loadDiagramPack('ed.concept-map')`). The example is [`examples/types/ed-concept-map.json`](../../examples/types/ed-concept-map.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Focus Question / Concept | `ed.FocusQuestion`, `ed.Concept`, `ed.Note`; props `domain`, `focus` | stadium capsule (double-ringed for focus concept) |
| Proposition / Cross-link | `ed.Proposition`, `ed.CrossLink` | solid or dashed proposition edge with linking phrase label |
| Comment | `uml.Comment`, `uml.CommentLink` | folded-corner note and dashed connector |

Rules (`src/packs/org.js`): `concept-linking-phrase` (propositions should carry a linking phrase); `concept-focus` (at least 2 concepts recommended).

**Layout & flow:** Hierarchical layered graph honoring `direction`, `grid` snapping, and `view.layout` pins.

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
