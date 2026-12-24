---
title: "Org chart"
description: "Reporting hierarchies, assistant roles, dotted lines and unit boxes: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Org chart

<p class="ex-lead">Reporting hierarchies, assistant roles, dotted lines and unit boxes. A bookshop engineering org chart showing CEO, VP Engineering, an executive assistant, Platform Unit and a dotted-line security advisor. The page below opens on it, <a href="/examples/types/org-chart.html#view=org-chart" target="_self">Engineering org chart</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/examples/types/org-chart.html" title="Org chart, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/examples/types/org-chart.html" target="_self">Open full screen<span class="visually-hidden"> (Org chart)</span></a><a href="/examples/types/org-chart.pdf" target="_self">PDF<span class="visually-hidden"> (Org chart)</span></a><a href="/examples/types/org-chart.json" target="_self">Model<span class="visually-hidden"> (Org chart)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Solid reporting hierarchy from CEO down to units</li>
<li>Assistant flag positioning Chief of Staff off the main spine</li>
<li>Dotted advisory line from Security Lead</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'org.chart'`.

| Type | Values |
|---|---|
| `OrgChartElementType` | `org.Person`, `org.Role`, `org.Unit`, `uml.Comment` |
| `OrgChartLineType` | `org.ReportsTo`, `org.DottedLine`, `org.EscalatesTo`, `uml.CommentLink` |
| `org.Person` | `title`, `department`, `assistant` |
| `org.Role` | `title` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/org-chart.md -->

Release 2026.12.9 (v3 modular pack `@cyberskill/umlimator/org`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"org.chart"` is a org chart. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/org` (or loaded on demand via `loadDiagramPack('org.chart')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/org-chart.json`](../../examples/types/org-chart.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Person | `org.Person`; props `title`, `department`, `assistant` | drawn as org chart person shape with `var(--um-*)` skin tokens |
| Role | `org.Role`; props `title` | drawn as org chart role shape with `var(--um-*)` skin tokens |
| Unit | `org.Unit` | drawn as org chart unit shape with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | drawn as org chart comment shape with `var(--um-*)` skin tokens |
| Reports to | `org.ReportsTo`, from the report to its manager | a solid line with an arrow at the manager, who is ranked first: above the report in a chart laid out down, left of it in one laid out right |
| Dotted line | `org.DottedLine`, from the report to the one reported to | a dotted line with an open arrow at the one reported to, ranked as a reporting line is |
| Escalates to | `org.EscalatesTo`, from the one who escalates to the one escalated to | a dashed line with an arrow at the one escalated to, ranked as a reporting line is |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/org.js`): `org-cycle` (solid reporting hierarchy (org.ReportsTo) must not form a cycle); `org-multi-manager` (a person should have at most one primary solid-line manager (a "Reports to" line runs from the report to its manager)).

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
