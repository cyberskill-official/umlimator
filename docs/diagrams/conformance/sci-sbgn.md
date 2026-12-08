# Conformance: the sbgn biological pathway

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/sci`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"sci.sbgn"` is a sbgn biological pathway. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sci` (or loaded on demand via `loadDiagramPack('sci.sbgn')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/sci-sbgn.json`](../../../examples/types/sci-sbgn.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Macromolecule | `sci.Macromolecule` | drawn as SBGN biological pathway macromolecule shape with `var(--um-*)` skin tokens |
| Simple chemical | `sci.SimpleChemical` | drawn as SBGN biological pathway simple chemical shape with `var(--um-*)` skin tokens |
| Process | `sci.Process` | drawn as SBGN biological pathway process shape with `var(--um-*)` skin tokens |
| Complex | `sci.Complex` | drawn as SBGN biological pathway complex shape with `var(--um-*)` skin tokens |
| Compartment | `sci.Compartment`; props `notation` | drawn as SBGN biological pathway compartment shape with `var(--um-*)` skin tokens |
| Nucleic acid | `sci.NucleicAcidFeature` | drawn as SBGN biological pathway nucleic acid shape with `var(--um-*)` skin tokens |
| Phenotype | `sci.Phenotype` | drawn as SBGN biological pathway phenotype shape with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | drawn as SBGN biological pathway comment shape with `var(--um-*)` skin tokens |
| Consumption | `sci.Consumption` | routed connector styled for consumption |
| Production | `sci.Production` | routed connector styled for production |
| Catalysis | `sci.Catalysis` | routed connector styled for catalysis |
| Inhibition | `sci.Inhibition` | routed connector styled for inhibition |
| Modulation | `sci.Modulation` | routed connector styled for modulation |
| Stimulation | `sci.Stimulation` | routed connector styled for stimulation |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/sci.js`): `sbgn-process` (each SBGN process node should have consumption and production arcs); `sbgn-catalysis` (catalysis arcs in PD mode should target a Process node).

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
