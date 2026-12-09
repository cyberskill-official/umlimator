---
title: "Oracle Cloud (OCI) architecture"
description: "Oracle Cloud tenancy, compartments, VCN subnets, OKE and Autonomous DB: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Oracle Cloud (OCI) architecture

<p class="ex-lead">Oracle Cloud tenancy, compartments, VCN subnets, OKE and Autonomous DB. A production OCI compartment hosting a VCN with public and private subnets, Edge LB, OKE cluster, Autonomous DB and DRG FastConnect. The page below opens on it, <a href="/umlimator/examples/types/cloud-oci.html#view=oci-arch" target="_self">OCI production compartment</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/cloud-oci.html" title="Oracle Cloud (OCI) architecture, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/cloud-oci.html" target="_self">Open full screen<span class="visually-hidden"> (OCI architecture)</span></a><a href="/umlimator/examples/types/cloud-oci.pdf" target="_self">PDF<span class="visually-hidden"> (OCI architecture)</span></a><a href="/umlimator/examples/types/cloud-oci.json" target="_self">Model<span class="visually-hidden"> (OCI architecture)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Nested OCI Tenancy, Compartment, VCN and public/private Subnet boundaries</li>
<li>DRG, Load Balancer, OKE Cluster and Autonomous DB cards with OCI glyphs</li>
<li>Tier badges, IPv4 CIDR annotations and validated compartment placement</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'cloud.oci'`.

| Type | Values |
|---|---|
| `OciElementType` | `oci.Tenancy`, `oci.Compartment`, `oci.VCN`, `oci.Subnet`, `oci.DRG`, `oci.LoadBalancer`, `oci.OKE`, `oci.AutonomousDB`, `oci.Compute`, `oci.ObjectStorage`, `oci.Gateway`, `oci.Service` |
| `OciLineType` | `oci.RoutesTo`, `oci.Peering`, `oci.Connects`, `oci.Stores` |
| `OciProps` | `cidr`, `tier` (`public`, `private`, `db`), `region`, `shape`, `ad`, `workload` (`OLTP`, `DW`, `JSON`) |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/cloud-oci.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/cloudext`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"cloud.oci"` is an Oracle Cloud Infrastructure (OCI) architecture diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/cloudext` (or loaded on demand via `loadDiagramPack('cloud.oci')`); `lib/umlimator.js` draws it as plain cards with a warning. The example is [`examples/types/cloud-oci.json`](../../examples/types/cloud-oci.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Tenancy | `oci.Tenancy` | dashed tenancy boundary frame with OCI glyph and `var(--um-*)` skin tokens |
| Compartment | `oci.Compartment` | nested compartment boundary frame |
| VCN / Subnet | `oci.VCN`, `oci.Subnet`; props `cidr`, `tier`, `region` | network zone frame with CIDR and tier badge |
| DRG / Gateway / LB | `oci.DRG`, `oci.Gateway`, `oci.LoadBalancer` | routed gateway/hex/window cards with OCI glyph |
| OKE / Compute / Service | `oci.OKE`, `oci.Compute`, `oci.Service`; props `shape`, `ad` | workload cards with shape and availability domain metadata |
| Autonomous DB / Storage | `oci.AutonomousDB`, `oci.ObjectStorage`; props `workload` | cylinder persistence cards with workload pill |
| Connectors | `oci.RoutesTo`, `oci.Peering`, `oci.Connects`, `oci.Stores` | routed orthogonal connectors styled by relationship kind |

Rules (`src/packs/cloudext.js`): `oci-cidr` (valid IPv4 CIDR on VCN/Subnet); `oci-compartment` (workloads placed inside Compartment, VCN, or Subnet when containers exist).

**Layout & flow:** Supports `arrange: "flow"` via `flowRole`/`zoneOf`, `direction`, `grid` snapping, and `view.layout` pins.

### Left out

Elements outside the OCI subset fall back to plain `Service` cards; styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation, `describe()`, and semantic `topology-pulse` motion stories. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

### Tests

`tests/phase4-m3.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
