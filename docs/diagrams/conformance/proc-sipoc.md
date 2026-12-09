# Conformance: Six Sigma SIPOC diagram

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/proc`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"proc.sipoc"` is a **Six Sigma SIPOC diagram** (five synchronized columns for Supplier, Input, Process, Output, and Customer with chevron column headers and cross-column handoff flows). It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/proc`. The example is [`examples/types/proc-sipoc.json`](../../../examples/types/proc-sipoc.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Supplier / Input / Process / Output / Customer | `sipoc.Supplier`, `sipoc.Input`, `sipoc.Process`, `sipoc.Output`, `sipoc.Customer`; props `spec` | stage cards aligned inside 5 chevron-headed SIPOC columns |
| Flow / Feedback | `sipoc.Flow`, `sipoc.Feedback` | orthogonal cross-column arrows (dashed for feedback) |

Rules (`src/packs/proc.js`): `sipoc-five-columns` (all 5 SIPOC columns populated); `sipoc-forward-flow` (standard flows progress S -> I -> P -> O -> C).

**Layout & flow:** Synchronized 5-column layout honoring `direction`, `grid` snapping, `view.layout` pins, and `stableFrom` pins.

## Left out

External non-standard vendor extensions outside the listed element/line types are left as plain cards or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

## Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

## Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation, `describe()`, and `timeline-sweep` column tours. Contrast meets WCAG 2.2 AA/AAA across all editorial skins.

## Tests

`tests/phase4-m5.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
