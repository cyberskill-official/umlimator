# Conformance: the Alibaba Cloud architecture

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/cloudext`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"cloud.alibaba"` is an Alibaba Cloud architecture diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/cloudext` (or loaded on demand via `loadDiagramPack('cloud.alibaba')`); `lib/umlimator.js` draws it as plain cards with a warning. The example is [`examples/types/cloud-alibaba.json`](../../../examples/types/cloud-alibaba.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Region / VPC / vSwitch | `ali.Region`, `ali.VPC`, `ali.VSwitch`; props `region`, `cidr`, `zone` | nested zone frames with Alibaba Cloud glyph and CIDR/zone header |
| SLB / NAT | `ali.SLB`, `ali.NAT` | wireframe ingress and octagon router cards |
| ECS / ACK / Service | `ali.ECS`, `ali.ACK`, `ali.Service`; props `spec`, `zone` | chamfer and hex compute cards with zone pill |
| PolarDB / OSS / RocketMQ | `ali.PolarDB`, `ali.OSS`, `ali.RocketMQ` | cylinder database/object storage and stadium messaging cards |
| Connectors | `ali.RoutesTo`, `ali.Connects`, `ali.Publishes`, `ali.Stores` | routed orthogonal connectors |

Rules (`src/packs/cloudext.js`): `ali-cidr` (valid IPv4 CIDR on VPC/vSwitch); `ali-vswitch-vpc` (vSwitch nested inside VPC when VPCs exist).

**Layout & flow:** Supports `arrange: "flow"` via `flowRole`/`zoneOf`, `direction`, `grid` snapping, and `view.layout` pins.

## Left out

Elements outside the Alibaba Cloud subset fall back to plain `Service` cards; styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

## Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

## Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation, `describe()`, and `topology-pulse` motion stories. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

## Tests

`tests/phase4-m3.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
