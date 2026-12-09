---
title: "CNCF cloud-native stack"
description: "CNCF cloud-native layers with Envoy, Linkerd, containerd, Prometheus and etcd: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# CNCF cloud-native stack

<p class="ex-lead">CNCF cloud-native layers with Envoy, Linkerd, containerd, Prometheus and etcd. A clustered CNCF production platform spanning Ingress &amp; Service Mesh and Runtime &amp; Storage layers with project maturity pills. The page below opens on it, <a href="/umlimator/examples/types/cloud-cncf.html#view=cncf-stack" target="_self">CNCF cloud-native stack</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/cloud-cncf.html" title="CNCF cloud-native stack, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/cloud-cncf.html" target="_self">Open full screen<span class="visually-hidden"> (CNCF stack)</span></a><a href="/umlimator/examples/types/cloud-cncf.pdf" target="_self">PDF<span class="visually-hidden"> (CNCF stack)</span></a><a href="/umlimator/examples/types/cloud-cncf.json" target="_self">Model<span class="visually-hidden"> (CNCF stack)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Clustered CNCF layers separating Ingress/Mesh from Runtime and Storage</li>
<li>Project cards for Envoy, Linkerd, containerd, Prometheus and etcd with CNCF glyphs</li>
<li>Graduated maturity badges and Prometheus scrape / etcd persistence edges</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'cloud.cncf'`.

| Type | Values |
|---|---|
| `CncfElementType` | `cncf.Layer`, `cncf.Cluster`, `cncf.Ingress`, `cncf.Mesh`, `cncf.Runtime`, `cncf.Observability`, `cncf.Storage`, `cncf.Messaging`, `cncf.GitOps`, `cncf.Project` |
| `CncfLineType` | `cncf.RoutesTo`, `cncf.Scrapes`, `cncf.Schedules`, `cncf.Deploys`, `cncf.Persists` |
| `CncfProps` | `maturity` (`graduated`, `incubating`, `sandbox`), `project`, `layer` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/cloud-cncf.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/cloudext`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"cloud.cncf"` is a CNCF Cloud-Native Landscape stack diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/cloudext` (or loaded on demand via `loadDiagramPack('cloud.cncf')`); `lib/umlimator.js` draws it as plain cards with a warning. The example is [`examples/types/cloud-cncf.json`](../../examples/types/cloud-cncf.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Cluster / Layer | `cncf.Cluster`, `cncf.Layer`; props `layer` | clustered stack layer frames with CNCF glyph |
| Ingress / Service Mesh | `cncf.Ingress`, `cncf.Mesh`; props `maturity`, `project` | gateway window and hex mesh cards |
| Runtime / Observability / GitOps | `cncf.Runtime`, `cncf.Observability`, `cncf.GitOps` | chamfer, octagon, and folded-doc cards with maturity pill |
| Storage / Messaging | `cncf.Storage`, `cncf.Messaging` | cylinder storage and stadium messaging cards |
| Connectors | `cncf.RoutesTo`, `cncf.Scrapes`, `cncf.Schedules`, `cncf.Deploys`, `cncf.Persists` | routed orthogonal connectors |

Rules (`src/packs/cloudext.js`): `cncf-maturity` (`maturity` is `graduated`, `incubating`, or `sandbox`).

**Layout & flow:** Supports `arrange: "flow"` via `flowRole`/`zoneOf`, `direction`, `grid` snapping, and `view.layout` pins.

### Left out

Elements outside the CNCF subset fall back to plain `Project` cards; styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation, `describe()`, and `topology-pulse` motion stories. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

### Tests

`tests/phase4-m3.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
