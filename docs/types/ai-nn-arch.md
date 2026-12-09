---
title: "Neural network architecture"
description: "Neural network and transformer architectures with 3D tensor slabs, attention heads and residual skips: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Neural network architecture

<p class="ex-lead">Neural network and transformer architectures with 3D tensor slabs, attention heads and residual skips. A transformer decoder block tracing Token IDs through Token + RoPE Embed, Grouped-Query Attention (32 heads), SwiGLU FFN, RMSNorm and a residual skip connection to LM Logits Head. The page below opens on it, <a href="/umlimator/examples/types/ai-nn-arch.html#view=nn-arch" target="_self">Transformer decoder block forward pass</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/ai-nn-arch.html" title="Neural network architecture, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/ai-nn-arch.html" target="_self">Open full screen<span class="visually-hidden"> (Neural architecture)</span></a><a href="/umlimator/examples/types/ai-nn-arch.pdf" target="_self">PDF<span class="visually-hidden"> (Neural architecture)</span></a><a href="/umlimator/examples/types/ai-nn-arch.json" target="_self">Model<span class="visually-hidden"> (Neural architecture)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>3D isometric tensor slabs displaying [B, L, D] tensor shape badges</li>
<li>Multi-head attention split indicator inside the Transformer Layer block</li>
<li>Dashed residual skip arc bypassing attention and FFN into RMSNorm</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'ai.nn-arch'`.

| Type | Values |
|---|---|
| `AiNnElementType` | `ai.InputTensor`, `ai.Embedding`, `ai.Attention`, `ai.MLP`, `ai.Norm`, `ai.Residual`, `ai.OutputHead`, `ai.Block` |
| `AiNnLineType` | `ai.TensorFlow`, `ai.ResidualSkip`, `ai.HeadSplit` |
| `AiNnProps` | `shape`, `heads`, `params` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/ai-nn-arch.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/ai`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ai.nn-arch"` is a neural network / transformer layer architecture diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/ai` (or loaded on demand via `loadDiagramPack('ai.nn-arch')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/ai-nn-arch.json`](../../examples/types/ai-nn-arch.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Tensor Layers & Blocks | `ai.InputTensor`, `ai.Embedding`, `ai.Attention`, `ai.MLP`, `ai.Norm`, `ai.Residual`, `ai.OutputHead`, `ai.Block`; props `shape`, `heads`, `params` | 3D isometric tensor slabs with `ai.tensor` glyph, attention head split/merge arcs, and `[B,L,D]` shape badge |
| Connections | `ai.TensorFlow`, `ai.ResidualSkip`, `ai.HeadSplit` | solid forward tensor arrows and dashed residual skip curves |

Rules (`src/packs/ai.js`): `nn-heads` (attention heads count must be a positive integer); `nn-cycle` (forward architecture graph must be acyclic).

**Layout & flow:** Deterministic forward-pass layout honoring `direction`, `grid` snapping, and `view.layout` pins, with `sequence-cascade` activation wave motion.

### Left out

Per-parameter weight matrices and autograd backward tapes are not expanded graphically. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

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
