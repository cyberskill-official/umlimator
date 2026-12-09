# Conformance: the chemical reaction flow

Release 2026.12.2 (v3 modular pack `@cyberskill/umlimator/sci`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"sci.chem"` is a chemical reaction flow. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sci` (or loaded on demand via `loadDiagramPack('sci.chem')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/sci-chem.json`](../../../examples/types/sci-chem.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Molecule | `sci.Molecule`; props `formula`, `ring`, `stoich`, `tone` | chamfered molecule card with self-contained skeletal ring/chain SVG and stoichiometry pill |
| Reagent / Catalyst | `sci.Reagent`; props `formula`, `role`, `tone` | reagent card with catalyst glyph and formula badge |
| Lab operation | `sci.LabStep`; props `temp`, `yield`, `tone` | reaction step card in the synthesis pipeline |
| Comment | `uml.Comment` | comment note attached via comment link |
| Reaction | `sci.Reaction`; props `catalyst`, `temp`, `solvent`, `yield`, `reversible` | reaction arrow annotated with catalyst, temperature/solvent conditions, and yield `%` pill |
| Byproduct | `sci.SideProduct` | dashed byproduct connector |
| Comment link | `uml.CommentLink` | dashed connector styled for comment link |

Rules (`src/packs/sci.js`): `chem-yield` (reaction yield must be between 0 and 100%); `chem-stoich` (stoichiometric coefficient must be a positive finite number).

**Layout & flow:** Deterministic left-to-right or top-down synthesis pipeline honoring `direction`, `grid` snapping, and `view.layout` pins.

## Left out

Full SMILES/MOLfile 2D coordinate solvers and unregistered `sci.mol-struct` extensions are omitted; all molecular ring geometry is self-contained inside `sci.chem`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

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
