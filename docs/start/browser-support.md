---
description: Which browsers umlimator is tested in, which it should work in, and the browser features it needs.
---

# Browser support

## What is tested

| Where | How | Result |
|---|---|---|
| Chrome / Chromium, headless | Every pull request: `python3 tests/embed.py` and the other browser suites in CI draw the examples and test events, keyboard, colours and editing | Supported |
| WebKit (the engine of Safari) | One manual check on 15 Dec 2026, release 2026.12.4: the home page, the atlas, the playground and the BPMN example | All drew and zoomed with no console errors. Not in CI |
| Firefox | Not tested | Unknown |
| Mobile browsers on real devices | Not tested; the site was checked at a 390 px wide viewport in headless Chrome | Unknown |

No other browser or version has been tested. A report of a problem in any browser is welcome on [GitHub Issues](https://github.com/cyberskill-official/umlimator/issues).

## What the module needs

`render()` and `<umlimator-map>` use these browser features. A browser without them is not supported:

- ES modules (`<script type="module">`, `import`), and private class fields in `<umlimator-map>`
- Custom elements and shadow DOM, with constructable stylesheets (`adoptedStyleSheets`)
- CSS container queries and the `:has()` selector
- `ResizeObserver`, `structuredClone()`
- SVG, and a 2D canvas to measure text

Optional, with a fallback when missing:

- WebGL2, used only by the large-model renderer; it falls back to a 2D canvas
- `Intl.Segmenter`, used to split text into characters; it falls back to code points
- `prefers-reduced-motion` is read when the browser offers `matchMedia`

## Outside the browser

| Part | Needs |
|---|---|
| `layout()`, `validate()`, `apply()` and the other model functions | Node 18 or later (`package.json`'s `engines`), no DOM |
| The command line (`umlimator.py`) | Python 3.9 or later, and Chrome or Chromium for pictures, PDFs, checks and video; see [Install](./install.md#the-command-line) |
| MP4 and WebM video | `ffmpeg` on the `PATH` as well |

See also [Known limits](./known-limits.md) and [Accessibility](./accessibility.md).
