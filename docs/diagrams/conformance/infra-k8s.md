# Conformance: the kubernetes architecture

Release 2026.12.3 (v3 modular pack `@cyberskill/umlimator/sec`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"infra.k8s"` is a kubernetes architecture. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sec` (or loaded on demand via `loadDiagramPack('infra.k8s')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/infra-k8s.json`](../../../examples/types/infra-k8s.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Cluster | `k8s.Cluster` | drawn as Kubernetes architecture cluster shape with `var(--um-*)` skin tokens |
| Namespace | `k8s.Namespace` | drawn as Kubernetes architecture namespace shape with `var(--um-*)` skin tokens |
| Ingress | `k8s.Ingress` | drawn as Kubernetes architecture ingress shape with `var(--um-*)` skin tokens |
| Service | `k8s.Service`; props `serviceType` | drawn as Kubernetes architecture service shape with `var(--um-*)` skin tokens |
| Deployment | `k8s.Deployment`; props `replicas`, `image` | drawn as Kubernetes architecture deployment shape with `var(--um-*)` skin tokens |
| Stateful set | `k8s.StatefulSet` | drawn as Kubernetes architecture stateful set shape with `var(--um-*)` skin tokens |
| Pod | `k8s.Pod` | drawn as Kubernetes architecture pod shape with `var(--um-*)` skin tokens |
| HPA | `k8s.HPA`; props `minReplicas`, `maxReplicas` | drawn as Kubernetes architecture hpa shape with `var(--um-*)` skin tokens |
| PVC | `k8s.PVC`; props `size` | drawn as Kubernetes architecture pvc shape with `var(--um-*)` skin tokens |
| Config map | `k8s.ConfigMap` | drawn as Kubernetes architecture config map shape with `var(--um-*)` skin tokens |
| Secret | `k8s.Secret` | drawn as Kubernetes architecture secret shape with `var(--um-*)` skin tokens |
| Routes to | `k8s.RoutesTo`; props `port` | routed connector styled for routes to |
| Selects | `k8s.Selects` | routed connector styled for selects |
| Mounts | `k8s.Mounts` | routed connector styled for mounts |
| Scales | `k8s.Scales` | routed connector styled for scales |
| Reads | `k8s.Reads` | routed connector styled for reads |

Rules (`src/packs/sec.js`): `k8s-hpa-bounds` (HPA minReplicas must not exceed maxReplicas); `k8s-namespace` (workload pods/deployments belong in a namespace when namespaces are present).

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
