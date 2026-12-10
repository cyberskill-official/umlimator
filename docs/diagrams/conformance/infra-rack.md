# Conformance: the datacenter rack elevation

Release 2026.12.3 (v3 modular pack `@cyberskill/umlimator/sec`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"infra.rack"` is a datacenter rack elevation. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sec` (or loaded on demand via `loadDiagramPack('infra.rack')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/infra-rack.json`](../../../examples/types/infra-rack.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Rack Cabinet | `rack.Cabinet`; props `totalU`, `location` | drawn as datacenter rack elevation rack cabinet shape with `var(--um-*)` skin tokens |
| Rack Device | `rack.Device`; props `deviceType`, `uStart`, `uHeight`, `powerW` | drawn as datacenter rack elevation rack device shape with `var(--um-*)` skin tokens |
| Physical Link | `rack.Link`; props `speed`, `media` | routed connector styled for physical link |

Rules (`src/packs/sec.js`): `rack-u-bounds` (rack device U range fits within cabinet totalU (1..totalU)); `rack-u-overlap` (two devices in the same rack cabinet cannot occupy overlapping U slots).

**Layout & flow:** Deterministic specialized pack geometry honoring `direction`, `grid` snapping, and `stableFrom` pins.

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
