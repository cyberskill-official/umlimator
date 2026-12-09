# Conformance: the LLM evaluation benchmark matrix

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/ai`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ai.eval-chart"` is an LLM evaluation benchmark matrix. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/ai` (or loaded on demand via `loadDiagramPack('ai.eval-chart')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/ai-eval-chart.json`](../../../examples/types/ai-eval-chart.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Evaluation Cell | `ai.EvalScore`, `ai.EvalModel`, `ai.EvalBenchmark`; props `model`, `benchmark`, `score`, `ciLow`, `ciHigh`, `passAtK` | matrix cell card with proportional score bar, 95% confidence whisker, best-in-benchmark star badge, and pass@k label |

Rules (`src/packs/ai.js`): `eval-score-range` (evaluation score must be a finite number with `ciLow <= score <= ciHigh`).

**Layout & flow:** Deterministic Models x Benchmarks grid honoring `direction`, `grid` snapping, and `view.layout` pins, with `compare` data-morph animation.

## Left out

Per-prompt evaluation transcripts and confusion matrices are outside the summary chart. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

## Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

## Accessibility

Every drawn cell carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all editorial skins.

## Tests

`tests/phase4-m1.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
