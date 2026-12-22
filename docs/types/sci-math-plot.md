---
title: "Mathematical plot & vector field"
description: "Cartesian mathematical plots with analytical curves, shaded integrals and vector fields: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Mathematical plot &amp; vector field

<p class="ex-lead">Cartesian mathematical plots with analytical curves, shaded integrals and vector fields. A Cartesian coordinate plot overlaying f(x) = 1.6 sin(x) with a shaded integral, g(x) = 1.2 exp(-x^2), a rotational vector field and marked root/extremum points. The page below opens on it, <a href="/examples/types/sci-math-plot.html#view=math-plot" target="_self">Analytical curves &amp; vector field</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/examples/types/sci-math-plot.html" title="Mathematical plot &amp; vector field, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/examples/types/sci-math-plot.html" target="_self">Open full screen<span class="visually-hidden"> (Math plot)</span></a><a href="/examples/types/sci-math-plot.pdf" target="_self">PDF<span class="visually-hidden"> (Math plot)</span></a><a href="/examples/types/sci-math-plot.json" target="_self">Model<span class="visually-hidden"> (Math plot)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Cartesian X/Y axes with gridlines and numeric domain tick marks</li>
<li>Analytical f(x) and g(x) curves with shaded definite integral region</li>
<li>Rotational vector field arrows and marked root/extremum PlotPoint nodes</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'sci.math-plot'`.

| Type | Values |
|---|---|
| `SciMathPlotElementType` | `sci.FunctionCurve`, `sci.PlotPoint`, `sci.VectorField`, `uml.Comment` |
| `SciMathPlotLineType` | `sci.Tangent`, `uml.CommentLink` |
| `sci.FunctionCurve` | `fn`, `amp`, `freq`, `shift`, `shadeIntegral`, `tone` |
| `sci.PlotPoint` | `x`, `y`, `kind`, `tone` |
| `sci.VectorField` | `field`, `tone` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/sci-math-plot.md -->

Release 2026.12.8 (v3 modular pack `@cyberskill/umlimator/sci`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"sci.math-plot"` is a mathematical coordinate plot and vector field. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sci` (or loaded on demand via `loadDiagramPack('sci.math-plot')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/sci-math-plot.json`](../../examples/types/sci-math-plot.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Function f(x) | `sci.FunctionCurve`; props `fn`, `amp`, `freq`, `shift`, `shadeIntegral`, `tone` | sampled analytical curve with optional shaded integral region and legend pill |
| Root / Extremum | `sci.PlotPoint`; props `x`, `y`, `kind`, `tone` | coordinate marker at `(x, y)` with asymptote or extremum accent |
| Vector field | `sci.VectorField`; props `field`, `tone` | directional quiver arrow grid across the Cartesian domain |
| Comment | `uml.Comment` | comment note attached via comment link |
| Tangent / Secant | `sci.Tangent` | dashed tangent or secant connector |
| Comment link | `uml.CommentLink` | dashed connector styled for comment link |

Rules (`src/packs/sci.js`): `plot-domain` (domain `[min, max]` must have finite `min < max`); `plot-coord` (plot point coordinates `(x, y)` must be finite numbers).

**Layout & flow:** Deterministic Cartesian coordinate mapping with tick marks, gridlines, legend strip, and `grid` snapping. A point is drawn at its x and y values, and a function's card in the legend in its order. The view holds no pins: a drag on the canvas is put back, Alt + an arrow moves nothing, and a pin in `view.layout` is not read.

### Left out

Arbitrary symbolic CAS expression parsing and 3D surface plots outside the listed analytical functions and vector fields are left out or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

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
