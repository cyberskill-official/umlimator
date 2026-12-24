import { jsonText, elName } from './model.js';
/* ---------- diagram types (work package 1.3) ----------
   A typed view's `diagram` names its type; a view with none is a map, and the map registers itself as the default
   (src/map/typed.js). A type this release does not know is drawn as plain cards, with a warning. Internal until the
   API is documented. */
const TYPES = new Map();

const MOTION_ARCHETYPES = Object.freeze([
  'packet-flow',
  'sequence-cascade',
  'state-transition',
  'timeline-sweep',
  'loop-circulation',
  'data-morph',
  'hierarchy-unfold',
  'topology-pulse',
]);
const ARCHETYPE_FOR_TYPE = Object.freeze(Object.assign(Object.create(null), {
  map: 'packet-flow',
  c4: 'packet-flow', 'c4.landscape': 'packet-flow', 'c4.context': 'packet-flow',
  'c4.container': 'packet-flow', 'c4.component': 'packet-flow', 'c4.deployment': 'packet-flow',
  'c4.dynamic': 'sequence-cascade',
  'ea.archimate': 'packet-flow', 'ea.capability-map': 'hierarchy-unfold',
  'ea.it-state': 'packet-flow', 'ea.arch-delta': 'timeline-sweep',
  'ea.control-stack': 'hierarchy-unfold', 'ea.rbac-matrix': 'data-morph',
  'uml.class': 'topology-pulse', 'uml.object': 'topology-pulse',
  'uml.package': 'hierarchy-unfold', 'uml.composite-structure': 'hierarchy-unfold',
  'uml.component': 'hierarchy-unfold', 'uml.deployment': 'hierarchy-unfold',
  'uml.profile': 'hierarchy-unfold', 'uml.use-case': 'topology-pulse',
  'uml.activity': 'state-transition', 'uml.state-machine': 'state-transition',
  'uml.sequence': 'sequence-cascade', 'uml.communication': 'sequence-cascade',
  'uml.interaction-overview': 'sequence-cascade', 'uml.timing': 'timeline-sweep',
  'uml.information-flow': 'topology-pulse',
  'sysml.requirement': 'hierarchy-unfold', 'sysml.block-definition': 'hierarchy-unfold',
  'sysml.internal-block': 'hierarchy-unfold', 'sysml.parametric': 'state-transition',
  'sysml.v2': 'hierarchy-unfold',
  aws: 'packet-flow', gcp: 'packet-flow', azure: 'packet-flow',
  'infra.k8s': 'packet-flow', 'infra.network': 'packet-flow', 'infra.rack': 'topology-pulse',
  'sec.threat-model': 'packet-flow',
  er: 'topology-pulse', 'data.db-schema': 'topology-pulse',
  dfd: 'packet-flow', 'data.medallion': 'packet-flow', 'data.dp-integration': 'packet-flow',
  'data.event-modeling': 'sequence-cascade', 'data.event-storming': 'sequence-cascade',
  bpmn: 'state-transition', flowchart: 'state-transition',
  'ops.swimlane': 'state-transition', 'ops.service-blueprint': 'state-transition',
  'ops.procedure': 'state-transition', 'ops.gantt': 'timeline-sweep',
  'ops.schedule-network': 'timeline-sweep', 'ops.kanban': 'loop-circulation',
  'chart.sankey': 'packet-flow', 'chart.bar': 'data-morph', 'chart.line': 'data-morph',
  'chart.scatter': 'data-morph', 'chart.heatmap': 'data-morph', 'chart.treemap': 'data-morph',
  'chart.waterfall': 'data-morph', 'chart.unit-grid': 'data-morph',
  'strat.radar': 'data-morph', 'strat.polar': 'data-morph',
  'strat.wardley': 'data-morph', 'strat.quadrant': 'data-morph',
  'strat.journey': 'timeline-sweep', 'strat.story-map': 'timeline-sweep',
  'strat.causal-loop': 'loop-circulation', 'strat.venn': 'data-morph',
  'strat.pyramid': 'data-morph', 'strat.funnel': 'data-morph',
  'strat.loop-venn-pyramid': 'loop-circulation',
  'org.chart': 'hierarchy-unfold', 'org.tree': 'hierarchy-unfold', 'org.nested': 'hierarchy-unfold',
  mindmap: 'hierarchy-unfold',
  'ed.timeline': 'timeline-sweep', 'ed.fishbone': 'hierarchy-unfold', 'ed.freeform': 'topology-pulse',
  'tech.git-graph': 'timeline-sweep', 'tech.dependency': 'topology-pulse',
  'tech.packet': 'sequence-cascade', 'tech.wavedrom': 'sequence-cascade',
  'tech.wireviz': 'packet-flow',
  'sci.sbgn': 'loop-circulation', 'sci.axonometric': 'topology-pulse', 'sci.exploded': 'topology-pulse',
  // Phase 4
  'ai.agent-graph': 'packet-flow', 'ai.rag-pipeline': 'packet-flow', 'ai.nn-arch': 'sequence-cascade',
  'ai.mlops': 'timeline-sweep', 'ai.context-budget': 'data-morph', 'ai.eval-chart': 'data-morph',
  'fin.entity-tree': 'hierarchy-unfold', 'fin.fund-flow': 'packet-flow',
  'sysml2.general': 'hierarchy-unfold', 'sysml2.interconnection': 'packet-flow', 'sys.stock-flow': 'loop-circulation',
  'sysml2.action-flow': 'packet-flow', 'sysml2.state-transition': 'state-transition', 'sysml2.sequence': 'sequence-cascade',
  'sysml2.grid': 'data-morph', 'sysml2.browser': 'hierarchy-unfold', 'sys.queuing': 'packet-flow',
  'cloud.oci': 'topology-pulse', 'cloud.cloudflare': 'packet-flow', 'cloud.alibaba': 'topology-pulse',
  'cloud.cncf': 'topology-pulse', 'cloud.hybrid': 'packet-flow', 'infra.floorplan': 'topology-pulse',
  'devops.cicd': 'timeline-sweep', 'devops.traffic-mesh': 'packet-flow', 'dist.consensus': 'sequence-cascade',
  'dist.streaming': 'packet-flow', 'devops.telemetry': 'topology-pulse', 'devops.blast-radius': 'topology-pulse',
  'sec.attack-tree': 'hierarchy-unfold', 'sec.attack-matrix': 'data-morph', 'rel.fault-tree': 'hierarchy-unfold',
  'sec.bowtie': 'packet-flow', 'sec.auth-flow': 'sequence-cascade', 'rel.event-tree': 'hierarchy-unfold',
  'sec.privacy-flow': 'packet-flow', 'sec.compliance-map': 'hierarchy-unfold',
  'data.dimensional': 'hierarchy-unfold', 'data.lineage': 'packet-flow', 'data.ontology': 'topology-pulse',
  'data.chen-er': 'topology-pulse', 'data.vault': 'hierarchy-unfold', 'data.query-plan': 'packet-flow',
  'lean.vsm': 'timeline-sweep', 'proc.dmn': 'hierarchy-unfold', 'proc.petri-net': 'state-transition',
  'proc.sipoc': 'timeline-sweep', 'proc.cmmn': 'state-transition', 'proc.epc': 'packet-flow', 'proc.idef0': 'packet-flow',
  'chart.donut': 'data-morph', 'chart.boxplot': 'data-morph', 'chart.pareto': 'data-morph',
  'chart.sunburst': 'hierarchy-unfold', 'chart.chord': 'packet-flow', 'chart.bullet': 'data-morph',
  'chart.slope': 'data-morph', 'chart.bump': 'timeline-sweep', 'chart.dumbbell': 'data-morph',
  'chart.ridgeline': 'data-morph', 'chart.upset': 'data-morph', 'chart.calendar': 'timeline-sweep',
  'chart.candlestick': 'timeline-sweep', 'chart.parallel': 'data-morph', 'chart.marimekko': 'data-morph',
  'chart.alluvial': 'packet-flow', 'chart.forest': 'data-morph', 'chart.hexmap': 'topology-pulse',
  'strat.canvas': 'hierarchy-unfold', 'strat.driver-tree': 'hierarchy-unfold', 'strat.roadmap': 'timeline-sweep',
  'strat.vpc': 'topology-pulse', 'strat.matrix-2x2': 'data-morph', 'strat.five-forces': 'topology-pulse',
  'strat.empathy-map': 'topology-pulse', 'strat.double-diamond': 'timeline-sweep', 'strat.feature-matrix': 'data-morph',
  'ux.wireframe': 'sequence-cascade', 'ux.sitemap': 'hierarchy-unfold',
  'ed.concept-map': 'hierarchy-unfold', 'ed.argument-map': 'hierarchy-unfold',
  'cs.automata': 'state-transition', 'cs.railroad': 'packet-flow', 'cs.memory': 'hierarchy-unfold',
  'cs.data-struct': 'hierarchy-unfold', 'cs.ast': 'hierarchy-unfold', 'cs.kmap': 'data-morph', 'cs.statechart': 'state-transition',
  'hw.logic-gates': 'packet-flow', 'hw.schematic': 'packet-flow',
  'ind.pid': 'packet-flow', 'ind.ladder': 'state-transition', 'ind.fluid': 'packet-flow',
  'sci.network-graph': 'topology-pulse', 'sci.phylo': 'hierarchy-unfold', 'math.markov': 'state-transition',
  'sci.chem': 'packet-flow', 'sci.math-plot': 'data-morph', 'sci.genogram': 'hierarchy-unfold',
}));
const ARCHETYPE_BY_PREFIX = Object.freeze(Object.assign(Object.create(null), {
  c4: 'packet-flow', ea: 'packet-flow', uml: 'topology-pulse', sysml: 'hierarchy-unfold',
  infra: 'packet-flow', sec: 'packet-flow', data: 'packet-flow', ops: 'state-transition',
  chart: 'data-morph', strat: 'data-morph', org: 'hierarchy-unfold', ed: 'timeline-sweep',
  tech: 'packet-flow', sci: 'topology-pulse', cloud: 'packet-flow',
  ai: 'packet-flow', fin: 'hierarchy-unfold', sysml2: 'topology-pulse', sys: 'loop-circulation',
  devops: 'packet-flow', dist: 'topology-pulse', rel: 'hierarchy-unfold', lean: 'timeline-sweep',
  proc: 'state-transition', math: 'state-transition', ux: 'hierarchy-unfold', cs: 'state-transition',
  hw: 'packet-flow', ind: 'loop-circulation',
}));
const CONTROLS_FOR_TYPE = Object.freeze(Object.assign(Object.create(null), {
  'ea.arch-delta': Object.freeze(['arch-delta']),
  'strat.wardley': Object.freeze(['wardley-evolve']),
  'sci.exploded': Object.freeze(['explode']),
  'ops.gantt': Object.freeze(['playhead']),
  'ed.timeline': Object.freeze(['playhead']),
  'tech.wavedrom': Object.freeze(['playhead']),
  'uml.timing': Object.freeze(['playhead']),
  'ops.schedule-network': Object.freeze(['critical-path']),
  'uml.state-machine': Object.freeze(['simulate']),
  'tech.git-graph': Object.freeze(['replay']),
  'sec.threat-model': Object.freeze(['attack-sim']),
  'tech.wireviz': Object.freeze(['continuity']),
  'ea.rbac-matrix': Object.freeze(['crosshair']),
  'chart.heatmap': Object.freeze(['crosshair']),
  // Phase 4
  'ai.agent-graph': Object.freeze(['trace']),
  'ai.rag-pipeline': Object.freeze(['trace']),
  'ai.context-budget': Object.freeze(['compare']),
  'ai.eval-chart': Object.freeze(['compare']),
  'fin.fund-flow': Object.freeze(['trace']),
  'sys.queuing': Object.freeze(['fault']),
  'devops.traffic-mesh': Object.freeze(['trace']),
  'dist.consensus': Object.freeze(['fault']),
  'devops.telemetry': Object.freeze(['fault']),
  'devops.blast-radius': Object.freeze(['trace', 'fault']),
  'sec.attack-tree': Object.freeze(['trace']),
  'sec.attack-matrix': Object.freeze(['trace']),
  'rel.fault-tree': Object.freeze(['fault']),
  'sec.bowtie': Object.freeze(['fault']),
  'sec.auth-flow': Object.freeze(['trace']),
  'rel.event-tree': Object.freeze(['fault']),
  'sec.privacy-flow': Object.freeze(['trace']),
  'data.lineage': Object.freeze(['trace']),
  'data.query-plan': Object.freeze(['trace']),
  'lean.vsm': Object.freeze(['compare']),
  'chart.bullet': Object.freeze(['compare']),
  'chart.slope': Object.freeze(['compare']),
  'chart.bump': Object.freeze(['compare']),
  'chart.dumbbell': Object.freeze(['compare']),
  'strat.feature-matrix': Object.freeze(['compare']),
  'cs.automata': Object.freeze(['trace']),
  'cs.railroad': Object.freeze(['trace']),
  'ind.pid': Object.freeze(['fault']),
  'ind.fluid': Object.freeze(['fault']),
  'math.markov': Object.freeze(['trace']),
}));
const EMPTY_CONTROLS = Object.freeze([]);
function archetypeFor(diagram) {
  const id = typeof diagram === 'string' && diagram ? diagram : 'map';
  if (Object.hasOwn(ARCHETYPE_FOR_TYPE, id)) return ARCHETYPE_FOR_TYPE[id];
  const prefix = id.split('.')[0];
  return Object.hasOwn(ARCHETYPE_BY_PREFIX, prefix) ? ARCHETYPE_BY_PREFIX[prefix] : 'packet-flow';
}
function defaultMotionFor(diagram) {
  const id = typeof diagram === 'string' && diagram ? diagram : 'map';
  return Object.freeze({ archetype: archetypeFor(id), controls: Object.hasOwn(CONTROLS_FOR_TYPE, id) ? CONTROLS_FOR_TYPE[id] : EMPTY_CONTROLS });
}
function normalizeMotion(name, m) {
  if (!R_OBJ(m)) return undefined;
  const base = defaultMotionFor(name);
  const archetype = typeof m.archetype === 'string' && MOTION_ARCHETYPES.includes(m.archetype) ? m.archetype : base.archetype;
  const controls = Array.isArray(m.controls) ? Object.freeze(m.controls.filter(c => typeof c === 'string' && c)) : base.controls;
  return Object.freeze({
    archetype,
    controls,
    enter: typeof m.enter === 'function' ? m.enter : null,
    ambient: typeof m.ambient === 'function' ? m.ambient : null,
    interact: typeof m.interact === 'function' ? m.interact : null,
    simulate: typeof m.simulate === 'function' ? m.simulate : null,
    scrub: typeof m.scrub === 'function' ? m.scrub : null,
    story: typeof m.story === 'function' ? m.story : null,
  });
}

function registerDiagramType(name, def = {}) {
  if (typeof name !== 'string' || !/^[a-z0-9]+(\.[a-z0-9-]+)?$/.test(name)) throw new TypeError(`a diagram type's name is <notation> or <notation>.<kind> (uml.class), not ${jsonText(name)}`);
  if (TYPES.has(name)) throw new Error(`diagram type "${name}" is registered already`);
  const base = def.ownNodes === false ? { ...def } : withOwnNodes(def);
  if (base.motion !== undefined) base.motion = normalizeMotion(name, base.motion);
  const type = Object.freeze({ ...base, name });
  TYPES.set(name, type);
  return type;
}

/* A typed view's own nodes (view.nodes: what apply()'s add { in: 'view' } puts there, docs/editing.md "From 0.18.0") read as
   the model's, for every type (audit 22 did five, audit 23 all): ownMerge(model, views) is the model with the views' own
   nodes after its nodes, one whose id a model node takes being that node (as mapContext reads them); at: each one's
   [view index, place in view.nodes], k: where they start in nodes. registerDiagramType gives a type's layout, boxes,
   validate, describe, rows, text, word, owners and edits that model, and says a problem at one of them at its own path,
   views[i].nodes[j]. A type that reads view.nodes itself says ownNodes: false. Its edits are held to one rule too (ownGuard):
   a model node never has a parent other views lack */
const R_OBJ = x => x !== null && typeof x === 'object' && !Array.isArray(x), R_ARR = x => (Array.isArray(x) ? x : []);
function ownMergeMeta(model, views) {
  const base = R_ARR(R_OBJ(model) ? model.nodes : null), all = R_ARR(R_OBJ(model) ? model.views : null);
  const viewsSet = new Set(), viewIdx = new Map(), viewLen = new Map();
  all.forEach((v, i) => { if (!viewIdx.has(v)) viewIdx.set(v, i); });
  if (!views.some(v => R_ARR(R_OBJ(v) ? v.nodes : null).length)) {
    for (const v of views) { viewsSet.add(v); viewLen.set(v, 0); }
    return { o: { model, at: [], k: base.length }, dup: new Set(), viewsSet, viewIdx, viewLen };
  }
  const baseIds = new Set(base.filter(R_OBJ).map(n => n.id)), ids = new Set(baseIds), add = [], at = [];
  const firstView = new Map(), dup = new Set();
  for (const v of views) {
    viewsSet.add(v);
    const vi = viewIdx.get(v) ?? -1, vns = R_ARR(R_OBJ(v) ? v.nodes : null);
    viewLen.set(v, vns.length);
    for (let j = 0; j < vns.length; j++) {
      const n = vns[j];
      if (!R_OBJ(n) || typeof n.id !== 'string') continue;
      if (!baseIds.has(n.id)) {
        if (firstView.has(n.id) && firstView.get(n.id) !== v) dup.add(n.id);
        else if (!firstView.has(n.id)) firstView.set(n.id, v);
      }
      if (!ids.has(n.id)) { ids.add(n.id); add.push(n); at.push([vi, j]); }
    }
  }
  return { o: { model: add.length ? { ...model, nodes: [...base, ...add] } : model, at, k: base.length }, dup, viewsSet, viewIdx, viewLen };
}
function ownMerge(model, views) {
  // no view with own nodes: the model as it is, read in no time, as a type's hook asks it once a line (audit 69)
  if (!views.some(v => R_ARR(R_OBJ(v) ? v.nodes : null).length)) return { model, at: [], k: R_ARR(R_OBJ(model) ? model.nodes : null).length };
  const base = R_ARR(R_OBJ(model) ? model.nodes : null), ids = new Set(base.filter(R_OBJ).map(n => n.id)), add = [], at = [], all = R_ARR(R_OBJ(model) ? model.views : null);
  views.forEach(v => { const vi = all.indexOf(v); R_ARR(R_OBJ(v) ? v.nodes : null).forEach((n, j) => { if (R_OBJ(n) && typeof n.id === 'string' && !ids.has(n.id)) { ids.add(n.id); add.push(n); at.push([vi, j]); } }); });
  return { model: add.length ? { ...model, nodes: [...base, ...add] } : model, at, k: base.length };
}
const ownNodes = (model, view) => ownMerge(model, [view]);
const OWN_MODEL = new WeakMap();
function ownModel(model, view) {
  if (!R_OBJ(model) || !R_OBJ(view) || !R_ARR(view.nodes).length) return model;
  let byV = OWN_MODEL.get(model);
  if (!byV) OWN_MODEL.set(model, byV = new WeakMap());
  const ns = view.nodes, mn = R_ARR(model.nodes);
  let c = byV.get(ns);
  if (!c || c.nodes !== model.nodes || c.mLen !== mn.length || c.vLen !== ns.length) {
    c = { nodes: model.nodes, mLen: mn.length, vLen: ns.length, model: ownNodes(model, view).model };
    byV.set(ns, c);
  }
  return c.model;
}
// the model with every view's own nodes, the view's first: what a Shift + Delete's hint counts, as apply() deletes one under a
// model element in any view (audit 51)
const everyOwn = (model, view) => ownMerge(model, [...(R_OBJ(view) ? [view] : []), ...R_ARR(R_OBJ(model) ? model.views : null).filter(w => R_OBJ(w) && w !== view && !(R_OBJ(view) && w.id === view.id))]);
// what one view alone holds: its own nodes (none a model element's id takes) and their members, at any depth, by id
function heldBy(model) {
  // members on a stack, in the order a recursion took: thousands deep are read, never a stack overflow (audit 35)
  const mine = new Set(), out = new Map(), put = (x0, s) => { for (const q = [x0]; q.length;) { const x = q.pop(); if (!R_OBJ(x) || typeof x.id !== 'string' || s.has(x.id)) continue;
    if (s === out) out.set(x.id, x); else s.add(x.id); const ms = R_ARR(x.members); for (let j = ms.length - 1; j >= 0; j--) if (j in ms) q.push(ms[j]); } };
  [...R_ARR(R_OBJ(model) ? model.nodes : null), ...R_ARR(R_OBJ(model) ? model.edges : null)].forEach(x => put(x, mine));
  R_ARR(R_OBJ(model) ? model.views : null).forEach(v => R_ARR(R_OBJ(v) ? v.nodes : null).forEach(n => { if (R_OBJ(n) && !mine.has(n.id)) put(n, out); }));
  return out;
}
/* a hook's result held to the rule: an add of a model node under what one view alone holds is added to that view (in:
   'view', as mindmap's add does since audit 22) where its palette takes it, else with no parent; a reparent of a model
   element under one is refused, said on the hint line (audit 23: an action added in a view's own partition, deleted with it) */
function ownGuard(model, r) {
  if (R_OBJ(r) && Array.isArray(r.pick) && typeof r.then === 'function') return { ...r, then: i => ownGuard(model, r.then(i)) };
  const list = Array.isArray(r) ? r : R_OBJ(r) && Array.isArray(r.commands) ? r.commands : null; if (!list) return r;
  // a node's cascade refs (a boundary event's props.attachedTo) hold it as its parent does: what one view alone holds and it goes
  // with them (audit 58), so a model node never hangs on one either
  const ties = x => Object.entries(propRefs(x.type)).filter(([, how]) => /\bcascade\b/.test(how)).flatMap(([p]) => [].concat(p.split('.').reduce((o, k) => (R_OBJ(o) ? o[k] : undefined), x)));
  const els = new Map([...R_ARR(model.nodes)].filter(R_OBJ).map(n => [n.id, n]));
  const held = heldBy(model), hold = x0 => { for (const q = [x0], seen = new Set(); q.length;) { const x = q.pop(); if (!R_OBJ(x) || typeof x.id !== 'string' || seen.has(x)) continue; seen.add(x); held.set(x.id, x); for (const y of R_ARR(x.members)) q.push(y); } }, out = [];
  for (const c of list) {
    const x = R_OBJ(c) && c.op === 'add' && R_OBJ(c.element) ? c.element : null;
    // where add { in: 'view' } puts it (apply.js): a view's nodes, not its lines nor its fragments (a sequence's)
    const node = () => { const v = R_ARR(model.views).find(w => R_OBJ(w) && w.id === c.view), T = v ? diagramOf(v) || {} : {}, pal = R_ARR(T.elements);
      return !!v && x.from == null && x.to == null && !R_ARR(T.items).includes(x.type) && (!pal.length || pal.some(t => R_OBJ(t) && t.type === x.type)); };
    if (x && c.in === 'view') { if (node()) hold(x); }
    else if (x && c.owner == null && x.from == null && x.to == null && ((x.parent != null && held.has(x.parent)) || ties(x).some(t => held.has(t)))) {
      if (!(x.parent != null && held.has(x.parent))) { if (node()) { out.push({ ...c, in: 'view' }); hold(x); continue; }
        const t = held.get(ties(x).find(i => held.has(i))); return { error: `${elName(t)} lives in this view only: an element of the model cannot be attached to it` }; }
      if (node()) { out.push({ ...c, in: 'view' }); hold(x); continue; }
      const { parent, ...y } = x; out.push({ ...c, element: y }); continue; }
    else if (R_OBJ(c) && c.op === 'reparent' && c.parent != null && held.has(c.parent) && !held.has(c.id)) {
      const p = held.get(c.parent); return { error: `${elName(p)} lives in this view only: an element of the model cannot go under it` }; }
    else if (R_OBJ(c) && c.op === 'set' && c.view == null && els.has(c.id) && !held.has(c.id) && els.get(c.id).from == null && held.has(c.value)
      && Object.entries(propRefs(els.get(c.id).type)).some(([p, how]) => /\bcascade\b/.test(how) && p === (Array.isArray(c.path) ? c.path.join('.') : c.path))) { // a model node re-attached to one (a boundary event, A or a drop)
      const p = held.get(c.value); return { error: `${elName(p)} lives in this view only: an element of the model cannot be attached to it` }; }
    else if (R_OBJ(c) && c.op === 'move' && c.owner != null && held.has(c.owner) && !held.has(c.id)) { // a member moved to a new owner: the same rule (audit 35)
      const p = held.get(c.owner); return { error: `${elName(p)} lives in this view only: an element of the model cannot go under it` }; }
    out.push(c);
  }
  return Array.isArray(r) ? out : { ...r, commands: out };
}
// each hook wrapped once, by kind: a function two types share (C4's four static names, the Owner field of class and object
// views) stays one function
const OWN_WRAPS = new Map(), ownWrap = (kind, f, make) => { const w = OWN_WRAPS.get(kind) || OWN_WRAPS.set(kind, new WeakMap()).get(kind);
  if (!w.has(f)) w.set(f, Object.assign(make(f), f)); return w.get(f); }; // a hook's own fields (rename.empty, layout.rank) stay
const OWN_VALIDATE_ALL = new WeakMap(), OWN_NULL_VIEW = Symbol('null-view');
let _validatePass = null;
const validatePass = () => _validatePass;
function withValidatePass(fn) {
  const prev = _validatePass;
  _validatePass = {};
  try { return fn(); }
  finally { _validatePass = prev; }
}
// Share per-model indexes across views within one validate() pass; outside one, rebuild cleanly on every call so mid-array mutations are never masked.
function passCtx(build) {
  const seen = new WeakMap();
  return (model, view) => {
    const pass = _validatePass;
    if (pass === null || !R_OBJ(model)) return build(model);
    const ns = Array.isArray(model.nodes) ? model.nodes : null, es = Array.isArray(model.edges) ? model.edges : null, vs = Array.isArray(model.views) ? model.views : null;
    const nn = ns ? ns.length : 0, en = es ? es.length : 0, vn = vs ? vs.length : 0;
    const vk = R_OBJ(view) ? view : OWN_NULL_VIEW, c = seen.get(model);
    if (c && c.pass === pass && c.nodes === ns && c.edges === es && c.views === vs && c.nn === nn && c.en === en && c.vn === vn && !c.seen.has(vk)) {
      c.seen.add(vk); return c.ctx;
    }
    const ctx = build(model);
    seen.set(model, { pass, nodes: ns, edges: es, views: vs, nn, en, vn, seen: new Set([vk]), ctx });
    return ctx;
  };
}
function withOwnNodes(def) {
  const out = { ...def }, L = def.layout, views = model => R_ARR(R_OBJ(model) ? model.views : null), viewOf = (model, id) => views(model).find(v => R_OBJ(v) && v.id === id);
  const M = (model, view) => ownModel(model, R_OBJ(view) ? view : viewOf(model, view)); // a view, or its id (mindmap's hooks take either)
  const typed = model => views(model).filter(v => R_OBJ(v) && v.diagram != null && v.diagram !== 'map'), all = model => ownMerge(model, typed(model));
  const said = (o, ps) => (!o.at.length || !Array.isArray(ps) ? ps : ps.map(p => { const r = /^nodes\[(\d+)\]/.exec(String((R_OBJ(p) ? p.path : '') ?? '')), i = r ? Number(r[1]) - o.k : -1;
    return i >= 0 && i < o.at.length ? { ...p, path: `views[${o.at[i][0]}].nodes[${o.at[i][1]}]` + p.path.slice(r[0].length) } : p; }));
  if (typeof L === 'function') { out.layout = ownWrap('layout', L, f => a => f({ ...a, model: M(a.model, a.view) }));
    // layout.keepsRank and keepsRow(model, view, id, geo, by): the view's own nodes too, as the layout sees them (src/canvas/edit.js asks them)
    ['keepsRank', 'keepsRow'].forEach(k => { if (typeof L[k] === 'function') out.layout[k] = ownWrap(k, L[k], f => (model, view, id, geo, by) => { const v = R_OBJ(view) ? view : viewOf(model, view); return v ? f(M(model, v), v, id, geo, by) : null; }); }); }
  else if (R_OBJ(L) && typeof L.run === 'function') out.layout = { ...L, run: ownWrap('run', L.run, f => (model, view, o) => f(M(model, view), view, o)) };
  // flowRole(line, model, view), zoneOf(node, model, view), rankFlip(line, model, view): the view's own nodes too (layout-flow.md section 3)
  ['flowRole', 'zoneOf', 'rankFlip'].forEach(k => { if (typeof def[k] === 'function') out[k] = ownWrap(k, def[k], f => (x, model, view) => f(x, R_OBJ(view) && R_OBJ(model) ? M(model, view) : model, view)); });
  ['boxes', 'boxIds', 'rows', 'text', 'touches', 'drawn', 'drawnKeys', 'storyOn'].forEach(k => { if (typeof def[k] === 'function') out[k] = ownWrap('view', def[k], f => (model, view, ...rest) => f(M(model, view), view, ...rest)); });
  // with no view (the PDF's word, the Owner field asked by a host): every view's own nodes
  if (typeof def.word === 'function') out.word = ownWrap('word', def.word, f => (model, id, view) => f(view ? M(model, view) : all(model).model, id));
  // the Owner field: a view's own owners too, for what one view alone holds; never for a model element (ownGuard's rule)
  if (typeof def.owners === 'function') out.owners = ownWrap('owners', def.owners, f => (model, x, view) => { const os = f(view ? M(model, view) : all(model).model, x, view), held = heldBy(model);
    return Array.isArray(os) && R_OBJ(x) && !held.has(x.id) ? os.filter(o => !(R_OBJ(o) && held.has(o.id))) : os; });
  if (typeof def.validate === 'function') out.validate = def.validate.length < 2 ? ownWrap('validate1', def.validate, f => model => { const o = all(model); return said(o, f(o.model)); })
    // a view's, its own nodes first, then the other typed views' (audit 24: a model line from one view's own node is not "from
    // nothing" to another view's rules); a problem at another view's own node is that view's to say, not this one's
    : ownWrap('validate', def.validate, f => (model, view) => {
      const hasOwn = R_OBJ(view) && R_ARR(view.nodes).length > 0;
      const pass = _validatePass;
      const ns = R_OBJ(model) && Array.isArray(model.nodes) ? model.nodes : null, mvs = R_OBJ(model) && Array.isArray(model.views) ? model.views : null;
      const nn = ns ? ns.length : 0, vn = mvs ? mvs.length : 0, vk = R_OBJ(view) ? view : OWN_NULL_VIEW;
      let c = pass !== null && R_OBJ(model) ? OWN_VALIDATE_ALL.get(model) : null;
      if (c && c.pass === pass && c.nodes === ns && c.views === mvs && c.nn === nn && c.vn === vn && !c.seen.has(vk)
        && (!c.viewsSet.has(view) || c.viewLen.get(view) === (hasOwn ? view.nodes.length : 0))) {
        c.seen.add(vk);
      } else {
        c = { pass, nodes: ns, views: mvs, nn, vn, seen: new Set([vk]), ...ownMergeMeta(model, typed(model)) };
        if (pass !== null && R_OBJ(model)) OWN_VALIDATE_ALL.set(model, c);
      }
      const o = hasOwn && (!c.viewsSet.has(view) || view.nodes.some(n => R_OBJ(n) && typeof n.id === 'string' && c.dup.has(n.id)))
        ? ownMerge(model, [view, ...typed(model).filter(v => v !== view)])
        : c.o;
      const res = f(o.model, view);
      if (!o.at.length) return res;
      const vi = c.viewIdx.has(view) ? c.viewIdx.get(view) : views(model).indexOf(view);
      const ownViews = o.ownViews || (o.ownViews = new Set(o.at.map(([i]) => i)));
      return said(o, res).filter(p => { const r = /^views\[(\d+)\]\.nodes\[/.exec(String((R_OBJ(p) ? p.path : '') ?? '')); return !r || Number(r[1]) === vi || !ownViews.has(Number(r[1])); }); });
  if (typeof def.describe === 'function') out.describe = ownWrap('describe', def.describe, f => (model, viewId) => f(M(model, viewOf(model, viewId)), viewId));
  if (R_OBJ(def.motion)) {
    const m = { ...def.motion };
    if (typeof def.motion.story === 'function') m.story = ownWrap('motionStory', def.motion.story, f => (model, viewId) => { const v = viewOf(model, viewId); return f(v ? M(model, v) : model, viewId); });
    out.motion = m;
  }
  if (R_OBJ(def.edits)) { const ed = {}; Object.getOwnPropertyNames(def.edits).forEach(k => { const d = Object.getOwnPropertyDescriptor(def.edits, k);
      // remove tells a view's own node from the model's: it gets the model as it is
      if (typeof d.value === 'function') d.value = ownWrap(k === 'remove' ? 'remove' : 'edit', d.value, f => (model, view, ...rest) => { const V = R_OBJ(view) ? view : viewOf(model, view);
        return ownGuard(model, f(k === 'remove' || !V ? model : M(model, V), view, ...rest)); });
      Object.defineProperty(ed, k, d); });
    out.edits = ed; }
  return out;
}

/* A definition's fields are optional and provisional; absent, things go as before. notes/spike-sequence.md §1 says what
   each does (validate(model) with no view runs once a type, not once a view); 1.9's: rankFlip, member, rules, describe.
   2.1's (notes/stage-2.md §3, §4.2, §8):
   - boxes(model, view) -> [{ id, label, title, nodeIds, parent, shape, aria }]: the view's boxes, a map's container format plus
     the drawn title, the shape whose frame(f) draws it (SHAPE, src/draw/shapes.js: its border with class family-box, its title
     with class family-title, as svg.js says) and its accessible name. A box's id is in the view's nodeIds but takes no slot:
     the layout context places its nodeIds as a block (blockPos), and the type's layout passes the same boxes to layoutTyped as
     containers. A drop into, out of or between boxes emits reparent, and removes the node's pin; an edit that changes the box
     a shown element is drawn in lays the view out again (render.js withPlaces). None: no boxes, as before.
   - owners(model, element) -> [{ id, label }]: the properties panel's Owner field for that element, a select of these and
     "none", which emits reparent, or what the type's edits.owner returns (src/typed/edit.js) (the element itself and what it
     holds are left out; its owner is added when not offered).
     None, or not a list: no Owner field. It is given the view too, when the panel asks (a class view's unnamed node is a class).
   - ownerRequired: [type]: the kinds the Owner field offers no "none" for, since the type's rules call one owned by nothing
     an error (C4's container, component and container instance, c4-owner); one owned by nothing now still shows "none".
   - layout.pins false: pos is {}, no ranking; layout.rank false: pos is the view's pins alone, no ranking (risks.md P1).
     layout.keepsRank(model, view, id): a card the layout keeps in its rank whatever its pin says, by a text the canvas says
     when Alt + an arrow would step it along the rank axis, which then emits nothing (the use case's actors, audit 63).
     layout.keepsRow(model, view, id, geo, by): the same across the rank axis, geo the canvas's and by the step [col, row]
     (a node with no node of its lane on that side in its column: the activity's partitions and BPMN's lanes, audit 64).
     layout.direction 'down' or 'right': the type draws every view that way and warns of another direction itself (audit 52).
     reroute is no registry field: reroute: false goes in the dg the type's own layout passes to layoutTyped (src/typed/layout.js).
   Stage 4's (notes/stage-4.md §12.1, §15): edits.rename(model, view, id, text), and since 2026.12.9 a fifth argument, at, whose geo is the canvas's picture (src/typed/edit.js); a hook's { pick, then }; name: false and
   opens on a palette entry; a line's cut, its label's width (150); rows(model, view, id) and word(model, id), the PDF's.
   Stage 5's: a line's fromPort, toPort, inner, portRank, a box's pad, round, head, a view's labelGaps (src/typed/layout.js);
   edits.member, edits.key (src/typed/edit.js). Audit 18's: steps true, a view whose lines are numbered by their order in its
   edges (a C4 dynamic view), so diff() says a reorder as it does a map's sequence; listedEdges true, a view that draws only
   its listed view.edges (none when omitted). Audit 21's: unnamed, the element types
   whose label nothing draws nor says (a combined fragment, a transition): the properties panel offers them no Name field.
   Audit 40's: touches(model, view) -> ids, the elements and lines outside the view's own whose change changes its picture (a
   required stereotype's extension, an identifying relationship that makes a shown entity dependent): diff() lists the view
   when one of them, in the model before or after, is marked; with drawn (the model lines the view draws, an implied line's too).
   Layout by business flow's (docs/diagrams/notes/layout-flow.md sections 3 and 7.2, section 12 step 10), read only in a view
   with arrange "flow": flowRole(line, model, view) -> 'main', 'branch', 'dep' or null (a flow line), a line's part where it
   has no flow field; zoneOf(node, model, view) -> 'first', 'last', 'under' or null, a node's zone where it has no zone
   field and the view does not say zones: false. rankFlip(line, model, view): the model and view are passed too. Audit 68's:
   storyOn(model, view) -> { starts, ends, carry }, the cards a story from the main flow is told from and to (storyFromFlow
   carries the main flow back to a start and on to an end along the view's flow lines) and links it may walk that no line
   draws ([from, to], or { from, to }: each card of from to each of to but itself, a flowchart's on-page connectors of one
   label, audit 69). Audit 69's: storyNouns true, a type whose line labels name what goes along a line, never a verb (the cloud
   family's): a story from the main flow says "A to B (label)" for each. */

/* An element's kind in words, one rule for every type and the PDF (audit 30): a type's last part split at its capitals,
   first letter up ('uml.DataType' "Data type"); a type of no notation, no dot, as written ("toString", "dataflow"), as audit 26
   names one; no type, or "", is no word (''): the type's untypedKind names it. untypedKind(T): the kind a type draws and names
   an element of no type (or "") as, its `untyped` field ("Task", "Lifeline"), "Element" by default, null for a type that does
   not draw one. untypedLine(T): what it draws a line of no notation as (no type, "", or no dot), its `untypedLine` field
   ("Data flow"), "Line" (a plain line) by default, null for none; a type with drawsOnly draws none */
const kindWord = t => { const s = String(t ?? ''); if (!s.includes('.')) return s;
  const w = s.split('.').pop().replace(/([a-z])([A-Z])/g, (_, a, b) => a + ' ' + b.toLowerCase()); return w.charAt(0).toUpperCase() + w.slice(1); };
const untypedKind = T => (T && Object.hasOwn(T, 'untyped') ? T.untyped : 'Element');
const untypedLine = T => (!T ? 'Line' : Array.isArray(T.drawsOnly) ? null : Object.hasOwn(T, 'untypedLine') ? T.untypedLine : 'Line');
// the kind an element is drawn, edited and judged as in a view of type T (audit 30): its type's `untypedAs`, a type (an element of
// no type, or "", drawn as a class: 'uml.Class') or a function of the element (the object view's instance of no UML kind), else its own type
const drawnKind = (T, x) => { if (!x || typeof x !== 'object') return undefined; const a = T && T.untypedAs, k = typeof a === 'function' ? a(x) : x.type == null || x.type === '' ? a : null; return k || x.type; };
const aWord = w => (/^(?!us|uni)[aeiou]/i.test(w) ? 'an ' : 'a ') + w;
// a count of a kind word that varies (a kind outside the view's own): "2 classes", "2 activities", "2 people", never "2 classs" (audit 32)
// the plural of an English count noun: people, series and species as they are, axes, -es after a hiss, -ies after a consonant's y
const countOf = (k, w) => `${k} ${k === 1 ? w : /person$/i.test(w) ? w.slice(0, -4) + 'ople' : /(series|species)$/i.test(w) ? w : /(^|\s)axis$/i.test(w) ? w.slice(0, -2) + 'es' : /(s|x|z|ch|sh)$/i.test(w) ? w + 'es' : /[^aeiou]y$/i.test(w) ? w.slice(0, -1) + 'ies' : w + 's'}`;
// x's kind in a message, as a view of type T draws it, with its article: "an interface", "a class" (of no type in a class view), "an
// element" (of no type where T draws none, or with no T), never the type's tail behind a fixed "a" (audit 31: "a undefined", "a Interface")
const aKind = (T, x) => aWord((kindWord(drawnKind(T, x)) || untypedKind(T) || 'Element').toLowerCase());

/* A view's type: the map for a view with no diagram, the registered type, or null for one this release does not draw */
const diagramOf = view => TYPES.get(view && view.diagram != null ? view.diagram : 'map') || null;
diagramOf.archetypeFor = archetypeFor;
diagramOf.defaultMotionFor = defaultMotionFor;
diagramOf.names = () => [...TYPES.keys()]; // the registered types' ids: validate()'s "did you mean" (src/map/codes.js)

/* What only a registered type's geometry uses, installed at load time by the files under src/typed/, which only
   lib/umlimator-all.js holds (tools/build.mjs): rows, rooms and routes in layoutPass, a typed line's ends in svgOf, the
   gestures of edit.js it takes over (edit), diff()'s words for typed models (diff, order: src/uml/diff.js). Empty in
   umlimator.js, where no view is laid out but as a map (risks.md C5).
   Stage 6's: across(model), validate()'s rules on the whole model; fields(model, x), more panel fields (notes/stage-6.md §5)
   Milestone 2's (notes/milestone-2.md §6.3, §9): unfolds; text(model, view, id), the PDF's line text; ENDS open to
   families */
const TYPED = {};

// an id-keyed table with no prototype: an id named constructor, toString or __proto__ is an own key like any other
const idTable = (o = {}) => Object.assign(Object.create(null), o);
// a type is text: any other value (one with a toString key, which no key is read from) refers to nothing (audit 21); no type
// is '' (the class view's untyped class names its association, audit 65)
const propRefs = type0 => { const type = type0 ?? ''; return typeof type !== 'string' ? {} : Object.assign({}, ...[...TYPES.values()].map(T => T.refs && Object.hasOwn(T.refs, type) && T.refs[type])); };

const PACK_FOR_TYPE = Object.freeze(Object.assign(Object.create(null), {
  map: null,
  er: 'uml',
  flowchart: 'uml',
  dfd: 'uml',
  mindmap: 'uml',
  bpmn: 'bpmn',
  gcp: 'cloud',
  azure: 'cloud',
  aws: 'cloud',
  'ed.timeline': 'sysml2',
  'ed.fishbone': 'sysml2',
  'ed.freeform': 'sysml2',
  'sysml.v2': 'sysml2',
  'strat.causal-loop': 'strategy',
  'strat.venn': 'strategy',
  'strat.pyramid': 'strategy',
  'strat.funnel': 'strategy',
  'strat.loop-venn-pyramid': 'strategy',
  editorial: 'editorial',
  // Phase 4 overrides
  'ai.eval-chart': 'ai',
  'ed.concept-map': 'org',
  'ed.argument-map': 'org',
  'infra.floorplan': 'cloudext',
  'chart.ridgeline': 'charts2',
  'chart.upset': 'charts2',
  'chart.calendar': 'charts2',
  'chart.candlestick': 'charts2',
  'chart.parallel': 'charts2',
  'chart.marimekko': 'charts2',
  'chart.alluvial': 'charts2',
  'chart.forest': 'charts2',
  'chart.hexmap': 'charts2',
}));

const PACK_BY_PREFIX = Object.freeze(Object.assign(Object.create(null), {
  uml: 'uml',
  sysml: 'sysml',
  c4: 'c4',
  ea: 'ea',
  sec: 'sec',
  infra: 'sec',
  data: 'data',
  chart: 'charts',
  ops: 'ops',
  strat: 'strategy',
  org: 'org',
  tech: 'tech',
  sci: 'sci',
  ed: 'sysml2',
  // Phase 4
  ai: 'ai',
  fin: 'fin',
  sysml2: 'sysml2',
  sys: 'sysml2',
  cloud: 'cloudext',
  devops: 'devops',
  dist: 'devops',
  rel: 'sec',
  lean: 'proc',
  proc: 'proc',
  ux: 'ux',
  cs: 'cs',
  hw: 'hw',
  ind: 'hw',
  math: 'sci',
}));

const KNOWN_PACKS = new Set([
  'uml', 'sysml', 'c4', 'bpmn', 'cloud', 'data', 'editorial',
  'ea', 'sec', 'charts', 'ops', 'strategy', 'org', 'tech', 'sci', 'sysml2',
  'ai', 'fin', 'cloudext', 'devops', 'proc', 'charts2', 'ux', 'cs', 'hw',
]);

const SUBSYSTEM_CHUNKS = Object.freeze(Object.assign(Object.create(null), {
  layout: './umlimator-layout.min.js',
  map: './umlimator-map.min.js',
  analysis: './umlimator-analysis.min.js',
  canvas: './umlimator-canvas.min.js',
  page: './umlimator-page.min.js',
  io: './umlimator-io.js',
  sync: './umlimator-sync.js',
}));

const SRC_SUBSYSTEM_MODULES = Object.freeze(Object.assign(Object.create(null), {
  layout: '../layout/layered.js',
  map: '../map/context.js',
  analysis: '../map/insight.js',
  canvas: '../canvas/render.js',
  page: '../page/page.js',
  io: '../readers/drawio.js',
  sync: '../sync/sync.js',
}));

const SRC_PACK_MODULES = Object.freeze(Object.assign(Object.create(null), {
  uml: '../uml/class.js',
  sysml: '../sysml/blocks.js',
  c4: '../c4/c4.js',
  bpmn: '../bpmn/process.js',
  cloud: '../cloud/cloud.js',
  ea: '../packs/ea.js',
  sec: '../packs/sec.js',
  data: '../packs/data.js',
  charts: '../packs/charts.js',
  ops: '../packs/ops.js',
  strategy: '../packs/strategy.js',
  org: '../packs/org.js',
  tech: '../packs/tech.js',
  sci: '../packs/sci.js',
  sysml2: '../packs/sysml2.js',
  editorial: '../packs/sysml2.js',
  ai: '../packs/ai.js',
  fin: '../packs/fin.js',
  cloudext: '../packs/cloudext.js',
  devops: '../packs/devops.js',
  proc: '../packs/proc.js',
  charts2: '../packs/charts2.js',
  ux: '../packs/ux.js',
  cs: '../packs/cs.js',
  hw: '../packs/hw.js',
}));
/** @type {Map<string, Promise<any>>} */
const PACK_PROMISES = new Map();
/** @type {Map<string, Promise<any>>} */
const SUBSYSTEM_PROMISES = new Map();

function packNameFor(diagramType) {
  if (typeof diagramType !== 'string') return null;
  const key = diagramType.trim();
  if (!key) return null;
  if (Object.hasOwn(PACK_FOR_TYPE, key)) return PACK_FOR_TYPE[key];
  if (KNOWN_PACKS.has(key)) return key;
  const dot = key.indexOf('.');
  const prefix = dot > 0 ? key.slice(0, dot) : key;
  return Object.hasOwn(PACK_BY_PREFIX, prefix) ? PACK_BY_PREFIX[prefix] : null;
}

function isRegistrySourceFile() {
  return typeof import.meta !== 'undefined' && typeof import.meta.url === 'string' && /\/src\/core\/registry\.js$/i.test(import.meta.url);
}

/**
 * Dynamically load a modular subsystem chunk ('layout', 'map', 'analysis', 'canvas', 'page', 'io', 'sync', or 'packs/<name>')
 * using relative ES module imports with zero network calls.
 * @param {string} kind
 * @returns {Promise<any>}
 */
async function loadSubsystem(kind) {
  if (typeof kind !== 'string' || !kind.trim()) throw new TypeError(`umlimator: subsystem kind must be a non-empty string, not ${jsonText(kind)}`);
  const key = kind.trim();
  if (key.startsWith('packs/')) return loadDiagramPack(key.slice(6));
  const chunkRel = Object.hasOwn(SUBSYSTEM_CHUNKS, key) ? SUBSYSTEM_CHUNKS[key] : null;
  if (!chunkRel) throw new Error(`umlimator: unknown subsystem ${jsonText(key)}`);
  const cached = SUBSYSTEM_PROMISES.get(key);
  if (cached) return cached;
  const rel = isRegistrySourceFile() ? SRC_SUBSYSTEM_MODULES[key] : chunkRel;
  const url = new URL(rel, import.meta.url).href;
  const p = import(url);
  SUBSYSTEM_PROMISES.set(key, p);
  try {
    return await p;
  } catch (err) {
    SUBSYSTEM_PROMISES.delete(key);
    throw err;
  }
}

/**
 * Dynamically load the modular diagram pack for a diagram type or pack name (e.g. 'ea.archimate', 'uml.class', 'ea')
 * using relative ES module imports with zero network calls.
 * @param {string} diagramType
 * @returns {Promise<any>}
 */
async function loadDiagramPack(diagramType) {
  if (typeof diagramType !== 'string' || !diagramType.trim()) throw new TypeError(`umlimator: diagramType must be a non-empty string, not ${jsonText(diagramType)}`);
  const key = diagramType.trim();
  if (TYPES.has(key)) return TYPES.get(key);
  const pack = packNameFor(key);
  if (!pack) throw new Error(`umlimator: unknown diagram pack for ${jsonText(key)}`);
  const rel = isRegistrySourceFile() ? SRC_PACK_MODULES[pack] : `./packs/${pack}.js`;
  const url = new URL(rel, import.meta.url).href;
  let p = PACK_PROMISES.get(pack);
  if (!p) {
    p = import(url);
    PACK_PROMISES.set(pack, p);
  }
  try {
    const mod = await p;
    return TYPES.get(key) || mod;
  } catch (err) {
    PACK_PROMISES.delete(pack);
    throw err;
  }
}

export { registerDiagramType, loadDiagramPack, loadSubsystem, diagramOf, kindWord, untypedKind, untypedLine, aWord, aKind, countOf, drawnKind, propRefs, idTable, TYPED, ownNodes, everyOwn, heldBy, ownGuard, validatePass, withValidatePass, passCtx, MOTION_ARCHETYPES, CONTROLS_FOR_TYPE, archetypeFor, defaultMotionFor };
