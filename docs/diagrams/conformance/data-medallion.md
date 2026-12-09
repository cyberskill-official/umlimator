# Conformance: the lakehouse medallion architecture

Release 2026.12.2 (v3 modular pack `@cyberskill/umlimator/data`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"data.medallion"` is a lakehouse medallion architecture. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/data` (or loaded on demand via `loadDiagramPack('data.medallion')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/data-medallion.json`](../../../examples/types/data-medallion.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Zone | `data.Zone`; props `tier` | drawn as lakehouse medallion architecture zone shape with `var(--um-*)` skin tokens |
| Source | `data.Source` | drawn as lakehouse medallion architecture source shape with `var(--um-*)` skin tokens |
| Bronze table | `data.BronzeTable`; props `format`, `owner` | drawn as lakehouse medallion architecture bronze table shape with `var(--um-*)` skin tokens |
| Silver table | `data.SilverTable`; props `format`, `sla` | drawn as lakehouse medallion architecture silver table shape with `var(--um-*)` skin tokens |
| Gold table | `data.GoldTable`; props `format`, `sla` | drawn as lakehouse medallion architecture gold table shape with `var(--um-*)` skin tokens |
| Quality policy | `data.QualityPolicy`; props `rules`, `onFail` | drawn as lakehouse medallion architecture quality policy shape with `var(--um-*)` skin tokens |
| Ingests | `data.Ingests` | routed connector styled for ingests |
| Transforms | `data.Transforms` | routed connector styled for transforms |
| Enforces quality | `data.EnforcesQuality` | routed connector styled for enforces quality |
| Publishes | `data.Publishes` | routed connector styled for publishes |

Rules (`src/packs/data.js`): `medallion-direction` (lakehouse data flows forward from Source -> Bronze -> Silver -> Gold); `medallion-quality` (Silver and Gold tables have a linked quality policy or upstream transform).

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
