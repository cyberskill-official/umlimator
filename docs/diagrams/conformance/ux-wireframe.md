# Conformance: Low-Fidelity UI Wireframe & Screen Flow

Release 2026.12.2 (v3 modular pack `@cyberskill/umlimator/ux`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"ux.wireframe"` is a low-fidelity UI wireframe and screen flow diagram. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/ux` (or loaded on demand via `loadDiagramPack('ux.wireframe')`). The example is [`examples/types/ux-wireframe.json`](../../../examples/types/ux-wireframe.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| Screen / Modal / Drawer | `ux.Screen`, `ux.Modal`, `ux.Drawer`; props `url`, `cta`, `blocks` | browser wireframe window with skeleton UI blocks and highlighted CTA hotspot |
| Transition / Click / Redirect | `ux.Transition`, `ux.Click`, `ux.Redirect` | orthogonal click-flow connector between screens |
| Comment | `uml.Comment`, `uml.CommentLink` | folded-corner note and dashed connector |

Rules (`src/packs/ux.js`): `wireframe-flow` (transitions connect included screens); `wireframe-cta` (screens with outgoing transitions specify a CTA or action label).

**Layout & flow:** Left-to-right or top-down screen flow honoring `direction`, `grid` snapping, and `view.layout` pins.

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
