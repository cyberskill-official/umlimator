# Conformance: case management (CMMN)

Release 2026.12.2 (v3 modular pack `@cyberskill/umlimator/proc`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"proc.cmmn"` is a **Case Management Model and Notation (CMMN) diagram** (outer CasePlanModel folder frame, Stage containers, Human/Process/Case Tasks, Milestones, Event Listeners, Discretionary dashed items, and hollow Entry / filled Exit Sentry diamond criteria). It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/proc`. The example is [`examples/types/proc-cmmn.json`](../../../examples/types/proc-cmmn.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| CasePlanModel / Stage | `cmmn.CasePlanModel`, `cmmn.Stage` | outer folder frame and stage containers |
| Tasks | `cmmn.HumanTask`, `cmmn.ProcessTask`, `cmmn.CaseTask`; props `role`, `discretionary` | role/glyph-badged task cards (dashed when discretionary) |
| Milestone / Listener | `cmmn.Milestone`, `cmmn.EventListener`; props `condition` | stadium milestone pill and double-ring event listener |
| Sentries / Discretionary | `cmmn.EntrySentry`, `cmmn.ExitSentry`, `cmmn.Discretionary`, `cmmn.OnPart` | hollow entry diamond, filled exit diamond, and dashed discretionary links |

Rules (`src/packs/proc.js`): `cmmn-case-plan` (case items reside inside a CasePlanModel or Stage when present); `cmmn-sentry-target` (sentries connect valid case plan items).

**Layout & flow:** Deterministic case container layout honoring `direction`, `grid` snapping, `view.layout` pins, and `stableFrom` pins.

## Left out

External non-standard vendor extensions outside the listed element/line types are left as plain cards or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

## Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

## Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation, `describe()`, and `state-transition` case tours. Contrast meets WCAG 2.2 AA/AAA across all editorial skins.

## Tests

`tests/phase4-m5.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
