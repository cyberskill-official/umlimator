# Conformance: the data product integration hub

Release 2026.12.2 (v3 modular pack `@cyberskill/umlimator/data`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"data.dp-integration"` is a data product integration hub. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/data` (or loaded on demand via `loadDiagramPack('data.dp-integration')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/data-dp-integration.json`](../../../examples/types/data-dp-integration.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Source system | `data.SourceSystem`; props `owner` | drawn as data product integration hub source system shape with `var(--um-*)` skin tokens |
| Ingestion pipeline | `data.IngestionPipeline` | drawn as data product integration hub ingestion pipeline shape with `var(--um-*)` skin tokens |
| Data product | `data.DataProduct`; props `domain`, `sla`, `owner`, `contract` | drawn as data product integration hub data product shape with `var(--um-*)` skin tokens |
| Catalog | `data.Catalog` | drawn as data product integration hub catalog shape with `var(--um-*)` skin tokens |
| Consumer | `data.Consumer`; props `owner` | drawn as data product integration hub consumer shape with `var(--um-*)` skin tokens |
| Stream | `data.Stream` | routed connector styled for stream |
| Batch | `data.Batch` | routed connector styled for batch |
| API | `data.API` | routed connector styled for api |
| Contract | `data.Contract` | routed connector styled for contract |

Rules (`src/packs/data.js`): `dp-contract` (every Data Product declares an owner or SLA); `dp-flow` (sources and consumers connect to the integration hub).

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
