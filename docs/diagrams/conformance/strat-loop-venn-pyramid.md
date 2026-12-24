# Conformance: the loop / venn / pyramid diagram

Release 2026.12.9 (v3 modular pack `@cyberskill/umlimator/strategy`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"strat.loop-venn-pyramid"` is a backward-compatible alias that dispatches by `view.mode` (`loop`, `venn`, `pyramid`, or `funnel`) to the four explicit types: [`strat.causal-loop`](./strat-causal-loop.md), [`strat.venn`](./strat-venn.md), [`strat.pyramid`](./strat-pyramid.md), and [`strat.funnel`](./strat-funnel.md). It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/strategy` (or loaded on demand via `loadDiagramPack('strat.loop-venn-pyramid')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The compatibility example is [`examples/types/strat-loop-venn-pyramid.json`](../../../examples/types/strat-loop-venn-pyramid.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Node | `strat.Node`; props `tone`, `weight` | drawn as loop / venn / pyramid diagram node shape with `var(--um-*)` skin tokens |
| Stage | `strat.Stage` | drawn as loop / venn / pyramid diagram stage shape with `var(--um-*)` skin tokens |
| Set | `strat.Set` | drawn as loop / venn / pyramid diagram set shape with `var(--um-*)` skin tokens |
| Tier | `strat.Tier` | drawn as loop / venn / pyramid diagram tier shape with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | drawn as loop / venn / pyramid diagram comment shape with `var(--um-*)` skin tokens |
| Reinforce | `strat.Reinforce` | routed connector styled for reinforce |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/strategy.js`): `lvp-mode` (mode must be one of loop, venn, pyramid or funnel); `lvp-items` (diagram should contain at least 2 elements).

**Layout & flow:** Deterministic specialized pack geometry honoring `direction` and `grid` snapping. An item is placed by its order, in the mode the view names. The view holds no pins: a drag on the canvas is put back, Alt + an arrow moves nothing, and a pin in `view.layout` is not read.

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
