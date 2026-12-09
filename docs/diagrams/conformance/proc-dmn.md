# Conformance: DMN decision requirements & decision table

Release 2026.12.2 (v3 modular pack `@cyberskill/umlimator/proc`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"proc.dmn"` is a **Decision Model and Notation (DMN) Decision Requirements Diagram (DRD) and Hit-Policy Decision Table** (Decision boxes, Input Data ovals, Knowledge Sources, Business Knowledge Models, requirement edges, and an integrated bottom Hit-Policy Decision Table grid). It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/proc`. The example is [`examples/types/proc-dmn.json`](../../../examples/types/proc-dmn.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Decision | `dmn.Decision`; props `hitPolicy`, `output`, `inputs`, `rules` | rectangular decision node with hit-policy badge and bottom decision table |
| Input Data | `dmn.InputData` | stadium oval input node |
| Knowledge Source | `dmn.KnowledgeSource`; props `source` | folded document authority source |
| Business Knowledge Model | `dmn.BusinessKnowledgeModel` | clipped-corner BKM box |
| Text Annotation | `dmn.TextAnnotation` | open bracket annotation |
| Requirements | `dmn.InformationRequirement`, `dmn.KnowledgeRequirement`, `dmn.AuthorityRequirement` | solid, dashed open, and dashed circle requirement connectors |

Rules (`src/packs/proc.js`): `dmn-hit-policy` (hitPolicy is a valid DMN code); `dmn-decision-inputs` (decisions receive at least one requirement).

**Layout & flow:** Deterministic DRD + decision table layout honoring `direction`, `grid` snapping, `view.layout` pins, and `stableFrom` pins.

## Left out

External non-standard vendor extensions outside the listed element/line types are left as plain cards or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

## Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

## Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation, `describe()`, and `hierarchy-unfold` tours. Contrast meets WCAG 2.2 AA/AAA across all editorial skins.

## Tests

`tests/phase4-m5.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
