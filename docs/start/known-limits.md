---
description: What umlimator does not do yet, or does with a catch, as measured on the current release.
---

# Known limits

What umlimator does not do yet, or does with a catch. Each item says how to work around it where there is a way. A limit that is fixed leaves this page in the same pull request.

## Model size

How a view is drawn depends on its size. With `render()`'s default (`renderer: 'auto'`), a view under 1,200 cards (`lodThreshold`) is drawn as SVG with the full layout; from 1,200 cards a map is laid out in layers (layered-lod) and drawn by the Canvas level-of-detail renderer, with SVG for the cards near the pointer when you zoom in.

Measured on 15 Dec 2026: a generated layered map of N cards and 1.75 N lines, `render()` in headless Chrome at 1440x900 on a shared 10-core machine, so the times are indicative:

| Cards in the view | `renderer: 'auto'` (default) |
|---|---|
| 400 | Every card drawn where `layout()` puts it, in about 0.9 s |
| 1,000 | Drawn in about 5 s, nearly all of it the full layout on the main thread |
| 1,300 | Drawn in under 0.1 s (Canvas) |
| 2,000 | Drawn in about 0.15 s; pan and zoom at 60 frames a second |
| 5,000 | Drawn in about 0.5 s; pan and zoom at 60 frames a second |

What is still a limit:

- **Between about 600 and 1,200 cards the page blocks for seconds** while the full layout runs. Pass a lower `lodThreshold` to get the fast path sooner.
- **From 1,200 cards the lines are simple corridors** that can cross a card, and a nested box is only the bounds of its own cards.
- **Line labels and sub-lines are not readable when a big view is fitted to the screen**; zoom in, or split the model into views (a card can open a view of its own). A card's name is shown alone and larger there, as large as the card holds ([Card names when zoomed out](../maps/motion-and-animation.md#card-names-when-zoomed-out)); on the smallest cards of a very big view that is still too small to read.

## Models and validation

- **A typed view needs `"schemaVersion": 2` (or 3).** Without it, `diagram` is ignored and the view is drawn as a map; `validate()` warns about it (`diagram-needs-schema-version`). [A first diagram](./first-diagram.md) shows the model.
- **An unknown field is reported only when it looks like a typo.** `validate()` looks at the fields of five kinds of object: nodes, edges, views, boxes and the model itself (its top level). It warns about a misspelt field and suggests the name; at the top level it names only a common other name (`links` for `edges`), so `rule` for `rules` passes with nothing said. `validate(model, { strict: true })` reports every unknown field of those five as an error. A field of any other object (a member, `props`, a story or its steps, a rule, a lens) is not looked at by either. The CLI's `--strict` is not that option: it exits 1 on what the ordinary check prints, so a field no release reads and that is near no known name passes it with nothing said. An element type that is a slip of one a diagram reads (`uml.Clas`, `uml.Assoc`, `uml.Attribute`) is a warning with the type it meant (`unknown-type`); a type name that is simply wrong, and near none, is reported with no suggestion when a view of a notation that is one diagram (`gcp`, `aws`, `azure`, `bpmn`, `er`, `dfd`, `mindmap`, `flowchart`) shows the element or the line (a `gcp` view's `gcp.Flow`), and this check does not report it in any other place (a few diagram types have a rule of their own that does, such as `ea.archimate`): a notation of several diagrams (`uml`, `sysml`, `c4`, and every pack's) may be loaded in part. Copy the shape from the type's example model.
- **A cloud card's icon id is checked only against a fetched pack.** The ids are in the vendor's files, which umlimator does not ship. With the pack fetched, `render` warns of an id it has no icon of and names the nearest; with none fetched the card draws a glyph and no id is checked ([Icons and icon packs](../use/icon-packs.md)).
- **`render` exits 0 for a model it can draw, even with an error of a diagram type's rule.** It prints the error, its fix and a line that counts them; `--strict` exits 1 on any problem it prints. With or without it, a page that is written and draws cards on top of each other, or whose layout check did not complete, exits 1 ([Command line](../use/cli.md#checks-diagnosis)).
- **`apply()` checks the ends of a line it adds, not of one it changes.** A new line to a missing id is refused (`edge-unknown-end`); a `set` that moves `from` or `to`, and a line added without an `id`, are not checked. Call `validate()` after such a change.

## Layout and pictures

- **The browser and Node can place cards differently.** `render()` measures text with the page's fonts by default; `layout()` in Node uses a font-independent estimate. Pass `render(..., { measure: false })` to draw exactly what Node computes.
- **`aspect: "screen"` wraps a view of under 30 cards only.** A larger view stays flat, and so does a view whose lines would cross over a quarter more once wrapped ([Wide views on a screen](../maps/views-and-layers.md#wide-views-on-a-screen-aspect)).
- **Identical output across machines is not verified.** The same model gives the same geometry in Node and on one machine; a machine with other fonts may give other stills.

## Tools

- **Pictures, PDFs, checks and video need Chrome or Chromium**, and MP4 or WebM need `ffmpeg` as well ([Command line](../use/cli.md)).
- **A page link does not keep the zoom or the pan.** It keeps the view, the selected card, the story step, the skin and the speed.

## Bundle size

The entry that draws every diagram type, `@cyberskill/umlimator/all`, is 1.86 MB gzip. [Install](./install.md#npm-modular-packages) lists the size of each entry; import the smallest one that draws your models.

See also [Browser support](./browser-support.md) and [Accessibility](./accessibility.md).
