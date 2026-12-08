---
title: "Network & VPC topology"
description: "Regions, VPCs, public/private subnets, gateways, firewalls and routes: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Network &amp; VPC topology

<p class="ex-lead">Regions, VPCs, public/private subnets, gateways, firewalls and routes. A multi-tier VPC topology with public and private subnets, an internet gateway, WAF firewall and private application endpoint. The page below opens on it, <a href="/umlimator/examples/types/infra-network.html#view=network" target="_self">VPC topology</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/infra-network.html" title="Network &amp; VPC topology, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/infra-network.html" target="_self">Open full screen<span class="visually-hidden"> (Network &amp; VPC)</span></a><a href="/umlimator/examples/types/infra-network.pdf" target="_self">PDF<span class="visually-hidden"> (Network &amp; VPC)</span></a><a href="/umlimator/examples/types/infra-network.json" target="_self">Model<span class="visually-hidden"> (Network &amp; VPC)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>VPC box with IPv4 CIDR block</li>
<li>Public and private subnets tagged with CIDR, tier and AZ</li>
<li>Gateway, Firewall and Endpoint nodes with Route and Allows lines</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'infra.network'`.

| Type | Values |
|---|---|
| `InfraNetworkElementType` | `net.Region`, `net.VPC`, `net.Subnet`, `net.Gateway`, `net.Firewall`, `net.LoadBalancer`, `net.Router`, `net.Endpoint` |
| `InfraNetworkLineType` | `net.Route`, `net.Peering`, `net.Tunnel`, `net.Allows`, `net.Blocks` |
| `net.VPC` | `cidr` |
| `net.Subnet` | `cidr`, `tier`, `az` |
| `net.Firewall` | `rules` |
| `net.Route` | `cidr` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/infra-network.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/sec`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"infra.network"` is a network & vpc topology. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sec` (or loaded on demand via `loadDiagramPack('infra.network')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/infra-network.json`](../../examples/types/infra-network.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Region | `net.Region` | drawn as network & VPC topology region shape with `var(--um-*)` skin tokens |
| VPC | `net.VPC`; props `cidr` | drawn as network & VPC topology vpc shape with `var(--um-*)` skin tokens |
| Subnet | `net.Subnet`; props `cidr`, `tier`, `az` | drawn as network & VPC topology subnet shape with `var(--um-*)` skin tokens |
| Gateway | `net.Gateway` | drawn as network & VPC topology gateway shape with `var(--um-*)` skin tokens |
| Firewall | `net.Firewall`; props `rules` | drawn as network & VPC topology firewall shape with `var(--um-*)` skin tokens |
| Load balancer | `net.LoadBalancer` | drawn as network & VPC topology load balancer shape with `var(--um-*)` skin tokens |
| Router | `net.Router` | drawn as network & VPC topology router shape with `var(--um-*)` skin tokens |
| Endpoint | `net.Endpoint` | drawn as network & VPC topology endpoint shape with `var(--um-*)` skin tokens |
| Route | `net.Route`; props `cidr` | routed connector styled for route |
| Peering | `net.Peering` | routed connector styled for peering |
| Tunnel | `net.Tunnel` | routed connector styled for tunnel |
| Allows | `net.Allows` | routed connector styled for allows |
| Blocks | `net.Blocks` | routed connector styled for blocks |

Rules (`src/packs/sec.js`): `net-cidr` (VPCs and subnets declare a valid IPv4 CIDR block); `net-subnet-tier` (subnet tier is public, private or isolated).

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
