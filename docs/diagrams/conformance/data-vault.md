# Conformance: Data Vault 2.0 (Hub / Link / Satellite)

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/data`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"data.vault"` is a **Data Vault 2.0 ensemble model** (color-coded and stereotype-badged `H` Hubs, `L` Links, `S` Satellites, `PIT` Point-in-Time, `BRG` Bridge, and `STG` Staging tables with hash-key, business-key, and temporal `load_dts` rows). It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/data`. The example is [`examples/types/data-vault.json`](../../../examples/types/data-vault.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Hub | `dv.Hub`; props `businessKey` | cyan-badged `H` table declaring hash and business keys |
| Link | `dv.Link` | orange-badged `L` intersection table |
| Satellite | `dv.Satellite`; props `temporal` | amber-badged `S` temporal attribute table |
| PIT / Bridge / Stage | `dv.PointInTime`, `dv.Bridge`, `dv.Stage` | specialized `PIT`, `BRG`, and `STG` vault tables |
| Connectors | `dv.HubLink`, `dv.SatelliteOf`, `dv.StageLoad` | one-to-many crow's-foot Hub-Link edges and dashed Satellite attachments |

Rules (`src/packs/data.js`): `dv-hub-bk` (Hubs declare a business key or hash key); `dv-sat-parent` (Satellites attach to a Hub or Link).

**Layout & flow:** Deterministic ensemble layout honoring `direction`, `grid` snapping, `view.layout` pins, and `stableFrom` pins.

## Left out

External non-standard vendor extensions outside the listed element/line types are left as plain cards or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

## Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

## Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation, `describe()`, and `hierarchy-unfold` ensemble tours. Contrast meets WCAG 2.2 AA/AAA across all editorial skins.

## Tests

`tests/phase4-m5.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
