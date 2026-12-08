---
title: "Nested concentric scopes"
description: "Concentric containment scopes for tenancy, regions and clusters: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Nested concentric scopes

<p class="ex-lead">Concentric containment scopes for tenancy, regions and clusters. Concentric multi-region deployment scopes containing a Cluster and Worker/Ingress members with an internal link. The page below opens on it, <a href="/umlimator/examples/types/org-nested.html#view=org-nested" target="_self">Concentric scopes</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/org-nested.html" title="Nested concentric scopes, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/org-nested.html" target="_self">Open full screen<span class="visually-hidden"> (Nested scopes)</span></a><a href="/umlimator/examples/types/org-nested.pdf" target="_self">PDF<span class="visually-hidden"> (Nested scopes)</span></a><a href="/umlimator/examples/types/org-nested.json" target="_self">Model<span class="visually-hidden"> (Nested scopes)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Concentric nested scope rings/boxes colored by tone</li>
<li>Members placed inside the innermost scope and linked</li>
<li>Cycle-checked parent containment hierarchy</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'org.nested'`.

| Type | Values |
|---|---|
| `OrgNestedElementType` | `org.Scope`, `org.Member`, `uml.Comment` |
| `OrgNestedLineType` | `org.Link`, `uml.CommentLink` |
| `org.Scope` | `tone` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/org-nested.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/org`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"org.nested"` is a nested concentric scopes. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/org` (or loaded on demand via `loadDiagramPack('org.nested')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/org-nested.json`](../../examples/types/org-nested.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Scope | `org.Scope`; props `tone` | drawn as nested concentric scopes scope shape with `var(--um-*)` skin tokens |
| Member | `org.Member` | drawn as nested concentric scopes member shape with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | drawn as nested concentric scopes comment shape with `var(--um-*)` skin tokens |
| Link | `org.Link` | routed connector styled for link |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/org.js`): `nested-cycle` (containment scopes cannot contain themselves); `nested-parent` (parent scope should reference an existing element).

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
