---
title: "Hybrid & multi-cloud interconnect"
description: "On-premises data centers and multi-cloud zones linked via redundant Direct Connect and BGP: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Hybrid &amp; multi-cloud interconnect

<p class="ex-lead">On-premises data centers and multi-cloud zones linked via redundant Direct Connect and BGP. An on-premises data center peering via eBGP and redundant 10Gbps Equinix Fabric links into a multi-cloud Transit Gateway, API and replica database. The page below opens on it, <a href="/umlimator/examples/types/cloud-hybrid.html#view=hybrid-net" target="_self">Hybrid multi-cloud interconnect</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/cloud-hybrid.html" title="Hybrid &amp; multi-cloud interconnect, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/cloud-hybrid.html" target="_self">Open full screen<span class="visually-hidden"> (Hybrid interconnect)</span></a><a href="/umlimator/examples/types/cloud-hybrid.pdf" target="_self">PDF<span class="visually-hidden"> (Hybrid interconnect)</span></a><a href="/umlimator/examples/types/cloud-hybrid.json" target="_self">Model<span class="visually-hidden"> (Hybrid interconnect)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Double-wall On-Premises DC and multi-cloud region zone boundaries</li>
<li>BGP Peer ASN badge and Equinix Fabric interconnect with SLA pill</li>
<li>Redundant dual-rail direct link geometry across cloud boundaries</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'cloud.hybrid'`.

| Type | Values |
|---|---|
| `HybridElementType` | `hybrid.OnPremDC`, `hybrid.CloudZone`, `hybrid.Interconnect`, `hybrid.BGPPeer`, `hybrid.DNS`, `hybrid.Gateway`, `hybrid.Workload`, `hybrid.Database` |
| `HybridLineType` | `hybrid.DirectLink`, `hybrid.Replicates`, `hybrid.BGP`, `hybrid.Failover`, `hybrid.RoutesTo` |
| `HybridProps` | `provider`, `bandwidth`, `sla`, `asn`, `redundant` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/cloud-hybrid.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/cloudext`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"cloud.hybrid"` is a hybrid and multi-cloud interconnect architecture diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/cloudext` (or loaded on demand via `loadDiagramPack('cloud.hybrid')`); `lib/umlimator.js` draws it as plain cards with a warning. The example is [`examples/types/cloud-hybrid.json`](../../examples/types/cloud-hybrid.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| On-Prem DC / Cloud Zone | `hybrid.OnPremDC`, `hybrid.CloudZone`; props `provider` | double-wall on-prem DC and dashed cloud zone containers |
| Interconnect / BGP Peer | `hybrid.Interconnect`, `hybrid.BGPPeer`; props `bandwidth`, `sla`, `asn`, `redundant` | hex interconnect and octagon BGP cards with SLA/ASN badge |
| DNS / Gateway | `hybrid.DNS`, `hybrid.Gateway` | stadium DNS and wireframe transit gateway cards |
| Workload / Database | `hybrid.Workload`, `hybrid.Database` | chamfer workload and cylinder database cards |
| Connectors | `hybrid.DirectLink`, `hybrid.Replicates`, `hybrid.BGP`, `hybrid.Failover`, `hybrid.RoutesTo` | redundant double-rail direct links and failover connectors |

Rules (`src/packs/cloudext.js`): `hybrid-asn` (BGP ASN must be a positive integer); `hybrid-redundancy` (Direct interconnect links specify redundancy or SLA).

**Layout & flow:** Supports `arrange: "flow"` via `flowRole`/`zoneOf`, `direction`, `grid` snapping, and `view.layout` pins.

### Left out

Elements outside the hybrid interconnect subset fall back to plain `Workload` cards; styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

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
