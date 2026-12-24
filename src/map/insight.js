import { apply } from '../core/apply.js';
import { copyOf, isGone, nameTable, unreadable, jsonText, labelOr, usedIds } from '../core/model.js';
import { diagramOf, idTable, kindWord, untypedKind } from '../core/registry.js';
import { edgeRefIds } from './api.js';
import { mapContext } from './context.js';
import { KIND, kindOf } from './kinds.js';
import { WIRE_KINDS, andList, arrOf, citesOf, liveIn, rules, runSteps } from './validate.js';

/* ---------- paths(), reach(), describe() and otlpSpans(): a view's lines walked and put in words, with no DOM (#62, #64, #65) ----------
   A line runs from → to as the model gives it. Each result is a list of Refs a host can hand to highlight(); a line's Ref
   names one model edge (a drawn line that stands for several takes the strongest mark among them). */
// a version-2 or version-3 view's type, when it is not drawn as a map: a view with no diagram, or "map", is walked as a map, its own
// lines with their labels, steps and latency (it was walked as drawn, by model line, which lost a view's own lines' fields)
const isTypedSchema = model => !!model && (model.schemaVersion === 2 || model.schemaVersion === 3);
const viewType = (model, viewId) => { const v = isTypedSchema(model) && arrOf(model.views).find(x => x && x.id === viewId);
  return v && v.diagram != null && v.diagram !== 'map' ? diagramOf(v) : null; };
// on the diff page's model, the model after's: a card, box or line diff() drew back removed is not walked or counted (audit 57);
// gone: a map sequence view's lines with the removed ones in their places, which describe() says as removed steps (audit 55)
function lineGraph(model, viewId) {
  const ctx = mapContext(model), v = ctx.V[viewId];
  if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
  const live = liveIn(ctx, v), ids = (v.nodeIds || []).filter(i => ctx.N[i] && live.card(i));
  const M = new Map(arrOf(ctx.D.edges).filter(e => e && typeof e === 'object' && e._id != null).map(e => [e._id, e]));
  arrOf(v.edges).forEach(e => { if (e && typeof e === 'object' && e._id != null) M.set(e._id, e); });
  if (!viewType(model, viewId)) {
    const cardSet = new Set(ids), cBy = Object.create(null), boxes = new Set();
    arrOf(v.containers).forEach(c => { if (c && typeof c.id === 'string' && c.id && !Object.hasOwn(cBy, c.id) && !cardSet.has(c.id) && live.box(c)) cBy[c.id] = c; });
    arrOf(v.containers).forEach(c => { if (!c || typeof c.id !== 'string' || cBy[c.id] !== c) return;
      if (arrOf(c.nodeIds).some(id => cardSet.has(id))) for (let p = c.id, seen = new Set(); typeof p === 'string' && Object.hasOwn(cBy, p) && !seen.has(p); p = cBy[p].parent) { seen.add(p); boxes.add(p); } });
    const stops = [...ids, ...boxes], stop = id => cardSet.has(id) || boxes.has(id);
    const all = ctx.viewEdges(v).filter(e => e.from !== e.to);
    return { ctx, v, ids, boxes, stops, edges: all.filter(e => stop(e.from) && stop(e.to) && live.line(e)), gone: all };
  }
  // a typed view: its lines as drawn (a port's or container box's endpoints included)
  const g = ctx.buildGeo(viewId), out = new Set(g.nodes.filter(n => isGone(n) || !live.card(n.id)).map(n => n.id)), cardOk = id => !out.has(id) && live.card(id);
  const drawnIds = [...new Set(g.nodes.map(n => n.id).filter(cardOk))], cardSet = new Set(drawnIds);
  const boxes = new Set((g.families || []).filter(f => f && typeof f.id === 'string' && f.id && !f.id.includes('->') && !isGone(f) && live.card(f.id) && !cardSet.has(f.id)).map(f => f.id));
  const stops = [...drawnIds, ...boxes], stop = id => cardSet.has(id) || boxes.has(id);
  return { ctx, v, ids: drawnIds, boxes, stops, edges: g.edges.flatMap(d => d.from === d.to || isGone(d) || !stop(d.from) || !stop(d.to) ? [] : edgeRefIds(d).map(_id => ({ ...M.get(_id), _id, from: d.from, to: d.to })).filter(e => !isGone(e))) };
}
// the model after a diff model stands for, as a type's own describe() reads it: what diff() drew back removed left out (a card,
// a member, a line or one to what went, a view's card taken out, its own lines, boxes and fragments), every other mark kept
// (audit 58: an ER, flowchart, DFD, C4 or information flow view counted and listed them). A model with nothing removed: as it is
function afterOf(model) {
  const obj = x => x !== null && typeof x === 'object' && !Array.isArray(x), gone = new Set(), lost = new Set(); let any = false;
  // a host's member that holds its owner (audit 28) is read once, and members nested 4,000 deep (audit 35) with no recursion
  const seen = new Set(), walk = top => { for (const st = [top]; st.length;) { const x = st.pop(); if (!obj(x) || seen.has(x)) continue; seen.add(x);
    if (isGone(x)) { any = true; if (typeof x.id === 'string') gone.add(x.id); } st.push(...arrOf(x.members)); } };
  arrOf(model.nodes).forEach(walk); arrOf(model.edges).forEach(e => { if (isGone(e)) { any = true; if (obj(e) && e.id != null) lost.add(String(e.id)); } });
  arrOf(model.views).forEach(v => { if (!obj(v)) return; arrOf(v.nodes).forEach(walk);
    if (obj(v.nodeOverrides) && Object.values(v.nodeOverrides).some(isGone)) any = true;
    if ([v.edges, v.containers, v.fragments].some(l => arrOf(l).some(isGone)) || v.diffMarks != null) any = true; });
  if (!any) return model;
  // one copy per element: a member that holds its owner keeps that loop in the copy, as the model has it
  const copy = new Map(), keep = root => { if (!obj(root) || !Array.isArray(root.members)) return root; if (copy.has(root)) return copy.get(root);
    const todo = [], mk = x => { const y = { ...x }; copy.set(x, y); todo.push(x); return y; }, out = mk(root);
    while (todo.length) { const x = todo.pop(); copy.get(x).members = x.members.filter(m => !isGone(m)).map(m => !obj(m) || !Array.isArray(m.members) ? m : copy.has(m) ? copy.get(m) : mk(m)); }
    return out; };
  const live = l => (Array.isArray(l) ? l.filter(x => !isGone(x)).map(keep) : l), endsOk = e => !obj(e) || (!gone.has(e.from) && !gone.has(e.to));
  const edges = Array.isArray(model.edges) ? model.edges.filter(e => !isGone(e) && endsOk(e)) : model.edges;
  arrOf(edges).forEach(e => { if (obj(e) && e.id != null) lost.delete(String(e.id)); });
  arrOf(model.edges).forEach(e => { if (obj(e) && e.id != null && !arrOf(edges).includes(e)) lost.add(String(e.id)); });
  const model1 = new Set(arrOf(edges).filter(e => obj(e) && e.id != null).map(e => String(e.id)));
  const views = Array.isArray(model.views) ? model.views.map(v => { if (!obj(v)) return v;
    const ov = obj(v.nodeOverrides) ? v.nodeOverrides : {}, out = new Set([...gone, ...Object.keys(ov).filter(k => Object.hasOwn(ov, k) && isGone(ov[k]))]);
    const w = { ...v }; delete w.diffMarks;
    if (Array.isArray(v.nodeIds)) w.nodeIds = v.nodeIds.filter(id => !out.has(id));
    if (Array.isArray(v.nodes)) w.nodes = live(v.nodes);
    if (obj(v.nodeOverrides)) w.nodeOverrides = Object.fromEntries(Object.entries(v.nodeOverrides).filter(([k]) => !out.has(k)));
    // a model line it still lists to a card taken out of it: listed, as the model after lists it (diff() marked it removed there,
    // and named it in view.diffMarks.listed); one it stopped listing, drawn back removed alike, is not (audit 59: apply()'s hide)
    const dm = obj(v.diffMarks) ? v.diffMarks : {}, still = new Set(arrOf(dm.listed).filter(x => typeof x === 'string'));
    const back = x => obj(x) && isGone(x) && x.id != null && still.has(String(x.id)) && model1.has(String(x.id)) && (out.has(x.from) || out.has(x.to)) ? String(x.id) : x;
    if (Array.isArray(v.edges)) w.edges = v.edges.map(back).filter(x => typeof x === 'string' ? !lost.has(x) : !isGone(x) && endsOk(x) && !(obj(x) && (out.has(x.from) || out.has(x.to))));
    if (Array.isArray(v.containers)) w.containers = v.containers.filter(c => !isGone(c)).map(c => obj(c) && Array.isArray(c.nodeIds) ? { ...c, nodeIds: c.nodeIds.filter(id => !out.has(id)) } : c);
    if (Array.isArray(v.fragments)) w.fragments = live(v.fragments);
    if (v.subject != null && out.has(v.subject)) delete w.subject;
    return w; }) : model.views;
  return { ...model, nodes: Array.isArray(model.nodes) ? model.nodes.filter(n => !isGone(n)).map(keep) : model.nodes, edges, views };
}
// breadth-first walk along pre-indexed adjacency lists (back: against lines); tracks distance and seed index
const bfsWalk = (edges, back, seeds, depth = Infinity) => {
  const adj = new Map();
  for (const e of edges) {
    const a = back ? e.to : e.from, b = back ? e.from : e.to;
    let list = adj.get(a);
    if (!list) adj.set(a, list = []);
    list.push(b);
  }
  const dist = new Map(), src = new Map(), q = [];
  seeds.forEach((id, si) => { if (!dist.has(id)) { dist.set(id, 0); src.set(id, si); q.push(id); } });
  for (let qi = 0; qi < q.length; qi++) {
    const u = q[qi], d = dist.get(u);
    if (d >= depth) continue;
    const su = src.get(u), next = adj.get(u);
    if (!next) continue;
    for (let i = 0; i < next.length; i++) {
      const b = next[i];
      if (!dist.has(b)) { dist.set(b, d + 1); src.set(b, su); q.push(b); }
    }
  }
  return { dist, src };
};
const reachRefs = (stops, boxes, edges, viewId, back, seeds, depth = Infinity, dedup = false) => {
  const { dist, src } = bfsWalk(edges, back, seeds, depth);
  const by = (a, b) => a[1] - b[1] || a[2] - b[2];
  const nodes = [], seenNode = dedup ? new Set() : null;
  for (const id of stops) {
    const d = dist.get(id);
    if (d === undefined || (seenNode && (seenNode.has(id) || !seenNode.add(id)))) continue;
    nodes.push([{ type: boxes.has(id) ? 'container' : 'node', id, view: viewId, distance: d }, d, src.get(id)]);
  }
  nodes.sort(by);
  const outEdges = [], edgeAt = dedup ? new Map() : null;
  for (const e of edges) {
    const [a, b] = back ? [e.to, e.from] : [e.from, e.to], da = dist.get(a);
    if (da === undefined || !dist.has(b) || !(da < depth)) continue;
    const d = da + 1, s = src.get(a), item = [{ type: 'edge', ids: [e._id], view: viewId, distance: d }, d, s];
    if (!edgeAt) outEdges.push(item);
    else {
      const prev = edgeAt.get(e._id);
      if (!prev || d < prev[1] || (d === prev[1] && s < prev[2])) edgeAt.set(e._id, item);
    }
  }
  const eList = edgeAt ? [...edgeAt.values()] : outEdges;
  eList.sort(by);
  return [...nodes.map(x => x[0]), ...eList.map(x => x[0])];
};

/** Every card and line on a path from one card to another, following lines forward: the cards both reachable from `from`
 *  and leading to `to`, and the lines between them. [] when no path joins them. */
export function paths(model, viewId, from, to) {
  model = unreadable(model).model; // read as mapContext reads it: a host's getter that throws is no value (audit 25)
  const T = viewType(model, viewId); if (T && T.paths) return T.paths(model, viewId, from, to); // a type's own walk (a sequence's, in time)
  const { stops, boxes, edges } = lineGraph(model, viewId), stopSet = new Set(stops);
  if (!stopSet.has(from) || !stopSet.has(to)) return [];
  const F = bfsWalk(edges, false, [from]).dist, B = bfsWalk(edges, true, [to]).dist, on = id => F.has(id) && B.has(id);
  if (!F.has(to)) return [];
  return [...stops.filter(on).map(id => ({ type: boxes.has(id) ? 'container' : 'node', id, view: viewId })), ...edges.filter(e => on(e.from) && on(e.to)).map(e => ({ type: 'edge', ids: [e._id], view: viewId }))];
}

/** Everything a card's lines lead to (forward), or everything that leads to it (`backward`: for calls, who depends on it),
 *  each with its distance in lines; `depth` stops the walk that many lines out. The card itself is first, at 0. */
export function reach(model, viewId, from, options = {}) {
  model = unreadable(model).model; // as paths() (audit 25)
  const { stops, boxes, edges } = lineGraph(model, viewId), back = !!options.backward, depth = options.depth ?? Infinity;
  if (!stops.includes(from)) return [];
  return reachRefs(stops, boxes, edges, viewId, back, [from], depth);
}

// describe()'s sentences are one per line: a line break in a label, a title or any text but an id is a space there, as
// mmOne says a topic (audit 22). A text that is an id stays as it is, so every reference still names what it names
const LINE_BREAK = /\s*[\r\n\u2028\u2029]\s*/g;
function oneLine(model) {
  let text; try { text = JSON.stringify(model); } catch { return model; } // a model JSON cannot write (a cycle): as it is
  if (typeof text !== 'string' || !/\\[nr]|[\u2028\u2029]/.test(text)) return model;
  const ids = new Set(); JSON.parse(text, (k, x) => { if (k === 'id' && typeof x === 'string') ids.add(x); return x; });
  return JSON.parse(text, (k, x) => (typeof x === 'string' && !ids.has(x) ? x.replace(LINE_BREAK, ' ') : x));
}

/** A view in plain sentences: its cards and their kinds, its boxes, what each card's lines do (in run order on a sequence
 *  view), and the cards with no line. The same model gives the same words: a text alternative, docs, or an AI's context. */
export function describe(model, viewId) {
  model = oneLine(unreadable(model).model); // as paths(): its view read once a host's getter is no value (audit 25)
  // a type's own words (1.9), read as mapContext reads them (audit 19), then the sources of what it draws, as a map view's
  const T = viewType(model, viewId); if (T && T.describe) { const after = afterOf(model), text = T.describe(after, viewId), src = typedSources(after, viewId); return src ? `${text}\n${src}` : text; }
  const { ctx, v, ids, edges, gone } = lineGraph(model, viewId), boxes = (v.containers || []).filter(c => c && c.id && !isGone(c));
  const name = id => ctx.N[id] ? ctx.nodeIn(id, viewId).label || id : (boxes.find(c => c.id === id) || {}).label || id;
  const list = xs => xs.length < 3 ? xs.join(' and ') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1];
  const count = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  // a line's kind as its colour says it: the one it names, else a hook's line guards and a board's is state (no guesses from words)
  const kind = e => WIRE_KINDS.includes(e.kind) ? e.kind : (ctx.N[e.from] || {}).kind === 'hook' ? 'guard' : [e.from, e.to].some(i => (ctx.N[i] || {}).kind === 'board') ? 'state' : 'calls';
  const VERB = { calls: 'calls', feeds: 'feeds', triggers: 'triggers', state: 'reads or writes', guard: 'guards' };
  const what = (e, n = 1) => { const t = [e.label && `"${e.label}"`, e.sublabel, v.render !== 'sequence' && e.step != null && `step ${e.step}`, n > 1 && `${n} lines`].filter(Boolean); return t.length ? ` (${t.join(', ')})` : ''; };
  // each card at the far end named once, with how many lines say the same (audit 28: "A calls B and B", as diff() said in audit 27)
  const far = es => { const by = new Map(); es.forEach(e => { const k = e.to + '\0' + what(e), g = by.get(k); if (g) g.n++; else by.set(k, { e, n: 1 }); }); return [...by.values()].map(g => name(g.e.to) + what(g.e, g.n)); };
  const out = [`${labelOr(v.title, v.id)}: ${count(ids.length, 'card')} and ${count(edges.length, 'line')}.`];
  if (ids.length) out.push(`Cards: ${ids.map(id => `${name(id)} (${KIND[kindOf(ctx.nodeIn(id, viewId).kind, true)][1]})`).join(', ')}.`);
  boxes.forEach(c => { const ins = (c.nodeIds || []).filter(i => ids.includes(i)); if (ins.length) out.push(`${name(c.id)} holds ${list(ins.map(name))}.`); });
  if (v.render === 'sequence') { const steps = gone || edges, k = runSteps(steps); steps.forEach((e, i) => out.push(`${k[i] == null ? 'Removed step' : 'Step ' + k[i]}: ${name(e.from)} ${VERB[kind(e)]} ${name(e.to)}${what(e)}.`)); } // audit 55
  else { const outOf = new Map(); edges.forEach(e => { if (!outOf.has(e.from)) outOf.set(e.from, []); outOf.get(e.from).push(e); }); // grouped once: O(V + E)
    [...ids, ...boxes.map(c => c.id)].forEach(id => { const outs = outOf.get(id) || []; if (!outs.length) return;
    out.push(`${name(id)} ${[...new Set(outs.map(kind))].map(k => `${VERB[k]} ${list(far(outs.filter(e => kind(e) === k)))}`).join('; ')}.`); }); }
  const linked = new Set(edges.flatMap(e => [e.from, e.to]));
  const alone = ids.filter(id => !linked.has(id));
  if (alone.length) out.push(`Not connected here: ${list(alone.map(name))}.`);
  // the code evidence of its cards and lines (a source path, path:12-20), so a reader or an AI can check them against the code
  const src = sourcesLine(ids.map(id => [name(id), ctx.nodeIn(id, viewId)]), edges.map(e => [`${name(e.from)} to ${name(e.to)}`, e]));
  if (src) out.push(src);
  return out.join('\n');
}
// describe()'s last sentence: each card, then each line, that cites code, with its citations as text (src/a.js:12-20); none: ''
function sourcesLine(cards, lines) {
  const ev = [...cards, ...lines].map(([what, x]) => [what, citesOf(x).map(c => c.text).join(', ')]).filter(([, c]) => c);
  return ev.length ? `Sources: ${ev.map(([w, c]) => `${w} at ${c}`).join('; ')}.` : '';
}
// a typed view's sources: of the cards and lines its type draws, picked as the PDF's Sources table picks them (page/print.js
// tablesOf: a card its type draws as a box, a frame or a band, read with the view's nodeOverrides; a line of the model or
// the view's own, one drawn to an end's owner between the owners). The view is laid out only when it may hold a citation
// A cited line anywhere in the model is one it may hold: which lines a view draws is its type's to say (a line to what a
// card holds is drawn to the card, and a parametric view finds a block's constraints by their names), so no rule here
// tells a far line from a near one. One that read the ids the nodes name of one another left four of the examples' 300
// typed views without their sources
function typedSources(model, viewId) {
  const has = x => !!x && typeof x === 'object' && x.source != null, v0 = arrOf(model.views).find(x => x && x.id === viewId) || {}, listed = new Set(arrOf(v0.nodeIds));
  const ov = v0.nodeOverrides && typeof v0.nodeOverrides === 'object' ? Object.values(v0.nodeOverrides) : [];
  if (![arrOf(model.nodes).filter(n => n && listed.has(n.id)), arrOf(model.edges), arrOf(v0.nodes), arrOf(v0.edges), ov].some(xs => xs.some(has))) return '';
  const ctx = mapContext(model), v = ctx.V[viewId], g = ctx.buildGeo(viewId), at = idTable(Object.fromEntries(g.nodes.map(n => [n.id, n])));
  const framed = new Map(); [...arrOf(g.families), ...arrOf(g.bands)].forEach(f => { if (f && f.id != null && !framed.has(f.id)) framed.set(f.id, f); });
  const drawn = new Set(g.edges.flatMap(edgeRefIds)), ids = [...new Set(arrOf(v.nodeIds).filter(i => ctx.N[i] && (at[i] || framed.has(i))))];
  const es = ctx.viewEdges(v).filter(e => drawn.has(e._id) || at[e._id]), have = new Set(es.map(e => e._id));
  const M = new Map(arrOf(ctx.D.edges).filter(e => e && typeof e === 'object' && e._id != null).map(e => [e._id, e]));
  arrOf(v.edges).forEach(e => { if (e && typeof e === 'object' && e._id != null) M.set(e._id, e); });
  g.edges.forEach(d => edgeRefIds(d).forEach(id => { const e = M.get(id); if (e && !have.has(id)) { have.add(id); es.push({ ...e, from: d.from, to: d.to }); } }));
  const text = x => (typeof x === 'string' && x ? x.replace(LINE_BREAK, ' ') : ''), shown = id => text((at[id] || {}).label) || text((framed.get(id) || {}).label);
  // (a card drawn with no name is named by its kind, "Choice", as the sentences above and the PDF's table name it: its id
  // is in none of them, and a reader could not tell which element is cited)
  const T = diagramOf(v) || {}, word = id => { const t = ctx.nodeIn(id, viewId).type; return T.word?.(ctx.D, id, v) ?? (t ? kindWord(t) : untypedKind(T) ?? ''); };
  const name = id => (ctx.N[id] && text(ctx.nodeIn(id, viewId).label)) || shown(id) || (ctx.N[id] && at[id] && text(word(id))) || id;
  return sourcesLine(ids.map(id => [name(id), ctx.nodeIn(id, viewId)]), es.map(e => [`${name(e.from)} to ${name(e.to)}`, e]));
}

/** The spans of an OpenTelemetry trace exported as OTLP JSON, as replay() takes them: { id, parent, service, name, start,
 *  end }, times in milliseconds. */
export function otlpSpans(data) {
  const objs = x => Array.isArray(x) ? x.filter(y => y && typeof y === 'object') : []; // a malformed export: what is no list or object is skipped
  data = unreadable(data).model; // no value String() or Number() throws on (audit 20)
  const prim = x => x == null || typeof x === 'object' ? null : x; // text or a number; anything else no service
  const out = [], attr = (list, k) => { const v = (objs(list).find(a => a.key === k) || {}).value; return v && typeof v === 'object' ? prim(v.stringValue) ?? prim(v.intValue) : null; };
  objs(data && data.resourceSpans).forEach(rs => { const service = attr(rs.resource && rs.resource.attributes, 'service.name');
    objs(rs.scopeSpans || rs.instrumentationLibrarySpans).forEach(ss => objs(ss.spans).forEach(s => out.push({ id: s.spanId, parent: s.parentSpanId || null,
      service, name: typeof s.name === 'string' ? s.name : null, start: Number(s.startTimeUnixNano) / 1e6, end: Number(s.endTimeUnixNano) / 1e6 }))); });
  return out;
}
// a service's card (#65, #96): the card `match` names, else the card with that id, else the one with that label (any case)
// match is a table by name (a service may be named toString), read for text or a number; a service is text or a number
// too, anything else no service (audit 21)
const cardMatcher = (cards, match) => { const m = nameTable(match), ids = new Set(cards.map(n => String(n.id))), low = x => String(x ?? '').trim().toLowerCase();
  return s => typeof s !== 'string' && typeof s !== 'number' ? null : m.has(String(s)) ? (ids.has(m.get(String(s))) ? m.get(String(s)) : null)
    : ids.has(String(s)) ? String(s) : (n => n ? String(n.id) : null)(cards.find(n => low(n.label) === low(s))); };
// a duration in words, as replay() labels a line and a trace's view says a step's: "37 ms", "1.2 s"
const msText = x => x >= 1000 ? `${+(x / 1000).toFixed(x >= 1e4 ? 0 : 1)} s` : `${x >= 10 ? Math.round(x) : +x.toFixed(1)} ms`;

// the steps critical() takes on a view whose lines loop before it settles for an approximate path (about a second at most)
const CRITICAL_STEPS = 2e6;
/** The path along a view's lines with the highest total of `by` (#95): `latency` (ms, the default) or `cost`, summed over
 *  its lines (a line without one counts 0). It starts at `from` and ends at `to`, either left out for any card, and never
 *  comes back to a card. { refs, total }: its cards in order, then its lines, as Refs for highlight(); no refs and 0 when
 *  no line leads from `from` (to `to`). Where the lines loop and the ways between cards are too many to try in about a
 *  second, `approximate: true` marks the best path found. */
export function critical(model, viewId, options = {}) {
  model = unreadable(model).model; // as paths() (audit 25)
  const { stops, boxes, edges } = lineGraph(model, viewId), by = options.by === 'cost' ? 'cost' : 'latency', { from, to } = options, none = { refs: [], total: 0 };
  if ((from != null && !stops.includes(from)) || (to != null && !stops.includes(to))) return none;
  const w = e => typeof e[by] === 'number' && e[by] > 0 ? e[by] : 0, outs = new Map(), at = new Set(stops);
  edges.forEach(e => { if (!outs.has(e.from)) outs.set(e.from, []); outs.get(e.from).push(e); });
  // a path ends at `to` and never goes on from it, and never comes back to the card it starts at: no path starts at `to`
  const starts = (from != null ? [from] : stops).filter(id => id !== to), next = u => u === to ? [] : outs.get(u) || [];
  // audit bh1: every path, depth first, was exponential on a ladder of cards (80 cards ran for days, the page's button froze
  // its tab). Where the lines from the start never loop back, a longest-path pass in topological order finds the same path
  // in linear time: the first one depth first meets with the highest total, ending as soon as going on adds nothing
  const longest = keep => { const seen = new Set(starts), into = new Map(), order = [];
    for (const q = [...starts]; q.length;) { const u = q.pop(); next(u).filter(keep).forEach(e => { into.set(e.to, (into.get(e.to) || 0) + 1); if (!seen.has(e.to)) { seen.add(e.to); q.push(e.to); } }); }
    for (const q = [...seen].filter(u => !into.get(u)); q.length;) { const u = q.pop(); order.push(u); next(u).filter(keep).forEach(e => { into.set(e.to, into.get(e.to) - 1); if (!into.get(e.to)) q.push(e.to); }); }
    if (order.length < seen.size) return null; // a loop: no topological order
    const f = new Map(), via = e => w(e) + f.get(e.to); // f: the most a path can still add from a card it reached
    order.reverse().forEach(u => { let v = u === to || (to == null && at.has(u)) ? 0 : -Infinity; next(u).filter(keep).forEach(e => { if (via(e) > v) v = via(e); }); f.set(u, v); });
    let s = null, top = -Infinity; starts.forEach(id => { next(id).filter(keep).forEach(e => { if (via(e) > top) { top = via(e); s = id; } }); });
    if (s == null) return { best: null };
    const lines = []; let total = 0;
    for (let u = s, need = top; ;) { const e = next(u).filter(keep).find(x => via(x) === need); lines.push(e); total += w(e); u = e.to; need = f.get(u);
      if (u === to || (to == null && at.has(u) && need === 0)) break; }
    return { best: { total, lines } }; };
  /** @type {{ total: number, lines: any[] } | null} */
  let best = null, cut = false, dag = longest(() => true);
  if (dag) best = dag.best;
  else { // lines that loop: every path, depth first, on a stack of frames, not by recursion (a chain of thousands of cards
    // overflowed the call stack, audit 36), up to a budget of steps; past it, the better of the best path met so far and
    // the longest one with the lines that loop back left out, marked approximate
    const path = [], on = new Set(); let steps = 0;
    const walk = start => { const st = [{ u: start, sum: 0, i: 0 }]; on.add(start);
      while (st.length) { const f = st[st.length - 1], out = next(f.u);
        if (f.i >= out.length) { on.delete(f.u); st.pop(); if (st.length) path.pop(); continue; } // back to the card before, off the line that led here
        if (++steps > CRITICAL_STEPS) { cut = true; return; }
        const e = out[f.i++]; if (on.has(e.to)) continue;
        const s = f.sum + w(e); path.push(e);
        if ((to == null ? at.has(e.to) : e.to === to) && (!best || s > best.total)) best = { total: s, lines: [...path] };
        if (e.to !== to) { on.add(e.to); st.push({ u: e.to, sum: s, i: 0 }); } else path.pop(); } };
    for (const id of starts) { walk(id); if (cut) break; }
    if (cut) { // the lines that loop back, as a depth-first walk from the starts in order meets them
      const back = new Set(), state = new Map();
      starts.forEach(r => { if (state.has(r)) return; state.set(r, 1);
        for (const st = [{ u: r, i: 0 }]; st.length;) { const f = st[st.length - 1], out = next(f.u);
          if (f.i >= out.length) { state.set(f.u, 2); st.pop(); continue; }
          const e = out[f.i++], k = state.get(e.to);
          if (k === 1) back.add(e); else if (!k) { state.set(e.to, 1); st.push({ u: e.to, i: 0 }); } } });
      const alt = (longest(e => !back.has(e)) || {}).best;
      if (alt && (!best || alt.total > best.total)) best = alt; }
  }
  if (!best) return cut ? { ...none, approximate: true } : none;
  const cards = [best.lines[0].from, ...best.lines.map(e => e.to)].filter(id => at.has(id));
  return { refs: [...cards.map(id => ({ type: boxes.has(id) ? 'container' : 'node', id, view: viewId })), ...best.lines.map(e => ({ type: 'edge', ids: [e._id], view: viewId }))],
    total: +best.total.toPrecision(12), ...(cut ? { approximate: true } : {}) };
}

/** What taking cards out would cost (#95), with the model left as it is: `unreachable`, what loses its way to them in the
 *  view (backward, as reach() finds it: for calls, what depends on them), each with its distance in lines from the nearest,
 *  the cards themselves at 0. No rule breaks: rules only forbid lines and cycles, which taking cards out never adds. */
export function whatIf(model, viewId, options = {}) {
  const cleanOpt = unreadable(options).model;
  const rem = cleanOpt && typeof cleanOpt === 'object' && !Array.isArray(cleanOpt) ? cleanOpt.remove : undefined;
  const gone = new Set((Array.isArray(rem) ? rem : rem != null ? [rem] : []).map(String));
  if (!gone.size) return { unreachable: [] };
  model = unreadable(model).model; // as paths() (audit 25)
  const { stops, boxes, edges } = lineGraph(model, viewId), stopSet = new Set(stops);
  const seeds = [...gone].filter(id => stopSet.has(id));
  return { unreachable: seeds.length ? reachRefs(stops, boxes, edges, viewId, true, seeds, Infinity, true) : [] };
}

/** A trace kept as a numbered view (#96): `model` with a sequence view (`render: "sequence"`) made from `spans` (as
 *  otlpSpans() reads them). Each call from one card to another (a span and its parent's) is a step, in time order, its
 *  line labelled with the span's name and its duration under it. A span's service is a card as replay() matches it:
 *  through `match`, else by id, else by label (any case); a span with no card, or whose caller has none, is no step, and
 *  the view's caption names the services with no card. The view (`view`, default "trace"; `title`) takes the place of one
 *  with its id, else comes last, under the view that shows the most of its cards. The model passed in is not changed. */
export function sequenceFromTrace(model, spans, options = {}) {
  // read as mapContext reads a model (audit 20); the match table by name, where a service may be named toString (audit 21)
  let match; try { match = options && options.match; } catch {}
  const sp = unreadable(spans);
  spans = sp.thrown.has('') || sp.mute.has('') || sp.model == null ? [] : Array.isArray(sp.model) ? sp.model : [sp.model];
  [model, options] = [model, options && typeof options === 'object' && !Array.isArray(options) ? options : {}].map(x => unreadable(x).model);
  if (!options || typeof options !== 'object') options = {};
  const out = copyOf(model || {}), id = String(options.view ?? 'trace'), views = arrOf(out.views);
  const cards = [...arrOf(out.nodes), ...views.flatMap(v => arrOf(v && v.nodes))].filter(n => n && n.id != null);
  const list = [].concat(spans || []).filter(s => s && Number.isFinite(+s.start) && Number.isFinite(+s.end));
  const span = new Map(list.map(s => [String(s.id), s])), cardOf = cardMatcher(cards, match), hops = [], lost = new Set();
  list.forEach(s => { const to = cardOf(s.service); if (!to) { if (typeof s.service === 'string' || typeof s.service === 'number') lost.add(String(s.service)); return; }
    const p = s.parent != null ? span.get(String(s.parent)) : null, from = p && cardOf(p.service);
    if (from && from !== to) hops.push([from, to, s]); }); // a root span, a caller with no card, or work inside one card: no step
  hops.sort((a, b) => +a[2].start - +b[2].start); // stable: calls that start together keep the trace's order
  const nodeIds = [...new Set(hops.flatMap(([a, b]) => [a, b]))], n = hops.length, took = s => msText(+s.end - +s.start);
  // each line "<view>-<n>", unless the model holds that id (a line, a card, a view): then "<view>-<n>-2" and on, the first free;
  // the lines of the view it replaces go with it (audit 41: a model with a line "trace-1" came back failing validate())
  const used = usedIds({ ...out, views: views.filter(v => !(v && String(v.id) === id)) }), free = b => { let k = b; for (let j = 2; used.has(k); j++) k = `${b}-${j}`; used.add(k); return k; };
  const edges = hops.map(([from, to, s], i) => ({ id: free(`${id}-${i + 1}`), from, to, ...(s.name ? { label: String(s.name), sublabel: took(s) } : { label: took(s) }) }));
  // never under itself: the view it replaces and every view below that one are no home (a parent cycle), walked with a list
  const kids = new Map(), below = new Set([id]), todo = [id];
  views.forEach(v => { if (v && v.parent != null) { const p = String(v.parent); if (!kids.has(p)) kids.set(p, []); kids.get(p).push(String(v.id)); } });
  while (todo.length) (kids.get(todo.pop()) || []).forEach(c => { if (!below.has(c)) { below.add(c); todo.push(c); } });
  const home = views.reduce((a, v) => { const k = v && !below.has(String(v.id)) ? nodeIds.filter(x => arrOf(v.nodeIds).includes(x)).length : 0; return k > a[1] ? [v.id, k] : a; }, [null, 0])[0];
  const view = { id, ...(home != null ? { parent: home } : {}), title: options.title || id,
    caption: `From a trace: ${n} call${n === 1 ? '' : 's'} between cards, in time order, each with its duration.${lost.size ? ` No card for ${andList([...lost])}.` : ''}`,
    render: 'sequence', lanes: false, nodeIds, edges };
  const at = views.findIndex(v => v && v.id === id);
  out.views = at < 0 ? [...views, view] : views.map((v, k) => k === at ? view : v);
  return out;
}

/* ---------- Architecture Diagnosis Engine & Auto-Split (#Pillar 3) ---------- */
const clamp100 = x => Math.max(0, Math.min(100, Math.round(x)));
const cmpStr = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const mdCell = s => String(s ?? '').replace(/[\r\n]+/g, ' ').replace(/\|/g, '\\|').trim();
const isFrontendLike = (node, label) => {
  const k = kindOf(node && node.kind, false), t = String((node && node.type) || '');
  if (k === 'frontend' || k === 'external') return true;
  if (/Person|Actor|Browser|Client|External|User|Mobile/i.test(t)) return true;
  return !node?.kind && !node?.type && /\b(client|browser|frontend|external|public|user|mobile)\b/i.test(label);
};
const isDatabaseLike = (node, label) => {
  const k = kindOf(node && node.kind, false), t = String((node && node.type) || '');
  if (k === 'database') return true;
  if (/Database|DataStore|Schema|Table|Repository|Bucket|Warehouse/i.test(t)) return true;
  return !node?.kind && !node?.type && /\b(db|database|postgres|mysql|sqlite|mongo|redis|warehouse|datastore)\b/i.test(label);
};
const isSecurityLike = (node, label) => {
  const k = kindOf(node && node.kind, false), t = String((node && node.type) || '');
  if (k === 'security') return true;
  if (/Auth|Security|Guard|Policy|Firewall|Gateway|Iam|Waf/i.test(t)) return true;
  return /\b(auth|oauth|oidc|jwt|iam|waf|firewall|guard|security|rbac|gateway)\b/i.test(label);
};

function diagnosisGraph(model, viewId) {
  const clean = unreadable(model).model;
  const ctx0 = mapContext(clean);
  const vid = viewId ?? ctx0.rootId ?? (ctx0.views[0] && ctx0.views[0].id) ?? null;
  if (vid == null) return { clean, ctx: ctx0, v: null, vid: null, vertices: [], edges: [], labelOf: () => '', nodeOf: () => ({}) };
  if (viewId != null && !ctx0.V[vid]) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
  const { ctx, v, ids, boxes, edges } = lineGraph(clean, vid);
  const edgeStops = new Set();
  edges.forEach(e => { edgeStops.add(e.from); edgeStops.add(e.to); });
  const vertices = [...ids, ...[...boxes].filter(b => edgeStops.has(b))];
  const boxMap = new Map(arrOf(v.containers).filter(c => c && typeof c.id === 'string').map(c => [c.id, c]));
  const nodeOf = id => (ctx.N[id] ? ctx.nodeIn(id, vid) : boxMap.get(id) || {});
  const labelOf = id => String(labelOr(nodeOf(id).label, id));
  return { clean, ctx, v, vid, vertices, edges, labelOf, nodeOf };
}

function tarjanSpofs(vertices, edges, labelOf) {
  const n = vertices.length;
  if (n < 3) return [];
  const idxOf = new Map(vertices.map((id, i) => [id, i]));
  /** @type {number[][]} */
  const adj = Array.from({ length: n }, () => []);
  const seenEdge = new Set();
  for (const e of edges) {
    const u = idxOf.get(e.from), v = idxOf.get(e.to);
    if (u == null || v == null || u === v) continue;
    const key = u < v ? `${u}\0${v}` : `${v}\0${u}`;
    if (seenEdge.has(key)) continue;
    seenEdge.add(key);
    adj[u].push(v);
    adj[v].push(u);
  }
  const disc = new Int32Array(n).fill(-1);
  const low = new Int32Array(n);
  const parent = new Int32Array(n).fill(-1);
  const ap = new Uint8Array(n);
  const bridges = new Int32Array(n);
  const splits = new Int32Array(n);
  let time = 0;
  /** @type {number[]} */
  const stkU = [], stkI = [];
  for (let root = 0; root < n; root++) {
    if (disc[root] !== -1) continue;
    disc[root] = low[root] = time++;
    let rootChildren = 0;
    stkU.push(root); stkI.push(0);
    while (stkU.length > 0) {
      const top = stkU.length - 1, u = stkU[top], i = stkI[top], nbrs = adj[u];
      if (i < nbrs.length) {
        const v = nbrs[i];
        stkI[top] = i + 1;
        if (disc[v] === -1) {
          parent[v] = u;
          if (u === root) rootChildren++;
          disc[v] = low[v] = time++;
          stkU.push(v); stkI.push(0);
        } else if (v !== parent[u] && disc[v] < low[u]) {
          low[u] = disc[v];
        }
      } else {
        stkU.pop(); stkI.pop();
        const p = parent[u];
        if (p !== -1) {
          if (low[u] < low[p]) low[p] = low[u];
          if (p !== root && low[u] >= disc[p]) { ap[p] = 1; splits[p]++; }
          if (low[u] > disc[p]) { bridges[p]++; bridges[u]++; }
        }
      }
    }
    if (rootChildren >= 2) { ap[root] = 1; splits[root] = rootChildren; }
  }
  /** @type {{ id: string, label: string, severity: 'high' | 'medium', bridgesCount: number }[]} */
  const out = [];
  for (let u = 0; u < n; u++) {
    if (!ap[u]) continue;
    const bc = bridges[u];
    const severity = bc >= 2 || (splits[u] >= 2 && adj[u].length >= 4) ? 'high' : 'medium';
    const id = vertices[u];
    out.push({ id, label: labelOf(id), severity, bridgesCount: bc });
  }
  out.sort((a, b) => (b.severity === 'high' ? 1 : 0) - (a.severity === 'high' ? 1 : 0) || b.bridgesCount - a.bridgesCount || cmpStr(a.id, b.id));
  return out;
}

function tarjanCycles(vertices, edges, labelOf) {
  const n = vertices.length;
  if (n < 2) return [];
  const idxOf = new Map(vertices.map((id, i) => [id, i]));
  /** @type {number[][]} */
  const outAdj = Array.from({ length: n }, () => []);
  const seen = new Set();
  for (const e of edges) {
    const u = idxOf.get(e.from), v = idxOf.get(e.to);
    if (u == null || v == null || u === v) continue;
    const key = `${u}\0${v}`;
    if (seen.has(key)) continue;
    seen.add(key);
    outAdj[u].push(v);
  }
  const disc = new Int32Array(n).fill(-1);
  const low = new Int32Array(n);
  const onStack = new Uint8Array(n);
  /** @type {number[]} */
  const sccStack = [], dfsU = [], dfsI = [];
  /** @type {{ ids: string[], labels: string[] }[]} */
  const cycles = [];
  let time = 0;
  for (let start = 0; start < n; start++) {
    if (disc[start] !== -1) continue;
    disc[start] = low[start] = time++;
    sccStack.push(start); onStack[start] = 1;
    dfsU.push(start); dfsI.push(0);
    while (dfsU.length > 0) {
      const top = dfsU.length - 1, u = dfsU[top], i = dfsI[top], nbrs = outAdj[u];
      if (i < nbrs.length) {
        const v = nbrs[i];
        dfsI[top] = i + 1;
        if (disc[v] === -1) {
          disc[v] = low[v] = time++;
          sccStack.push(v); onStack[v] = 1;
          dfsU.push(v); dfsI.push(0);
        } else if (onStack[v] && disc[v] < low[u]) {
          low[u] = disc[v];
        }
      } else {
        dfsU.pop(); dfsI.pop();
        if (dfsU.length > 0) {
          const p = dfsU[dfsU.length - 1];
          if (low[u] < low[p]) low[p] = low[u];
        }
        if (low[u] === disc[u]) {
          /** @type {number[]} */
          const comp = [];
          for (;;) {
            const w = /** @type {number} */ (sccStack.pop());
            onStack[w] = 0;
            comp.push(w);
            if (w === u) break;
          }
          if (comp.length >= 2) {
            const ids = comp.map(k => vertices[k]).sort(cmpStr);
            cycles.push({ ids, labels: ids.map(labelOf) });
          }
        }
      }
    }
  }
  cycles.sort((a, b) => b.ids.length - a.ids.length || cmpStr(a.ids[0], b.ids[0]));
  return cycles;
}

function computeHotspots(vertices, edges, labelOf, limit = 20) {
  const fanIn = new Map(vertices.map(id => [id, 0]));
  const fanOut = new Map(vertices.map(id => [id, 0]));
  for (const e of edges) {
    if (fanOut.has(e.from) && fanIn.has(e.to)) {
      fanOut.set(e.from, (fanOut.get(e.from) || 0) + 1);
      fanIn.set(e.to, (fanIn.get(e.to) || 0) + 1);
    }
  }
  const list = [];
  for (const id of vertices) {
    const fi = fanIn.get(id) || 0, fo = fanOut.get(id) || 0, deg = fi + fo;
    if (deg > 0) list.push({ id, label: labelOf(id), fanIn: fi, fanOut: fo, degree: deg });
  }
  list.sort((a, b) => b.degree - a.degree || b.fanIn - a.fanIn || cmpStr(a.id, b.id));
  return list.slice(0, Math.max(0, limit));
}

function computeBlastRadius(vertices, edges, direction = 'backward') {
  const n = vertices.length;
  /** @type {Record<string, { direct: number, transitive: number, pct: number }>} */
  const out = {};
  if (n === 0) return out;
  const idxOf = new Map(vertices.map((id, i) => [id, i]));
  /** @type {number[][]} */
  const adj = Array.from({ length: n }, () => []);
  const seen = new Set();
  const addLink = (a, b) => {
    const key = `${a}\0${b}`;
    if (!seen.has(key)) { seen.add(key); adj[a].push(b); }
  };
  for (const e of edges) {
    const u = idxOf.get(e.from), v = idxOf.get(e.to);
    if (u == null || v == null || u === v) continue;
    if (direction === 'forward') addLink(u, v);
    else if (direction === 'both') { addLink(u, v); addLink(v, u); }
    else addLink(v, u); // backward: dependents affected when node fails
  }
  const dist = new Int32Array(n);
  const queue = new Int32Array(n);
  const denom = Math.max(1, n - 1);
  for (let s = 0; s < n; s++) {
    dist.fill(-1);
    dist[s] = 0;
    let head = 0, tail = 0;
    queue[tail++] = s;
    let direct = 0, transitive = 0;
    while (head < tail) {
      const u = queue[head++], d = dist[u], nbrs = adj[u];
      for (let i = 0; i < nbrs.length; i++) {
        const v = nbrs[i];
        if (dist[v] !== -1) continue;
        dist[v] = d + 1;
        if (d + 1 === 1) direct++;
        transitive++;
        queue[tail++] = v;
      }
    }
    const pct = n > 1 ? Math.round((transitive / denom) * 100) : 0;
    out[vertices[s]] = { direct, transitive, pct };
  }
  return out;
}

/** Run an architectural diagnosis on a view: SPOFs (Tarjan articulation points/bridges), circular dependencies (Tarjan SCC),
 *  fan-in/fan-out hotspots, BFS blast radius, Well-Architected score & pillars, actionable findings, canvas overlay spec,
 *  and a PR-ready Markdown report. */
function diagnose(model, viewId, options = {}) {
  if (viewId && typeof viewId === 'object') { options = viewId; viewId = undefined; }
  const opt = unreadable(options && typeof options === 'object' && !Array.isArray(options) ? options : {}).model || {};
  const { clean, v, vid, vertices, edges, labelOf, nodeOf } = diagnosisGraph(model, viewId);
  if (!v || vid == null) {
    const emptyMd = '### Architecture Diagnosis\n\n_No view available to diagnose._\n';
    return { viewId: null, score: 100, pillars: { reliability: 100, coupling: 100, security: 100, clarity: 100 },
      spofs: [], cycles: [], hotspots: [], blastRadius: {}, findings: [], overlay: { layer: 'diagnosis', highlights: {} }, markdown: emptyMd };
  }
  const spofs = tarjanSpofs(vertices, edges, labelOf);
  const cycles = tarjanCycles(vertices, edges, labelOf);
  const hotspots = computeHotspots(vertices, edges, labelOf, opt.maxHotspots ?? 20);
  const blastRadius = computeBlastRadius(vertices, edges, opt.blastDirection || 'backward');

  const avgDegree = vertices.length ? (edges.length * 2) / vertices.length : 0;
  const hotspotThreshold = opt.hotspotThreshold ?? Math.max(4, Math.ceil(avgDegree * 2));
  const flaggedHotspots = hotspots.filter(h => h.degree >= hotspotThreshold);

  /** @type {{ id: string, rule: string, level: 'error' | 'warning' | 'info', message: string, ids: string[] }[]} */
  const findings = [];
  /** @type {Record<string, { tone: string, badge: string }>} */
  const highlights = {};
  const markNode = (id, tone, badge, rank, ranks) => {
    if (!Object.hasOwn(ranks, id) || rank < ranks[id]) {
      ranks[id] = rank;
      highlights[id] = { tone, badge };
    }
  };
  /** @type {Record<string, number>} */
  const nodeRank = Object.create(null);

  // Reliability
  let reliability = 100;
  for (const s of spofs) {
    const isHigh = s.severity === 'high';
    reliability -= isHigh ? 15 : 8;
    findings.push({
      id: `spof:${s.id}`,
      rule: 'spof',
      level: isHigh ? 'error' : 'warning',
      message: `Single Point of Failure: "${s.label}" (${s.id}) separates components (${s.bridgesCount} bridge${s.bridgesCount === 1 ? '' : 's'}); add redundancy or failover.`,
      ids: [s.id],
    });
    markNode(s.id, isHigh ? 'rose' : 'amber', 'SPOF', isHigh ? 1 : 4, nodeRank);
  }
  const highBlast = Object.entries(blastRadius)
    .filter(([, b]) => vertices.length >= 4 && b.pct >= 75 && b.transitive >= 3)
    .sort((a, b) => b[1].pct - a[1].pct || cmpStr(a[0], b[0]));
  if (highBlast.length) {
    reliability -= Math.min(20, Math.round(highBlast[0][1].pct * 0.15));
    for (const [id, b] of highBlast.slice(0, 5)) {
      findings.push({
        id: `blast-radius:${id}`,
        rule: 'blast-radius',
        level: 'warning',
        message: `High Blast Radius: "${labelOf(id)}" (${id}) impacts ${b.transitive} component${b.transitive === 1 ? '' : 's'} (${b.pct}% of view; ${b.direct} direct).`,
        ids: [id],
      });
      markNode(id, 'orange', `BLAST ${b.pct}%`, 6, nodeRank);
    }
  }

  // Coupling
  let coupling = 100;
  cycles.forEach((c, idx) => {
    coupling -= Math.min(25, 12 + c.ids.length * 2);
    findings.push({
      id: `cycle:${idx + 1}`,
      rule: 'circular-dependency',
      level: 'error',
      message: `Circular Dependency: ${c.labels.join(' <-> ')} form a strongly connected cycle (${c.ids.length} components); break the cycle with an event or interface.`,
      ids: c.ids,
    });
    for (const id of c.ids) markNode(id, 'rose', 'CYCLE', 2, nodeRank);
  });
  for (const h of flaggedHotspots) {
    coupling -= 8;
    findings.push({
      id: `hotspot:${h.id}`,
      rule: 'hotspot',
      level: 'warning',
      message: `Coupling Hotspot: "${h.label}" (${h.id}) has degree ${h.degree} (fan-in ${h.fanIn}, fan-out ${h.fanOut}); consider decomposing responsibilities.`,
      ids: [h.id],
    });
    markNode(h.id, 'amber', 'HOTSPOT', 5, nodeRank);
  }

  // Security
  let security = 100;
  let directDbPenalty = 0;
  let hasFrontendOrExt = false, hasBackendOrDb = false, hasSecurityNode = false;
  for (const id of vertices) {
    const n = nodeOf(id), lbl = labelOf(id);
    if (isFrontendLike(n, lbl)) hasFrontendOrExt = true;
    if (isDatabaseLike(n, lbl) || kindOf(n && n.kind, false) === 'backend') hasBackendOrDb = true;
    if (isSecurityLike(n, lbl)) hasSecurityNode = true;
  }
  const hasGuardEdge = edges.some(e => e.kind === 'guard');
  const seenDirectDb = new Set();
  for (const e of edges) {
    const fn = nodeOf(e.from), tn = nodeOf(e.to);
    if (isFrontendLike(fn, labelOf(e.from)) && isDatabaseLike(tn, labelOf(e.to))) {
      const k = `${e.from}->${e.to}`;
      if (seenDirectDb.has(k)) continue;
      seenDirectDb.add(k);
      directDbPenalty += 20;
      findings.push({
        id: `direct-db:${k}`,
        rule: 'direct-db-access',
        level: 'error',
        message: `Direct Data Store Access: client/external "${labelOf(e.from)}" connects directly to "${labelOf(e.to)}"; route through an API or auth boundary.`,
        ids: [e.from, e.to],
      });
      markNode(e.from, 'rose', 'SEC', 3, nodeRank);
      markNode(e.to, 'rose', 'SEC', 3, nodeRank);
    }
  }
  security -= Math.min(50, directDbPenalty);
  if (hasFrontendOrExt && hasBackendOrDb && !hasSecurityNode && !hasGuardEdge && vertices.length >= 3) {
    security -= 10;
    findings.push({
      id: 'missing-auth-boundary',
      rule: 'missing-auth-boundary',
      level: 'info',
      message: 'No explicit auth/security boundary component or guard edge detected between client-facing and backend/data nodes.',
      ids: [],
    });
  }
  const brokenRules = rules(clean).filter(r => r.view === vid);
  if (brokenRules.length) {
    security -= Math.min(40, brokenRules.length * 10);
    for (const r of brokenRules) {
      const rIds = [...new Set(arrOf(r.targets).flatMap(t => (t && t.id ? [t.id] : [])))];
      findings.push({ id: `rule:${r.rule}:${rIds.join(',')}`, rule: 'architecture-rule', level: 'error', message: r.message, ids: rIds });
    }
  }

  // Clarity
  let clarity = 100;
  const budget = (opt.budget && typeof opt.budget === 'object' ? opt.budget : null) || (clean.budget && typeof clean.budget === 'object' ? clean.budget : null) || {};
  const budgetMaxNodes = budget.maxNodes ?? 35;
  const budgetMaxEdges = budget.maxEdges ?? 60;
  if (vertices.length > budgetMaxNodes) {
    clarity -= Math.min(35, (vertices.length - budgetMaxNodes) * 2);
    findings.push({
      id: 'complexity-budget:nodes',
      rule: 'complexity-budget',
      level: 'warning',
      message: `Complexity budget exceeded: view "${vid}" has ${vertices.length} nodes (limit ${budgetMaxNodes}); consider splitView() into focused subviews.`,
      ids: [],
    });
  }
  if (edges.length > budgetMaxEdges) {
    clarity -= Math.min(25, Math.ceil((edges.length - budgetMaxEdges) * 0.5));
    findings.push({
      id: 'complexity-budget:edges',
      rule: 'complexity-budget',
      level: 'warning',
      message: `Edge density budget exceeded: view "${vid}" has ${edges.length} edges (limit ${budgetMaxEdges}).`,
      ids: [],
    });
  }
  if (vertices.length >= 3) {
    const connected = new Set();
    edges.forEach(e => { connected.add(e.from); connected.add(e.to); });
    const orphans = vertices.filter(id => !connected.has(id));
    if (orphans.length) {
      clarity -= Math.min(20, orphans.length * 4);
      findings.push({
        id: 'orphan-nodes',
        rule: 'orphan-nodes',
        level: 'info',
        message: `${orphans.length} disconnected component${orphans.length === 1 ? '' : 's'} in view "${vid}": ${orphans.slice(0, 5).map(labelOf).join(', ')}.`,
        ids: orphans,
      });
    }
  }

  const pillars = {
    reliability: clamp100(reliability),
    coupling: clamp100(coupling),
    security: clamp100(security),
    clarity: clamp100(clarity),
  };
  const score = clamp100(pillars.reliability * 0.3 + pillars.coupling * 0.3 + pillars.security * 0.2 + pillars.clarity * 0.2);

  const errCount = findings.filter(f => f.level === 'error').length;
  const warnCount = findings.filter(f => f.level === 'warning').length;
  const infoCount = findings.filter(f => f.level === 'info').length;
  const lines = [
    `### Architecture Diagnosis: \`${mdCell(labelOfTitle(v))}\``,
    '',
    `**Well-Architected Score:** \`${score} / 100\` (${vertices.length} nodes, ${edges.length} edges)`,
    '',
    '| Pillar | Score |',
    '|---|---:|',
    `| Reliability | ${pillars.reliability} / 100 |`,
    `| Coupling | ${pillars.coupling} / 100 |`,
    `| Security | ${pillars.security} / 100 |`,
    `| Clarity | ${pillars.clarity} / 100 |`,
    '',
    '| Check | Count | Status |',
    '|---|---:|---|',
    `| Single Points of Failure (SPOF) | ${spofs.length} | ${spofs.some(s => s.severity === 'high') ? 'High risk' : spofs.length ? 'Medium risk' : 'Pass'} |`,
    `| Circular Dependencies | ${cycles.length} | ${cycles.length ? 'Action required' : 'Pass'} |`,
    `| Coupling Hotspots | ${flaggedHotspots.length} | ${flaggedHotspots.length ? 'Watch' : 'Pass'} |`,
    `| Findings | ${findings.length} | ${errCount} error, ${warnCount} warning, ${infoCount} info |`,
  ];
  if (findings.length) {
    lines.push('', '| Level | Rule | Finding |', '|---|---|---|');
    for (const f of findings.slice(0, 20)) lines.push(`| ${f.level} | \`${mdCell(f.rule)}\` | ${mdCell(f.message)} |`);
  }

  return {
    viewId: vid,
    score,
    pillars,
    spofs,
    cycles,
    hotspots,
    blastRadius,
    findings,
    overlay: { layer: 'diagnosis', highlights },
    markdown: lines.join('\n') + '\n',
  };
}

function labelOfTitle(v) { return String(labelOr(v && v.title, v && v.id)); }

/** Canvas overlay provider for Wave 2 `registerOverlayProvider('diagnosis', diagnosisOverlayProvider)` integration
 *  without importing `render.js` inside `insight.js`. Accepts either `render.js` context `{ model, view, geo, ctx, options }`
 *  or positional `(model, viewId, options)`. */
function diagnosisOverlayProvider(modelOrCtx, viewId, options = {}) {
  let model = modelOrCtx, vid = viewId, opts = options;
  if (
    modelOrCtx &&
    typeof modelOrCtx === 'object' &&
    !Array.isArray(modelOrCtx) &&
    'model' in modelOrCtx &&
    !Array.isArray(modelOrCtx.nodes) &&
    !Array.isArray(modelOrCtx.views)
  ) {
    model = modelOrCtx.model;
    vid = modelOrCtx.view ?? viewId;
    opts = (modelOrCtx.options && typeof modelOrCtx.options === 'object' ? modelOrCtx.options : null) || options || {};
  }
  const diag = diagnose(model, vid, opts);
  const nodes = idTable();
  for (const [id, spec] of Object.entries(diag.overlay.highlights)) {
    nodes[id] = { tone: spec.tone, badge: spec.badge, ...(spec.tone === 'rose' ? { pulse: true } : {}) };
  }
  const edges = idTable();
  if (diag.viewId != null) {
    const clean = unreadable(model).model;
    const { edges: viewEdges } = lineGraph(clean, diag.viewId);
    const cycleSets = diag.cycles.map(c => new Set(c.ids));
    for (const e of viewEdges) {
      if (e._id && cycleSets.some(s => s.has(e.from) && s.has(e.to))) edges[e._id] = { tone: 'rose', dash: true };
    }
  }
  return { layer: 'diagnosis', viewId: diag.viewId, nodes, edges, highlights: diag.overlay.highlights, dim: false };
}

/** Deterministically split a large view into cohesive child views bounded by `maxNodes` (default 20), plus an L0 overview
 *  index view with `opensView` links, using `apply()` commands without mutating the input model. */
function splitView(model, viewId, options = {}) {
  const clean = unreadable(model).model;
  const ctx = mapContext(clean);
  const v = ctx.V[viewId];
  if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
  const opt = unreadable(options && typeof options === 'object' && !Array.isArray(options) ? options : {}).model || {};
  const maxNodes = Math.max(1, Math.floor(Number(opt.maxNodes ?? 20) || 20));

  const live = liveIn(ctx, v);
  const ids = arrOf(v.nodeIds).filter(id => ctx.N[id] && live.card(id));
  if (ids.length === 0) return { model: copyOf(clean), views: [], indexViewId: viewId, commands: [] };
  if (ids.length <= maxNodes && !opt.force) return { model: copyOf(clean), views: [copyOf(v)], indexViewId: viewId, commands: [] };

  const idSet = new Set(ids);
  const rawEdges = lineGraph(clean, viewId).edges.filter(e => idSet.has(e.from) && idSet.has(e.to));

  // Build undirected adjacency for clustering & connected components
  const adj = new Map(ids.map(id => [id, new Set()]));
  for (const e of rawEdges) {
    if (e.from !== e.to && adj.has(e.from) && adj.has(e.to)) {
      adj.get(e.from).add(e.to);
      adj.get(e.to).add(e.from);
    }
  }

  // 1. Honor containers and node.parent hierarchy
  const containers = arrOf(v.containers).filter(c => c && typeof c.id === 'string' && live.box(c));
  const cById = new Map(containers.map(c => [c.id, c]));
  const cMembers = new Map(containers.map(c => [c.id, new Set()]));
  for (const c of containers) {
    for (const nid of arrOf(c.nodeIds)) {
      if (!idSet.has(nid)) continue;
      for (let p = c.id, seen = new Set(); p != null && cById.has(p) && !seen.has(p); p = cById.get(p).parent) {
        seen.add(p);
        cMembers.get(p).add(nid);
      }
    }
  }
  // Prefer outermost container whose total nodes fit within maxNodes, else innermost container
  const containerOf = new Map();
  for (const c of containers) {
    for (const nid of arrOf(c.nodeIds)) {
      if (!idSet.has(nid)) continue;
      const chain = [];
      for (let p = c.id, seen = new Set(); p != null && cById.has(p) && !seen.has(p); p = cById.get(p).parent) {
        seen.add(p);
        chain.unshift(p);
      }
      const bestBox = chain.find(bid => (cMembers.get(bid)?.size || 0) <= maxNodes) || chain[chain.length - 1];
      if (!containerOf.has(nid)) containerOf.set(nid, bestBox);
    }
  }
  const groupKeyOf = id => {
    if (containerOf.has(id)) return `box:${containerOf.get(id)}`;
    const n = ctx.nodeIn(id, viewId);
    if (n && n.parent != null) {
      let top = String(n.parent);
      const seen = new Set([id, top]);
      while (ctx.N[top] && ctx.N[top].parent != null && !seen.has(ctx.N[top].parent)) {
        const nextP = String(ctx.N[top].parent);
        seen.add(nextP);
        if (idSet.has(nextP)) top = nextP;
        else break;
      }
      return `parent:${top}`;
    }
    return '';
  };

  // Partition a subset of nodes into cohesive clusters of size <= maxNodes
  const partitionBounded = (subset, labelPrefix) => {
    if (subset.length <= maxNodes) return [{ nodes: subset, tag: labelPrefix }];
    const subSet = new Set(subset);
    // Connected components within subset
    const seen = new Set(), comps = [];
    for (const start of subset) {
      if (seen.has(start)) continue;
      const comp = [], q = [start];
      seen.add(start);
      for (let qi = 0; qi < q.length; qi++) {
        const u = q[qi];
        comp.push(u);
        const nbrs = [...(adj.get(u) || [])].filter(w => subSet.has(w)).sort(cmpStr);
        for (const w of nbrs) if (!seen.has(w)) { seen.add(w); q.push(w); }
      }
      comps.push(comp);
    }
    /** @type {string[][]} */
    const pieces = [];
    for (const comp of comps) {
      if (comp.length <= maxNodes) { pieces.push(comp); continue; }
      // Deterministic Label Propagation to find dense communities
      const comm = new Map(comp.map((id, i) => [id, i]));
      const ordered = [...comp].sort(cmpStr);
      for (let iter = 0; iter < 12; iter++) {
        let changed = false;
        for (const u of ordered) {
          const counts = new Map();
          for (const w of adj.get(u) || []) {
            if (!subSet.has(w)) continue;
            const c = comm.get(w);
            counts.set(c, (counts.get(c) || 0) + 1);
          }
          if (!counts.size) continue;
          let bestC = comm.get(u), bestN = -1;
          for (const [c, cnt] of counts) {
            if (cnt > bestN || (cnt === bestN && c < bestC)) { bestN = cnt; bestC = c; }
          }
          if (bestC !== comm.get(u)) { comm.set(u, bestC); changed = true; }
        }
        if (!changed) break;
      }
      const buckets = new Map();
      for (const id of comp) {
        const c = comm.get(id);
        let b = buckets.get(c);
        if (!b) buckets.set(c, b = []);
        b.push(id);
      }
      for (const b of buckets.values()) {
        if (b.length <= maxNodes) { pieces.push(b); continue; }
        // BFS-ordered balanced slicing when a single community exceeds maxNodes
        const bSet = new Set(b);
        const sortedB = [...b].sort((x, y) => {
          const dx = [...(adj.get(x) || [])].filter(w => bSet.has(w)).length;
          const dy = [...(adj.get(y) || [])].filter(w => bSet.has(w)).length;
          return dx - dy || cmpStr(x, y);
        });
        const visitedB = new Set(), bfsOrd = [];
        for (const root of sortedB) {
          if (visitedB.has(root)) continue;
          const q = [root]; visitedB.add(root);
          for (let qi = 0; qi < q.length; qi++) {
            const u = q[qi]; bfsOrd.push(u);
            const nbrs = [...(adj.get(u) || [])].filter(w => bSet.has(w)).sort(cmpStr);
            for (const w of nbrs) if (!visitedB.has(w)) { visitedB.add(w); q.push(w); }
          }
        }
        const k = Math.ceil(bfsOrd.length / maxNodes);
        const target = Math.ceil(bfsOrd.length / k);
        for (let i = 0; i < bfsOrd.length; i += target) pieces.push(bfsOrd.slice(i, i + target));
      }
    }
    // Pack small pieces inside the same group up to maxNodes
    const packed = packClusters(pieces.map(nodes => ({ nodes, tag: labelPrefix })), maxNodes, adj, true);
    return packed;
  };

  // Group nodes by explicit container/parent key vs ungrouped
  /** @type {Map<string, string[]>} */
  const keyed = new Map();
  const ungrouped = [];
  for (const id of ids) {
    const gk = groupKeyOf(id);
    if (!gk) ungrouped.push(id);
    else {
      let arr = keyed.get(gk);
      if (!arr) keyed.set(gk, arr = []);
      arr.push(id);
    }
  }
  /** @type {{ nodes: string[], tag: string }[]} */
  let clusters = [];
  for (const [gk, members] of keyed) clusters.push(...partitionBounded(members, gk));
  if (ungrouped.length) clusters.push(...partitionBounded(ungrouped, ''));

  // Merge ungrouped small clusters or pack if total clusters would overflow maxNodes on index view
  clusters = packClusters(clusters, maxNodes, adj, false);
  if (clusters.length > maxNodes) clusters = packClusters(clusters, maxNodes, adj, true);

  // Preserve original view nodeIds order inside each cluster, and sort clusters deterministically
  const orderOf = new Map(ids.map((id, i) => [id, i]));
  clusters.forEach(c => c.nodes.sort((a, b) => (orderOf.get(a) ?? 0) - (orderOf.get(b) ?? 0)));
  clusters.sort((a, b) => (orderOf.get(a.nodes[0]) ?? 0) - (orderOf.get(b.nodes[0]) ?? 0));

  const used = usedIds(clean);
  arrOf(clean.views).forEach(vw => { if (vw && typeof vw.id === 'string') used.add(vw.id); });
  const freeId = base => {
    let k = base;
    for (let i = 2; used.has(k); i++) k = `${base}-${i}`;
    used.add(k);
    return k;
  };

  const indexViewId = freeId(opt.indexViewId ? String(opt.indexViewId) : `${viewId}-overview`);
  const baseTitle = labelOfTitle(v);
  const clusterName = (c, idx) => {
    if (c.tag && c.tag.startsWith('box:')) {
      const box = cById.get(c.tag.slice(4));
      if (box) return String(labelOr(box.label, box.id));
    }
    if (c.tag && c.tag.startsWith('parent:')) {
      const pid = c.tag.slice(7), pn = ctx.N[pid];
      if (pn) return String(labelOr(pn.label, pid));
    }
    const lead = ctx.nodeIn(c.nodes[0], viewId);
    return clusters.length > 1 ? `${baseTitle} · Group ${idx + 1} (${labelOr(lead.label, c.nodes[0])})` : baseTitle;
  };

  /** @type {any[]} */
  const commands = [];
  /** @type {any[]} */
  const childViews = [];
  /** @type {Map<string, number>} */
  const clusterOfNode = new Map();
  const clusterNodes = [];

  const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24);
  clusters.forEach((c, idx) => {
    c.nodes.forEach(id => clusterOfNode.set(id, idx));
    const title = clusterName(c, idx);
    const partSlug = c.tag ? slug(title) : '';
    const childId = freeId(partSlug ? `${viewId}-${partSlug}` : `${viewId}-part-${idx + 1}`);
    const cSet = new Set(c.nodes);
    /** @type {Record<string, any>} */
    const child = {
      id: childId,
      title,
      parent: indexViewId,
      ...(v.diagram != null ? { diagram: v.diagram } : {}),
      ...(v.direction != null ? { direction: v.direction } : {}),
      ...(v.arrange != null ? { arrange: v.arrange } : {}),
      ...(v.aspect != null ? { aspect: v.aspect } : {}),
      nodeIds: [...c.nodes],
    };
    // Preserve matching containers & ancestors
    const keepBoxes = new Set();
    for (const box of containers) {
      if (arrOf(box.nodeIds).some(id => cSet.has(id))) {
        for (let p = box.id, seen = new Set(); p != null && cById.has(p) && !seen.has(p); p = cById.get(p).parent) {
          seen.add(p); keepBoxes.add(p);
        }
      }
    }
    if (keepBoxes.size) {
      child.containers = containers.filter(b => keepBoxes.has(b.id)).map(b => ({
        ...copyOf(b),
        nodeIds: arrOf(b.nodeIds).filter(id => cSet.has(id)),
      }));
    }
    // Preserve explicit view.edges if the source view listed edges
    if (Array.isArray(v.edges)) {
      const boxOrNode = id => cSet.has(id) || keepBoxes.has(id);
      const byId = new Map(arrOf(clean.edges).filter(e => e && typeof e.id === 'string').map(e => [e.id, e]));
      child.edges = v.edges.filter(e => {
        const obj = typeof e === 'string' ? byId.get(e) : e;
        return obj && typeof obj === 'object' && boxOrNode(obj.from) && boxOrNode(obj.to);
      }).map(e => {
        if (typeof e === 'string') return e;
        const copy = copyOf(e);
        if (copy && typeof copy.id === 'string') copy.id = freeId(copy.id);
        return copy;
      });
    }
    // Preserve layout pins, overrides, present for nodes in this cluster
    if (v.layout && typeof v.layout === 'object') {
      const L = Object.fromEntries(Object.entries(v.layout).filter(([id]) => cSet.has(id)));
      if (Object.keys(L).length) child.layout = L;
    }
    if (v.nodeOverrides && typeof v.nodeOverrides === 'object') {
      const ov = Object.fromEntries(Object.entries(v.nodeOverrides).filter(([id]) => cSet.has(id)));
      if (Object.keys(ov).length) child.nodeOverrides = ov;
    }
    if (v.present && typeof v.present === 'object') {
      const pr = Object.fromEntries(Object.entries(v.present).filter(([id]) => cSet.has(id)));
      if (Object.keys(pr).length) child.present = pr;
    }

    childViews.push(child);
    commands.push({ op: 'addView', view: child });
    clusterNodes.push({
      id: freeId(`${indexViewId}-c${idx + 1}`),
      label: title,
      kind: 'module',
      opensView: childId,
      sublabel: `${c.nodes.length} ${c.nodes.length === 1 ? 'card' : 'cards'}`,
    });
  });

  // L0 overview index view (map view with opensView links + cross-cluster edges)
  const indexView = {
    id: indexViewId,
    title: opt.indexTitle ? String(opt.indexTitle) : `${baseTitle} (Overview)`,
    ...(v.parent != null ? { parent: v.parent } : {}),
    nodeIds: [],
    edges: [],
  };
  commands.push({ op: 'addView', view: indexView });
  for (const cn of clusterNodes) commands.push({ op: 'add', element: cn, view: indexViewId });

  /** @type {Map<string, { from: number, to: number, count: number }>} */
  const cross = new Map();
  for (const e of rawEdges) {
    const ci = clusterOfNode.get(e.from), cj = clusterOfNode.get(e.to);
    if (ci == null || cj == null || ci === cj) continue;
    const key = `${ci}->${cj}`;
    const rec = cross.get(key) || { from: ci, to: cj, count: 0 };
    rec.count++;
    cross.set(key, rec);
  }
  for (const { from, to, count } of cross.values()) {
    commands.push({
      op: 'add',
      in: 'view',
      view: indexViewId,
      element: {
        id: freeId(`${indexViewId}-e-${from + 1}-${to + 1}`),
        from: clusterNodes[from].id,
        to: clusterNodes[to].id,
        ...(count > 1 ? { label: `${count} links`, weight: count >= 5 ? 3 : 2 } : {}),
      },
    });
  }

  const nextModel = apply(clean, commands);
  const createdIds = new Set(childViews.map(c => c.id));
  const views = arrOf(nextModel.views).filter(vw => vw && createdIds.has(vw.id));
  return { model: nextModel, views, indexViewId, commands };
}

function packClusters(clusters, maxNodes, adj, allowCrossTag) {
  const list = clusters.map(c => ({ nodes: [...c.nodes], tag: c.tag })).filter(c => c.nodes.length > 0);
  const connected = (a, b) => a.nodes.some(u => {
    const nbrs = adj.get(u);
    return nbrs && b.nodes.some(w => nbrs.has(w));
  });
  let merged = true;
  while (merged) {
    merged = false;
    // Prefer merging connected pairs first, then disconnected small fragments of the same tag
    for (const requireEdge of [true, false]) {
      let bestI = -1, bestJ = -1, bestSize = Infinity;
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          if (!allowCrossTag && list[i].tag !== list[j].tag) continue;
          const sum = list[i].nodes.length + list[j].nodes.length;
          if (sum > maxNodes) continue;
          if (requireEdge && !connected(list[i], list[j])) continue;
          if (sum < bestSize) { bestSize = sum; bestI = i; bestJ = j; }
        }
      }
      if (bestI >= 0) {
        list[bestI].nodes.push(...list[bestJ].nodes);
        if (list[bestI].tag !== list[bestJ].tag) list[bestI].tag = '';
        list.splice(bestJ, 1);
        merged = true;
        break;
      }
    }
  }
  return list;
}

export { cardMatcher, msText, diagnose, splitView, diagnosisOverlayProvider };
