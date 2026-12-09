# Conformance: the MITRE ATT&CK matrix

Release 2026.12.2 (v3 modular pack `@cyberskill/umlimator/sec`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"sec.attack-matrix"` is a MITRE ATT&CK matrix coverage view. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sec` (or loaded on demand via `loadDiagramPack('sec.attack-matrix')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/sec-attack-matrix.json`](../../../examples/types/sec-attack-matrix.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Tactic | `sec.Tactic`; props `tacticId`, `order` | chamfered column header card with `sec.mitre` glyph |
| Technique | `sec.Technique`; props `techniqueId`, `coverage`, `detections` | heatmap cell tinted by coverage (`covered`/`partial`/`gap`) with detection dot |
| Sub-technique | `sec.SubTechnique`; props `techniqueId`, `coverage`, `detections` | heatmap cell linked under its tactic column |
| Kill chain | `sec.KillChain` | routed adversary progression arrow across tactic columns |
| Detects | `sec.Detects` | dashed green detection telemetry edge |

Rules (`src/packs/sec.js`): `mitre-coverage` (technique coverage must be covered, partial, or gap); `mitre-technique-id` (techniqueId should follow MITRE ATT&CK format T1xxx or T1xxx.xxx).

**Layout & flow:** Columnar tactic matrix honoring `direction`, `grid` snapping, and `view.layout` pins.

## Left out

External ATT&CK STIX bundle ingestion is out of scope for core rendering. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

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
