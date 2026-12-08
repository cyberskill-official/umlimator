---
title: "ArchiMate 3.2 diagram"
description: "Strategy, business, application and technology layers in ArchiMate 3.2: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# ArchiMate 3.2 diagram

<p class="ex-lead">Strategy, business, application and technology layers in ArchiMate 3.2. A bookshop platform across ArchiMate layers: a driver and goal, a business actor and process, an application component and data object, and the technology node hosting them. The page below opens on it, <a href="/umlimator/examples/types/ea-archimate.html#view=archimate" target="_self">ArchiMate 3.2 view</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/ea-archimate.html" title="ArchiMate 3.2 diagram, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/ea-archimate.html" target="_self">Open full screen<span class="visually-hidden"> (ArchiMate 3.2)</span></a><a href="/umlimator/examples/types/ea-archimate.pdf" target="_self">PDF<span class="visually-hidden"> (ArchiMate 3.2)</span></a><a href="/umlimator/examples/types/ea-archimate.json" target="_self">Model<span class="visually-hidden"> (ArchiMate 3.2)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Motivation driver and goal linked by influence</li>
<li>A Grouping box holding business, application and data elements</li>
<li>Serving, access and assignment relationships across layers</li>
<li>A technology node realizing an application component</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'ea.archimate'`.

| Type | Values |
|---|---|
| `EaArchimateElementType` | `ea.Stakeholder`, `ea.Driver`, `ea.Goal`, `ea.Requirement`, `ea.Constraint`, `ea.Capability`, `ea.ValueStream`, `ea.CourseOfAction`, `ea.Resource`, `ea.BusinessActor`, `ea.BusinessRole`, `ea.BusinessProcess`, `ea.BusinessService`, `ea.BusinessObject`, `ea.ApplicationComponent`, `ea.ApplicationService`, `ea.ApplicationInterface`, `ea.DataObject`, `ea.Node`, `ea.Device`, `ea.SystemSoftware`, `ea.TechnologyService`, `ea.Artifact`, `ea.Equipment`, `ea.Facility`, `ea.Grouping`, `ea.Location` |
| `EaArchimateLineType` | `ea.Serving`, `ea.Realization`, `ea.Assignment`, `ea.Composition`, `ea.Aggregation`, `ea.Access`, `ea.Flow`, `ea.Triggering`, `ea.Influence`, `ea.Association` |
| `ea.Stakeholder` | `stereotype`, `description` |
| `ea.Driver` | `stereotype`, `description` |
| `ea.Goal` | `stereotype`, `description` |
| `ea.Requirement` | `stereotype`, `description` |
| `ea.Constraint` | `stereotype`, `description` |
| `ea.Capability` | `stereotype`, `description` |
| `ea.ValueStream` | `stereotype`, `description` |
| `ea.CourseOfAction` | `stereotype`, `description` |
| `ea.Resource` | `stereotype`, `description` |
| `ea.BusinessActor` | `stereotype`, `description` |
| `ea.BusinessRole` | `stereotype`, `description` |
| `ea.BusinessProcess` | `stereotype`, `description` |
| `ea.BusinessService` | `stereotype`, `description` |
| `ea.BusinessObject` | `stereotype`, `description` |
| `ea.ApplicationComponent` | `stereotype`, `description` |
| `ea.ApplicationService` | `stereotype`, `description` |
| `ea.ApplicationInterface` | `stereotype`, `description` |
| `ea.DataObject` | `stereotype`, `description` |
| `ea.Node` | `stereotype`, `description` |
| `ea.Device` | `stereotype`, `description` |
| `ea.SystemSoftware` | `stereotype`, `description` |
| `ea.TechnologyService` | `stereotype`, `description` |
| `ea.Artifact` | `stereotype`, `description` |
| `ea.Equipment` | `stereotype`, `description` |
| `ea.Facility` | `stereotype`, `description` |
| `ea.Grouping` | `stereotype`, `description` |
| `ea.Location` | `stereotype`, `description` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/ea-archimate.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/ea`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ea.archimate"` is a archimate 3.2 diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/ea` (or loaded on demand via `loadDiagramPack('ea.archimate')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/ea-archimate.json`](../../examples/types/ea-archimate.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Stakeholder | `ea.Stakeholder`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram stakeholder shape with `var(--um-*)` skin tokens |
| Driver | `ea.Driver`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram driver shape with `var(--um-*)` skin tokens |
| Goal | `ea.Goal`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram goal shape with `var(--um-*)` skin tokens |
| Requirement | `ea.Requirement`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram requirement shape with `var(--um-*)` skin tokens |
| Constraint | `ea.Constraint`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram constraint shape with `var(--um-*)` skin tokens |
| Capability | `ea.Capability`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram capability shape with `var(--um-*)` skin tokens |
| Value Stream | `ea.ValueStream`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram value stream shape with `var(--um-*)` skin tokens |
| Course of Action | `ea.CourseOfAction`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram course of action shape with `var(--um-*)` skin tokens |
| Resource | `ea.Resource`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram resource shape with `var(--um-*)` skin tokens |
| Business Actor | `ea.BusinessActor`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram business actor shape with `var(--um-*)` skin tokens |
| Business Role | `ea.BusinessRole`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram business role shape with `var(--um-*)` skin tokens |
| Business Process | `ea.BusinessProcess`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram business process shape with `var(--um-*)` skin tokens |
| Business Service | `ea.BusinessService`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram business service shape with `var(--um-*)` skin tokens |
| Business Object | `ea.BusinessObject`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram business object shape with `var(--um-*)` skin tokens |
| App Component | `ea.ApplicationComponent`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram app component shape with `var(--um-*)` skin tokens |
| App Service | `ea.ApplicationService`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram app service shape with `var(--um-*)` skin tokens |
| App Interface | `ea.ApplicationInterface`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram app interface shape with `var(--um-*)` skin tokens |
| Data Object | `ea.DataObject`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram data object shape with `var(--um-*)` skin tokens |
| Tech Node | `ea.Node`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram tech node shape with `var(--um-*)` skin tokens |
| Device | `ea.Device`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram device shape with `var(--um-*)` skin tokens |
| System Software | `ea.SystemSoftware`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram system software shape with `var(--um-*)` skin tokens |
| Tech Service | `ea.TechnologyService`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram tech service shape with `var(--um-*)` skin tokens |
| Artifact | `ea.Artifact`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram artifact shape with `var(--um-*)` skin tokens |
| Equipment | `ea.Equipment`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram equipment shape with `var(--um-*)` skin tokens |
| Facility | `ea.Facility`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram facility shape with `var(--um-*)` skin tokens |
| Grouping | `ea.Grouping`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram grouping shape with `var(--um-*)` skin tokens |
| Location | `ea.Location`; props `stereotype`, `description` | drawn as ArchiMate 3.2 diagram location shape with `var(--um-*)` skin tokens |
| Serving | `ea.Serving` | routed connector styled for serving |
| Realization | `ea.Realization` | routed connector styled for realization |
| Assignment | `ea.Assignment` | routed connector styled for assignment |
| Composition | `ea.Composition` | routed connector styled for composition |
| Aggregation | `ea.Aggregation` | routed connector styled for aggregation |
| Access | `ea.Access` | routed connector styled for access |
| Flow | `ea.Flow` | routed connector styled for flow |
| Triggering | `ea.Triggering` | routed connector styled for triggering |
| Influence | `ea.Influence` | routed connector styled for influence |
| Association | `ea.Association` | routed connector styled for association |

Rules (`src/packs/ea.js`): `archimate-element` (every element uses a valid ArchiMate 3.2 element kind); `archimate-relationship` (every relationship uses a valid ArchiMate 3.2 relationship kind and joins distinct elements for structural containment); `archimate-label` (every ArchiMate element has a readable label).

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
