---
title: "Knowledge graph & OWL ontology"
description: "Semantic knowledge graphs with owl:Class ovals, restrictions, and RDF predicates: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Knowledge graph &amp; OWL ontology

<p class="ex-lead">Semantic knowledge graphs with owl:Class ovals, restrictions, and RDF predicates. A commerce OWL ontology modeling Agent, Customer, Order, PaidOrder restriction, named individual ada_lovelace, and xsd:string literal range. The page below opens on it, <a href="/umlimator/examples/types/data-ontology.html#view=ontology" target="_self">Commerce OWL ontology</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/data-ontology.html" title="Knowledge graph &amp; OWL ontology, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/data-ontology.html" target="_self">Open full screen<span class="visually-hidden"> (RDF / OWL ontology)</span></a><a href="/umlimator/examples/types/data-ontology.pdf" target="_self">PDF<span class="visually-hidden"> (RDF / OWL ontology)</span></a><a href="/umlimator/examples/types/data-ontology.json" target="_self">Model<span class="visually-hidden"> (RDF / OWL ontology)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>owl:Class stadium nodes with IRI prefix tags and owl:Restriction cardinality badges</li>
<li>Hollow-triangle rdfs:subClassOf inheritance and labeled ObjectProperty predicates</li>
<li>Dashed rdf:type and DatatypeProperty connections to literal ranges</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'data.ontology'`.

| Type | Values |
|---|---|
| `OwlElementType` | `owl.Class`, `owl.Individual`, `owl.Datatype`, `owl.Literal`, `owl.Restriction` |
| `OwlLineType` | `owl.SubClassOf`, `owl.ObjectProperty`, `owl.DatatypeProperty`, `owl.RdfType`, `owl.EquivalentClass` |
| `OwlProps` | `prefix`, `iri`, `cardinality` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/data-ontology.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/data`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"data.ontology"` is an **RDF / OWL ontology and knowledge graph** (`owl:Class` stadium pills with IRI prefix tags, `owl:Restriction`, `owl:NamedIndividual`, `rdfs:Datatype`/`xsd:Literal` diamonds, and `rdfs:subClassOf` / property predicates). It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/data`. The example is [`examples/types/data-ontology.json`](../../examples/types/data-ontology.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Class | `owl.Class`; props `prefix`, `iri` | stadium/oval class node with IRI prefix tag |
| Restriction | `owl.Restriction`; props `cardinality` | restriction node with quantifier badge |
| Individual | `owl.Individual` | named individual node |
| Datatype / Literal | `owl.Datatype`, `owl.Literal` | diamond datatype/literal node |
| SubClassOf / Properties | `owl.SubClassOf`, `owl.ObjectProperty`, `owl.DatatypeProperty`, `owl.RdfType`, `owl.EquivalentClass` | hollow triangle inheritance, labeled predicate arrows, and dashed rdf:type/datatype links |

Rules (`src/packs/data.js`): `onto-predicate-label` (object and datatype property edges name their predicate); `onto-subclass-acyclic` (`owl:SubClassOf` hierarchy is acyclic).

**Layout & flow:** Deterministic graph layout honoring `direction`, `grid` snapping, `view.layout` pins, and `stableFrom` pins.

### Left out

External non-standard vendor extensions outside the listed element/line types are left as plain cards or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation, `describe()`, and semantic triple tours. Contrast meets WCAG 2.2 AA/AAA across all editorial skins.

### Tests

`tests/phase4-m5.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
