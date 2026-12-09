# Conformance: the RAG & vector retrieval pipeline

Release 2026.12.2 (v3 modular pack `@cyberskill/umlimator/ai`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ai.rag-pipeline"` is a retrieval-augmented generation pipeline diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/ai` (or loaded on demand via `loadDiagramPack('ai.rag-pipeline')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/ai-rag-pipeline.json`](../../../examples/types/ai-rag-pipeline.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Ingestion & Indexing | `ai.Source`, `ai.Chunker`, `ai.Embedder`, `ai.VectorDB`, `ai.Cache`; props `chunkSize`, `dim`, `topK`, `metric` | folded document sources, chevron chunker/embedder stages, cylinder vector store with `ai.vector` glyph |
| Reranking & Generation | `ai.Reranker`, `ai.LLM`, `ai.PipelineStage`; props `model`, `topK` | octagon cross-encoder reranker, stadium generator card, and stage containers |
| Pipeline Flows | `ai.Ingest`, `ai.Embed`, `ai.Retrieve`, `ai.Rerank`, `ai.Prompt`, `ai.Flow` | directional pipeline edges with chunk/top-k labels |

Rules (`src/packs/ai.js`): `rag-dim` (embedding dimensions, `chunkSize`, and `topK` must be positive integers); `rag-index` (vector store should connect to an upstream embedder or downstream retriever).

**Layout & flow:** Deterministic left-to-right or top-down pipeline layout honoring `direction`, `grid` snapping, and `view.layout` pins, with interactive `trace` motion controls.

## Left out

Raw embedding float arrays and chunk payloads are omitted from diagram geometry. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

## Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

## Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all editorial skins.

## Tests

`tests/phase4-m1.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
