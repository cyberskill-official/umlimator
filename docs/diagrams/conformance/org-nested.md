# Conformance: the nested concentric scopes

Release 2026.12.3 (v3 modular pack `@cyberskill/umlimator/org`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"org.nested"` is a nested concentric scopes. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/org` (or loaded on demand via `loadDiagramPack('org.nested')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/org-nested.json`](../../../examples/types/org-nested.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Scope | `org.Scope`; props `tone` | drawn as nested concentric scopes scope shape with `var(--um-*)` skin tokens |
| Member | `org.Member` | drawn as nested concentric scopes member shape with `var(--um-*)` skin tokens |
| Comment | `uml.Comment` | drawn as nested concentric scopes comment shape with `var(--um-*)` skin tokens |
| Link | `org.Link` | routed connector styled for link |
| Comment link | `uml.CommentLink` | routed connector styled for comment link |

Rules (`src/packs/org.js`): `nested-cycle` (containment scopes cannot contain themselves); `nested-parent` (parent scope should reference an existing element).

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
