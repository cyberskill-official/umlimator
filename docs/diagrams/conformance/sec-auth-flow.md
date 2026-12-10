# Conformance: the auth protocol flow

Release 2026.12.3 (v3 modular pack `@cyberskill/umlimator/sec`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"sec.auth-flow"` is an OAuth2 / OIDC / SAML protocol sequence flow. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sec` (or loaded on demand via `loadDiagramPack('sec.auth-flow')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/sec-auth-flow.json`](../../../examples/types/sec-auth-flow.json).

## The subset

| Concept | In the model | Drawn as |
|---|---|---|
| User agent | `sec.UserAgent` | actor silhouette lifeline head with vertical dashed stem |
| Client app | `sec.ClientApp`; props `clientType`, `pkce`, `grant` | chamfered browser/client lifeline head with grant badge |
| Auth server | `sec.AuthServer`; props `protocol` | shield IdP lifeline head with lock glyph |
| Resource API | `sec.ResourceAPI` | cylinder resource server lifeline head with key glyph |
| Auth message | `sec.AuthMessage` | numbered horizontal protocol exchange arrow |
| Token exchange | `sec.TokenExchange`; props `tls`, `scope` | green numbered token grant arrow with activation bar |
| Redirect | `sec.Redirect`; props `tls` | dashed HTTP redirect arrow |

Rules (`src/packs/sec.js`): `auth-pkce` (public OAuth2/OIDC clients should enable PKCE); `auth-tls` (token exchanges and auth redirects must use TLS).

**Layout & flow:** Lifeline sequence layout honoring `direction`, `grid` snapping, and `view.layout` pins.

## Left out

Cryptographic JWS/JWE signature verification is outside static diagram validation. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

## Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

## Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

## Tests

`tests/phase4-m4.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
