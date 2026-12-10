# Conformance: the multi-agent orchestration graph

Release 2026.12.3 (v3 modular pack `@cyberskill/umlimator/ai`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ai.agent-graph"` is a multi-agent orchestration graph. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/ai` (or loaded on demand via `loadDiagramPack('ai.agent-graph')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/ai-agent-graph.json`](../../../examples/types/ai-agent-graph.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Orchestrator & Agents | `ai.Supervisor`, `ai.Agent`, `ai.Router`, `ai.Crew`; props `role`, `model`, `scope` | chamfered supervisor ring, stadium sub-agent cards with `ai.agent` glyph, octagon routers, and dashed crew containers |
| Tools, Memory & Guardrails | `ai.Tool`, `ai.Memory`, `ai.Guardrail` | elongated hex tools, cylinder memory stores, and wavy-boundary guardrail shields |
| Delegation & Checks | `ai.Delegate`, `ai.ToolCall`, `ai.MemoryRead`, `ai.GuardCheck`, `ai.Handoff` | solid and dashed directional edges with role/action labels |

Rules (`src/packs/ai.js`): `agent-self-loop` (agents should not delegate directly to themselves); `agent-guardrail` (guardrails should link to at least one supervised agent or tool).

**Layout & flow:** Deterministic layered orchestration layout honoring `direction`, `grid` snapping, and `view.layout` pins, with interactive `trace` motion controls and delegation tour story.

## Left out

Runtime agent prompt templates and streaming token callbacks are outside the structural model. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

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
