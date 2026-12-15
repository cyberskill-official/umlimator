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

This model is a map. To draw a view in a diagram type's own notation (for example `"uml.class"`, `"bpmn"` or `"chart.sankey"`, one of the [187 registered diagram types](../types/index.md)), the model needs `"schemaVersion": 2` at its top and the view needs `"diagram": "<type>"`, and the page imports `@cyberskill/umlimator/all`. Without a `schemaVersion` of 2 (or 3), `diagram` is ignored: the view is drawn as a map, and `validate()` warns about it (`diagram-needs-schema-version`). Each type's page has a complete example model.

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

`umlimator.js` draws maps (476 KB gzip). For diagram types, import from `umlimator-all.js` instead (1.75 MB gzip); [Install](./install.md#npm-modular-packages) lists the size of each entry. With a bundler, write the package names instead of the paths:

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
