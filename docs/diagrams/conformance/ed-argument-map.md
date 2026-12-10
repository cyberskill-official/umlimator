# Conformance: Toulmin Argument / Claim-Evidence Map

Release 2026.12.3 (v3 modular pack `@cyberskill/umlimator/org`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ed.argument-map"` is a Toulmin argument and claim-evidence map. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/org` (or loaded on demand via `loadDiagramPack('ed.argument-map')`). The example is [`examples/types/ed-argument-map.json`](../../../examples/types/ed-argument-map.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Claim | `ed.Claim`; props `warrant` | chamfered central thesis card with `CLAIM` badge |
| Reason / Objection / Rebuttal | `ed.Reason`, `ed.Objection`, `ed.Rebuttal` | solid `+` reason card vs dashed `-` objection/rebuttal card |
| Evidence | `ed.Evidence`; props `source`, `citation` | folded-corner document card with source citation |
| Supports / Objects / Cites | `ed.Supports`, `ed.Objects`, `ed.Rebuts`, `ed.Cites` | polarity-coded support (`+`) and objection (`-`) arrows |

Rules (`src/packs/org.js`): `argument-cycle` (argument chains must be acyclic); `argument-evidence` (claims should have supporting reasons or evidence).

**Layout & flow:** Layered argument tree honoring `direction`, `grid` snapping, and `view.layout` pins.

## Left out

External non-standard extensions outside the listed element/line types are flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively.

## Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

## Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

## Tests

`tests/phase4-m8.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
