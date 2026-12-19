# API reference

umlimator is one ES module with no dependencies, no build step and no network calls. It draws a map model into any
element, and its functions that read a model run in Node as well as in a browser. The types are hand-written in
[`lib/umlimator.d.ts`](../../lib/umlimator.d.ts); these pages explain each export. The history of every change is in
the [changelog](../changelog.md) and [releasing](../releasing.md).

```bash
npm install @cyberskill/umlimator
```

```js
import { render } from '@cyberskill/umlimator';
import '@cyberskill/umlimator/theme.css';

const map = render(document.getElementById('map'), model, {
  on: { select: e => console.log(e.target) },
});
```

## Entry points

| Import | File | What it gives you |
|---|---|---|
| `@cyberskill/umlimator` | `lib/umlimator.js` | Maps: the core 21-export API. A typed view (a diagram type) draws as plain cards, with a warning. |
| `@cyberskill/umlimator/all` | `lib/umlimator-all.js` | All 187 registered diagram types (+ `strat.loop-venn-pyramid` alias) drawn in their own notation, plus layout engines, diagnosis, I/O, and sync APIs. See [Typed diagrams](./typed-diagrams.md). |
| `@cyberskill/umlimator/core` | `lib/umlimator-core.min.js` | Zero-dependency ESM core (70 KB gzip) with no `render()` of its own: `layoutAsync()`, `loadSubsystem()`, and `loadDiagramPack()`. |
| `@cyberskill/umlimator/layout` | `lib/umlimator-layout.min.js` | Layered orthogonal layout engine chunk. |
| `@cyberskill/umlimator/map` | `lib/umlimator-map.min.js` | Map context and geometry chunk. |
| `@cyberskill/umlimator/analysis` | `lib/umlimator-analysis.min.js` | `validate()`, `diff()`, `drift()`, `diagnose()`, `splitView()`, stories and lenses. |
| `@cyberskill/umlimator/canvas` | `lib/umlimator-canvas.min.js` | Interactive SVG + Canvas/WebGL `LodRenderer`, editorial skins and editing. |
| `@cyberskill/umlimator/page` | `lib/umlimator-page.min.js` | Standalone viewer (`mountPage()`). |
| `@cyberskill/umlimator/io` | `lib/umlimator-io.js` | 7 Mermaid writers and bidirectional Draw.io, Excalidraw, PlantUML, ArchiMate XML, XMI 2.5 and SQL DDL I/O. |
| `@cyberskill/umlimator/sync` | `lib/umlimator-sync.js` | Pin-preserving `syncModel()`, IaC/API/DB extractors and telemetry normalization. |
| `@cyberskill/umlimator/uml`, `sysml`, `c4`, `bpmn`, `cloud`, `data`, `editorial`, `ea`, `sec`, `charts`, `ops`, `strategy`, `org`, `tech`, `sci`, `sysml2`, `ai`, `fin`, `cloudext`, `devops`, `proc`, `charts2`, `ux`, `cs`, `hw` | `lib/packs/<name>.js` | Modular diagram packs loaded statically or on demand via `loadDiagramPack()`. |
| `@cyberskill/umlimator/theme.css` | `lib/umlimator-theme.css` | The default `--um-*` palette, light and dark, 6 editorial skins, and fonts. Optional: a host may set the variables itself. |
| `@cyberskill/umlimator/schema.json` | `lib/umlimator.schema.json` | The model's JSON Schema (Draft 2020-12), for editors and validators. See [Model and schema](./model-and-schema.md#json-schema). |
| `@cyberskill/umlimator/element` | `lib/umlimator-element.js` | The `<umlimator-map>` custom element. See [Element and plugins](./element-and-plugins.md). |
| `@cyberskill/umlimator/markdown-it` | `lib/umlimator-markdown-it.js` | A markdown-it plugin (VitePress) for `umlimator` fenced blocks. |
| `@cyberskill/umlimator/remark` | `lib/umlimator-remark.js` | A remark plugin (Docusaurus, MDX) for the same blocks. |

`@cyberskill/umlimator` and `@cyberskill/umlimator/all` share one set of types and one API: switch the import to draw diagram types, and
nothing else changes.

From a CDN, with no install:

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@cyberskill/umlimator@2026.12.8/lib/umlimator-theme.css">
<script type="module">
  import { render } from 'https://cdn.jsdelivr.net/npm/@cyberskill/umlimator@2026.12.8/lib/umlimator.js';
</script>
```

## Functions

| Function | Needs a browser | What it does | Page |
|---|---|---|---|
| `render(container, model, options?)` | yes | Draws a model into an element and returns a `Handle`. | [render](./render.md#render) |
| `mountPage(container, model, options?)` | yes | The whole standalone viewer the CLI writes. | [render](./render.md#mountpage) |
| `layout(model, viewId, options?)` | no | One view's geometry: card boxes and line routes. | [render](./render.md#layout) |
| `layoutAsync(model, viewId, options?)` | no | Asynchronous layout via worker/ELK or dynamic subsystem loading. | [render](./render.md#layoutasync) |
| `registerLayoutEngine(engineOrId, maybeDef?)`, `getLayoutEngine(id)`, `listLayoutEngines()` | no | Pluggable layout engine registry (`fast-ortho`, `worker`, `layered-lod`). | [render](./render.md#layout-engines) |
| `registerOverlayProvider(name, fn)` | no | Registers a named overlay provider for `render()`. | [render](./render.md#overlay-providers) |
| `registerDiagramType(name, def?)`, `diagramOf(view)`, `loadDiagramPack(diagramType)`, `loadSubsystem(kind)` | no | Diagram type registry and dynamic chunk/pack loaders. | [typed diagrams](./typed-diagrams.md#modular-packs-and-registry) |
| `check(model, viewId, options?)` | no | The layout check on that geometry: overlaps, crossings, detours, misplaced labels. | [render](./render.md#check) |
| `diagnose(model, viewId?, options?)` | no | Architecture diagnosis: SPOFs, cycles, hotspots, blast radius and Well-Architected score. | [apply and commands](./apply-and-commands.md#diagnose) |
| `splitView(model, viewId, options?)` | no | Splits a dense view into clustered sub-views and an index view. | [apply and commands](./apply-and-commands.md#splitview) |
| `diagnosisOverlayProvider(ctxOrModel, viewId?, options?)` | no | Built-in `'diagnosis'` overlay provider. | [apply and commands](./apply-and-commands.md#diagnose) |
| `validate(model)` | no | The model's own errors and warnings, each with where it is. | [apply and commands](./apply-and-commands.md#validate) |
| `migrate(model)` | no | The model at the schema version this release reads. | [model and schema](./model-and-schema.md#migrate) |
| `apply(model, commands)` | no | The next model after a transaction of commands. | [apply and commands](./apply-and-commands.md#apply) |
| `history(model, limit?)` | no | Undo and redo for a host that applies models. | [apply and commands](./apply-and-commands.md#history) |
| `references(model, id)` | no | Every place a model names an element. | [apply and commands](./apply-and-commands.md#references) |
| `rules(model)` | no | Every rule in `model.rules` the model breaks, view by view. | [apply and commands](./apply-and-commands.md#rules) |
| `diff(before, after)` | no | What changed between two models, as one model to draw. | [apply and commands](./apply-and-commands.md#diff) |
| `drift(model, observed)` | no | The map against the traffic seen: lines nobody drew, lines that carried nothing. | [apply and commands](./apply-and-commands.md#drift) |
| `describe(model, viewId)` | no | A view in plain sentences. | [apply and commands](./apply-and-commands.md#describe) |
| `paths(model, viewId, from, to)` | no | Every card and line on a path between two cards. | [apply and commands](./apply-and-commands.md#paths) |
| `reach(model, viewId, from, options?)` | no | What a card leads to, or what leads to it. | [apply and commands](./apply-and-commands.md#reach) |
| `critical(model, viewId, options?)` | no | The slowest or costliest path along a view's lines. | [apply and commands](./apply-and-commands.md#critical) |
| `storyFromFlow(model, viewId, options?)` | no | A story told from a view's main flow, one step per main card, branches as chapters. | [apply and commands](./apply-and-commands.md#storyfromflow) |
| `storyFromDiff(before, after, viewId, options?)` | no | A story of what changed on a view: the cards and lines added, changed or removed, along its main flow. | [apply and commands](./apply-and-commands.md#storyfromdiff) |
| `whatIf(model, viewId, options)` | no | What loses its way when cards are taken out. | [apply and commands](./apply-and-commands.md#whatif) |
| `otlpSpans(otlp)` | no | The spans of an OpenTelemetry trace, ready for `replay()`. | [events and state](./events-and-state.md#otlpspans) |
| `sequenceFromTrace(model, spans, options?)` | no | A trace kept as a numbered view of the model. | [events and state](./events-and-state.md#sequencefromtrace) |
| `writeMermaid*`, `readDrawio`/`writeDrawio`, `readExcalidraw`/`writeExcalidraw`, `readPlantUml`/`writePlantUml`, `readArchimateXml`/`writeArchimateXml`, `readXmi`/`writeXmi` | no | Bidirectional interchange readers and writers. | [apply and commands](./apply-and-commands.md#interchange-and-sync) |
| `syncModel(...)`, `extract*`, `normalizeObserved(...)`, `exportSqlDdl(...)` | no | Pin-preserving IaC/API/DB sync, telemetry normalization and SQL DDL export. | [apply and commands](./apply-and-commands.md#interchange-and-sync) |

None of them changes the model it is given: each one that returns a model returns a new one.

## Types

| Group | Types | Page |
|---|---|---|
| Drawing | `RenderOptions`, `Handle`, `ExportOptions`, `Geometry`, `CheckIssue`, `LayoutOptions`, `LayoutEngine`, `LayoutEngineId`, `LodRenderer`, `EditorialSkin` | [render](./render.md) |
| The model | `MapModel`, `MapNode`, `MapEdge`, `MapView`, `Shape`, `Badge`, `WireKind`, `Element`, `Ref`, `Selector`, `LensSelector`, `Lens`, `Rule`, `Story`, `StoryStep`, `FlowStory`, `ComplexityBudget`, `DiagramTypeId` | [model and schema](./model-and-schema.md) |
| Changing and reading a model | `Command`, `History`, `Reference`, `Problem`, `RuleBreak`, `DiffResult`, `Observed`, `DriftResult`, `DiagnosisFinding`, `DiagnosisReport` | [apply and commands](./apply-and-commands.md) |
| Events, state and marks | `Events`, `Change`, `Hint`, `MapState`, `StoryPlayer`, `Overlay`, `CardMark`, `LineMark`, `Lit`, `Span`, `Replay` | [events and state](./events-and-state.md) |
| The element | `UmlimatorMap` | [element and plugins](./element-and-plugins.md) |
| Diagram types | `UmlClassElementType`, `C4ViewType`, `BpmnElementProps` and the rest of each type's vocabulary | [typed diagrams](./typed-diagrams.md) |

## Pages

- [render](./render.md): `render()`, the `Handle` it returns, `mountPage()`, and `layout()` and `check()` in Node.
- [Model and schema](./model-and-schema.md): what a model holds, the JSON Schema, and `migrate()`.
- [Apply and commands](./apply-and-commands.md): changing a model with `apply()` and `history()`, and reading it with
  `validate()`, `rules()`, `diff()`, `drift()`, `describe()`, `paths()`, `reach()`, `critical()` and `whatIf()`.
- [Events and state](./events-and-state.md): the events a map emits, `MapState`, layers of marks, stories, tours and
  trace replays.
- [Element and plugins](./element-and-plugins.md): `<umlimator-map>`, and the markdown-it and remark plugins.
- [Typed diagrams](./typed-diagrams.md): `@cyberskill/umlimator/all`, the typed element envelope and each diagram type's vocabulary.
