---
title: "Alibaba Cloud architecture"
description: "Alibaba Cloud regions, VPCs, vSwitches, SLB, ACK, PolarDB and RocketMQ: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Alibaba Cloud architecture

<p class="ex-lead">Alibaba Cloud regions, VPCs, vSwitches, SLB, ACK, PolarDB and RocketMQ. A cn-hangzhou VPC and vSwitch topology connecting Ingress SLB to an ACK Kubernetes cluster, PolarDB MySQL and RocketMQ events. The page below opens on it, <a href="/umlimator/examples/types/cloud-alibaba.html#view=ali-prod" target="_self">Alibaba Cloud production VPC</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/cloud-alibaba.html" title="Alibaba Cloud architecture, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/cloud-alibaba.html" target="_self">Open full screen<span class="visually-hidden"> (Alibaba Cloud)</span></a><a href="/umlimator/examples/types/cloud-alibaba.pdf" target="_self">PDF<span class="visually-hidden"> (Alibaba Cloud)</span></a><a href="/umlimator/examples/types/cloud-alibaba.json" target="_self">Model<span class="visually-hidden"> (Alibaba Cloud)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Region, VPC and vSwitch nested boundaries with IPv4 CIDR headers</li>
<li>SLB ingress, ACK cluster, PolarDB cylinder and RocketMQ messaging cards</li>
<li>Availability zone badges and validated VPC nesting</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'cloud.alibaba'`.

| Type | Values |
|---|---|
| `AlibabaElementType` | `ali.Region`, `ali.VPC`, `ali.VSwitch`, `ali.SLB`, `ali.ECS`, `ali.ACK`, `ali.PolarDB`, `ali.OSS`, `ali.RocketMQ`, `ali.NAT`, `ali.Service` |
| `AlibabaLineType` | `ali.RoutesTo`, `ali.Connects`, `ali.Publishes`, `ali.Stores` |
| `AlibabaProps` | `region`, `zone`, `cidr`, `spec` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/cloud-alibaba.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/cloudext`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"cloud.alibaba"` is an Alibaba Cloud architecture diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/cloudext` (or loaded on demand via `loadDiagramPack('cloud.alibaba')`); `lib/umlimator.js` draws it as plain cards with a warning. The example is [`examples/types/cloud-alibaba.json`](../../examples/types/cloud-alibaba.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Region / VPC / vSwitch | `ali.Region`, `ali.VPC`, `ali.VSwitch`; props `region`, `cidr`, `zone` | nested zone frames with Alibaba Cloud glyph and CIDR/zone header |
| SLB / NAT | `ali.SLB`, `ali.NAT` | wireframe ingress and octagon router cards |
| ECS / ACK / Service | `ali.ECS`, `ali.ACK`, `ali.Service`; props `spec`, `zone` | chamfer and hex compute cards with zone pill |
| PolarDB / OSS / RocketMQ | `ali.PolarDB`, `ali.OSS`, `ali.RocketMQ` | cylinder database/object storage and stadium messaging cards |
| Connectors | `ali.RoutesTo`, `ali.Connects`, `ali.Publishes`, `ali.Stores` | routed orthogonal connectors |

Rules (`src/packs/cloudext.js`): `ali-cidr` (valid IPv4 CIDR on VPC/vSwitch); `ali-vswitch-vpc` (vSwitch nested inside VPC when VPCs exist).

**Layout & flow:** Supports `arrange: "flow"` via `flowRole`/`zoneOf`, `direction`, `grid` snapping, and `view.layout` pins.

### Left out

Elements outside the Alibaba Cloud subset fall back to plain `Service` cards; styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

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
