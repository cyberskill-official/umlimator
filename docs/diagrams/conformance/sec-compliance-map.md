# Conformance: the compliance control crosswalk

Release 2026.12.3 (v3 modular pack `@cyberskill/umlimator/sec`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"sec.compliance-map"` is a compliance control crosswalk diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sec` (or loaded on demand via `loadDiagramPack('sec.compliance-map')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/sec-compliance-map.json`](../../../examples/types/sec-compliance-map.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Framework | `sec.Framework`; props `version` | dashed cyan framework boundary enclosing framework clauses |
| Framework control | `sec.FrameworkControl`; props `controlId` | stadium clause card tagged with framework control ID |
| Normalized control | `sec.NormalizedControl`; props `status`, `owner` | chamfered unified control card with audit status badge |
| Evidence | `sec.Evidence`; props `artifactType`, `collectedAt` | folded document card for collected audit artifacts |
| Maps to | `sec.MapsTo` | routed crosswalk mapping arrow |
| Evidences | `sec.Evidences` | dashed green evidence link |

Rules (`src/packs/sec.js`): `compliance-status` (normalized control status must be verified, in-progress, or gap); `compliance-evidence` (verified normalized controls should link to at least one `sec.Evidence` artifact).

**Layout & flow:** Supports `arrange: "flow"` via `flowRole`/`zoneOf`, `direction`, `grid` snapping, and `stableFrom` pins.

## Left out

OSCAL JSON/XML export is left to external GRC pipelines. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

## Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

## Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

## Tests

`tests/phase4-m4.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
