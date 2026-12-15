---
description: What umlimator's diagrams offer to keyboard and assistive technology users, what is known to be missing, and what has not been tested.
---

# Accessibility

This page says what a diagram drawn by `render()` or `<umlimator-map>` offers today, what is known to be missing, and what has not been tested. It is not a conformance claim to any standard.

## What is supported

- **Structure.** A map view is an SVG with `role="group"` and the view's title as its name. Each card is a button named by its label and kind ("Web shop, Client / UI") with `aria-pressed` for the selection, and each line has a focusable key named by its ends and label ("Line from Web shop to Orders API: places orders").
- **Keyboard on a map.** Tab reaches the cards, then the lines, then the map's controls. Arrow keys move between cards, Enter selects a card and Enter on the selected card opens its view, Esc or Backspace clears the selection or goes back up, `+`, `-`, `0` and `1` zoom. [The standalone page](../use/standalone-page.md#keyboard-and-screen-readers) has the full list.
- **Announcements.** A live region (`role="status"`, `aria-live="polite"`) says what was selected ("Web shop, selected") and what a story step shows.
- **A text alternative.** `describe(model, viewId)` returns a view in plain sentences. It is not attached to the drawing for you: put it beside the diagram or in its `aria-describedby`.
- **Motion.** Under `prefers-reduced-motion: reduce`, nothing animates: no flow along the lines, no tours, and zoom snaps instead of easing.
- **Colours.** The default light and dark palettes are checked against WCAG AA contrast in CI (`tests/contrast.html`).

## Known gaps

- **Space does not activate a card.** Cards are buttons, but only Enter selects; Space does nothing.
- **Cards of a typed diagram are not in the Tab order.** In a UML, BPMN or other typed view, cards are pictures (`role="img"`, `tabindex="-1"`). On the standalone page, its search (`/` or Cmd+K, then Enter) is the keyboard route to a card's details.
- **Every card and line of a map is a Tab stop**, with no way to skip past a diagram, so a page with a large map has many Tab stops.
- **Exported SVG has no `<title>` or `<desc>`.** Add your own text alternative where you place the file.
- **Some text is small.** At the zoom that fits a large view on screen, labels can be a few pixels high; zoom in, or split the view.

## What has not been tested

- **No screen reader has been tested.** The roles, names and live region above are checked in code and in headless Chrome, not with a screen reader.
- Real mobile devices, switch access, voice control and high-contrast modes have not been tested.
- Automated checks (axe-core) find no violations on the playground, the atlas and an embedded example in the default themes (15 Dec 2026). axe cannot judge the contrast of SVG text; that is checked by umlimator's own tests for the default palettes only, not for every skin.

A screen-reader pass over every diagram type is part of the planned stabilization release ([Roadmap](./roadmap.md)). Report a barrier on [GitHub Issues](https://github.com/cyberskill-official/umlimator/issues).
