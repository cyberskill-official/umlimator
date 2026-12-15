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

The layout is automatic: you name what is connected, umlimator places the cards and routes the lines, and the same model always gives the same picture. [The model](../maps/model.md) lists every field, and adding `"diagram": "<type>"` (for example `"ai.agent-graph"`, `"uml.class"`, `"bpmn"`, or `"chart.sankey"`) switches to any of the [187 typed diagram notations](../types/index.md).

## Draw it

### In a page, with a script

```js
import { render } from '@cyberskill/umlimator/all';
import '@cyberskill/umlimator/theme.css';

const model = await (await fetch('model.json')).json();
const map = render(document.getElementById('map'), model, {
  skin: 'editorial-dark',   // optional: editorial-light, executive-slide, sketchy-handdrawn, terminal-cli, blueprint-cad
  minimap: true,
});
map.speed = 1.25;           // adjust semantic flow and tour speed at runtime
```

For maps alone, import `{ render } from '@cyberskill/umlimator'` instead: 476 KB gzip against 1.75 MB for `/all` ([sizes per entry](./install.md#npm-modular-packages)).

### In a page, with no script of your own

```html
<link rel="stylesheet" href="node_modules/@cyberskill/umlimator/lib/umlimator-theme.css">
<script type="module" src="node_modules/@cyberskill/umlimator/lib/umlimator-element.js"></script>

<umlimator-map src="model.json" height="480"></umlimator-map>
```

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

[Diagrams](../types/index.md) shows every diagram type and [the atlases](../atlas/index.md) whole businesses, in working models; [Host pages](../use/embedding.md#host-pages) shows the module in host pages.
