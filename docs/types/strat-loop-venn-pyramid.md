---
title: "Loop / Venn / Pyramid diagram (Compatibility Alias)"
description: "Compatibility alias page for strat.loop-venn-pyramid, split into strat.causal-loop, strat.venn, strat.pyramid, and strat.funnel."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Loop / Venn / Pyramid diagram (Compatibility Alias)

`strat.loop-venn-pyramid` is preserved as a 100% backward-compatible runtime alias dispatching by `view.mode` (`loop`, `venn`, `pyramid`, or `funnel`). New models should prefer the four explicit diagram types:

- [Causal loop (`strat.causal-loop`)](./strat-causal-loop.md): system-dynamics causal loops and growth flywheels
- [Venn diagram (`strat.venn`)](./strat-venn.md): overlapping translucent set circles
- [Pyramid diagram (`strat.pyramid`)](./strat-pyramid.md): stacked hierarchy and maturity pyramids
- [Conversion funnel (`strat.funnel`)](./strat-funnel.md): inverted conversion funnels with drop-off rates

<div class="ex-frame"><iframe src="/examples/types/strat-loop-venn-pyramid.html" title="Loop / Venn / Pyramid diagram, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/examples/types/strat-loop-venn-pyramid.html" target="_self">Open full screen<span class="visually-hidden"> (Loop / Venn / Pyramid)</span></a><a href="/examples/types/strat-loop-venn-pyramid.pdf" target="_self">PDF<span class="visually-hidden"> (Loop / Venn / Pyramid)</span></a><a href="/examples/types/strat-loop-venn-pyramid.json" target="_self">Model<span class="visually-hidden"> (Loop / Venn / Pyramid)</span></a></div>

## How to write it {#model}

`diagram: 'strat.loop-venn-pyramid'` *(backward-compatible alias dispatching by `view.mode`: `'loop'`, `'venn'`, `'pyramid'`, or `'funnel'`)*.

| Type | Values |
|---|---|
| `StratLoopVennPyramidElementType` | `strat.Node`, `strat.Stage`, `strat.Set`, `strat.Tier`, `uml.Comment` |
| `StratLoopVennPyramidLineType` | `strat.Reinforce`, `uml.CommentLink` |
| `strat.Node` | `tone`, `weight` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/strat-loop-venn-pyramid.md -->

Release 2026.12.9 (v3 modular pack `@cyberskill/umlimator/strategy`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"strat.loop-venn-pyramid"` is a backward-compatible alias that dispatches by `view.mode` (`loop`, `venn`, `pyramid`, or `funnel`) to the four explicit types: [`strat.causal-loop`](./strat-causal-loop.md#conformance), [`strat.venn`](./strat-venn.md#conformance), [`strat.pyramid`](./strat-pyramid.md#conformance), and [`strat.funnel`](./strat-funnel.md#conformance). It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/strategy` (or loaded on demand via `loadDiagramPack('strat.loop-venn-pyramid')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The compatibility example is [`examples/types/strat-loop-venn-pyramid.json`](../../examples/types/strat-loop-venn-pyramid.json).

### The subset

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

### Left out

External non-standard vendor extensions outside the listed element/line types are left as plain cards or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

### Tests

`tests/packs-1.test.mjs`, `tests/packs-2.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
