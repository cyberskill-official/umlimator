import { registerDiagramType, diagramOf, idTable, passCtx, withValidatePass, countOf } from '../core/registry.js';
import { apply } from '../core/apply.js';
import { esc, textW, widest, wrap2 } from '../core/text.js';
import { SHAPE, r2 } from '../draw/shapes.js';
import { TA, layoutTimeAxis } from '../layout/timeaxis.js';
import { brLines } from '../typed/draw.js';
import { frame, tagSize, guardSize, useSize, frWide, FR } from './frame.js';
import { IA_GONE, interactionWalk, barsOf, replyCallFor, INTERACTION_RULES, interactionProblems, interactionGone, interactionCounts } from './interaction.js';
import { copyOf, usedIds, jsonText, labelOr, elName, isGone } from '../core/model.js';
import { lineRemoved, ovGone, umlHoldsSubject } from './owners.js';
import { umlViewMemo } from './class.js';

/* ---------- the sequence diagram, uml.sequence (work package 3.3, notes/stage-3.md §4 and §5) ----------
   The subset of notes/stage-3.md §4.1: lifelines (`represents`, «actor» as text), messages inline in the view's `edges`
   (call, async, reply, create, delete), interaction uses inline among them, combined fragments in `fragments` (alt, opt,
   loop, par, break) with their operands as members. The meaning (occurrences, bars, reply matching, the shared rules) is
   src/uml/interaction.js; the geometry is src/layout/timeaxis.js; the shapes are src/uml/frame.js. This file joins them:
   the view as layoutTimeAxis's input, its output as svgOf's geometry with names and a reading order (geo.order, S13), the
   type's layers, its validators, describe(), the legend, and the gesture hooks of §5.1, each a pure function that returns
   commands for apply(), null, or { error }. Ships in lib/umlimator-all.js only. */

const SQ_ARR = x => (Array.isArray(x) ? x : []), SQ_OBJ = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const SQ_HAS = x => x != null && x !== '' && !(typeof x === 'string' && x.trim() === ''); // text of only spaces shows nothing, as "" (audit 52)
const SQ_SORTS = ['call', 'async', 'reply', 'create', 'delete'], SQ_OPS = ['alt', 'opt', 'loop', 'par', 'break'];
const SQ_LABEL = { px: 10.5, pad: 12, h: 16, lh: 13 }; // a message's label as svgOf draws a typed line's: 10.5 px text on a backing
// its box: a text the author broke (a Mermaid <br>) a line each, as svgOf draws a label box tall enough for them (audit 22)
const sqLabelSize = t => { const ls = brLines(t); return { w: Math.ceil(widest(ls, l => textW(l, SQ_LABEL.px)) + SQ_LABEL.pad), h: SQ_LABEL.h + (ls.length - 1) * SQ_LABEL.lh }; };
// how each sort is drawn (src/typed/draw.js's ENDS): a call filled, async, reply and create open, reply and create dashed
const SQ_END = { call: { from: 'none', to: 'arrow' }, async: { from: 'none', to: 'open' }, reply: { from: 'none', to: 'open', dashed: true },
  create: { from: 'none', to: 'open', dashed: true }, delete: { from: 'none', to: 'arrow' } };

const sqView = (model, view) => (SQ_OBJ(view) ? view : SQ_ARR(model && model.views).find(v => SQ_OBJ(v) && v.id === view)) || null;
const sqProps = x => (SQ_OBJ(x && x.props) ? x.props : {});
function sqBuild(model) {
  const ns = SQ_ARR(model && model.nodes), es = SQ_ARR(model && model.edges), vs = SQ_ARR(model && model.views);
  const nodeById = new Map(), nodePath = new Map(), edgeById = new Map(), viewIdx = new Map();
  for (let i = 0; i < ns.length; i++) {
    const n = ns[i];
    if (SQ_OBJ(n) && typeof n.id === 'string' && !nodeById.has(n.id)) {
      nodeById.set(n.id, n);
      nodePath.set(n.id, `nodes[${i}]`);
    }
  }
  for (let i = 0; i < es.length; i++) {
    const e = es[i];
    if (SQ_OBJ(e) && !edgeById.has(e.id)) edgeById.set(e.id, [e, `edges[${i}]`]);
  }
  for (let i = 0; i < vs.length; i++) {
    const v = vs[i];
    if (!viewIdx.has(v)) viewIdx.set(v, i);
  }
  return { ns, es, vs, nodeById, nodePath, edgeById, viewIdx };
}
const sqCtx = passCtx(sqBuild);
// the view's lifelines by id: a model node, or one of the view's own
function sqHeads(model, view, ctx = null) {
  const vAt = new Map(); SQ_ARR(view && view.nodes).forEach(n => { if (SQ_OBJ(n) && typeof n.id === 'string' && !vAt.has(n.id)) vAt.set(n.id, n); });
  let mAt = ctx ? ctx.nodeById : null;
  if (!mAt) { mAt = new Map(); SQ_ARR(model && model.nodes).forEach(n => { if (SQ_OBJ(n) && typeof n.id === 'string' && !mAt.has(n.id)) mAt.set(n.id, n); }); }
  return [...new Set(SQ_ARR(view && view.nodeIds))].map(id => vAt.get(id) ?? mAt.get(id)).filter(Boolean); // listed twice: one head
}
// a message drawn: both its ends lifelines of the view (H, by id), as sqInput's rows are drawn; one to a lifeline the view does
// not list is not (message-ends says it). An interaction use is. The picture's names, describe(), an overview's inline count
// and paths() count these alone (audits 40, 41)
const sqDrawn = H => o => !o.message || (H.has(o.from) && H.has(o.to));
function sqDrawnMessages(model, view, ctx = null) {
  const H = new Set(sqHeads(model, view, ctx).map(n => n.id));
  const vi = ctx && ctx.viewIdx ? (ctx.viewIdx.has(view) ? ctx.viewIdx.get(view) : -1) : null;
  return interactionWalk(model, view, ctx ? ctx.edgeById : null, vi).occ.filter(o => o.message && sqDrawn(H)(o));
}
const sqName = elName;
const sqHeadText = n => sqName(n) + (SQ_HAS(sqProps(n).represents) ? ' : ' + sqProps(n).represents : ''); // "api : ShopApi"
const sqStereo = n => SQ_ARR(sqProps(n).stereotypes).filter(SQ_HAS).map(String);
// a message's drawn text: its «stereotypes», then its label (audit 19); F2 takes the «…» off before it sets the label
const sqMsgPre = el => sqStereo(el).map(t => `«${t}»`).join(' '), sqMsgText = el => [sqMsgPre(el), SQ_HAS(el.label) ? String(el.label) : ''].filter(Boolean).join(' ');
const sqOperator = f => { try { return String(sqProps(f).operator ?? ''); } catch { return ''; } }; // a value with no string form: none (audit 46)

/* The view's structure, read once: the walk (interaction.js), each operand's fragment, each fragment's parent and its
   operands, which operand chain each occurrence lies in, and each fragment's block of occurrences (rows lo to hi) */
function sqIndex(model, view, ctx = null) {
  const vi = ctx && ctx.viewIdx ? (ctx.viewIdx.has(view) ? ctx.viewIdx.get(view) : -1) : null;
  const w = interactionWalk(model, view, ctx ? ctx.edgeById : null, vi), once = new Set(), frags = SQ_ARR(view.fragments).filter(f => SQ_OBJ(f) && typeof f.id === 'string' && !once.has(f.id) && once.add(f.id)); // listed twice: the first (the core reports it)
  const F = new Map(frags.map(f => [f.id, f])), opOf = new Map(), opEl = new Map(), fragsByOp = new Map(); // operand id → its fragment
  frags.forEach(f => SQ_ARR(f.members).forEach(o => { if (SQ_OBJ(o) && typeof o.id === 'string' && !opOf.has(o.id)) { opOf.set(o.id, f); opEl.set(o.id, o); } }));
  frags.forEach(f => {
    if (f.parent != null && opOf.has(f.parent)) {
      let a = fragsByOp.get(f.parent);
      if (!a) fragsByOp.set(f.parent, a = []);
      a.push(f);
    }
  });
  // the fragments an occurrence or a fragment lies in, from the innermost out, each with the operand it lies in
  const chain = parent => { const out = [], seen = new Set();
    for (let p = parent; p != null && opOf.has(p);) { const f = opOf.get(p); if (seen.has(f.id)) break; seen.add(f.id); out.push({ f, op: p }); p = f.parent; }
    return out; };
  const onCycle = new Set(), reachesCycle = new Set(), depthMap = new Map(), state = new Map();
  for (const f0 of frags) {
    if (state.has(f0)) continue;
    const path = [];
    let cur = f0;
    while (cur != null && !state.has(cur)) {
      state.set(cur, 1); path.push(cur);
      cur = cur.parent != null && opOf.has(cur.parent) ? opOf.get(cur.parent) : null;
    }
    if (cur != null && state.get(cur) === 1) {
      const idx = path.indexOf(cur);
      for (let k = idx; k < path.length; k++) { onCycle.add(path[k]); reachesCycle.add(path[k]); }
      for (let k = 0; k < idx; k++) reachesCycle.add(path[k]);
      for (const x of path) { state.set(x, 2); depthMap.set(x, chain(x.parent).length); }
    } else if (cur != null && reachesCycle.has(cur)) {
      for (const x of path) { reachesCycle.add(x); state.set(x, 2); depthMap.set(x, chain(x.parent).length); }
    } else {
      let d = cur ? depthMap.get(cur) + 1 : 0;
      for (let k = path.length - 1; k >= 0; k--) {
        const x = path[k]; state.set(x, 2); depthMap.set(x, d++);
      }
    }
  }
  return { w, occ: w.occ, frags, F, opOf, opEl, fragsByOp, onCycle, reachesCycle, depthMap, chain, byId: new Map(w.occ.map(o => [o.id, o])) };
}
function sqSubOps(X, startOps) {
  const inside = new Set(startOps), stack = [...startOps], seenF = new Set();
  while (stack.length) {
    const op = stack.pop();
    for (const cf of X.fragsByOp.get(op) || []) {
      if (seenF.has(cf)) continue;
      seenF.add(cf);
      for (const m of SQ_ARR(cf.members)) {
        if (SQ_OBJ(m) && typeof m.id === 'string' && X.opOf.get(m.id) === cf && !inside.has(m.id)) {
          inside.add(m.id);
          stack.push(m.id);
        }
      }
    }
  }
  return inside;
}
function sqFragOps(X, f) {
  if (X.reachesCycle.size) return new Set([...X.opOf.keys()].filter(op => X.chain(op).some(c => c.f === f)));
  const own = [];
  for (const m of SQ_ARR(f.members)) if (SQ_OBJ(m) && typeof m.id === 'string' && X.opOf.get(m.id) === f) own.push(m.id);
  return sqSubOps(X, own);
}
function sqOpOccs(X, opId) {
  const f = X.opOf.get(opId), sub = f && X.reachesCycle.has(f) ? null : sqSubOps(X, [opId]);
  return sub ? X.occ.filter(o => sub.has(o.parent)) : X.occ.filter(o => X.chain(o.parent).some(c => c.op === opId));
}

/* ---- layout: the view as layoutTimeAxis's input (notes/stage-3.md §3.2), measured with textW in the host's measure ---- */
function sqInput(model, view, X = sqIndex(model, view), ctx = null) {
  // Array.from: a list's hole (a host's delete edges[i]) is a row of no occurrence, as undefined is; map() kept it a hole (audit 31)
  const heads = sqHeads(model, view, ctx), entries = Array.from(SQ_ARR(view.edges)), byI = new Map(X.occ.map(o => [o.i, o])), col = new Map(heads.map((h, j) => [h.id, j]));
  const rows = entries.map((x, i) => { const o = byI.get(i);
    if (!o) return { id: SQ_OBJ(x) ? String(x.id) : String(x), kind: 'none', a: null, b: null, w: 0, h: 0, parent: null }; // the core reports it (src/core/model.js)
    if (!o.message) { const cs = SQ_ARR(sqProps(o.el).covers).filter(id => col.has(id)).sort((a, b) => col.get(a) - col.get(b)); // a use: over what it covers, else every lifeline
      const ends = cs.length ? [cs[0], cs[cs.length - 1]] : heads.length ? [heads[0].id, heads[heads.length - 1].id] : [null, null];
      return { id: o.id, kind: 'span', a: ends[0], b: ends[1], parent: o.parent, ...useSize(sqName(o.el)) }; } // one with no name (or "") drawn by its id, as named (audit 36)
    const t = sqMsgText(o.el);
    return { id: o.id, kind: o.from === o.to ? 'self' : 'line', a: o.from, b: o.to, parent: o.parent, ...(t ? sqLabelSize(t) : { w: 0, h: 0 }) }; });
  // born: a lifeline's first create; again: each later one (create-once: in another operand of an alt), a head drawn at its
  // row too (audit 16); its deletes, each in its own operand of an alt (delete-once): the stem ends at the last,
  // unless a message reaches the lifeline after it (in another operand), and every other is a cross on the stem (audit 10)
  const born = new Map(), again = new Map(), dels = new Map(), last = new Map();
  const pushMap = (map, k, v) => { let a = map.get(k); if (!a) { a = []; map.set(k, a); } a.push(v); };
  X.occ.forEach(o => { if (!o.message) return; [o.from, o.to].forEach(id => last.set(id, Math.max(last.get(id) ?? -1, o.i)));
    if (o.sort === 'create') { if (!born.has(o.to)) born.set(o.to, o.i); else pushMap(again, o.to, o.i); } if (o.sort === 'delete') pushMap(dels, o.to, o.i); });
  const ends = new Map([...dels].map(([id, d]) => [id, d.reduce((a, b) => Math.max(a, b), -Infinity)]).filter(([id, d]) => last.get(id) === d));
  const groups = X.frags.map((f, k) => [f, X.depthMap.get(f) ?? 0, k]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(([f]) => ({ id: f.id, parent: f.parent ?? null, tag: tagSize(sqOperator(f)),
    parts: SQ_ARR(f.members).filter(o => SQ_OBJ(o) && typeof o.id === 'string').map(o => ({ id: o.id, guard: guardSize(o.label) })) }));
  const bars = barsOf(X.w).map(b => ({ head: b.head, from: (X.byId.get(b.call) || {}).i, to: (X.byId.get(b.to) || {}).i, depth: b.depth }));
  return { heads: heads.map(n => ({ id: n.id, ...SHAPE.lifeline.size({ label: sqHeadText(n), stereotypes: sqStereo(n) }), born: born.get(n.id) ?? null, ...(again.has(n.id) ? { again: again.get(n.id) } : {}), ends: ends.get(n.id) ?? null, kills: dels.get(n.id) || [] })), rows, groups, bars };
}

/* A guard and a use's name keep off what runs down the page under them. sqClear(x, w, lo, hi, obst, near): the left of a box
   w wide that starts at x and may lie in [lo, hi]: x where nothing is under it; else the clear place nearest `near` (just
   past an obstacle, or just before one); else, the same asked of the bars alone (a stem is a thin dashed line the text's halo
   breaks only round its letters; a bar is a box); else x. obst: [[x0, x1, bar]], each with 2 px round it */
function sqClear(x, w, lo, hi, obst, near = x) {
  for (const bars of [false, true]) { const os = bars ? obst.filter(q => q[2]) : obst, clear = t => !os.some(q => t < q[1] && t + w > q[0]);
    if (clear(x)) return x;
    const c = [lo, ...os.flatMap(q => [q[1], q[0] - w])].filter(t => t >= lo - .01 && t + w <= hi + .01 && clear(t));
    if (c.length) return c.reduce((a, t) => (Math.abs(t - near) < Math.abs(a - near) ? t : a)); }
  return x;
}
// the bars of a time-axis layout that cross the band y to y + h, in their order. Every guard asks it, so read off every bar
// it took the square of a view's size (10,000 guards over 10,000 bars: half a second): the bars are sorted by their tops
// once a layout, under a tree of the lowest bottom in each half, and a band reads the bars it holds and log n more
const SQ_BARS = new WeakMap();
function sqBars(o, y, h) { const B = o.bars; let ix = SQ_BARS.get(B);
  if (ix === undefined) { ix = null;
    if (B.every(b => Number.isFinite(b.y + b.h))) { const by = B.map((_, i) => i).sort((a, b) => B[a].y - B[b].y), t = [];
      const build = (lo, hi, k) => (t[k] = hi - lo < 2 ? B[by[lo]].y + B[by[lo]].h : Math.max(build(lo, (lo + hi) >> 1, 2 * k + 1), build((lo + hi) >> 1, hi, 2 * k + 2)));
      if (by.length) build(0, by.length, 0); ix = { by, t }; }
    SQ_BARS.set(B, ix); }
  if (!ix) return B.filter(b => b.y < y + h && b.y + b.h > y);
  const { by, t } = ix, out = [];
  const walk = (lo, hi, k) => { if (lo >= hi || !(t[k] > y) || !(B[by[lo]].y < y + h)) return;
    if (hi - lo < 2) { out.push(by[lo]); return; } walk(lo, (lo + hi) >> 1, 2 * k + 1); walk((lo + hi) >> 1, hi, 2 * k + 2); };
  walk(0, by.length, 0);
  return out.sort((a, b) => a - b).map(i => B[i]); }
// what crosses the band y to y + h of a time-axis layout: its bars, and its stems where stems is set
const sqUnder = (o, y, h, stems = true) => [...sqBars(o, y, h).map(b => [b.x - 2, b.x + b.w + 2, true]),
  ...(stems ? o.stems.filter(s => s.y1 < y + h && s.y2 > y).map(s => [s.x - 2, s.x + 2, false]) : [])];

// where an operand's guard goes in a laid-out view (null: no guard), and how many execution bars it lies over there
function sqGuardAt(o, p, label) { const gs = guardSize(label), gw = Math.min(gs.w, p.x + p.w - p.gx - 2);
  return gw > 0 ? r2(sqClear(p.gx, gw, p.gx, p.x + p.w - 2, sqUnder(o, p.gy, Math.max(FR.guardH, gs.h)))) : null; }
function sqGuardBars(o, p, label) { const x = sqGuardAt(o, p, label); if (x == null) return 0;
  const gs = guardSize(label), gw = Math.min(gs.w, p.x + p.w - p.gx - 2);
  return sqUnder(o, p.gy, Math.max(FR.guardH, gs.h), false).filter(q => x < q[1] && x + gw > q[0]).length; }
/* The layout, and the guards drawn on two rows (rows: operand id -> the guard's text, broken). A guard written on one line
   that no place in its operand holds clear of the execution bars is broken in two where its halves are nearest in width,
   and the view laid out again with that operand's header a row taller. It stays on two rows where it then lies over fewer
   bars (none, where a gap holds half of it), and goes back to one row where it does not. A guard of one word, or one the
   author broke, is left as written. One more layout, or two, in a view that has such a guard; none in any other. */
function sqGuards(X, inp) {
  const label = new Map(); X.frags.forEach(f => SQ_ARR(f.members).forEach(m => { if (SQ_OBJ(m) && typeof m.id === 'string' && !label.has(m.id)) label.set(m.id, m.label); }));
  // the layout centres a frame's first guard on its tag, so one taller than the tag (two rows) would start over the frame's
  // top line: it starts where a guard of one row does, 1.5 px under the line, in the header the layout made as tall as it
  const top = (FR.tagH - FR.guardH) / 2, down = o => ({ ...o, frames: o.frames.map(fr => ({ ...fr, parts: fr.parts.map(p => (p.gy < p.y + top ? { ...p, gy: r2(p.y + top) } : p)) })) });
  const lay = rows => down(layoutTimeAxis(rows.size ? { ...inp, groups: inp.groups.map(g => ({ ...g, parts: g.parts.map(p => (rows.has(p.id) ? { ...p, guard: guardSize(rows.get(p.id)) } : p)) })) } : inp));
  const bars = (o, rows) => new Map(o.frames.flatMap(fr => fr.parts).map(p => { const t = rows.get(p.id) ?? label.get(p.id); return [p.id, SQ_HAS(t) ? sqGuardBars(o, p, t) : 0]; }));
  const none = new Map(); let o = lay(none);
  const one = bars(o, none), rows = new Map();
  for (const [id, n] of one) { const t = label.get(id), two = n > 0 && typeof t === 'string' && brLines(t).length === 1 ? wrap2(t, FR.guard, Infinity) : null; if (two) rows.set(id, two.join('\n')); }
  if (!rows.size) return { o, rows };
  o = lay(rows);
  const two = bars(o, rows), worse = [...rows.keys()].filter(id => !(two.get(id) < one.get(id)));
  if (worse.length) { worse.forEach(id => rows.delete(id)); o = lay(rows); }
  return { o, rows };
}

/* run(model, view): svgOf's geometry. Nodes: the heads (shape lifeline, with the stem's hit strip), the frames, operands and
   uses (frame.js's shapes); edges: the messages, with their ends and labels; ta: layoutTimeAxis's output, for draw(); slots
   and problems from it; order (S13): heads left to right, then fragments, operands and occurrences in time order */
function sqRun(model, view, _o = null, ctx = null) {
  const X = sqIndex(model, view, ctx), inp = sqInput(model, view, X, ctx), heads = sqHeads(model, view, ctx), H = new Map(heads.map(n => [n.id, n]));
  const { o, rows: guardRows } = sqGuards(X, inp);
  // numbered among the messages drawn, as describe() and the PDF's Lines table number them (audit 41)
  // on the diff page over the live ones only, as the model after the change counts them; a removed one is said without a place (audit 51,
  // as the communication view since audit 48)
  const drawn = sqDrawn(H), msgs = X.occ.filter(m => m.message && drawn(m)), M = new Map(msgs.map(m => [m.i, m])), U = new Map(X.occ.filter(u => !u.message).map(u => [u.id, u]));
  const live = msgs.filter(m => !IA_GONE(m.el)), nth = new Map(live.map((m, k) => [m, k + 1])); // by row: two messages of one id (the core reports it) each its own
  const inWhat = parent => { const f = parent != null ? X.opOf.get(parent) : null; if (!f) return ''; const op = X.opEl.get(parent) || {};
    return `, in ${sqOperator(f) || 'fragment'}${SQ_HAS(op.label) ? ', ' + op.label : ''}`; };
  const directCount = new Map(); // what each operand draws (audit 41), the live ones (audit 51)
  X.occ.forEach(m => { if (m.parent != null && drawn(m) && !IA_GONE(m.el)) directCount.set(m.parent, (directCount.get(m.parent) || 0) + 1); });
  const allIds = heads.map(n => n.id);
  const nodes = [
    ...o.heads.map((h, j) => { const n = H.get(h.id), st = sqStereo(n);
      return { ...h, shape: 'lifeline', type: 'uml.Lifeline', label: sqHeadText(n), stereotypes: st, k: 'file', stem: o.stems[j], aria: `Lifeline ${sqHeadText(n)}${st.length ? ` (${st.join(', ')})` : ''}` }; }),
    ...o.frames.flatMap(fr => { const f = X.F.get(fr.id), op = sqOperator(f), ms = SQ_ARR(f.members).filter(SQ_OBJ);
      const mById = new Map(); ms.forEach(x => { if (!mById.has(x.id)) mById.set(x.id, x); });
      return [{ id: fr.id, shape: 'frame', type: 'uml.CombinedFragment', label: op, k: 'file', holder: true, x: fr.x, y: fr.y, w: fr.w, h: fr.h, aria: `Combined fragment ${op}, ${ms.length} ${ms.length === 1 ? 'operand' : 'operands'}` },
        ...fr.parts.map(p => { const m = mById.get(p.id) || {}, k = directCount.get(p.id) || 0, guard = guardRows.get(p.id);
          // its guard clear of the bars and stems under it, where the operand has the room (frame.js draws it there); on two
          // rows (guard) where no place held it whole clear of a bar
          const at = sqGuardAt(o, p, guard ?? m.label); if (at != null) p = { ...p, gx: at };
          return { ...p, ...(guard != null ? { guard } : {}), shape: 'operand', type: 'uml.InteractionOperand', label: m.label, k: 'file', holder: true, aria: `Operand ${SQ_HAS(m.label) ? m.label + ' ' : ''}of ${op}, ${k} ${k === 1 ? 'occurrence' : 'occurrences'}` }; })]; }),
    ...o.spans.map(s => { const u = U.get(s.id), cs = SQ_ARR(sqProps(u.el).covers).filter(id => H.has(id)), cset = cs.length ? new Set(cs) : null, ids = cset ? allIds.filter(id => cset.has(id)) : allIds;
      // its name clear of the bars that run through its box (the stems pass behind it), where a gap between them holds it
      const side = tagSize('ref').w + TA.gx, nw = Math.min(frWide(sqName(u.el), FR.name), s.w - 2 * side) + 6, nx = sqClear(s.x + s.w / 2 - nw / 2, nw, s.x + side, s.x + s.w - TA.gx, sqUnder(o, s.y, s.h, false));
      return { ...s, ...(Math.abs(nx + nw / 2 - (s.x + s.w / 2)) > .01 ? { nx: r2(nx + nw / 2) } : {}), shape: 'use', type: 'uml.InteractionUse', label: sqName(u.el), k: 'file', holder: true,
        aria: `Interaction use ${sqName(u.el)}${ids.length ? `, over ${sqName(H.get(ids[0]))}${ids.length > 1 ? ' to ' + sqName(H.get(ids[ids.length - 1])) : ''}` : ''}` }; }),
  ];
  const byId = idTable(Object.fromEntries(nodes.map(n => [n.id, n])));
  const edges = o.lines.map(l => { const m = M.get(l.ri), t = sqMsgText(m.el);
    return { id: m.id, _id: m.id, type: 'uml.Message', from: m.from, to: m.to, s: byId[m.from], t: byId[m.to], pts: l.pts, end: SQ_END[m.sort], sort: m.sort,
      ...(t ? { lbl: { ...l.lbl, text: t }, label: t } : {}),
      aria: `Message${nth.has(m) ? ` ${nth.get(m)} of ${live.length}` : ''}: ${sqName(H.get(m.from))} to ${sqName(H.get(m.to))}${t ? ', ' + t : ''}, ${m.sort}${inWhat(m.parent)}` }; });
  // reading order: by height on the page; at one height a frame before its first operand, both before what they hold
  const rank = { frame: 0, operand: 1 }, at = [...nodes.filter(n => n.shape !== 'lifeline').map(n => [n.id, n.y, rank[n.shape] ?? 2]), ...edges.map(e => [e.id, e.pts[0][1], 2])];
  const order = [...o.heads.map(h => h.id), ...at.sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(x => x[0])];
  return { nodes, edges, groups: [], byId, bounds: o.bounds, map: false, order, slots: o.slots, problems: o.problems, ta: o, legend: sqLegend(edges) };
}

/* draw, all under the lines (notes/stage-3.md §4.2): frame outlines and dividers, then the stems, then each use's box
   (filled, so stems pass behind it), then the bars, deepest last, then a deleted lifeline's cross */
function sqDraw(g, kit) {
  const o = g.ta;
  if (!o) return { under: '', over: '' };
  const under = '<g class="seq-under">' + o.frames.map(f => frame(f.x, f.y, f.w, f.h, f.dividers.map(d => d.y))).join('')
    + o.stems.map(s => `<path class="seq-stem" d="M${r2(s.x)} ${r2(s.y1)}V${r2(s.y2)}" stroke="var(--um-muted)" stroke-width="1.2" stroke-dasharray="5 4"/>`).join('')
    + o.spans.map(s => `<rect class="seq-use" x="${r2(s.x)}" y="${r2(s.y)}" width="${r2(s.w)}" height="${r2(s.h)}" fill="var(--um-stage-bg)"/>${frame(s.x, s.y, s.w, s.h)}`).join('')
    + o.bars.map(b => `<rect class="seq-bar" x="${r2(b.x)}" y="${r2(b.y)}" width="${r2(b.w)}" height="${r2(b.h)}" fill="var(--um-stage-bg)" stroke="var(--um-text)" stroke-width="1.2"/>`).join('')
    + o.stems.flatMap(s => [...(s.cross ? [s.y2] : []), ...(s.kills || [])].map(y => `<path class="seq-cross" d="M${r2(s.x - 8)} ${r2(y - 8)}l16 16m0 -16l-16 16" stroke="var(--um-text)" stroke-width="2"/>`)).join('') + '</g>';
  return { under, over: '' };
}

/* the legend (pieces.js shows it): each sort of message the view draws */
const SQ_WORDS = { call: ['Call', 'the sender waits for it'], async: ['Async', 'the sender goes on'], reply: ['Reply', 'the answer to a call'],
  create: ['Create', 'creates the lifeline it points to'], delete: ['Delete', 'ends the lifeline it points to (×)'] };
const SQ_TIP = { arrow: '<path d="M17 4L26 8L17 12Z" fill="var(--um-muted)"/>', open: '<path d="M17 4L26 8L17 12" fill="none"/>' };
function sqLegend(edges) {
  const has = new Set(edges.map(e => e.sort));
  return SQ_SORTS.filter(s => has.has(s)).map(s => { const E = SQ_END[s], [name, says] = SQ_WORDS[s];
    return `<span class="lgi" title="${esc(name + ' — ' + says)}"><svg class="lgs" viewBox="0 0 28 16" aria-hidden="true"><g stroke="var(--um-muted)" stroke-width="1.4" stroke-linejoin="round"><path d="M2 8H17"${E.dashed ? ' stroke-dasharray="3 2"' : ''}/>${SQ_TIP[E.to]}</g></svg><b>${esc(name)}</b><span>${esc(says)}</span></span>`; });
}

/* ---- validators (notes/stage-3.md §4.3). Each problem: { level, rule, path, message, ids }; the shared ones are
   interaction.js's ---- */
const SQ_RULES = {
  'parent-operand': 'a lifeline has no owner; an occurrence\'s or a fragment\'s parent is an operand of this view, and no fragment lies inside itself',
  contiguous: 'a fragment\'s occurrences, nested ones included, are one run in edges, operand by operand in members order',
  'message-ends': 'a message joins two lifelines of the view',
  ...INTERACTION_RULES,
  covers: 'an interaction use covers lifelines of the view that are next to each other in nodeIds',
  operator: 'a fragment\'s operator is alt, opt, loop, par or break; opt, loop and break have one operand',
  empty: 'no operand or fragment is empty',
  view: 'a sequence view has no layout pins and is drawn down',
};
function sqProblems(model, view) {
  const out = [], V = sqView(model, view); if (!SQ_OBJ(model) || !V || isGone(V)) return out;
  const ctx = sqCtx(model, V), vi = ctx.viewIdx.has(V) ? ctx.viewIdx.get(V) : -1, at = `views[${vi}]`, X = sqIndex(model, V, ctx), heads = sqHeads(model, V, ctx), ids = heads.map(n => n.id), col = new Map(ids.map((id, j) => [id, j])); // the lifelines drawn, left to right: a nodeIds entry that is no element is none (audit 43)
  const headById = new Map(heads.map(h => [h.id, h])), liveHead = h => h && !isGone(h) && !ovGone(V, h.id);
  const rawIds = SQ_ARR(V.nodeIds), liveHeads = heads.filter(liveHead);
  if (rawIds.length > 0 && !liveHeads.length && rawIds.every(id => ovGone(V, id) || (headById.has(id) && isGone(headById.get(id))))) return out;
  const liveCol = new Map(liveHeads.map((h, j) => [h.id, j]));
  const livePref = new Array(heads.length + 1);
  livePref[0] = 0;
  for (let k = 0; k < heads.length; k++) livePref[k + 1] = livePref[k] + (liveCol.has(heads[k].id) ? 1 : 0);
  const marks = SQ_OBJ(V.diffMarks) && SQ_OBJ(V.diffMarks.marks) ? V.diffMarks.marks : null;
  const fragRemoved = x => isGone(x) || (SQ_OBJ(x) && typeof x.id === 'string' && marks && Object.hasOwn(marks, x.id) && marks[x.id] === 'removed');
  const liveFrag = f => f && !fragRemoved(f), liveOcc = o => !lineRemoved(V, o.el);
  const liveOp = new Set();
  for (const f of X.frags) if (liveFrag(f)) for (const m of SQ_ARR(f.members)) if (SQ_OBJ(m) && typeof m.id === 'string' && X.opOf.get(m.id) === f && !fragRemoved(m)) liveOp.add(m.id);
  const liveOccs = [], liveR = new Map();
  let nextR = 0;
  for (const o of X.occ) if (liveOcc(o)) { liveOccs.push(o); liveR.set(o, nextR++); }
  const say = (rule, path, who, msg, level = 'error') => out.push({ level, rule, path, ids: who.filter(x => x != null), message: `${rule}: ${msg}` });
  const vNodePath = new Map();
  SQ_ARR(V.nodes).forEach((n, i) => { if (SQ_OBJ(n) && typeof n.id === 'string' && !vNodePath.has(n.id)) vNodePath.set(n.id, `${at}.nodes[${i}]`); });
  liveHeads.forEach(h => { if (h.parent != null) say('parent-operand', (ctx.nodePath.get(h.id) || vNodePath.get(h.id) || at) + '.parent', [h.id], `lifeline ${h.id} has parent ${jsonText(h.parent)}: a lifeline has no owner`); });
  const fIdx = new Map(); SQ_ARR(V.fragments).forEach((f, i) => { if (!fIdx.has(f)) fIdx.set(f, i); });
  const fPath = f => `${at}.fragments[${fIdx.get(f) ?? -1}]`;
  // parent-operand: an occurrence's or a fragment's parent; a fragment inside itself
  liveOccs.forEach(o => { if (o.parent != null && !liveOp.has(o.parent)) say('parent-operand', o.path + '.parent', [o.id], `${o.id}'s parent ${jsonText(o.parent)} is not an operand of view ${V.id}`); });
  X.frags.forEach(f => {
    if (!liveFrag(f) || f.parent == null) return;
    if (!liveOp.has(f.parent)) return say('parent-operand', fPath(f) + '.parent', [f.id], `fragment ${f.id}'s parent ${jsonText(f.parent)} is not an operand of view ${V.id}`);
    if (X.onCycle.has(f)) say('parent-operand', fPath(f) + '.parent', [f.id, f.parent], `fragment ${f.id} lies inside itself (its parent ${f.parent})`);
  });
  // contiguous + held: compute bottom-up over acyclic fragments in O(N + G), with exact chain fallback only for cyclic fragments
  const held = new Set(), opCount = new Map(), opMin = new Map(), opMax = new Map(), cycOcc = [];
  for (const o of liveOccs) {
    if (o.parent == null || !liveOp.has(o.parent)) continue;
    const f = X.opOf.get(o.parent), r = liveR.get(o);
    if (X.reachesCycle.has(f)) { cycOcc.push(o); continue; }
    held.add(o.parent);
    opCount.set(o.parent, (opCount.get(o.parent) || 0) + 1);
    if (!opMin.has(o.parent)) opMin.set(o.parent, r);
    opMax.set(o.parent, r);
  }
  let maxD = -1;
  for (const f of X.frags) if (liveFrag(f) && !X.reachesCycle.has(f)) { const d = X.depthMap.get(f); if (d > maxD) maxD = d; }
  const byD = Array.from({ length: maxD + 1 }, () => []);
  for (const f of X.frags) if (liveFrag(f) && !X.reachesCycle.has(f)) byD[X.depthMap.get(f)].push(f);
  const badAcyc = new Map();
  for (let d = maxD; d >= 0; d--) {
    for (const f of byD[d]) {
      let fCount = 0, fMin = Infinity, fMax = -Infinity, prevMax = -1, back = false;
      const seenOp = new Set();
      for (const m of SQ_ARR(f.members)) {
        if (!SQ_OBJ(m) || typeof m.id !== 'string' || seenOp.has(m.id)) continue;
        seenOp.add(m.id);
        if (X.opOf.get(m.id) !== f || !liveOp.has(m.id)) continue;
        const c = opCount.get(m.id) || 0;
        if (!c) continue;
        const lo = opMin.get(m.id), hi = opMax.get(m.id);
        if (lo < prevMax) back = true;
        if (hi > prevMax) prevMax = hi;
        fCount += c;
        if (lo < fMin) fMin = lo;
        if (hi > fMax) fMax = hi;
      }
      const split = fCount > 0 && (fMax - fMin + 1 !== fCount);
      if (split || back) badAcyc.set(f, split);
      if (fCount > 0 && f.parent != null && liveOp.has(f.parent)) {
        const p = f.parent;
        held.add(p);
        opCount.set(p, (opCount.get(p) || 0) + fCount);
        if (!opMin.has(p) || fMin < opMin.get(p)) opMin.set(p, fMin);
        if (!opMax.has(p) || fMax > opMax.get(p)) opMax.set(p, fMax);
      }
    }
  }
  const cycBlock = new Map(), cycBlockOp = new Map();
  for (const o of cycOcc) {
    for (const { f, op } of X.chain(o.parent)) {
      if (!liveOp.has(op)) continue;
      held.add(op);
      if (liveFrag(f) && X.reachesCycle.has(f)) {
        if (!cycBlock.has(f)) { cycBlock.set(f, []); cycBlockOp.set(f, []); }
        cycBlock.get(f).push(o); cycBlockOp.get(f).push(op);
      }
    }
  }
  const badOs = new Map();
  if (badAcyc.size === 1) {
    const [f] = badAcyc.keys();
    const ins = sqFragOps(X, f);
    badOs.set(f, liveOccs.filter(o => ins.has(o.parent)));
  } else if (badAcyc.size > 1) {
    for (const f of badAcyc.keys()) badOs.set(f, []);
    for (const o of liveOccs) {
      for (let p = o.parent; p != null && liveOp.has(p);) {
        const f = X.opOf.get(p);
        if (X.reachesCycle.has(f)) break;
        if (badAcyc.has(f)) badOs.get(f).push(o);
        p = f.parent;
      }
    }
  }
  // contiguous: each fragment's occurrences one run, operand by operand
  X.frags.forEach(f => {
    if (!liveFrag(f)) return;
    if (X.reachesCycle.has(f)) {
      const os = cycBlock.get(f) || [], bos = cycBlockOp.get(f) || [];
      const opIdx = new Map(); SQ_ARR(f.members).forEach((m, idx) => { const id = SQ_OBJ(m) && m.id; if (!opIdx.has(id)) opIdx.set(id, idx); });
      const k = j => opIdx.get(bos[j]) ?? -1;
      const split = os.some((o, j) => j && liveR.get(o) !== liveR.get(os[j - 1]) + 1), back = os.some((o, j) => j && k(j) < k(j - 1));
      if (split || back) say('contiguous', fPath(f), [f.id, ...os.map(o => o.id)], `fragment ${f.id}'s occurrences (${os.map(o => o.id).join(', ')}) are ${split ? 'not one run in edges' : 'not in the order of its operands'}`);
    } else if (badAcyc.has(f)) {
      const os = badOs.get(f) || [], split = badAcyc.get(f);
      say('contiguous', fPath(f), [f.id, ...os.map(o => o.id)], `fragment ${f.id}'s occurrences (${os.map(o => o.id).join(', ')}) are ${split ? 'not one run in edges' : 'not in the order of its operands'}`);
    }
  });
  // message-ends
  liveOccs.filter(o => o.message).forEach(o => { const off = [o.from, o.to].filter(id => !liveCol.has(id));
    if (off.length) say('message-ends', o.path, [o.id, ...off], `${o.id} runs from ${o.from} to ${o.to}, and ${[...new Set(off)].join(' and ')} ${new Set(off).size > 1 ? 'are not lifelines' : 'is not a lifeline'} of view ${V.id}`); });
  out.push(...interactionProblems(model, V, X.w));
  // covers
  liveOccs.filter(o => !o.message).forEach(o => { const cs = SQ_ARR(sqProps(o.el).covers);
    if (!cs.length) return say('covers', o.path + '.props', [o.id], `${o.id} covers no lifeline: drawn across all of them`, 'warning');
    const off = cs.filter(id => !col.has(id));
    if (off.length) return say('covers', o.path + '.props.covers', [o.id, ...off], `${o.id} covers ${off.join(', ')}, not ${off.length > 1 ? 'lifelines' : 'a lifeline'} of view ${V.id}`);
    let lo = Infinity, hi = -Infinity;
    const liveSeen = new Set();
    for (const id of cs) { const idx = col.get(id); if (idx < lo) lo = idx; if (idx > hi) hi = idx; if (liveCol.has(id)) liveSeen.add(id); }
    if (livePref[hi + 1] - livePref[lo] !== liveSeen.size) say('covers', o.path + '.props.covers', [o.id, ...cs], `${o.id} covers ${cs.join(', ')}, which are not next to each other in nodeIds`); });
  // operator, empty
  const holds = id => held.has(id);
  X.frags.forEach(f => { if (!liveFrag(f)) return; const op = sqProps(f).operator, raw = SQ_ARR(f.members), ms = [];
    for (let j = 0; j < raw.length; j++) if (j in raw && SQ_OBJ(raw[j]) && !fragRemoved(raw[j])) ms.push([raw[j], j]);
    // an operator that is not text is said so, with what is drawn, as labelProblem says a label (audit 46)
    if (op != null && typeof op !== 'string' && typeof op !== 'number') say('operator', fPath(f) + '.props.operator', [f.id], `fragment ${f.id} has operator ${jsonText(op)}, which is not text: drawn as ${jsonText(sqOperator(f))}`, 'warning');
    else if (!SQ_OPS.includes(op)) say('operator', fPath(f) + '.props.operator', [f.id], `fragment ${f.id} has ${op === undefined ? 'no operator' : `operator ${jsonText(op)}`}, not one of ${SQ_OPS.join(', ')}: it is drawn by its name`, 'warning');
    else if (['opt', 'loop', 'break'].includes(op) && ms.length !== 1) say('operator', fPath(f) + '.members', [f.id], `fragment ${f.id} is ${op}, which has one operand, not ${ms.length}`, 'warning');
    if (!ms.length || !ms.some(([m]) => holds(m.id))) say('empty', fPath(f), [f.id], `fragment ${f.id} holds nothing: it has no place in time and is drawn at the end of what holds it`, 'warning');
    else ms.forEach(([m, j]) => { if (!holds(m.id)) say('empty', `${fPath(f)}.members[${j}]`, [m.id, f.id], `operand ${m.id} of ${f.id} holds nothing`, 'warning'); }); });
  // view
  if (SQ_OBJ(V.layout) && Object.keys(V.layout).length) say('view', at + '.layout', Object.keys(V.layout), `view ${V.id} pins ${Object.keys(V.layout).join(', ')}: a sequence places its lifelines in nodeIds order, so pins mean nothing`, 'warning');
  if (V.direction != null && V.direction !== 'down') say('view', at + '.direction', [], `view ${V.id} has direction ${jsonText(V.direction)}: a sequence is drawn down`, 'warning');
  return out;
}

/* ---- describe(): the view in words, in time order, nested as it is drawn ---- */
const SQ_VERB = { call: 'calls', async: 'sends to', reply: 'replies to', create: 'creates', delete: 'deletes' };
function sqDescribe(model, viewId) {
  const V = SQ_ARR(model && model.views).find(x => SQ_OBJ(x) && x.id === viewId); if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
  const X = sqIndex(model, V), heads = sqHeads(model, V), H = new Map(heads.map(n => [n.id, n])), nm = id => (H.has(id) ? sqName(H.get(id)) : String(id));
  // the messages drawn: both ends lifelines of the view, as sqInput's rows are drawn (a message to one the view does not list is
  // not, and message-ends says it), numbered as the PDF's Lines table numbers them; a use over the ones it lists (audit 40)
  const drawn = sqDrawn(H);
  const ms = X.occ.filter(o => o.message && drawn(o)), uses = X.occ.filter(o => !o.message).length, n = new Map(ms.map((m, k) => [m.id, k + 1]));
  const count = (k, w) => countOf(k, w);
  const out = [`${labelOr(V.title, V.id)}: a sequence diagram of ${count(heads.length, 'lifeline')}, ${count(ms.length, 'message')}${uses ? `, ${count(uses, 'interaction use')}` : ''} and ${count(X.frags.length, 'combined fragment')}.`];
  if (heads.length) out.push(`Lifelines, left to right: ${heads.map(h => sqHeadText(h) + (sqStereo(h).length ? ` (${sqStereo(h).join(', ')})` : '')).join('; ')}.`);
  const open = [], openAt = new Map(), pads = [''];
  const padOf = k => { while (pads.length <= k) pads.push(pads[pads.length - 1] + '  '); return pads[k]; };
  // a fragment's or an operand's header written once something drawn under it is reached: one holding only a message the
  // view does not draw is not said to hold it (audit 41)
  X.occ.forEach(o => { if (!drawn(o)) return;
    let k = 0;
    const rev = [];
    if (o.parent != null && X.opOf.has(o.parent) && X.reachesCycle.has(X.opOf.get(o.parent))) {
      const c = X.chain(o.parent).reverse();
      while (k < open.length && k < c.length && open[k].op === c[k].op) k++;
      for (let i = c.length - 1; i >= k; i--) rev.push(c[i]);
    } else {
      for (let p = o.parent; p != null && X.opOf.has(p);) {
        const idx = openAt.get(p);
        if (idx !== undefined) { k = idx + 1; break; }
        const f = X.opOf.get(p);
        rev.push({ f, op: p });
        p = f.parent;
      }
    }
    while (open.length > k) openAt.delete(open.pop().op);
    for (let i = rev.length - 1; i >= 0; i--) {
      const item = rev[i], m = X.opEl.get(item.op) || {};
      out.push(`${padOf(open.length)}${sqOperator(item.f) || 'fragment'}${SQ_HAS(m.label) ? ` [${m.label}]` : ''}:`);
      openAt.set(item.op, open.length);
      open.push(item);
    }
    const pad = padOf(open.length), t = sqMsgText(o.el) ? `: ${sqMsgText(o.el)}` : '';
    if (!o.message) { const cs = SQ_ARR(sqProps(o.el).covers).filter(id => H.has(id)); out.push(`${pad}ref ${jsonText(sqName(o.el))}${cs.length ? ` over ${cs.map(nm).join(', ')}` : ''}.`); return; }
    const to = o.from === o.to ? 'itself' : nm(o.to), call = o.sort === 'reply' && n.has(o.replyTo) ? ` (answers ${n.get(o.replyTo)})` : '';
    out.push(`${pad}${n.get(o.id)}. ${nm(o.from)} ${SQ_VERB[o.sort]} ${to}${call}${t}.`); });
  return out.join('\n');
}

/* ---- paths(): in time order (C10). A path from one lifeline to another is a run of messages, each later than the one
   before and sent from the lifeline it reached; a line is on one when `from` reaches its sender before it and its receiver
   reaches `to` after it. Self-messages are left out, as paths() leaves them ---- */
function sqPaths(model, viewId, from, to) {
  const V = SQ_ARR(model && model.views).find(x => SQ_OBJ(x) && x.id === viewId); if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
  const ids = sqHeads(model, V).map(h => h.id), ms = sqDrawnMessages(model, V).filter(o => o.from !== o.to); // drawn ones: none through a lifeline the view does not list (audit 41)
  if (!ids.includes(from) || !ids.includes(to)) return [];
  if (from === to) return [{ type: 'node', id: from, view: viewId }]; // the card alone, as paths() on a map gives it
  const got = new Map([[from, -1]]), left = new Map([[to, Infinity]]);
  ms.forEach((m, i) => { if (got.has(m.from) && !got.has(m.to)) got.set(m.to, i); }); // when each lifeline is first reached
  for (let i = ms.length - 1; i >= 0; i--) { const m = ms[i]; if (left.has(m.to) && !left.has(m.from)) left.set(m.from, i); } // its last chance to reach `to`
  const on = ms.filter((m, i) => got.get(m.from) < i && left.get(m.to) > i), at = new Set(on.flatMap(m => [m.from, m.to]));
  return on.length ? [...ids.filter(id => at.has(id)).map(id => ({ type: 'node', id, view: viewId })), ...on.map(m => ({ type: 'edge', ids: [m.id], view: viewId }))] : [];
}

/* ---- the gesture hooks (notes/stage-3.md §5.1, §5.2). Each takes the model and the view (or its id) and returns the
   commands of one transaction, null to leave the gesture to the canvas's default, or { error } for the hint line. A
   transaction that would add an error the model did not have is never returned: { error } names the rule (S5) ---- */
function sqNewId(model, base, more = []) { // the base and the first number free in the model: 'm11', 'f3'
  const used = new Set(more); usedIds(model, used);
  const b = String(base).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'el'; let k = 1; while (['', '.1', '.2'].some(x => used.has(b + k + x))) k++; return b + k; // a fragment's operands free too
}
const sqErr = message => ({ error: message });
const sqErrKey = (p, vKey = null) => `${vKey != null ? vKey + '|' : ''}${p.rule}|${[...p.ids].sort().join()}`;
// fallback when communication/timing modules are not registered (isolated sequence.js unit tests)
function sqSiblingParentCheck(model, v) {
  const out = [], edgeMap = new Map();
  for (const e of SQ_ARR(model && model.edges)) if (SQ_OBJ(e) && typeof e.id === 'string' && !edgeMap.has(e.id)) edgeMap.set(e.id, e);
  const list = [...new Set(SQ_ARR(v.edges).map(x => (typeof x === 'string' ? edgeMap.get(x) : x)))].filter(e => SQ_OBJ(e) && typeof e.id === 'string');
  if (v.diagram === 'uml.timing') {
    for (const m of list) if (m.type === 'uml.Message' && m.parent != null) {
      out.push({ level: 'error', rule: 'timing-kinds', ids: [m.id, m.parent], message: `timing-kinds: message ${m.id} has parent ${jsonText(m.parent)}: a timing diagram has no owner boxes` });
    }
  } else if (v.diagram === 'uml.communication') {
    const shown = new Set(SQ_ARR(v.nodeIds));
    for (const e of list) if (e.parent != null && (e.type === 'uml.Message' || (e.type === 'uml.Connector' && shown.has(e.from) && shown.has(e.to)))) {
      out.push({ level: 'error', rule: 'communication-kinds', ids: [e.id, e.parent], message: `communication-kinds: ${e.id} has parent ${jsonText(e.parent)}: a communication diagram has no owner boxes` });
    }
  }
  return out;
}
function sqTouchesSibling(model, V, commands) {
  const shared = new Set();
  const collect = xs => { for (const q = [...SQ_ARR(xs)], seen = new Set(); q.length;) { const x = q.pop();
    if (!SQ_OBJ(x) || typeof x.id !== 'string' || seen.has(x)) continue;
    seen.add(x); shared.add(x.id);
    for (const m of SQ_ARR(x.members)) q.push(m); } };
  const ownSet = new Set(SQ_ARR(V.nodes).filter(SQ_OBJ));
  collect(SQ_ARR(model.nodes).filter(n => !ownSet.has(n)));
  collect(model.edges);
  return commands.some(c => {
    if (!SQ_OBJ(c)) return true;
    if (c.view != null && c.view !== V.id) return true;
    if (c.op === 'reparent' || c.op === 'delete' || c.op === 'set') return shared.has(c.id) || (c.parent != null && shared.has(c.parent));
    if (c.op === 'move') return c.owner != null && shared.has(c.owner);
    if (c.op === 'add' || c.op === 'hide' || c.op === 'show') return false;
    return true;
  });
}
// the commands, unless they throw or bring an error the view (or any sibling view) did not have
function sqCheckGuard(model, V, commands, preNext = null) {
  if (!Array.isArray(commands) || !commands.length) return { res: commands, next: null };
  let next; try { next = preNext ? preNext() : apply(model, commands); } catch (x) { return { res: sqErr(String(x && x.message || x)), next: null }; }
  if (SQ_ARR(model.views).length <= 1 || !sqTouchesSibling(model, V, commands)) {
    const was = new Set(sqProblems(model, V).filter(p => p.level === 'error').map(p => sqErrKey(p)));
    const bad = sqProblems(next, sqView(next, V.id)).find(p => p.level === 'error' && !was.has(sqErrKey(p)));
    return bad ? { res: sqErr(bad.message), next: null } : { res: commands, next };
  }
  const vOwn = new Set(SQ_ARR(V.nodes).filter(n => SQ_OBJ(n) && typeof n.id === 'string' && SQ_ARR(model.nodes).includes(n)).map(n => n.id));
  const errs = m => withValidatePass(() => {
    const base = vOwn.size ? { ...m, nodes: SQ_ARR(m.nodes).filter(n => !SQ_OBJ(n) || !vOwn.has(n.id)) } : m;
    const seen1 = new Set(), out = [];
    SQ_ARR(m.views).forEach((v, vi) => {
      if (!SQ_OBJ(v)) return;
      const active = v.id === V.id;
      let ps;
      if (active) ps = sqProblems(m, v);
      else {
        const T = typeof v.diagram === 'string' ? diagramOf(v) : null;
        if (T && typeof T.validate === 'function') {
          if (T.validate.length < 2) { if (!seen1.has(T)) { seen1.add(T); ps = T.validate(base); } else ps = []; }
          else ps = T.validate(base, v);
        } else if (v.diagram === 'uml.sequence') ps = sqProblems(base, v);
        else if (v.diagram === 'uml.communication' || v.diagram === 'uml.timing') ps = sqSiblingParentCheck(base, v);
        else ps = [];
      }
      const vKey = v.id != null ? String(v.id) : `#${vi}`;
      for (const p of SQ_ARR(ps)) if (SQ_OBJ(p) && p.level === 'error') out.push({ key: sqErrKey(p, vKey), message: p.message });
    });
    return out;
  });
  const was = new Set(errs(model).map(e => e.key));
  const bad = errs(next).find(e => !was.has(e.key));
  return bad ? { res: sqErr(bad.message), next: null } : { res: commands, next };
}
const sqGuard = (model, V, commands) => sqCheckGuard(model, V, commands).res;
// the slots of a view (layoutTimeAxis's): their index and parent do not hang on any size
const sqSlots = (model, V, X) => layoutTimeAxis(sqInput(model, V, X)).slots;
// an occurrence's or a fragment's run in edges: { lo, hi, ids, parent, inside (the operands in it) }, or { error }
function sqRunOf(X, V, id) {
  const o = X.byId.get(id); if (o) return { lo: o.i, hi: o.i, ids: [o.id], parent: o.parent ?? null, inside: new Set() };
  const f = X.F.get(id); if (!f) return sqErr(`${id} is not a message, an interaction use or a fragment of view ${V.id}`);
  const inside = sqFragOps(X, f), os = X.occ.filter(x => inside.has(x.parent));
  if (os.some((x, j) => j && x.i !== os[j - 1].i + 1)) return sqErr(`fragment ${f.id}'s occurrences are not one run in time: move them together first`);
  return { lo: os.length ? os[0].i : null, hi: os.length ? os[os.length - 1].i : null, ids: os.map(x => x.id), parent: f.parent ?? null, inside };
}
// the commands that put a run at a slot { index, parent }: one move per occurrence it holds, in order, then a reparent
function sqPut(V, id, R, at, el) {
  if (R.inside.has(at.parent)) return sqErr(`${id} cannot move into itself`);
  const t = Number.isInteger(at.index) ? Math.max(0, Math.min(SQ_ARR(V.edges).length, at.index)) : SQ_ARR(V.edges).length, out = [];
  if (R.lo != null) {
    if (t > R.lo && t <= R.hi) return sqErr(`${id} cannot move into itself`);
    if (t > R.hi + 1) R.ids.forEach(x => out.push({ op: 'move', id: x, view: V.id, index: t - 1 }));
    else if (t < R.lo) R.ids.forEach((x, k) => out.push({ op: 'move', id: x, view: V.id, index: t + k }));
  }
  if ((el.parent ?? null) !== (at.parent ?? null)) out.push({ op: 'reparent', id, parent: at.parent ?? null });
  return out;
}

/* connect(model, view, from, to, at, line): a new message from `from` to `to` (the same lifeline: a self-message) at the
   slot `at` ({ index, parent }; null: the end), with the picked entry's props. A reply answers the latest unanswered call
   back along it (interaction.js's replyCallFor) */
function sqConnect(model, view, from, to, at, line) {
  const V = sqView(model, view); if (!V) return null;
  const ids = SQ_ARR(V.nodeIds), props = { ...(SQ_OBJ(line && line.props) ? copyOf(line.props) : {}) };
  if (!ids.includes(from) || !ids.includes(to)) return sqErr(`a message joins two lifelines of view ${V.id}`);
  const sort = SQ_SORTS.includes(props.sort) ? props.sort : (props.sort = 'call');
  if (from === to && (sort === 'create' || sort === 'delete')) return sqErr(`a lifeline does not ${sort} itself`);
  const slot = SQ_OBJ(at) ? at : { index: SQ_ARR(V.edges).length, parent: null };
  if (sort === 'reply') { const c = replyCallFor(model, V, from, to, slot); if (c != null) props.replyTo = c; }
  const element = { id: sqNewId(model, 'm'), type: (line && typeof line.type === 'string' && line.type) || 'uml.Message', from, to, ...(slot.parent != null ? { parent: slot.parent } : {}), props };
  return sqGuard(model, V, [...(Array.isArray(V.edges) ? [] : [{ op: 'set', view: V.id, path: 'edges', value: [] }]), { op: 'add', element, view: V.id, index: slot.index ?? SQ_ARR(V.edges).length, in: 'view' }]);
}

// a lifeline dropped at x: its place in nodeIds, among the other heads as laid out in the default measure. The canvas passes
// col, its count of heads drawn left of the drop in the host's font, which wins: the two layouts can differ by more than a gap
const sqColAt = (model, V, id, x) => layoutTimeAxis(sqInput(model, V)).heads.filter(h => h.id !== id && h.x + h.w / 2 < x).length;

/* moveTo(model, view, id, at): a message, a use or a fragment to the slot `at`, or one slot up or down with at = { by: [0, ±1] }
   (Alt + Up/Down); a lifeline one place left or right with { by: [±1, 0] } (Alt + Left/Right), or to its place in nodeIds
   with { index }, or to the place nearest a drop's point { pt: [x, y], col } (a drag sideways; col, the canvas's count of
   heads drawn left of pt, when given); an operand one place up or down
   among its fragment's (the member list's Alt + Up/Down), or to its place with { index }: a move of the member, then one
   move per occurrence it holds, so edges follows the new order. A slot the canvas passes (it has a y, or a drop's pt) is
   never read as a place in nodeIds or members. Anything else: null */
function sqMoveTo(model, view, id, at) {
  const V = sqView(model, view); if (!V || !SQ_OBJ(at)) return null;
  const by = Array.isArray(at.by) ? at.by : null, ids = SQ_ARR(V.nodeIds), pt = Array.isArray(at.pt) ? at.pt : null, slot0 = !!pt || Number.isFinite(at.y);
  const place = () => (!slot0 && Number.isInteger(at.index) ? at.index : null);
  // a key press steps past the next lifeline drawn, never an id in nodeIds that draws none (audit 41)
  const step = () => { const hs = sqHeads(model, V).map(n => n.id), p = hs.indexOf(id), k = p < 0 ? null : hs[p + Math.sign(by[0])];
    return p < 0 ? ids.indexOf(id) + Math.sign(by[0]) : k == null ? -1 : ids.indexOf(k); };
  if (ids.includes(id)) { const i = ids.indexOf(id), j = by ? (by[1] ? null : step()) : pt ? (Number.isInteger(at.col) ? at.col : sqColAt(model, V, id, +pt[0])) : place();
    if (j == null) return null; if (j < 0 || j >= ids.length || j === i) return [];
    return sqGuard(model, V, [{ op: 'move', id, view: V.id, index: j }]); }
  const X = sqIndex(model, V);
  if (X.opOf.has(id)) { // an operand among its fragment's operands: { by: [0, ±1] } or { index }; edges follows (contiguous)
    const f = X.opOf.get(id), mem = SQ_ARR(f.members), rawOps = mem.filter(SQ_OBJ), ops = rawOps.map(o => o.id), k = ops.indexOf(id);
    const j = by ? (by[0] ? null : k + Math.sign(by[1])) : place();
    if (j == null) return null; if (j < 0 || j >= ops.length || j === k) return [];
    const R = sqRunOf(X, V, f.id); if (R.error) return R;
    const mine = opId => sqOpOccs(X, opId).map(x => x.i), now = mine(id);
    const out = [{ op: 'move', id, index: mem.indexOf(rawOps[j]) }], past = ops.slice(Math.min(j, k + 1), Math.max(j + 1, k)).flatMap(mine); // what it passes
    const es = SQ_ARR(V.edges);
    if (now.length && past.length) { const ids = now.map(i => (typeof es[i] === 'string' ? es[i] : es[i].id));
      if (j < k) ids.forEach((x, p) => out.push({ op: 'move', id: x, view: V.id, index: past[0] + p }));
      else ids.forEach(x => out.push({ op: 'move', id: x, view: V.id, index: past[past.length - 1] })); }
    return sqGuard(model, V, out); }
  const R = sqRunOf(X, V, id); if (R.error) return R;
  const el = X.byId.has(id) ? X.byId.get(id).el : X.F.get(id);
  let slot = at;
  if (by) { if (!by[1] || by[0]) return null; // sideways: nothing for an occurrence
    if (R.lo == null) return sqErr(`fragment ${id} holds nothing: it has no place in time to move from`);
    // from the run's own slot in its parent (before it going up, after it going down) to the next one that is another place.
    // A fragment that holds nothing but the run is skipped: once the run leaves, it has no place in time (it is drawn at
    // its parent's end), so stepping into it would only step back out
    const all = sqSlots(model, V, X), P = R.parent, mine = new Set(R.ids), gone = new Set(), hasOther = new Set(), q = [];
    for (const o of X.occ) {
      if (!mine.has(o.id) && o.parent != null && X.opOf.has(o.parent)) {
        const pf = X.opOf.get(o.parent);
        if (!hasOther.has(pf)) { hasOther.add(pf); q.push(pf); }
      }
    }
    for (let qi = 0; qi < q.length; qi++) {
      const pf = q[qi];
      if (pf.parent != null && X.opOf.has(pf.parent)) {
        const upF = X.opOf.get(pf.parent);
        if (!hasOther.has(upF)) { hasOther.add(upF); q.push(upF); }
      }
    }
    X.frags.forEach(f => { if (!hasOther.has(f)) SQ_ARR(f.members).forEach(m => SQ_OBJ(m) && gone.add(m.id)); });
    const here = by[1] < 0 ? R.lo : R.hi + 1, k = by[1] < 0 ? all.findIndex(s => s.parent === P && s.index === here) : all.findLastIndex(s => s.parent === P && s.index === here);
    slot = undefined; if (k < 0) return [];
    for (let j = k + Math.sign(by[1]); j >= 0 && j < all.length; j += Math.sign(by[1])) { const s = all[j];
      if (!gone.has(s.parent) && !(s.parent === P && s.index === here)) { slot = s; break; } }
    if (!slot) return []; }
  return sqGuard(model, V, sqPut(V, id, R, slot, el));
}

/* wrap(model, view, ids, kind): a new fragment of operator `kind` round a run of occurrences (and fragments) that share a
   parent and lie next to each other in time: it is added with one operand (an alt with two, the second "else"), and each
   item of the run moves into its first operand */
function sqWrap(model, view, ids, kind) {
  const V = sqView(model, view); if (!V) return null;
  if (!SQ_OPS.includes(kind)) return sqErr(`a fragment's operator is one of ${SQ_OPS.join(', ')}, not ${jsonText(kind)}`);
  const X = sqIndex(model, V), sel = [...new Set(SQ_ARR(ids))]; if (!sel.length) return sqErr('select the messages to wrap first');
  const runs = sel.map(id => [id, sqRunOf(X, V, id)]), bad = runs.find(([, r]) => r.error); if (bad) return bad[1];
  const P = runs[0][1].parent; if (runs.some(([, r]) => r.parent !== P)) return sqErr('what is wrapped lies in one place: these lie in different operands');
  const lo = Math.min(...runs.map(([, r]) => r.lo ?? Infinity)), hi = Math.max(...runs.map(([, r]) => r.hi ?? -Infinity)), items = new Set(sel);
  // each occurrence of the run is selected, or lies in a fragment of P that lies in the run
  for (const o of X.occ.filter(x => x.i >= lo && x.i <= hi)) {
    if (o.parent === P) { if (!items.has(o.id)) return sqErr(`${o.id} lies between what is selected: select it too, or a run with nothing between`); continue; }
    const c = X.chain(o.parent).find(x => (x.f.parent ?? null) === P); if (!c) return sqErr(`${o.id} lies between what is selected, in another place`);
    const r = sqRunOf(X, V, c.f.id); if (r.error || r.lo < lo || r.hi > hi) return sqErr(`fragment ${c.f.id} lies only partly in the run`);
    items.add(c.f.id); }
  const fid = sqNewId(model, 'f'), members = [{ id: `${fid}.1`, type: 'uml.InteractionOperand' }, ...(kind === 'alt' ? [{ id: `${fid}.2`, type: 'uml.InteractionOperand', label: 'else' }] : [])];
  const element = { id: fid, type: 'uml.CombinedFragment', ...(P != null ? { parent: P } : {}), props: { operator: kind }, members };
  return sqGuard(model, V, [{ op: 'add', element, view: V.id, in: 'view' }, ...[...items].map(id => ({ op: 'reparent', id, parent: members[0].id }))]);
}

/* add(model, view, entry, label, at): the palette and N. A lifeline is a model node, placed after the last lifeline selected
   (at.sel, the ids the canvas has selected) or the one `at.after` names, else last, and each use that covers both lifelines
   beside it covers it too; an interaction use goes in the view at the slot `at`, covering the lifelines selected and those
   between them, else `at.covers`, else every lifeline */
function sqAdd(model, view, entry, label, at) {
  const V = sqView(model, view), type = SQ_OBJ(entry) ? entry.type : null; if (!V) return null;
  const ids = SQ_ARR(V.nodeIds), t = SQ_HAS(label) ? String(label) : null, js = SQ_ARR(SQ_OBJ(at) && at.sel).map(x => ids.indexOf(x)).filter(j => j >= 0);
  if (type === 'uml.Lifeline') { const i = js.length ? js[js.length - 1] : SQ_OBJ(at) ? ids.indexOf(at.after) : -1, id = sqNewId(model, t || 'lifeline');
    // a use that covers both its neighbours covers it too, so covers stays next to each other
    const grow = i < 0 || i + 1 >= ids.length ? [] : sqIndex(model, V).occ.filter(o => !o.message && [ids[i], ids[i + 1]].every(x => SQ_ARR(sqProps(o.el).covers).includes(x)))
      .map(o => ({ op: 'set', id: o.id, path: 'props.covers', value: sqProps(o.el).covers.flatMap(x => (x === ids[i] ? [x, id] : [x])) }));
    return sqGuard(model, V, [{ op: 'add', element: { id, type, ...(t ? { label: t } : {}) }, view: V.id, index: i < 0 ? ids.length : i + 1 }, ...grow]); }
  if (type === 'uml.InteractionUse') { const slot = SQ_OBJ(at) && Number.isInteger(at.index) ? at : { index: SQ_ARR(V.edges).length, parent: null };
    const covers = js.length ? ids.slice(Math.min(...js), Math.max(...js) + 1) : SQ_ARR(SQ_OBJ(at) && at.covers).length ? [...at.covers] : [...ids];
    return sqGuard(model, V, [...(Array.isArray(V.edges) ? [] : [{ op: 'set', view: V.id, path: 'edges', value: [] }]), { op: 'add', element: { id: sqNewId(model, 'ref'), type, ...(t ? { label: t } : {}), ...(slot.parent != null ? { parent: slot.parent } : {}), props: { covers } }, view: V.id, index: slot.index, in: 'view' }]); }
  return null;
}

/* remove(model, view, ids, fromModel): Delete (fromModel false) takes a lifeline out of this view (hide, which takes its
   messages with it, after a set that drops it from each use's covers); Shift + Delete deletes it from the model. A message,
   a use or a fragment lives in the view: either deletes it (a call's replies go with it; a fragment's content stays). An
   operand's content moves to just after its fragment before it goes (S6); the last operand, or all of them at once, takes
   its fragment. With a lifeline among what goes, the commands come as { commands, say }: say, for the hint line, counts the
   messages that go with it */
/* owner(model, view, id, parent): a lifeline has no owner (clearing a malformed parent is left to the default); an operand
   belongs to its fragment; an occurrence or fragment moves to a contiguous slot in the target operand (or outside at top level) */
function sqOwnerSlots(X, V, id, R, parent) {
  const mine = new Set(R.ids), occOf = opId => sqOpOccs(X, opId).filter(o => !mine.has(o.id)), cands = [];
  if (parent == null) {
    const c = X.chain(R.parent), topF = c.length ? c[c.length - 1].f : null, topR = topF ? sqRunOf(X, V, topF.id) : null;
    if (topR && !topR.error && topR.hi != null) cands.push(topR.hi + 1, topR.lo);
    else cands.push(SQ_ARR(V.edges).length);
    return [...new Set(cands)];
  }
  for (let op = parent, seen = new Set(); op != null && X.opOf.has(op);) {
    const inside = occOf(op);
    if (inside.length) { cands.push(inside[inside.length - 1].i + 1, inside[0].i); break; }
    const cf = X.opOf.get(op), ops = SQ_ARR(cf.members).filter(SQ_OBJ).map(m => m.id), pos = ops.indexOf(op);
    if (seen.has(cf)) break;
    seen.add(cf);
    const prev = pos > 0 ? ops.slice(0, pos).flatMap(occOf).sort((a, b) => a.i - b.i) : [];
    const next = pos >= 0 && pos + 1 < ops.length ? ops.slice(pos + 1).flatMap(occOf).sort((a, b) => a.i - b.i) : [];
    if (prev.length) cands.push(prev[prev.length - 1].i + 1);
    if (next.length) cands.push(next[0].i);
    if (prev.length || next.length) break;
    if (R.parent != null && X.opOf.get(R.parent) === cf && R.lo != null) { cands.push(R.lo); break; }
    op = cf.parent;
  }
  if (!cands.length) cands.push(R.lo != null ? R.lo : SQ_ARR(V.edges).length);
  return [...new Set(cands)];
}
function sqOwner(model, view, id, parent) {
  const V = sqView(model, view); if (!V) return null;
  const X = sqIndex(model, V);
  if (X.opOf.has(id)) return sqErr('An operand belongs to its combined fragment');
  if (X.byId.has(id) || X.F.has(id)) {
    const el = X.byId.has(id) ? X.byId.get(id).el : X.F.get(id), p = parent ?? null;
    if ((el.parent ?? null) === p) return [];
    if (p != null && !X.opOf.has(p)) return sqErr(`parent-operand: ${id}'s parent ${jsonText(parent)} is not an operand of view ${V.id}`);
    const R = sqRunOf(X, V, id); if (R.error) return R;
    let firstErr = null;
    for (const index of sqOwnerSlots(X, V, id, R, p)) {
      const cmds = sqPut(V, id, R, { index, parent: p }, el);
      if (!Array.isArray(cmds)) return cmds;
      const guarded = sqGuard(model, V, cmds);
      if (Array.isArray(guarded)) return guarded;
      if (!firstErr) firstErr = guarded;
    }
    return firstErr || sqErr(`parent-operand: ${id} cannot move to ${jsonText(parent)}`);
  }
  const nodes = new Map(); [...SQ_ARR(V.nodes), ...SQ_ARR(model.nodes)].forEach(n => { if (SQ_OBJ(n) && typeof n.id === 'string' && !nodes.has(n.id)) nodes.set(n.id, n); });
  const n = nodes.get(id); if (!n) return null;
  if ((n.parent ?? null) === (parent ?? null)) return [];
  return parent == null ? null : sqErr('parent-operand: a lifeline has no owner');
}

function sqRemove(model, view, ids, fromModel) {
  const V = sqView(model, view); if (!V) return null;
  const X = sqIndex(model, V), lifelines = SQ_ARR(V.nodeIds), lifelineSet = new Set(lifelines), sel = new Set(SQ_ARR(ids));
  // every operand of a fragment selected, or the fragment itself too: the fragment goes instead (its content stays, as an unwrap)
  const whole = id => { const f = X.opOf.get(id); return f && (sel.has(f.id) || SQ_ARR(f.members).filter(SQ_OBJ).every(m => sel.has(m.id))) ? f.id : id; };
  const remIds = [...new Set([...sel].map(whole))];
  const mIds = new Set(), own = new Set(), memIds = new Set(), at = new Map();
  const reg = (x0, isModel, isMem0) => {
    for (const s = [[x0, isMem0]], seen = new Set(); s.length;) {
      const [x, isMem] = s.pop();
      if (!SQ_OBJ(x) || typeof x.id !== 'string' || seen.has(x)) continue;
      seen.add(x);
      if (isModel) mIds.add(x.id);
      else if (!mIds.has(x.id)) own.add(x.id);
      if (isMem) memIds.add(x.id);
      if (!at.has(x.id)) at.set(x.id, x);
      for (const m of SQ_ARR(x.members)) s.push([m, true]);
    }
  };
  SQ_ARR(model && model.nodes).forEach(n => reg(n, true, false));
  SQ_ARR(model && model.edges).forEach(e => reg(e, true, false));
  SQ_ARR(V.nodes).forEach(n => reg(n, false, false));
  SQ_ARR(V.edges).forEach(e => reg(e, false, false));
  const vEdgeRef = new Set(SQ_ARR(V.edges).map(x => (typeof x === 'string' ? x : SQ_OBJ(x) && typeof x.id === 'string' ? x.id : null)).filter(Boolean));
  const holdsSubjBase = umlHoldsSubject(at, V.subject);
  const holdsSubj = id => V.subject != null && !own.has(id) && (at.has(id) ? holdsSubjBase(id) : id === V.subject);
  const going = new Set(), goneNodes = new Set(), removedHeads = new Set(), keptSubj = [], off = [], plan = [];
  for (const id of remIds) {
    const f = X.opOf.get(id);
    if (fromModel) {
      if (lifelineSet.has(id) || own.has(id) || mIds.has(id)) goneNodes.add(id);
      if (lifelineSet.has(id)) { going.add(id); removedHeads.add(id); }
      if (f && SQ_ARR(f.members).filter(SQ_OBJ).length > 1) plan.push(['multiOp', id]);
      else plan.push(['delete', f ? f.id : id]);
      continue;
    }
    if (f) {
      if (SQ_ARR(f.members).filter(SQ_OBJ).length > 1) plan.push(['multiOp', id]);
      else plan.push(['delete', f.id]);
    } else if (X.F.has(id)) {
      plan.push(['delete', id]);
    } else if (lifelineSet.has(id)) {
      if (own.has(id)) { going.add(id); goneNodes.add(id); removedHeads.add(id); plan.push(['delete', id]); }
      else if (holdsSubj(id)) keptSubj.push(id);
      else { going.add(id); goneNodes.add(id); removedHeads.add(id); plan.push(['hideNode', id]); }
    } else if (own.has(id)) {
      if (at.get(id)?.from == null && at.get(id)?.to == null) goneNodes.add(id);
      plan.push(['delete', id]);
    } else if (holdsSubj(id)) {
      keptSubj.push(id);
    } else if (!memIds.has(id) && vEdgeRef.has(id)) {
      plan.push(['hideEdge', id]); off.push(id);
    }
  }
  const goneDirect = new Set(plan.map(([, id]) => id));
  // every occurrence going directly, with its lifeline, or as a reply to one that goes never receives a stale move before its delete/hide
  const occByReply = new Map(), goneOcc = new Set(), goneQ = [];
  for (const o of X.occ) {
    if (o.message && o.replyTo != null) {
      let list = occByReply.get(o.replyTo);
      if (!list) occByReply.set(o.replyTo, list = []);
      list.push(o);
    }
    if (goneDirect.has(o.id) || (o.message && (goneNodes.has(o.from) || goneNodes.has(o.to)))) {
      if (!goneOcc.has(o.id)) { goneOcc.add(o.id); goneQ.push(o.id); }
    }
  }
  for (let qi = 0; qi < goneQ.length; qi++) {
    for (const o of occByReply.get(goneQ[qi]) || []) {
      if (!goneOcc.has(o.id)) { goneOcc.add(o.id); goneQ.push(o.id); }
    }
  }
  // a fragment's covers lose every lifeline that goes, in one set: two lifelines of one fragment, or one hidden and one of the view's own
  // deleted, set it once, not each the other's back (audit 25)
  const covered = new Set(), moves = [], sets = [], hides = [], deletes = [], multiOps = [];
  let usesByLine = null;
  if (plan.some(([k]) => k === 'hideNode')) {
    usesByLine = new Map();
    for (const o of X.occ) {
      if (o.message || goneOcc.has(o.id)) continue;
      for (const lid of SQ_ARR(sqProps(o.el).covers)) {
        let a = usesByLine.get(lid);
        if (!a) usesByLine.set(lid, a = []);
        a.push(o);
      }
    }
  }
  for (const [kind, id] of plan) {
    if (kind === 'hideNode') {
      for (const o of usesByLine.get(id) || []) {
        if (covered.has(o.id)) continue;
        covered.add(o.id);
        sets.push({ op: 'set', id: o.id, path: 'props.covers', value: sqProps(o.el).covers.filter(x => !going.has(x)) });
      }
      hides.push({ op: 'hide', id, view: V.id });
    } else if (kind === 'hideEdge') {
      hides.push({ op: 'hide', id, view: V.id });
    } else if (kind === 'multiOp') {
      multiOps.push(id); deletes.push({ op: 'delete', id });
    } else {
      deletes.push({ op: 'delete', id });
    }
  }
  // move surviving content of removed multi-operand operands innermost-first, before any sets, hides, or deletes run
  let preMovesEdges = null;
  if (multiOps.length) {
    multiOps.sort((a, b) => (X.depthMap.get(X.opOf.get(b)) ?? 0) - (X.depthMap.get(X.opOf.get(a)) ?? 0));
    if (X.reachesCycle.size) {
      let curM = model, curV = V, curX = X;
      for (const opId of multiOps) {
        const cf = curX.opOf.get(opId); if (!cf) continue;
        const R = sqRunOf(curX, curV, cf.id); if (R.error) return R;
        const mine = sqOpOccs(curX, opId).filter(o => !goneOcc.has(o.id)).map(o => o.id);
        const last = mine.length ? curX.byId.get(mine[mine.length - 1]) : null;
        if (last && last.i !== R.hi) {
          const step = mine.map(x => ({ op: 'move', id: x, view: V.id, index: R.hi }));
          moves.push(...step);
          if (multiOps.length > 1) { curM = apply(curM, step); curV = sqView(curM, V.id); curX = sqIndex(curM, curV); }
        }
      }
    } else {
      const occ = X.occ, M = occ.length, rAtI = new Map();
      const opMinI = new Map(), opMaxI = new Map(), opCnt = new Map(), opItems = new Map();
      for (let r = 0; r < M; r++) {
        const o = occ[r];
        rAtI.set(o.i, r);
        if (o.parent == null || !X.opOf.has(o.parent)) continue;
        const p = o.parent;
        if (!opMinI.has(p)) opMinI.set(p, o.i);
        opMaxI.set(p, o.i);
        opCnt.set(p, (opCnt.get(p) || 0) + 1);
        let list = opItems.get(p);
        if (!list) opItems.set(p, list = []);
        list.push({ isFrag: false, r, i: o.i });
      }
      let maxD = -1;
      for (const f of X.frags) { const d = X.depthMap.get(f); if (d > maxD) maxD = d; }
      const byD = Array.from({ length: maxD + 1 }, () => []);
      for (const f of X.frags) byD[X.depthMap.get(f)].push(f);
      const fContig = new Map(), fMaxI = new Map(), fFirst = new Map(), fLast = new Map();
      for (let d = maxD; d >= 0; d--) {
        for (const f of byD[d]) {
          let fMin = Infinity, fMax = -Infinity, fCnt = 0;
          const seenOp = new Set();
          for (const m of SQ_ARR(f.members)) {
            if (!SQ_OBJ(m) || typeof m.id !== 'string' || seenOp.has(m.id)) continue;
            seenOp.add(m.id);
            if (X.opOf.get(m.id) !== f) continue;
            const c = opCnt.get(m.id) || 0;
            if (!c) continue;
            const lo = opMinI.get(m.id), hi = opMaxI.get(m.id);
            fCnt += c;
            if (lo < fMin) fMin = lo;
            if (hi > fMax) fMax = hi;
          }
          const contig = fCnt === 0 || (fMax - fMin + 1 === fCnt);
          fContig.set(f.id, contig);
          if (fCnt > 0) {
            fMaxI.set(f.id, fMax);
            if (contig) {
              fFirst.set(f.id, rAtI.get(fMin));
              fLast.set(f.id, rAtI.get(fMax));
            }
            if (f.parent != null && X.opOf.has(f.parent)) {
              const p = f.parent;
              opCnt.set(p, (opCnt.get(p) || 0) + fCnt);
              if (!opMinI.has(p) || fMin < opMinI.get(p)) opMinI.set(p, fMin);
              if (!opMaxI.has(p) || fMax > opMaxI.get(p)) opMaxI.set(p, fMax);
              let list = opItems.get(p);
              if (!list) opItems.set(p, list = []);
              list.push({ isFrag: true, id: f.id, i: fMin });
            }
          }
        }
      }
      const prev = new Int32Array(M), next = new Int32Array(M);
      for (let r = 0; r < M; r++) { prev[r] = r - 1; next[r] = r + 1 < M ? r + 1 : -1; }
      const sortedOps = new Set();
      let head = M > 0 ? 0 : -1;
      for (const opId of multiOps) {
        const cf = X.opOf.get(opId); if (!cf) continue;
        if (!fContig.get(cf.id)) return sqErr(`fragment ${cf.id}'s occurrences are not one run in time: move them together first`);
        if (!fLast.has(cf.id)) continue;
        const items = opItems.get(opId);
        if (!items || !items.length) continue;
        if (items.length > 1 && !sortedOps.has(opId)) { sortedOps.add(opId); items.sort((a, b) => a.i - b.i); }
        const mine = [];
        for (const item of items) {
          if (!item.isFrag) {
            if (!goneOcc.has(occ[item.r].id)) mine.push(item.r);
          } else if (fFirst.has(item.id)) {
            const stop = fLast.get(item.id);
            for (let cur = fFirst.get(item.id); cur !== -1;) {
              if (!goneOcc.has(occ[cur].id)) mine.push(cur);
              if (cur === stop) break;
              cur = next[cur];
            }
          }
        }
        const oldLast = fLast.get(cf.id);
        if (mine.length && mine[mine.length - 1] !== oldLast) {
          const hi = fMaxI.get(cf.id);
          for (const r of mine) moves.push({ op: 'move', id: occ[r].id, view: V.id, index: hi });
          let target = oldLast;
          for (const r of mine) {
            if (r === target) { target = r; continue; }
            if (r === head) head = next[r];
            if (r === fFirst.get(cf.id)) {
              const nr = next[r];
              for (let p = cf; p; p = p.parent != null ? X.opOf.get(p.parent) : null) {
                if (fFirst.get(p.id) === r) fFirst.set(p.id, nr); else break;
              }
            }
            const pr = prev[r], nr = next[r];
            if (pr !== -1) next[pr] = nr;
            if (nr !== -1) prev[nr] = pr;
            const nt = next[target];
            next[target] = r; prev[r] = target;
            next[r] = nt;
            if (nt !== -1) prev[nt] = r;
            target = r;
          }
          for (let p = cf; p; p = p.parent != null ? X.opOf.get(p.parent) : null) {
            if (fLast.get(p.id) === oldLast) fLast.set(p.id, target); else break;
          }
        }
      }
      if (moves.length > 1 && Array.isArray(V.edges)) {
        const rawE = V.edges, seenE = new Set();
        let dup = false;
        for (const x of rawE) {
          const eid = typeof x === 'string' ? x : SQ_OBJ(x) && typeof x.id === 'string' ? x.id : null;
          if (eid != null) { if (seenE.has(eid)) { dup = true; break; } seenE.add(eid); }
        }
        if (!dup) {
          preMovesEdges = rawE.slice();
          let cur = head, k = 0;
          while (cur !== -1) { preMovesEdges[occ[k++].i] = rawE[occ[cur].i]; cur = next[cur]; }
        }
      }
    }
  }
  // a call taken off the view takes its replies with it, as its delete does (one the view lists by id leaves it, one it holds goes)
  const offQ = [...off], seenReply = new Set();
  for (let qi = 0; qi < offQ.length; qi++) {
    for (const o of occByReply.get(offQ[qi]) || []) {
      if (goneDirect.has(o.id) || seenReply.has(o.id)) continue;
      seenReply.add(o.id);
      if (!own.has(o.id) && vEdgeRef.has(o.id)) { hides.push({ op: 'hide', id: o.id, view: V.id }); off.push(o.id); offQ.push(o.id); }
      else if (own.has(o.id)) { deletes.push({ op: 'delete', id: o.id }); offQ.push(o.id); }
    }
  }
  const restCmds = [...sets, ...hides, ...deletes], out = [...moves, ...restCmds];
  const viModel = preMovesEdges ? SQ_ARR(model.views).findIndex(v => v === V || (SQ_OBJ(v) && v.id === V.id)) : -1;
  const preNext = preMovesEdges && viModel >= 0 ? () => {
    const m1 = { ...model, views: model.views.map((v, idx) => (idx === viModel ? { ...v, edges: preMovesEdges } : v)) };
    return restCmds.length ? apply(m1, restCmds) : copyOf(m1);
  } : null;
  const { res: r, next: guardedNext } = sqCheckGuard(model, V, out, preNext);
  if (!Array.isArray(r)) return r;
  const heads = sqHeads(model, V).filter(n => removedHeads.has(n.id)), hs = new Set(heads.map(n => n.id));
  const keptSay = keptSubj.map(id => `kept ${sqName(at.get(id) || { id })}, ${id === V.subject ? 'the' : 'which holds the'} view's subject: change the view's subject, or Shift + Delete deletes it`);
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  // a message on a lifeline that goes is counted with it, not said again as taken off (audit 32)
  const offSaid = off.filter(id => { const o = X.byId.get(id); return !o || !(hs.has(o.from) || hs.has(o.to)); });
  const took = offSaid.length ? `took ${offSaid.map(id => sqName(X.byId.get(id) ? X.byId.get(id).el : { id })).join(', ')} off the view (${offSaid.length === 1 ? 'it stays' : 'they stay'} in the model)` : '';
  if (!r.length) return keptSay.length ? { commands: [], say: cap(keptSay.join('; ')) } : r;
  if (!heads.length) {
    const parts = [took, ...keptSay].filter(Boolean);
    return parts.length ? { commands: r, say: cap(parts.join('; ')) } : r;
  }
  // said as done: a lifeline the view holds as its own is deleted by Delete too, not removed from the view (audit 25, as timing's audit 24)
  const dels = heads.filter(h => fromModel || own.has(h.id)), hid = heads.filter(h => !dels.includes(h));
  // the messages counted: this view's on a lifeline that goes, and every other view's a deleted lifeline took (the core's cascade, audit 33)
  const ds = new Set(dels.map(h => h.id)), gone = new Set(X.occ.filter(o => o.message && (hs.has(o.from) || hs.has(o.to))).map(o => o.id));
  // and a timing view's changes of it and their constraints, as the timing and communication hints count them (audit 34)
  // and the connectors it took from every communication view (audit 35)
  const G = ds.size ? interactionGone(model, guardedNext || apply(model, r)) : { message: [], connector: [], change: [], constraint: [] };
  G.message.forEach(e => { if (ds.has(e.from) || ds.has(e.to)) gone.add(e.id); });
  const what = interactionCounts({ message: gone.size, connector: G.connector.length, change: G.change.length, constraint: G.constraint.length }) || 'no message';
  const did = [dels.length && `Deleted ${dels.map(sqName).join(', ')}`, hid.length && `${dels.length ? 'removed' : 'Removed'} ${hid.map(sqName).join(', ')} from the view`].filter(Boolean).join(' and ');
  return { commands: r, say: `${did}, and ${what} with ${heads.length > 1 ? 'them' : 'it'}${took ? '; ' + took : ''}${keptSay.length ? '; ' + keptSay.join('; ') : ''}` };
}

/* operands are a fragment's members, edited in the properties panel's member list (src/canvas/edit.js): a guard as text */
const SQ_MEMBER = {
  print: m => String(m.label ?? ''),
  edit: (m, text) => ({ commands: [{ op: 'set', id: m.id, path: 'label', value: String(text).trim() || undefined }] }),
  add: text => ({ type: 'uml.InteractionOperand', label: String(text).trim(), props: {} }),
  holds: n => n.type === 'uml.CombinedFragment',
};

/* ---- the type ---- */
/* rename(model, view, id, text): F2 on a fragment opens on its operator, which its tag draws (its label is drawn nowhere), so
   the text typed is its operator, guarded as the panel's Operator field is; unchanged, nothing (audit 18). Anything else: the default */
function sqRename(model, V, id, text) {
  const X = sqIndex(model, V), o = X.byId.get(id), pre = o && o.message ? sqMsgPre(o.el) : '';
  // a message with «stereotypes»: its field holds them before its label, as drawn; they come off, the rest is its label (audit 19)
  if (pre) { let t = String(text ?? '').trim(); if (t.startsWith(pre)) t = t.slice(pre.length).trim();
    return t === String(o.el.label ?? '') ? [] : [{ op: 'set', id, path: 'label', value: t || undefined }]; }
  const f = X.F.get(id); if (!f) return null;
  const t = String(text ?? '').trim(); if (t === sqOperator(f)) return [];
  if (!SQ_OPS.includes(t)) return sqErr(`a fragment's operator is one of ${SQ_OPS.join(', ')}, not ${jsonText(t)}`);
  return sqGuard(model, V, [{ op: 'set', id, path: 'props.operator', value: t }]);
}

const SQ_MOTION = (() => {
  const clamp = v => Math.max(0, Math.min(1, Number(v) || 0));
  const segLen = pts => { let l = 0; for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return l; };
  const ptAt = (pts, d) => {
    let acc = 0;
    for (let i = 1; i < pts.length; i++) {
      const dx = pts[i][0] - pts[i - 1][0], dy = pts[i][1] - pts[i - 1][1], s = Math.hypot(dx, dy);
      if (acc + s >= d && s > 0) { const k = (d - acc) / s; return [pts[i - 1][0] + dx * k, pts[i - 1][1] + dy * k]; }
      acc += s;
    }
    return pts[pts.length - 1];
  };
  return {
    archetype: 'sequence-cascade',
    enter(svg, geo, opts) {
      if (!svg || typeof svg.querySelectorAll !== 'function' || (opts && (opts.still || opts.seekMode))) return [];
      const spd = Math.max(0.25, Math.min(4, Number(opts && opts.speed) || 1));
      const anims = [];
      [...svg.querySelectorAll('.node')].slice(0, 24).forEach((el, i) => {
        if (typeof el.animate !== 'function') return;
        try {
          anims.push(el.animate(
            [{ opacity: 0, transform: 'translateY(5px)' }, { opacity: 1, transform: 'translateY(0)' }],
            { duration: Math.max(1, Math.round(260 / spd)), delay: Math.round((i * 22) / spd), fill: 'backwards', easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
          ));
        } catch {}
      });
      const edges = Array.isArray(geo && geo.edges) ? geo.edges : [];
      const ordered = [...svg.querySelectorAll('.edge-g')].sort((a, b) => {
        const ea = edges[Number(/** @type {SVGElement} */ (a).dataset?.i)];
        const eb = edges[Number(/** @type {SVGElement} */ (b).dataset?.i)];
        return ((ea && ea.pts && ea.pts[0] && ea.pts[0][1]) || 0) - ((eb && eb.pts && eb.pts[0] && eb.pts[0][1]) || 0);
      });
      ordered.slice(0, 32).forEach((el, i) => {
        if (typeof el.animate !== 'function') return;
        try {
          anims.push(el.animate(
            [{ opacity: 0, transform: 'translateX(-6px)' }, { opacity: 1, transform: 'translateX(0)' }],
            { duration: Math.max(1, Math.round(240 / spd)), delay: Math.round((100 + i * 32) / spd), fill: 'backwards', easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
          ));
        } catch {}
      });
      return anims;
    },
    ambient(svg, _geo, opts) {
      if (!svg || typeof svg.querySelectorAll !== 'function' || (opts && opts.still)) return { stop() {} };
      const spd = Math.max(0.25, Math.min(4, Number(opts && opts.speed) || 1));
      const anims = [];
      [...svg.querySelectorAll('.node .n-accent')].slice(0, 20).forEach((el, i) => {
        if (typeof el.animate !== 'function') return;
        try {
          anims.push(el.animate(
            [{ opacity: 1 }, { opacity: 0.58 }, { opacity: 1 }],
            { duration: Math.max(600, Math.round(2400 / spd)), delay: (i % 5) * 180, iterations: Infinity, easing: 'ease-in-out' },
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
    scrub(svg, geo, t) {
      if (!svg || typeof svg.querySelectorAll !== 'function') return;
      const u = clamp(t), g = geo || {}, edges = Array.isArray(g.edges) ? g.edges : [];
      svg.querySelectorAll('.flow-packets .tour-packet').forEach((dot, idx) => {
        const ei = Number(/** @type {SVGElement} */ (dot).dataset?.i), ge = edges[ei];
        if (!ge || !Array.isArray(ge.pts) || ge.pts.length < 2) return;
        const l = segLen(ge.pts), phase = (u * 2 + (idx % 6) * 0.17) % 1;
        const [px, py] = ptAt(ge.pts, l * phase);
        dot.setAttribute('cx', String(px));
        dot.setAttribute('cy', String(py));
      });
      const ordered = [...svg.querySelectorAll('.edge-g')].sort((a, b) => {
        const ea = edges[Number(/** @type {SVGElement} */ (a).dataset?.i)];
        const eb = edges[Number(/** @type {SVGElement} */ (b).dataset?.i)];
        return ((ea && ea.pts && ea.pts[0] && ea.pts[0][1]) || 0) - ((eb && eb.pts && eb.pts[0] && eb.pts[0][1]) || 0);
      });
      if (u >= 0.999) {
        svg.querySelectorAll('.node, .edge-g, .e-lab').forEach(el => {
          if ('style' in el) { const st = /** @type {SVGElement} */ (el).style; st.opacity = ''; st.transform = ''; }
        });
        svg.querySelectorAll('.um-wave, .um-trace-hot').forEach(el => el.classList.remove('um-wave', 'um-trace-hot'));
        svg.querySelectorAll('.um-token-layer, .um-playhead-layer').forEach(el => { el.innerHTML = ''; if (typeof el.remove === 'function') el.remove(); });
        return;
      }
      const cut = u * ordered.length;
      const hotIdx = Math.min(ordered.length - 1, Math.floor(cut));
      ordered.forEach((el, idx) => {
        if ('style' in el) /** @type {SVGElement} */ (el).style.opacity = idx <= cut ? '1' : '0.2';
        el.classList.toggle('um-trace-hot', ordered.length > 0 && u > 0.01 && idx === hotIdx);
      });
    },
    simulate(svg, geo, state) {
      const s = state && typeof state === 'object' ? state : {};
      const edges = Array.isArray(geo && geo.edges) ? geo.edges : [];
      const t = s.t != null ? Number(s.t) : Number(s.step || 0) / Math.max(1, edges.length);
      SQ_MOTION.scrub(svg, geo, t);
    },
  };
})();
const SEQ_TYPE = registerDiagramType('uml.sequence', {
  untyped: 'Lifeline', word: () => 'Lifeline', // every element it shows is a lifeline, as named, whatever its type (audit 30)
  title: 'sequence diagram',
  // the kinds of line it draws: any other a view lists is not drawn, which validate() says (src/core/model.js, audit 28)
  drawsOnly: ['uml.Message'],
  listedEdges: true, // draws only view.edges when given, none when omitted
  elements: [{ type: 'uml.Lifeline', label: 'Lifeline' }, { type: 'uml.InteractionUse', label: 'Interaction use' }],
  lines: [['Call', 'call'], ['Async', 'async'], ['Reply', 'reply'], ['Create', 'create'], ['Delete', 'delete']].map(([label, sort]) => ({ type: 'uml.Message', label, props: { sort } })),
  items: ['uml.InteractionUse'],
  wraps: SQ_OPS,
  refs: { 'uml.Message': { 'props.replyTo': 'cascade' }, 'uml.InteractionUse': { 'props.covers': 'drop' } },
  props: {
    'uml.Lifeline': [{ key: 'represents', label: 'Represents', kind: 'text' }, { key: 'stereotypes', label: 'Stereotypes', kind: 'list' }],
    'uml.Message': [{ key: 'sort', label: 'Sort', kind: 'enum', options: SQ_SORTS }, { key: 'replyTo', label: 'Reply to', kind: 'text', drawn: false }, { key: 'stereotypes', label: 'Stereotypes', kind: 'list' }],
    'uml.InteractionUse': [{ key: 'refersTo', label: 'Refers to', kind: 'text', drawn: false }, { key: 'covers', label: 'Covers', kind: 'list' }],
    'uml.CombinedFragment': [{ key: 'operator', label: 'Operator', kind: 'enum', options: SQ_OPS }],
  },
  layout: { run: sqRun, pins: false, direction: 'down' },
  // a fragment draws its operator, never its label: no Name field (audit 21; F2 sets the operator, audit 18)
  unnamed: ['uml.CombinedFragment'],
  draw: sqDraw,
  validate: sqProblems,
  rules: SQ_RULES,
  describe: sqDescribe,
  // the PDF's Lines row of a message: its drawn text, «stereotypes» first (audit 20); a view's own message first, as drawn
  text: (model, view, id) => { const e = sqEdgeIdx(model, view).get(id); return e && e.type === 'uml.Message' ? sqMsgText(e) || null : null; },
  paths: sqPaths,
  member: SQ_MEMBER,
  edits: { connect: sqConnect, moveTo: sqMoveTo, wrap: sqWrap, add: sqAdd, remove: sqRemove, rename: sqRename, owner: sqOwner },
  motion: SQ_MOTION,
});
const sqEdgeIdx = umlViewMemo((model, view) => {
  const m = new Map();
  for (const e of SQ_ARR(view && view.edges)) if (SQ_OBJ(e) && !m.has(e.id)) m.set(e.id, e);
  for (const e of SQ_ARR(model && model.edges)) if (SQ_OBJ(e) && !m.has(e.id)) m.set(e.id, e);
  return m;
});

export { SEQ_TYPE, SQ_RULES, sqDrawnMessages, sqInput, sqRun, sqDraw, sqClear, sqProblems, sqDescribe, sqPaths, sqConnect, sqMoveTo, sqWrap, sqAdd, sqRemove, sqRename, sqOwner };
