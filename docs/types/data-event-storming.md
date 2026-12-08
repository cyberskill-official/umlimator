---
title: "Event storming workshop"
description: "Domain-driven event storming sticky notes, policies, aggregates and hotspots: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Event storming workshop

<p class="ex-lead">Domain-driven event storming sticky notes, policies, aggregates and hotspots. A billing bounded context modeled in Event Storming: subscriber commands, aggregate, domain event, reactive policy and downstream invoice command. The page below opens on it, <a href="/umlimator/examples/types/data-event-storming.html#view=event-storming" target="_self">Billing event storming</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/data-event-storming.html" title="Event storming workshop, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/data-event-storming.html" target="_self">Open full screen<span class="visually-hidden"> (Event storming)</span></a><a href="/umlimator/examples/types/data-event-storming.pdf" target="_self">PDF<span class="visually-hidden"> (Event storming)</span></a><a href="/umlimator/examples/types/data-event-storming.json" target="_self">Model<span class="visually-hidden"> (Event storming)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>BoundedContext box containing classic Event Storming sticky roles</li>
<li>Causal flow from Actor -&gt; Command -&gt; Aggregate -&gt; DomainEvent -&gt; Policy -&gt; Command</li>
<li>Color-coded semantic stickies using var(--um-*) skin tokens</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'data.event-storming'`.

| Type | Values |
|---|---|
| `DataEventStormingElementType` | `es.BoundedContext`, `es.DomainEvent`, `es.Command`, `es.Aggregate`, `es.Actor`, `es.Policy`, `es.ReadModel`, `es.ExternalSystem`, `es.Hotspot` |
| `DataEventStormingLineType` | `es.Flow` |
| `es.DomainEvent` | `notes` |
| `es.Command` | `notes` |
| `es.Aggregate` | `notes` |
| `es.Actor` | `notes` |
| `es.Policy` | `notes` |
| `es.ReadModel` | `notes` |
| `es.ExternalSystem` | `notes` |
| `es.Hotspot` | `notes` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/data-event-storming.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/data`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"data.event-storming"` is a event storming workshop. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/data` (or loaded on demand via `loadDiagramPack('data.event-storming')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/data-event-storming.json`](../../examples/types/data-event-storming.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Bounded context | `es.BoundedContext` | drawn as event storming workshop bounded context shape with `var(--um-*)` skin tokens |
| Domain event | `es.DomainEvent`; props `notes` | drawn as event storming workshop domain event shape with `var(--um-*)` skin tokens |
| Command | `es.Command`; props `notes` | drawn as event storming workshop command shape with `var(--um-*)` skin tokens |
| Aggregate | `es.Aggregate`; props `notes` | drawn as event storming workshop aggregate shape with `var(--um-*)` skin tokens |
| Actor | `es.Actor`; props `notes` | drawn as event storming workshop actor shape with `var(--um-*)` skin tokens |
| Policy | `es.Policy`; props `notes` | drawn as event storming workshop policy shape with `var(--um-*)` skin tokens |
| Read model | `es.ReadModel`; props `notes` | drawn as event storming workshop read model shape with `var(--um-*)` skin tokens |
| External system | `es.ExternalSystem`; props `notes` | drawn as event storming workshop external system shape with `var(--um-*)` skin tokens |
| Hotspot | `es.Hotspot`; props `notes` | drawn as event storming workshop hotspot shape with `var(--um-*)` skin tokens |
| Causal Flow | `es.Flow` | routed connector styled for causal flow |

Rules (`src/packs/data.js`): `es-hotspot-label` (every hotspot sticky explains the question or risk); `es-policy-flow` (every policy should connect a triggering event to a resulting command).

**Layout & flow:** Supports `arrange: "flow"` via `flowRole`/`zoneOf`, `direction`, `grid` snapping, and `stableFrom` pins.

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
