---
title: "Karnaugh map (K-map)"
description: "Gray-coded 2/3/4-variable Karnaugh map grids with dashed prime implicant loops: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Karnaugh map (K-map)

<p class="ex-lead">Gray-coded 2/3/4-variable Karnaugh map grids with dashed prime implicant loops. A 3-variable Gray-coded truth table highlighting minterms 1, 3, 5, 7 and prime implicant loop F = C. The page below opens on it, <a href="/umlimator/examples/types/cs-kmap.html#view=kmap" target="_self">3-var Gray-coded K-map</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/cs-kmap.html" title="Karnaugh map (K-map), live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/cs-kmap.html" target="_self">Open full screen<span class="visually-hidden"> (Karnaugh map)</span></a><a href="/umlimator/examples/types/cs-kmap.pdf" target="_self">PDF<span class="visually-hidden"> (Karnaugh map)</span></a><a href="/umlimator/examples/types/cs-kmap.json" target="_self">Model<span class="visually-hidden"> (Karnaugh map)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Gray-coded column headers (00, 01, 11, 10) and variable diagonal</li>
<li>Truth cells labeled with minterm indices and 0/1/X values</li>
<li>Dashed prime implicant loop enclosing covered minterms</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'cs.kmap'`.

| Type | Values |
|---|---|
| `CsKmapElementType` | `cs.Cell`, `cs.Implicant`, `uml.Comment` |
| `CsKmapLineType` | `cs.Covers`, `uml.CommentLink` |
| `cs.Cell` | `row`, `col`, `minterm`, `value` |
| `cs.Implicant` | `cells` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/cs-kmap.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/cs`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"cs.kmap"` is a Gray-coded Karnaugh map diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/cs` (or loaded on demand via `loadDiagramPack('cs.kmap')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/cs-kmap.json`](../../examples/types/cs-kmap.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Cell & implicant | `cs.Cell`, `cs.Implicant` | Gray-coded (`00, 01, 11, 10`) grid cells with minterm tags and dashed implicant loops with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | comment card with `var(--um-*)` skin tokens |
| Coverage link | `cs.Covers` | dashed implicant association link |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/cs.js`): `kmap-value` (K-map cell value must be `0`, `1`, or `X`).

**Layout & flow:** Deterministic Gray-code grid geometry honoring `direction`, `grid` snapping, and `stableFrom` pins.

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
