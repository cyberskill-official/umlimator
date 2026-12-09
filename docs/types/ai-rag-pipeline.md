---
title: "RAG & vector retrieval pipeline"
description: "Retrieval-augmented generation pipelines from document ingestion and chunking to vector search and reranking: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# RAG &amp; vector retrieval pipeline

<p class="ex-lead">Retrieval-augmented generation pipelines from document ingestion and chunking to vector search and reranking. An enterprise RAG pipeline connecting Confluence &amp; PDFs through Semantic Chunker, Dense Embedder, Vector Index (HNSW) and Cross-Encoder Reranker to Grounded Synthesizer. The page below opens on it, <a href="/umlimator/examples/types/ai-rag-pipeline.html#view=rag-pipeline" target="_self">Enterprise RAG &amp; hybrid reranking</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/ai-rag-pipeline.html" title="RAG &amp; vector retrieval pipeline, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/ai-rag-pipeline.html" target="_self">Open full screen<span class="visually-hidden"> (RAG pipeline)</span></a><a href="/umlimator/examples/types/ai-rag-pipeline.pdf" target="_self">PDF<span class="visually-hidden"> (RAG pipeline)</span></a><a href="/umlimator/examples/types/ai-rag-pipeline.json" target="_self">Model<span class="visually-hidden"> (RAG pipeline)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Folded document Source, chevron Chunker and Dense Embedder stages</li>
<li>Cylinder Vector Index with top-k and cosine metric tags</li>
<li>Cross-encoder Reranker and stadium LLM generator with trace flow</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'ai.rag-pipeline'`.

| Type | Values |
|---|---|
| `AiRagElementType` | `ai.Source`, `ai.Chunker`, `ai.Embedder`, `ai.VectorDB`, `ai.Reranker`, `ai.LLM`, `ai.Cache`, `ai.PipelineStage` |
| `AiRagLineType` | `ai.Ingest`, `ai.Embed`, `ai.Retrieve`, `ai.Rerank`, `ai.Prompt`, `ai.Flow` |
| `AiRagProps` | `dim`, `topK`, `chunkSize`, `model`, `metric`, `index`, `format` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/ai-rag-pipeline.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/ai`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ai.rag-pipeline"` is a retrieval-augmented generation pipeline diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/ai` (or loaded on demand via `loadDiagramPack('ai.rag-pipeline')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/ai-rag-pipeline.json`](../../examples/types/ai-rag-pipeline.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Ingestion & Indexing | `ai.Source`, `ai.Chunker`, `ai.Embedder`, `ai.VectorDB`, `ai.Cache`; props `chunkSize`, `dim`, `topK`, `metric` | folded document sources, chevron chunker/embedder stages, cylinder vector store with `ai.vector` glyph |
| Reranking & Generation | `ai.Reranker`, `ai.LLM`, `ai.PipelineStage`; props `model`, `topK` | octagon cross-encoder reranker, stadium generator card, and stage containers |
| Pipeline Flows | `ai.Ingest`, `ai.Embed`, `ai.Retrieve`, `ai.Rerank`, `ai.Prompt`, `ai.Flow` | directional pipeline edges with chunk/top-k labels |

Rules (`src/packs/ai.js`): `rag-dim` (embedding dimensions, `chunkSize`, and `topK` must be positive integers); `rag-index` (vector store should connect to an upstream embedder or downstream retriever).

**Layout & flow:** Deterministic left-to-right or top-down pipeline layout honoring `direction`, `grid` snapping, and `view.layout` pins, with interactive `trace` motion controls.

### Left out

Raw embedding float arrays and chunk payloads are omitted from diagram geometry. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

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
