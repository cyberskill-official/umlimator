# Conformance: Information Architecture / Sitemap

Release 2026.12.2 (v3 modular pack `@cyberskill/umlimator/ux`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ux.sitemap"` is an information architecture sitemap tree. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/ux` (or loaded on demand via `loadDiagramPack('ux.sitemap')`). The example is [`examples/types/ux-sitemap.json`](../../../examples/types/ux-sitemap.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Home / Section / Page | `ux.Home`, `ux.Section`, `ux.Page`, `ux.Modal`, `ux.Redirect`; props `slug`, `auth` | distinct IA page cards with URL slug pills and auth lock badges |
| Nav link / Redirect | `ux.NavLink`, `ux.Redirect` | orthogonal tree hierarchy elbows |
| Comment | `uml.Comment`, `uml.CommentLink` | folded-corner note and dashed connector |

Rules (`src/packs/ux.js`): `sitemap-cycle` (IA hierarchy must not contain cycles); `sitemap-slug` (URL slugs should start with `/`).

**Layout & flow:** Balanced N-ary IA tree honoring `direction` (`down` or `right`), `grid` snapping, and `view.layout` pins.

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
