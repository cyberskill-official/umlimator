# Conformance: the mathematical plot and vector field

Release 2026.12.8 (v3 modular pack `@cyberskill/umlimator/sci`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"sci.math-plot"` is a mathematical coordinate plot and vector field. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sci` (or loaded on demand via `loadDiagramPack('sci.math-plot')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/sci-math-plot.json`](../../../examples/types/sci-math-plot.json).

## The subset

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

## Left out

Arbitrary symbolic CAS expression parsing and 3D surface plots outside the listed analytical functions and vector fields are left out or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

## Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

## Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

## Tests

`tests/phase4-m9b.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
