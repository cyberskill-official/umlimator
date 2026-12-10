# Conformance: the clinical family genogram

Release 2026.12.3 (v3 modular pack `@cyberskill/umlimator/sci`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"sci.genogram"` is a clinical family genogram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sci` (or loaded on demand via `loadDiagramPack('sci.genogram')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/sci-genogram.json`](../../../examples/types/sci-genogram.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Person | `sci.Person`; props `sex`, `age`, `deceased`, `proband`, `affected`, `condition`, `generation`, `tone` | square (male), circle (female), or diamond (unknown) with quadrant fills, deceased strike, and proband arrow |
| Pregnancy | `sci.Pregnancy`; props `generation`, `proband`, `tone` | triangular pregnancy symbol |
| Comment | `uml.Comment` | comment note attached via comment link |
| Marriage / Partnership | `sci.Union`; props `status`, `year` | horizontal union bar with divorce or separation slashes |
| Parent-child | `sci.ParentChild`; props `adopted` | orthogonal pedigree drop connector from union bar to offspring |
| Comment link | `uml.CommentLink` | dashed connector styled for comment link |

Rules (`src/packs/sci.js`): `geno-sex` (person sex must be `M`, `F`, `U`, or `P`); `geno-age` (age must be a non-negative finite number).

**Layout & flow:** Deterministic generational pedigree layout honoring `direction`, `grid` snapping, and `view.layout` pins.

## Left out

Complex consanguineous multi-loop crossings and external HL7 FHIR pedigree extensions outside the listed element/line types are left out or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

## Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

## Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

## Tests

`tests/phase4-m9b.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
