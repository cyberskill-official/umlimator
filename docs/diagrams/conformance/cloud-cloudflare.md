# Conformance: the Cloudflare Edge & Workers architecture

Release 2026.12.3 (v3 modular pack `@cyberskill/umlimator/cloudext`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"cloud.cloudflare"` is a Cloudflare Edge & Workers architecture diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/cloudext` (or loaded on demand via `loadDiagramPack('cloud.cloudflare')`); `lib/umlimator.js` draws it as plain cards with a warning. The example is [`examples/types/cloud-cloudflare.json`](../../../examples/types/cloud-cloudflare.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Edge POP / Zero Trust | `cf.EdgePOP`, `cf.ZeroTrust`; props `colo` | dashed or wavy edge POP zone frame with Cloudflare glyph |
| Client / WAF | `cf.Client`, `cf.WAF` | actor silhouette and shield perimeter cards |
| Worker / Durable Object | `cf.Worker`, `cf.DurableObject`; props `route`, `binding`, `colo` | chamfer and double-wall edge compute cards with colo/binding pill |
| KV / R2 / D1 / Queue | `cf.KV`, `cf.R2`, `cf.D1`, `cf.Queue` | cylinder storage and stadium queue cards |
| Tunnel / Origin | `cf.Tunnel`, `cf.Origin`; props `tier` | hex tunnel and wireframe origin cards |
| Connectors | `cf.Routes`, `cf.Invokes`, `cf.Reads`, `cf.Writes`, `cf.TunnelsTo` | routed connectors with packet-flow animation |

Rules (`src/packs/cloudext.js`): `cf-tunnel-origin` (Cloudflare Tunnel routes to a downstream Origin); `cf-worker-binding` (Worker route/binding metadata).

**Layout & flow:** Supports `arrange: "flow"` via `flowRole`/`zoneOf`, `direction`, `grid` snapping, and `view.layout` pins.

## Left out

Elements outside the Cloudflare subset fall back to plain `Worker` cards; styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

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
