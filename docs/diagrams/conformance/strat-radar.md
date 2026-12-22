# Conformance: the radar / spider chart

Release 2026.12.8 (v3 modular pack `@cyberskill/umlimator/strategy`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"strat.radar"` is a radar / spider chart. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/strategy` (or loaded on demand via `loadDiagramPack('strat.radar')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/strat-radar.json`](../../../examples/types/strat-radar.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Axis | `strat.Axis`; props `max` | drawn as radar / spider chart axis shape with `var(--um-*)` skin tokens |
| Series | `strat.Series`; props `tone` | drawn as radar / spider chart series shape with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | drawn as radar / spider chart comment shape with `var(--um-*)` skin tokens |
| Compare | `strat.Compare` | routed connector styled for compare |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/strategy.js`): `radar-axes` (a radar chart needs at least 3 axes to form a polygon); `radar-values` (series values must be finite numbers within [0, max]).

**Layout & flow:** Deterministic specialized pack geometry honoring `direction` and `grid` snapping. An axis label is placed on its axis, and a series' card in the legend column in its order. The view holds no pins: a drag on the canvas is put back, Alt + an arrow moves nothing, and a pin in `view.layout` is not read.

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
