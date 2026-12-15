---
description: What umlimator does not do yet, or does with a catch, as measured on the current release.
---

# Known limits

What umlimator does not do yet, or does with a catch. Each item says how to work around it where there is a way. A limit that is fixed leaves this page in the same pull request.

## Model size

How big a view can be depends on the renderer. With `render()`'s default (`renderer: 'auto'`), a view of 400 or more cards (`lodThreshold`, 400 by default) switches to the large-model renderer; with `renderer: 'svg'` every card is drawn as SVG.

Measured on 15 Dec 2026, release 2026.12.3: a generated layered map of N cards and 1.5 N lines, `render()` in headless Chrome at 1440x900 on a shared 10-core machine, so the times are indicative:

| Cards in the view | `renderer: 'auto'` (default) | `renderer: 'svg'` |
|---|---|---|
| 100 | Drawn correctly | Drawn correctly |
| 400 | Cards drawn in a pile, view not fitted | Drawn, smooth pan and zoom |
| 500 | Blank | Drawn, smooth |
| 1,000 | One solid rectangle; 3 s blocked | Drawn in under 1 s, smooth |
| 2,000 | One solid rectangle; 11 s blocked | Drawn in about 2 s; panning about 30 fps |
| 5,000 | One solid rectangle; about 60 s blocked | Drawn in about 10 s; about 12 fps |

Until this table changes: for a view of 400 cards or more, pass `renderer: 'svg'`, and keep a view under about 1,000 cards; split a larger model into views (a card can open a view of its own). `layout()` in Node is not affected: it laid out 5,000 cards in about 0.1 s in the same test.

## Models and validation

- **A typed view needs `"schemaVersion": 2` (or 3).** Without it, `diagram` is ignored and the view is drawn as a map; `validate()` warns about it (`diagram-needs-schema-version`). [A first diagram](./first-diagram.md) shows the model.
- **An unknown field is reported only when it looks like a typo.** `validate()` warns about a misspelt field and suggests the name; `validate(model, { strict: true })`, or the CLI's `--strict`, reports every unknown field as an error. An element type a typed diagram does not know (`uml.Clas`) is still not reported. Copy the shape from the type's example model.
- **`apply()` checks the ends of a line it adds, not of one it changes.** A new line to a missing id is refused (`edge-unknown-end`); a `set` that moves `from` or `to`, and a line added without an `id`, are not checked. Call `validate()` after such a change.

## Layout and pictures

- **The browser and Node can place cards differently.** `render()` measures text with the page's fonts by default; `layout()` in Node uses a font-independent estimate. Pass `render(..., { measure: false })` to draw exactly what Node computes.
- **Identical output across machines is not verified.** The same model gives the same geometry in Node and on one machine; a machine with other fonts may give other stills.

## Tools

- **Pictures, PDFs, checks and video need Chrome or Chromium**, and MP4 or WebM need `ffmpeg` as well ([Command line](../use/cli.md)).
- **A page link does not keep the zoom or the pan.** It keeps the view, the selected card, the story step, the skin and the speed.

## Bundle size

The entry that draws every diagram type, `@cyberskill/umlimator/all`, is 1.75 MB gzip. [Install](./install.md#npm-modular-packages) lists the size of each entry; import the smallest one that draws your models.

See also [Browser support](./browser-support.md) and [Accessibility](./accessibility.md).
