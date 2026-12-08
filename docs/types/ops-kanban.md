---
title: "Kanban WIP board"
description: "Kanban boards with columns, WIP limits, priorities and blocked cards: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Kanban WIP board

<p class="ex-lead">Kanban boards with columns, WIP limits, priorities and blocked cards. An engineering sprint Kanban board with WIP-limited columns, story points, priority badges and a blocked card explaining its blocker. The page below opens on it, <a href="/umlimator/examples/types/ops-kanban.html#view=kanban" target="_self">Sprint board</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/ops-kanban.html" title="Kanban WIP board, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/ops-kanban.html" target="_self">Open full screen<span class="visually-hidden"> (Kanban)</span></a><a href="/umlimator/examples/types/ops-kanban.pdf" target="_self">PDF<span class="visually-hidden"> (Kanban)</span></a><a href="/umlimator/examples/types/ops-kanban.json" target="_self">Model<span class="visually-hidden"> (Kanban)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Ordered columns with WIP limit enforcement (2/3)</li>
<li>Cards showing priority, assignee, story points and blocked reason</li>
<li>Related link connecting sprint tasks</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'ops.kanban'`.

| Type | Values |
|---|---|
| `OpsKanbanElementType` | `ops.Column`, `ops.Card` |
| `OpsKanbanLineType` | `ops.BlockedBy`, `ops.Related` |
| `ops.Column` | `order`, `wipLimit` |
| `ops.Card` | `priority`, `blocked`, `blockedReason`, `assignee`, `points` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/ops-kanban.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/ops`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ops.kanban"` is a kanban wip board. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/ops` (or loaded on demand via `loadDiagramPack('ops.kanban')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/ops-kanban.json`](../../examples/types/ops-kanban.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Column | `ops.Column`; props `order`, `wipLimit` | drawn as Kanban WIP board column shape with `var(--um-*)` skin tokens |
| Card | `ops.Card`; props `priority`, `blocked`, `blockedReason`, `assignee`, `points` | drawn as Kanban WIP board card shape with `var(--um-*)` skin tokens |
| Blocked By | `ops.BlockedBy` | routed connector styled for blocked by |
| Related | `ops.Related` | routed connector styled for related |

Rules (`src/packs/ops.js`): `kanban-wip` (column card count must not exceed WIP limit); `kanban-blocked-reason` (blocked cards specify a blockedReason).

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
