# Conformance: the stride threat model

Release 2026.12.2 (v3 modular pack `@cyberskill/umlimator/sec`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"sec.threat-model"` is a stride threat model. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sec` (or loaded on demand via `loadDiagramPack('sec.threat-model')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/sec-threat-model.json`](../../../examples/types/sec-threat-model.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Trust boundary | `sec.TrustBoundary`; props `zone` | drawn as STRIDE threat model trust boundary shape with `var(--um-*)` skin tokens |
| Actor | `sec.Actor` | drawn as STRIDE threat model actor shape with `var(--um-*)` skin tokens |
| Process | `sec.Process` | drawn as STRIDE threat model process shape with `var(--um-*)` skin tokens |
| Data store | `sec.DataStore` | drawn as STRIDE threat model data store shape with `var(--um-*)` skin tokens |
| Asset | `sec.Asset` | drawn as STRIDE threat model asset shape with `var(--um-*)` skin tokens |
| Threat | `sec.Threat`; props `stride`, `severity`, `mitigated` | drawn as STRIDE threat model threat shape with `var(--um-*)` skin tokens |
| Mitigation | `sec.Mitigation` | drawn as STRIDE threat model mitigation shape with `var(--um-*)` skin tokens |
| Data Flow | `sec.DataFlow`; props `protocol`, `encrypted`, `authenticated` | routed connector styled for data flow |
| Attack Path | `sec.AttackPath` | routed connector styled for attack path |
| Mitigates | `sec.Mitigates` | routed connector styled for mitigates |

Rules (`src/packs/sec.js`): `stride-category` (threats specify a valid STRIDE category (S/T/R/I/D/E)); `trust-boundary-crossing` (data flows crossing trust boundaries should be encrypted and authenticated); `unmitigated-threat` (critical/high threats should link to a mitigation or be marked mitigated).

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
