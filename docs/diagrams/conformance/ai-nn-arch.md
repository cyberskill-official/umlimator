# Conformance: the neural network architecture diagram

Release 2026.12.3 (v3 modular pack `@cyberskill/umlimator/ai`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ai.nn-arch"` is a neural network / transformer layer architecture diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/ai` (or loaded on demand via `loadDiagramPack('ai.nn-arch')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/ai-nn-arch.json`](../../../examples/types/ai-nn-arch.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Tensor Layers & Blocks | `ai.InputTensor`, `ai.Embedding`, `ai.Attention`, `ai.MLP`, `ai.Norm`, `ai.Residual`, `ai.OutputHead`, `ai.Block`; props `shape`, `heads`, `params` | 3D isometric tensor slabs with `ai.tensor` glyph, attention head split/merge arcs, and `[B,L,D]` shape badge |
| Connections | `ai.TensorFlow`, `ai.ResidualSkip`, `ai.HeadSplit` | solid forward tensor arrows and dashed residual skip curves |

Rules (`src/packs/ai.js`): `nn-heads` (attention heads count must be a positive integer); `nn-cycle` (forward architecture graph must be acyclic).

**Layout & flow:** Deterministic forward-pass layout honoring `direction`, `grid` snapping, and `view.layout` pins, with `sequence-cascade` activation wave motion.

## Left out

Per-parameter weight matrices and autograd backward tapes are not expanded graphically. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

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
