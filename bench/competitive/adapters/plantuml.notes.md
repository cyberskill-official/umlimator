# PlantUML adapter notes (`plantuml.mjs`)

Added 2026-12-15 (DEVIATIONS.md 12): the one Java-based UML/C4 diagrams-as-code tool, run in its official container
image because the bench machine has no Java.

## Install (`setup.sh`)

- `docker pull plantuml/plantuml:1.2026.10@sha256:2cf2f097652701319e29b9e6a809e68d4ddb06fbeeb696705c097da8fa6d0507`
  (multi-arch: amd64 and arm64, so it runs natively on both bench machines).
- `-version`: PlantUML 1.2026.10 (git a00edda, GPL distribution), Temurin Java 21.0.13. The image bundles Graphviz
  14.0.1 at `/usr/local/bin/dot`, which PlantUML uses for the layout of a component diagram.

## Source produced

```plantuml
@startuml
left to right direction            ' only when the hint is LR; TB is PlantUML's default
component "Web shop" as n_web
package "Edge" as g_edge {         ' one package per group, nested as the neutral graph nests
  component "API gateway" as n_gw
}
n_web --> n_gw : "calls"
@enduml
```

- A component diagram (components, packages, dependency arrows): the documented form for an architecture of parts and
  groups. Default skin, no `skinparam`, no hand-placed positions.
- Labels: every ASCII character outside letters, digits, space and `.,:;()=?!/@#%$+` is written as PlantUML's
  `<U+XXXX>` escape, so `**`, `__`, `--`, `~~`, `""`, `[[`, `<b>`, quotes and `\n` are drawn as typed, not read as
  creole markup. Non-ASCII text (Vietnamese, CJK, Arabic, emoji) is written as is. The 10 node labels of `e_labels` came
  back exactly as given.
- Ids are the neutral ids, used as PlantUML aliases. An edge to an undeclared id is passed through unchanged.

## What is run

`node adapters/docker-run.mjs <src.puml> <out.svg> plantuml/plantuml:1.2026.10@sha256:... -tsvg -pipe`: the source on
stdin, the SVG from stdout, no volume mounted. A syntax error exits 200 with `ERROR` and the line on stderr; the
wrapper then removes the output. The measured time includes starting the container and the JVM (about 2-3 s).

## Id mapping (extract)

| drawn | selector | neutral id |
|---|---|---|
| node | `g.entity[data-qualified-name]` | last segment of the dotted name (`g_edge.g_in.n_o` -> `n_o`); box = its first `rect` |
| group | `g.cluster[data-qualified-name]` | last segment; box = the package outline `path` (tab included) |
| edge | `g.link[data-entity-1][data-entity-2]` | the two `id="entNNNN"` of the entities, from then to; path = its `path` |

A label is one `<text>` per styled run; runs are joined with a space and whitespace collapsed. The SVG has absolute px
width and height, so Chrome draws it at 1:1 and nothing is rescaled. The arrowhead is a separate polygon; the path stops
about 5 px before the target box, inside the protocol's 16 px tolerance, so the path is not extended.

## Selftest (2026-12-15)

`node bench/competitive/adapters/selftest.mjs plantuml`: exit 0, nodes 8/8, groups 3/3, edges 10/10, no missing or
unknown ids, no label mismatch. On `data/e_labels.json`: nodes 10/10, groups 2/2, edges 12/12, no label mismatch.
