---
title: "RBAC access matrix"
description: "Role-to-resource permission matrix with allow and deny actions: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# RBAC access matrix

<p class="ex-lead">Role-to-resource permission matrix with allow and deny actions. An RBAC access matrix mapping Platform Admin, Service Engineer and External Auditor roles to production resources with allow and deny permissions. The page below opens on it, <a href="/umlimator/examples/types/ea-rbac-matrix.html#view=rbac-matrix" target="_self">RBAC access matrix</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/ea-rbac-matrix.html" title="RBAC access matrix, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/ea-rbac-matrix.html" target="_self">Open full screen<span class="visually-hidden"> (RBAC matrix)</span></a><a href="/umlimator/examples/types/ea-rbac-matrix.pdf" target="_self">PDF<span class="visually-hidden"> (RBAC matrix)</span></a><a href="/umlimator/examples/types/ea-rbac-matrix.json" target="_self">Model<span class="visually-hidden"> (RBAC matrix)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Subjects (roles) and classified resources arranged as matrix axes</li>
<li>Permission cells showing allow/deny effects and action badges</li>
<li>Resource classification badges (Internal, Restricted)</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'ea.rbac-matrix'`.

| Type | Values |
|---|---|
| `EaRbacMatrixElementType` | `ea.Subject`, `ea.Resource` |
| `EaRbacMatrixLineType` | `ea.Permission` |
| `ea.Subject` | `scope` |
| `ea.Resource` | `classification` |
| `ea.Permission` | `effect`, `actions` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/ea-rbac-matrix.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/ea`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ea.rbac-matrix"` is a rbac access matrix. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/ea` (or loaded on demand via `loadDiagramPack('ea.rbac-matrix')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/ea-rbac-matrix.json`](../../examples/types/ea-rbac-matrix.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Subject / Role | `ea.Subject`; props `scope` | drawn as RBAC access matrix subject / role shape with `var(--um-*)` skin tokens |
| Resource | `ea.Resource`; props `classification` | drawn as RBAC access matrix resource shape with `var(--um-*)` skin tokens |
| Permission | `ea.Permission`; props `effect`, `actions` | routed connector styled for permission |

Rules (`src/packs/ea.js`): `rbac-effect` (permission effect is allow or deny); `rbac-ends` (permissions run from a subject/role to a resource).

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
