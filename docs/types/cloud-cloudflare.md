---
title: "Cloudflare Edge & Workers"
description: "Edge POPs, Zero-Trust WAF, Workers, Durable Objects, R2/D1 and Tunnel: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Cloudflare Edge &amp; Workers

<p class="ex-lead">Edge POPs, Zero-Trust WAF, Workers, Durable Objects, R2/D1 and Tunnel. A global Cloudflare Edge POP flow routing eyeball requests through Zero-Trust WAF and an Edge API Worker to Durable Objects, R2 and an Origin Tunnel. The page below opens on it, <a href="/umlimator/examples/types/cloud-cloudflare.html#view=cf-edge" target="_self">Cloudflare Workers edge flow</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/cloud-cloudflare.html" title="Cloudflare Edge &amp; Workers, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/cloud-cloudflare.html" target="_self">Open full screen<span class="visually-hidden"> (Cloudflare Edge)</span></a><a href="/umlimator/examples/types/cloud-cloudflare.pdf" target="_self">PDF<span class="visually-hidden"> (Cloudflare Edge)</span></a><a href="/umlimator/examples/types/cloud-cloudflare.json" target="_self">Model<span class="visually-hidden"> (Cloudflare Edge)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Cloudflare Global POP zone enclosing WAF, Worker, Durable Object, R2 and Tunnel</li>
<li>Distinct shield, chamfer, double-wall and cylinder shapes with Cloudflare glyphs</li>
<li>QUIC Tunnel fallback routing to private Core Origin API</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'cloud.cloudflare'`.

| Type | Values |
|---|---|
| `CloudflareElementType` | `cf.EdgePOP`, `cf.ZeroTrust`, `cf.WAF`, `cf.Worker`, `cf.DurableObject`, `cf.KV`, `cf.R2`, `cf.D1`, `cf.Queue`, `cf.Tunnel`, `cf.Origin`, `cf.Client` |
| `CloudflareLineType` | `cf.Routes`, `cf.Invokes`, `cf.Reads`, `cf.Writes`, `cf.TunnelsTo` |
| `CloudflareProps` | `colo`, `route`, `binding`, `tier` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/cloud-cloudflare.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/cloudext`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"cloud.cloudflare"` is a Cloudflare Edge & Workers architecture diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/cloudext` (or loaded on demand via `loadDiagramPack('cloud.cloudflare')`); `lib/umlimator.js` draws it as plain cards with a warning. The example is [`examples/types/cloud-cloudflare.json`](../../examples/types/cloud-cloudflare.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Edge POP / Zero Trust | `cf.EdgePOP`, `cf.ZeroTrust`; props `colo` | dashed or wavy edge POP zone frame with Cloudflare glyph |
| Client / WAF | `cf.Client`, `cf.WAF` | actor silhouette and shield perimeter cards |
| Worker / Durable Object | `cf.Worker`, `cf.DurableObject`; props `route`, `binding`, `colo` | chamfer and double-wall edge compute cards with colo/binding pill |
| KV / R2 / D1 / Queue | `cf.KV`, `cf.R2`, `cf.D1`, `cf.Queue` | cylinder storage and stadium queue cards |
| Tunnel / Origin | `cf.Tunnel`, `cf.Origin`; props `tier` | hex tunnel and wireframe origin cards |
| Connectors | `cf.Routes`, `cf.Invokes`, `cf.Reads`, `cf.Writes`, `cf.TunnelsTo` | routed connectors with packet-flow animation |

Rules (`src/packs/cloudext.js`): `cf-tunnel-origin` (Cloudflare Tunnel routes to a downstream Origin); `cf-worker-binding` (Worker route/binding metadata).

**Layout & flow:** Supports `arrange: "flow"` via `flowRole`/`zoneOf`, `direction`, `grid` snapping, and `view.layout` pins.

### Left out

Elements outside the Cloudflare subset fall back to plain `Worker` cards; styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation, `describe()`, and `packet-flow` motion stories. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

### Tests

`tests/phase4-m3.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
