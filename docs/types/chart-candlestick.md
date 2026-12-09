---
title: "OHLC candlestick chart"
description: "Financial OHLC candlestick chart with high/low wicks, bull/bear bodies, volume bars, and moving average: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# OHLC candlestick chart

<p class="ex-lead">Financial OHLC candlestick chart with high/low wicks, bull/bear bodies, volume bars, and moving average. A six-session market OHLC candlestick chart showing bullish and bearish bodies, high-low wicks, volume bars, and a 3-period moving average. The page below opens on it, <a href="/umlimator/examples/types/chart-candlestick.html#view=candlestick" target="_self">Market OHLC price action</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/umlimator/examples/types/chart-candlestick.html" title="OHLC candlestick chart, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/umlimator/examples/types/chart-candlestick.html" target="_self">Open full screen<span class="visually-hidden"> (Candlestick chart)</span></a><a href="/umlimator/examples/types/chart-candlestick.pdf" target="_self">PDF<span class="visually-hidden"> (Candlestick chart)</span></a><a href="/umlimator/examples/types/chart-candlestick.json" target="_self">Model<span class="visually-hidden"> (Candlestick chart)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>Bullish green and bearish rose Open-Close candle bodies</li>
<li>High-Low vertical wicks and price reference gridlines</li>
<li>Bottom session volume bars and dashed moving-average trend curve</li>
</ol>

## How to write it {#model}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'chart.candlestick'`.

| Type | Values |
|---|---|
| `ChartCandlestickElementType` | `chart.Candle` |
| `ChartCandlestickLineType` | none |
| `chart.Candle` | `open`, `high`, `low`, `close`, `volume` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/chart-candlestick.md -->

Release 2026.12.1 (v3 modular pack `@cyberskill/umlimator/charts2`). Support is claimed by level: **render**, **validate**, **describe**, and **edit** via `apply()` on the subset below.

A view of a schema version 2 or 3 model whose `diagram` is `"chart.candlestick"` is a financial OHLC candlestick chart. It is drawn by `lib/umlimator-all.js` (`umlimator/all`) and `umlimator/charts2` (or loaded on demand via `loadDiagramPack('chart.candlestick')`); `lib/umlimator.js`, what a map-only host loads, draws it as plain cards with a warning. The example is [`examples/types/chart-candlestick.json`](../../examples/types/chart-candlestick.json).

### The subset

| Concept | In the model | Drawn as |
|---|---|---|
| OHLC Candle | `chart.Candle`; props `open`, `high`, `low`, `close`, `volume` | high/low wick, bullish/bearish body, volume bar, and moving-average curve |

Rules (`src/packs/charts2.js`): `candle-ohlc` (OHLC candles must satisfy low <= min(open, close) <= max(open, close) <= high).

**Layout & flow:** Deterministic specialized pack geometry honoring `direction`, `grid` snapping, and `stableFrom` pins.

### Left out

External non-standard vendor extensions outside the listed element/line types are left as plain cards or flagged by `validate()`. Styling uses `var(--um-*)` CSS custom properties exclusively (zero literal colors in JS).

### Writers: what each shows

| What is drawn | SVG: `handle.toSVG()` | PNG: `handle.toPNG()` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| Elements, labels, and connectors | Yes | Yes | Yes, in vectors |
| Text | Text in host font family | Pixels | Selectable text |
| Accessible names | `aria-label` per element | None | None |

### Accessibility

Every drawn node carries an `aria-label` and participates in keyboard navigation and `describe()`. Contrast meets WCAG 2.2 AA/AAA across all six editorial skins.

### Tests

`tests/phase4-m7.test.mjs`, `tests/types.test.mjs`, and `tests/bundles.test.mjs`.
