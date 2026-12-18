# Import and export

You rarely start from nothing. `umlimator.py import` reads diagrams and infrastructure descriptions you already have
into a model, and lists, line by line, whatever it could not read. `umlimator.py export` writes a model's BPMN back as
BPMN XML.

## Formats

| Source | Becomes | Needs |
|---|---|---|
| Structurizr DSL (`.dsl`) | a map: people, systems, containers and components, their relationships, and the workspace's views | - |
| Structurizr JSON workspace | typed C4 views | Node |
| C4-PlantUML | a map, from its element, relationship and boundary macros | - |
| Mermaid `flowchart` or `graph` | a map; with `--typed`, a flowchart | Node for `--typed` |
| Mermaid `C4Context`, `C4Container`, `C4Component` | a map | - |
| Mermaid `classDiagram` | a UML class diagram | Node |
| Mermaid `sequenceDiagram` | a UML sequence diagram | Node |
| Mermaid `stateDiagram` | a UML state machine diagram | Node |
| Mermaid `requirementDiagram` | a SysML requirement diagram | Node |
| Mermaid `erDiagram` | an ER diagram | Node |
| Mermaid `mindmap` | a mindmap | Node |
| DBML (`.dbml`) | an ER diagram | Node and `@dbml/core`, installed by you |
| BPMN XML (`.bpmn`) | a BPMN diagram | Node and `bpmn-moddle`, installed by you |
| `docker compose config --format json` | a map of services, `depends_on` and networks | - |
| `kubectl get … -o json` | a map of workloads, Services and Ingresses | - |

`@dbml/core` and `bpmn-moddle` are never dependencies of umlimator: install them yourself when you need them.

## Examples

```bash
python3 umlimator.py import workspace.dsl --out model.json            # a diagram you have already, as a model
python3 umlimator.py import classes.mmd --out classes.json            # a Mermaid classDiagram, as a UML class diagram (needs Node)
python3 umlimator.py import checkout.mmd --out checkout.json          # a Mermaid sequenceDiagram, as a UML sequence diagram (needs Node)
python3 umlimator.py import order.mmd --out order.json                # a Mermaid stateDiagram, as a UML state machine diagram (needs Node)
python3 umlimator.py import needs.mmd --out needs.json                # a Mermaid requirementDiagram, as a SysML requirement diagram (needs Node)
python3 umlimator.py import schema.mmd --out schema.json              # a Mermaid erDiagram, as an ER diagram (needs Node)
python3 umlimator.py import returns.mmd --typed --out returns.json    # a Mermaid flowchart as a flowchart (without --typed, a map)
python3 umlimator.py import workspace.json --out c4.json              # a Structurizr JSON workspace, as typed C4 views (needs Node)
python3 umlimator.py import schema.dbml --out schema.json             # DBML, as an ER diagram (needs Node and @dbml/core, installed by you)
python3 umlimator.py import plan.mmd --out plan.json                  # a Mermaid mindmap, as a mindmap (needs Node)
python3 umlimator.py import order.bpmn --out order.json               # BPMN XML, as a BPMN diagram (needs Node and bpmn-moddle, installed by you)
docker compose config --format json > compose.json && python3 umlimator.py import compose.json --out model.json
kubectl get deploy,sts,svc,ing -A -o json > cluster.json && python3 umlimator.py import cluster.json --out model.json
```

## How import reads a file

- It tells the format from the content, then the extension; `--format` decides.
- In a map, groups, boundaries, subgraphs, networks and namespaces become boxes. Structurizr's views stay views, a card opening the view below it.
- The typed Mermaid readers draw no boxes for groups: a class diagram's namespaces become packages, and a flowchart's subgraphs (with `--typed`) and an `erDiagram`'s are not read. The cards in them are, and each group left out is listed on stderr.
- A Structurizr, C4-PlantUML or Mermaid C4 source's people are people (`person`, or `user` outside the system), and its
  phone apps phones. A Structurizr workspace's `styles` give its elements their shapes (`shape Person`, `Cylinder`,
  `WebBrowser`, ...), in Structurizr's own order; a shape the map has no counterpart for is listed in `notImported`.
- A Mermaid flowchart read as a map keeps each node's shape: a hexagon draws as the map's hexagon, a cylinder as a database, and a shape the map has no card for (a circle, a diamond, a stadium, a subroutine, a rounded box, ...) draws as a card. Each node keeps Mermaid's name for its shape in `props.mermaidShape`. A dotted link is an `async` line, a thick one weight 2, `<-->` two lines, and subgraphs are boxes, nested as written. A map is drawn left to right; `TD`, `TB` or `BT` is kept as the view's `direction: "down"` for export. `classDef`, `class`, `style`, `linkStyle` and `click` are listed, not read.
- `export --format mermaid` on such a map writes it back as a flowchart (`writeMermaidFlowchart`): the shapes, dotted and thick links, labels and subgraphs, so importing the export gives the same model. What Mermaid cannot carry (a card's sublabel, a line's kind) is named in `%% not written:` lines.
- Whatever the file holds that `import` doesn't read is listed on stderr with its line (in JSON, its path).
- `--arrange` lays the model's map views, and its typed views of a type that reads the flow (C4 but deployment, flowchart, DFD, activity, interaction overview, use case, BPMN, the cloud types), out by business flow: each gets `arrange: "flow"`, and the JSON `import` prints lists them under `arranged`. Without it they lay out by rank. An arranged view that would draw worse is drawn ranked, as without it: a typed view where every arranged way draws more layout check problems than ranked ([Typed diagrams](../api/typed-diagrams.md)), and a map view with boxes where ranked draws no more problems and scores over 2 percent lower ([MapView](../api/model-and-schema.md#mapview)); a map view with no box is drawn arranged. It is not the default yet: on the import fixtures (`bench/models/a8.json`, measured 27 Nov 2026) the arranged layout scores 4284.41 against 4387.48 ranked on the layout score (lower better), but `check()` finds two problems arranged that the ranked layout has not, one on `checkout.mmd`'s view and one on `meals.mmd`'s, and the default waits until it draws none ([layout-flow note](../diagrams/notes/layout-flow.md) section 13, question 2).

What each element becomes, and what is left out: [`docs/module-api.md` § Import](../module-api.md#import-90).

## Export

```bash
python3 umlimator.py export order.json --out order.bpmn                  # a model's BPMN as BPMN XML, laid out (needs Node and bpmn-moddle)
python3 umlimator.py export classes.json --format mermaid --out out.mmd  # export supported typed views to Mermaid
python3 umlimator.py export map.json --format mermaid --view overview --out map.mmd   # a map view, as a Mermaid flowchart
```

`export` writes BPMN XML, Mermaid (via `export --format mermaid`), Draw.io (`.drawio` XML), Excalidraw (`.excalidraw` JSON), PlantUML, ArchiMate Open Exchange XML, OMG XMI 2.5, and SQL DDL across 6 dialects (`postgres`, `mysql`, `sqlserver`, `oracle`, `snowflake`, `bigquery`). All 7 public Mermaid writers (`writeMermaidClass`, `writeMermaidSequence`, `writeMermaidState`, `writeMermaidRequirement`, `writeMermaidEr`, `writeMermaidFlowchart`, `writeMermaidMindmap`) and bidirectional readers/writers are exported publicly on `@cyberskill/umlimator/all` and `@cyberskill/umlimator/io`.

A map view exported to Mermaid is a flowchart that `writeMermaidFlowchart` writes: each card of the view with its label
(the view's `nodeOverrides` first) and shape, each line the view draws with its label, and its boxes (`containers`) as
subgraphs, nested by `parent`. A card in two boxes sits in the deeper one, and an id Mermaid cannot take as written (a
keyword such as `end`, a space) is written as a name made of it (`N_end`, `my_db`) with a `%% id:` line that keeps the
id. A typed view no Mermaid writer takes (a C4 view, say) is an error that says why, and the file is left as it was:
`export` never writes a file that holds only comments.

For pin-preserving continuous synchronization (`syncModel()`), `umlimator.py sync` extracts models from Terraform/OpenTofu, Helm/Kustomize, OpenAPI 3.1, AsyncAPI 3.0, GraphQL SDL, Protobuf/gRPC, and SQL introspection/DDL while preserving 100% of manual `pins`, `nodeOverrides`, `stories`, `lenses`, and `rules`.

For pictures and documents rather than source formats:

| Output | How |
|---|---|
| SVG, PNG | `map.toSVG()`, `map.toPNG()`, the page's Export menu, or `umlimator.py stills` |
| PDF | `umlimator.py pdf` ([Command line](./cli.md#pdf)) |
| Animated PNG of a story | `umlimator.py record` |
| A self-contained page | `umlimator.py render` ([The standalone page](./standalone-page.md)) |
