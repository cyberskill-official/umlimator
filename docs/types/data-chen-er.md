---
title: "Classic Chen ER notation"
description: "Chen entity-relationship diagrams with weak entities, diamonds, and attribute ovals: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Classic Chen ER notation

<p class="ex-lead">Chen entity-relationship diagrams with weak entities, diamonds, and attribute ovals. A classic Chen ER university schema with STUDENT, COURSE, double-border weak entity SECTION, relationship diamonds, and key-underlined attribute ovals. The page below opens on it, <a href="/umlimator/examples/types/data-chen-er.html#view=chen-er" target="_self">University Chen ER diagram</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/data-chen-er.html" title="Classic Chen ER notation, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/data-chen-er.html" target="_self">Open full screen<span class="visually-hidden"> (Classic Chen ER)</span></a><a href="/umlimator/examples/types/data-chen-er.pdf" target="_self">PDF<span class="visually-hidden"> (Classic Chen ER)</span></a><a href="/umlimator/examples/types/data-chen-er.json" target="_self">Model<span class="visually-hidden"> (Classic Chen ER)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Single-border strong Entities and double-border WeakEntity rectangles</li>
<li>Single and identifying double-border Relationship diamonds with 1/N/M cardinalities</li>
<li>Key-underlined, double-ring multivalued, and dashed derived Attribute ovals</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'data.chen-er'`.

| Type | Values |
|---|---|
| `ChenElementType` | `chen.Entity`, `chen.WeakEntity`, `chen.Relationship`, `chen.IdentifyingRelationship`, `chen.Attribute`, `chen.KeyAttribute`, `chen.MultivaluedAttribute`, `chen.DerivedAttribute` |
| `ChenLineType` | `chen.Link`, `chen.TotalParticipation`, `chen.AttrLink` |
| `ChenProps` | `cardinality` (`1`, `N`, `M`) |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/data-chen-er.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/data`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"data.chen-er"` is a **classic Chen Entity-Relationship diagram** (single/double-border Strong and Weak Entities, single/double-border Relationship diamonds, and solid/underlined-key/double-oval/dashed Attribute ovals with cardinality labels). It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/data`. The example is [`examples/types/data-chen-er.json`](../../examples/types/data-chen-er.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Entity / Weak entity | `chen.Entity`, `chen.WeakEntity` | sharp rectangle and double-border rectangle |
| Relationship / Identifying | `chen.Relationship`, `chen.IdentifyingRelationship` | diamond and double-border diamond |
| Attributes | `chen.Attribute`, `chen.KeyAttribute`, `chen.MultivaluedAttribute`, `chen.DerivedAttribute` | oval, key-underlined oval, double-ring oval, and dashed oval |
| Links | `chen.Link`, `chen.TotalParticipation`, `chen.AttrLink`; props `cardinality` | undirected links with cardinality labels and emphasized total participation |

Rules (`src/packs/data.js`): `chen-entity-key` (strong entities link to a KeyAttribute when attributes are present); `chen-rel-degree` (relationships connect at least two entities).

**Layout & flow:** Deterministic graph layout honoring `direction`, `grid` snapping, `view.layout` pins, and `stableFrom` pins.

### Left out

External non-standard vendor extensions outside the listed element/line types are left as plain cards or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation, `describe()`, and `topology-pulse` tours. Contrast meets WCAG 2.2 AA/AAA across all editorial skins.

### Tests

`tests/phase4-m5.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
