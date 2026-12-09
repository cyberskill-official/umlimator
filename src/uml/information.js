import { everyOwn, ownNodes, registerDiagramType } from '../core/registry.js';
import { brLines, esc, fit } from '../core/text.js';
import { SHAPE, r2 } from '../draw/shapes.js';
import { extraEnds, layoutTyped, typedLines } from '../typed/layout.js';
import { LINE_SAYS, commentConnect, commentLinkProblems, legendItem, umlModelMemo } from './class.js'; // SHAPE.classifier and SHAPE.note too
import { umlDeleteCascade, umlViewHides } from './owners.js';
import { snKindName, snLineName } from './structure.js'; // SHAPE.component too
import './usecase.js'; // SHAPE.actor
import { usedIds, jsonText, labelOr, elName, isGone } from '../core/model.js';
import { liveLine } from '../typed/draw.js';

/* ---------- the information flow diagram, uml.information-flow (work package M2.5, notes/milestone-2.md §7.4) ----------
   Classes and interfaces (the class type's classifier, name only), components (src/uml/structure.js's look) and actors (the
   use case type's figure), each read only; information items, a classifier with a small filled triangle at its top right
   (UML 2.5.1 §20.2.4); comments. Information flows: a dashed line with an open arrow, its label «flow» then what it conveys
   by name (`Order, Card details`), after its own name when it has one (`place: Order`), cut at 280; comment links.
   props.conveyed is a declared reference (refs: drop empties), so deleting an element drops it from every flow, and a flow
   left conveying nothing goes with it, whatever view the delete is made on. Laid out by
   layoutTyped from the host's ranking: gap 48 with gapAfter's widening, labelGaps, repair and reroute off (S19). Ships in
   lib/umlimator-all.js only. */

const IF_OBJ = x => x !== null && typeof x === 'object' && !Array.isArray(x), IF_ARR = x => (Array.isArray(x) ? x : []);
const IF_HAS = x => x != null && x !== '';
const ifName = elName;
const ifStereo = x => IF_ARR(IF_OBJ(x.props) ? x.props.stereotypes : null).filter(IF_HAS).map(String);
const ifPlural = (k, w) => `${k} ${k === 1 ? w : w + 's'}`;
const ifAnd = a => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);
const IF_ENDS = ['uml.Class', 'uml.Interface', 'uml.Component', 'uml.Actor']; // what a flow joins (§3, §13)
// what a flow may convey: UML 2.5.1 §20.2.4's convey_classifiers, a class, an interface, an information item, a signal or a component
const IF_CONVEY = ['uml.InformationItem', 'uml.Class', 'uml.Interface', 'uml.Component', 'uml.Signal'];
const IF_LINES = ['uml.InformationFlow', 'uml.CommentLink'];
const IF_WORD = { 'uml.Class': 'Class', 'uml.Interface': 'Interface', 'uml.Component': 'Component', 'uml.Actor': 'Actor', 'uml.InformationItem': 'Information item', 'uml.Comment': 'Comment',
  'uml.Signal': 'Signal' };
// an accessible name's kind: another kind in words, "Data type Money", as the class view and the PDF say it (audit 23)
const ifKindName = t => (Object.hasOwn(IF_WORD, t) ? IF_WORD[t] : snKindName(t)); // no type: "Element" (audit 27)
// the keyword over a classifier's name: an interface's, a signal's, and any other kind a view shows its own («useCase»), so none passes for a class
// and an element of no type «element», as it is named and judged: not a class, so it does not pass for one (audit 43)
const IF_KEY = { 'uml.Class': null, 'uml.InformationItem': null, 'uml.PrimitiveType': 'primitive' };
const ifKey = t => (Object.hasOwn(IF_KEY, t) ? IF_KEY[t] : String(t ?? '').split('.').pop().replace(/^./, c => c.toLowerCase()) || null);

/* ---- the information item: the classifier, 32 px wider, its centred name kept 8 px clear of the triangle at its top right;
   a name the author broke fitted a line at a time, as the classifier draws it (audit 28) ---- */
const IF_IT = { pad: 8, name: 13, more: 32 };
// the classifier's own markup, named by n.aria (A1) and by its shape
const ifClassifier = (n, c, f, shape = 'classifier') => SHAPE.classifier.draw(n, c, f).replace(/data-shape="classifier" tabindex="-1" role="img" aria-label="[^"]*"/,
  () => `data-shape="${shape}" tabindex="-1" role="img" aria-label="${esc(n.aria || n.label || '')}"`); // a function: no $ pattern in a name is read
// a class or an interface: the classifier, named by its accessible name rather than the classifier's own («interface» twice)
SHAPE['if-classifier'] = { ...SHAPE.classifier, draw: (n, c, f) => ifClassifier(n, c, f) };
SHAPE['information-item'] = { ...SHAPE.classifier,
  size: n => { const s = SHAPE.classifier.size(n); return { w: s.w + IF_IT.more, h: s.h }; },
  draw(n, c, f) { const x = n.x + n.w - 16, y = n.y + 6, tri = `<path d="M${r2(x)} ${r2(y)}L${r2(x + 10)} ${r2(y + 5)}L${r2(x)} ${r2(y + 10)}Z" class="if-icon" fill="${c}" stroke="${c}" stroke-linejoin="round"/>`;
    return ifClassifier({ ...n, label: brLines(n.label).map(l => fit(l, IF_IT.name, n.w - 2 * IF_IT.pad - IF_IT.more / 2 - 16)).join('\n') }, c, f, 'information-item').replace(/<\/g>$/, tri + '</g>'); },
};

/* ---- the model read ---- */
function ifIndex(model) {
  const at = new Map(); IF_ARR(model && model.nodes).forEach(n => { if (IF_OBJ(n) && typeof n.id === 'string' && !at.has(n.id)) at.set(n.id, n); });
  // M: the model's lines; E: those and the lines written inline in information flow views (audit 14), for what a flow conveys
  const M = IF_ARR(model && model.edges).filter(e => IF_OBJ(e) && typeof e.id === 'string');
  // each flow id once, the model's line first: diff()'s marked copy of a model flow in a view's edges is no second flow (audit 57)
  const ids = new Set(), E = typedLines(model, v => v.diagram === 'uml.information-flow').map(([e]) => e).filter(e => IF_OBJ(e) && typeof e.id === 'string' && !ids.has(e.id) && ids.add(e.id));
  const conveyed = e => IF_ARR(IF_OBJ(e.props) ? e.props.conveyed : null);
  const nm = id => (at.has(id) ? ifName(at.get(id)) : String(id)); // a conveyed id that is gone: said as itself (conveyed-kind)
  const byItem = new Map();
  for (const e of E) {
    if (e.type !== 'uml.InformationFlow') continue;
    const seen = new Set();
    for (const cid of conveyed(e)) {
      if (seen.has(cid)) continue;
      seen.add(cid);
      let list = byItem.get(cid);
      if (!list) byItem.set(cid, list = []);
      list.push(e);
    }
  }
  const Mby = new Map(M.map(e => [e.id, e])), Eby = new Map(), Mlines = M.filter(e => IF_LINES.includes(e.type));
  for (const e of E) if (!Eby.has(e.id)) Eby.set(e.id, e);
  return { at, M, E, Mby, Eby, Mlines, conveyed, nm, flowsOf: id => byItem.get(id) || [] };
}
// what a flow says: its name, then what it conveys by name ("place: Order, Card details"); the PDF's line text (S17)
const ifSays = (I, e) => `${IF_HAS(e.label) ? e.label + ': ' : ''}${I.conveyed(e).map(I.nm).join(', ')}`;
// the lines drawn: those the view lists, or with no list the model's of this type's kinds, between two elements it shows
function ifLines(I, view, shown) {
  const list = Array.isArray(view.edges) ? [...new Set(view.edges.map(x => (typeof x === 'string' ? I.Mby.get(x) : x)))] : I.Mlines;
  return list.filter(e => IF_OBJ(e) && typeof e.id === 'string' && shown.has(e.from) && shown.has(e.to));
}
const ifShown = (I, view) => [...new Set(IF_ARR(view && view.nodeIds))].filter(id => I.at.has(id));

/* ---- accessible names (§7.4): "Information item Order, conveyed by 4 flows"; "Information flow from Shopper to Storefront,
   conveys Order and Card details" ---- */
function ifNodeName(I, n) {
  if (n.type === 'uml.Comment') return 'Comment: ' + ifName(n);
  // the model after's count on the diff page: not a flow diff() drew back removed, nor one to or from an element it drew back
  // removed; one itself removed counts what it had, the model before's (audit 56)
  const live = e => isGone(n) || liveLine(e, id => isGone(I.at.get(id)));
  const st = ifStereo(n), w = ifKindName(n.type), k = I.flowsOf(n.id).filter(live).length;
  return `${w} ${ifName(n)}${st.length ? ` (${st.join(', ')})` : ''}${k ? `, conveyed by ${ifPlural(k, 'flow')}` : ''}`;
}
function ifLineName(I, e) {
  const ends = `from ${I.nm(e.from)} to ${I.nm(e.to)}`;
  if (e.type === 'uml.CommentLink') return `Comment link ${IF_HAS(e.label) ? e.label + ' ' : ''}${ends}`; // its label as drawn (audit 23)
  if (e.type !== 'uml.InformationFlow') return `${snLineName(e.type)} ${IF_HAS(e.label) ? e.label + ' ' : ''}${ends}`; // a listed line of another kind by its kind, plain (audit 26)
  const c = I.conveyed(e).map(I.nm);
  return `Information flow${IF_HAS(e.label) ? ' ' + e.label : ''} ${ends}${c.length ? ', conveys ' + ifAnd(c) : ''}`;
}

/* ---- the legend. ponytail: copies class.js's legendItem, which it does not export ---- */
const IF_SAYS = { 'uml.InformationFlow': ['Information flow', '«flow»: what travels from one end to the other'], 'uml.CommentLink': ['Comment link', 'what a comment is about'] };
// a listed line of another kind, drawn plain (ifGeo), keyed "Line" with that plain swatch, as the other typed views key it (audit 28)
const ifLegend = edges => [...IF_LINES.filter(t => edges.some(e => e.type === t)).map(t => { const [name, says] = IF_SAYS[t], flow = t === 'uml.InformationFlow';
  return `<span class="lgi" title="${esc(name + ' — ' + says)}"><svg class="lgs" viewBox="0 0 28 16" aria-hidden="true"><g stroke="var(--um-muted)" stroke-width="1.4" stroke-linejoin="round"><path d="M2 8H${flow ? 17 : 26}" stroke-dasharray="3 2"/>${flow ? '<path d="M17 4L26 8L17 12" fill="none"/>' : ''}</g></svg><b>${esc(name)}</b><span>${esc(says)}</span></span>`; }),
  ...(edges.some(e => !IF_LINES.includes(e.type)) ? [legendItem('none', false, 'Line', LINE_SAYS)] : [])];

/* ---- the view laid out ----
   A flow back over two columns or more (a reply that closes a loop: an email to the shopper) leaves its source's bottom and
   comes into its target's bottom, in the layout's axes, under the rows it passes: through the middle it crosses the lines
   between them (15-information-flow.json, right and down). ponytail: one fixed side, not a search; a view whose long back
   flows still cross would take the router's side choice (reroute), which S19 leaves off for the edits' time */
function ifGeo({ model, view, pos, memo }) {
  const I = ifIndex(model), ids = ifShown(I, view), lines = ifLines(I, view, new Set(ids)), P = id => (IF_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const nodes = ids.map(id => { const n = I.at.get(id), st = ifStereo(n), pr = IF_OBJ(n.props) ? n.props : {};
    const look = n.type === 'uml.Comment' ? { shape: 'note' } : n.type === 'uml.Actor' ? { shape: 'actor', stereotypes: st } : n.type === 'uml.Component' ? { shape: 'component', stereotypes: st, keyword: !!pr.keyword }
      : n.type === 'uml.InformationItem' ? { shape: 'information-item', stereotypes: st, compartments: [] } : { shape: 'if-classifier', stereotypes: [...[IF_HAS(n.type) ? ifKey(n.type) : 'element'].filter(Boolean), ...st], compartments: [] };
    const d = { id, label: ifName(n), type: n.type || 'uml.Class', kind: 'file', ...look, aria: ifNodeName(I, n), col: P(id)[0], row: P(id)[1] };
    return { ...d, ...SHAPE[d.shape].size(d) }; });
  // a flow reads what it conveys: its label names them, so a renamed item changes it on the diff page (audit 46)
  const edges = lines.map(e => { const flow = e.type === 'uml.InformationFlow', label = flow ? '«flow» ' + ifSays(I, e) : e.label;
    return { id: e.id, _id: e.id, type: e.type, from: e.from, to: e.to, label: IF_HAS(label) ? label : undefined, end: flow ? { from: 'none', to: 'open', dashed: true } : { from: 'none', to: 'none', dashed: e.type === 'uml.CommentLink' },
      aria: ifLineName(I, e), cut: 280, ...(flow ? { reads: I.conveyed(e).filter(x => typeof x === 'string') } : {}), ...(P(e.from)[0] - P(e.to)[0] > 1 ? { fromSide: 'bottom', toSide: 'bottom' } : {}), ...(IF_OBJ(e.style) || typeof e.style === 'string' ? { style: e.style } : {}) }; });
  const g = layoutTyped({ nodes, edges, direction: view.direction === 'down' ? 'down' : 'right', gap: 48, rgap: 56, labelGaps: true, repair: false, reroute: false }, memo);
  return { ...g, legend: ifLegend(g.edges), order: [...ids, ...lines.map(e => e.id)] }; // a new object: what layoutTyped returned is never edited (§2.6)
}

/* ---- validators (§7.4). Each problem: { level, rule, path, message, ids } ---- */
const IF_RULES = {
  'conveyed-some': 'an information flow conveys one element at least',
  'conveyed-kind': 'each element a flow conveys is an information item, a class, an interface, a component or a signal of the model',
  'conveyed-once': 'a flow conveys each element once (UML: conveyed is a set)',
  'flow-ends': 'an information flow joins two classes, interfaces, components or actors, never an information item or a comment',
  'comment-link': 'a comment link has a comment at one end',
};
const ifRead = (o, k) => (IF_OBJ(o) && typeof k === 'string' && Object.hasOwn(o, k) ? o[k] : null);
const ifOvGone = (view, id) => {
  if (!IF_OBJ(view)) return false;
  const ov = ifRead(view.nodeOverrides, id);
  if (ov && isGone(ov)) return true;
  return IF_OBJ(view.diffMarks) && ifRead(view.diffMarks.marks, id) === 'removed';
};
const ifLineRemoved = (view, e) => isGone(e) || (IF_OBJ(e) && typeof e.id === 'string' && IF_OBJ(view) && IF_OBJ(view.diffMarks) && ifRead(view.diffMarks.marks, e.id) === 'removed');
function ifProblems(model) {
  const out = [], I = ifIndex(model), say = (rule, path, ids, msg) => out.push({ level: 'error', rule, path, ids: ids.filter(x => x != null), message: `${rule}: ${msg}` });
  const views = IF_ARR(model && model.views), viewOfObj = new Map(), modelNodeIds = new Set(), viewOwn = new Map();
  views.forEach((v, vi) => {
    if (!IF_OBJ(v) || v.diagram == null || v.diagram === 'map') return;
    IF_ARR(v.nodes).forEach(n => { if (IF_OBJ(n) && !viewOfObj.has(n)) viewOfObj.set(n, vi); });
  });
  IF_ARR(model && model.nodes).forEach(n => {
    if (IF_OBJ(n) && typeof n.id === 'string' && !viewOfObj.has(n)) modelNodeIds.add(n.id);
  });
  views.forEach((v, vi) => {
    if (!IF_OBJ(v) || v.diagram == null || v.diagram === 'map') return;
    IF_ARR(v.nodes).forEach(n => {
      if (!IF_OBJ(n) || typeof n.id !== 'string') return;
      if (!I.at.has(n.id)) I.at.set(n.id, n);
      if (modelNodeIds.has(n.id)) return;
      let vm = viewOwn.get(n.id);
      if (!vm) viewOwn.set(n.id, vm = new Map());
      if (!vm.has(vi)) vm.set(vi, n);
    });
  });
  const wordOf = t => (typeof t === 'string' && t !== '' && !t.includes('.') && !Object.hasOwn(IF_WORD, t) ? t : ifKindName(t)).toLowerCase();
  const q = id => JSON.stringify(I.nm(id)), kind = id => { const x = I.at.get(id); if (!x || isGone(x)) return 'nothing'; return wordOf(x.type); }; // "an actor", "a data type", "a use case" (audit 24); no type "an element", as named (audit 29)
  const a = w => (/^(?!us|uni)[aeiou]/i.test(w) ? 'an ' : 'a ') + w;
  const viewLabel = vi => { const v = views[vi]; return IF_OBJ(v) && v.id != null ? jsonText(v.id) : String(vi); };
  const endOwnViews = id => (typeof id === 'string' && !modelNodeIds.has(id) ? viewOwn.get(id) || null : null);
  let extra = null;
  const known = () => (extra ||= extraEnds(model, I.at));
  const typedLinesList = typedLines(model, v => v.diagram === 'uml.information-flow');
  typedLinesList.forEach(([e, path]) => { if (!IF_OBJ(e) || isGone(e) || e.type !== 'uml.InformationFlow') return; const c = I.conveyed(e), seen = new Set();
    if (!c.length) say('conveyed-some', path, [e.id], `${e.id} conveys nothing: a flow conveys one element at least`);
    const vm = /^views\[(\d+)\]\./.exec(path), srcVi = vm ? +vm[1] : null;
    const sayKind = (j, id, msg) => say('conveyed-kind', `${path}.props.conveyed[${j}]`, [e.id, typeof id === 'string' ? id : null], `${e.id} conveys ${msg}`);
    const checkTarget = (j, id, cn) => {
      if (!cn || isGone(cn)) return sayKind(j, id, `${jsonText(id)}, which the model does not hold`);
      if (!IF_CONVEY.includes(cn.type)) return sayKind(j, id, `${JSON.stringify(ifName(cn))}, ${a(wordOf(cn.type))}: it conveys information items, classes, interfaces, components and signals`);
      return false;
    };
    const fv = srcVi == null ? endOwnViews(e.from) : null, tv = srcVi == null ? endOwnViews(e.to) : null;
    const cand = srcVi == null && (fv || tv) ? [...(fv || tv).keys()].filter(vi => (!fv || fv.has(vi)) && (!tv || tv.has(vi))) : null;
    c.forEach((id, j) => {
      if (seen.has(id)) { say('conveyed-once', `${path}.props.conveyed[${j}]`, [e.id, typeof id === 'string' ? id : null], `${e.id} conveys ${q(id)} twice: a flow conveys each element once`); return; }
      seen.add(id);
      const idViews = typeof id === 'string' && !modelNodeIds.has(id) ? viewOwn.get(id) || null : null;
      if (!idViews) { checkTarget(j, id, I.at.get(id)); return; }
      if (srcVi != null && idViews.has(srcVi)) { checkTarget(j, id, idViews.get(srcVi)); return; }
      if (cand && cand.length && cand.every(vi => idViews.has(vi))) {
        const badVi = cand.find(vi => { const n = idViews.get(vi); return isGone(n) || !IF_CONVEY.includes(n.type); });
        checkTarget(j, id, idViews.get(badVi != null ? badVi : cand[0]));
        return;
      }
      const live = [...idViews.entries()].find(([, n]) => !isGone(n));
      if (!live) { checkTarget(j, id, null); return; }
      const [dstVi, cn] = live;
      if (!IF_CONVEY.includes(cn.type)) { checkTarget(j, id, cn); return; }
      const why = srcVi != null
        ? `a flow of view ${viewLabel(srcVi)} conveys a model element or one of its own`
        : fv || tv ? 'a flow conveys a model element or one of its view' : 'a flow between model elements conveys a model element';
      sayKind(j, id, `${JSON.stringify(ifName(cn))}, which lives in view ${viewLabel(dstVi)} only: ${why}`);
    });
    const fa = I.at.get(e.from), fb = I.at.get(e.to);
    if (fa && fb) {
      if (isGone(fa) || isGone(fb) || !IF_ENDS.includes(fa.type) || !IF_ENDS.includes(fb.type))
        say('flow-ends', path, [e.id, e.from, e.to], `${e.id} runs from ${q(e.from)} (${kind(e.from)}) to ${q(e.to)} (${kind(e.to)}): a flow joins two classes, interfaces, components or actors`);
      return;
    }
    const K = known(), boxes = vm ? (K.viewBoxes.get(+vm[1]) || new Map()) : K.allBoxes;
    const ea = fa || K.at.get(e.from) || boxes.get(e.from), eb = fb || K.at.get(e.to) || boxes.get(e.to);
    if (!ea || !eb) return;
    const nonNode = id => K.mem.has(id) || K.edge.has(id) || K.frag.has(id) || (boxes.has(id) && !K.at.has(id));
    if ((!I.at.has(e.from) && nonNode(e.from)) || isGone(ea) || !IF_ENDS.includes(ea.type) || (!I.at.has(e.to) && nonNode(e.to)) || isGone(eb) || !IF_ENDS.includes(eb.type)) {
      const qEnd = (id, x) => JSON.stringify(I.at.has(id) ? I.nm(id) : ifName({ ...x, label: x.label ?? x.title ?? x.name }));
      const kEnd = (id, x) => I.at.has(id) ? kind(id)
        : K.mem.has(id) ? (typeof x.type === 'string' && x.type !== '' ? wordOf(x.type) : 'member')
          : K.edge.has(id) ? (typeof x.type === 'string' && x.type !== '' ? wordOf(x.type) : 'line')
            : K.frag.has(id) ? (typeof x.type === 'string' && x.type !== '' ? wordOf(x.type) : 'fragment')
              : boxes.has(id) && !K.at.has(id) ? (typeof x.type === 'string' && x.type !== '' ? wordOf(x.type) : 'box')
                : wordOf(x.type);
      say('flow-ends', path, [e.id, e.from, e.to], `${e.id} runs from ${qEnd(e.from, ea)} (${kEnd(e.from, ea)}) to ${qEnd(e.to, eb)} (${kEnd(e.to, eb)}): a flow joins two classes, interfaces, components or actors`);
    } });
  // a comment link with no comment at either end, a warning, of the lines an information flow view draws (connect refuses one,
  // audit 45): as the use case and state machine views warn (audit 50)
  const nodeTypeOf = id => { const x = I.at.get(id); return x && !isGone(x) ? x.type : undefined; };
  const badLinks = [];
  for (const pair of typedLinesList) {
    const e = pair[0];
    if (IF_OBJ(e) && !isGone(e) && e.type === 'uml.CommentLink' && nodeTypeOf(e.from) !== 'uml.Comment' && nodeTypeOf(e.to) !== 'uml.Comment') {
      badLinks.push(pair);
    }
  }
  if (!badLinks.length) return out;
  const badLinkSet = new Set(badLinks.map(([e]) => e));
  const drawn = new Set(), omitViews = [];
  for (const v of views) {
    if (!IF_OBJ(v) || v.diagram !== 'uml.information-flow') continue;
    if (Array.isArray(v.edges)) {
      let hasCandidate = false;
      for (const x of v.edges) {
        const e = typeof x === 'string' ? I.Mby.get(x) : x;
        if (badLinkSet.has(e) && !ifLineRemoved(v, e)) { hasCandidate = true; break; }
      }
      if (!hasCandidate) continue;
      const liveShown = new Set(ifShown(I, v).filter(id => !isGone(I.at.get(id)) && !ifOvGone(v, id)));
      for (const e of ifLines(I, v, liveShown)) {
        if (badLinkSet.has(e) && !ifLineRemoved(v, e)) drawn.add(e);
      }
    } else {
      omitViews.push(v);
    }
  }
  if (omitViews.length) {
    const mLineSet = new Set(I.Mlines);
    const byPair = new Map(), endNodes = new Set();
    for (const [e] of badLinks) {
      if (drawn.has(e) || !mLineSet.has(e) || typeof e.id !== 'string') continue;
      const fa = I.at.get(e.from), fb = I.at.get(e.to);
      if (!fa || !fb || isGone(fa) || isGone(fb)) continue;
      endNodes.add(e.from);
      endNodes.add(e.to);
      let toMap = byPair.get(e.from);
      if (!toMap) byPair.set(e.from, toMap = new Map());
      let list = toMap.get(e.to);
      if (!list) toMap.set(e.to, list = []);
      list.push(e);
    }
    if (byPair.size) {
      const viewsByNode = new Map();
      for (const v of omitViews) {
        const live = new Set();
        for (const id of IF_ARR(v.nodeIds)) {
          if (typeof id === 'string' && endNodes.has(id) && !ifOvGone(v, id)) live.add(id);
        }
        if (!live.size) continue;
        const marks = IF_OBJ(v.diffMarks) && IF_OBJ(v.diffMarks.marks) ? v.diffMarks.marks : null;
        const rec = { live, marks };
        for (const id of live) {
          let list = viewsByNode.get(id);
          if (!list) viewsByNode.set(id, list = []);
          list.push(rec);
        }
      }
      for (const [u, toMap] of byPair) {
        const lu = viewsByNode.get(u);
        if (!lu) continue;
        for (const [w, edges] of toMap) {
          const lw = viewsByNode.get(w);
          if (!lw) continue;
          const small = lu.length <= lw.length ? lu : lw;
          const other = small === lu ? w : u;
          let rem = edges;
          for (let i = 0; i < small.length && rem.length; i++) {
            const rec = small[i];
            if (u !== w && !rec.live.has(other)) continue;
            if (!rec.marks) {
              for (const e of rem) drawn.add(e);
              rem = [];
            } else {
              const next = [];
              for (const e of rem) {
                if (ifRead(rec.marks, e.id) === 'removed') next.push(e);
                else drawn.add(e);
              }
              rem = next;
            }
          }
        }
      }
    }
  }
  out.push(...commentLinkProblems(badLinks.filter(([e]) => drawn.has(e)), nodeTypeOf, q));
  return out;
}

/* ---- describe(): the view in sentences, each element by its accessible name in the view's order, then each line ---- */
function ifDescribe(model, viewId) {
  const v = IF_ARR(model && model.views).find(x => IF_OBJ(x) && x.id === viewId); if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
  const I = ifIndex(model), ids = ifShown(I, v), lines = ifLines(I, v, new Set(ids));
  return [`${labelOr(v.title, v.id)}: an information flow diagram of ${ifPlural(ids.length, 'element')} and ${ifPlural(lines.length, 'line')}.`,
    ...ids.map(id => ifNodeName(I, I.at.get(id)) + '.'), ...lines.map(e => ifLineName(I, e) + '.')].join('\n');
}

/* ---- editing (§7.4) ---- */
// the elements a flow may convey, information items first, then classifiers, each in the model's order
const ifConveyable = I => [...I.at.values()].filter(n => IF_CONVEY.includes(n.type)).sort((a, b) => (b.type === 'uml.InformationItem') - (a.type === 'uml.InformationItem'));
// what this view alone holds (view.nodes, read as the model's: src/core/registry.js): a model flow never conveys one, which
// another view would name by its id (audit 26)
const ifOwn = (model, I, view) => { const V = IF_OBJ(view) ? view : IF_ARR(model && model.views).find(v => IF_OBJ(v) && v.id === view);
  return new Set(IF_ARR(V && V.nodes).filter(n => IF_OBJ(n) && I.at.get(n.id) === n).map(n => n.id)); };
const IF_OWN_SAY = 'lives in this view only: a flow between model elements conveys a model element';
// connect: a flow between two classifiers or actors asks which element it conveys; other ends are refused, said on the hint line
function ifConnect(model, view, from, to, at, line) {
  if (IF_OBJ(line) && line.type === 'uml.CommentLink') return commentConnect(model, view, from, to, line); // from the comment (audit 45)
  if (!IF_OBJ(line) || line.type !== 'uml.InformationFlow') return null;
  const I = ifIndex(model);
  if (![from, to].every(id => IF_ENDS.includes((I.at.get(id) || {}).type))) return { error: 'An information flow joins two classes, interfaces, components or actors' };
  const own = ifOwn(model, I, view), all = ifConveyable(I), can = own.has(from) || own.has(to) ? all : all.filter(n => !own.has(n.id));
  if (!can.length) return { error: all.length ? `${ifName(all[0])} ${IF_OWN_SAY}` : 'Add an information item for the flow to convey first' };
  const used = new Set(); usedIds(model, used);
  let k = 1; while (used.has('flow' + k)) k++;
  return { pick: can.map(ifName), then: i => [{ op: 'add', element: { id: 'flow' + k, type: 'uml.InformationFlow', from, to, props: { conveyed: [can[i].id] } }, view: view.id }] };
}
// rename (F2, a double-click on a selected flow): the flow's text as drawn, `[name:] element, element`, «flow» left out or not;
// each element by its name (an information item first), else by its id; a name may hold `:` or `,` (`Billing::Receipt`). The
// text is read with no name first, then named at each `:` in turn; the reading that keeps the flow as it is wins, else the first
// that names elements throughout. Sets conveyed (each once) and the name, each when it changed
function ifRename(model, view, id, text) {
  const V = IF_OBJ(view) ? view : IF_ARR(model && model.views).find(v => IF_OBJ(v) && v.id === view);
  const M = V ? ownNodes(model, V).model : model;
  const I = ifIndex(M), e = I.E.find(x => x.id === id); if (!e || e.type !== 'uml.InformationFlow') return null;
  // a model flow conveys a model element, unless an end is this view's own: then it is no model flow, as connect offers (audit 27)
  const mine = I.M.includes(e) ? ifOwn(M, I, V) : new Set(), own = mine.has(e.from) || mine.has(e.to) ? new Set() : mine;
  const t = String(text ?? '').replace(/^\s*«flow»\s*/, ''), can = ifConveyable(I).filter(n => !own.has(n.id)), at = new Map();
  // names, then ids, looked up in one map, each to its elements in order (what the flow conveys now first, so an unchanged
  // name keeps its element, then as before; a name two elements share, each in turn: audit 6)
  const by = [...I.conveyed(e).map(x => I.at.get(x)).filter(Boolean), ...can];
  [...by.map(n => [ifName(n).trim(), n]), ...by.map(n => [n.id, n])].forEach(([k, n]) => { const c = at.get(k) || at.set(k, []).get(k); c.includes(n) || c.push(n); });
  // index trimmed keys by their first trimmed comma-segment so multi-comma lookups only probe candidate segment counts in O(N)
  const byFirst = new Map(), firstLens = new Set();
  for (const k of at.keys()) {
    if (!k || k !== k.trim()) continue;
    const c = k.indexOf(','), segs = c < 0 ? 1 : k.split(',').length, first = (c < 0 ? k : k.slice(0, c)).trim();
    if (!first) continue;
    firstLens.add(first.length);
    let rec = byFirst.get(first);
    if (!rec) byFirst.set(first, rec = { byLen: new Map(), lens: [] });
    let chars = rec.byLen.get(segs);
    if (!chars) { rec.byLen.set(segs, chars = new Set()); rec.lens.push(segs); }
    chars.add(k.length);
  }
  for (const rec of byFirst.values()) rec.lens.sort((a, b) => b - a);
  const ws = ch => { const c = ch.charCodeAt(0); return c === 32 || (c >= 9 && c <= 13) || (c >= 160 && /\s/.test(ch)); };
  const segStart = [0], segEnd = [], colons = [], colonSeg = [];
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (ch === ',') { segEnd.push(i); segStart.push(i + 1); }
    else if (ch === ':') { colons.push(i); colonSeg.push(segStart.length - 1); }
  }
  segEnd.push(t.length);
  const N = segStart.length, ls = new Int32Array(N), rs = new Int32Array(N);
  for (let s = 0; s < N; s++) {
    const sa = segStart[s], sb = segEnd[s];
    let l = sa; while (l < sb && ws(t[l])) l++;
    let r = sb; while (r > sa && ws(t[r - 1])) r--;
    ls[s] = l - sa; rs[s] = sb - r;
  }
  const matchFrom = (startPos, segIdx) => {
    const firstEnd = segEnd[segIdx] - rs[segIdx], firstLen = firstEnd - startPos;
    if (firstLen <= 0 || !firstLens.has(firstLen)) return null;
    const first = t.slice(startPos, firstEnd), rec = byFirst.get(first);
    if (!rec) return null;
    for (const len of rec.lens) {
      const lastSeg = segIdx + len - 1;
      if (lastSeg >= N) continue;
      const endPos = segEnd[lastSeg] - rs[lastSeg], charLen = endPos - startPos;
      if (!rec.byLen.get(len).has(charLen)) continue;
      const key = len === 1 ? first : t.slice(startPos, endPos);
      const x = at.get(key);
      if (x) return [x, segIdx + len];
    }
    return null;
  };
  const nextIdx = new Int32Array(N).fill(-1), matchAt = new Array(N).fill(null);
  const sufEnd = new Uint8Array(N + 1), sufHas = new Uint8Array(N + 1);
  sufEnd[N] = 1;
  for (let s = N - 1; s >= 0; s--) {
    const startPos = segStart[s] + ls[s];
    if (startPos >= segEnd[s]) { nextIdx[s] = s + 1; sufEnd[s] = sufEnd[s + 1]; sufHas[s] = sufHas[s + 1]; }
    else {
      const m = matchFrom(startPos, s);
      if (m) { matchAt[s] = m[0]; nextIdx[s] = m[1]; sufEnd[s] = sufEnd[m[1]]; sufHas[s] = 1; }
    }
  }
  // evaluate each colon split once without re-splitting the remainder suffix
  const colonHead = new Array(colons.length).fill(null), colonOk = new Uint8Array(colons.length);
  for (let c = colons.length - 1; c >= 0; ) {
    const seg = colonSeg[c];
    let nw = segEnd[seg], prevColon = c;
    while (prevColon >= 0 && colonSeg[prevColon] === seg) prevColon--;
    for (let pos = segEnd[seg] - 1, ci = c; pos >= segStart[seg] && ci > prevColon; pos--) {
      if (pos === colons[ci]) {
        if (nw >= segEnd[seg]) { if (seg + 1 <= N && sufEnd[seg + 1] && sufHas[seg + 1]) colonOk[ci] = 1; }
        else { const m = matchFrom(nw, seg); if (m) { colonHead[ci] = m; if (sufEnd[m[1]]) colonOk[ci] = 1; } }
        ci--;
      }
      if (!ws(t[pos])) nw = pos;
    }
    c = prevColon;
  }
  const materialize = ci => {
    const out = [], seen = new Set(), cur = new Map();
    const push = x => {
      if (x.length === 1) { const id0 = x[0].id; if (!seen.has(id0)) { seen.add(id0); out.push(id0); } return; }
      let c = cur.get(x) || 0;
      while (c < x.length && seen.has(x[c].id)) c++;
      cur.set(x, c);
      const picked = c < x.length ? x[c].id : x[0].id;
      if (!seen.has(picked)) { seen.add(picked); out.push(picked); }
    };
    let s = 0;
    if (ci >= 0) { const hm = colonHead[ci]; if (hm) { push(hm[0]); s = hm[1]; } else s = colonSeg[ci] + 1; }
    while (s < N) { if (matchAt[s]) push(matchAt[s]); s = nextIdx[s]; }
    return out;
  };
  const errorAt = ci => {
    let bad = null, s = 0;
    if (ci >= 0) {
      const seg = colonSeg[ci]; let p = colons[ci] + 1;
      while (p < segEnd[seg] && ws(t[p])) p++;
      if (p < segEnd[seg]) { if (colonHead[ci]) s = colonHead[ci][1]; else bad = t.slice(p, segEnd[seg] - rs[seg]); }
      else s = seg + 1;
    }
    if (bad == null) {
      while (s < N && nextIdx[s] >= 0) s = nextIdx[s];
      if (s < N) bad = t.slice(segStart[s] + ls[s], segEnd[s] - rs[s]);
    }
    if (bad == null) return { error: 'A flow conveys one element at least' };
    const o = [...own].map(oid => I.at.get(oid)).find(n => IF_CONVEY.includes(n.type) && [ifName(n).trim(), n.id].includes(bad));
    return { error: o ? `${ifName(o)} ${IF_OWN_SAY}` : `No information item or classifier is named ${bad}` };
  };
  // the flow as it is: its name, and its elements as read or as drawn (names joined by ', ', which a name holding ', ' reads otherwise: audit 12)
  // the drawn text is its elements whatever the name typed before it (audit 13), and that reading wins
  let a = 0; while (a < t.length && ws(t[a])) a++;
  let b = t.length; while (b > a && ws(t[b - 1])) b--;
  const curLabel = String(e.label ?? ''), now = I.conveyed(e), nowJson = JSON.stringify(now), drawn = now.map(I.nm).join(', ');
  const findColonAt = pos => {
    let lo = 0, hi = colons.length - 1;
    while (lo <= hi) { const mid = (lo + hi) >> 1; if (colons[mid] === pos) return mid; if (colons[mid] < pos) lo = mid + 1; else hi = mid - 1; }
    return -1;
  };
  let drawnCi = -2;
  if (drawn === '') {
    if (a >= b) drawnCi = -1;
    else if (b > 0 && t[b - 1] === ':') drawnCi = colons.length - 1;
  } else {
    const startPos = b - drawn.length;
    if (startPos >= 0 && t.startsWith(drawn, startPos)) {
      if (a === startPos) drawnCi = -1;
      else {
        let p = startPos - 1; while (p >= 0 && ws(t[p])) p--;
        if (p >= 0 && t[p] === ':') drawnCi = findColonAt(p);
      }
    }
  }
  const ok0 = !!(sufEnd[0] && sufHas[0]);
  const sameMatch = ci => ci === drawnCi || (ci < 0 ? ok0 : !!colonOk[ci]) && JSON.stringify(materialize(ci)) === nowJson;
  if (curLabel === '' && sameMatch(-1)) return [];
  if (curLabel === curLabel.trim()) {
    let nameCi = -1;
    if (curLabel === '') { if (a < b && t[a] === ':' && colons.length && colons[0] === a) nameCi = 0; }
    else if (t.startsWith(curLabel, a)) {
      let p = a + curLabel.length; while (p < t.length && ws(t[p])) p++;
      if (p < t.length && t[p] === ':') nameCi = findColonAt(p);
    }
    if (nameCi >= 0 && sameMatch(nameCi)) return [];
  }
  let rName, rIds;
  if (drawnCi >= -1) { rName = drawnCi < 0 ? '' : t.slice(0, colons[drawnCi]).trim(); rIds = now; }
  else {
    let win = ok0 ? -1 : -2;
    if (!ok0) for (let i = 0; i < colonOk.length; i++) if (colonOk[i]) { win = i; break; }
    if (win === -2) return errorAt(colons.length ? 0 : -1);
    rName = win < 0 ? '' : t.slice(0, colons[win]).trim();
    rIds = materialize(win);
  }
  return [...(JSON.stringify(rIds) !== nowJson ? [{ op: 'set', id, path: 'props.conveyed', value: rIds }] : []),
    ...(rName !== curLabel ? [{ op: 'set', id, path: 'label', value: rName || undefined }] : [])];
}

// remove: Shift + Delete on what flows convey takes every flow left conveying nothing (conveyed-some), in the same
// transaction, said on the hint line; a flow conveying something else keeps it (apply() drops the id: refs). What the delete
// takes is apply()'s own: an owner takes what it owns, and the flows conveying only that go too (refs: empties, audit 19). Else the default
function ifRemove(model, view, ids, fromModel) {
  const views = IF_ARR(model && model.views), V = IF_OBJ(view) ? view : views.find(v => IF_OBJ(v) && v.id === view);
  const rawNodes = new Set(IF_ARR(model && model.nodes).filter(IF_OBJ).map(n => n.id));
  const rawEdges = new Set(IF_ARR(model && model.edges).filter(IF_OBJ).map(e => e.id));
  const own = new Set(), mem = new Set();
  const walkMem = x0 => {
    for (const s = [...IF_ARR(x0 && x0.members)], seen = new Set(); s.length;) {
      const m = s.pop();
      if (IF_OBJ(m) && typeof m.id === 'string' && !seen.has(m)) { seen.add(m); mem.add(m.id); IF_ARR(m.members).forEach(y => s.push(y)); }
    }
  };
  IF_ARR(model && model.nodes).forEach(walkMem);
  IF_ARR(model && model.edges).forEach(walkMem);
  if (V) [...IF_ARR(V.nodes), ...IF_ARR(V.edges)].forEach(x0 => {
    if (IF_OBJ(x0) && (rawNodes.has(x0.id) || rawEdges.has(x0.id))) return;
    for (const s = [x0], seen = new Set(); s.length;) {
      const x = s.pop();
      if (!IF_OBJ(x) || typeof x.id !== 'string' || seen.has(x)) continue;
      seen.add(x);
      own.add(x.id);
      if (x !== x0) mem.add(x.id);
      for (const m of IF_ARR(x.members)) s.push(m);
    }
  });
  const gone = new Set(IF_ARR(ids));
  const delIds = fromModel ? [...gone] : [...gone].filter(id => own.has(id)), delSet = new Set(delIds);
  if (!delIds.length) return null;
  const I = ifIndex(everyOwn(model, V).model);
  if (!I.E.some(e => e.type === 'uml.InformationFlow' && !delSet.has(e.id) && I.conveyed(e).length)) return null;
  const sim = umlDeleteCascade(model, delIds);
  if (!sim) return null;
  const flows = I.E.filter(e => e.type === 'uml.InformationFlow' && !delSet.has(e.id) && sim.now.has(e.id) && sim.at.get(e.id)?.x === e
    && !sim.now.has(e.from) && !sim.now.has(e.to) && I.at.has(e.from) && I.at.has(e.to) && I.conveyed(e).length);
  if (!flows.length) return null;
  let hides = [], hidIds = [], notices = [], edgeNotice = false;
  if (!fromModel && IF_OBJ(V)) {
    const flowSet = new Set(flows.map(e => e.id));
    if ([...gone].some(id => !own.has(id) && !flowSet.has(id) && !mem.has(id))) {
      ({ hides, hidIds, notices, edgeNotice } = umlViewHides(model, V, {
        gone,
        skip: id => own.has(id) || flowSet.has(id) || mem.has(id),
        sim,
        at: I.at,
        nameOf: id => JSON.stringify(I.nm(id)),
        edgeTypes: IF_LINES,
      }));
    }
  }
  const commands = [...hides, ...delIds.map(id => ({ op: 'delete', id })), ...flows.map(e => ({ op: 'delete', id: e.id }))];
  const more = [...(hidIds.length ? [`hid ${hidIds.map(id => JSON.stringify(I.nm(id))).join(', ')}`] : []),
    ...(edgeNotice ? ['this view shows every line between its cards: Shift + Delete deletes a line'] : []), ...notices];
  return { commands,
    say: `Deleted ${delIds.map(id => { const l = I.Eby.get(id); return l ? `the line ${I.nm(l.from)} → ${I.nm(l.to)}` : JSON.stringify(I.nm(id)); }).join(', ')} and the ${ifPlural(flows.length, 'flow')} that conveyed nothing else: ${flows.map(e => `${I.nm(e.from)} → ${I.nm(e.to)}`).join(', ')}${more.length ? `; ${more.join('; ')}` : ''}` };
}

const IF_STEREO = { key: 'stereotypes', label: 'Stereotypes', kind: 'list' };
const ifPdfIdx = umlModelMemo(model => {
  const I = ifIndex(model), Eby = new Map(), viewOwn = new Map(), anyOwn = new Map(), edgeView = new Map();
  for (const e of I.E) if (!Eby.has(e.id)) Eby.set(e.id, e);
  const views = IF_ARR(model && model.views).filter(IF_OBJ);
  const indexOwn = v => {
    let vm = viewOwn.get(v);
    if (!vm) {
      vm = new Map();
      for (const n of IF_ARR(v.nodes)) {
        if (IF_OBJ(n) && typeof n.id === 'string' && !vm.has(n.id)) vm.set(n.id, n);
      }
      viewOwn.set(v, vm);
      if (typeof v.id === 'string' && !viewOwn.has(v.id)) viewOwn.set(v.id, vm);
    }
    for (const [id, n] of vm) if (!anyOwn.has(id)) anyOwn.set(id, n);
  };
  for (const v of views) if (v.diagram === 'uml.information-flow') indexOwn(v);
  for (const v of views) {
    if (v.diagram !== 'uml.information-flow') indexOwn(v);
    for (const e of IF_ARR(v.edges)) if (IF_OBJ(e) && typeof e.id === 'string' && Eby.get(e.id) === e) edgeView.set(e, v);
  }
  const nmOf = (e, view, id) => {
    const vm = IF_OBJ(view) ? viewOwn.get(view) || viewOwn.get(view.id) : null;
    const cur = I.at.get(id);
    if (cur && cur !== (vm && vm.get(id))) return ifName(cur);
    const ov = e && edgeView.get(e), on = ov && viewOwn.get(ov)?.get(id);
    if (on) return ifName(on);
    if (cur) return ifName(cur);
    const any = anyOwn.get(id);
    return any ? ifName(any) : String(id);
  };
  return { I, Eby, nmOf };
});
const IF_MOTION = (() => {
  const clamp = v => Math.max(0, Math.min(1, Number(v) || 0));
  return {
    archetype: 'topology-pulse',
    enter(svg, _geo, opts) {
      if (!svg || typeof svg.querySelectorAll !== 'function' || (opts && (opts.still || opts.seekMode))) return [];
      const spd = Math.max(0.25, Math.min(4, Number(opts && opts.speed) || 1));
      const anims = [];
      [...svg.querySelectorAll('.node')].slice(0, 32).forEach((el, i) => {
        if (typeof el.animate !== 'function') return;
        try {
          anims.push(el.animate(
            [{ opacity: 0, transform: 'translateY(5px)' }, { opacity: 1, transform: 'translateY(0)' }],
            { duration: Math.max(1, Math.round(280 / spd)), delay: Math.round((i * 22) / spd), fill: 'backwards', easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
          ));
        } catch {}
      });
      return anims;
    },
    ambient(svg, _geo, opts) {
      if (!svg || typeof svg.querySelectorAll !== 'function' || (opts && opts.still)) return { stop() {} };
      const spd = Math.max(0.25, Math.min(4, Number(opts && opts.speed) || 1));
      const anims = [];
      [...svg.querySelectorAll('.node .n-accent')].slice(0, 24).forEach((el, i) => {
        if (typeof el.animate !== 'function') return;
        try {
          anims.push(el.animate(
            [{ opacity: 1 }, { opacity: 0.56 }, { opacity: 1 }],
            { duration: Math.max(600, Math.round(2300 / spd)), delay: (i % 6) * 160, iterations: Infinity, easing: 'ease-in-out' },
          ));
        } catch {}
      });
      return { stop() { anims.forEach(a => { try { a.cancel(); } catch {} }); } };
    },
    interact(svg, _geo, targetId, active) {
      if (!svg || typeof svg.querySelectorAll !== 'function' || targetId == null) return;
      const tid = String(targetId);
      svg.querySelectorAll('.node').forEach(el => {
        if (/** @type {SVGElement} */ (el).dataset?.id === tid) el.classList.toggle('um-wave', !!active);
      });
      svg.querySelectorAll('.edge-g').forEach(el => {
        const d = /** @type {SVGElement} */ (el).dataset;
        if (d && (d.from === tid || d.to === tid)) el.classList.toggle('um-trace-hot', !!active);
      });
    },
    scrub(svg, _geo, t) {
      if (!svg || typeof svg.querySelectorAll !== 'function') return;
      const u = clamp(t);
      const nodes = [...svg.querySelectorAll('.node')];
      if (u >= 0.999) {
        svg.querySelectorAll('.node, .edge-g').forEach(el => {
          if ('style' in el) { const st = /** @type {SVGElement} */ (el).style; st.opacity = ''; st.transform = ''; }
        });
        svg.querySelectorAll('.um-wave, .um-trace-hot').forEach(el => el.classList.remove('um-wave', 'um-trace-hot'));
        svg.querySelectorAll('.um-token-layer, .um-playhead-layer').forEach(el => { el.innerHTML = ''; if (typeof el.remove === 'function') el.remove(); });
        return;
      }
      const cut = Math.max(1, Math.ceil(u * Math.max(1, nodes.length)));
      nodes.forEach((el, idx) => {
        if ('style' in el) /** @type {SVGElement} */ (el).style.opacity = idx < cut ? '1' : '0.52';
      });
    },
  };
})();
const IF_TYPE = registerDiagramType('uml.information-flow', {
  title: 'information flow diagram',
  elements: [['Class', 'Class'], ['Interface', 'Interface'], ['Component', 'Component'], ['Actor', 'Actor'], ['InformationItem', 'Information item'], ['Comment', 'Comment']].map(([t, label]) => ({ type: 'uml.' + t, label })),
  lines: [['InformationFlow', 'Information flow'], ['CommentLink', 'Comment link']].map(([t, label]) => ({ type: 'uml.' + t, label })),
  props: { 'uml.Class': [IF_STEREO], 'uml.Interface': [IF_STEREO], 'uml.Component': [IF_STEREO], 'uml.Actor': [IF_STEREO], 'uml.InformationItem': [], 'uml.InformationFlow': [], 'uml.CommentLink': [] },
  refs: { 'uml.InformationFlow': { 'props.conveyed': 'drop empties' } }, // a deleted element leaves every flow that conveys it; a flow left conveying nothing goes too (audit 19)
  layout: ifGeo,
  member: { holds: () => false }, // nothing here draws members: the panel offers no Members rows (audit 18)
  validate: ifProblems,
  rules: IF_RULES,
  describe: ifDescribe,
  edits: { connect: ifConnect, rename: ifRename, remove: ifRemove },
  // the PDF (§9): an element's kind; an information item's or element's rows (the flows that convey it, [] when none); a flow's text, what it conveys
  word: (model, id) => { const { I } = ifPdfIdx(model), x = I.at.get(id); return x && (Object.hasOwn(IF_WORD, x.type) || !x.type) ? ifKindName(x.type) : null; }, // no type (or ""): "Element", as its name says (audits 28, 29)
  rows: (model, view, id) => { const { I, nmOf } = ifPdfIdx(model); return I.at.has(id) ? I.flowsOf(id).map(e => `${nmOf(e, view, e.from)} → ${nmOf(e, view, e.to)}`) : null; },
  text: (model, view, id) => { const { I, Eby, nmOf } = ifPdfIdx(model), e = Eby.get(id); return e && e.type === 'uml.InformationFlow' ? `${IF_HAS(e.label) ? e.label + ': ' : ''}${I.conveyed(e).map(cid => nmOf(e, view, cid)).join(', ')}` : null; },
  motion: IF_MOTION,
});

export { IF_TYPE, IF_RULES, ifGeo, ifProblems, ifDescribe, ifConnect, ifRename, ifRemove };
