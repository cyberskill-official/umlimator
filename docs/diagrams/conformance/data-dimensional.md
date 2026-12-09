# Conformance: dimensional star & snowflake schema

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/data`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"data.dimensional"` is a **dimensional star or snowflake warehouse schema** (central Fact table with grain and measures radiating to conformed Dimension, Outrigger, and Bridge tables with crow's-foot PK/FK joins). It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/data` (or loaded on demand via `loadDiagramPack('data.dimensional')`); `lib/umlimator.js` draws it as plain cards with a warning. The example is [`examples/types/data-dimensional.json`](../../../examples/types/data-dimensional.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Schema | `data.Schema` | container enclosing dimensional warehouse tables |
| Fact table | `data.FactTable`; props `grain` | chamfered central table with star tag, grain line, FK and measure rows |
| Dimension table | `data.DimensionTable`; props `scd` | octagonal dimension table with PK and descriptive attribute rows |
| Outrigger table | `data.OutriggerTable` | normalized snowflake sub-dimension table |
| Bridge table | `data.BridgeTable` | many-to-many bridge table |
| Fact / Snowflake / Bridge joins | `data.FactJoin`, `data.SnowflakeJoin`, `data.BridgeJoin` | crow's-foot many-to-one connectors (dashed for snowflake outriggers) |

Rules (`src/packs/data.js`): `dim-fact-present` (dimensional schema includes a Fact table); `dim-join-target` (dimension and outrigger tables join into the star/snowflake schema).

**Layout & flow:** Deterministic star/snowflake layout honoring `direction`, `grid` snapping, `view.layout` pins, and `stableFrom` pins.

## Left out

External non-standard vendor extensions outside the listed element/line types are left as plain cards or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

## Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

## Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation, `describe()`, and `hierarchy-unfold` story tours. Contrast meets WCAG 2.2 AA/AAA across all editorial skins.

## Tests

`tests/phase4-m5.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
