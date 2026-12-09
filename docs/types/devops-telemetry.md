---
title: "Observability & golden signals"
description: "Observability telemetry collectors, sparkline metrics, SLO thresholds and paging: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Observability &amp; golden signals

<p class="ex-lead">Observability telemetry collectors, sparkline metrics, SLO thresholds and paging. Checkout API emitting OpenTelemetry signals through OTel Collector into P99 Latency sparklines, a Burn-Rate Alert rule and On-Call SRE pager. The page below opens on it, <a href="/umlimator/examples/types/devops-telemetry.html#view=otel-slo" target="_self">Golden signals &amp; SLO alerting</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/devops-telemetry.html" title="Observability &amp; golden signals, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/devops-telemetry.html" target="_self">Open full screen<span class="visually-hidden"> (Golden signals)</span></a><a href="/umlimator/examples/types/devops-telemetry.pdf" target="_self">PDF<span class="visually-hidden"> (Golden signals)</span></a><a href="/umlimator/examples/types/devops-telemetry.json" target="_self">Model<span class="visually-hidden"> (Golden signals)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Inline sparkline charts with dashed SLO threshold rules inside metric cards</li>
<li>End-to-end telemetry flow from Service through Collector to AlertRule and Pager</li>
<li>Interactive Fault simulation highlighting threshold breach and paging</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'devops.telemetry'`.

| Type | Values |
|---|---|
| `TelemetryElementType` | `tel.Service`, `tel.Collector`, `tel.Metrics`, `tel.Logs`, `tel.Traces`, `tel.AlertRule`, `tel.Pager` |
| `TelemetryLineType` | `tel.Emits`, `tel.Collects`, `tel.Evaluates`, `tel.Triggers` |
| `TelemetryProps` | `series`, `slo`, `threshold`, `latencyMs`, `errorRate`, `status` (`ok`, `warn`, `firing`) |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/devops-telemetry.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/devops`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"devops.telemetry"` is an observability & golden signals telemetry diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/devops` (or loaded on demand via `loadDiagramPack('devops.telemetry')`); `lib/umlimator.js` draws it as plain cards with a warning. The example is [`examples/types/devops-telemetry.json`](../../examples/types/devops-telemetry.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Service | `tel.Service`; props `slo`, `latencyMs`, `errorRate` | chamfer service card with SLO pill |
| Collector / Metrics / Logs / Traces | `tel.Collector`, `tel.Metrics`, `tel.Logs`, `tel.Traces`; props `series`, `slo`, `status` | telemetry cards embedding inline `sparkPath` sparklines and dashed SLO threshold lines |
| Alert Rule / Pager | `tel.AlertRule`, `tel.Pager`; props `threshold`, `status` | sparkline alert card and shield pager sink |
| Connectors | `tel.Emits`, `tel.Collects`, `tel.Evaluates`, `tel.Triggers` | telemetry emission and alert trigger connectors |

Rules (`src/packs/devops.js`): `tel-slo-threshold` (alert rules specify a numeric threshold or SLO target).

**Layout & flow:** Supports `arrange: "flow"` via `flowRole`/`zoneOf`, `direction`, `grid` snapping, and `view.layout` pins.

### Left out

Elements outside the telemetry subset fall back to plain `Service` cards; styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation, `describe()`, interactive `fault` spike simulation, and `topology-pulse` motion stories. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

### Tests

`tests/phase4-m3.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
