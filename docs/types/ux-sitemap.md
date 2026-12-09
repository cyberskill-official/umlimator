---
title: "Information Architecture / Sitemap"
description: "Hierarchical information architecture sitemaps with URL slugs and auth badges: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Information Architecture / Sitemap

<p class="ex-lead">Hierarchical information architecture sitemaps with URL slugs and auth badges. A developer portal information architecture tree rooted at Home and branching into Docs, Pricing and auth-protected Console pages. The page below opens on it, <a href="/umlimator/examples/types/ux-sitemap.html#view=sitemap" target="_self">Developer Portal Sitemap</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/ux-sitemap.html" title="Information Architecture / Sitemap, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/ux-sitemap.html" target="_self">Open full screen<span class="visually-hidden"> (IA sitemap)</span></a><a href="/umlimator/examples/types/ux-sitemap.pdf" target="_self">PDF<span class="visually-hidden"> (IA sitemap)</span></a><a href="/umlimator/examples/types/ux-sitemap.json" target="_self">Model<span class="visually-hidden"> (IA sitemap)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Layered N-ary IA tree rooted at Home with orthogonal branch elbows</li>
<li>URL slug badges on Home, Section, Page and Modal nodes</li>
<li>Auth lock glyphs marking protected Console and Billing routes</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'ux.sitemap'`.

| Type | Values |
|---|---|
| `UxSitemapElementType` | `ux.Home`, `ux.Section`, `ux.Page`, `ux.Modal`, `ux.Redirect`, `uml.Comment` |
| `UxSitemapLineType` | `ux.NavLink`, `ux.Redirect`, `uml.CommentLink` |
| `UxSitemapProps` | `slug`, `auth` (boolean), `tone` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/ux-sitemap.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/ux`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ux.sitemap"` is an information architecture sitemap tree. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/ux` (or loaded on demand via `loadDiagramPack('ux.sitemap')`). The example is [`examples/types/ux-sitemap.json`](../../examples/types/ux-sitemap.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Home / Section / Page | `ux.Home`, `ux.Section`, `ux.Page`, `ux.Modal`, `ux.Redirect`; props `slug`, `auth` | distinct IA page cards with URL slug pills and auth lock badges |
| Nav link / Redirect | `ux.NavLink`, `ux.Redirect` | orthogonal tree hierarchy elbows |
| Comment | `uml.Comment`, `uml.CommentLink` | folded-corner note and dashed connector |

Rules (`src/packs/ux.js`): `sitemap-cycle` (IA hierarchy must not contain cycles); `sitemap-slug` (URL slugs should start with `/`).

**Layout & flow:** Balanced N-ary IA tree honoring `direction` (`down` or `right`), `grid` snapping, and `view.layout` pins.

### Left out

External non-standard extensions outside the listed element/line types are flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively.

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

### Tests

`tests/phase4-m8.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
