---
title: "Gantt schedule & critical path"
description: "Project schedules, progress bars and finish-to-start dependencies: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Gantt schedule &amp; critical path

<p class="ex-lead">Project schedules, progress bars and finish-to-start dependencies. A release engineering Gantt chart with phased tasks, completion percentages, finish-to-start dependencies and a GA milestone. The page below opens on it, <a href="/umlimator/examples/types/ops-gantt.html#view=gantt" target="_self">Release Gantt</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/ops-gantt.html" title="Gantt schedule &amp; critical path, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/ops-gantt.html" target="_self">Open full screen<span class="visually-hidden"> (Gantt)</span></a><a href="/umlimator/examples/types/ops-gantt.pdf" target="_self">PDF<span class="visually-hidden"> (Gantt)</span></a><a href="/umlimator/examples/types/ops-gantt.json" target="_self">Model<span class="visually-hidden"> (Gantt)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Timeline bars positioned by start and duration with progress fill</li>
<li>Diamond milestone marker at day 8</li>
<li>Acyclic FS dependency links driving critical path</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'ops.gantt'`.

| Type | Values |
|---|---|
| `OpsGanttElementType` | `ops.Phase`, `ops.Task`, `ops.Milestone` |
| `OpsGanttLineType` | `ops.Dependency` |
| `ops.Task` | `start`, `duration`, `progress`, `assignee` |
| `ops.Milestone` | `start` |
| `ops.Dependency` | `kind`, `lag` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/ops-gantt.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/ops`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ops.gantt"` is a gantt schedule & critical path. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/ops` (or loaded on demand via `loadDiagramPack('ops.gantt')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/ops-gantt.json`](../../examples/types/ops-gantt.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Phase | `ops.Phase` | drawn as Gantt schedule & critical path phase shape with `var(--um-*)` skin tokens |
| Task | `ops.Task`; props `start`, `duration`, `progress`, `assignee` | drawn as Gantt schedule & critical path task shape with `var(--um-*)` skin tokens |
| Milestone | `ops.Milestone`; props `start` | drawn as Gantt schedule & critical path milestone shape with `var(--um-*)` skin tokens |
| Dependency | `ops.Dependency`; props `kind`, `lag` | routed connector styled for dependency |

Rules (`src/packs/ops.js`): `gantt-cycle` (Gantt dependencies must form an acyclic DAG); `gantt-duration` (task duration must be >= 0).

**Layout & flow:** Deterministic specialized pack geometry honoring `direction`, `grid` snapping, and `stableFrom` pins.

### Left out

External non-standard vendor extensions outside the listed element/line types are left as plain cards or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

### Tests

`tests/packs-1.test.mjs`, `tests/packs-2.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
