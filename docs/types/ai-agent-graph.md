---
title: "Multi-agent orchestration graph"
description: "Multi-agent orchestration graphs with supervisors, sub-agents, tools, memory and guardrails: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Multi-agent orchestration graph

<p class="ex-lead">Multi-agent orchestration graphs with supervisors, sub-agents, tools, memory and guardrails. A multi-agent research and code synthesis graph showing Planner Supervisor, PII &amp; Policy Guard, an Execution Crew of Research and Code Agents, Web &amp; Docs Search tool and Episodic Memory. The page below opens on it, <a href="/umlimator/examples/types/ai-agent-graph.html#view=agent-graph" target="_self">Multi-agent research &amp; code synthesis</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/ai-agent-graph.html" title="Multi-agent orchestration graph, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/ai-agent-graph.html" target="_self">Open full screen<span class="visually-hidden"> (Multi-agent graph)</span></a><a href="/umlimator/examples/types/ai-agent-graph.pdf" target="_self">PDF<span class="visually-hidden"> (Multi-agent graph)</span></a><a href="/umlimator/examples/types/ai-agent-graph.json" target="_self">Model<span class="visually-hidden"> (Multi-agent graph)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Chamfered Supervisor ring, stadium Agent cards and Execution Crew container</li>
<li>Elongated hex Tool, cylinder Episodic Memory and wavy-boundary Policy Guardrail</li>
<li>Delegation, tool call, memory read and guard check edges with trace controls</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'ai.agent-graph'`.

| Type | Values |
|---|---|
| `AiAgentElementType` | `ai.Supervisor`, `ai.Agent`, `ai.Tool`, `ai.Memory`, `ai.Guardrail`, `ai.Router`, `ai.Crew` |
| `AiAgentLineType` | `ai.Delegate`, `ai.ToolCall`, `ai.MemoryRead`, `ai.GuardCheck`, `ai.Handoff` |
| `AiAgentProps` | `role`, `model`, `scope`, `mode`, `provider` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/ai-agent-graph.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/ai`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ai.agent-graph"` is a multi-agent orchestration graph. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/ai` (or loaded on demand via `loadDiagramPack('ai.agent-graph')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/ai-agent-graph.json`](../../examples/types/ai-agent-graph.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Orchestrator & Agents | `ai.Supervisor`, `ai.Agent`, `ai.Router`, `ai.Crew`; props `role`, `model`, `scope` | chamfered supervisor ring, stadium sub-agent cards with `ai.agent` glyph, octagon routers, and dashed crew containers |
| Tools, Memory & Guardrails | `ai.Tool`, `ai.Memory`, `ai.Guardrail` | elongated hex tools, cylinder memory stores, and wavy-boundary guardrail shields |
| Delegation & Checks | `ai.Delegate`, `ai.ToolCall`, `ai.MemoryRead`, `ai.GuardCheck`, `ai.Handoff` | solid and dashed directional edges with role/action labels |

Rules (`src/packs/ai.js`): `agent-self-loop` (agents should not delegate directly to themselves); `agent-guardrail` (guardrails should link to at least one supervised agent or tool).

**Layout & flow:** Deterministic layered orchestration layout honoring `direction`, `grid` snapping, and `view.layout` pins, with interactive `trace` motion controls and delegation tour story.

### Left out

Runtime agent prompt templates and streaming token callbacks are outside the structural model. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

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
