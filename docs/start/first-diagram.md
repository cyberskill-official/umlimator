# A first diagram

This page takes you from nothing to a live, animated diagram in a page. If umlimator is not installed yet, [Install](./install.md) comes first.

## A first model

A model has cards (`nodes`), lines (`edges`), and `views`, each showing a subset of them. Save this as `model.json`:

```json
{
  "$schema": "./node_modules/@cyberskill/umlimator/lib/umlimator.schema.json",
  "title": "Bookshop",
  "nodes": [
    { "id": "web", "label": "Web shop", "kind": "frontend" },
    { "id": "api", "label": "Orders API", "kind": "backend" },
    { "id": "db", "label": "Orders", "kind": "database" }
  ],
  "edges": [
    { "id": "e1", "from": "web", "to": "api", "label": "places orders" },
    { "id": "e2", "from": "api", "to": "db", "label": "writes", "kind": "state" }
  ],
  "views": [
    { "id": "overview", "parent": null, "title": "Bookshop", "nodeIds": ["web", "api", "db"] }
  ]
}
```

The layout is automatic: you name what is connected, umlimator places the cards and routes the lines, and the same model always gives the same picture. [The model](../maps/model.md) lists every field.

This model is a map. To draw a view in a diagram type's own notation (for example `"uml.class"`, `"bpmn"` or `"chart.sankey"`, one of the [187 registered diagram types](../types/index.md)), the model needs `"schemaVersion": 2` at its top and the view needs `"diagram": "<type>"`, and the page imports `@cyberskill/umlimator/all`. Without a `schemaVersion` of 2 (or 3), `diagram` is ignored: the view is drawn as a map, and `validate()` warns about it (`diagram-needs-schema-version`). The pages of the core types (UML, SysML v1, C4, ER, BPMN, flowchart, data flow, mind map, AWS, Azure and Google Cloud) have a small complete model under "How to write it". Every type's page lists the types and props to write, and has one large example with a link to its model.

### The same in a diagram type's notation

A class diagram of two classes. `type` says what each element and line is, a class's attributes are its `members`, and the view's `diagram` picks the notation:

```json
{
  "schemaVersion": 2,
  "title": "Library loans",
  "nodes": [
    { "id": "member", "type": "uml.Class", "label": "Member", "members": [
      { "id": "member.name", "type": "uml.Property", "label": "name", "props": { "valueType": "String" } }
    ] },
    { "id": "loan", "type": "uml.Class", "label": "Loan", "members": [
      { "id": "loan.due", "type": "uml.Property", "label": "dueOn", "props": { "valueType": "Date" } }
    ] }
  ],
  "edges": [
    { "id": "takes", "type": "uml.Association", "from": "member", "to": "loan", "label": "takes out",
      "props": { "ends": { "from": { "multiplicity": "1" }, "to": { "multiplicity": "0..*" } } } }
  ],
  "views": [
    { "id": "loans", "title": "Loans", "diagram": "uml.class", "nodeIds": ["member", "loan"] }
  ]
}
```

These fields are the same in every type: `nodes`, `edges`, `views`, an element's `id`, `type` and `label`, a line's `from` and `to`, and a view's `diagram` and `nodeIds`. What changes from type to type is the list of `type` values and what goes in `props`, which the type's page lists. In a sequence, communication or timing diagram and a C4 dynamic view, the view also has `edges` of its own, with the messages or steps in order: a message written only in the model's `edges` is not drawn there. The type's page shows how. [Typed diagrams](../api/typed-diagrams.md) describes the fields all types share.

## Draw it

### In a page, with a script

Save this as `index.html` beside `model.json` and `node_modules/`:

```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Bookshop</title>
  <link rel="stylesheet" href="node_modules/@cyberskill/umlimator/lib/umlimator-theme.css">
</head>
<body>
  <!-- the map fills its container: give the container a height, or nothing shows -->
  <div id="map" style="height: 480px"></div>
  <script type="module">
    import { render } from './node_modules/@cyberskill/umlimator/lib/umlimator.js';

    const model = await (await fetch('model.json')).json();
    const map = render(document.getElementById('map'), model, { minimap: true });
    map.speed = 1.25;   // the speed of the flow along the lines and of tours
  </script>
</body>
</html>
```

Serve the folder over HTTP, for example with `python3 -m http.server`, and open `http://localhost:8000/`. Opened as a `file://` page, the browser blocks `fetch('model.json')`.

`umlimator.js` draws maps (520 kB gzip). For diagram types, import from `umlimator-all.js` instead (1.86 MB gzip); [Install](./install.md#npm-modular-packages) lists the size of each entry. With a bundler, write the package names instead of the paths:

```js
import { render } from '@cyberskill/umlimator';   // or '@cyberskill/umlimator/all'
import '@cyberskill/umlimator/theme.css';
```

### In a page, with no script of your own

```html
<link rel="stylesheet" href="node_modules/@cyberskill/umlimator/lib/umlimator-theme.css">
<script type="module" src="node_modules/@cyberskill/umlimator/lib/umlimator-element.js"></script>

<umlimator-map src="model.json" height="480"></umlimator-map>
```

The element sets its own height from `height`. Serve this page over HTTP too.

### As a file, stills, PDF, or smooth video

```bash
python3 umlimator.py render model.json --out page.html                     # interactive page + layout check
python3 umlimator.py stills page.html --out stills/                        # every view as SVG and PNG
python3 umlimator.py record page.html --story s --smooth --fps 30 --out demo.mp4
```

The generated HTML page works offline from a single file.

### When the model has a slip

`render` checks the model before it draws and says each problem on its own line, with the place in the model, and under it what to change. This is what it prints, on stderr, for the class model above with the first class's `type` written `uml.Clas` and the line's written `uml.Assoc`:

```text
render: warning at nodes[0].type (member): type "uml.Clas" is not a type this release reads
  fix: Did you mean "uml.Class"? Use an element, member or line type the diagram's page lists (docs/types/).
render: warning at edges[0].type (takes, member, loan): type "uml.Assoc" is not a type this release reads
  fix: Did you mean "uml.Association"? Use an element, member or line type the diagram's page lists (docs/types/).
```

The page is written and the exit status is 0: both are warnings.

Where the model says enough, the fix names what you most likely meant: a line whose `to` is a slip of an id (`laon` for `loan`) or a card's label says `Did you mean "loan"?`, a `diagram` written beside the model's `title` says the view to move it to, and a view whose `nodes` holds ids says to rename it `nodeIds`.

What the exit status says:

- **1, and no page is written**, when the model cannot be drawn at all: a line to an element that is not there, an element with no `id`. The page already at `--out` is left as it was.
- **0, and the page is written**, when the model can be drawn. That holds for a warning, and also for an error of a diagram type's own rule (a BPMN sequence flow that joins two things it cannot join, say): the element is drawn as the message says, and one last line counts the errors and names `--strict`.
- **1, after the page is written**, with `--strict`, when the check printed any problem.
- **1, after the page is written**, with or without `--strict`, when the page draws cards on top of each other or its layout check did not complete (it timed out, or the page never reported). The last line says which.

So in a script, or as an agent, add `--strict`, or read stderr even when the exit status is 0. `validate(model)` returns the same problems, each with `path`, `message`, `code` and `fix` ([validation codes](../api/apply-and-commands.md)).

## Next steps

| To | Read |
|---|---|
| explore all 187 registered diagram types & checklists | [Diagrams](../types/index.md): filter by domain, motion archetype, or runtime control |
| configure semantic motion, 6 skins & 30 fps video | [Motion, animation & skins](../maps/motion-and-animation.md) |
| give the map layers, boxes and drill-down | [Views and layers](../maps/views-and-layers.md) |
| embed it in React, Vue, Svelte, or a docs site | [Embedding](../use/embedding.md) |
| let people edit the map interactively | [Editing](../use/editing.md) |
| tell a story, add lenses, show live traffic | [Stories, lenses and live data](../maps/stories-lenses-live.md) |
| see what a pull request changes | [GitHub Action and diff](../use/github-action.md) |
| bring in diagrams from Mermaid, Structurizr, BPMN, DBML, Terraform or SQL | [Import and export](../use/import-export.md) |

[Diagrams](../types/index.md) has a working model for every diagram type, [the atlases](../atlas/index.md) model whole businesses, and [Host pages](../use/embedding.md#host-pages) shows the module in host pages. To try a model without installing anything, paste it into the [playground](/examples/playground.html).
