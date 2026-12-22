# Conformance: the polar / radial lollipop chart

Release 2026.12.9 (v3 modular pack `@cyberskill/umlimator/strategy`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"strat.polar"` is a polar / radial lollipop chart. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/strategy` (or loaded on demand via `loadDiagramPack('strat.polar')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/strat-polar.json`](../../../examples/types/strat-polar.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Spoke | `strat.Spoke`; props `value`, `angle` | drawn as polar / radial lollipop chart spoke shape with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | drawn as polar / radial lollipop chart comment shape with `var(--um-*)` skin tokens |
| Relation | `strat.Relation` | routed connector styled for relation |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/strategy.js`): `polar-value` (polar spoke values must be finite non-negative numbers).

**Layout & flow:** Deterministic specialized pack geometry honoring `direction` and `grid` snapping. A sector is placed by its order and drawn to its value. The view holds no pins: a drag on the canvas is put back, Alt + an arrow moves nothing, and a pin in `view.layout` is not read.

## Left out

External non-standard vendor extensions outside the listed element/line types are left as plain cards or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

## Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

## Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

## Tests

`tests/packs-1.test.mjs`, `tests/packs-2.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
