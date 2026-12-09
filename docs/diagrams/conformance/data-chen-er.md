# Conformance: classic Chen ER notation

Release 2026.12.2 (v3 modular pack `@cyberskill/umlimator/data`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"data.chen-er"` is a **classic Chen Entity-Relationship diagram** (single/double-border Strong and Weak Entities, single/double-border Relationship diamonds, and solid/underlined-key/double-oval/dashed Attribute ovals with cardinality labels). It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/data`. The example is [`examples/types/data-chen-er.json`](../../../examples/types/data-chen-er.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Entity / Weak entity | `chen.Entity`, `chen.WeakEntity` | sharp rectangle and double-border rectangle |
| Relationship / Identifying | `chen.Relationship`, `chen.IdentifyingRelationship` | diamond and double-border diamond |
| Attributes | `chen.Attribute`, `chen.KeyAttribute`, `chen.MultivaluedAttribute`, `chen.DerivedAttribute` | oval, key-underlined oval, double-ring oval, and dashed oval |
| Links | `chen.Link`, `chen.TotalParticipation`, `chen.AttrLink`; props `cardinality` | undirected links with cardinality labels and emphasized total participation |

Rules (`src/packs/data.js`): `chen-entity-key` (strong entities link to a KeyAttribute when attributes are present); `chen-rel-degree` (relationships connect at least two entities).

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

Every drawn node and line carries an `aria-label` and participates in keyboard navigation, `describe()`, and `topology-pulse` tours. Contrast meets WCAG 2.2 AA/AAA across all editorial skins.

## Tests

`tests/phase4-m5.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
