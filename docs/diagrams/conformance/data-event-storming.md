# Conformance: the event storming workshop

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/data`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"data.event-storming"` is a event storming workshop. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/data` (or loaded on demand via `loadDiagramPack('data.event-storming')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/data-event-storming.json`](../../../examples/types/data-event-storming.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Bounded context | `es.BoundedContext` | drawn as event storming workshop bounded context shape with `var(--um-*)` skin tokens |
| Domain event | `es.DomainEvent`; props `notes` | drawn as event storming workshop domain event shape with `var(--um-*)` skin tokens |
| Command | `es.Command`; props `notes` | drawn as event storming workshop command shape with `var(--um-*)` skin tokens |
| Aggregate | `es.Aggregate`; props `notes` | drawn as event storming workshop aggregate shape with `var(--um-*)` skin tokens |
| Actor | `es.Actor`; props `notes` | drawn as event storming workshop actor shape with `var(--um-*)` skin tokens |
| Policy | `es.Policy`; props `notes` | drawn as event storming workshop policy shape with `var(--um-*)` skin tokens |
| Read model | `es.ReadModel`; props `notes` | drawn as event storming workshop read model shape with `var(--um-*)` skin tokens |
| External system | `es.ExternalSystem`; props `notes` | drawn as event storming workshop external system shape with `var(--um-*)` skin tokens |
| Hotspot | `es.Hotspot`; props `notes` | drawn as event storming workshop hotspot shape with `var(--um-*)` skin tokens |
| Causal Flow | `es.Flow` | routed connector styled for causal flow |

Rules (`src/packs/data.js`): `es-hotspot-label` (every hotspot sticky explains the question or risk); `es-policy-flow` (every policy should connect a triggering event to a resulting command).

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
