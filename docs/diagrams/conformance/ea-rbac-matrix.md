# Conformance: the rbac access matrix

Release 2026.12.3 (v3 modular pack `@cyberskill/umlimator/ea`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ea.rbac-matrix"` is a rbac access matrix. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/ea` (or loaded on demand via `loadDiagramPack('ea.rbac-matrix')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/ea-rbac-matrix.json`](../../../examples/types/ea-rbac-matrix.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Subject / Role | `ea.Subject`; props `scope` | drawn as RBAC access matrix subject / role shape with `var(--um-*)` skin tokens |
| Resource | `ea.Resource`; props `classification` | drawn as RBAC access matrix resource shape with `var(--um-*)` skin tokens |
| Permission | `ea.Permission`; props `effect`, `actions` | routed connector styled for permission |

Rules (`src/packs/ea.js`): `rbac-effect` (permission effect is allow or deny); `rbac-ends` (permissions run from a subject/role to a resource).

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
