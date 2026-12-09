# Conformance: the canary & traffic split mesh

Release 2026.12.2 (v3 modular pack `@cyberskill/umlimator/devops`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"devops.traffic-mesh"` is a canary, blue/green & traffic split mesh diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/devops` (or loaded on demand via `loadDiagramPack('devops.traffic-mesh')`); `lib/umlimator.js` draws it as plain cards with a warning. The example is [`examples/types/devops-traffic-mesh.json`](../../../examples/types/devops-traffic-mesh.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Ingress / Splitter | `mesh.Ingress`, `mesh.Splitter` | stadium ingress and hex traffic weight splitter |
| Service / Pod | `mesh.Service`, `mesh.Pod`; props `version`, `weight`, `replicas` | chamfer/octagon backend cards with proportional split gauge bar |
| Shadow | `mesh.Shadow` | dashed folded-doc shadow mirror receiver |
| Connectors | `mesh.Routes`, `mesh.Split`, `mesh.Mirror`; props `weight` | weighted traffic paths and dashed async mirror edge |

Rules (`src/packs/devops.js`): `mesh-split-sum` (outbound `mesh.Split` weights from a Splitter sum to 100%).

**Layout & flow:** Supports `arrange: "flow"` via `flowRole`/`zoneOf`, `direction`, `grid` snapping, and `view.layout` pins.

## Left out

Elements outside the traffic mesh subset fall back to plain `Service` cards; styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

## Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

## Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation, `describe()`, interactive `trace` simulation, and `packet-flow` motion stories. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

## Tests

`tests/phase4-m3.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
