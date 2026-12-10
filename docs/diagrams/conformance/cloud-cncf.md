# Conformance: the CNCF cloud-native stack

Release 2026.12.3 (v3 modular pack `@cyberskill/umlimator/cloudext`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"cloud.cncf"` is a CNCF Cloud-Native Landscape stack diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/cloudext` (or loaded on demand via `loadDiagramPack('cloud.cncf')`); `lib/umlimator.js` draws it as plain cards with a warning. The example is [`examples/types/cloud-cncf.json`](../../../examples/types/cloud-cncf.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Cluster / Layer | `cncf.Cluster`, `cncf.Layer`; props `layer` | clustered stack layer frames with CNCF glyph |
| Ingress / Service Mesh | `cncf.Ingress`, `cncf.Mesh`; props `maturity`, `project` | gateway window and hex mesh cards |
| Runtime / Observability / GitOps | `cncf.Runtime`, `cncf.Observability`, `cncf.GitOps` | chamfer, octagon, and folded-doc cards with maturity pill |
| Storage / Messaging | `cncf.Storage`, `cncf.Messaging` | cylinder storage and stadium messaging cards |
| Connectors | `cncf.RoutesTo`, `cncf.Scrapes`, `cncf.Schedules`, `cncf.Deploys`, `cncf.Persists` | routed orthogonal connectors |

Rules (`src/packs/cloudext.js`): `cncf-maturity` (`maturity` is `graduated`, `incubating`, or `sandbox`).

**Layout & flow:** Supports `arrange: "flow"` via `flowRole`/`zoneOf`, `direction`, `grid` snapping, and `view.layout` pins.

## Left out

Elements outside the CNCF subset fall back to plain `Project` cards; styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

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
