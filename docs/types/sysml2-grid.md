---
title: "SysML v2 grid / matrix view"
description: "Row-by-column traceability matrix displaying satisfy, verify and allocate relationship glyphs: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# SysML v2 grid / matrix view

<p class="ex-lead">Row-by-column traceability matrix displaying satisfy, verify and allocate relationship glyphs. A powertrain traceability matrix mapping Stopping Distance, Thermal Ceiling and Regen Torque against BrakeController, CoolingLoop and TrackHILTest. The page below opens on it, <a href="/examples/types/sysml2-grid.html#view=grid" target="_self">Powertrain Traceability Matrix</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/examples/types/sysml2-grid.html" title="SysML v2 grid / matrix view, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/examples/types/sysml2-grid.html" target="_self">Open full screen<span class="visually-hidden"> (SysML v2 Grid / Matrix View)</span></a><a href="/examples/types/sysml2-grid.pdf" target="_self">PDF<span class="visually-hidden"> (SysML v2 Grid / Matrix View)</span></a><a href="/examples/types/sysml2-grid.json" target="_self">Model<span class="visually-hidden"> (SysML v2 Grid / Matrix View)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Row and column header cards tagged with req, action, part and verif stereotypes</li>
<li>Crisp matrix cells rendering satisfy (check), verify (dot) and allocate (arrow) glyphs</li>
<li>Interactive row/column crosshair focus across mapped requirement pairs</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'sysml2.grid'`.

| Type | Values |
|---|---|
| `Sysml2GridElementType` | `sysml2.RowItem`, `sysml2.ColItem` |
| `Sysml2GridLineType` | `sysml2.Satisfy`, `sysml2.Verify`, `sysml2.Allocate` |
| `sysml2.RowItem` | `kind`, `reqId` |
| `sysml2.ColItem` | `kind` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/sysml2-grid.md -->

Release 2026.12.9 (v3 modular pack `@cyberskill/umlimator/sysml2`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"sysml2.grid"` is a SysML v2 grid / matrix view. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sysml2` (or loaded on demand via `loadDiagramPack('sysml2.grid')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/sysml2-grid.json`](../../examples/types/sysml2-grid.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Row item | `sysml2.RowItem`; props `kind`, `reqId` | row header card with kind stereotype and optional requirement ID |
| Column item | `sysml2.ColItem`; props `kind` | column header card with target element stereotype |
| Satisfy | `sysml2.Satisfy` | matrix cell badge with `✓` (`satisfy`) |
| Verify | `sysml2.Verify` | matrix cell badge with `●` (`verify`) |
| Allocate | `sysml2.Allocate` | matrix cell badge with `→` (`alloc`) |

Rules (`src/packs/sysml2.js`): `grid-rel-type` (matrix relationship should use `sysml2.Satisfy`, `sysml2.Verify`, or `sysml2.Allocate`).

**Layout & flow:** Deterministic row-by-column traceability matrix honoring `direction` (transposing when `'down'`) and `grid` snapping. The view holds no pins: a drag on the canvas is put back, Alt + an arrow moves nothing, and a pin in `view.layout` is not read.

### Left out

Routed connector lines are suppressed in favor of crisp matrix cells (`untypedLine: null`). Styling uses `var(--um-*)` CSS custom properties exclusively.

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and matrix cells | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn header node carries an `aria-label` and participates in keyboard navigation, crosshair inspection, and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

### Tests

`tests/phase4-m2.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
