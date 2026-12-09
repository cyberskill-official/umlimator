---
title: "Chemical reaction flow"
description: "Chemical synthesis pathways with skeletal rings, catalyst conditions and yield pills: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Chemical reaction flow

<p class="ex-lead">Chemical synthesis pathways with skeletal rings, catalyst conditions and yield pills. A Suzuki-Miyaura cross-coupling synthesis converting Bromobenzene and Furan-2-boronic acid into 2-Phenylfuran with Pd catalyst, temperature and 92% yield. The page below opens on it, <a href="/umlimator/examples/types/sci-chem.html#view=chem" target="_self">Suzuki cross-coupling pathway</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/sci-chem.html" title="Chemical reaction flow, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/sci-chem.html" target="_self">Open full screen<span class="visually-hidden"> (Chemical reaction)</span></a><a href="/umlimator/examples/types/sci-chem.pdf" target="_self">PDF<span class="visually-hidden"> (Chemical reaction)</span></a><a href="/umlimator/examples/types/sci-chem.json" target="_self">Model<span class="visually-hidden"> (Chemical reaction)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Self-contained skeletal benzene, furan and cyclohexane ring SVG geometry</li>
<li>Stoichiometry badges and chemical formulas on reactants and product</li>
<li>Reaction arrow annotated with catalyst, temperature, solvent and yield pill</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'sci.chem'`.

| Type | Values |
|---|---|
| `SciChemElementType` | `sci.Molecule`, `sci.Reagent`, `sci.LabStep`, `uml.Comment` |
| `SciChemLineType` | `sci.Reaction`, `sci.SideProduct`, `uml.CommentLink` |
| `sci.Molecule` | `formula`, `ring`, `stoich`, `tone` |
| `sci.Reaction` | `catalyst`, `temp`, `solvent`, `yield`, `reversible` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/sci-chem.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/sci`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"sci.chem"` is a chemical reaction flow. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sci` (or loaded on demand via `loadDiagramPack('sci.chem')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/sci-chem.json`](../../examples/types/sci-chem.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Molecule | `sci.Molecule`; props `formula`, `ring`, `stoich`, `tone` | chamfered molecule card with self-contained skeletal ring/chain SVG and stoichiometry pill |
| Reagent / Catalyst | `sci.Reagent`; props `formula`, `role`, `tone` | reagent card with catalyst glyph and formula badge |
| Lab operation | `sci.LabStep`; props `temp`, `yield`, `tone` | reaction step card in the synthesis pipeline |
| Comment | `uml.Comment` | comment note attached via comment link |
| Reaction | `sci.Reaction`; props `catalyst`, `temp`, `solvent`, `yield`, `reversible` | reaction arrow annotated with catalyst, temperature/solvent conditions, and yield `%` pill |
| Byproduct | `sci.SideProduct` | dashed byproduct connector |
| Comment link | `uml.CommentLink` | dashed connector styled for comment link |

Rules (`src/packs/sci.js`): `chem-yield` (reaction yield must be between 0 and 100%); `chem-stoich` (stoichiometric coefficient must be a positive finite number).

**Layout & flow:** Deterministic left-to-right or top-down synthesis pipeline honoring `direction`, `grid` snapping, and `view.layout` pins.

### Left out

Full SMILES/MOLfile 2D coordinate solvers and unregistered `sci.mol-struct` extensions are omitted; all molecular ring geometry is self-contained inside `sci.chem`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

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
