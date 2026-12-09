---
title: "Context window & token budget"
description: "Proportional context window token allocation bars with ceiling capacity markers: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Context window &amp; token budget

<p class="ex-lead">Proportional context window token allocation bars with ceiling capacity markers. A 128k context window budget breaking down System Prompt, Tool Schemas, RAG Citations, Chat History, Output Reserve and Headroom against the window ceiling. The page below opens on it, <a href="/umlimator/examples/types/ai-context-budget.html#view=context-budget" target="_self">128k context window token allocation</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/ai-context-budget.html" title="Context window &amp; token budget, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/ai-context-budget.html" target="_self">Open full screen<span class="visually-hidden"> (Context token budget)</span></a><a href="/umlimator/examples/types/ai-context-budget.pdf" target="_self">PDF<span class="visually-hidden"> (Context token budget)</span></a><a href="/umlimator/examples/types/ai-context-budget.json" target="_self">Model<span class="visually-hidden"> (Context token budget)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Proportional category slices sized by token count and percentage</li>
<li>Ceiling capacity line comparing total allocated tokens to 128k limit</li>
<li>Before/after compare motion controls showing prompt budget shifts</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'ai.context-budget'`.

| Type | Values |
|---|---|
| `AiBudgetElementType` | `ai.BudgetSegment` |
| `AiBudgetCategory` | `system`, `rag`, `tools`, `history`, `output`, `free` |
| `AiBudgetProps` | `category`, `tokens`, `beforeTokens`; view `props.limit` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/ai-context-budget.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/ai`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ai.context-budget"` is a proportional token budget allocation diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/ai` (or loaded on demand via `loadDiagramPack('ai.context-budget')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/ai-context-budget.json`](../../examples/types/ai-context-budget.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Token Allocation Slice | `ai.BudgetSegment`; props `category` (`system`, `rag`, `tools`, `history`, `output`, `free`), `tokens`, `beforeTokens` | proportional segmented bar slices with top accent rail, token count, and percentage label |
| Window Ceiling | `view.props.limit` / `view.props.maxTokens` | dashed ceiling marker line with total vs capacity readout |

Rules (`src/packs/ai.js`): `budget-tokens` (budget segment token counts must be non-negative finite numbers); `budget-overflow` (allocated tokens should not exceed context window capacity).

**Layout & flow:** Proportional stacked linear layout honoring `direction` (`right` horizontal or `down` vertical), `grid` snapping, and `view.layout` pin ordering, with `compare` before/after morph controls.

### Left out

Per-token BPE subword splits are not rendered. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn node carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all editorial skins.

### Tests

`tests/phase4-m1.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
