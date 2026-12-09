---
title: "Phylogenetic cladogram"
description: "Evolutionary cladograms with branch lengths, bootstrap values and scale bars: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Phylogenetic cladogram

<p class="ex-lead">Evolutionary cladograms with branch lengths, bootstrap values and scale bars. A primate evolutionary cladogram branching from Primates through Hominidae and Hominini to modern species with bootstrap percentages and a substitution scale bar. The page below opens on it, <a href="/umlimator/examples/types/sci-phylo.html#view=phylo" target="_self">Primate evolutionary tree</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/sci-phylo.html" title="Phylogenetic cladogram, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/sci-phylo.html" target="_self">Open full screen<span class="visually-hidden"> (Phylogenetic tree)</span></a><a href="/umlimator/examples/types/sci-phylo.pdf" target="_self">PDF<span class="visually-hidden"> (Phylogenetic tree)</span></a><a href="/umlimator/examples/types/sci-phylo.json" target="_self">Model<span class="visually-hidden"> (Phylogenetic tree)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Internal Clade divergence nodes displaying bootstrap support values</li>
<li>Orthogonal evolutionary branches scaled by branchLength</li>
<li>Bottom substitution scale bar and terminal Taxon species pills</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'sci.phylo'`.

| Type | Values |
|---|---|
| `SciPhyloElementType` | `sci.Clade`, `sci.Taxon`, `uml.Comment` |
| `SciPhyloLineType` | `sci.Evolution`, `uml.CommentLink` |
| `sci.Clade` | `branchLength`, `bootstrap`, `tone` |
| `sci.Taxon` | `branchLength`, `group`, `tone` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/sci-phylo.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/sci`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"sci.phylo"` is a phylogenetic cladogram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sci` (or loaded on demand via `loadDiagramPack('sci.phylo')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/sci-phylo.json`](../../examples/types/sci-phylo.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Clade | `sci.Clade`; props `branchLength`, `bootstrap`, `tone` | internal divergence node displaying bootstrap support percentage |
| Taxon | `sci.Taxon`; props `branchLength`, `group`, `tone` | terminal species stadium card with italic taxon label and clade accent |
| Comment | `uml.Comment` | comment note attached via comment link |
| Evolutionary branch | `sci.Evolution` | orthogonal cladogram elbow connector scaled by branch length |
| Comment link | `uml.CommentLink` | dashed connector styled for comment link |

Rules (`src/packs/sci.js`): `phylo-branch` (branchLength must be a non-negative finite number); `phylo-bootstrap` (bootstrap support must be between 0 and 100); `phylo-acyclic` (phylogenetic tree must be acyclic).

**Layout & flow:** Deterministic post-order tree layout with evolutionary distance scale bar, honoring `direction`, `grid` snapping, and `view.layout` pins.

### Left out

Circular unrooted radial layouts and Newick/NEXUS external parser extensions outside the listed element/line types are left out or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

### Tests

`tests/phase4-m9b.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
