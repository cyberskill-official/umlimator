# Conformance: knowledge graph & OWL ontology

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/data`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"data.ontology"` is an **RDF / OWL ontology and knowledge graph** (`owl:Class` stadium pills with IRI prefix tags, `owl:Restriction`, `owl:NamedIndividual`, `rdfs:Datatype`/`xsd:Literal` diamonds, and `rdfs:subClassOf` / property predicates). It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/data`. The example is [`examples/types/data-ontology.json`](../../../examples/types/data-ontology.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Class | `owl.Class`; props `prefix`, `iri` | stadium/oval class node with IRI prefix tag |
| Restriction | `owl.Restriction`; props `cardinality` | restriction node with quantifier badge |
| Individual | `owl.Individual` | named individual node |
| Datatype / Literal | `owl.Datatype`, `owl.Literal` | diamond datatype/literal node |
| SubClassOf / Properties | `owl.SubClassOf`, `owl.ObjectProperty`, `owl.DatatypeProperty`, `owl.RdfType`, `owl.EquivalentClass` | hollow triangle inheritance, labeled predicate arrows, and dashed rdf:type/datatype links |

Rules (`src/packs/data.js`): `onto-predicate-label` (object and datatype property edges name their predicate); `onto-subclass-acyclic` (`owl:SubClassOf` hierarchy is acyclic).

**Layout & flow:** Deterministic graph layout honoring `direction`, `grid` snapping, `view.layout` pins, and `stableFrom` pins.

## Left out

External non-standard vendor extensions outside the listed element/line types are left as plain cards or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

## Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

## Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation, `describe()`, and semantic triple tours. Contrast meets WCAG 2.2 AA/AAA across all editorial skins.

## Tests

`tests/phase4-m5.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
