# Apply and commands

Changing a model with commands, keeping undo, and reading a model: its problems, broken rules, changes, drift, paths
and words. Every function here is pure and runs in Node or a browser with no DOM. Back to the [API reference](./index.md).

The examples use this model:

```js
const model = {
  title: 'Shop', root: 'system',
  nodes: [
    { id: 'web', label: 'Web app', kind: 'frontend' },
    { id: 'api', label: 'Shop API', kind: 'backend', owner: 'orders' },
    { id: 'db', label: 'Orders DB', kind: 'database', owner: 'orders' },
  ],
  edges: [
    { id: 'web-api', from: 'web', to: 'api', label: 'calls', latency: 40 },
    { id: 'api-db', from: 'api', to: 'db', label: 'reads', kind: 'state', latency: 5 },
  ],
  views: [{ id: 'system', title: 'System', nodeIds: ['web', 'api', 'db'], edges: ['web-api', 'api-db'] }],
};
```

## apply

```ts
function apply<M extends MapModel>(model: M, commands: Command | Command[]): M;
```

The model after a transaction: one [`Command`](#command), or a list run in order, on a copy. It is all or nothing: a
command that cannot run throws, and none of the transaction is applied. The model passed in is never changed.

| Parameter | What it is |
|---|---|
| `model` | The model to start from. |
| `commands` | One command or a list, run in order. |

Returns the next model. Undo is the model before: keep it with [`history()`](#history).

`delete` takes with it the element's members, what it owns, the lines to them and every place that names them (see [`references()`](#references)); one already gone in the same transaction is passed over. `hide` takes an element out of one view, with everything the view says of it: the lines to it, and a reply (`props.replyTo`) with its call, whether the view holds that line or lists a model line by id. It refuses the view's `subject`, or an element that holds the subject as a member, and says why: change the view's subject with `set`, or delete the element from the model. It also refuses an element that lives only in that view (the view's own node or line, from `add` with `in: 'view'`), since hiding it would delete it: use `delete`. A member is shown with its owner, so `hide` of one is refused too: collapse its compartment with `set` of `present`, or delete it.

```js
import { apply } from '@cyberskill/umlimator';

const next = apply(model, [
  { op: 'set', id: 'api', path: 'label', value: 'Orders API' },
  { op: 'add', element: { id: 'cache', label: 'Cache', kind: 'database' }, view: 'system' },
  { op: 'delete', id: 'db' },
]);
map.update(next);
```

```js
try { apply(model, { op: 'delete', id: 'ghost' }); }
catch (err) { console.log(err.message); }   // delete: "ghost" is not an element
```

On a typed view, editing gestures emit an [`edit`](./events-and-state.md#edit) event whose `commands` the host passes
to `apply()`. A map view emits [`change`](./events-and-state.md#change) instead, which the host turns into its own
update (or into commands).

## Command

```ts
type Command =
  | { op: 'set'; id: string; path: string | string[]; value: unknown }
  | { op: 'set'; view: string; path: string | string[]; value: unknown }
  | { op: 'add'; element: { id: string; [key: string]: unknown }; owner?: string; index?: number; view?: string; in?: 'model' }
  | { op: 'add'; element: { id: string; [key: string]: unknown }; view: string; index?: number; in: 'view'; owner?: never }
  | { op: 'move'; id: string; index: number; owner?: string; view?: never }
  | { op: 'move'; id: string; view: string; index: number; owner?: never }
  | { op: 'hide'; id: string; view: string }
  | { op: 'delete'; id: string }
  | { op: 'reparent'; id: string; parent: string | null }
  | { op: 'addView'; view: MapView; index?: number };
```

| Command | What it does |
|---|---|
| `set` with `id` | Sets a field of an element. `path` is a dotted path (`props.ends.to.multiplicity`), or a list of keys when a key holds a dot. `value: undefined` removes the field. `id`, `members`, `parent`, `from` and `to` change by their own commands, not by `set`. |
| `set` with `view` | Sets a field of a view the same way (`['present', 'order.total', 'collapsed']`). |
| `add` | Adds an element to the model: a node, a line (with `from` and `to`), or with `owner` a member of that element, at `index`. With `view`, the view shows it too. A model line whose `from` or `to` names no element or box when the transaction ends throws, with `code` `edge-unknown-end` as `validate()` says it; an end added later in the same transaction counts. |
| `add` with `in: 'view'` | Adds an element to the view's own list for its kind: a line or an inline item to `edges`, a node to `nodes`, else `fragments`. |
| `move` | Moves an element to `index` among its owner's members, to a new `owner`, or within a view's list. A model element's member never goes under a node one view alone holds: that `move` throws, as `reparent` does. |
| `hide` | Takes an element out of one view, and everything the view says of it. Refused for the view's `subject` (or an element that holds it as a member), for an element that lives only in that view (its own node or line: use `delete`), and for a member (shown with its owner). |
| `delete` | Deletes an element, its members, what it owns, the lines to them and every reference to them. A model element owned by something one view alone holds (a view's own node) is kept: it moves to its nearest owner left, else to none. |
| `reparent` | Gives an element a new owner (`parent`), or none with `null`. A node one view alone holds owns only that view's own elements: `reparent`, or `add` with `parent`, of a model element (or another view's) under it throws, and `validate()` warns of a model saved with one. A card that `add`, `reparent`, `move` or `set` makes a drawn box has its story steps' and tour's node and badge `Ref`s on that view made its box's, and its chip `Ref`s dropped. |
| `addView` | Adds a view at `index`, else last. Refused when its id is taken. No command deletes a view. |

```js
import { apply } from '@cyberskill/umlimator/all';

const next = apply(classModel, [
  { op: 'add', owner: 'order', element: { id: 'order.placedAt', type: 'uml.Property', label: 'placedAt', props: { valueType: 'Date' } } },
  { op: 'set', id: 'order', path: 'props.isAbstract', value: true },
  { op: 'hide', id: 'customer', view: 'classes' },
]);
```

## history

```ts
function history(model: MapModel, limit?: number): History;
```

Undo and redo for a host. Push each model you apply, and hand what `undo()` and `redo()` return to [`handle.update()`](./render.md#update). `limit` caps how many steps back it keeps (default 100): `history(model, 2)` allows two undos.

## History

```ts
interface History { readonly model: MapModel; readonly canUndo: boolean; readonly canRedo: boolean; push(m: MapModel): MapModel; undo(): MapModel; redo(): MapModel }
```

| Member | What it is |
|---|---|
| `model` | The current model. |
| `canUndo`, `canRedo` | Whether there is a model before or after it. |
| `push(m)` | Makes `m` the current model, drops any redo, and returns `m`. |
| `undo()`, `redo()` | Steps back or forward and returns that model. |

```js
import { render, apply, history } from '@cyberskill/umlimator/all';

const steps = history(model);
const map = render(el, model, {
  editable: true,
  on: { edit: e => { try { map.update(steps.push(apply(steps.model, e.commands))); } catch (err) { say(err.message); } } },
});
undoButton.onclick = () => { if (steps.canUndo) map.update(steps.undo()); };
redoButton.onclick = () => { if (steps.canRedo) map.update(steps.redo()); };
```

`examples/class-editor.html` and `examples/edit.html` are working hosts.

## references

```ts
function references(model: MapModel, id: string): Reference[];
```

Every place a model names an element, other than the element itself: what [`delete`](#command) cleans up. Use it to
warn before a delete, or to find what uses an element.

```js
references(model, 'db');
// [ { path: ['edges', 1, 'to'], kind: 'end' }, { path: ['views', 0, 'nodeIds', 2], kind: 'view' } ]
```

## Reference

```ts
interface Reference { path: (string | number)[]; kind: string }
```

`path` is the keys from the model down to the place. `kind` is what the place is: `end`, `parent`, `part`, `view`,
`pin`, `present`, `override`, `subject`, `story`, `lens`, `rule` or `prop` (a property a diagram type declares as a
reference). Later releases may add kinds.

## validate

```ts
function validate(model: MapModel, options?: { strict?: boolean; budget?: ComplexityBudget | false }): Problem[];
```

The model's own problems, before anything is drawn. Errors draw as holes or not at all: ids that are missing, repeated
or name nothing, a box inside itself, a schema version newer than this release reads. Warnings draw other than they
say: an unknown kind, weight or side, a view a card opens that is not loaded yet. A line from a card to itself is drawn
as a small loop round the card's top right corner, with its label. With
`@cyberskill/umlimator/all`, each diagram type's own rules are checked too. An empty list means the model is sound.

```js
import { validate } from '@cyberskill/umlimator';
validate({ nodes: [{ id: 'a' }], views: [{ id: 'v', nodeIds: ['a', 'b'] }] });
// [ { level: 'error', path: 'views[0].nodeIds[1]', message: '"b" is not a card',
//     code: 'unknown-card', ids: ['v', 'b'], fix: 'Add the card to the model\'s nodes, or take its id out of the list.' } ]
```

It also warns of what no release reads or draws, which is most often a slip: a misspelt field on a card, line, view or
box (`labl` on a card, with the nearest known name in the fix), an unknown card kind or shape, a diagram type id it does
not know (with the nearest one), a view with a `diagram` in a model with no `schemaVersion` 2 or 3 (the view is drawn as
a map), and a map view's own card (in its `nodes`) that its `nodeIds` leaves out. Each is a warning, so a model that was
valid stays valid. `validate(model, { strict: true })` says the codes marked strict in the table below as errors, for a
CI gate or an agent that should not go on with a slip. With `strict` it also says every field no release reads (a host's
own fields too) of a node, an edge, a view, a box or the model's top level, the only objects whose fields it looks at, and every card with no `type` that no view lists (`hide` leaves such a
card on purpose, so it is not said without `strict`).

A fix is written for the model it is about, where the model says enough. A line's end, or an entry of a view's `nodeIds`, that names nothing says the id it most likely meant (`Did you mean "loan"?`): the one element whose label was written where its id goes, or the one id a letter or two away. Two ids as near as each other get no guess, nor does a word of one or two letters. A `diagram` written on the model, where no release reads it, says the view to move it to (`diagram-on-model`). A view's `nodes` that holds ids says to rename it `nodeIds`, `"kind": "uml.Class"` says to write it as `"type"`, a line with no `from` says so (and that `source` is not it), and an operation whose label holds its own brackets says the name to write (`operation-brackets`): a label that ends with a bracketed list of its own (`open(code)`) is drawn as written, with `props.parameters` left out, and any other bracket in a label (`open(code`) is followed by the list the type draws. The table below shows each code's fix with nothing filled in.

## Problem

```ts
interface Problem { level: 'error' | 'warning'; path: string; message: string; code: string; ids: string[]; fix: string; rule?: string }
```

`path` says where, as `views[2].nodeIds[4]`. `code` names the problem and stays the same from release to release, so a
script or an agent can act on it; the message may be reworded. `ids` are the ids involved: the elements the path runs
through (the view, the card, the line), then the id the field names (a missing end, a card a list names). `fix` says in
one sentence what to change. A diagram type's own rule has its `rule` id as `code`. The codes:

<!-- validation-codes:start (node tools/validation-codes.mjs) -->

| Code | Level | Fix |
|---|---|---|
| `unreadable-value` | error | Write the value as plain JSON: text, a number, a list or an object with no getter, Symbol or "toString" key. |
| `schema-version-newer` | error | Upgrade umlimator, or write the model at schemaVersion 3 or lower. |
| `schema-version-invalid` | warning | Set schemaVersion to 2 (typed views) or 3, or remove it for a map. |
| `nodes-not-a-list` | error | Give the model a "nodes" list, even an empty one. |
| `no-views` | error | Add a view: { "id": "overview", "nodeIds": [...] }. |
| `not-an-object` | error | Write this entry as a JSON object with the fields the message names. |
| `not-a-list` | error or warning | Write this field as a JSON list ([...]), or remove it. |
| `unknown-property` | warning when a likely misspelling (error, for any unknown field, with `strict`) | Remove "&lt;field>": no release reads it. |
| `diagram-needs-schema-version` | warning (error with `strict`) | Add "schemaVersion": 2 to the model, or remove "diagram" for a map view. |
| `unknown-diagram` | warning (error with `strict`) | Use a registered diagram type id (docs/types/), and import umlimator/all or its pack. |
| `diagram-on-model` | warning (error with `strict`) | Move it to the view: { "id": "&lt;id>", "diagram": "uml.class", "nodeIds": [...] }. Each view names its own diagram type. |
| `diagram-malformed` | warning | Write the diagram id as &lt;notation> or &lt;notation>.&lt;kind>, as "uml.class". |
| `missing-id` | error | Give the entry an "id": text that is unique in the model. |
| `duplicate-id` | error | Rename one of the two so every id is unique. |
| `id-shared` | error | Rename the line or box: a card, a line and a box never share an id. |
| `id-has-arrow` | error | Rename the element: "->" in an id is kept for the names of lines with no id. |
| `listed-twice` | warning | Remove the second entry from the list. |
| `edge-unknown-end` | error | Point the line at the id of a card, element or box that exists, or add that card first. |
| `unknown-part` | error | Name an element of the model in the end's part, or remove it. |
| `unknown-card` | error | Add the card to the model's nodes, or take its id out of the list. |
| `unknown-view` | error | Name the id of a view of the model. |
| `unknown-box` | error | Name a box of the same view (its containers), or remove the reference. |
| `unknown-line` | error | List the id of a line of the model, or remove it from the list. |
| `unknown-parent` | error | Set parent to the id of a node, member or fragment, or remove it. |
| `unknown-subject` | error | Set the view's subject to the id of an element, or remove it. |
| `unknown-element` | warning | Remove the entry, or rename its key to the id of an element. |
| `edge-end-not-in-view` | warning | Add the card to the view's nodeIds, or take the line out of the view's edges. |
| `not-in-view` | error or warning | Add the card to the view's nodeIds, or take it out of this list. |
| `parent-in-other-view` | warning | Choose a parent the model holds, or add this element to that view's own nodes. |
| `cycle` | error | Break the loop: one of the boxes or elements on it needs another parent, or none. |
| `box-overlap` | warning | Keep the card in one box, or nest one box in the other with parent. |
| `empty-box` | warning | List a card of the view in the box's nodeIds, or remove the box. |
| `edge-self-loop` | warning | Point the line at another card or box, or remove it. |
| `edge-into-own-box` | warning | Join the line to a card or box outside the box, or remove it. |
| `line-not-drawn` | warning | Take the line out of the view's edges, or give it a line type this diagram draws. |
| `node-not-shown` | error (with strict only) | List "&lt;id>" in a view's nodeIds, or remove the card. |
| `view-node-not-listed` | warning (error with `strict`) | Add "&lt;id>" to the view's nodeIds. |
| `opens-unknown-view` | warning | Add the view to the model, or make sure the host loads it when it is opened. |
| `unknown-kind` | warning (error with `strict`) | Use a kind the map knows (docs/maps/model.md), or remove kind. |
| `unknown-shape` | warning (error with `strict`) | Use one of the shapes the message lists, or remove shape. |
| `unknown-line-kind` | warning (error with `strict`) | Use calls, feeds, triggers, state or guard, or remove kind. |
| `type-malformed` | warning | Give the element a type written &lt;notation>.&lt;Name>, as "uml.Class". |
| `unknown-type` | warning (error with `strict`) | Use an element, member or line type the diagram's page lists (docs/types/). |
| `operation-brackets` | warning | Write the name alone in label and each parameter in props.parameters, as [{ "name": "code", "valueType": "String" }]: the brackets are drawn for you. |
| `person-icon-on-browser` | warning | Set kind "person" (or shape "person") to draw a person. |
| `not-text` | warning | Write the value as text (in quotes). |
| `wrong-value-type` | warning | Write the value as text, as the message says. |
| `source-citation` | warning | Write the citation as { "path": "src/a.js", "lines": "12-20", "anchor": "text in those lines", "hash": "sha256:..." }: a path from the repository root, and what `umlimator.py cite` prints for it. |
| `size-over-max` | warning | Use a smaller number, or remove the field to size it by its content. |
| `pin-off-grid` | warning | Pin the card nearer the others, or remove its place to lay it out. |
| `pins-ignored` | warning | Remove layout from this view: the type places its own elements. |
| `change-case` | warning | Write the change mark in lower case. |
| `main-flow` | warning | Mark one path of lines flow "main", with no loop and one line in and out of each card, or number the steps as one chain. |
| `arrange-ignored` | warning | Remove arrange from this view. |
| `xml-bad-character` | warning | Remove the control character, U+FFFE, U+FFFF or lone surrogate from the text. |
| `invalid-value` | warning | Use one of the values the message names, or remove the field. |
| `rule-incomplete` | error | Give the rule from, to or noCycles: true. |
| `selector-unknown-kind` | warning | Use a kind the map knows, or remove it from the selector. |
| `selector-unknown-key` | warning | Use id, kind, container, owner, line (a lens) or not, or remove the key. |
| `selector-picks-nothing` | warning | Name a card, box, owner or line kind the model has, or remove it from the selector. |
| `story-no-steps` | error | Give it a list of steps, each with a view. |
| `step-target` | error or warning | Name a card, box or line the step's view draws, or a Ref object of the right type. |
| `unclassified` | error or warning | Read the message: it says what is wrong and how it is drawn meanwhile. |
| `complexity-budget` | warning (error with budget strict) | Split the view (splitView()), or raise the budget in model.budget or view.budget. |

A diagram type's own rule has its rule id as code, with the fix "Change the element so it keeps this diagram type's rule..." and the message's words: `action-self-control`, `agent-guardrail`, `agent-self-loop`, `ali-cidr`, `ali-vswitch-vpc`, `alluvial-flow`, `application-ends`, `architecture-rule`, `argument-cycle`, `argument-evidence`, `association-class`, `ast-cycle`, `attack-tree-cycle`, `attack-tree-gate-children`, `attack-tree-likelihood`, `auth-pkce`, `auth-tls`, `automata-accept`, `automata-start`, `automata-symbol`, `axo-layer`, `bar-numeric`, `blast-circuit-breaker`, `blast-origin`, `blast-radius`, `blueprint-failpoint`, `bowtie-effectiveness`, `bowtie-hazard`, `boxplot-order`, `browser-cycle`, `budget-overflow`, `budget-tokens`, `bullet-ranges`, `bump-rank`, `calendar-date`, `candle-ohlc`, `canvas-block`, `canvas-coverage`, `cf-tunnel-origin`, `chem-stoich`, `chem-yield`, `chen-entity-key`, `chen-rel-degree`, `chord-value`, `cicd-gate-prod`, `circular-dependency`, `classifier-names`, `cmmn-case-plan`, `cncf-maturity`, `comment-link`, `communication-kinds`, `compliance-evidence`, `compliance-status`, `concept-focus`, `concept-linking-phrase`, `consensus-single-leader`, `consensus-term`, `control-coverage`, `control-layer`, `delta-retired-flow`, `delta-state`, `dep-cycle`, `dep-hotspot`, `diamond-phase`, `dim-fact-present`, `dim-join-target`, `direct-db-access`, `dmn-decision-inputs`, `dmn-hit-policy`, `donut-value`, `dp-contract`, `dp-flow`, `driver-cycle`, `driver-operator`, `ds-btree-sorted`, `dumbbell-numeric`, `dv-hub-bk`, `dv-sat-parent`, `em-command-event`, `em-event-lineage`, `empathy-quadrant`, `entity-cycle`, `entity-ownership-pct`, `epc-alternation`, `epc-start-end-event`, `es-hotspot-label`, `es-policy-flow`, `eta-branch-sum`, `eta-prob-range`, `eval-score-range`, `exploded-offset`, `extension-ends`, `feature-support`, `fishbone-effect`, `floorplan-cooling`, `floorplan-power`, `flow-ends`, `fluid-source`, `forces-intensity`, `forest-ci`, `freeform-bounds`, `fta-acyclic`, `fta-gate-kind`, `fta-probability`, `fund-amount`, `fund-currency`, `gantt-cycle`, `gantt-duration`, `general-cycle`, `general-req-id`, `generalization-cycle`, `geno-age`, `geno-sex`, `git-cycle`, `git-merge`, `grid-rel-type`, `heatmap-dup`, `hexmap-dup`, `hotspot`, `hybrid-asn`, `ic-port-dir`, `idef0-icom-sides`, `idef0-node-number`, `import-ends`, `it-legacy-owner`, `it-lifecycle`, `journey-pain`, `journey-score`, `k8s-hpa-bounds`, `k8s-namespace`, `kanban-blocked-reason`, `kanban-wip`, `kmap-value`, `ladder-coil`, `line-inside`, `line-numeric`, `lineage-acyclic`, `lineage-column-ref`, `logic-level`, `lvp-items`, `lvp-mode`, `marimekko-positive`, `markov-prob`, `markov-row-sum`, `matrix-bounds`, `medallion-direction`, `medallion-quality`, `memory-overlap`, `memory-size`, `mesh-split-sum`, `message-link`, `missing-auth-boundary`, `mitre-coverage`, `mitre-technique-id`, `mlops-metric`, `mlops-promote`, `multiplicity`, `nested-cycle`, `nested-parent`, `net-centrality`, `net-cidr`, `net-subnet-tier`, `net-weight`, `nn-cycle`, `nn-heads`, `oci-cidr`, `oci-compartment`, `onto-predicate-label`, `onto-subclass-acyclic`, `org-cycle`, `org-multi-manager`, `orphan-nodes`, `package-names`, `packet-bits`, `packet-overlap`, `parallel-dims`, `parameter-bound`, `pareto-nonneg`, `part-multiplicity`, `part-type`, `pert-cycle`, `pert-estimates`, `petri-bipartite`, `petri-tokens-nonneg`, `phylo-acyclic`, `phylo-bootstrap`, `phylo-branch`, `pid-tag`, `plot-coord`, `plot-domain`, `polar-value`, `present-values`, `privacy-cross-border`, `privacy-lawful-basis`, `procedure-gate-owner`, `procedure-stage-empty`, `qp-cost-nonneg`, `qp-root-operator`, `quadrant-range`, `queuing-rate`, `rack-u-bounds`, `rack-u-overlap`, `radar-axes`, `radar-values`, `rag-dim`, `rag-index`, `railroad-empty`, `rbac-effect`, `rbac-ends`, `ridgeline-values`, `roadmap-horizon`, `sankey-value`, `sbgn-catalysis`, `sbgn-process`, `scatter-size`, `schematic-value`, `sd-polarity`, `seq-message-ends`, `seq-sort`, `sipoc-five-columns`, `sipoc-forward-flow`, `sitemap-cycle`, `sitemap-slug`, `slope-numeric`, `spof`, `sql-column-unique`, `sql-fk-target`, `sql-pk`, `state-initial-in`, `statechart-history`, `story-orphan`, `story-release`, `stream-lag-warn`, `stride-category`, `sunburst-positive`, `swimlane-assignment`, `sysml2-kerml`, `sysml2-req-id`, `sysml2-satisfy`, `sysml2-specialize-cycle`, `sysml2-verify`, `tel-slo-threshold`, `timeline-date`, `timeline-order`, `timing-kinds`, `topic-parent`, `tree-cycle`, `tree-root`, `treemap-positive`, `trust-boundary-crossing`, `unit-nonneg`, `unmitigated-threat`, `upset-sets`, `use-case-owner`, `vpc-balance`, `vsm-cycle-time`, `vsm-value-stream`, `wavedrom-data`, `wavedrom-wave`, `wf-kind`, `wireframe-cta`, `wireviz-pin`. The rules `sort`, `internal-trigger`, `icon-set`, `c4-box-line`, `item-flow` say what to write in place of that sentence.

<!-- validation-codes:end -->

## rules

```ts
function rules(model: MapModel): RuleBreak[];
```

Every [rule](./model-and-schema.md#rule) in `model.rules` the model breaks, view by view. No browser needed. The map
draws the lines that break a rule in rose, with a mark that names it; `umlimator.py check` fails on any break.

A card, box or line marked removed (`change: "removed"`, as [`diff()`](#diff) draws back what a change took out) counts for nothing, so on a diff model `rules()` finds what the model after breaks: a pull request that takes out the line breaking a rule shows that line removed, with no rule mark.

```js
import { rules } from '@cyberskill/umlimator';
const m = {
  nodes: [{ id: 'web', label: 'Web app', kind: 'frontend' }, { id: 'db', label: 'Orders DB', kind: 'database' }],
  edges: [{ id: 'w-d', from: 'web', to: 'db' }],
  views: [{ id: 'system', nodeIds: ['web', 'db'] }],
  rules: [{ id: 'no-db-from-web', title: 'The web app never reads the database', from: { id: 'web' }, to: { kind: 'database' } }],
};
rules(m);
// [ { rule: 'no-db-from-web', view: 'system',
//     message: 'view system: edge Web app→Orders DB breaks rule "The web app never reads the database"',
//     targets: [ { type: 'edge', ids: ['w-d'], view: 'system' } ] } ]
```

## RuleBreak

```ts
interface RuleBreak { rule: string; view: string; message: string; targets: Ref[] }
```

A rule broken in a view: the rule's id, the view, the message as `umlimator.py check` prints it, and the lines (and for a
cycle, the boxes) it is about, as [`Ref`](./model-and-schema.md#ref)s to pass to [`highlight()`](./render.md#highlight).

## diff

```ts
function diff(before: MapModel | null, after: MapModel | null, options?: { stable?: boolean }): DiffResult;
```

What changed from one model to the next, as one model to draw: `after`, with each card marked added, changed or
removed, and each line likewise. What was removed comes back in its views, boxes and places, faded and struck
through. Cards and lines match by id (a line without one by its ends). Neither input is changed. `null` stands for an
empty model, so `diff(null, model)` marks everything added.

```js
import { diff } from '@cyberskill/umlimator';
const d = diff(model, apply(model, { op: 'set', id: 'api', path: 'label', value: 'Orders API' }));
d.summary;   // [ 'renames Shop API to Orders API' ]
d.views;     // [ 'system' ]
render(el, d.model, { view: d.views[0] });
```

A member drawn as its own shape (a part, a port, a lane) that was renamed or retyped is marked changed and said by its name ("renames charge to inlet in Battery"). On a typed view, what the type draws that is no element or line of its own is marked from the view laid out before and after, and written to the view's `diffMarks`: the ports a retyped part gained or lost, a containment line that is new, a C4 implied line or a requirement's containment from an owner an element left or a cleared or re-pointed association-class tie (drawn back, removed, the tie with `type: 'tie.AssociationClass'` and `tie` naming the association), and no mark on a shape whose picture the change leaves as it was. A typed view is listed in `views` for what it draws from other elements only when its picture changed; a shape's accessible name alone does not count (a C4 implied line naming a relationship whose label it does not draw). On a map or typed view that lists `edges`, a model line the view still lists to a card taken out of it, drawn back removed, is named in `diffMarks.listed`, so a reader of the model after tells it from a line the view stopped listing. A re-pointed line is said as changed, and as taken out of a view (by its old ends) or put into one (by its new ends) only where the view drew it on one side alone: a view drawn as a map draws a line only when both its ends are on the view, whether it lists its lines or not, and one taken out of it is drawn back removed between its old ends, a copy with no id, since the model line under that id now runs between other ends. A typed view still reads a line it lists as drawn, and draws one taken out back only when it stopped listing it. A re-pointed line put into a view drawn as a map is drawn added there, whether the view lists its lines or not.

Only what changed is marked. A mark the model carries of its own, such as a card's `change: "new"` or `"removed"`, a line's `edited` dot or its `added` or `removed` style, or a `change` on a box, a member or a view's `nodeOverrides`, is dropped from `model` where the change leaves that element as it was, so the page draws nothing as new or removed that the summary does not say. A `planned` mark stays, since it draws as itself and `diff()` never writes it. A mark the change itself adds or takes off is a change of that element: "changes Shop app (change)", marked changed.

The result also holds `stableFrom`, the model before, to draw `model` with: `render(el, d.model, { stableFrom: d.stableFrom })` (or `layout()` and `check()` with the same option) keeps each card the change left alone at the cell it had before, and draws a removed card back where it was. It is there by default since 0.46.0 (before, only with `{ stable: true }`); with `{ stable: false }` the result has none, and `model` is drawn fresh.

```js
const d = diff(before, after);
render(el, d.model, { view: d.views[0], stableFrom: d.stableFrom });
```

`umlimator.py diff` and the GitHub Action draw the same result for a pull request, stable unless told `--no-stable` (the Action's `stable: "false"`).

## DiffResult

```ts
interface DiffResult { model: MapModel; summary: string[]; views: string[]; stableFrom?: MapModel }
```

| Field | What it is |
|---|---|
| `model` | `after` with the change marks, and none of its own but `planned` on what the change leaves as it was: a card's `change` (a NEW or CHANGED tab; REMOVED is faded, dashed and struck through), a line's `style` (`added` or `removed`) or `edited`, and `nodeOverrides` for a card put into or taken out of one view. The marks are the model's own fields, so a page or still the CLI makes shows them. |
| `summary` | What changed, in words and in model order ("adds Readers, from umlimator.py"). |
| `views` | The views that show a change. |
| `stableFrom` | The model before (a copy), for `render()`, `layout()` or `check()` to draw `model` with, so the cards the change left alone keep their cells. Left out with `{ stable: false }`. |

## drift

```ts
function drift(model: MapModel, observed: Observed[] | { data: Observed[] }, options?: { match?: Record<string, string> }): DriftResult;
```

The map against the traffic seen. A line that carried traffic but is not drawn comes in (`drift: 'undrawn'`: rose,
dashed, labelled "not drawn" with its calls). A drawn line between two cards traffic reached that carried nothing
fades (`drift: 'idle'`, style `faded`). Other lines stay as they are. A service is the card `match` names, else the
card with that id, else the one with that label (any case). The model passed in is not changed.

```js
import { drift } from '@cyberskill/umlimator';
const d = drift(model, [{ from: 'web', to: 'api', count: 120 }, { from: 'web', to: 'db', count: 3 }]);
d.counts;   // { carried: 1, undrawn: 1, idle: 1, unknown: 0, unmatched: [] }
render(el, d.model, { view: d.views[0] });
```

## Observed

```ts
type Observed = { from: string; to: string; count?: number } | { parent: string; child: string; callCount?: number };
```

A call between two services as traffic showed it: `{ from, to, count }`, or a Jaeger or Tempo dependency
(`{ parent, child, callCount }`). Jaeger's `/api/dependencies` response, `{ data: [...] }`, can be passed as it is.
An end is a service's name, text or a number. An end that is anything else (missing, `null`, or any other value) names no service, and its entry carries no traffic; the entry's other end, when it is a name with no card, is still listed in `counts.unmatched`.

## DriftResult

```ts
interface DriftResult { model: MapModel; counts: { carried: number; undrawn: number; idle: number; unknown: number; unmatched: string[] }; views: string[] }
```

| Field | What it is |
|---|---|
| `model` | The model with drift marked. |
| `counts.carried` | Drawn lines that carried traffic. |
| `counts.undrawn` | Lines that carried traffic and were added. |
| `counts.idle` | Drawn lines that carried nothing. |
| `counts.unknown` | Drawn lines that could not be judged: an end traffic never reached. |
| `counts.unmatched` | Services with no card, by name. An end that is not a name names none; the other end of its entry is still listed. |
| `views` | The views that show drift. |

The counts are of model edges, not drawn lines: a line that stands for several edges fades only when every one of them
is idle, so a map can show fewer faded lines than `idle` counts.

## describe

```ts
function describe(model: MapModel, viewId: string): string;
```

A view in plain sentences: its cards and their kinds, its boxes, what each card's lines do, and cards with no line.
Deterministic. Useful as alt text, in a pull request, or for an assistant. With `@cyberskill/umlimator/all` a typed view is
described in its own terms.

On a map view, `describe()`, `paths()`, `reach()` and `critical()` read the model after a change: a card, box or line marked removed, as [`diff()`](#diff) draws it back, is not counted, named or walked. A map sequence view still says a removed line as a removed step, in its place.

```js
describe(model, 'system');
// System: 3 cards and 2 lines.
// Cards: Web app (Client / UI), Shop API (Service / API), Orders DB (Data store).
// Web app calls Shop API ("calls").
// Shop API reads or writes Orders DB ("reads").
```

## paths

```ts
function paths(model: MapModel, viewId: string, from: string, to: string): Ref[];
```

Every card and line on a path from card `from` to card `to` along the view's lines, as [`Ref`](./model-and-schema.md#ref)s,
cards first. `[]` when nothing joins them. Pass the result to [`highlight()`](./render.md#highlight).

```js
map.highlight(paths(model, 'system', 'web', 'db'));
```

## reach

```ts
function reach(model: MapModel, viewId: string, from: string, options?: { backward?: boolean; depth?: number }): (Ref & { distance: number })[];
```

What a card's lines lead to, or with `backward: true` what leads to it, as Refs with their distance in lines; the card
itself first, at 0. `depth` stops after that many lines. [`highlight()`](./render.md#highlight) fades each by its
distance.

```js
reach(model, 'system', 'db', { backward: true });
// [ { type: 'node', id: 'db', view: 'system', distance: 0 },
//   { type: 'node', id: 'api', view: 'system', distance: 1 },
//   { type: 'node', id: 'web', view: 'system', distance: 2 },
//   { type: 'edge', ids: ['api-db'], view: 'system', distance: 1 },
//   { type: 'edge', ids: ['web-api'], view: 'system', distance: 2 } ]
```

## critical

```ts
function critical(model: MapModel, viewId: string, options?: { from?: string; to?: string; by?: 'latency' | 'cost' }): { refs: Ref[]; total: number; approximate?: true };
```

The path along a view's lines with the highest total of `by` (`latency`, the default, or `cost`), summed over the lines' [`latency` or `cost`](./model-and-schema.md#mapedge) (a line without one counts 0), from `from` to `to` (either left out: any card), never visiting a card twice. `refs` holds its cards in order, then its lines; no refs and 0 when no line leads there. Where the lines from the start never loop back it takes time linear in the lines; where they loop and there are too many ways between the cards to try them all in about a second, it returns the best path it found with `approximate: true`.

```js
const slow = critical(model, 'system', { by: 'latency' });
slow.total;              // 45
map.highlight(slow.refs);
```

## storyFromFlow

```ts
function storyFromFlow(model: MapModel, viewId: string, options?: { id?: string; title?: string; chapters?: boolean; audience?: string }): FlowStory;
```

A story told from a view's main flow ([layout by business flow](../diagrams/notes/layout-flow.md), section 10), as a [`Story`](./model-and-schema.md#story) that `validate()` accepts: one step per card on the main flow, in order. Each step selects its card, highlights it and the main line into it, rides that line (a `tour` of the two cards, which the view draws a line between), and says what the line does: its `what`, else its label, as in `"4. Charges: Cart charges Payments; reads Orders."`. A dependency line (`flow: "dep"`, on a map a `state` or `guard` line, on a typed view a line its type's `flowRole` calls a dependency, such as a DFD flow to or from a data store or a comment link) is no step: the card it joins is named in the caption of the step that reads or writes it. The main flow is the one the layout reads (`flow: "main"`, else steps, else the longest path of flow lines), on any view, arranged or not; on a typed view it is the one its type reads, which an arranged view's picture draws as its main row (lines into a first card, out of a last one or to an under card are no part of it), and a typed view whose type reads no flow (a use case, class or state machine view, among others) has none; an interaction overview reads its control flows as the activity does. A flowchart's story runs from its start terminal to an end terminal: the main flow its picture draws, carried back to the start and on to the end along its flows, across the data symbols' band and through an on-page connector pair (`"5. A: the flow carries on from A."`). A drawn box (a map container or a typed box such as an expanded sub-process) is a step like any other. A card with no name is named by the kind its picture says (`"the initial node"`, `"the merge"`), and a comment or annotation linked to a step is said as a note (`"; note: ..."`). A line's label on a map, or on a relationship, is a verb (`"Cart charges Payments"`); a flow's, a path's, a data flow's, a message's and every cloud line's (AWS, Azure and Google Cloud alike) names what goes along it, so the step says `"4. Order queue: Shop API to Order queue (paid order)."`. The time grows about in step with the view's own layout, which the story reads to ride its drawn lines.

`FlowStory` adds `chapters`: each branch off the main flow (a chain of flow lines from a main card to cards off it) as a story of its own, with `at`, the step of the main story where the branch leaves (0-based). `chapters: false` leaves them out. The page offers each chapter in the caption bar at its step ([`play()`](./render.md#play)). A sequence view tells its messages in the order the view lists them; a BPMN view its main path, the one an arranged view's picture draws: from the start event whose path is longest (in a collaboration, the main process, not the first-listed pool's), taking each node's default flow out (`props.default`), else its first sequence flow out; a communication view its numbered messages in time order, each step selecting the message, lighting it and the two lifelines and riding the connector between them (`"1.1. place(order): storefront calls api."`, a reply `"payments replies to api"`).

`audience` is kept on the story and its chapters (the standalone page's Stories menu groups by it). For `"business"` (any case) the captions leave out the stores a step reads or writes (`"5. Ships: Payments ships Shipping."`); any other audience changes no caption. `id` defaults to `flow-<viewId>`, `title` to the view's title and "the main flow". Throws when the view has no main flow. The model is not changed: play the story with [`play(story)`](./render.md#play), or add it to the model's `stories`.

```js
const s = storyFromFlow(model, 'order');
s.steps.length;            // 6: one per card on the main flow
s.steps[3].caption;        // "4. Charges: Cart charges Payments."
s.chapters[0].at;          // 3: a branch leaves at Payments, the fourth step
map.play(s);
```

## storyFromDiff

```ts
function storyFromDiff(before: MapModel, after: MapModel, viewId: string, options?: { id?: string; title?: string; audience?: string; on?: 'after' | 'diff' }): Story;
```

A story of what changed on a view from `before` to `after`, such as a pull request's base and head: a step per card, drawn box and line that [`diff()`](#diff) marks added, changed or removed and the view draws (including kept map container edits and removed `uml.timing` or `uml.sequence` elements it held). The steps follow the view's main flow as it was and is (a card by its place on it, a card off it after the main card its lines reach first, a line just before the later of its two cards, so a removed line keeps its place), else the view's order. Each caption says what happened: `"1. Added: Cart asks Fraud check."`, `"2. Changed: Shipping svc, renamed from Shipping."` (with the other fields that changed in brackets), `"3. Removed: Payments ships Shipping."`. An added or changed card, box or line is selected and lit, and an added or changed line is ridden by a tour of its two cards or boxes.

`on: 'after'` (the default) tells the story on the model after, which `validate()` accepts there: a removed card or line is selected by no step, and the cards it was joined to are lit (`"Removed: Ledger, which was joined to Refunds."`). `on: 'diff'` tells it on `diff(before, after).model`, which draws the removed cards and lines too, and selects them; `umlimator.py diff --story` puts that story on the diff's page. `id` defaults to `diff-<viewId>`, `title` to the view's title and "what changed"; `audience` is kept on the story. Throws when the view shows no change, or (on `'after'`) is not in the model after.

```js
const s = storyFromDiff(base, head, 'order');
s.steps.map(x => x.caption);   // ["1. Added: Cart asks Fraud check.", "2. Added: Fraud check.", ...]
map.play(s);                    // on the map of the model after
```

## whatIf

```ts
function whatIf(model: MapModel, viewId: string, options: { remove: string[] }): { unreachable: (Ref & { distance: number })[] };
```

What taking cards out of a view would cost, with the model left as it is: what loses its way to them (backward, as
[`reach()`](#reach) finds it: for calls, what depends on them), each with its distance from the nearest, the cards
themselves at 0.

```js
map.highlight(whatIf(model, 'system', { remove: ['db'] }).unreachable);   // db, api, web and their lines
```

## diagnose {#diagnose}

```ts
interface DiagnosisFinding { id: string; rule: string; level: 'error' | 'warning' | 'info'; message: string; ids: string[] }
interface DiagnosisReport {
  viewId: string | null;
  score: number;
  pillars: { reliability: number; coupling: number; security: number; clarity: number };
  spofs: { id: string; label: string; severity: 'high' | 'medium'; bridgesCount: number }[];
  cycles: { ids: string[]; labels: string[] }[];
  hotspots: { id: string; label: string; fanIn: number; fanOut: number; degree: number }[];
  blastRadius: Record<string, { direct: number; transitive: number; pct: number }>;
  findings: DiagnosisFinding[];
  overlay: Overlay & { layer: 'diagnosis'; highlights: Record<string, { tone: string; badge: string }> };
  markdown: string;
}
function diagnose(model: MapModel, viewId?: string | Record<string, unknown>, options?: { maxHotspots?: number; hotspotThreshold?: number; blastDirection?: 'backward' | 'forward' | 'both' }): DiagnosisReport;
type OverlayProviderContext = { model: MapModel; view?: string; geo?: Geometry; ctx?: unknown; options?: Record<string, unknown> };
function diagnosisOverlayProvider(ctxOrModel: OverlayProviderContext | MapModel, viewId?: string, options?: Record<string, unknown>): Overlay & { layer: 'diagnosis'; viewId?: string | null; highlights?: Record<string, { tone: string; badge: string }> };
```

Runs the Architecture Diagnosis Engine on a view (Tarjan articulation-point SPOFs, Tarjan SCC cycles, fan-in/fan-out hotspots, BFS blast radius, Well-Architected pillar score `0..100`, canvas overlay, and PR Markdown report). `diagnosisOverlayProvider` exposes the same findings as a `render()` overlay provider under `'diagnosis'`.

## splitView {#splitview}

```ts
function splitView(model: MapModel, viewId: string, options?: { maxNodes?: number; prefix?: string }): { model: MapModel; views: string[]; indexViewId: string; commands: Command[] };
```

Deterministically clusters a dense view exceeding `maxNodes` (default `20`) into sub-views linked from a generated index view.

## Interchange and sync {#interchange-and-sync}

Exported on `@cyberskill/umlimator/all`, `@cyberskill/umlimator/io`, and `@cyberskill/umlimator/sync`:

```ts
function writeMermaidClass(model: MapModel, viewId?: string): string;
function writeMermaidEr(model: MapModel, viewId?: string): string;
function writeMermaidFlowchart(model: MapModel, viewId?: string): string;
function writeMermaidMindmap(model: MapModel, viewId?: string): string;
function writeMermaidRequirement(model: MapModel, viewId?: string): string;
function writeMermaidSequence(model: MapModel, viewId?: string): string;
function writeMermaidState(model: MapModel, viewId?: string): string;
function readDrawio(xml: string): { model: MapModel; report: unknown[] };
function writeDrawio(model: MapModel, viewId?: string): string;
function readExcalidraw(json: string | Record<string, unknown>): { model: MapModel; report: unknown[] };
function writeExcalidraw(model: MapModel, viewId?: string): Record<string, unknown>;
function readPlantUml(text: string): { model: MapModel; report: unknown[] };
function writePlantUml(model: MapModel, viewId?: string): string;
function readArchimateXml(xml: string): { model: MapModel; report: unknown[] };
function writeArchimateXml(model: MapModel, viewId?: string): string;
function readXmi(xml: string): { model: MapModel; report: unknown[] };
function writeXmi(model: MapModel, viewId?: string): string;
function syncModel(existingModel: MapModel | null, extractedModel: MapModel, options?: Record<string, unknown>): { model: MapModel; stableFrom?: MapModel; added: number; updated: number; removed: number; preservedPins: number };
function extractTerraform(input: string | Record<string, unknown>, options?: Record<string, unknown>): MapModel;
function extractK8sHelm(input: string | Record<string, unknown>, options?: Record<string, unknown>): MapModel;
function extractOpenApi(input: string | Record<string, unknown>, options?: Record<string, unknown>): MapModel;
function extractAsyncApi(input: string | Record<string, unknown>, options?: Record<string, unknown>): MapModel;
function extractGraphql(sdl: string, options?: Record<string, unknown>): MapModel;
function extractProto(protoText: string, options?: Record<string, unknown>): MapModel;
function extractSql(input: string | Record<string, unknown>, options?: Record<string, unknown>): MapModel;
function normalizeObserved(observed: unknown): { from: string; to: string; count?: number }[];
function exportSqlDdl(model: MapModel, dialect?: 'postgres' | 'mysql' | 'sqlserver' | 'oracle' | 'snowflake' | 'bigquery'): string;
```

`readXmi` takes an association's direction from the order of its two `ownedEnd` elements: the first is the line's `from`, the second its `to`, as `writeXmi` writes them, so a model written and read back keeps its lines' directions. A UML association has no direction of its own, and a use case view reads one: an actor whose associations all come from use cases is a secondary actor, drawn after the subject. A file from another tool that lists each use case's end first therefore imports every actor as a secondary one. `"zones": false` on the view, or `zone: "first"` on an actor, keeps the actors together before the subject ([Use case diagram](../types/uml-use-case.md)).

`writeXmi` writes a use case model as UML owns its parts: the subject as a class with its use cases inside it, an extension point inside its use case, and an include or an extend inside the including or the extending use case, an extend with the extension points it names and its condition. `readXmi` reads them back: a class that holds use cases is their subject (`uml.Subject`), in a file from another tool too (`ownedUseCase`), and so is a class that holds such a class (as a `packagedElement`, or as UML names a class in a class, a `nestedClassifier`). A file that is a model of classes, components or blocks stays one when only its classifiers hold use cases: it is read without them, and the report says so. It is taken for one when a classifier that holds no use case has a member, or two classifiers (an actor is not counted) are joined by a dependency or by an association with something at an end (a diamond, a multiplicity, a role, an arrow). When no line ends at a use case, a member of a class that holds one is enough, and so is any other such line (to an actor or a package), an abstract class or a classifier of another kind that holds no use case. A use case view draws a classifier as a box with its name: where such a file is read as a use case model all the same, its members (but for an actor's), dependencies, association ends (but for a line to a use case), abstract classes and other kinds of classifier (but for one that holds a use case) are in the model, and the report says they are not shown. Elements inside one another are read and written however deep the nest goes, and `writeXmi` sets each level two spaces further in for a hundred levels and no further. `readXmi` reads a text of up to 4,194,304 characters and nothing of a longer one (its report says so), which is about 8,600 levels of what `writeXmi` writes. So a use case model's actors, subjects, use cases and extension points and its associations, includes, extends and generalizations are read back as they were written: each with its type, its owner and its direction, and an association, an include and an extend with its label. An extension point is read with the id `<use case id>.<name>`, and an extend names it by that id. An include or an extend that does not join two use cases is written as an association.

Some of a use case model is not read back as it was. A subject that holds no use case, its own or a subject's inside it, is written as a class and read back as one, and what it holds (an actor, a comment, a class) is not read, nor is a line to one: the report has a `skipped` line that names the holder and counts what was left. An actor's `zone` is not written. An id that is no XML name is read back changed (`2fa` as `id-2fa`, `check out` as `id-check_out`), and so is the id of an extension point made from it. A comment is written as a class and its link as an association, as for every UML type. A generalization's label and an element's stereotypes (`props.stereotypes`) are not written. Views are not written: `readXmi` makes one view of all it read.

## See also

- [Model and schema](./model-and-schema.md): the fields commands change.
- [Typed diagrams](./typed-diagrams.md): what `apply()` does with typed elements.
- [Events and state](./events-and-state.md#edit): the `edit` and `change` events that produce commands.
