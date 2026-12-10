# Conformance: the service blueprint

Release 2026.12.3 (v3 modular pack `@cyberskill/umlimator/ops`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ops.service-blueprint"` is a service blueprint. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/ops` (or loaded on demand via `loadDiagramPack('ops.service-blueprint')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/ops-service-blueprint.json`](../../../examples/types/ops-service-blueprint.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Physical Evidence | `ops.Evidence` | drawn as service blueprint physical evidence shape with `var(--um-*)` skin tokens |
| Customer Actions | `ops.CustomerAction` | drawn as service blueprint customer actions shape with `var(--um-*)` skin tokens |
| Frontstage (Onstage) | `ops.FrontstageAction`; props `touchpoint`, `failPoint` | drawn as service blueprint frontstage (onstage) shape with `var(--um-*)` skin tokens |
| Backstage | `ops.BackstageAction`; props `system`, `failPoint` | drawn as service blueprint backstage shape with `var(--um-*)` skin tokens |
| Support Processes | `ops.SupportProcess` | drawn as service blueprint support processes shape with `var(--um-*)` skin tokens |
| Interaction | `ops.Interaction` | routed connector styled for interaction |
| Support Flow | `ops.SupportFlow` | routed connector styled for support flow |
| Fail Point | `ops.FailPoint` | routed connector styled for fail point |

Rules (`src/packs/ops.js`): `blueprint-failpoint` (fail points identify a mitigation or recovery path); `blueprint-layers` (blueprint steps follow service blueprint tiers).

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
