# Conformance: the Oracle Cloud (OCI) architecture

Release 2026.12.2 (v3 modular pack `@cyberskill/umlimator/cloudext`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"cloud.oci"` is an Oracle Cloud Infrastructure (OCI) architecture diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/cloudext` (or loaded on demand via `loadDiagramPack('cloud.oci')`); `lib/umlimator.js` draws it as plain cards with a warning. The example is [`examples/types/cloud-oci.json`](../../../examples/types/cloud-oci.json).

## The subset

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

## Left out

Elements outside the OCI subset fall back to plain `Service` cards; styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

## Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

## Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation, `describe()`, and semantic `topology-pulse` motion stories. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

## Tests

`tests/phase4-m3.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
