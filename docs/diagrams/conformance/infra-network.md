# Conformance: the network & vpc topology

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/sec`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"infra.network"` is a network & vpc topology. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sec` (or loaded on demand via `loadDiagramPack('infra.network')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/infra-network.json`](../../../examples/types/infra-network.json).

## The subset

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

## Left out

External non-standard vendor extensions outside the listed element/line types are left as plain cards or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

## Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

## Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

## Tests

`tests/packs-1.test.mjs`, `tests/packs-2.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
