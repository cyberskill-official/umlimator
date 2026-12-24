---
title: "Flowchart"
description: "The steps and decisions of a process: one example that shows all it draws, live, how to write it, and what is drawn and left out."
aside: false
pageClass: gallery-page
---

<!-- Written by tools/gallery.mjs from the models, tools/gallery.json, tools/types.json, tools/types.md and docs/diagrams/conformance/: edit those, not this file. -->

# Flowchart

<p class="ex-lead">The steps and decisions of a process. A bookshop handling a returned book, from the parcel arriving to the return closed: the slip read, the order looked up, the book's condition deciding between a refund, a courier claim and a rejection letter, every one of the ten symbols in one flowchart. The page below opens on it, <a href="/examples/types/flowchart.html#view=returns" target="_self">Handling a returned book</a>, live: pan, zoom, select and go into the cards that stack.</p>

<div class="ex-frame"><iframe src="/examples/types/flowchart.html" title="Flowchart, live" loading="lazy"></iframe></div>
<div class="ex-links"><a href="/examples/types/flowchart.html" target="_self">Open full screen<span class="visually-hidden"> (Flowchart)</span></a><a href="/examples/types/flowchart.pdf" target="_self">PDF<span class="visually-hidden"> (Flowchart)</span></a><a href="/examples/types/flowchart.json" target="_self">Model<span class="visually-hidden"> (Flowchart)</span></a></div>

## What it shows {#shows}

<p>In the order you find them in the picture:</p>

<ol class="ex-shows">
<li>A start, a terminator drawn as a stadium with no flow in (Returned parcel arrives)</li>
<li>An input/output, a parallelogram leaning right (Read the returns slip)</li>
<li>A decision, a diamond with its text on two lines, its exits labelled yes and no (Order found?)</li>
<li>A manual input, its top sloping up to the right (Key in the order number)</li>
<li>A loop back: a labelled flow from the manual input up to the decision (look again)</li>
<li>A process, a rectangle (Inspect the book)</li>
<li>A decision with three exits, each labelled (as new, damaged in the post, worn by the reader)</li>
<li>A predefined process, a rectangle with a second line inside each side (Refund the payment), two flows coming into it</li>
<li>A delay, drawn as a D (Wait for the bank to confirm)</li>
<li>An on-page connector pair: the flow runs into one B circle and carries on from the other</li>
<li>A note linked by a dashed line to the B connector it explains</li>
<li>A database, a cylinder (Stock records)</li>
<li>A document with a wavy bottom (Rejection letter)</li>
<li>A connector as a junction: two flows into A, one out</li>
<li>An end, a terminator with no flow out (Return closed)</li>
<li>Flows drawn solid with a filled arrowhead, labels beside them</li>
</ol>

## In another setting {#alternatives}

<p>The same example, where a setting cannot share the picture above:</p>

<div class="ex-variants">
<article class="ex-variant" id="view-returns-right">
<h3><a href="/examples/types/flowchart.html#view=returns-right" target="_self">The same flowchart, laid out right</a></h3>
<p>Laid out right (<code>direction</code> <code>right</code>) instead of down: the same symbols and flows, the start at the left.</p>
</article>
</div>

## How to write it {#model}

### A small one, complete {#small}

Save it as `model.json` and draw it with `python3 umlimator.py render model.json --out page.html`. Every model has these fields: `schemaVersion`, the elements in `nodes` (each an `id`, a `type` and a `label`), the lines in `edges` (`from` and `to` are ids), and `views`, each naming its `diagram` and listing what it shows in `nodeIds`.

```json
{
  "schemaVersion": 2,
  "title": "Picking up a parcel",
  "nodes": [
    { "id": "arrive", "type": "flow.Terminator", "label": "Customer arrives" },
    { "id": "scan", "type": "flow.InputOutput", "label": "Scan the pickup code" },
    { "id": "valid", "type": "flow.Decision", "label": "Code valid?" },
    { "id": "open", "type": "flow.Process", "label": "Open the compartment" },
    { "id": "refuse", "type": "flow.Process", "label": "Show an error" },
    { "id": "done", "type": "flow.Terminator", "label": "Done" }
  ],
  "edges": [
    { "id": "f1", "type": "flow.Flow", "from": "arrive", "to": "scan" },
    { "id": "f2", "type": "flow.Flow", "from": "scan", "to": "valid" },
    { "id": "f3", "type": "flow.Flow", "from": "valid", "to": "open", "label": "yes" },
    { "id": "f4", "type": "flow.Flow", "from": "valid", "to": "refuse", "label": "no" },
    { "id": "f5", "type": "flow.Flow", "from": "open", "to": "done" },
    { "id": "f6", "type": "flow.Flow", "from": "refuse", "to": "done" }
  ],
  "views": [
    { "id": "pickup", "title": "Picking up a parcel", "diagram": "flowchart", "direction": "down",
      "nodeIds": ["arrive", "scan", "valid", "open", "refuse", "done"] }
  ]
}
```

### Every type and field {#fields}

The view's `diagram`, the types its elements, members and lines may have, and its props types, which describe `props` (every field in them is optional). The element envelope, typed views and the props all UML types share are on [Typed diagrams](../api/typed-diagrams.md).

`diagram: 'flowchart'`. Laid out down by default.

| Type | Values |
|---|---|
| `FlowchartElementType` | `flow.Terminator`, `flow.Process`, `flow.Decision`, `flow.InputOutput`, `flow.PredefinedProcess`, `flow.Document`, `flow.Database`, `flow.ManualInput`, `flow.Delay`, `flow.Connector`, `uml.Comment` |
| `FlowchartLineType` | `flow.Flow`, `uml.CommentLink` |

## What is drawn and left out {#conformance}

<!-- the conformance note, as written: docs/diagrams/conformance/flowchart.md -->

Release 0.24.0 (milestone 2, `docs/diagrams/notes/milestone-2.md`). Support is claimed by level (decision D3): **render**
and **edit** on the subset below, and **read** and **write** Mermaid's flowchart (`--typed` on the CLI's import; without
it a Mermaid flowchart is still imported as a map).

A view of a version-2 model (`"schemaVersion": 2`) whose `diagram` is `"flowchart"` is a flowchart. It is drawn by
`lib/umlimator-all.js` (`umlimator/all`), which the CLI's page inlines; `lib/umlimator.js`, what a map host loads, draws
it as plain cards with a warning. The vocabulary is `docs/diagrams/model.md` §2, row 21; the example is
[`examples/returns-flowchart.json`](../../examples/returns-flowchart.json).

### The subset

Ten symbols, the common ones of ISO 5807 and of tools' flowcharts. Laid out down unless the view says `right`; any
other direction is drawn right, as the core warns.

| Symbol | In the model | Drawn as |
|---|---|---|
| Terminator | `flow.Terminator` | a stadium; a start has no flow in, an end no flow out |
| Process | `flow.Process` | a rectangle |
| Decision | `flow.Decision` | a diamond, its text on two lines; its exits are labelled flows |
| Input/output | `flow.InputOutput` | a parallelogram leaning right |
| Predefined process | `flow.PredefinedProcess` | a rectangle with a second line inside each side |
| Document | `flow.Document` | a rectangle with a wavy bottom |
| Database | `flow.Database` | the map's cylinder |
| Manual input | `flow.ManualInput` | a rectangle with its top sloping up to the right |
| Delay | `flow.Delay` | a D |
| Connector | `flow.Connector` | a circle with its label (one or two characters), 28 to 40 px across; with flows in and out, a junction; with no flow out, carried on at each connector of the same label with no flow in (an on-page connector pair), which the reachable rule and the reading order follow |
| Flow | `flow.Flow` | a solid line with a filled arrow, its label beside it |
| Comment | `uml.Comment`, `uml.CommentLink` | a note, a dashed line |

Rules (`src/flowchart/flowchart.js`): error `flow-ends`; warnings `start-end` (one start, an end at least),
`terminator-flows`, `decision-exits` (two exits or more, each labelled, no two alike, compared trimmed and case aside),
`reachable`. A node of another type in a flowchart view is drawn as a process, with no rule.

**Departures:** no claim of ISO 5807 conformance: the standard is paywalled and was not read; the symbols' names are
from secondary sources. The database symbol is a cylinder, as common tools draw it (ISO 5807's direct access storage is
the nearest); the delay is not an ISO 5807 symbol but ANSI's and Mermaid's convention.

### Left out

`notes/milestone-2.md` §13: ISO 5807's symbols beyond these ten (stored data, internal storage, sequential access
storage, display, card, punched tape, manual operation, preparation, parallel mode, loop limit, annotation, ellipsis)
and its special lines; the off-page connector; swimlanes; groups (Mermaid's subgraphs, read and skipped). And copy and
paste, per-type `diff()` writers, deleting a view.

Layout limits, measured on `examples/returns-flowchart.json` and `tests/flowchart-stress.json`:

- A decision's exits are given their sides: of its exits to another lane, the one that goes furthest to either side takes that side of the diamond (of two that go as far, the one to the nearest rank ahead), and the exit ahead keeps the front. An exit leaves by the diamond's point where no other line of the decision shares its side, as in a decision with one exit to each side and one ahead. Where a second line leaves or comes in by the same side (a second exit to the lanes on one side, which the router sends out by that side or by the front; a line that comes in there), the lines of that side stand apart, each on a slanted edge beside the point, as the router spaces them: 16 px apart, more along a long side and less where a short one has no room for it. Left to the router alone, the two exits of a plain decision stood so on the front side. The side is a wish: where a view that holds an exit to its side draws a crossing, two lines on one line, a line through a node or a label on a line, the view is laid out with those ends left to the router as well, and that picture is kept where it draws fewer of them.
- Port repair and rerouting off (`repair: false`, `reroute: false`, §11), but two lines that cross after leaving or entering one side of a node side by side swap their ports there when that leaves fewer layout check problems, as in the activity view (audit 78: laid out down, a loop back into a decision came into its bottom between its two exits and crossed one). A view of up to 30 nodes that still crosses is laid out a second time, kept when `check()` finds fewer crossings and nothing more, or as many crossings, fewer other problems and a label drawn that the first picture lost: lines round a node between two on their row go over and under it by turns, a line to the farthest node leaves a full side first, a side's ports slide towards their far ends, and lines out of one side are routed so their turns nest (audit 78). The same second try runs for every graph-laid typed view, a deployment view of up to 20 cards and boxes.
- The example lays out clean down, right, and down with no direction: `check()` finds nothing.
- `tests/m2-fixtures.test.mjs` pins the stress file. Its `edge-cases` view (every symbol, two starts, a decision with
  three exits, a loop back, a connector as a junction, a 130-character label, a node no start reaches) is clean both
  ways. Its generated `all` view (60 nodes, 70 flows) crosses 3 times laid out right (4 till audit 78) and 4 down; no line runs through a node.
- A label is wrapped to three lines of 180 px, then cut with an ellipsis; its whole text is in the node's accessible
  name, `describe()` and the PDF.

### Writers: what each shows of a flowchart

Measured on `examples/returns-flowchart.json` (0.24.0); the PDF's text read back by `tests/cli.py`.

| What is drawn | SVG: `handle.toSVG()`, `umlimator.py stills` | PNG: `handle.toPNG()`, `umlimator.py stills` | PDF: `umlimator.py pdf` |
|---|---|---|---|
| The ten symbols, flows and their labels | Yes | Yes | Yes, in vectors |
| The legend | No: the legend is a piece of the page | No | Yes, under the picture |
| Text | Text, in the page's font family; not embedded unless `fontCSS` is given | Pixels | Selectable text |
| Accessible names | Each node's `aria-label` kept; the lines' `<title>` removed | None | None |
| Tables | None | None | "Elements": each node's symbol name. "Lines": each flow's label; a decision's exit with no label says so (the type's `text`) |
| Mermaid flowchart (`writeMermaidFlowchart`) | | | Each symbol in Mermaid's bracket form, or `@{ shape: … }` for the document, manual input and delay (the shapes with no bracket form); flows and their labels, ids in `%% id:` comments |

### Accessibility

Every piece has a name: "Decision Fit for resale?, exits yes to Refund the payment, no to Rejection letter"; "Terminator
Returned parcel arrives, a start". The reading order runs from the start along the flows, one exit's branch to its end
before the next; then the lines. Text reads at 4.5:1, lines and outlines at 3:1 in both themes (`tests/flowchart.html`,
`tests/m2.html`). Every gesture has a key (`docs/editing.md`).

### Performance (P1)

`tests/m2-fixtures.test.mjs` on `tests/flowchart-stress.json`'s `all` view (60 nodes, 70 flows), CPU time, best of seven
after a warm-up, on an Apple laptop under other agents' load (14 Nov 2026): a full layout and its SVG 33 to 67 ms; a
decision's label set, laid out and drawn, 31 to 63 ms (two runs). CI holds 1 s and prints the figures against the 100 ms target.

### Tests

`tests/flowchart.test.mjs` and `tests/flowchart.html` (the shapes, the rules each passing and failing, connect and
moveTo, a 30-step session, every gesture by pointer and key); `tests/flowchart-minimal.json` and
`tests/flowchart-stress.json` with `tests/m2-fixtures.test.mjs` and `tests/m2.html`; `tests/mermaid-flowchart.test.mjs`
(the reader and writer, the construct file read as the Python importer reads it); `tests/import.py` (`--typed`);
`tests/cli.py`; `tests/mcp.py`.
