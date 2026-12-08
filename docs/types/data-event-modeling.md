---
title: "Event modeling timeline"
description: "Time-sliced CQRS event modeling with UI views, commands, events and read models: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Event modeling timeline

<p class="ex-lead">Time-sliced CQRS event modeling with UI views, commands, events and read models. A checkout slice in Event Modeling: a shopper UI view triggering PlaceOrder, producing OrderPlaced, and projecting into OrderSummary. The page below opens on it, <a href="/umlimator/examples/types/data-event-modeling.html#view=event-modeling" target="_self">Checkout event model</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/data-event-modeling.html" title="Event modeling timeline, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/data-event-modeling.html" target="_self">Open full screen<span class="visually-hidden"> (Event modeling)</span></a><a href="/umlimator/examples/types/data-event-modeling.pdf" target="_self">PDF<span class="visually-hidden"> (Event modeling)</span></a><a href="/umlimator/examples/types/data-event-modeling.json" target="_self">Model<span class="visually-hidden"> (Event modeling)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Time-ordered steps across UIView, Command, Event and ReadModel lanes</li>
<li>Triggers, Produces and Projects causal arrows</li>
<li>Actor and slice metadata per timeline element</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'data.event-modeling'`.

| Type | Values |
|---|---|
| `DataEventModelingElementType` | `em.UIView`, `em.Trigger`, `em.Command`, `em.Processor`, `em.Automation`, `em.Event`, `em.ReadModel`, `em.Swimlane` |
| `DataEventModelingLineType` | `em.Triggers`, `em.Produces`, `em.Projects`, `em.Reads`, `em.Reacts` |
| `em.Command` | `step`, `slice` |
| `em.Event` | `step`, `slice` |
| `em.ReadModel` | `step`, `slice` |
| `em.UIView` | `step`, `actor` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/data-event-modeling.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/data`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"data.event-modeling"` is a event modeling timeline. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/data` (or loaded on demand via `loadDiagramPack('data.event-modeling')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/data-event-modeling.json`](../../examples/types/data-event-modeling.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| UIView | `em.UIView`; props `step`, `actor` | drawn as event modeling timeline uiview shape with `var(--um-*)` skin tokens |
| Trigger | `em.Trigger` | drawn as event modeling timeline trigger shape with `var(--um-*)` skin tokens |
| Command | `em.Command`; props `step`, `slice` | drawn as event modeling timeline command shape with `var(--um-*)` skin tokens |
| Processor | `em.Processor` | drawn as event modeling timeline processor shape with `var(--um-*)` skin tokens |
| Automation | `em.Automation` | drawn as event modeling timeline automation shape with `var(--um-*)` skin tokens |
| Event | `em.Event`; props `step`, `slice` | drawn as event modeling timeline event shape with `var(--um-*)` skin tokens |
| Read model | `em.ReadModel`; props `step`, `slice` | drawn as event modeling timeline read model shape with `var(--um-*)` skin tokens |
| Swimlane | `em.Swimlane` | drawn as event modeling timeline swimlane shape with `var(--um-*)` skin tokens |
| Triggers | `em.Triggers` | routed connector styled for triggers |
| Produces | `em.Produces` | routed connector styled for produces |
| Projects | `em.Projects` | routed connector styled for projects |
| Reads | `em.Reads` | routed connector styled for reads |
| Reacts | `em.Reacts` | routed connector styled for reacts |

Rules (`src/packs/data.js`): `em-command-event` (commands should produce at least one domain event); `em-event-lineage` (events should be produced by a command/processor or projected to a read model).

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
