# Conformance: the facility & datacenter floorplan

Release 2026.12.3 (v3 modular pack `@cyberskill/umlimator/cloudext`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"infra.floorplan"` is a facility and data center floorplan diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/cloudext` (or loaded on demand via `loadDiagramPack('infra.floorplan')`); `lib/umlimator.js` draws it as plain cards with a warning. The example is [`examples/types/infra-floorplan.json`](../../../examples/types/infra-floorplan.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Room | `dc.Room`; props `widthM`, `depthM` | architectural double-line wall container with dimension ticks |
| Door | `dc.Door` | architectural door leaf and quarter-circle swing arc |
| Aisle | `dc.Aisle`; props `aisle` (`cold`, `hot`) | thermal containment aisle corridor with airflow indicator |
| Rack Row / Rack | `dc.RackRow`, `dc.Rack`; props `racks`, `kw` | rack bay partitions with front intake accent bar |
| CRAC | `dc.CRAC`; props `tons` | cooling unit with fan/coil glyph and tonnage label |
| PDU / UPS | `dc.PDU`, `dc.UPS`; props `kw` | electrical distribution unit with power accent symbol |
| Connectors | `dc.Airflow`, `dc.PowerFeed`, `dc.FiberTrunk` | routed airflow, power feed, and fiber trunk paths |

Rules (`src/packs/cloudext.js`): `floorplan-cooling` (floorplans with racks include at least one CRAC unit); `floorplan-power` (floorplans with racks include PDU or UPS distribution).

**Layout & flow:** Supports `arrange: "flow"` via `flowRole`/`zoneOf`, `direction`, `grid` snapping, and `view.layout` pins.

## Left out

Elements outside the floorplan subset fall back to plain `Rack Row` cards; styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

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
