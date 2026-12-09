---
title: "LLM evaluation benchmark matrix"
description: "Models by benchmarks evaluation matrices with confidence whiskers and top-score markers: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# LLM evaluation benchmark matrix

<p class="ex-lead">Models by benchmarks evaluation matrices with confidence whiskers and top-score markers. A frontier LLM benchmark matrix comparing Model Alpha and Model Beta across SWE-bench, GPQA Diamond and MATH-500 with 95% confidence whiskers and best-in-column stars. The page below opens on it, <a href="/umlimator/examples/types/ai-eval-chart.html#view=eval-chart" target="_self">Frontier LLM benchmark evaluation matrix</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/ai-eval-chart.html" title="LLM evaluation benchmark matrix, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/ai-eval-chart.html" target="_self">Open full screen<span class="visually-hidden"> (LLM eval matrix)</span></a><a href="/umlimator/examples/types/ai-eval-chart.pdf" target="_self">PDF<span class="visually-hidden"> (LLM eval matrix)</span></a><a href="/umlimator/examples/types/ai-eval-chart.json" target="_self">Model<span class="visually-hidden"> (LLM eval matrix)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Models by benchmarks grid with proportional score bars and pass@1 tags</li>
<li>Inline 95% confidence interval whiskers across score bars</li>
<li>Star badges highlighting the leading model on each benchmark</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'ai.eval-chart'`.

| Type | Values |
|---|---|
| `AiEvalElementType` | `ai.EvalScore`, `ai.EvalModel`, `ai.EvalBenchmark` |
| `AiEvalProps` | `model`, `benchmark`, `score`, `ciLow`, `ciHigh`, `passAtK` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/ai-eval-chart.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/ai`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ai.eval-chart"` is an LLM evaluation benchmark matrix. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/ai` (or loaded on demand via `loadDiagramPack('ai.eval-chart')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/ai-eval-chart.json`](../../examples/types/ai-eval-chart.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Evaluation Cell | `ai.EvalScore`, `ai.EvalModel`, `ai.EvalBenchmark`; props `model`, `benchmark`, `score`, `ciLow`, `ciHigh`, `passAtK` | matrix cell card with proportional score bar, 95% confidence whisker, best-in-benchmark star badge, and pass@k label |

Rules (`src/packs/ai.js`): `eval-score-range` (evaluation score must be a finite number with `ciLow <= score <= ciHigh`).

**Layout & flow:** Deterministic Models x Benchmarks grid honoring `direction`, `grid` snapping, and `view.layout` pins, with `compare` data-morph animation.

### Left out

Per-prompt evaluation transcripts and confusion matrices are outside the summary chart. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn cell carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all editorial skins.

### Tests

`tests/phase4-m1.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
