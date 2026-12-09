---
title: "Auth / OAuth2 / OIDC protocol flow"
description: "OAuth2, OIDC and SAML authentication sequence flows with PKCE and token grants: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Auth / OAuth2 / OIDC protocol flow

<p class="ex-lead">OAuth2, OIDC and SAML authentication sequence flows with PKCE and token grants. An OIDC authorization code flow with PKCE across Browser, Web SPA, OIDC Provider and Orders API lifelines showing redirects, token exchange and bearer JWT access. The page below opens on it, <a href="/umlimator/examples/types/sec-auth-flow.html#view=auth-flow" target="_self">Auth / OAuth2 / OIDC protocol flow</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/sec-auth-flow.html" title="Auth / OAuth2 / OIDC protocol flow, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/sec-auth-flow.html" target="_self">Open full screen<span class="visually-hidden"> (Auth protocol flow)</span></a><a href="/umlimator/examples/types/sec-auth-flow.pdf" target="_self">PDF<span class="visually-hidden"> (Auth protocol flow)</span></a><a href="/umlimator/examples/types/sec-auth-flow.json" target="_self">Model<span class="visually-hidden"> (Auth protocol flow)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Distinct UserAgent, ClientApp, AuthServer and ResourceAPI lifeline heads</li>
<li>Dashed vertical lifeline stems with activation bars</li>
<li>Numbered AuthMessage, Redirect and TokenExchange protocol arrows</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'sec.auth-flow'`.

| Type | Values |
|---|---|
| `SecAuthFlowElementType` | `sec.UserAgent`, `sec.ClientApp`, `sec.AuthServer`, `sec.ResourceAPI` |
| `SecAuthFlowLineType` | `sec.AuthMessage`, `sec.TokenExchange`, `sec.Redirect` |
| `SecAuthFlowProps` | `clientType` (`public`, `confidential`), `pkce`, `grant`, `protocol` (`OIDC`, `OAuth2`, `SAML`), `tls`, `scope` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/sec-auth-flow.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/sec`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"sec.auth-flow"` is an OAuth2 / OIDC / SAML protocol sequence flow. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/sec` (or loaded on demand via `loadDiagramPack('sec.auth-flow')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/sec-auth-flow.json`](../../examples/types/sec-auth-flow.json).

### The subset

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

### Left out

Cryptographic JWS/JWE signature verification is outside static diagram validation. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn node and line carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

### Tests

`tests/phase4-m4.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
