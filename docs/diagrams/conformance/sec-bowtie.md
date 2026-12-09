# Conformance: the Bow-Tie risk analysis

Release 2026.12.2 (v3 modular pack `@cyberskill/umlimator/sec`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"sec.bowtie"` is a Bow-Tie risk and barrier analysis diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sec` (or loaded on demand via `loadDiagramPack('sec.bowtie')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/sec-bowtie.json`](../../../examples/types/sec-bowtie.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Threat source | `sec.ThreatSource`; props `likelihood` | left-wing chamfered threat card with likelihood tag |
| Preventive barrier | `sec.PreventiveBarrier`; props `effectiveness` | barrier rectangle with effectiveness gauge bar |
| Hazard knot | `sec.HazardKnot`; props `rate` | central beveled octagon top-event knot with inner ring |
| Recovery barrier | `sec.RecoveryBarrier`; props `effectiveness` | right-wing mitigation barrier with effectiveness gauge bar |
| Consequence | `sec.Consequence`; props `severity` | right-wing chamfered consequence card with severity tag |
| Escalation path | `sec.EscalationPath` | routed left-wing threat-to-knot connector |
| Consequence path | `sec.ConsequencePath` | routed right-wing knot-to-consequence connector |

Rules (`src/packs/sec.js`): `bowtie-hazard` (Bow-Tie diagram should include a central HazardKnot top event); `bowtie-effectiveness` (barrier effectiveness must be between 0 and 1 or 0..100).

**Layout & flow:** Symmetrical 5-stage Bow-Tie layout honoring `direction`, `grid` snapping, and `view.layout` pins.

## Left out

LOPA quantitative risk frequency integration is not auto-summed. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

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
