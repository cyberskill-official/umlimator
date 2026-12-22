---
title: "Causal loop / flywheel diagram"
description: "System-dynamics causal loops and growth flywheels with polarity and delays: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Causal loop / flywheel diagram

<p class="ex-lead">System-dynamics causal loops and growth flywheels with polarity and delays. A growth and capacity causal loop connecting Traffic, Signups, Support Load, Retention and Referrals with reinforcing (+) and balancing (-) arcs and a delay mark. The page below opens on it, <a href="/examples/types/strat-causal-loop.html#view=causal-loop" target="_self">Growth &amp; capacity causal loop</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/examples/types/strat-causal-loop.html" title="Causal loop / flywheel diagram, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/examples/types/strat-causal-loop.html" target="_self">Open full screen<span class="visually-hidden"> (Causal loop)</span></a><a href="/examples/types/strat-causal-loop.pdf" target="_self">PDF<span class="visually-hidden"> (Causal loop)</span></a><a href="/examples/types/strat-causal-loop.json" target="_self">Model<span class="visually-hidden"> (Causal loop)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Orbital causal loop layout with unboxed variable labels</li>
<li>Reinforcing (+) and balancing (-) curved feedback arcs with polarity badges</li>
<li>Delay (||) marker on delayed signup-to-retention feedback and center loop badge</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'strat.causal-loop'`.

| Type | Values |
|---|---|
| `StratCausalLoopElementType` | `strat.Variable`, `strat.Stage`, `strat.Node`, `uml.Comment` |
| `StratCausalLoopLineType` | `strat.Reinforce`, `strat.Balance`, `uml.CommentLink` |
| `strat.Variable` | `tone`, `weight` |
| `strat.Reinforce` | `polarity`, `delay` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/strat-causal-loop.md -->

Release 2026.12.8 (v3 modular pack `@cyberskill/umlimator/strategy`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"strat.causal-loop"` is a causal loop / flywheel diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/strategy` (or loaded on demand via `loadDiagramPack('strat.causal-loop')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. (The legacy unified id `"strat.loop-venn-pyramid"` remains supported as a backward-compatible alias.) The example is [`examples/types/strat-causal-loop.json`](../../examples/types/strat-causal-loop.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Variable / Stage | `strat.Variable`, `strat.Stage`, `strat.Node`; props `tone`, `weight` | unboxed variable label with crisp node marker using `var(--um-*)` skin tokens |
| Reinforce / Balance | `strat.Reinforce`, `strat.Balance`; props `polarity`, `delay` | curved tangent feedback arcs with `+`/`-` polarity badges, optional `||` delay ticks, and center `↻ R` / `↺ B` loop indicator |
| Comment | `uml.Comment`, `uml.CommentLink` | folded-corner note and dashed connector |

Rules (`src/packs/strategy.js`): `lvp-mode` (mode must be one of loop, venn, pyramid or funnel); `lvp-items` (diagram should contain at least 2 elements).

**Layout & flow:** Deterministic orbital/flywheel geometry honoring `direction` and `grid` snapping. A variable is placed by its order around the loop. The view holds no pins: a drag on the canvas is put back, Alt + an arrow moves nothing, and a pin in `view.layout` is not read.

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
