---
title: "Service blueprint"
description: "Five-tier customer service blueprints with fail points: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Service blueprint

<p class="ex-lead">Five-tier customer service blueprints with fail points. An online checkout service blueprint across Physical Evidence, Customer Action, Frontstage, Backstage (with a fail-point flag) and Support Process tiers. The page below opens on it, <a href="/umlimator/examples/types/ops-service-blueprint.html#view=blueprint" target="_self">Checkout service blueprint</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/ops-service-blueprint.html" title="Service blueprint, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/ops-service-blueprint.html" target="_self">Open full screen<span class="visually-hidden"> (Service blueprint)</span></a><a href="/umlimator/examples/types/ops-service-blueprint.pdf" target="_self">PDF<span class="visually-hidden"> (Service blueprint)</span></a><a href="/umlimator/examples/types/ops-service-blueprint.json" target="_self">Model<span class="visually-hidden"> (Service blueprint)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Five stacked service blueprint bands from Evidence down to Support Process</li>
<li>Frontstage touchpoint and Backstage failPoint marker</li>
<li>FailPoint recovery path edge</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'ops.service-blueprint'`.

| Type | Values |
|---|---|
| `OpsServiceBlueprintElementType` | `ops.Evidence`, `ops.CustomerAction`, `ops.FrontstageAction`, `ops.BackstageAction`, `ops.SupportProcess` |
| `OpsServiceBlueprintLineType` | `ops.Interaction`, `ops.SupportFlow`, `ops.FailPoint` |
| `ops.FrontstageAction` | `touchpoint`, `failPoint` |
| `ops.BackstageAction` | `system`, `failPoint` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/ops-service-blueprint.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/ops`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ops.service-blueprint"` is a service blueprint. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/ops` (or loaded on demand via `loadDiagramPack('ops.service-blueprint')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/ops-service-blueprint.json`](../../examples/types/ops-service-blueprint.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Physical Evidence | `ops.Evidence` | drawn as service blueprint physical evidence shape with `var(--um-*)` skin tokens |
| Customer Actions | `ops.CustomerAction` | drawn as service blueprint customer actions shape with `var(--um-*)` skin tokens |
| Frontstage (Onstage) | `ops.FrontstageAction`; props `touchpoint`, `failPoint` | drawn as service blueprint frontstage (onstage) shape with `var(--um-*)` skin tokens |
| Backstage | `ops.BackstageAction`; props `system`, `failPoint` | drawn as service blueprint backstage shape with `var(--um-*)` skin tokens |
| Support Processes | `ops.SupportProcess` | drawn as service blueprint support processes shape with `var(--um-*)` skin tokens |
| Interaction | `ops.Interaction` | routed connector styled for interaction |
| Support Flow | `ops.SupportFlow` | routed connector styled for support flow |
| Fail Point | `ops.FailPoint` | routed connector styled for fail point |

Rules (`src/packs/ops.js`): `blueprint-failpoint` (fail points identify a mitigation or recovery path); `blueprint-layers` (blueprint steps follow service blueprint tiers).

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
