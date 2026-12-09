---
title: "Clinical family genogram"
description: "Clinical family genograms with sex symbols, condition quadrants, deceased strikes and union bars: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Clinical family genogram

<p class="ex-lead">Clinical family genograms with sex symbols, condition quadrants, deceased strikes and union bars. A three-generation clinical genogram showing Square male, Circle female, Triangle pregnancy, deceased strike, marriage/divorce bars, condition quadrants and proband arrow. The page below opens on it, <a href="/umlimator/examples/types/sci-genogram.html#view=genogram" target="_self">Clinical pedigree genogram</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/sci-genogram.html" title="Clinical family genogram, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/sci-genogram.html" target="_self">Open full screen<span class="visually-hidden"> (Family genogram)</span></a><a href="/umlimator/examples/types/sci-genogram.pdf" target="_self">PDF<span class="visually-hidden"> (Family genogram)</span></a><a href="/umlimator/examples/types/sci-genogram.json" target="_self">Model<span class="visually-hidden"> (Family genogram)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Standard Square male, Circle female and Triangle pregnancy symbols with ages</li>
<li>Deceased diagonal strike, quadrant condition fills and proband index arrow</li>
<li>Horizontal marriage and double-slash divorce bars with orthogonal parent-child drops</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'sci.genogram'`.

| Type | Values |
|---|---|
| `SciGenogramElementType` | `sci.Person`, `sci.Pregnancy`, `uml.Comment` |
| `SciGenogramLineType` | `sci.Union`, `sci.ParentChild`, `uml.CommentLink` |
| `sci.Person` | `sex`, `age`, `deceased`, `proband`, `affected`, `condition`, `generation`, `tone` |
| `sci.Union` | `status`, `year` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/sci-genogram.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/sci`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"sci.genogram"` is a clinical family genogram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sci` (or loaded on demand via `loadDiagramPack('sci.genogram')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/sci-genogram.json`](../../examples/types/sci-genogram.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Person | `sci.Person`; props `sex`, `age`, `deceased`, `proband`, `affected`, `condition`, `generation`, `tone` | square (male), circle (female), or diamond (unknown) with quadrant fills, deceased strike, and proband arrow |
| Pregnancy | `sci.Pregnancy`; props `generation`, `proband`, `tone` | triangular pregnancy symbol |
| Comment | `uml.Comment` | comment note attached via comment link |
| Marriage / Partnership | `sci.Union`; props `status`, `year` | horizontal union bar with divorce or separation slashes |
| Parent-child | `sci.ParentChild`; props `adopted` | orthogonal pedigree drop connector from union bar to offspring |
| Comment link | `uml.CommentLink` | dashed connector styled for comment link |

Rules (`src/packs/sci.js`): `geno-sex` (person sex must be `M`, `F`, `U`, or `P`); `geno-age` (age must be a non-negative finite number).

**Layout & flow:** Deterministic generational pedigree layout honoring `direction`, `grid` snapping, and `view.layout` pins.

### Left out

Complex consanguineous multi-loop crossings and external HL7 FHIR pedigree extensions outside the listed element/line types are left out or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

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
