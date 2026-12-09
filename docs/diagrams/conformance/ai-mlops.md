# Conformance: the MLOps training & deployment pipeline

Release 2026.12.2 (v3 modular pack `@cyberskill/umlimator/ai`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ai.mlops"` is an MLOps training, evaluation, and deployment pipeline diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/ai` (or loaded on demand via `loadDiagramPack('ai.mlops')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/ai-mlops.json`](../../../examples/types/ai-mlops.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Data & Registry | `ai.FeatureStore`, `ai.Dataset`, `ai.Registry`, `ai.StageGroup`; props `cadence`, `version` | cylinder stores and open-store model registry cards |
| Training, Gates & Serving | `ai.TrainStage`, `ai.EvalStage`, `ai.ModelGate`, `ai.ServingEndpoint`, `ai.Monitor`; props `metric`, `threshold`, `slo` | chevron pipeline stages, diamond promotion gate, chamfered serving endpoint, and monitor frame |
| Transitions | `ai.PipelineEdge`, `ai.Promote`, `ai.DriftFeedback` | forward promotion arrows and dashed drift-triggered retrain loop |

Rules (`src/packs/ai.js`): `mlops-metric` (stage threshold or metric score must be finite); `mlops-promote` (deployment pipeline should avoid negative promotion thresholds).

**Layout & flow:** Deterministic layered pipeline honoring `direction`, `grid` snapping, and `view.layout` pins, with `timeline-sweep` progression motion.

## Left out

Raw hyperparameter grid search tables and container logs are left out. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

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
