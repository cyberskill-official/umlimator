# Conformance: the hybrid & multi-cloud interconnect

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/cloudext`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"cloud.hybrid"` is a hybrid and multi-cloud interconnect architecture diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/cloudext` (or loaded on demand via `loadDiagramPack('cloud.hybrid')`); `lib/umlimator.js` draws it as plain cards with a warning. The example is [`examples/types/cloud-hybrid.json`](../../../examples/types/cloud-hybrid.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| On-Prem DC / Cloud Zone | `hybrid.OnPremDC`, `hybrid.CloudZone`; props `provider` | double-wall on-prem DC and dashed cloud zone containers |
| Interconnect / BGP Peer | `hybrid.Interconnect`, `hybrid.BGPPeer`; props `bandwidth`, `sla`, `asn`, `redundant` | hex interconnect and octagon BGP cards with SLA/ASN badge |
| DNS / Gateway | `hybrid.DNS`, `hybrid.Gateway` | stadium DNS and wireframe transit gateway cards |
| Workload / Database | `hybrid.Workload`, `hybrid.Database` | chamfer workload and cylinder database cards |
| Connectors | `hybrid.DirectLink`, `hybrid.Replicates`, `hybrid.BGP`, `hybrid.Failover`, `hybrid.RoutesTo` | redundant double-rail direct links and failover connectors |

Rules (`src/packs/cloudext.js`): `hybrid-asn` (BGP ASN must be a positive integer); `hybrid-redundancy` (Direct interconnect links specify redundancy or SLA).

**Layout & flow:** Supports `arrange: "flow"` via `flowRole`/`zoneOf`, `direction`, `grid` snapping, and `view.layout` pins.

## Left out

Elements outside the hybrid interconnect subset fall back to plain `Workload` cards; styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

## Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

## Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation, `describe()`, and `packet-flow` motion stories. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

## Tests

`tests/phase4-m3.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
