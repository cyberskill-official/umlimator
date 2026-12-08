---
title: "Kubernetes architecture"
description: "Kubernetes cluster, namespaces, ingress, services, deployments, HPAs and PVCs: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Kubernetes architecture

<p class="ex-lead">Kubernetes cluster, namespaces, ingress, services, deployments, HPAs and PVCs. A bookshop production Kubernetes namespace with Ingress routing to a Service, Deployment, HPA autoscaler and persistent volume claim. The page below opens on it, <a href="/umlimator/examples/types/infra-k8s.html#view=k8s" target="_self">Kubernetes production</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/infra-k8s.html" title="Kubernetes architecture, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/infra-k8s.html" target="_self">Open full screen<span class="visually-hidden"> (Kubernetes)</span></a><a href="/umlimator/examples/types/infra-k8s.pdf" target="_self">PDF<span class="visually-hidden"> (Kubernetes)</span></a><a href="/umlimator/examples/types/infra-k8s.json" target="_self">Model<span class="visually-hidden"> (Kubernetes)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Namespace box enclosing all workload resources</li>
<li>Ingress routing to Service on port 443</li>
<li>Service selecting Deployment with replica and image metadata</li>
<li>HPA min/max replica bounds and PVC storage mount</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'infra.k8s'`.

| Type | Values |
|---|---|
| `InfraK8sElementType` | `k8s.Cluster`, `k8s.Namespace`, `k8s.Ingress`, `k8s.Service`, `k8s.Deployment`, `k8s.StatefulSet`, `k8s.Pod`, `k8s.HPA`, `k8s.PVC`, `k8s.ConfigMap`, `k8s.Secret` |
| `InfraK8sLineType` | `k8s.RoutesTo`, `k8s.Selects`, `k8s.Mounts`, `k8s.Scales`, `k8s.Reads` |
| `k8s.Service` | `serviceType` |
| `k8s.Deployment` | `replicas`, `image` |
| `k8s.HPA` | `minReplicas`, `maxReplicas` |
| `k8s.PVC` | `size` |
| `k8s.RoutesTo` | `port` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/infra-k8s.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/sec`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"infra.k8s"` is a kubernetes architecture. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sec` (or loaded on demand via `loadDiagramPack('infra.k8s')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/infra-k8s.json`](../../examples/types/infra-k8s.json).

### The subset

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
