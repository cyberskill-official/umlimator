import { isTypedModel, jsonText } from '../core/model.js';
import { TYPED, diagramOf } from '../core/registry.js';
import { SHAPE_NAMES } from '../draw/shapes.js';
import { ALIAS, KIND, MAPK } from './kinds.js';

/* ================= validate()'s diagnostic codes =================
   Every problem validate() returns carries a stable `code`, the `ids` it involves and a `fix`: one sentence on what to
   change. Its level, path and message stay as they were. A diagram type's own rule (a problem with a `rule`) has that rule
   as its code. Every other problem is named by the first entry of CODES whose pattern its message matches: the table is
   the one list of codes, docs/api/validation-codes.md is written from it (node tools/validation-codes.mjs), and a test fails
   when validate() says a problem no entry names. `strict` marks the codes validate(model, { strict: true }) says as errors. */
const CODES = [
  // the model as a whole
  { code: 'unreadable-value', level: 'error', re: /^a value (that throws when it is read|no text is read from)|^an object with a "toString" key/, fix: 'Write the value as plain JSON: text, a number, a list or an object with no getter, Symbol or "toString" key.' },
  { code: 'schema-version-newer', level: 'error', re: /^schemaVersion .* is newer than this release reads/, fix: 'Upgrade umlimator, or write the model at schemaVersion 3 or lower.' },
  { code: 'schema-version-invalid', level: 'warning', re: /^schemaVersion .* is not a version/, fix: 'Set schemaVersion to 2 (typed views) or 3, or remove it for a map.' },
  { code: 'nodes-not-a-list', level: 'error', re: /^the model needs a list of cards$/, fix: 'Give the model a "nodes" list, even an empty one.' },
  { code: 'no-views', level: 'error', re: /^the model has no views$/, fix: 'Add a view: { "id": "overview", "nodeIds": [...] }.' },
  { code: 'not-an-object', level: 'error', re: /^an? (view|lane|line|rule|lens|element|selector) is an object/, fix: p => (p.idsAsNodes ? NODES_ARE_IDS : 'Write this entry as a JSON object with the fields the message names.') },
  { code: 'not-a-list', level: 'error or warning', re: /^\S+ is a list|^(rules|lenses) is a list$|^(stories|chapters) is a list of stories/, fix: 'Write this field as a JSON list ([...]), or remove it.' },
  { code: 'unknown-property', level: 'warning when a likely misspelling (error, for any unknown field, with `strict`)', strict: true, re: /^unknown property "/, fix: p => `Remove "${p.key}"${p.near ? `, or rename it to "${p.near}"` : ''}: no release reads it.` },
  { code: 'diagram-needs-schema-version', level: 'warning', strict: true, re: /^diagram .* is read only with schemaVersion 2 or 3/, fix: p => p.near ? `Add "schemaVersion": 2 to the model, and use the diagram type "${p.near}".` : 'Add "schemaVersion": 2 to the model, or remove "diagram" for a map view.' },
  { code: 'unknown-diagram', level: 'warning', strict: true, re: /^diagram .* is not drawn by this release/, fix: p => p.near ? `Did you mean "${p.near}"? Use a registered diagram type id (docs/types/), and import umlimator/all or its pack.` : 'Use a registered diagram type id (docs/types/), and import umlimator/all or its pack.' },
  { code: 'diagram-on-model', level: 'warning', strict: true, re: /^diagram .* is written on the model, where no release reads it/, fix: p => `Move it to the view: { "id": ${jsonText(p.ids[0] ?? 'overview')}, "diagram": ${jsonText(p.near ?? p.value ?? 'uml.class')}, "nodeIds": [...] }${p.untyped ? ', and add "schemaVersion": 2 to the model' : ''}. Each view names its own diagram type.` },
  { code: 'diagram-malformed', level: 'warning', re: /^diagram .* is not <notation> or <notation>\.<kind>/, fix: 'Write the diagram id as <notation> or <notation>.<kind>, as "uml.class".' },
  // ids
  { code: 'missing-id', level: 'error', re: /^an? (card|view|box|rule|lens|story|chapter|typed element) needs an id$/, fix: p => (p.idsAsNodes ? NODES_ARE_IDS : 'Give the entry an "id": text that is unique in the model.') },
  { code: 'duplicate-id', level: 'error', re: /^((card|view|line|box|rule|lens|story|chapter) id|id) ".*" is used twice/, fix: 'Rename one of the two so every id is unique.' },
  { code: 'id-shared', level: 'error', re: /^line id ".*" is also a card's id$|^box id ".*" is one of the view's cards$/, fix: 'Rename the line or box: a card, a line and a box never share an id.' },
  { code: 'id-has-arrow', level: 'error', re: /contains "->", which names lines by position$/, fix: 'Rename the element: "->" in an id is kept for the names of lines with no id.' },
  { code: 'listed-twice', level: 'warning', re: /^".*" is listed twice: drawn (twice|once)$/, fix: 'Remove the second entry from the list.' },
  // cards, lines, boxes, views: what they name
  { code: 'edge-unknown-end', level: 'error', re: /is neither a card nor a box$|^\S.* is not an element or a box$/, fix: p => (p.missing ? `Give the line a "${p.key}": the id of the card, element or box it ${p.key === 'from' ? 'starts' : 'ends'} at${p.source ? ` ("source" cites the code behind the line; its ${p.key === 'from' ? 'start' : 'end'} is "${p.key}")` : ''}.`
    : `${p.near ? (p.byLabel ? `Did you mean "${p.near}", whose label that is? A line's end is an id, never a label. ` : `Did you mean "${p.near}"? `) : ''}Point the line at the id of a card, element or box that exists, or add that card first.`) },
  { code: 'unknown-part', level: 'error', re: /^part .* is not an element$/, fix: 'Name an element of the model in the end\'s part, or remove it.' },
  { code: 'unknown-card', level: 'error', re: /^".*" is not a card$|^\S.* is not a node$/, fix: p => `${p.near ? `Did you mean "${p.near}"? ` : ''}Add the card to the model's nodes, or take its id out of the list.` },
  { code: 'unknown-view', level: 'error', re: /^(root|parent) ".*" is not a view$|^".*" is not a view$|^view ".*" is not a view$/, fix: 'Name the id of a view of the model.' },
  { code: 'unknown-box', level: 'error', re: /is not a box of this view$|^".*" is not a box of view /, fix: 'Name a box of the same view (its containers), or remove the reference.' },
  { code: 'unknown-line', level: 'error', re: /^".*" is not a line$|^\S.* is not a typed edge$/, fix: 'List the id of a line of the model, or remove it from the list.' },
  { code: 'unknown-parent', level: 'error', re: /^parent .* is not (an owner|an element)/, fix: 'Set parent to the id of a node, member or fragment, or remove it.' },
  { code: 'unknown-subject', level: 'error', re: /^subject .* is not an element$/, fix: 'Set the view\'s subject to the id of an element, or remove it.' },
  { code: 'unknown-element', level: 'warning', re: /^\S.* is not an element: ignored$/, fix: 'Remove the entry, or rename its key to the id of an element.' },
  { code: 'edge-end-not-in-view', level: 'warning', re: /which is not one of the view's cards or boxes: not drawn$/, fix: 'Add the card to the view\'s nodeIds, or take the line out of the view\'s edges.' },
  { code: 'not-in-view', level: 'error or warning', re: /is not one of the view's cards|is not one of view ".*"'s cards$/, fix: 'Add the card to the view\'s nodeIds, or take it out of this list.' },
  { code: 'parent-in-other-view', level: 'warning', re: /^parent .* lives in view .* only/, fix: 'Choose a parent the model holds, or add this element to that view\'s own nodes.' },
  { code: 'cycle', level: 'error', re: /ends up inside itself$/, fix: 'Break the loop: one of the boxes or elements on it needs another parent, or none.' },
  { code: 'box-overlap', level: 'warning', re: /neither box holds the other: they overlap$/, fix: 'Keep the card in one box, or nest one box in the other with parent.' },
  { code: 'empty-box', level: 'warning', re: /holds no cards: it is not drawn/, fix: 'List a card of the view in the box\'s nodeIds, or remove the box.' },
  { code: 'edge-self-loop', level: 'warning', re: /to itself: not drawn$/, fix: 'Point the line at another card or box, or remove it.' },
  { code: 'edge-into-own-box', level: 'warning', re: /^joins the box .* which it holds: not drawn/, fix: 'Join the line to a card or box outside the box, or remove it.' },
  { code: 'line-not-drawn', level: 'warning', re: /^view .* lists .* does not draw: not drawn$/, fix: 'Take the line out of the view\'s edges, or give it a line type this diagram draws.' },
  { code: 'node-not-shown', level: 'error (with strict only)', strict: true, re: /^card ".*" is in no view: it is never drawn$/, fix: p => `List "${p.ids[0]}" in a view's nodeIds, or remove the card.` },
  { code: 'view-node-not-listed', level: 'warning', strict: true, re: /^".*" is one of view ".*"'s own cards, but not in its nodeIds: not drawn$/, fix: p => `Add "${p.ids[1] ?? p.ids[0]}" to the view's nodeIds.` },
  { code: 'opens-unknown-view', level: 'warning', re: /^opens ".*", a view the model does not have/, fix: 'Add the view to the model, or make sure the host loads it when it is opened.' },
  // what a value says
  { code: 'unknown-kind', level: 'warning', strict: true, re: /^unknown kind ".*": drawn as a script card$/, fix: p => (p.asType ? `Write it as "type": ${jsonText(p.value)}: a typed element's type is its "type" ("kind" is a map card's, docs/maps/model.md).`
    : `${p.near ? `Did you mean "${p.near}"? ` : ''}Use a kind the map knows (docs/maps/model.md), or remove kind.`) },
  { code: 'unknown-shape', level: 'warning', strict: true, re: /^unknown shape "/, fix: p => `${p.near ? `Did you mean "${p.near}"? ` : ''}Use one of the shapes the message lists, or remove shape.` },
  { code: 'unknown-line-kind', level: 'warning', strict: true, re: /^unknown line kind "/, fix: p => `${p.near ? `Did you mean "${p.near}"? ` : ''}Use calls, feeds, triggers, state or guard, or remove kind.` },
  { code: 'type-malformed', level: 'warning', re: /^(has no <notation>\.<Name> type|type .* is not <notation>\.<Name>)/, fix: 'Give the element a type written <notation>.<Name>, as "uml.Class".' },
  { code: 'unknown-type', level: 'warning', strict: true, re: /^type ".*" is not a type this release reads|, (which|so it) is no BPMN element umlimator draws: /, fix: p => `${p.near ? `Did you mean "${p.near}"? ` : ''}Use an element, member or line type the diagram's page lists (docs/types/).` },
  { code: 'operation-brackets', level: 'warning', re: /^label ".*" holds brackets: an operation's label is its name alone/, fix: p => `Write the name alone in label${p.near ? ` ("${p.near}")` : ''} and each parameter in props.parameters, as [{ "name": "code", "valueType": "String" }]: the brackets are drawn for you.` },
  { code: 'person-icon-on-browser', level: 'warning', re: /has a person's icon, but a .* card is drawn as a browser/, fix: 'Set kind "person" (or shape "person") to draw a person.' },
  { code: 'not-text', level: 'warning', re: / is not text: (drawn as|not drawn, and the panel shows it as) /, fix: 'Write the value as text (in quotes).' },
  { code: 'wrong-value-type', level: 'warning', re: /^an owner is a name: ignored$|^\S+ is text: drawn as written$|^source is a path or a list of paths|^meta\.root is a path/, fix: 'Write the value as text, as the message says.' },
  { code: 'source-citation', level: 'warning', re: /^a citation needs a path|^citation (path|lines|anchor|hash|field) /, fix: 'Write the citation as { "path": "src/a.js", "lines": "12-20", "anchor": "text in those lines", "hash": "sha256:..." }: a path from the repository root, and what `umlimator.py cite` prints for it.' },
  { code: 'size-over-max', level: 'warning', re: /is over \d+ px: drawn as \d+$/, fix: 'Use a smaller number, or remove the field to size it by its content.' },
  { code: 'pin-off-grid', level: 'warning', re: /'s place .* is off the grid/, fix: 'Pin the card nearer the others, or remove its place to lay it out.' },
  { code: 'pins-ignored', level: 'warning', re: /so its pins change nothing$/, fix: 'Remove layout from this view: the type places its own elements.' },
  { code: 'change-case', level: 'warning', re: /^change .* write it in lower case/, fix: 'Write the change mark in lower case.' },
  { code: 'main-flow', level: 'warning', re: /main-flow line|main flow is one path|^step .* starts at .* the steps break into chains/, fix: 'Mark one path of lines flow "main", with no loop and one line in and out of each card, or number the steps as one chain.' },
  { code: 'arrange-ignored', level: 'warning', re: /arrange "flow" changes nothing$/, fix: 'Remove arrange from this view.' },
  { code: 'xml-bad-character', level: 'warning', re: /^holds a character XML cannot hold/, fix: 'Remove the control character, U+FFFE, U+FFFF or lone surrogate from the text.' },
  { code: 'invalid-value', level: 'warning', re: /is not (1, 2 or 3|left, right, top or bottom|a number|text of|".*"|false|a palette name|one of the story's steps|a name|"owner"|a positive integer|right or down|added, changed)|^the camera is |^(motion|a selector) is an object|^duration .* is not/, fix: 'Use one of the values the message names, or remove the field.' },
  // rules, lenses, stories
  { code: 'rule-incomplete', level: 'error', re: /^a rule needs from, to or noCycles$/, fix: 'Give the rule from, to or noCycles: true.' },
  { code: 'selector-unknown-kind', level: 'warning', re: /^unknown kind ".*": it picks script cards$/, fix: p => `${p.near ? `Did you mean "${p.near}"? ` : ''}Use a kind the map knows, or remove it from the selector.` },
  { code: 'selector-unknown-key', level: 'warning', re: /^unknown key ".*": ignored, so the selector picks more cards$/, fix: 'Use id, kind, container, owner, line (a lens) or not, or remove the key.' },
  { code: 'selector-picks-nothing', level: 'warning', re: /it picks (nothing|no line)$/, fix: 'Name a card, box, owner or line kind the model has, or remove it from the selector.' },
  { code: 'story-no-steps', level: 'error', re: /^an? (story|chapter) needs steps$/, fix: 'Give it a list of steps, each with a view.' },
  { code: 'step-target', level: 'error or warning', re: /^".*" is no line of view|is not a line of view|^view ".*" does not draw|is neither one of view|names no line: the step shows nothing|Ref|^a step target must be|is a box of view .*, not a card$/, fix: 'Name a card, box or line the step\'s view draws, or a Ref object of the right type.' },
  // a diagram type's own rules carry their rule as code (see codeOf); the view budget is one of them
  // a problem a host's registered type or TYPED.across gives with no rule, which no entry names
  { code: 'unclassified', level: 'error or warning', re: null, fix: 'Read the message: it says what is wrong and how it is drawn meanwhile.' },
  { code: 'complexity-budget', level: 'warning (error with budget strict)', re: null, fix: 'Split the view (splitView()), or raise the budget in model.budget or view.budget.' },
];
const BY_CODE = new Map(CODES.map(c => [c.code, c]));
const NODES_ARE_IDS = 'Rename this view\'s "nodes" to "nodeIds": a view lists the ids of what it draws in "nodeIds" ("nodes" holds cards of the view\'s own, each an object).';
// what to write for the rules a first model most often breaks; every other rule has the sentence below, and its message
const RULE_FIX = {
  __proto__: null,
  sort: 'Set the message\'s props.sort to one of the sorts named above, as "props": { "sort": "call" }.',
  'internal-trigger': 'Write the event in the internal transition\'s props.trigger (and its guard and effect in props.guard and props.effect): its label is not read.',
  'icon-set': 'Give it "props": { "icon": "<id>" }, an icon id of the vendor\'s pack (docs/use/icon-packs.md says how to list them); it is drawn with a glyph until then.',
  'c4-box-line': 'End the line on an element the view draws inside the box (an instance, or a node that holds nothing shown), or leave the line out of this view.',
  'item-flow': 'Write it as "props": { "itemFlow": { "item": "Water", "direction": "from-to" } }: the item is what flows, and "to-from" turns the arrowhead round.',
};
const TYPE_RULE_FIX = 'Change the element so it keeps this diagram type\'s rule; the message says what is wrong and how it is drawn meanwhile (see the type\'s page in docs/types/).';

/* The fields a release reads, per kind of object: lib/umlimator.schema.json's properties, and those the schema leaves out
   (a model's meta, as meta.root; a card's w and h, its size; a typed view's props, which chart types read, and its
   description, drawn in the About box; a view's cardSteps, a card's step number). A test keeps
   them equal to the schema's and these */
const KEYS = {
  model: ['$schema', 'title', 'schemaVersion', 'root', 'nodes', 'edges', 'views', 'icons', 'iconPacks', 'authors', 'sourcesBase', 'rules', 'stories', 'lenses', 'motion', 'brand', 'grid', 'layoutEngine', 'budget', 'skin', 'collab', 'policy', 'density', 'meta'],
  node: ['id', 'label', 'kind', 'sublabel', 'sub', 'badge', 'badges', 'verbs', 'icon', 'shape', 'noSub', 'opensView', 'opensCount', 'owner', 'edited', 'change', 'emphasis', 'what', 'when', 'how', 'note', 'source', 'author', 'origin', 'zone', 'credits', 'examples', 'type', 'parent', 'props', 'members', 'w', 'h'],
  edge: ['id', 'from', 'to', 'label', 'sublabel', 'kind', 'weight', 'step', 'latency', 'cost', 'style', 'change', 'edited', 'drift', 'fromSide', 'toSide', 'loop', 'flow', 'what', 'when', 'source', 'type', 'parent', 'props'],
  view: ['id', 'parent', 'title', 'caption', 'note', 'nodeIds', 'edges', 'nodes', 'nodeOverrides', 'layout', 'containers', 'render', 'mainSteps', 'stepIds', 'lanes', 'tour', 'browserOrder', 'node', 'intake', 'gap', 'rgap', 'keepPairs', 'repair', 'subAndChips', 'kindsFromLabels', 'arrange', 'aspect', 'zones', 'diagram', 'subject', 'direction', 'notation', 'present', 'fragments', 'timeline', 'diffMarks', 'grid', 'layoutEngine', 'budget', 'skin', 'density', 'props', 'description', 'cardSteps'],
  container: ['id', 'label', 'nodeIds', 'parent', 'badges', 'tone', 'change'],
};
const KEYSET = Object.fromEntries(Object.entries(KEYS).map(([k, v]) => [k, new Set(v)]));
// the names people write for a field that has another (a model's "elements" for its nodes, a card's "name" for its label):
// said, with the field's own name, when the object has no field of that name, since nothing is read from the one written
const KEY_SAID_AS = {
  model: { elements: 'nodes', entities: 'nodes', items: 'nodes', cards: 'nodes', relationships: 'edges', relations: 'edges', links: 'edges', connections: 'edges', lines: 'edges', diagrams: 'views' },
  node: { name: 'label', title: 'label', text: 'label', attributes: 'members', fields: 'members', properties: 'members', columns: 'members', methods: 'members', operations: 'members' },
  edge: { target: 'to', name: 'label', text: 'label' },
  view: { name: 'title', elements: 'nodeIds', nodeIDs: 'nodeIds', node_ids: 'nodeIds', ids: 'nodeIds', type: 'diagram', kind: 'diagram', messages: 'edges', orientation: 'direction' },
};
const saidAs = (kind, k, x) => { const to = KEY_SAID_AS[kind] && Object.hasOwn(KEY_SAID_AS[kind], k) ? KEY_SAID_AS[kind][k] : null;
  return to && !(x && Object.hasOwn(x, to)) && (to !== 'members' || (x && typeof x.type === 'string')) && (to !== 'diagram' || (x && typeof x[k] === 'string' && DIAGRAMS().includes(x[k]))) ? to : null; };

/* A model is untrusted input: the MCP server, the hub and the GitHub Action all run validate() on models they did not
   write. The search for what a word most likely meant is therefore bounded three ways, whatever the model holds. A word
   longer than NEAR_WORD letters gets no suggestion (no slip of a field, a type or an id is that long), and an id that long
   is no candidate. One run (moreProblems, then withCodes) spends at most NEAR_WORK steps comparing letters, after which no
   more suggestions are computed. And an answer is kept for the run, so the same host field on fifty thousand cards is
   compared once. Past a bound the problem is still said, with the fix that names no word; a misspelt field that is only
   said when it is a slip (no strict) is then not said */
const NEAR_WORD = 64, NEAR_WORK = 2e7, NEAR_KEPT = 4000;
let nearLeft = NEAR_WORK, nearKept = new Map();
const nearFresh = () => { nearLeft = NEAR_WORK; nearKept = new Map(); };
const nearPay = cost => (nearLeft >= cost ? ((nearLeft -= cost), true) : false);
const nearOnce = (key, find) => { if (nearKept.has(key)) return nearKept.get(key); const v = find(); if (nearKept.size < NEAR_KEPT) nearKept.set(key, v); return v; };
// the name in `names` nearest to `word` by edits (letter case aside; a swap of two letters side by side is one), if near enough
// to be a slip: at most a third of its letters. tag: the list's name, under which the answer is kept for the run
function nearest(word, names, tag) {
  const s = String(word); if (s.length > NEAR_WORD) return null;
  const find = () => { const w = s.toLowerCase(), max = Math.max(1, Math.floor(w.length / 3)); let best = null, bestD = Infinity;
    for (const n of names) { const t = String(n).toLowerCase(), gap = Math.abs(t.length - w.length); if (n === word || gap >= bestD || gap > max) continue;
      if (!nearPay(w.length * t.length)) return null;
      const d = edits(w, t); if (d < bestD) { bestD = d; best = n; } }
    return best != null && bestD <= max ? best : null; };
  return tag ? nearOnce(`${tag}\n${s}`, find) : find();
}
// the edits between two words, two letters swapped (lable for label) one of them: |w| x |t| steps, which the callers bound
function edits(w, t) {
  const n = t.length; let pp = new Uint32Array(n + 1), prev = new Uint32Array(n + 1), cur = new Uint32Array(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= w.length; i++) { cur[0] = i;
    for (let j = 1; j <= n; j++) { let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (w[i - 1] === t[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && w[i - 1] === t[j - 2] && w[i - 2] === t[j - 1]) v = Math.min(v, pp[j - 2] + 1);
      cur[j] = v; }
    const spare = pp; pp = prev; prev = cur; cur = spare; }
  return prev[n];
}
/* The id a line's end or a view's list most likely meant, for "Did you mean": { near, byLabel } or null. The one element
   whose label is the word written (a line names an id, never a label: "Copy" for the card "book"), else the one id nearest
   by edits, within a third of the word's letters, of a word of three letters or more. Two ids as near as each other are no
   answer (order-1 beside order-2). memo: one per validate() run; it reads the model's ids once, and answers the first 50
   asked only when the model has 5000 ids or fewer, so a generated model with a thousand broken ends costs nothing. A word
   or an id longer than NEAR_WORD letters is no slip and no candidate, and the run's NEAR_WORK bounds the letters compared */
function idsFor(m, memo) {
  if (memo && !memo.ids) { const all = [], nodes = [], labels = new Map(), arr = x => (Array.isArray(x) ? x : []), obj = x => !!x && typeof x === 'object' && !Array.isArray(x);
    const put = (x, top) => { const todo = [[x, top]]; while (todo.length) { const [y, isNode] = todo.pop(); if (!obj(y) || typeof y.id !== 'string' || !y.id) continue;
      all.push(y.id); if (isNode) { nodes.push(y.id); if (typeof y.label === 'string' && y.label && y.label.length <= NEAR_WORD) { const k = y.label.toLowerCase(); labels.set(k, labels.has(k) ? null : y.id); } }
      if (all.length > 5000) return; for (const z of arr(y.members)) todo.push([z, false]); } };
    arr(m && m.nodes).forEach(n => put(n, true));
    arr(m && m.views).forEach(v => { if (!obj(v)) return; arr(v.nodes).forEach(n => put(n, true)); arr(v.containers).forEach(c => { if (obj(c) && typeof c.id === 'string' && c.id) all.push(c.id); }); });
    const short = xs => [...new Set(xs)].filter(id => id.length <= NEAR_WORD);
    memo.ids = all; memo.idSet = new Set(all); memo.nodeSet = new Set(nodes); memo.labels = labels; memo.asked = 0;
    memo.near = all.length > 5000 ? null : { all: short(all), nodes: short(nodes) }; }
  return memo;
}
function nearId(word, m, memo, nodesOnly) {
  if (typeof word !== 'string' || !word || word.length > NEAR_WORD || !idsFor(m, memo)) return null;
  if (!memo.near || memo.asked++ >= 50) return null;
  const w = word.toLowerCase();
  if ((nodesOnly ? memo.nodeSet : memo.idSet).has(word)) return null;
  const named = memo.labels.get(w); if (named) return { near: named, byLabel: true };
  if (w.length < 3) return null;
  const max = Math.max(1, Math.floor(w.length / 3)); let best = null, bestD = Infinity, tie = false;
  for (const id of nodesOnly ? memo.near.nodes : memo.near.all) { const t = id.toLowerCase(); if (Math.abs(t.length - w.length) > Math.min(max, bestD)) continue;
    if (!nearPay(w.length * t.length)) return null;
    const d = edits(w, t); if (d < bestD) { bestD = d; best = id; tie = false; } else if (d === bestD) tie = true; }
  return best != null && !tie && bestD <= max ? { near: best, byLabel: false } : null;
}
const KIND_NAMES = () => [...Object.keys(KIND).filter(k => !k.startsWith('m-')), ...Object.keys(MAPK), ...Object.keys(ALIAS)];
const DIAGRAMS = () => (typeof diagramOf.names === 'function' ? diagramOf.names().filter(n => n !== 'map') : []);
// every element and line type a registered diagram declares: its palette (elements, lines) and the types its fields and
// references are keyed by. Kept until another type is registered. A member's type is declared nowhere, so the member types
// are listed here
const MEMBER_TYPES = ['uml.Property', 'uml.Operation', 'uml.EnumerationLiteral', 'uml.Slot', 'uml.InteractionOperand', 'uml.ExtensionPoint', 'er.Column'];
let typeNamesFor = -1, typeNames = new Set(), typeNotations = new Set(), typeElements = new Set(), typeLines = new Set();
const TYPE_NAMES = () => { const ds = DIAGRAMS(); if (ds.length === typeNamesFor) return typeNames;
  const out = new Set(), els = new Set(), lines = new Set(), put = (t, also) => { if (typeof t === 'string' && t) { out.add(t); if (also) also.add(t); } };
  for (const n of ds) { const T = diagramOf({ diagram: n }); if (!T) continue;
    for (const e of Array.isArray(T.elements) ? T.elements : []) put(e && e.type, els);
    for (const e of Array.isArray(T.lines) ? T.lines : []) put(e && e.type, lines);
    for (const k of ['props', 'refs']) if (T[k] && typeof T[k] === 'object') Object.keys(T[k]).forEach(t => put(t)); }
  typeNotations = new Set([...out].map(t => t.slice(0, t.indexOf('.'))));
  // types a view draws and no diagram's palette lists: a line of class views (src/uml/class.js), every line the Helm reader
  // writes (src/sync/k8s-helm.js), a port of a SysML v2 view (src/packs/sysml2.js)
  for (const [t, also] of [['uml.Realization', lines], ['k8s.Route', lines], ['sysml2.PortUsage', els]]) if (typeNotations.has(t.slice(0, t.indexOf('.')))) put(t, also);
  MEMBER_TYPES.forEach(t => { if (typeNotations.has(t.slice(0, t.indexOf('.')))) put(t); });
  typeNames = out; typeElements = els; typeLines = lines; typeNamesFor = ds.length; return out; };
// the names people write for a type that has another, by notation: an attribute is a property, an inheritance a generalization
const SAID_AS = { uml: { Attribute: 'Property', Field: 'Property', Method: 'Operation', Function: 'Operation', Inheritance: 'Generalization', Extends: 'Generalization',
  Implements: 'InterfaceRealization', Aggregation: 'Association', Composition: 'Association', Note: 'Comment', Part: 'Property' }, sysml: { Part: 'PartProperty' },
er: { Table: 'Entity', Relation: 'Relationship', Attribute: 'Column', Field: 'Column' }, flow: { Arrow: 'Flow' } };
// whether `a` is one edit from `b`, letter case aside: one letter changed, added or left out, or two side by side swapped
const oneEdit = (a, b) => { a = a.toLowerCase(); b = b.toLowerCase(); if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++;
  const rest = (x, y) => a.slice(i + x) === b.slice(i + y);
  return a.length === b.length ? rest(1, 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && rest(2, 2)) : a.length < b.length ? rest(0, 1) : rest(1, 0); };
// the type an unread one at `path` is a slip of, or null: among the line types for a line, the element types for a node, the
// rest for a member, each of its own notation. A known other name (uml.Attribute), else the type that differs in letter
// case alone (uml.Usecase), else the one type it stops short in the
// middle of a word of (uml.Assoc), else the one type one edit away (uml.Clas, bpmn.Taks). Nothing looser: a page may have
// registered only some of a notation's diagram types, so a type this registry does not hold may be another diagram's real
// one (uml.Component beside uml.Comment, uml.Object beside uml.ObjectNode), and that is not a slip
function nearType(value, path) {
  if (value.length > NEAR_WORD) return null;
  const names = TYPE_NAMES(), dot = value.indexOf('.'), notation = value.slice(0, dot), name = value.slice(dot + 1);
  if (names.has(value)) return null;
  // a flowchart's types are flow.*, where every other notation of one diagram has the diagram's own name
  if (notation === 'flowchart' && typeNotations.has('flow') && !typeNotations.has(notation)) return names.has('flow.' + name) ? 'flow.' + name : nearType('flow.' + name, path);
  if (!typeNotations.has(notation)) return null;
  const where = /\.members\[\d+\]\.type$/.test(path) ? 'member' : /(^|\.)edges\[\d+\]\.type$/.test(path) ? 'line' : 'element';
  if (value === 'uml.Note' && where === 'line' && names.has('uml.CommentLink')) return 'uml.CommentLink'; // a note's line, not the note
  const said = Object.hasOwn(SAID_AS, notation) && Object.hasOwn(SAID_AS[notation], name) ? `${notation}.${SAID_AS[notation][name]}` : null; if (said && names.has(said)) return said;
  return nearOnce(`type ${where}\n${value}`, () => { if (!nearPay(names.size * value.length)) return null;
  const own = [...names].filter(t => t.startsWith(notation + '.')), role = own.filter(t => (where === 'line' ? typeLines.has(t) : where === 'element' ? typeElements.has(t) : !typeLines.has(t) && !typeElements.has(t)));
  const v = value.toLowerCase(), same = t => t.toLowerCase() === v, cased = role.find(same) || own.find(same); if (cased) return cased;
  const one = (pool, is) => { const f = pool.filter(is); return f.length === 1 ? f[0] : null; };
  const begun = t => name.length >= 3 && t.length > value.length && t.toLowerCase().startsWith(value.toLowerCase()) && /[a-z0-9]/.test(t[value.length]), near = t => oneEdit(t.slice(dot + 1), name);
  return one(role, begun) || one(own, begun) || one(role, near) || one(own, near); });
}

/* The problems the checks above validate() add (each a warning; strict says them as errors): a misspelt field (with strict,
   any field no release reads), a
   typed view's diagram in a model with no schemaVersion 2 or 3, a map view's own card it does not list, and with strict
   only, a map card no view shows. m: the model as validate() reads it; say(path, message) */
function moreProblems(m, say, strict) {
  nearFresh();
  const arr = x => (Array.isArray(x) ? x : []), obj = x => !!x && typeof x === 'object' && !Array.isArray(x);
  // a field no release reads: said when it is a slip of a field's name (lable for label), and with strict, every one. A host's
  // own fields, a field named with a leading _ (splitView's _id) and the model's own fields (a host keeps its notes there)
  // stay quiet without strict
  // a diagram type written on the model: no release reads one there, so each view with no diagram of its own is drawn as a
  // map and nothing said why. Said when it names a registered diagram or a slip of one (a host's own "diagram" field is its
  // own), and some view has none; that field is then not said again as an unknown one
  const bare = typeof m.diagram === 'string' && m.diagram && m.diagram !== 'map' && (diagramOf({ diagram: m.diagram }) || nearest(m.diagram, DIAGRAMS(), 'diagram'))
    ? arr(m.views).filter(v => obj(v) && v.diagram == null).map(v => jsonText(v.id)) : [];
  if (bare.length) say('diagram', `diagram ${jsonText(m.diagram)} is written on the model, where no release reads it: ${bare.length === 1 ? `view ${bare[0]} is drawn as a map` : `views ${bare.length > 3 ? `${bare.slice(0, 3).join(', ')} and ${bare.length - 3} more` : `${bare.slice(0, -1).join(', ')} and ${bare[bare.length - 1]}`} are drawn as maps`}`);
  const keys = (x, at, kind) => { if (!obj(x)) return; for (const k of Object.keys(x)) if (!KEYSET[kind].has(k) && !(kind === 'model' && k === 'diagram' && bare.length) && (strict || saidAs(kind, k, x) || (kind !== 'model' && k[0] !== '_' && nearest(k, KEYS[kind], kind))))
    say(at ? `${at}.${k}` : k, `unknown property ${jsonText(k)}: ignored`); };
  keys(m, '', 'model');
  arr(m.nodes).forEach((n, i) => keys(n, `nodes[${i}]`, 'node'));
  arr(m.edges).forEach((e, i) => keys(e, `edges[${i}]`, 'edge'));
  const shown = new Set(), typed = isTypedModel(m);
  arr(m.views).forEach((v, i) => { if (!obj(v)) return; const at = `views[${i}]`;
    keys(v, at, 'view');
    arr(v.nodes).forEach((n, j) => keys(n, `${at}.nodes[${j}]`, 'node'));
    arr(v.edges).forEach((e, j) => keys(e, `${at}.edges[${j}]`, 'edge'));
    arr(v.containers).forEach((c, j) => keys(c, `${at}.containers[${j}]`, 'container'));
    const ids = new Set(arr(v.nodeIds)); ids.forEach(id => shown.add(id));
    // a diagram this release registers, or written <notation>.<kind>: a version-1 model's own diagram field of another name
    // ("mine") is a host's, which umlimator reads nothing of
    if (!typed && typeof v.diagram === 'string' && v.diagram !== 'map' && (/^[a-z0-9]+\.[a-z0-9-]+$/.test(v.diagram) || diagramOf(v))) say(`${at}.diagram`, `diagram ${jsonText(v.diagram)} is read only with schemaVersion 2 or 3: the view is drawn as a map`);
    if (Array.isArray(v.nodeIds) && (v.diagram == null || v.diagram === 'map')) arr(v.nodes).forEach((n, j) => { if (obj(n) && typeof n.id === 'string' && n.id && !ids.has(n.id))
      say(`${at}.nodes[${j}]`, `${jsonText(n.id)} is one of view ${jsonText(v.id)}'s own cards, but not in its nodeIds: not drawn`); }); });
  // a map card (no type) no view lists, with strict only: hide leaves one so on purpose (the model keeps it, docs/editing.md).
  // A typed element no view lists may be drawn in its owner, or named by a part, and is not said
  if (strict && arr(m.views).some(v => obj(v) && Array.isArray(v.nodeIds)))
    arr(m.nodes).forEach((n, i) => { if (obj(n) && typeof n.id === 'string' && n.id && n.type == null && !shown.has(n.id)) say(`nodes[${i}]`, `card ${jsonText(n.id)} is in no view: it is never drawn`); });
  // a well-formed type that is a slip of one a registered diagram declares (uml.Clas, uml.Assoc, uml.Attribute: nearType). A
  // line or a member of it is not drawn and an element is drawn as its view's default; a type's own rule may say how, never why. A notation no
  // registered type has (a host's own, or a pack that is not loaded) is not judged
  // And a type near none, in a view of a notation that is one diagram (gcp, aws, azure, bpmn, er, dfd, mindmap, flowchart: the diagram's name is
  // the notation's, and a flowchart's types are flow.*, so there
  // both are judged: flowchart.Process is the likelier slip): a gcp view's "gcp.Flow", meant as gcp.Path, was not drawn, and nothing said. Judged so are only an
  // element the view lists and a line between two it lists (or the view's own), of that notation. A notation of several
  // diagrams (uml, sysml, c4) is not judged: a page may register only some of them, and a diagram draws types another
  // declares (a package view's uml.Profile), so there a type no registered diagram declares may still be read
  if (typed) { const names = TYPE_NAMES(), seen = new Set(), WELL = /^[a-z0-9]+\.[A-Z][A-Za-z0-9]*$/, inView = new Set();
    // one pass over the model finds the few it could be (none, in a model with no such type): only then are the views read
    const odd = x => obj(x) && typeof x.type === 'string' && !names.has(x.type) && WELL.test(x.type);
    const oddNodes = names.size ? arr(m.nodes).filter(odd) : [], oddLines = names.size ? arr(m.edges).filter(odd) : [];
    if (names.size) arr(m.views).forEach(v => { if (!obj(v) || !Array.isArray(v.nodeIds) || typeof v.diagram !== 'string' || v.diagram.includes('.')) return;
      const own = v.diagram + '.', of = x => x.type.startsWith(own) || (own === 'flowchart.' && x.type.startsWith('flow.')), ns = oddNodes.filter(of), ls = oddLines.filter(of), vs = arr(v.edges).filter(x => odd(x) && of(x));
      if (!(ns.length || ls.length || vs.length) || !diagramOf(v)) return;
      const ids = new Set(v.nodeIds);
      ns.forEach(n => { if (ids.has(n.id)) inView.add(n); }); ls.forEach(e => { if (ids.has(e.from) && ids.has(e.to)) inView.add(e); }); vs.forEach(e => inView.add(e)); });
    const one = (x, at) => { if (!obj(x) || seen.has(x)) return; seen.add(x);
      if (typeof x.type === 'string' && WELL.test(x.type) && (nearType(x.type, `${at}.type`) || inView.has(x))) say(`${at}.type`, `type ${jsonText(x.type)} is not a type this release reads`);
      // an operation's row is its label, then its parameters in brackets: a label that ends with a list of its own ("open()") is
      // drawn as written and its props.parameters are not (TYPED.opOwn, src/typed/draw.js opSign); any other bracket ("f(x") gets the list after it
      if (x.type === 'uml.Operation' && typeof x.label === 'string' && x.label.includes('(')) say(`${at}.label`, `label ${jsonText(x.label)} holds brackets: an operation's label is its name alone${TYPED.opOwn && TYPED.opOwn(x.label) ? '; this one ends with a list of its own, so it is drawn as written and props.parameters is not drawn' : ', so it is drawn with a second pair'}`);
      arr(x.members).forEach((y, k) => one(y, `${at}.members[${k}]`)); };
    if (names.size) { arr(m.nodes).forEach((n, i) => one(n, `nodes[${i}]`)); arr(m.edges).forEach((e, i) => one(e, `edges[${i}]`));
      arr(m.views).forEach((v, i) => { if (!obj(v)) return; arr(v.edges).forEach((e, j) => one(e, `views[${i}].edges[${j}]`)); arr(v.fragments).forEach((f, j) => one(f, `views[${i}].fragments[${j}]`));
        arr(obj(v.timeline) ? v.timeline.constraints : null).forEach((c, j) => one(c, `views[${i}].timeline.constraints[${j}]`)); }); } }
}

// a path as validate() writes it ("views[0].nodeIds[2]") to its keys
const keysOf = path => { const out = []; String(path).replace(/([^.[\]]+)|\[(\d+)\]/g, (_, k, i) => { out.push(i != null ? Number(i) : k); return ''; }); return out; };
const REF_KEYS = new Set(['from', 'to', 'parent', 'root', 'opensView', 'subject', 'view', 'part', 'nodeIds', 'tour', 'stepIds', 'browserOrder', 'edges', 'views', 'id', 'container', 'owner']);
const BY_ID_KEYS = new Set(['layout', 'nodeOverrides', 'present']);

/* code, ids and fix of one problem: its own where it has them (a type's or a host's), else from the table */
function codeOf(p, m, memo) {
  let entry = null;
  if (typeof p.code === 'string' && p.code) entry = BY_CODE.get(p.code) || null;
  else if (typeof p.rule === 'string' && p.rule) entry = BY_CODE.get(p.rule) || { code: p.rule, fix: RULE_FIX[p.rule] || TYPE_RULE_FIX };
  else { const msg = String(p.message ?? ''); entry = CODES.find(c => c.re && c.re.test(msg)) || null; }
  // the ids: the elements the path runs through (a view, a card, a line), then what the field names
  const ids = [], put = x => { if (typeof x === 'string' && x && !ids.includes(x)) ids.push(x); };
  let key = null, value;
  try { const ks = keysOf(p.path); let x = m;
    ks.forEach((k, j) => { if (x == null || typeof x !== 'object') { x = undefined; return; } const prev = ks[j - 1];
      if (typeof k === 'string' && BY_ID_KEYS.has(prev)) put(k);
      x = Object.hasOwn(x, k) ? x[k] : undefined; if (x && typeof x === 'object' && !Array.isArray(x) && typeof x.id === 'string') put(x.id); });
    value = x; key = ks.length ? ks[ks.length - 1] : null;
    const field = typeof key === 'number' ? ks[ks.length - 2] : key; if (typeof value === 'string' && REF_KEYS.has(field)) put(value);
  } catch { /* a path through what cannot be read: no ids */ }
  if (!entry) entry = BY_CODE.get('unclassified');
  const code = entry.code;
  const info = { ids, key, value, near: null };
  // the object the path's last field is on (a line for its "to"), read only by the codes that ask
  const onOf = () => { let on = m; try { for (const k of keysOf(p.path).slice(0, -1)) on = on != null && typeof on === 'object' && Object.hasOwn(on, k) ? on[k] : undefined; } catch { on = undefined; } return on; };
  if (code === 'unknown-property') { const kind = kindAt(p.path), on = onOf();
    info.near = saidAs(kind, key, on) || nearest(key, KEYS[kind] || [], kind); }
  else if (code === 'unknown-kind') { const on = onOf();
    // a type written as a kind ("kind": "uml.Class"): the field is the slip, not the word
    info.asType = typeof value === 'string' && /^[a-z0-9]+\.[A-Z][A-Za-z0-9]*$/.test(value) && !!on && typeof on === 'object' && on.type == null;
    info.near = typeof value === 'string' && !info.asType ? nearest(value, KIND_NAMES(), 'kind') : null; }
  else if (code === 'selector-unknown-kind') info.near = typeof value === 'string' ? nearest(value, KIND_NAMES(), 'kind') : null;
  else if (code === 'edge-unknown-end' && (key === 'from' || key === 'to')) { const on = onOf();
    // an end left out (a line written with "source" and "target"), or an id that is a slip of one the model has
    info.missing = value == null && !!on && typeof on === 'object';
    info.source = info.missing && key === 'from' && typeof on.source === 'string' && !!idsFor(m, memo) && memo.idSet.has(on.source);
    const hit = info.missing ? null : nearId(value, m, memo, false); if (hit) { info.near = hit.near; info.byLabel = hit.byLabel; } }
  else if (code === 'unknown-card') { const hit = nearId(value, m, memo, true); if (hit && !hit.byLabel) info.near = hit.near; }
  else if (code === 'missing-id' || code === 'not-an-object') { const r = /^views\[(\d+)\]\.nodes\[(\d+)\](\.id)?$/.exec(String(p.path)), v = r && m && Array.isArray(m.views) ? m.views[+r[1]] : null;
    // a view's "nodes" holding ids: its nodeIds, under the other name
    info.idsAsNodes = !!v && typeof v === 'object' && Array.isArray(v.nodes) && typeof v.nodes[+r[2]] === 'string'; }
  else if (code === 'diagram-on-model') { const vs = (m && Array.isArray(m.views) ? m.views : []).filter(v => v && typeof v === 'object' && v.diagram == null && typeof v.id === 'string');
    vs.slice(0, 20).forEach(v => put(v.id)); info.untyped = !isTypedModel(m);  // the first twenty: `put` reads the list it adds to
    info.near = typeof value === 'string' ? (diagramOf({ diagram: value }) ? value : nearest(value, DIAGRAMS(), 'diagram')) : null; }
  else if (code === 'operation-brackets') info.near = typeof value === 'string' && value.split('(')[0].trim() ? value.split('(')[0].trim() : null;
  else if (code === 'unknown-shape') info.near = typeof value === 'string' ? nearest(value, SHAPE_NAMES, 'shape') : null;
  else if (code === 'unknown-line-kind') info.near = typeof value === 'string' ? nearest(value, ['calls', 'feeds', 'triggers', 'state', 'guard'], 'line') : null;
  else if (code === 'unknown-type') info.near = typeof value === 'string' && value.includes('.') ? nearType(value, String(p.path)) : null;
  // between two use cases "extends" is the extend relationship, not an inheritance
  if (code === 'unknown-type' && value === 'uml.Extends' && info.near && TYPE_NAMES().has('uml.Extend')) { const on = onOf();
    memo.useCases ||= new Set((m && Array.isArray(m.nodes) ? m.nodes : []).filter(n => n && n.type === 'uml.UseCase').map(n => n.id));
    if (on && memo.useCases.has(on.from) && memo.useCases.has(on.to)) info.near = 'uml.Extend'; }
  else if (code === 'unknown-diagram' || code === 'diagram-needs-schema-version') info.near = typeof value === 'string' ? (diagramOf({ diagram: value }) ? value : nearest(value, DIAGRAMS(), 'diagram')) : null;
  const fix = typeof entry.fix === 'function' ? entry.fix(info) : entry.fix;
  return { code, ids, fix };
}
// the kind of object a path's last field is on: 'model', 'node', 'edge', 'view' or 'container'
const kindAt = path => { const ks = keysOf(path).slice(0, -1), last = ks.filter(k => typeof k === 'string').pop();
  return !ks.length ? 'model' : last === 'nodes' ? 'node' : last === 'edges' ? 'edge' : last === 'containers' ? 'container' : last === 'views' ? 'view' : null; };

/* Each problem with its code, ids and fix (own fields kept as they are), and, with strict, the strict codes' warnings as errors */
function withCodes(out, model, strict) {
  const memo = {}; nearFresh();
  return onceEach(out.map(p => { if (!p || typeof p !== 'object') return p;
    const c = codeOf(p, model, memo), q = { ...p, code: p.code ?? c.code, ids: Array.isArray(p.ids) ? p.ids : c.ids, fix: p.fix ?? c.fix };
    if (strict && q.level === 'warning' && (BY_CODE.get(q.code) || {}).strict) q.level = 'error';
    return q; }));
}
// a type its own diagram already says at that path (BPMN's "no BPMN element umlimator draws", or a rule) is said once, in the
// diagram's words: the problem validate() adds beside it goes, and its fix (the type it was most likely meant as) stays, on
// the diagram's problem, where that one had only the sentence every rule has
const ADDED_TYPE = /^type ".*" is not a type this release reads/;
const onceEach = out => { const added = p => !!p && typeof p === 'object' && p.code === 'unknown-type' && ADDED_TYPE.test(String(p.message));
  const slip = new Map(out.filter(added).map(p => [p.path, p.fix]));
  if (!slip.size) return out; const told = new Set(out.filter(p => p && typeof p === 'object' && !added(p)).map(p => p.path));
  if (![...slip.keys()].some(at => told.has(at))) return out; const plain = new Set([TYPE_RULE_FIX, BY_CODE.get('unclassified').fix]);
  return out.filter(p => !(added(p) && told.has(p.path))).map(p => (p && typeof p === 'object' && slip.has(p.path) && plain.has(p.fix) ? { ...p, fix: slip.get(p.path) } : p)); };

export { CODES, KEYS, RULE_FIX, nearest, moreProblems, withCodes, codeOf };
