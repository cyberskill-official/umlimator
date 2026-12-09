---
title: "MLOps training & deployment pipeline"
description: "Continuous training, model evaluation gates, registry promotion and drift monitoring loops: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# MLOps training &amp; deployment pipeline

<p class="ex-lead">Continuous training, model evaluation gates, registry promotion and drift monitoring loops. A continuous training and serving pipeline from Online Feature Store through Distributed Fine-Tune, Offline Benchmark, Safety &amp; Quality Gate, Model Registry and vLLM Inference Cluster with drift feedback. The page below opens on it, <a href="/umlimator/examples/types/ai-mlops.html#view=mlops" target="_self">Continuous training &amp; MLOps serving</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/ai-mlops.html" title="MLOps training &amp; deployment pipeline, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/ai-mlops.html" target="_self">Open full screen<span class="visually-hidden"> (MLOps pipeline)</span></a><a href="/umlimator/examples/types/ai-mlops.pdf" target="_self">PDF<span class="visually-hidden"> (MLOps pipeline)</span></a><a href="/umlimator/examples/types/ai-mlops.json" target="_self">Model<span class="visually-hidden"> (MLOps pipeline)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Feature store cylinder, chevron train/eval stages and diamond promotion gate</li>
<li>Model registry and chamfered vLLM Inference Cluster with SLO tags</li>
<li>Dashed drift feedback loop from monitor back to fine-tuning</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'ai.mlops'`.

| Type | Values |
|---|---|
| `AiMlopsElementType` | `ai.FeatureStore`, `ai.Dataset`, `ai.TrainStage`, `ai.EvalStage`, `ai.ModelGate`, `ai.Registry`, `ai.ServingEndpoint`, `ai.Monitor`, `ai.StageGroup` |
| `AiMlopsLineType` | `ai.PipelineEdge`, `ai.Promote`, `ai.DriftFeedback` |
| `AiMlopsProps` | `metric`, `threshold`, `version`, `cadence`, `slo` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/ai-mlops.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/ai`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ai.mlops"` is an MLOps training, evaluation, and deployment pipeline diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/ai` (or loaded on demand via `loadDiagramPack('ai.mlops')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/ai-mlops.json`](../../examples/types/ai-mlops.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Data & Registry | `ai.FeatureStore`, `ai.Dataset`, `ai.Registry`, `ai.StageGroup`; props `cadence`, `version` | cylinder stores and open-store model registry cards |
| Training, Gates & Serving | `ai.TrainStage`, `ai.EvalStage`, `ai.ModelGate`, `ai.ServingEndpoint`, `ai.Monitor`; props `metric`, `threshold`, `slo` | chevron pipeline stages, diamond promotion gate, chamfered serving endpoint, and monitor frame |
| Transitions | `ai.PipelineEdge`, `ai.Promote`, `ai.DriftFeedback` | forward promotion arrows and dashed drift-triggered retrain loop |

Rules (`src/packs/ai.js`): `mlops-metric` (stage threshold or metric score must be finite); `mlops-promote` (deployment pipeline should avoid negative promotion thresholds).

**Layout & flow:** Deterministic layered pipeline honoring `direction`, `grid` snapping, and `view.layout` pins, with `timeline-sweep` progression motion.

### Left out

Raw hyperparameter grid search tables and container logs are left out. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all editorial skins.

### Tests

`tests/phase4-m1.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
