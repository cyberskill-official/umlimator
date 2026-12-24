---
description: What umlimator's diagrams offer to keyboard and assistive technology users, what is known to be missing, and what has not been tested.
---

# Accessibility

This page says what a diagram drawn by `render()` or `<umlimator-map>` offers today, what is known to be missing, and what has not been tested. It is not a conformance claim to any standard.

## What is supported

- **Structure.** A map view is an SVG with `role="group"` and the view's title as its name. Each card is a button named by its label and kind ("Web shop, Client / UI") with `aria-pressed` for the selection, and each line has a focusable key named by its ends and label ("Line from Web shop to Orders API: places orders").
- **Keyboard on a map.** Tab reaches the cards, then the lines, then the map's controls. Where the zoom controls are shown, the first Tab stop is a button, "Skip to the zoom controls", seen only while it holds the focus: Enter on it moves the focus past every card and line to the zoom buttons. Arrow keys move between cards, Enter or Space selects a card and Enter on the selected card opens its view, Esc or Backspace clears the selection or goes back up, `+`, `-`, `0` and `1` zoom. [The standalone page](../use/standalone-page.md#keyboard-and-screen-readers) has the full list.
- **Announcements.** A live region (`role="status"`, `aria-live="polite"`) says what was selected ("Web shop, selected") and what a story step shows.
- **A text alternative.** `describe(model, viewId)` returns a view in plain sentences. It is not attached to the drawing for you: put it beside the diagram or in its `aria-describedby`.
- **Motion.** Under `prefers-reduced-motion: reduce`, nothing animates: no flow along the lines, no tours, and zoom snaps instead of easing.
- **Colours.** The default light and dark palettes are checked against WCAG AA contrast in CI, and so are the focus ring (3:1) and the breadcrumbs (4.5:1) in every skin (`tests/contrast.html`). CI also runs axe-core over a rendered sample in each skin and over the site's home page (`tests/a11y.py`).

## Known gaps

- **Every card and line of a map, and every element of a typed diagram, is a Tab stop**, so a page with a large diagram has many Tab stops. The skip button moves the focus to the diagram's own zoom buttons, not past the diagram, and a diagram drawn with `controls: false` has no skip button: give the page a skip link of its own.
- **Exported SVG has no `<title>` or `<desc>`.** Add your own text alternative where you place the file.
- **Some text is small.** At the zoom that fits a large view on screen, labels can be a few pixels high; zoom in, or split the view.

## What has not been tested

- **No screen reader has been tested.** The roles, names and live region above are checked in code and in headless Chrome, not with a screen reader.
- Real mobile devices, switch access, voice control and high-contrast modes have not been tested.
- Automated checks (axe-core) find no violations on the playground, the atlas and an embedded example in the default themes (15 Dec 2026). axe cannot judge the contrast of SVG text; that is checked by umlimator's own tests for the default palettes only, not for every skin.

A screen-reader pass over every diagram type is part of the planned stabilization release ([Roadmap](./roadmap.md)). Report a barrier on [GitHub Issues](https://github.com/cyberskill-official/umlimator/issues).
