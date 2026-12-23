import { EDGE_BREAK, EDGE_LH, brLines, fit, graphemeEnds, lastOk, linesW, sansW, textW, widest } from '../core/text.js';
import { SHUT_BOXES, behind, detour, leaveIssues, onBorder, routeAudit } from './audit.js';
import { edgeRefIds } from '../map/api.js';
import { badgesOf, boxTitleW, mapNodeW, mapTabs, tabW, toneOf } from '../map/cards.js';
import { warn } from '../core/warn.js';
import { kindOf } from '../map/kinds.js';
import { TYPED, idTable } from '../core/registry.js';
import { BARY_SWEEPS, CROSS_CAP, FAN_IN, FAN_TRIES, LABEL_PASSES, OUTSIDE_TRIES, ROW_SWEEPS } from './tune.js';

const CHG = Object.assign(Object.create(null), { added: ['green', 'NEW'], new: ['green', 'NEW'], modified: ['amber', 'CHANGED'], changed: ['amber', 'CHANGED'], removed: ['rose', 'REMOVED'], planned: ['cyan', 'PLANNED'] }); // no prototype: a change named constructor is none
// how wide a card's or a box's change badge is (NEW, CHANGED, ...), 0 for none: markShape draws it 8 px in from the top right
const chgW = n => { const c = n && typeof n.change === 'string' && CHG[n.change.toLowerCase()]; return c ? c[1].length * 6 + 12 : 0; };
// a line's fromSide or toSide, as its side's letter; no prototype: a side named toString is none, as validate() says (audit 28: it was a function)
const EDGE_SIDE = Object.assign(Object.create(null), { left: 'L', right: 'R', top: 'T', bottom: 'B' });
const FACING = { L: 'R', R: 'L', T: 'B', B: 'T' }; // layoutPass: the side of a part that faces a line from its box's border port, by the way the line leaves the port
const NW = 168, CG0 = 84, RG0 = 44;
const pillW = (label, sub, max = 440) => Math.max(sansW(fit(label, 10.5, max), 10.5, .92), sub ? sansW(fit(sub, 9.5, max), 9.5, .92) : 0) + 18; // a line's label, and its sublabel under it (#44)
const stepW = s => String(s).length > 1 ? Math.max(20, sansW(String(s), 9.5, .9) + 8) : 16; // a line's step mark: a 16 px circle, or a pill for 2a, 12 or 4.1 (#82)
// steps in order: numbers by value, text by its leading number and then the rest (2 < 2a < 2b < 3); no step last
const stepKey = s => { const t = String(s ?? ''), m = /^\d+(?:\.\d+)?/.exec(t); return [s == null ? 1 : 0, m ? +m[0] : Infinity, m ? t.slice(m[0].length) : t]; };
const stepOrder = (a, b) => { const p = stepKey(a), q = stepKey(b); return p[0] - q[0] || p[1] - q[1] || (p[2] < q[2] ? -1 : p[2] > q[2] ? 1 : 0); };
const hit = (a, b, pad = 0) => a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad;
// a plain (not a map's) line label's width: one line of 10 px text, its step first, as layoutPass's sizeOf measures it
// a line whose route layoutPass draws itself in a typed view: 'loop' (a node to itself) or 'fan'. A symbol, so no field of a
// model's line can set it
const OWN_ROUTE = Symbol('own route');
// a snake (layout-flow note, section 14): a map view whose lines say their reading way (dir)
const snaked = dg => (dg.edges || []).some(e => e.dir);
// a typed view laid out as before audit 38 (layoutTyped's try when the new one leaves check() something to say): a symbol, so
// no field of a model's view can set it
const PLAIN = Symbol('plain');
// a typed view whose lines to one card took its top and bottom by turns though the card's other lines go elsewhere (audit 39),
// laid out without those turns too (layoutTyped): a symbol, so no field of a model's view can set it
const TURNS = Symbol('turns');
// a typed view whose box side, past its title, had no room for its lines and grew over the title (audit 44), laid out without
// that too (layoutTyped): a symbol, as TURNS
const SPAN = Symbol('span');
// a typed view whose main line kept its side of a card with room for one port, a line beside it moved instead (audit 68), laid
// out with the main line moved as before too (layoutTyped): a symbol, as TURNS
const MAIN_SIDE = Symbol('main side');
// a typed view of up to 30 cards that check() finds crossings in is laid out once more with FAR (layoutTyped), kept with fewer
// crossings and no more other problems: lines round a card between two level ones go over or under by turns, a line to the
// farthest card leaves a full side first, a side's ports slide towards their far ends, and lines out of one side are routed in
// the order that nests their turns (layoutPass, audit 78): a symbol, as TURNS
const FAR = Symbol('far');
// a FAR layout that still has crossings is laid out once more with FAR as audit 78 left it, none of audit 79's ways (layoutPass:
// the tracks kept beside a line that goes round, a return's run out held, the lines to level cards in the middle of a side, the
// line that climbs most moved first, the returns routed by their way), and the one with fewer crossings kept (layoutTyped): a
// symbol, as TURNS
const FAR_78 = Symbol('far 78');
// ponytail: a typed view of more nodes than this keeps its ports' own gap where lines carry labels (layoutPass's labelPitch):
// two views of 50 nodes drew 7 crossings more between them with the wider ports, none of up to 40 drew one more
const LABEL_PITCH_CAP = 40;
const LABEL_TRACK = 48; // of the labelled lines at one side of a node, each beside the widest counts its label up to this in the gap to the next rank (layoutPass's gapAfter)
const HEAD_H = { triangle: 7, 'filled-triangle': 7, diamond: 6, 'filled-diamond': 6, open: 5, socket: 11 }; // half the height of an end's symbol
// A layout with FAR in which a way FAR takes and FAR_78 does not changed something says so (farOwn: layoutPass marks each such
// place, farOnly): one that does not would be the same layout with FAR_78, so layoutTyped does not lay that out. The field
// is not enumerable: a copy of the geometry, its JSON and a comparison of two layouts never see it
const farOwn = g => { if (!g.farOwn) Object.defineProperty(g, 'farOwn', { value: true }); };
// A layout in which a label moved ports apart says so the same way (pitched: layoutPass's labelPitch): layoutTyped lays such a
// view out with each side's own gap too, where it draws something that one may not
const pitchedSo = g => { if (!g.pitched) Object.defineProperty(g, 'pitched', { value: true }); };
// The room an end label takes of the gap between two ports (wide: on a side whose lines leave up or down, where the label lies
// beside its line and its width counts, not its rows), and an end symbol's: half its height and 1 px, 4 px at least. A layout
// notes each one it read (endsRead: a line's id, its end, which of the three, and the room), with these two to find them again:
// layoutTyped draws an edited view from its memo while every end the layout read still takes the room it took then, so a role
// typed where it moves no port is paint, and one that moves a port lays the view out again
const endRoomOf = (t, wide) => { if (t == null || t === '') return 0; const ls = brLines(t); return wide ? widest(ls, l => textW(l, 10)) + 6 : 14 + (ls.length - 1) * 12; };
const headRoomOf = k => Math.max(4, (HEAD_H[k] || 0) + 1);
const endsReadSo = (g, reads) => { if (!reads || !reads.size) return; if (!g.endsRead) Object.defineProperty(g, 'endsRead', { value: Object.assign(new Map(), { room: endRoomOf, head: headRoomOf }) });
  reads.forEach((v, k) => g.endsRead.set(k, v)); };
// a typed view laid out with each node at the top of its row, not centred on it (layoutPass's place): a symbol, as TURNS
const ROW_TOP = Symbol('row top');
// a typed view's labels placed only once routing was done, on a looser spot (layoutPass's last try): they ask for room as a lost one does
const LOOSE = new WeakSet();
// ponytail: the searches a label's spot may take with a label near it moved to each of that label's other spots (placeLabel),
// counted over a layout pass; past them a label goes on to the late tries. 200 is some seven times the most a test, example or
// bench model takes in a pass (29, bench model b69's back view; audit 71)
const LABEL_TRIES = 200, LABEL_CAP = Symbol('label tries'), SPEC = Symbol('spec'); // LABEL_CAP: a test's lower bound in its place, a symbol as TURNS
// gridRoute's working arrays, kept between its searches and cleared for each: a fresh set for every search (a view of 90 cards
// makes some 270, on grids of up to 64000 cells) was most of a route's time spent in allocating and collecting them. Kept for
// grids of up to GR_MAX cells (some 15 MB), and a heap of up to a million items; a bigger one is made for its search alone
const GR_MAX = 1 << 18, GR_POOL = { n: 0, hn: 0 };
const MAX_EXPANSIONS = 50000;
const grPool = N => { const P = N > GR_MAX ? { n: 0, hn: 0 } : GR_POOL; if (P.n < N) { const n = P === GR_POOL ? Math.min(GR_MAX, Math.max(N, 2 * P.n)) : N;
    P.u8 = Array.from({ length: 9 }, () => new Uint8Array(n)); P.near = new Uint8Array(2 * n); P.dist = new Float64Array(4 * n); P.prev = new Int32Array(4 * n); P.n = n; }
  if (!P.hn || P.hn > 1 << 20) { P.hd = new Float64Array(256); P.hk = new Int32Array(256); P.hn = 256; }
  return P; };
const labelW = e => widest(String((e.step != null ? e.step + ' · ' : '') + (e.label || '')).split(EDGE_BREAK), r => textW(fit(r, 10, e.cut || 150), 10)) + 12; // its widest line
// A line from a card to itself (risks.md F1) is a loop round its top right corner, nested, the first innermost: each one's top
// run D px above the card, its label on that run clear of the card's stub room and of the loop inside; its right run R px
// right of the card, far enough for the top run to hold the label. out: how far each loop's port on the card's top lies left
// of its right side (0 before ports are known, for the room: above the card's row, right of its column)
const loopDims = (dg, STUB, SEP) => (list, out) => { let D = 0, R = 0, half = 0;
  return list.map((e, k) => { const lw = e.label || e.step != null ? labelW(e) : 0, [bw, bh] = dg.turned ? [lw && 18, lw] : [lw, lw && 18];
    D = k ? D + half + bh / 2 + 10 : STUB + 6 + bh / 2; half = bh / 2;
    R = Math.max(k ? R + 2 * SEP : STUB + 4, bw + 12 - out[k]); return { D, R, top: D + half }; }); };
/* layoutPass's loops (LP), a map's and a typed view's (TYPED.loops adds a typed view's ports): fills loops (by card id, the
   lines from it to itself) and makes room for them; then mark(edges), each such line routed here, not by the router;
   ports(pushSide): the top port of the card's right side and the right port of its top, the inner loop the nearer the corner;
   route(): each loop out of the right side, up, left and down into the top, and its corners, which the other routes keep SEP px
   off, so none touches it or turns where it does; reach(id): how far a card's loops reach above its top (to the outer label's
   far side) and right of its right side, which a box that holds the card holds too (audit 26) */
function selfLoops(loops, dg, { byId, extraX, extraY, STUB, RG, CG, SEP, gapAfter }) {
  const dims = loopDims(dg, STUB, SEP); let edges = [];
  (dg.edges || []).forEach(e => { if (e.from === e.to && byId[e.from]) (loops[e.from] ||= []).push(e); });
  Object.entries(loops).forEach(([id, list]) => { const n = byId[id], d = dims(list, list.map(() => 0)).at(-1);
    extraY[n.row - .5] = Math.max(extraY[n.row - .5] || 0, d.top + STUB + 7 - RG);
    extraX[n.col] = Math.max(extraX[n.col] || 0, d.R + STUB + 6 - Math.max(CG, gapAfter[n.col] || 0)); });
  const loopsOf = n => edges.filter(e => e[OWN_ROUTE] === 'loop' && e.s === n);
  return {
    reach(id) { const list = loops[id]; if (!list) return null; const d = dims(list, list.map(() => 0)).at(-1); return { top: d.top, right: d.R }; },
    mark(all) { edges = all; edges.forEach(e => { if (e.s === e.t) Object.assign(e, { [OWN_ROUTE]: 'loop', fixed: true, fs: 'R', ts: 'T', stubs: [], how: 'self' }); }); }, // its loop is drawn once its ports are known
    ports(pushSide) { edges.filter(e => e[OWN_ROUTE] === 'loop').forEach(e => { const n = e.s, k = loopsOf(n).indexOf(e);
      pushSide(n, 'R', e, { x: n.x + n.w, y: -1e6 + k, w: 0, h: 0 }); pushSide(n, 'T', e, { x: 1e6 - k, y: n.y, w: 0, h: 0 }); }); },
    route() { const corners = []; [...new Set(edges.filter(e => e[OWN_ROUTE] === 'loop').map(e => e.s))].forEach(n => { const list = loopsOf(n);
      dims(list, list.map(e => n.x + n.w - e.p2[0])).forEach(({ D, R }, k) => { const e = list[k], x = n.x + n.w + R, y = n.y - D;
        e.pts = e.fixed = [e.p1, [x, e.p1[1]], [x, y], [e.p2[0], y], e.p2];
        e.pts.slice(1, 4).forEach(([px, py]) => corners.push({ x: px - SEP, y: py - SEP, w: 2 * SEP, h: 2 * SEP })); }); });
      return corners; },
  };
}

/* Anchors (layout-flow note, sections 6.2 and 14): an id -> row map, or a Map, read for the ids in cols with a finite row.
   null when there is none, so a view with no anchor takes the paths it took before anchors were added. */
function anchorsIn(cols, anchor) {
  if (!anchor) return null; const get = anchor instanceof Map ? id => anchor.get(id) : id => (Object.hasOwn(anchor, id) ? anchor[id] : undefined);
  const pin = Object.create(null); let any = false;
  cols.forEach(c => c.forEach(id => { const r = get(id); if (typeof r === 'number' && Number.isFinite(r)) { pin[id] = r; any = true; } }));
  return any ? pin : null;
}
/* A column with anchors, in order: its anchored items by row (the order given breaking ties), and the free items between
   them on the side each was on (the number of anchored items before it in the column as it is), each side by key, then by
   its place. keyed: [id, key] in the column's order. */
function bySide(c, pin, keyed) {
  if (!c.some(id => id in pin)) return c;
  const anchored = c.filter(id => id in pin).map((id, i) => [id, i]).sort((x, y) => pin[x[0]] - pin[y[0]] || x[1] - y[1]), rank = new Map(anchored.map(([id], j) => [id, j]));
  let seen = 0; return keyed.map(([id, key], i) => { const part = id in pin ? 2 * rank.get(id) + 1 : 2 * seen; if (id in pin) seen++; return [id, part, key ?? 0, i]; })
    .sort((p, q) => p[1] - q[1] || p[2] - q[2] || p[3] - q[3]).map(x => x[0]);
}
/* Each item's top row in a column with anchors: an anchored item at its row, the items before the first stacked up from it,
   the items after each stacked down from it (a fixed item at its row, as without anchors). Writes into at. */
function stackAt(c, h, fixed, pin, at) {
  const js = []; c.forEach((id, i) => { if (id in pin) js.push(i); });
  let r = pin[c[js[0]]]; for (let i = js[0] - 1; i >= 0; i--) { r -= h(c[i]); at[c[i]] = fixed[c[i]] ?? r; }
  js.forEach((j, n) => { at[c[j]] = pin[c[j]]; let r = pin[c[j]] + h(c[j]); for (let i = j + 1, e = n + 1 < js.length ? js[n + 1] : c.length; i < e; i++) { at[c[i]] = fixed[c[i]] ?? r; r += h(c[i]); } });
  return at;
}
/* A view's main flow (layout-flow note, section 6.1), from its lines as the layout reads them: lines, [{ from, to, flow, step,
   change }]; o.back, the indexes of the lines that close a loop (loopsOf's); o.dep(line), true for a dependency line; o.cards,
   the view's cards in order (ties go to the first mentioned); o.run, a numbered view (render "sequence"), whose lines are its
   steps in order; o.pairs, a view that draws a line and its pair the other way as one two-way line (a map without keepPairs);
   o.avoid, the indexes of lines the longest path keeps off where it can. The main flow is, in this order: the longest path among the lines marked flow "main"; else the longest
   chain of stepped lines in step order (2 < 2a < 2b < 3), each starting where the one before ends, the first of a step's
   suffixes on it and the others branches; else, in a numbered view, the longest such chain in run order; else the longest
   path of flow lines from a card no flow line comes into. Returns null when the view has no flow line, else { cards, lines,
   by, breaks }: the main cards in order, the indexes of the main lines, how it was found ("main", "step", "run" or "path"),
   and for a chain, each stepped line that did not start where the one before it ended ([its index, that line's index]).
   Pure: the layout (flowPos), validate() and the score read it, and stories (section 10) will. */
function mainFlow(lines, o = {}) {
  const back = o.back || new Set(), dep = o.dep || (() => false), list = Array.from(lines || []);
  const flowK = list.map((e, k) => k).filter(k => { const e = list[k]; return e && e.from != null && e.to != null && e.from !== e.to && !back.has(k) && !dep(e); });
  if (!flowK.length) return null;
  const first = new Map(); [...(o.cards || []), ...flowK.flatMap(k => [list[k].from, list[k].to])].forEach(id => { if (!first.has(id)) first.set(id, first.size); });
  const pathOf = ks => { // the longest path over the lines ks (a DAG once loops are out), ties to the earlier line and the first card
    const ins = new Map(), outs = new Map(), ids = [...new Set(ks.flatMap(k => [list[k].from, list[k].to]))].sort((a, b) => first.get(a) - first.get(b));
    ks.forEach(k => { const { from, to } = list[k]; (outs.get(from) || outs.set(from, []).get(from)).push(k); ins.set(to, (ins.get(to) || 0) + 1); });
    const len = new Map(ids.map(id => [id, 0])), pred = new Map(), queue = ids.filter(id => !ins.get(id));
    for (let q = 0; q < queue.length; q++) for (const k of outs.get(queue[q]) || []) { const { from, to } = list[k];
      if (len.get(from) + 1 > len.get(to)) { len.set(to, len.get(from) + 1); pred.set(to, k); }
      ins.set(to, ins.get(to) - 1); if (!ins.get(to)) queue.push(to); }
    let end = queue[0]; queue.forEach(id => { if (len.get(id) > len.get(end) || len.get(id) === len.get(end) && first.get(id) < first.get(end)) end = id; });
    const out = []; for (let id = end; pred.has(id); id = list[pred.get(id)].from) out.unshift(pred.get(id));
    return out; };
  const chainOf = ks => { // ks in order: chains of lines each starting where the one before ended, the longest kept (the first of equals)
    const chains = [], breaks = []; let cur = null, seen = null;
    ks.forEach(k => { const e = list[k], last = cur && list[cur.at(-1)];
      if (last && e.from === last.to && !seen.has(e.to)) { cur.push(k); seen.add(e.to); return; }
      if (last) breaks.push([k, cur.at(-1)]);
      chains.push(cur = [k]); seen = new Set([e.from, e.to]); });
    return { ks: chains.reduce((a, c) => c.length > a.length ? c : a, []), breaks }; };
  const done = (ks, by, breaks = []) => { if (!ks.length) return null; const cards = [list[ks[0]].from, ...ks.map(k => list[k].to)]; return { cards, lines: ks, by, breaks }; };
  const marked = flowK.filter(k => list[k].flow === 'main');
  if (marked.length) return done(pathOf(marked), 'main');
  const stepped = flowK.filter(k => list[k].step != null && list[k].step !== '');
  if (stepped.length) { // each step's first suffix: 2 and 2a and 2b are one step, 2 (else 2a) on the main flow
    const num = s => { const m = /^\d+(?:\.\d+)?/.exec(String(s)); return m ? 'n' + +m[0] : 't' + String(s); }, taken = new Set();
    const ks = stepped.map((k, i) => [k, i]).sort((a, b) => stepOrder(list[a[0]].step, list[b[0]].step) || a[1] - b[1]).map(x => x[0])
      .filter(k => { const n = num(list[k].step); if (taken.has(n)) return false; taken.add(n); return true; });
    const c = chainOf(ks); return done(c.ks, 'step', c.breaks);
  }
  if (o.run) { const ks = flowK.filter(k => !(typeof list[k].change === 'string' && list[k].change.toLowerCase() === 'removed')), c = chainOf(ks); return done(c.ks, 'run', c.breaks); }
  // o.pairs: a line whose pair the other way is a line too is drawn as one line with a head at each end (prepEdges), which
  // reads no way, so the longest path does not run along it
  // o.avoid: the indexes of lines the path takes only when it has no other (a line into a person at the start, out of an
  // external card at the end, to or from a store under the flow: section 7.1's zones)
  const two = o.pairs ? new Set(list.filter(e => e && e.from !== e.to).map(e => e.from + '>' + e.to)) : null, avoid = o.avoid || new Set();
  const free = flowK.filter(k => !avoid.has(k) && !(two && two.has(list[k].to + '>' + list[k].from))), path = free.length ? pathOf(free) : [];
  return done(path.length ? path : pathOf(flowK), 'path');
}
/* Layered auto-layout for views that carry no col/row: longest-path layers (cycles broken by DFS),
   barycentre ordering sweeps, integer rows so row gaps stay free as routing channels. */
/* Lines cross as little as the order of the cards in a column allows (#53): a few barycentre sweeps (each card goes where
   its neighbours in the next or previous column lie, its place now breaking ties), and the best order found is kept only
   when it crosses less than the order given. A line that skips columns has a point in each column it passes (Sugiyama's
   dummy nodes), so it orders the cards it runs between too. cols: columns of ids in reading order, changed in place;
   links: [a, b] with b in a later column.
   A box is one item of its column, h(id) rows tall, and a line meets it at the row of its card inside (#86): [a, b, oa, ob]
   leaves a at row oa inside it and reaches b at row ob, as rowsFor's links do (the middle when not given). Each line into a
   box has its own entry, so two that cross on the way in to its cards count as crossing; they all met it at one point.
   fixed: items at a set row in columns of their own, which stay as they are (a box's far ends, in blockPos).
   anchor: id -> row (layout-flow note, section 6.2), items held at a row in a column that may hold free items too (a main
   flow's cards; two rows a column when it wraps, section 14). Each anchored item stays between the free items before it in
   the order given and those after it, which are ordered each side on their own; a column's anchored items go in order of
   their rows. With no anchor in cols, untangle is as it was. */
function untangle(cols, links, h = () => 1, fixed = Object.create(null), anchor = null) { // maps by id: no prototype (M3)
  const colOf = Object.create(null); cols.forEach((c, k) => c.forEach(id => { colOf[id] = k; }));
  const pin = anchorsIn(cols, anchor); if (pin) cols.forEach((c, k) => { cols[k] = bySide(c, pin, c.map((id, i) => [id, i])); });
  const segs = [], extra = new Set(), want = Object.create(null), hh = id => extra.has(id) ? 1 : h(id), mid = (id, o) => o ?? (hh(id) - 1) / 2;
  const colTop = (c, at) => { if (pin && c.some(id => id in pin)) return stackAt(c, hh, fixed, pin, at); let r = 0; for (let i = 0; i < c.length; i++) { const id = c[i]; at[id] = fixed[id] ?? r; r += hh(id); } };
  const tops = () => { const at = Object.create(null); for (let k = 0; k < cols.length; k++) colTop(cols[k], at); return at; }; // each item's top row
  const at0 = tops();
  links.forEach(([a, b, oa, ob], n) => {
    const ka = colOf[a], kb = colOf[b]; if (ka == null || kb == null || kb <= ka) return;
    let prev = a, po = mid(a, oa); const ra = at0[a] + po, rb = at0[b] + mid(b, ob);
    for (let k = ka + 1; k < kb; k++) { // a point first goes where the straight line between its ends would be
      const p = '\u0001' + n + '.' + k; extra.add(p); colOf[p] = k; want[p] = ra + (rb - ra) * (k - ka) / (kb - ka);
      segs.push([prev, p, po, 0]); prev = p; po = 0; }
    segs.push([prev, b, po, mid(b, ob)]);
  });
  if (extra.size) {
    const extraByCol = Array.from({ length: cols.length }, () => []);
    for (const p of extra) { const k = colOf[p]; if (k != null) extraByCol[k].push(p); }
    cols.forEach((c, k) => { const ps = extraByCol[k]; if (!ps.length) return;
      if (pin && c.some(id => id in pin)) { // the points merged in by row, the column's own order kept (a crowded side may overrun the anchor's row)
        const ds = ps.map(p => [p, want[p]]).sort((x, y) => x[1] - y[1]), out = []; let d = 0;
        c.forEach(id => { while (d < ds.length && ds[d][1] < at0[id]) out.push(ds[d++][0]); out.push(id); }); while (d < ds.length) out.push(ds[d++][0]);
        cols[k] = out; return; }
      cols[k] = [...c.map(id => [id, at0[id], 0]), ...ps.map(p => [p, want[p], 1])].sort((x, y) => x[1] - y[1] || x[2] - y[2]).map(x => x[0]); });
  }
  const ins = Object.create(null), outs = Object.create(null); segs.forEach(([a, b, oa, ob]) => { (outs[a] ||= []).push([b, ob, oa]); (ins[b] ||= []).push([a, oa, ob]); });
  // two lines out of one column cross when their order at its end is the other way round from their order at their start (a
  // tie either end is no crossing): sorted by their start (ties by their end), the crossings are the pairs an earlier one ends
  // below a later one, counted with a Fenwick tree over their ends. Each pair tested made a view of 150 lines into one card,
  // which pass through some 30 columns, spend a second here (audit 55)
  const segsByCol = Array.from({ length: cols.length }, () => []);
  for (const s of segs) { const k = colOf[s[0]]; if (k != null && k + 1 < cols.length) segsByCol[k].push(s); }
  const colCross = (k, at) => {
    const list = segsByCol[k]; if (!list || list.length < 2) return 0;
    const len = list.length, xs = new Float64Array(len), ys = new Float64Array(len), ord = new Int32Array(len);
    for (let i = 0; i < len; i++) {
      const s = list[i];
      xs[i] = at[s[0]] + s[2];
      ys[i] = at[s[1]] + s[3];
      ord[i] = i;
    }
    ord.sort((p, q) => xs[p] - xs[q] || ys[p] - ys[q]);
    const uniqY = ys.slice().sort();
    let uLen = 0;
    for (let i = 0; i < len; i++) if (i === 0 || uniqY[i] !== uniqY[uLen - 1]) uniqY[uLen++] = uniqY[i];
    const bit = new Int32Array(uLen + 1);
    let n = 0;
    for (let idx = 0; idx < len; idx++) {
      const y = ys[ord[idx]];
      let lo = 0, hi = uLen - 1;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (uniqY[mid] < y) lo = mid + 1; else hi = mid; }
      const r = lo + 1; let le = 0;
      for (let i = r; i > 0; i -= i & -i) le += bit[i];
      n += idx - le;
      for (let i = r; i <= uLen; i += i & -i) bit[i]++;
    }
    return n;
  };
  const crossings = (at = tops()) => { let n = 0; for (let k = 0; k < segsByCol.length; k++) n += colCross(k, at); return n; };
  // Fast 2-layer adjacent transpose refinement preserving pins/anchors and fixed nodes
  const transpose = at => {
    for (let pass = 0; pass < 3; pass++) {
      let changed = false;
      for (let k = 0; k < cols.length; k++) {
        const c = cols[k]; if (c.length < 2 || c.every(id => id in fixed)) continue;
        let cur = (k > 0 ? colCross(k - 1, at) : 0) + (k + 1 < cols.length ? colCross(k, at) : 0);
        if (!cur) continue;
        for (let i = 0; i + 1 < c.length; i++) {
          const u = c[i], v = c[i + 1];
          if ((u in fixed) || (v in fixed)) continue;
          if (pin && ((u in pin) || (v in pin))) continue;
          c[i] = v; c[i + 1] = u;
          colTop(c, at);
          const next = (k > 0 ? colCross(k - 1, at) : 0) + (k + 1 < cols.length ? colCross(k, at) : 0);
          if (next < cur) { cur = next; changed = true; if (!cur) break; }
          else { c[i] = u; c[i + 1] = v; colTop(c, at); }
        }
      }
      if (!changed) break;
    }
  };
  let best = segs.length > 1 ? crossings() : 0, keep = cols.map(c => c.slice()); // the order given, unless one crosses less
  const sweepIter = it => {
    const down = it % 2 === 0, seq = cols.map((_, k) => k).filter(k => (down ? k > 0 : k < cols.length - 1) && !cols[k].every(id => id in fixed));
    if (!down) seq.reverse();
    const at = tops();
    for (const k of seq) { const side = down ? k - 1 : k + 1; // where each item would be for its lines to run level
      const key = id => {
        const arr = (down ? ins : outs)[id];
        if (!arr) return at[id];
        let sum = 0, cnt = 0;
        for (let i = 0; i < arr.length; i++) {
          const e = arr[i];
          if (colOf[e[0]] === side) { sum += at[e[0]] + e[1] - e[2]; cnt++; }
        }
        return cnt ? sum / cnt : at[id];
      };
      if (pin && cols[k].some(id => id in pin)) { cols[k] = bySide(cols[k], pin, cols[k].map(id => [id, key(id)])); }
      else cols[k] = cols[k].map((id, i) => [id, key(id), i]).sort((p, q) => p[1] - q[1] || p[2] - q[2]).map(x => x[0]);
      colTop(cols[k], at);
    }
    const n = crossings(at);
    if (n < best) { best = n; keep = cols.map(c => c.slice()); }
  };
  for (let it = 0; it < BARY_SWEEPS && best; it++) { sweepIter(it); if (segs.length > 4000 && it >= 1) break; }
  if (best && segs.length > 150 && segs.length <= 500) {
    for (let it = BARY_SWEEPS; it < 10 && best; it++) sweepIter(it);
  }
  if (best && segs.length > 150 && segs.length <= 500) {
    keep.forEach((c, k) => { cols[k] = c; });
    const at = tops();
    transpose(at);
    const nt = crossings(at);
    if (nt < best) { best = nt; keep = cols.map(c => c.slice()); }
  }
  keep.forEach((c, k) => { cols[k] = c.filter(id => !extra.has(id)); });
}
/* A card no line comes into goes just before its nearest callee, not in the first column: its lines get shorter. Returns
   the ranks with it moved, or null when none moves (bestFlow keeps them when they route better). */
function pullSources(ids, links, rank) {
  const into = new Set(links.map(([, b]) => b)); let moved = false; const out = { ...rank };
  ids.forEach(i => { const to = links.filter(([a]) => a === i).map(([, b]) => rank[b]).filter(r => r != null);
    if (to.length && !into.has(i) && Math.min(...to) - 1 > rank[i]) { out[i] = Math.min(...to) - 1; moved = true; } });
  return moved ? out : null;
}
/* Rows for ordered columns: each card level with the cards its lines come from (the median row), then with those they go
   to, then again from the left, as near as the order allows with its height between it and the next (least squares: pool
   adjacent violators); on half rows from 0. A line between cards on one row runs straight, past fewer cards. h: an item's
   height in rows (a box in a view with boxes); a link [a, b, oa, ob] leaves a at row oa inside it and reaches b at row
   ob (a box's card), else at its middle. fixed: items at a set row, in columns of their own that stay (as untangle's).
   anchor: id -> row (layout-flow note, section 6.2), items that keep that row, never moved, in columns that may hold free
   items too; more than one a column (two main rows, section 14) splits it into more sides. Each column is split at its
   anchored items: the items before an anchored item fit into the rows above it (its row less their heights), those after
   it into the rows from its row plus its height, and those between two into the rows between, each side by the same
   pooling, with the column's order kept (its anchored items in order of their rows, as untangle leaves them). Rows are
   then not moved to start at 0: an anchor's row is the row it asked for, and an item above row 0's anchor has a row
   below 0. With no anchor in cols, rowsFor is as it was. */
function rowsFor(cols, links, h = () => 1, fixed = Object.create(null), anchor = null) {
  const row = Object.create(null); if (!cols.length) return row; // an empty view
  const pin = anchorsIn(cols, anchor), held = c => !!pin && c.some(id => id in pin);
  const colOf = Object.create(null); cols.forEach((c, k) => { c.forEach(id => { colOf[id] = k; }); if (held(c)) return stackAt(c, h, fixed, pin, row); let r = 0; c.forEach(id => { row[id] = fixed[id] ?? r; r += h(id); }); });
  const ins = Object.create(null), outs = Object.create(null), at = (id, o) => o ?? (h(id) - 1) / 2; // where a link meets an item, in rows from its top
  links.forEach(([a, b, oa, ob]) => { if (colOf[a] == null || colOf[b] == null || colOf[b] <= colOf[a]) return;
    (outs[a] ||= []).push([b, at(b, ob), at(a, oa)]); (ins[b] ||= []).push([a, at(a, oa), at(b, ob)]); });
  const median = xs => { const s = xs.slice().sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  // lo, hi: the least and the most the first item's top may be (its side's room between anchors), the pooled rows held to them
  const fit = (list, want, lo = -Infinity, hi = Infinity) => { const blocks = []; let off = 0;
    list.forEach(id => { blocks.push({ ids: [id], sum: want[id] - off, n: 1 }); off += h(id);
      while (blocks.length > 1 && blocks.at(-2).sum / blocks.at(-2).n > blocks.at(-1).sum / blocks.at(-1).n) { const b = blocks.pop(), a = blocks.at(-1); a.ids.push(...b.ids); a.sum += b.sum; a.n += b.n; } });
    off = 0; blocks.forEach(b => b.ids.forEach(id => { row[id] = (pin ? Math.max(lo, Math.min(hi, b.sum / b.n)) : b.sum / b.n) + off; off += h(id); })); };
  const fitSides = (list, want) => { let from = 0, top = -Infinity; // each run of free items between anchored ones, in the room it has
    list.forEach((id, i) => { if (!(id in pin) && i < list.length - 1) return; const end = id in pin ? i : i + 1, side = list.slice(from, end);
      if (side.length) fit(side, want, top, id in pin ? row[id] - side.reduce((t, x) => t + h(x), 0) : Infinity);
      if (id in pin) { from = i + 1; top = row[id] + h(id); } }); };
  for (const step of ROW_SWEEPS)
    for (let k = step > 0 ? 1 : cols.length - 2, to = step > 0 ? cols.length : -1; k !== to; k += step) { if (cols[k].every(id => id in fixed)) continue; const want = Object.create(null);
      cols[k].forEach(id => { const nb = (step > 0 ? ins : outs)[id] || []; want[id] = nb.length ? median(nb.map(([x, ox, o]) => row[x] + ox - o)) : row[id]; });
      if (held(cols[k])) fitSides(cols[k], want); else fit(cols[k], want); }
  const low = pin ? 0 : Math.min(...Object.keys(row).filter(id => !(id in fixed)).map(id => row[id]));
  cols.forEach(c => !c.every(id => id in fixed) && c.forEach((id, i) => { if (pin && id in pin) return; row[id] = Math.round((row[id] - low) * 2) / 2; if (i) row[id] = Math.max(row[id], row[c[i - 1]] + h(c[i - 1])); }));
  if (pin) cols.forEach(c => { if (held(c)) for (let i = c.length - 2; i >= 0; i--) if (!(c[i] in pin)) row[c[i]] = Math.min(row[c[i]], row[c[i + 1]] - h(c[i])); }); // above an anchor: up from it, not over it
  return row;
}
/* A typed view's pins, settled (audit 58): two pins on one cell, a pin on the cell of a card in a box it is not in or in such
   a box's cells, or one that grows its own box over a card or box it does not hold, drew one thing over another (Alt + an
   arrow, or a drag, onto any of them). The pins are taken in order, each kept where it is clean, else moved to the nearest
   clean slot: a row down, then up, then across, then a ring further out, as far as the cards placed reach and two cells past.
   With none there (its box hemmed in, a pin far off: audit 59), it goes in a fresh row under its box, what lies below moved
   down to make it, which is always clean. pins: [[id, [col, row]]]; at: the other cards that hold a place (by id); up(id): the
   boxes a card, or a box, lies in, innermost first; fixed: those of them whose cell no pin shares, in a box or not. A box's
   cells run from its cards' first column and row to their last, a card more than half a row (column) into them in it (as
   boxFit, src/map/context.js). The result: the pins' cells by id, and under MOVED the other cards a fresh row moved down.
   Each box's cells are found once a pin, not once a cell tried (audit 59: seconds a layout) */
const MOVED = Symbol('moved');
function settlePins(pins, at, up, fixed = null, rows = .5) { // rows: how far past a box's last row a card is in it (1: a whole row)
  const pos = Object.assign(Object.create(null), at), out = Object.create(null), moved = Object.create(null), ups = Object.create(null), upOf = x => (ups[x] ||= up(x) || []);
  const boxes = [...new Set([...Object.keys(pos), ...pins.map(p => p[0])].flatMap(upOf))];
  const over = (R, c, r) => !!R && c > R.c0 - .5 && c < R.c1 + .5 && r > R.r0 - rows && r < R.r1 + rows, meet = (A, B) => !!A && !!B && A.c0 < B.c1 + .5 && B.c0 < A.c1 + .5 && A.r0 < B.r1 + rows && B.r0 < A.r1 + rows;
  const grow = (R, c, r) => (R ? { c0: Math.min(R.c0, c), c1: Math.max(R.c1, c), r0: Math.min(R.r0, r), r1: Math.max(R.r1, r) } : { c0: c, c1: c, r0: r, r1: r });
  pins.forEach(([i, p]) => { let q = p; delete pos[i];
    const R = Object.create(null), col = new Map(), ui = upOf(i), mine = new Set(Object.keys(out)); // each box's cells, and the cards by column, as placed so far
    for (const j in pos) { const [c, r] = pos[j]; upOf(j).forEach(b => { R[b] = grow(R[b], c, r); }); if (!col.has(c)) col.set(c, []); col.get(c).push(j); }
    const clean = (c, r) => {
      for (const j of col.get(c) || []) if (Math.abs(pos[j][1] - r) < 1 && (mine.has(j) || fixed && fixed.has(j) || upOf(j).some(b => !ui.includes(b)))) return false; // an earlier pin's cell, or a card of a box it is not in
      for (const b of boxes) { if (ui.includes(b)) continue; if (over(R[b], c, r)) return false; } // in such a box's cells
      for (const b of ui) { const R0 = R[b], R1 = grow(R0, c, r); if (R0 && R1.c0 === R0.c0 && R1.c1 === R0.c1 && R1.r0 === R0.r0 && R1.r1 === R0.r1) continue; // not grown
        for (const j in pos) if (!upOf(j).includes(b) && over(R1, ...pos[j]) && !over(R0, ...pos[j])) return false; // its box grown over a card it does not hold
        for (const o of boxes) if (o !== b && !ui.includes(o) && !upOf(o).includes(b) && meet(R1, R[o]) && !meet(R0, R[o])) return false; } // or over another box
      return true; };
    if (!clean(p[0], p[1])) { let c0 = p[0], c1 = p[0], r0 = p[1], r1 = p[1]; for (const j in pos) { const [c, r] = pos[j]; c0 = Math.min(c0, c); c1 = Math.max(c1, c); r0 = Math.min(r0, r); r1 = Math.max(r1, r); }
      c0 -= 2; c1 += 2; r0 -= 2; r1 += 2; // the cells tried: as far as the cards placed reach, and two past
      const lim = Math.min(pins.length + Object.keys(pos).length + 4, Math.max(p[0] - c0, c1 - p[0]) + Math.max(p[1] - r0, r1 - p[1])), neg = (v, v0) => v < 0 && v0 >= 0; q = null;
      for (let m = 1; !q && m <= lim; m++) { const ring = []; for (let dc = -m; dc <= m; dc++) { const k = m - Math.abs(dc); ring.push([dc, k]); if (k) ring.push([dc, -k]); }
        ring.sort((a, b) => Math.abs(a[0]) - Math.abs(b[0]) || (a[1] < 0) - (b[1] < 0) || (a[0] < 0) - (b[0] < 0));
        for (const [dc, dr] of ring) { const c = p[0] + dc, r = p[1] + dr; if (c < c0 || c > c1 || r < r0 || r > r1 || neg(c, p[0]) || neg(r, p[1])) continue; if (clean(c, r)) { q = [c, r]; break; } } }
      if (!q) { // a fresh row under its innermost box with cards placed, in the column nearest the pin; with none, under every card
        const b = ui.find(x => R[x]), B = b ? R[b] : null, low = B ? B.r1 : Math.max(p[1], ...Object.values(pos).map(x => x[1]));
        const below = Object.keys(pos).filter(j => pos[j][1] > low), d = B && below.length ? Math.max(0, Math.ceil(low + 2 - Math.min(...below.map(j => pos[j][1])))) : 0;
        if (d) below.forEach(j => { pos[j] = [pos[j][0], pos[j][1] + d]; if (mine.has(j)) out[j] = pos[j]; else moved[j] = pos[j]; });
        q = B ? [Math.min(B.c1, Math.max(B.c0, p[0])), low + 1] : [p[0], Math.floor(low) + 2]; } }
    out[i] = pos[i] = q; });
  Object.defineProperty(out, MOVED, { value: moved });
  return out;
}
/* A pile: three or more pins on one cell, which no hand made (a host that writes one cell for every card; 0.44.0 drew them over
   each other). Settled one by one round that cell (settlePins), 80 linked classes in 10 packages took a picture of crossing
   lines that routed in a second a layout, and pinsClear (src/map/context.js) laid it out some 20 times (audit 64 lane, 26 s).
   The first pin of a pile keeps the cell; the others are dropped, so their cards take a slot as a card with no pin does. Two
   pins on one cell (Alt + an arrow onto a pinned card: audit 58) still settle. pins: [[id, cell]]; the same list when none drops */
function unpile(pins) {
  const at = new Map(); pins.forEach(([i, p]) => { const k = p[0] + ',' + p[1]; if (!at.has(k)) at.set(k, []); at.get(k).push(i); });
  const drop = new Set([...at.values()].flatMap(a => (a.length > 2 ? a.slice(1) : [])));
  return drop.size ? pins.filter(([i]) => !drop.has(i)) : pins;
}
/* A view that ranks its own cards (component, BPMN, requirement) with pins: at, its ranked cells by id, the pins [[id, cell]]
   settled (settlePins) and put in, then each other card, in order, at its cell, or down a row while a card is there, and on
   to the nearest clean slot when its box would grow there over what it does not hold (the component gallery's Basket pinned
   on Checkout's cell, Checkout down past Payment provider). at is changed and returned */
function pinCells(at, P, up, order = Object.keys(at)) {
  P = unpile(P); const pinned = new Set(P.map(([id]) => id)), S = settlePins(P, Object.fromEntries(Object.entries(at).filter(([id]) => !pinned.has(id))), up), held = new Set(pinned);
  let taken = P.map(([id]) => S[id]); const free = (c, r) => !taken.some(([c2, r2]) => c2 === c && Math.abs(r2 - r) < 1);
  P.forEach(([id]) => { at[id] = S[id]; }); Object.assign(at, S[MOVED]); // what a fresh row a pin went in moved down
  order.forEach(id => { if (pinned.has(id) || !Object.hasOwn(at, id)) return; let [c, r] = at[id]; if (!free(c, r)) { while (!free(c, r)) r++;
    const rest = Object.assign(Object.create(null), at); delete rest[id]; const S2 = settlePins([[id, [c, r]]], rest, up, held); [c, r] = S2[id];
    if (Object.keys(S2[MOVED]).length) { Object.assign(at, S2[MOVED]); taken = [...held].map(h => at[h]); } }
    at[id] = [c, r]; taken.push([c, r]); held.add(id); });
  return at;
}
/* Geometry: node boxes, ports, orthogonal routes, label slots. A view with lines the router found no route for is laid
   out once more, with room where those lines need it (#40); a view whose lines all route keeps its geometry. */
function layoutGraph(dg, map) {
  let g = layoutPass(dg, map, null), rr = g.rr, turns = g.turns, grew = g.grew, pitched = g.pitched, kept = g.kept, side = g.side, ends = g.ends, farMv = g.far, farOnly = g.farOwn;
  if (g.room) { const g2 = layoutPass(dg, map, g.room, true); g2.ms.probe = g.ms.probe; endsReadSo(g2, g.endsRead); g = g2; farOnly ||= g.farOwn; rr ||= g.rr; turns ||= g.turns; grew ||= g.grew; pitched ||= g.pitched; kept ||= g.kept; side ||= g.side; ends ||= g.ends; farMv ||= g.far; }
  // a label with no room where it fits: the view laid out again with room for it, kept with fewer issues and labels cut short
  if (g.labelRoom) { const { full, old, ...first } = g.labelRoom, cut = h => h.edges.reduce((n, e) => n + (e.label || e.step != null ? !e.lbl ? 2 : e.lbl.short || LOOSE.has(e) ? 1 : 0 : 0), 0) + (snaked(dg) ? leaveIssues(h, '').length : 0); // a label not drawn the worst; on a snake, one that leaves its line too
    const lostN = h => h.edges.filter(e => (e.label || e.step != null) && !e.lbl).length, saidN = (h, kind) => { const refs = []; routeAudit(h, '', null, refs); return refs.filter(r => r.kind === kind).length; };
    // on a tie the picture with fewer labels not drawn: two labels the late tries placed (LOOSE: drawn whole, off every
    // line) weigh what one label not drawn weighs, and a picture that drew them all was thrown away for one that lost one.
    // Only where routeAudit has no more to say of it: a picture that drew the label on another line, or with a crossing
    // more, weighs the same too, and kept the later try (the gaps of the release before) from a clean one.
    // forOn, a try made for a label on a line alone: kept where it adds no crossing and no more than 30% of the width (a
    // label off a line is worth less than a label drawn: one sentence fewer took a view of 1017 px to 1570)
    const again = (room, forOn) => { const g2 = layoutPass(dg, map, room, true);
      endsReadSo(g, g2.endsRead); endsReadSo(g2, g.endsRead); farOnly ||= g2.farOwn; rr ||= g2.rr; turns ||= g2.turns; grew ||= g2.grew; pitched ||= g2.pitched; kept ||= g2.kept; side ||= g2.side; ends ||= g2.ends; farMv ||= g2.far;
      const r2 = routeAudit(g2, '').length, r1 = routeAudit(g, '').length, m2 = r2 + cut(g2), m1 = r1 + cut(g);
      if ((m2 < m1 || (m2 === m1 && r2 <= r1 && lostN(g2) < lostN(g))) && !(forOn && (saidN(g2, 'cross') > saidN(g, 'cross') || g2.bounds.w > 1.3 * g.bounds.w))) g = g2; };
    delete g.labelRoom; again(first);
    // a gap that took less than its labels in full (the pass's full) and a label still not drawn, or one drawn on another
    // line (check() says so): once more, with them in full. And a label not drawn even so: a last time, with the gaps as
    // they were opened before LABEL_TRACK (the pass's old)
    const none = h => lostN(h) > 0, on = h => saidN(h, 'on') > 0;
    if (full && (none(g) || on(g))) again({ ...first, lx: full }, !none(g));
    if (old && none(g)) again({ ...first, lx: old }); }
  if (turns) g.turns = true; // layoutTyped judges those turns
  if (grew) g.grew = true; // and a side grown over a box's title
  if (pitched) pitchedSo(g); // and ports moved apart for their labels, in any of the passes
  if (kept) g.kept = true; // and a main line that kept its side
  if (farMv) g.far = true; // and a small typed view, which layoutTyped may lay out with FAR
  if (farOnly) farOwn(g); // in any of the passes
  if (side) g.side = true; // a side swap kept (dg.sideSwap): layoutTyped judges it by check()
  if (ends) g.ends = true; // an end moved to another side (dg.endSides): layoutTyped judges it by check()
  if (rr) g.rr = true; // a typed view's request/reply swap kept: buildGeo (context.js) judges it by the finished picture
  // two lines that still cross: one takes another side, and the view is laid out so once more, kept if it has fewer issues. A
  // line that closes a loop leaves its source on the far side, out round the map as a loop under the boxes does, and still comes
  // in on its target's near side (clinic's reminder, from the SMS gateway under Patient records, crossed the line into Patient
  // records); of two other lines, the steeper comes into its target's top or bottom (clinic's "Sends texts" with Clinic bookings
  // unfolded, up past Patient records into the SMS gateway's bottom). ponytail: a layout more, so only up to 30 cards (as
  // bestFlow); a larger view keeps its crossings
  const skipDenseCross = dg.nodes.length >= 28 && !((dg.containers || []).length) && dg.edges.length >= 42;
  const refs = [], pairs = map && !dg.quick && !dg.flipped && !skipDenseCross && dg.nodes.length <= CROSS_CAP ? routeAudit(g, '', null, refs).flatMap((s, k) => s.endsWith(' cross') ? [refs[k]] : []) : [];
  const far = { L: 'right', R: 'left', T: 'bottom', B: 'top' }, dy = e => (e.s.y + e.s.h / 2) - (e.t.y + e.t.h / 2), out = new Map();
  pairs.forEach(p => p.forEach(e => { if (e.back && !e.fixed && !e.fromSide) out.set(e.from + '>' + e.to, ['fromSide', far[e.fs]]); }));
  pairs.forEach(p => { const e = p.filter(e => !e.back && !e.fixed && !e.toSide && /[LR]/.test(e.ts) && dy(e)).sort((a, b) => Math.abs(dy(b)) - Math.abs(dy(a)))[0];
    if (e && !p.some(o => out.has(o.from + '>' + o.to))) out.set(e.from + '>' + e.to, ['toSide', dy(e) > 0 ? 'bottom' : 'top']); });
  let best = g, bestDg = dg, n = pairs.length ? routeAudit(g, '').length : 0;
  const spec = dg.nodes.length >= 28;
  const attempt = d => { const h = layoutGraph({ ...d, flipped: true, ...(spec ? { [SPEC]: true } : {}) }, map), k = routeAudit(h, '').length; if (k < n) { best = h; bestDg = d; n = k; } };
  if (out.size) attempt({ ...dg, edges: dg.edges.map(e => out.has(e.from + '>' + e.to) ? { ...e, [out.get(e.from + '>' + e.to)[0]]: out.get(e.from + '>' + e.to)[1] } : e) });
  // two lines that still cross where neither can take another side without crossing the other (two cards that each feed the
  // same two cards, as web and admin feed kit and api-client in r15's monorepo, issue 111): one of them goes round the outside,
  // out its source's far side and into its target's top (bottom) from beyond. Of the first two crossing pairs, the lines from
  // two cards that both feed both their targets are tried first, then the pairs' own lines, each on its own (on the layout kept so far,
  // and on the first), and the best layout kept. ponytail: up to four layouts more, on views of up to 30 cards; r19/plain takes
  // about four times as long for them, and gains nothing
  const r2 = [], left = n && best !== g ? routeAudit(best, '', null, r2).flatMap((s, k) => s.endsWith(' cross') ? [r2[k]] : []) : pairs;
  const feeds = (s, t) => best.edges.some(o => o.s === s && o.t === t), both = ([a, b]) => { const k = a.t !== b.t && best.edges.filter(o => [a.t, b.t].includes(o.t) && feeds(o.s, a.t) && feeds(o.s, b.t)); return k && k.length >= 4 ? k : []; };
  const round = [...new Set([...left.slice(0, 2).flatMap(both), ...left.slice(0, 2).flat()])].filter(e => !e.back && !e.fixed && !e.fromSide && !e.toSide && /[LR]/.test(e.fs) && /[LR]/.test(e.ts));
  let tries = OUTSIDE_TRIES;
  round.forEach(e => { const side = { fromSide: e.fs === 'R' ? 'left' : 'right', toSide: dy(e) >= 0 ? 'top' : 'bottom' };
    [...new Set([bestDg, dg])].forEach(d => { if (n && tries-- > 0) attempt({ ...d, edges: d.edges.map(x => x.from === e.from && x.to === e.to ? { ...x, ...side } : x) }); }); });
  // fan-in (issue 149): lines into a card that six or more lines come into still cross. One line of such a pair at a time, of
  // the first pair first, goes round the outside (out its source's far side, or into its target's), or its target moves to
  // the foot of its column; a layout with fewer such crossings and no more issues is kept, and the search goes on from it; the
  // view keeps the one found only when it has fewer issues than at the start.
  // r19's logger: boxed 5 → 1, plain 6 → 3. ponytail: 14 layouts more at most, on views of up to 30 cards; a crossing-aware
  // placement would reach plain's last ones (search beside db)
  const fan = Object.create(null); best.edges.forEach(e => { if (!e.back) fan[e.to] = (fan[e.to] || 0) + 1; });
  if (map && dg.fan && !dg.quick && !dg.flipped && dg.nodes.length <= CROSS_CAP && !(dg.nodes.length >= 28 && !((dg.containers || []).length) && dg.edges.length >= 42) && Object.values(fan).some(k => k >= FAN_IN)) {
    const audit = h => { const r = [], is = routeAudit(h, '', null, r), hot = r.filter((p, k) => / (cross|share a line)$/.test(is[k]) && p.some(e => fan[e.to] >= FAN_IN));
      return { hot, n: is.length }; };
    const far = { L: 'right', R: 'left', T: 'bottom', B: 'top' }, tried = new Set(), start = audit(best), g0 = [best, bestDg], lined = new Set(dg.edges.flatMap(e => [e.from, e.to]));
    let cur = start, left = FAN_TRIES;
    const ways = e => [['fromSide', far[e.fs]], ['toSide', far[e.ts]], ['foot', e.to]].map(([k, s]) => {
      if (k !== 'foot') return !e[k] && s && { key: e.from + '>' + e.to + k, d: { ...bestDg, edges: bestDg.edges.map(x => x.from === e.from && x.to === e.to ? { ...x, [k]: s } : x) } };
      if (!bestDg.nodes.some(n => n.id === s)) return null;
      const nodes = bestDg.nodes.map(n => ({ ...n })), me = nodes.find(n => n.id === s), col = nodes.filter(n => n !== me && n.col === me.col), rows = col.filter(n => lined.has(n.id)).map(n => n.row);
      if (!rows.length || me.row > Math.max(...rows)) return null; const r = Math.max(...rows) + 1;
      col.forEach(n => { if (!lined.has(n.id) && n.row > r - 1) n.row++; }); me.row = r; // cards with no line stay under it
      return { key: 'foot ' + s, d: { ...bestDg, nodes } }; });
    for (let more = true; more && cur.hot.length && left > 0;) { more = false;
      for (const e of [...new Set(cur.hot.flat())]) { if (more || e.back || e.fixed) continue;
        for (const w of ways(e)) { if (more || left <= 0 || !w || tried.has(w.key)) continue; tried.add(w.key); left--;
          const h = layoutGraph({ ...w.d, flipped: true, ...(spec ? { [SPEC]: true } : {}) }, map), a = audit(h);
          if (a.n <= cur.n && (a.hot.length < cur.hot.length || a.hot.length === cur.hot.length && a.n < cur.n)) { best = h; bestDg = w.d; cur = a; more = true; } } } }
    if (cur.n >= start.n) [best, bestDg] = g0; // kept only with fewer issues
  }
  if (spec && best !== g && bestDg !== dg) best = layoutGraph({ ...bestDg, flipped: true }, map);
  return best;
}
const CARD_MAX = 1e5; // the largest w or h a card from a model is drawn at (px)
function layoutPass(dg, map, room, last) { // room: { x: { col: px }, y: { row: px } } (lx, ly: a label's, past the boxes'); last: lay out with it, find no more
  const __ms = { t: performance.now() }, t0 = __ms.t, NEST = !map && !!dg.typed && !!dg.nest && !dg[PLAIN], BOXES = NEST || (!map && !!dg.typed && !!dg.shutBoxes); let used = false, turns = false, pitched = false, grew = false, kept = false, farMoved = false, farOnly = false; // NEST: audit 38's ways (PLAIN); used: one of them changed the layout
  const px = x => typeof x === 'number' && x > 0 ? Math.min(x, 2000) : 0; // a gap that is no positive number is the default (audit 9)
  // a card's w or h that is no finite positive number is the default: a string went into the markup as it was (audit cf1); one
  // over CARD_MAX is held there, as a pin far off the grid is (audit 77: w 1e306 made the layout score Infinity or NaN, so bestFlow kept no way)
  const size = x => typeof x === 'number' && Number.isFinite(x) && x > 0 ? Math.min(x, CARD_MAX) : 0;
  const mapDensity = map && !dg.gap && !dg.rgap && dg.edges && dg.edges.length > 40 && dg.nodes && dg.nodes.length >= 40;
  const CG = px(dg.gap) || (map ? (dg.mainSteps && !(Array.isArray(dg.containers) && dg.containers.length) ? 38 : mapDensity ? (dg.nodes.length > 100 ? 110 : 92) : 66) : CG0);
  const RG = px(dg.rgap) || (map ? (mapDensity ? (dg.nodes.length > 100 ? 96 : 84) : 44) : RG0); // family borders and dense maps need open horizontal & vertical corridor tracks
  const NH = dg.nodeH || 64, pitch = NH + RG;
  const C = map ? 16 : 12, STUB = dg.mainSteps ? C : C + 6, SEP = 10; // maps: 16 px clear of other nodes
  const lim = (dg.nodes || []).length + 64, cl = v => Math.max(-lim, Math.min(lim, v)); // a pin far off the grid (1e6, 1e308) is held at its edge: the column and row loops walk every index between
  const nodes = (dg.nodes || []).map((n, i) => {
    const k = kindOf(n.kind, map);
    const w = size(n.w) || (map ? mapNodeW(n) : NW);
    const o = { ...n, k, col: cl(n.col ?? i), row: cl(n.row ?? 0), w, h: size(n.h) || NH };
    if (map) delete o.tag; // a map card's name tag is layout's own (below), never the model's: its fields go into the markup as they are (audit cf1)
    return o;
  });
  const byId = idTable(Object.fromEntries(nodes.map(n => [n.id, n]))); // a card named constructor is found only if drawn
  const cols = dg.abs ? [] : [...new Set(nodes.map(n => n.col))].sort((a, b) => a - b);
  const colX = {}, colW = {}; let x = 0;
  // a card with no line, in a row under every card that has one, sits in a row of its own (#46): it never widens a column
  const ends = new Set((dg.edges || []).filter(e => e.from !== e.to).flatMap(e => [e.from, e.to]));
  let low = -Infinity; for (const n of nodes) if (ends.has(n.id) && n.row > low) low = n.row;
  if (low === -Infinity) ends.clear(); // no lines at all: no such row
  const boxed = new Set((dg.containers || []).flatMap(f => f.nodeIds || [])); // a box's row keeps to the box's columns
  nodes.forEach(n => { n.aside = map && !dg.abs && low > -Infinity && !ends.has(n.id) && n.row > low && !boxed.has(n.id); });
  cols.forEach(c => { const ns = nodes.filter(n => n.col === c && !n.aside); if (ns.length) colW[c] = Math.max(...ns.map(n => n.w)); });
  // a labelled line between neighbouring columns gets a gap wide enough for its label and 27 px of line on each side (a
  // numbered line with no label: for its step mark). A typed view's too, so lines between one pair keep their own labels (risks.md F2)
  const fDefs = dg.containers || [];
  const gapAfter = {}, colOf = Object.create(null), boxOfMap = Object.create(null); let gapWide = null;
  fDefs.forEach(f => (f.nodeIds || []).forEach(id => { boxOfMap[id] = f.id; }));
  const boxOf = id => boxOfMap[id];
  if ((map || dg.typed) && !dg.abs) { nodes.forEach(n => colOf[n.id] = n.col);
    // labelled lines that leave (or reach) one card side by side run 16 px apart, too close for their pills to stack,
    // so the pills sit next to each other: the gap fits them all, with 6 px between pills (sumAll; a map's gap, as ever). In a
    // typed view that holds for the lines whose far ends share a row (sum, by the far end's row): they run side by side all
    // the way. A line to another row has its own stretch into its far node for its label, so of all the lines at the side the
    // widest label counts in full and each other up to LABEL_TRACK, never more than side by side. Counted side by side wherever
    // they led, four lines with labels of 300 px opened a gap of 1250 px between two ranks, and a box across the gap kept a
    // band that wide with nothing in it
    const sum = {}, sumAll = {};
    gapWide = {};
    // a line to a container ends on its box's border, beside the box's nearest column of cards; precompute spans + lane flags
    const inLaneSet = new Set(), kids0 = new Map(), fById = new Map();
    fDefs.forEach(f => { fById.set(f.id, f); kids0.has(f.parent) || kids0.set(f.parent, []); kids0.get(f.parent).push(f);
      if (f.parent != null) { inLaneSet.add(f.parent); (f.nodeIds || []).forEach(i => inLaneSet.add(i)); } });
    const colSpan = new Map(), st0 = fDefs.map(f => [f.id, 0]), on0 = new Set();
    while (st0.length) {
      const top = st0[st0.length - 1], id = top[0];
      if (colSpan.has(id)) { st0.pop(); continue; }
      if (!top[1]) {
        top[1] = 1; on0.add(id);
        for (const k of (kids0.get(id) || [])) if (!colSpan.has(k.id) && !on0.has(k.id)) st0.push([k.id, 0]);
      } else {
        st0.pop(); on0.delete(id);
        const c = fById.get(id); let lo = Infinity, hi = -Infinity;
        if (c) {
          for (const i of (c.nodeIds || [])) { const v = colOf[i]; if (v != null) { if (v < lo) lo = v; if (v > hi) hi = v; } }
          for (const k of (kids0.get(id) || [])) { const s = colSpan.get(k.id); if (s) { if (s[0] < lo) lo = s[0]; if (s[1] > hi) hi = s[1]; } }
        }
        colSpan.set(id, lo <= hi ? [lo, hi] : null);
      }
    }
    const near = (b, other) => { const s = colSpan.get(b); if (other == null || !s) return null;
      return other < s[0] ? s[0] : other > s[1] ? s[1] : null; };
    const inLane = id => inLaneSet.has(id);
    (dg.edges || []).forEach(e => { const p = colOf[e.from] ?? near(e.from, colOf[e.to]), q = colOf[e.to] ?? near(e.to, colOf[e.from]); if (p == null || q == null || (!e.label && e.step == null) || Math.abs(p - q) !== 1) return;
      const c = Math.min(p, q), w = !map ? (dg.turned ? 18 : labelW(e)) : (e.label ? pillW(e.label, e.sublabel) : 0) + (e.step != null ? stepW(e.step) + (e.label ? 4 : 6) : 0), box = boxOf(e.from) !== boxOf(e.to) || !(e.from in colOf) || !(e.to in colOf) ? 48 + ([e.from, e.to].some(inLane) ? 12 : 0) : 0;
      gapAfter[c] = Math.max(gapAfter[c] || 0, w + 54 + box);
      [e.from, e.to].forEach(id => { const far = byId[id === e.from ? e.to : e.from], k = c + '|' + id, t = sum[k + '|' + (far ? far.row : '')] ||= { w: -6, box: 0 }, all = sumAll[k] ||= { w: -6, box: 0, cap: 0, top: 0 };
        t.w += w + 6; t.box = Math.max(t.box, box); all.w += w + 6; all.box = Math.max(all.box, box); all.cap += Math.min(w + 6, LABEL_TRACK); all.top = Math.max(all.top, w);
        const wide = all.w + 54 + all.box; gapWide[c] = Math.max(gapWide[c] || 0, wide); gapAfter[c] = Math.max(gapAfter[c], dg.typed ? Math.max(t.w + 54 + t.box, Math.min(all.w, all.top + all.cap - Math.min(all.top + 6, LABEL_TRACK)) + 54 + all.box) : wide); }); }); }
  const extraX = { ...(room || {}).x }, extraY = { ...(room || {}).y }; // more room after a column (row): for lines with no route, and where a box would touch another box (below)
  // lines from a card to itself, drawn as loops (risks.md F1): the room they take, their ports and routes (selfLoops, and TYPED.loops in src/typed/layout.js)
  const loops = Object.create(null), LP = dg.abs ? null : dg.typed ? TYPED.loops(loops, dg, { byId, extraX, extraY, STUB, RG, CG, SEP, gapAfter }) : (dg.edges || []).some(e => e.from === e.to) ? selfLoops(loops, dg, { byId, extraX, extraY, STUB, RG, CG, SEP, gapAfter }) : null; // a map's loops: only where it has one, so a map with none lays out as before
  const rows = dg.typed && TYPED.rows(dg, nodes, pitch, NH, RG); // a typed view's rows (src/typed/layout.js)
  const gap = c => Math.max(CG, gapAfter[c] || 0) + (extraX[c] || 0);
  const cx = c => { const k = Math.floor(c); return Number.isInteger(c) ? colX[c] : colX[k] + (c - k) * ((colW[k] || NW) + gap(k)); };
  let eyKeys = [], eySum = [0];
  const syncEy = () => { const entries = Object.entries(extraY).map(([k, v]) => [+k, v]).sort((a, b) => a[0] - b[0]);
    eyKeys = entries.map(e => e[0]); eySum = [0]; for (let i = 0; i < entries.length; i++) eySum.push(eySum[i] + entries[i][1]); };
  const rowY = r => { let a = 0, b = eyKeys.length; while (a < b) { const m = (a + b) >> 1; if (eyKeys[m] < r) a = m + 1; else b = m; }
    return (rows ? rows.at(r) : r * pitch) + eySum[a]; };
  syncEy();
  // a typed view's line held to rows (an edge's rows: [first, last, pad], as BPMN's sequence flow to its pool's): what lies more
  // than pad before or after those rows' nodes and the boxes that hold them (by default just past the line in the gap beside
  // them) is shut to it as a card is. The router knows no pool: with the gap beside another pool's row free, a sequence flow
  // ran down it, inside that pool's border
  const HELD = 1e6, NO_RECTS = [], heldMemo = new Map(), heldOut = e => { if (!rows || !Array.isArray(e.rows)) return NO_RECTS;
    const [r0, r1, pad = RG / 2 + 2] = e.rows, key = r0 + '|' + r1 + '|' + pad; let R = heldMemo.get(key); if (R) return R;
    const mine = nodes.filter(n => n.row >= r0 && n.row <= r1), inside = (n, f) => n.x >= f.x && n.y >= f.y && n.x + n.w <= f.x + f.w && n.y + n.h <= f.y + f.h;
    let lo = rowY(r0), hi = rowY(r1) + rows.ht(r1); [...mine, ...families.filter(f => mine.some(n => inside(n, f)))].forEach(b => { lo = Math.min(lo, b.y); hi = Math.max(hi, b.y + b.h); });
    heldMemo.set(key, R = [{ x: -HELD, y: -HELD, w: 2 * HELD, h: HELD + lo - pad }, { x: -HELD, y: hi + pad, w: 2 * HELD, h: HELD }]); return R; };
  const ported = new Set(); if (rows) (dg.edges || []).forEach(e => { if (e.fromPort != null) ported.add(e.from); if (e.toPort != null) ported.add(e.to); });
  const place = () => { heldMemo.clear();
    syncEy();
    x = 0; for (let c = Math.floor(cols[0] ?? 0); c <= Math.ceil(cols[cols.length - 1] ?? 0); c++) { colX[c] = x; x += (colW[c] || NW) + gap(c); }
    nodes.forEach(n => { n.x = cx(n.col) + ((colW[n.col] || n.w) - n.w) / 2; n.y = rowY(n.row); if (map && n.k === 'm-script') { n.h = NH - 22; n.y += 11; } });
    // a typed view's nodes are centred on their row, as they are on their column: a chain of nodes of other sizes, one a rank,
    // is drawn on one axis and its lines run straight (a half row's node between its two rows' centre lines). ROW_TOP: laid out
    // with each node at its row's top, as up to 2026.12.8, which layoutTyped takes for a view of more than 40 nodes and tries where the centred view leaves check() something to say
    // A node with a line that names a port of it stays at its row's top: placePorts spreads its ports from there, so two such
    // nodes side by side have their ports level, and centred they were a few px apart (a notch in every line between them)
    if (rows && !dg[ROW_TOP]) nodes.forEach(n => { if (!ported.has(n.id)) n.y += rows.off(n.row, n.h); });
    // an arranged typed view's main cards (mainCard, layout-flow.md section 12 step 10) centred on the tallest main card of their row
    else if (dg.typed && nodes.some(n => n.mainCard)) { const H = Object.create(null); nodes.forEach(n => { if (n.mainCard) H[n.row] = Math.max(H[n.row] || 0, n.h); });
      nodes.forEach(n => { if (n.mainCard) n.y += (H[n.row] - n.h) / 2; }); }
    let prev = null; // that row in column order: each card at its column, or right of the one before when that one is wider
    nodes.filter(n => n.aside).sort((a, b) => a.row - b.row || a.col - b.col).forEach(n => { if (prev && prev.row === n.row) n.x = Math.max(n.x, prev.x + prev.w + CG); prev = n; });
  };
  if (dg.abs) nodes.forEach(n => { n.x = n.ax; n.y = n.ay; if (map && n.k === 'm-script') { n.h -= 22; n.y += 11; } });
  else place();
  // Family frames enclose ordinary cards, so clicks, ports and focus keep their existing owners.
  // Children contribute their entire frame to their parent's bounds, rather than just their cards.
  // A typed view's boxes (notes/stage-2.md §3.2) take the same code as a map's: their title is the type's (`title`), and a box
  // grows to hold it; laid out turned (direction down), the 24 px header room goes left, the side that becomes the top
  const familyDefs = dg.containers || [], tagged = n => map && (n.author || n.k === 'm-ext'), TB = !map && dg.turned; // tagged: a name tag hangs under the card
  const headW = f => (map ? boxTitleW(String(f.label || f.id), 6.6) : linesW(f.title || f.label || f.id, f.titlePx || (f.head ? 12 : 11))) + 16; // a box's title, as the audit measures it (two lines: at 12 px); a broken one by its widest line (audit 24)
  // a typed box's fit: the text it grows to hold, where that is not its title (a type that draws a longer header, cut to the box,
  // than the box need hold: the lines keep clear of the header as drawn, audit 76); none, its title
  const fitW = f => (!map && typeof f.fit === 'string' ? headW({ ...f, title: f.fit }) : headW(f));
  // and the room a typed box's ports on its header side take past its title (its lines' ends that name a port there, each port
  // 2 px and 10 px a line, 8 px apart, as placePorts spreads them): a frame parameter laid out under the title ran its line
  // through it (audit 76)
  const opp = { L: 'R', R: 'L', T: 'B', B: 'T' }, headSide = TB ? 'L' : 'T', headEdgeMap = new Map();
  (dg.edges || []).forEach(e => ['from', 'to'].forEach(k => {
    const s = EDGE_SIDE[e[k + 'Side']];
    if (e[k] != null && e[k + 'Port'] != null && s && (e.inner === k ? opp[s] : s) === headSide) {
      let by = headEdgeMap.get(e[k]); if (!by) headEdgeMap.set(e[k], by = new Map());
      const p = e[k + 'Port'], cur = by.get(p) || { k: 0, min: 0 };
      const pm = Array.isArray(e.portMin) ? e.portMin[k === 'from' ? 0 : 1] : e.portMin;
      cur.k++; if (Number.isFinite(pm) && pm > cur.min) cur.min = pm; by.set(p, cur);
    }
  }));
  const headPorts = f => { const by = headEdgeMap.get(f.id);
    // and its ports there with no line (bareHead, a count: 12 px each, audit 78)
    const n = (by ? by.size : 0) + (Number.isInteger(f.bareHead) && f.bareHead > 0 ? f.bareHead : 0);
    if (!n) return 0; let t = 8 * (n - 1) + 12 * (n - (by ? by.size : 0)); if (by) for (const { k, min } of by.values()) t += Math.max(min, 2 + 10 * k); return t; };
  const kids = new Map(), held = new Set(familyDefs.flatMap(f => f.nodeIds || [])); // a box's boxes; the cards in a box
  familyDefs.forEach(f => { kids.has(f.parent) || kids.set(f.parent, []); kids.get(f.parent).push(f); });
  // a card in a box (a port: on its owner's border) is in what it lies within; a card in none is in none, though a deep box's padding covers it
  // a box whose title the author broke (its header room grown for the lines) holds only the cards it or a box in it holds:
  // grown up over another box's card, it would otherwise take that card for its own and never move off it (audit 24). Nor
  // does any box hold a card of a box it lies in (outer): grown wider than its cards for its title, it covered that card, and no
  // rule between two boxes moves them apart (audit 41: a deployment node six deep over its parent's artifact)
  // nor does a box grown wider than its cards for its title (byTitle, frameOf's; audit 71: a deployment box's «executionEnvironment»
  // «docker» line, laid out down, grew it over the box beside it, whose artifact it then took for its own)
  const byTitle = new Set(), byPorts = new Map(); // byPorts: px a box grew past its far end for its ports on its header side (headPorts)
  const boxesOf = new Map(), upOf = new Map(familyDefs.map(f => [f.id, f.parent])); // a card's boxes; a box's parent (Euler intervals + cycle fallback)
  familyDefs.forEach(f => (f.nodeIds || []).forEach(id => { boxesOf.has(id) || boxesOf.set(id, []); boxesOf.get(id).push(f.id); }));
  const famIds = [...upOf.keys()], famIdx = new Map(famIds.map((id, i) => [id, i])), nF = famIds.length;
  const treePar = new Int32Array(nF).fill(-1), treeKids = Array.from({ length: nF }, () => []);
  for (let i = 0; i < nF; i++) { const p = upOf.get(famIds[i]); if (famIdx.has(p)) { const pi = famIdx.get(p); treePar[i] = pi; treeKids[pi].push(i); } }
  const tin = new Int32Array(nF), tout = new Int32Array(nF), rootIdx = new Int32Array(nF).fill(-1), depth = new Int32Array(nF);
  let timer = 0, visitedF = 0;
  for (let r = 0; r < nF; r++) if (treePar[r] < 0) {
    const st = [[r, 0]];
    while (st.length) {
      const top = st[st.length - 1], u = top[0];
      if (!top[1]) { tin[u] = ++timer; visitedF++; rootIdx[u] = r; }
      const ks = treeKids[u];
      if (top[1] < ks.length) { const v = ks[top[1]++]; depth[v] = depth[u] + 1; st.push([v, 0]); }
      else { tout[u] = timer; st.pop(); }
    }
  }
  const hasCycle = visitedF < nF;
  const ancIdx = (a, b) => tin[a] <= tin[b] && tout[b] <= tout[a];
  const underWalk = (f, id) => (boxesOf.get(id) || []).some(b => { for (let k = 0; b != null && k <= familyDefs.length; b = upOf.get(b), k++) if (b === f.id) return true; return false; });
  const outerWalk = (f, id) => (boxesOf.get(id) || []).some(b => { for (let k = 0, x = upOf.get(f.id); x != null && k <= familyDefs.length; x = upOf.get(x), k++) if (x === b) return true; return false; });
  const under = (f, id) => { if (hasCycle) return underWalk(f, id); const fi = famIdx.get(f.id); if (fi == null) return false;
    const bs = boxesOf.get(id); if (!bs) return false;
    for (let k = 0; k < bs.length; k++) { const bi = famIdx.get(bs[k]); if (bi != null && ancIdx(fi, bi)) return true; }
    return false; };
  const outer = (f, id) => { if (hasCycle) return outerWalk(f, id); const fi = famIdx.get(f.id); if (fi == null) return false;
    const bs = boxesOf.get(id); if (!bs) return false;
    for (let k = 0; k < bs.length; k++) { const bi = famIdx.get(bs[k]); if (bi != null && bi !== fi && ancIdx(bi, fi)) return true; }
    return false; };
  // nor does a typed box hold a card of a box beside it in the same box (sibling: audit 71, a state's region grown over its
  // sibling region's card by fanned transitions, laid out down, so the two regions were never moved apart). From the second pass
  // of the box gaps below (deep), nor a card of a box in one, at any depth, top-level boxes too (audit 72: two top-level
  // composite states laid out down, and a region over a composite nested in its sibling region, overlapped). The first pass
  // keeps audit 71's rule: a box over such a card only for a pass moved apart there drew more crossings (tests/deployment-stress.json's all)
  let deep = false;
  const siblingWalk = (f, id) => !!dg.typed && (deep || f.parent != null) && (boxesOf.get(id) || []).some(b => { for (let k = 0; b != null && k <= familyDefs.length; b = deep ? upOf.get(b) : null, k++) if (b !== f.id && upOf.get(b) === f.parent) return true; return false; });
  const sibling = (f, id) => { if (!dg.typed || (!deep && f.parent == null)) return false; if (hasCycle) return siblingWalk(f, id);
    const bs = boxesOf.get(id); if (!bs) return false;
    if (!deep) { for (let k = 0; k < bs.length; k++) if (bs[k] !== f.id && upOf.get(bs[k]) === f.parent) return true; return false; }
    const fi = famIdx.get(f.id), pi = f.parent != null ? famIdx.get(f.parent) : null; if (fi == null) return false;
    for (let k = 0; k < bs.length; k++) { const bi = famIdx.get(bs[k]); if (bi == null) continue;
      if (pi == null) { const r = rootIdx[bi]; if (r >= 0 && famIds[r] !== f.id && upOf.get(famIds[r]) === f.parent) return true; }
      else if (bi !== pi && ancIdx(pi, bi) && !ancIdx(fi, bi)) return true;
    }
    return false; };
  const within = (a, b) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h, owns = (f, n) => within(n, f) && (n.owner != null || under(f, n.id) || held.has(n.id) && !sibling(f, n.id) && !(f.head > 0 && brLines(f.title ?? f.label ?? f.id).length > 1) && !byTitle.has(f.id) && !outer(f, n.id));
  // precompute box<->card edge counts (for reach and tracks) and NEST && TB boundary crossings (outs) in O(F + E log F)
  const boxCardEdges = new Map();
  if (((NEST && !TB && !dg.abs) || (!dg.abs && !TB)) && familyDefs.length) {
    (dg.edges || []).forEach(e => {
      if (famIdx.has(e.from) && byId[e.to]) { let m = boxCardEdges.get(e.from); if (!m) boxCardEdges.set(e.from, m = new Map()); m.set(e.to, (m.get(e.to) || 0) + 1); }
      if (e.from !== e.to && famIdx.has(e.to) && byId[e.from]) { let m = boxCardEdges.get(e.to); if (!m) boxCardEdges.set(e.to, m = new Map()); m.set(e.from, (m.get(e.from) || 0) + 1); }
    });
  }
  let outsCount = null;
  if (NEST && TB && familyDefs.length && !hasCycle) {
    const LOG = Math.max(1, Math.ceil(Math.log2(nF + 2))), upJ = new Int32Array(nF * LOG);
    for (let i = 0; i < nF; i++) upJ[i] = treePar[i] >= 0 ? treePar[i] : i;
    for (let j = 1; j < LOG; j++) for (let i = 0; i < nF; i++) upJ[j * nF + i] = upJ[(j - 1) * nF + upJ[(j - 1) * nF + i]];
    const lcaIdx = (a, b) => { if (a < 0 || b < 0 || rootIdx[a] !== rootIdx[b]) return -1;
      if (ancIdx(a, b)) return a; if (ancIdx(b, a)) return b;
      let x = a; for (let j = LOG - 1; j >= 0; j--) { const y = upJ[j * nF + x]; if (!ancIdx(y, b)) x = y; }
      return treePar[x]; };
    const diff = new Int32Array(nF), multiEdges = [];
    const homesOf = id => famIdx.has(id) ? [id] : (boxesOf.get(id) || []);
    (dg.edges || []).forEach(e => {
      const hu = homesOf(e.from), hv = homesOf(e.to);
      if (hu.length <= 1 && hv.length <= 1) {
        const bu = hu.length ? famIdx.get(hu[0]) : -1, bv = hv.length ? famIdx.get(hv[0]) : -1;
        if (bu === bv) return;
        if (bu >= 0) diff[bu]++;
        if (bv >= 0) diff[bv]++;
        if (bu >= 0 && bv >= 0) { const w = lcaIdx(bu, bv); if (w >= 0) diff[w] -= 2; }
      } else multiEdges.push(e);
    });
    const post = []; for (let r = 0; r < nF; r++) if (treePar[r] < 0) {
      const st = [[r, 0]];
      while (st.length) { const top = st[st.length - 1], u = top[0], ks = treeKids[u];
        if (top[1] < ks.length) st.push([ks[top[1]++], 0]); else { st.pop(); post.push(u); } }
    }
    for (let i = 0; i < post.length; i++) { const u = post[i], p = treePar[u]; if (p >= 0) diff[p] += diff[u]; }
    outsCount = diff;
    if (multiEdges.length) {
      const mark = new Int32Array(nF); let tok = 0;
      const markUp = (hs, bit) => { for (const h of hs) for (let u = famIdx.get(h); u != null && u >= 0; u = treePar[u]) mark[u] |= bit; };
      for (const e of multiEdges) {
        tok++; const hu = homesOf(e.from), hv = homesOf(e.to), seenU = [];
        const add = (hs, m) => { for (const h of hs) for (let u = famIdx.get(h); u != null && u >= 0; u = treePar[u]) { if ((mark[u] >> 2) !== tok) { mark[u] = tok << 2; seenU.push(u); } mark[u] |= m; } };
        add(hu, 1); add(hv, 2);
        for (const u of seenU) if ((mark[u] & 3) === 1 || (mark[u] & 3) === 2) outsCount[u]++;
      }
    }
  }
  // laid out down (TB): two or more labelled lines between one pair of a box's cards in neighbouring columns fan out across the
  // pair (TYPED.fan), each label across its own lane; the box holds those lanes and labels, so they keep inside it and off its
  // border. Narrower, the labels found no spot inside and each was set on the other line (audit 26: Mermaid's keyboard example)
  const fanPairs = new Map(); if (TB && dg.typed) (dg.edges || []).forEach(e => { const a = byId[e.from], b = byId[e.to];
    if (!a || !b || a === b || a.row !== b.row || Math.abs(a.col - b.col) !== 1) return; const k = a.col < b.col ? a.id + '\u0001' + b.id : b.id + '\u0001' + a.id;
    fanPairs.set(k, [...(fanPairs.get(k) || []), e]); });
  const fanRoom = members => { const ids = new Set(members.map(n => n.id)), out = [];
    fanPairs.forEach((list, k) => { const [i, j] = k.split('\u0001'); if (list.length < 2 || !ids.has(i) || !ids.has(j) || !list.some(e => e.label || e.step != null)) return;
      const a = byId[i], b = byId[j], bh = list.map(e => (e.label || e.step != null ? labelW(e) : 0)), span = bh.reduce((t, h, q) => t + (q ? Math.max(SEP, (bh[q - 1] + h) / 2 + 6) : 0), 0);
      const mid = (a.y + a.h / 2 + b.y + b.h / 2) / 2, half = span / 2 + Math.max(...bh) / 2 + 8;
      out.push({ x: Math.min(a.x, b.x), y: mid - half, w: Math.max(a.x + a.w, b.x + b.w) - Math.min(a.x, b.x), h: 2 * half }); });
    return out; };
  // and a card's loops (TYPED.loops), with their labels, laid out down: each runs out past the card's top, and its label across
  // that run, which the card's 36 px no longer held (audit 26: order-states laid out down)
  const loopRoom = n => { const r = LP.reach(n.id); return r && { x: n.x, y: n.y - r.top - 8, w: n.w + r.right + 8, h: n.h + r.top + 8 }; };
  // laid out across, a box's 14 px over its card and 24 px of header room hold one loop, 36 px beside the card hold two; more
  // run out through its border (audit 36): the box grows to keep each loop as far inside as one, 26 px under its top
  const loopSide = n => { const r = LP.reach(n.id); return r && { x: n.x, y: n.y - r.top + 10, w: n.w + r.right + 8, h: n.h + r.top - 10 }; };
  const framesNow = () => { const cache = Object.create(null); // a box may be named 'constructor'
    const make = (f, children) => {
      const members = (f.nodeIds || []).map(id => byId[id]).filter(Boolean);
      // laid out right, a typed box with more lines to a card outside it than the card's side holds reaches past the card's top
      // and bottom by a port for each line that goes round, below its title: each line meets the box level with where it runs,
      // none turning in the gap between them (audit 38: five transitions from a composite state of one state crossed)
      const reach = [];
      if (NEST && !TB && !dg.abs && members.length) {
        const cm = boxCardEdges.get(f.id);
        if (cm) cm.forEach((k, cid) => {
          if (held.has(cid) && under(f, cid)) return;
          const c = byId[cid], m = k - Math.max(1, Math.floor(c.h * 0.84 / 14));
          if (m >= 2) reach.push({ x: members[0].x, y: c.y - STUB - 16 * Math.ceil(m / 2) - 4, w: 1, h: c.h + 2 * (STUB + 16 * Math.ceil(m / 2)) + 8 });
        });
      }
      if (reach.length) used = true;
      const rects = [...reach, ...members.map(n => TB ? { x: n.x - 14, y: n.y - 36, w: n.w + 44, h: n.h + 72 } : {x:n.x - 36,y:n.y - 14,w:n.w + 72,h:n.h + 44 + (tagged(n) ? 14 : 0)}), ...(TB ? fanRoom(members) : []), ...(LP ? members.map(n => (TB ? loopRoom : loopSide)(n)).filter(Boolean) : []), ...children];
      if (!rects.length) return null;
      const p = 12, x = Math.min(...rects.map(r => r.x)) - p - (TB ? 24 : 0), y = Math.min(...rects.map(r => r.y)) - p - (TB ? 0 : 24);
      const b = {...f, x, y, w:Math.max(...rects.map(r => r.x+r.w)) + p - x, h:Math.max(...rects.map(r => r.y+r.h)) + p - y};
      // laid out down, its title runs along its top, and the ports there go right of it: the box holds a port's room for each
      // line out of it, up to four (audit 38: as wide as its title, every line through its top met it at one point, or crossed the title)
      const outs = NEST && TB ? (outsCount ? Math.min(4, outsCount[famIdx.get(f.id)] || 0) : Math.min(4, (dg.edges || []).filter(e => { const i = id => id === f.id || under(f, id); return i(e.from) !== i(e.to); }).length)) : 0;
      if (!map) { const k = TB ? 'h' : 'w', hp = dg.typed ? headPorts(f) : 0, was = Math.max(b[k], fitW(f) + 16, hp && headW(f) + 36 + hp); if (dg.typed && was > b[k]) byTitle.add(f.id); else byTitle.delete(f.id); b[k] = Math.max(b[k], fitW(f) + 16 + (outs ? 36 + 16 * outs : 0)); if (b[k] > was) used = true; if (hp && was > b[k]) byPorts.set(f.id, was - b[k]); else byPorts.delete(f.id); b[k] = Math.max(b[k], was); }
      else { // the box fits its title and its badges, which are tabs on its top border, at the right
        const tabs = [...badgesOf(b).map((x, i) => ({ text: x.text, fill: toneOf(x), badge: i, w: tabW(x.text) })), ...(b.unfolds ? [{ text: '⤡', fold: true, w: 28 }] : [])], all = tabs.reduce((a, t) => a + t.w + 4, -4); // an unfolded card's box: its ⤡ folds it (#71)
        // and its change badge, at the top right too: the tabs go left of it, 8 px clear (audit 89: NEW covered a box's badge)
        const cw = chgW(b), cr = cw && cw + 4;
        b.w = Math.max(b.w, boxTitleW(String(b.label || b.id)) + 32 + (tabs.length ? all + 8 : 0) + cr);
        let tx = b.x + b.w - 12 - cr - all; b.tabs = tabs.map(t => { const o = { ...t, x: tx }; tx += t.w + 4; return o; });
      }
      const res = dg.typed ? TYPED.frame(b, TB) : b;
      if (!map) {
        const wKey = TB ? 'h' : 'w', hKey = TB ? 'w' : 'h', prevW = res[wKey];
        if (Number.isFinite(f.minW) && f.minW > res[wKey]) res[wKey] = f.minW;
        if (Number.isFinite(f.minH) && f.minH > res[hKey]) res[hKey] = f.minH;
        const extra = res[wKey] - prevW;
        if (extra > 0 && byPorts.has(f.id)) { const rem = byPorts.get(f.id) - extra; if (rem > 0) byPorts.set(f.id, rem); else byPorts.delete(f.id); }
      }
      return cache[f.id] = res;
    };
    // a box's frame holds its children's: a stack, not recursion, so boxes nest to any depth; a box already on it closes a parent cycle
    const frameOf = f => { const st = [[f, 0, []]], on = new Set([f.id]); let r = cache[f.id];
      while (!r && st.length) { const t = st[st.length - 1], c = (kids.get(t[0].id) || [])[t[1]++];
        if (c) { if (cache[c.id]) t[2].push(cache[c.id]); else if (!on.has(c.id)) { on.add(c.id); st.push([c, 0, []]); } continue; }
        st.pop(); on.delete(t[0].id); const b = make(t[0], t[2]); if (!st.length) return b; if (b) st[st.length - 1][2].push(b); }
      return r; };
    return familyDefs.map(f => frameOf(f)).filter(Boolean);
  };
  // Boxes keep apart: a column (row) gap widens wherever a box would come within 32 px of another box, or of a card outside
  // it, so their borders never touch and a line can run between them. Frames are measured again until nothing is too close.
  const CELL = 256, CELL_LIM = 1e6, cellKey = (cx, cy) => cx * 1048576 + cy;
  const cellBox = (x0, y0, x1, y1, max) => {
    const cx0 = Math.floor(x0 / CELL), cx1 = Math.floor(x1 / CELL), cy0 = Math.floor(y0 / CELL), cy1 = Math.floor(y1 / CELL);
    if (!Number.isSafeInteger(cx0) || !Number.isSafeInteger(cx1) || !Number.isSafeInteger(cy0) || !Number.isSafeInteger(cy1)) return null;
    if (Math.abs(cx0) > CELL_LIM || Math.abs(cx1) > CELL_LIM || Math.abs(cy0) > CELL_LIM || Math.abs(cy1) > CELL_LIM) return null;
    if (cx1 < cx0 || cy1 < cy0 || cx1 - cx0 + 1 > max || cy1 - cy0 + 1 > max || (cx1 - cx0 + 1) * (cy1 - cy0 + 1) > max) return null;
    return [cx0, cx1, cy0, cy1];
  };
  const gridInsert = (grid, huge, r, idx) => {
    const box = cellBox(r.x, r.y, r.x + r.w, r.y + r.h, 64);
    if (!box) { huge.push(idx); return; }
    const [cx0, cx1, cy0, cy1] = box;
    for (let cx = cx0; cx <= cx1; cx++) for (let cy = cy0; cy <= cy1; cy++) {
      const k = cellKey(cx, cy); let b = grid.get(k); if (!b) grid.set(k, b = []); b.push(idx);
    }
  };
  const spanFromBox = (f, nodeGrid, nodeHuge, nodesByX, nodesByY) => {
    let c0 = Infinity, c1 = -Infinity, r0 = Infinity, r1 = -Infinity;
    const visit = n => { if (owns(f, n)) { if (n.col < c0) c0 = n.col; if (n.col > c1) c1 = n.col; if (n.row < r0) r0 = n.row; if (n.row > r1) r1 = n.row; } };
    const box = cellBox(f.x, f.y, f.x + f.w, f.y + f.h, 16);
    if (box) {
      const [cx0, cx1, cy0, cy1] = box, seen = new Set();
      for (let cx = cx0; cx <= cx1; cx++) for (let cy = cy0; cy <= cy1; cy++) {
        const b = nodeGrid.get(cellKey(cx, cy)); if (!b) continue;
        for (let k = 0; k < b.length; k++) { const idx = b[k]; if (!seen.has(idx)) { seen.add(idx); visit(nodes[idx]); } }
      }
      for (let k = 0; k < nodeHuge.length; k++) visit(nodes[nodeHuge[k]]);
    } else {
      const loB = (arr, prop, v) => { let a = 0, b = arr.length; while (a < b) { const m = (a + b) >> 1; if (arr[m][prop] < v) a = m + 1; else b = m; } return a; };
      const hiB = (arr, prop, v) => { let a = 0, b = arr.length; while (a < b) { const m = (a + b) >> 1; if (arr[m][prop] <= v) a = m + 1; else b = m; } return a; };
      const ix0 = loB(nodesByX, 'x', f.x), ix1 = hiB(nodesByX, 'x', f.x + f.w);
      const iy0 = loB(nodesByY, 'y', f.y), iy1 = hiB(nodesByY, 'y', f.y + f.h);
      if (ix1 - ix0 <= iy1 - iy0) for (let k = ix0; k < ix1; k++) visit(nodesByX[k]);
      else for (let k = iy0; k < iy1; k++) visit(nodesByY[k]);
    }
    return c0 <= c1 ? { c0, c1, r0, r1 } : null;
  };
  const tracks = (f, n) => { if (TB) return 0; const k = boxCardEdges.get(f.id)?.get(n.id) || 0, m = k - Math.max(1, Math.floor(n.h * 0.84 / 14));
    return m >= 2 ? STUB + C + (m - 1) * SEP + 4 : 0; };
  if (!dg.abs && familyDefs.length) for (let pass = 0, BOXGAP = 32; pass < 4; pass++) {
    deep = pass > 0;
    const span = ns => ns.length ? { c0: Math.min(...ns.map(n => n.col)), c1: Math.max(...ns.map(n => n.col)), r0: Math.min(...ns.map(n => n.row)), r1: Math.max(...ns.map(n => n.row)) } : null;
    const nodeGrid = new Map(), nodeHuge = [], nodesByX = nodes.slice().sort((a, b) => a.x - b.x), nodesByY = nodes.slice().sort((a, b) => a.y - b.y);
    nodes.forEach((n, idx) => gridInsert(nodeGrid, nodeHuge, n, idx));
    const fr = framesNow().map(f => ({ ...f, s: spanFromBox(f, nodeGrid, nodeHuge, nodesByX, nodesByY) })).filter(f => f.s);
    const cards = nodes.map(n => ({ x: n.x, y: n.y, w: n.w, h: n.h + (tagged(n) ? 14 : 0), s: { c0: n.col, c1: n.col, r0: n.row, r1: n.row }, n }));
    const wantX = {}, wantY = {}, want = (o, k, v) => { if (v > 0) o[k] = Math.max(o[k] || 0, Math.ceil(v)); };
    const at = v => v; // the room goes after that row, a half row too: a card on row .5 leaves a box on 1.5 (a map floored it, audit 42: the room went after row 1, and a card on 1.5 moved down with the box on 2.5, 6 px into it)
    const items = [...fr, ...cards], cardIdx = new Map(); cards.forEach((c, ci) => cardIdx.set(c.n.id, fr.length + ci));
    const itemGrid = new Map(), hugeItems = [];
    items.forEach((it, idx) => gridInsert(itemGrid, hugeItems, it, idx));
    const seenIt = new Int32Array(items.length); let stamp = 0;
    const testPair = (A, B, gap) => {
      if (within(A, B) || (B.n ? owns(A, B.n) : within(B, A)) || !hit(A, B, gap)) return;
      const a = A.s, b = B.s;
      if (a.c1 < b.c0 || b.c1 < a.c0) { const [L, R] = a.c1 < b.c0 ? [A, B] : [B, A], k = Math.floor(L.s.c1); want(wantX, k, (L.x + L.w + gap - R.x) / (Math.min(1, R.s.c0 - k) - L.s.c1 + k)); }
      else if (a.r1 < b.r0 || b.r1 < a.r0) { const [T, U] = a.r1 < b.r0 ? [A, B] : [B, A]; want(wantY, at(T.s.r1), T.y + T.h + BOXGAP - U.y); }
    };
    fr.forEach((A, i) => {
      stamp++;
      const box = cellBox(A.x - BOXGAP, A.y - BOXGAP, A.x + A.w + BOXGAP, A.y + A.h + BOXGAP, 64);
      const checkIdx = idx => { if (idx < fr.length && idx <= i || seenIt[idx] === stamp) return; seenIt[idx] = stamp; const B = items[idx]; testPair(A, B, Math.max(BOXGAP, B.n ? tracks(A, B.n) : 0)); };
      if (box) {
        const [cx0, cx1, cy0, cy1] = box;
        for (let cx = cx0; cx <= cx1; cx++) for (let cy = cy0; cy <= cy1; cy++) { const b = itemGrid.get(cellKey(cx, cy)); if (b) for (let k = 0; k < b.length; k++) checkIdx(b[k]); }
        for (let k = 0; k < hugeItems.length; k++) checkIdx(hugeItems[k]);
      } else { for (let idx = i + 1; idx < items.length; idx++) checkIdx(idx); }
      const cm = boxCardEdges.get(A.id);
      if (cm) cm.forEach((_, cid) => { const idx = cardIdx.get(cid); if (idx != null && seenIt[idx] !== stamp) { seenIt[idx] = stamp; const B = items[idx]; testPair(A, B, Math.max(BOXGAP, tracks(A, B.n))); } });
    });
    // a card's loops (TYPED.loops) run up past its top and right past its right side, and the 32 px a box keeps from the card
    // does not hold the outer ones: a box above the loops keeps 8 px from them, the room a single loop has (audit 36: a second
    // loop ran inside the box above, along its border); a box right of them 32 px, a stub's room and a loop corner's (audit 37:
    // 8 px off, a line into the box took its port level with the loop's first run, its stub ended on the loop, and the router
    // took it over the box and down through its name strip)
    if (LP) nodes.forEach(n => { const r = LP.reach(n.id); if (!r) return;
      const B = { x: n.x, y: n.y - r.top, w: n.w + r.right, h: n.h + r.top, s: span([n]) };
      fr.forEach(A => { if (owns(A, n) || !hit(A, B, 32)) return; const a = A.s, b = B.s;
        if (a.c1 < b.c0 || b.c1 < a.c0) { if (b.c1 < a.c0) { const k = Math.floor(b.c1); want(wantX, k, (B.x + B.w + 32 - A.x) / (Math.min(1, a.c0 - k) - b.c1 + k)); } }
        else if (a.r1 < b.r0 && hit(A, B, 8)) want(wantY, at(a.r1), A.y + A.h + 8 - B.y); }); });
    if (!Object.keys(wantX).length && !Object.keys(wantY).length) { if (deep) break; continue; } // nothing too close by audit 71's rule: once more by the deep one
    Object.entries(wantX).forEach(([k, v]) => { extraX[k] = (extraX[k] || 0) + v; }); Object.entries(wantY).forEach(([k, v]) => { extraY[k] = (extraY[k] || 0) + v; });
    place();
  }
  // a label's room comes on top of what keeps the boxes apart
  if (room && (room.lx || room.ly)) { for (const [k, o] of [['lx', extraX], ['ly', extraY]]) Object.entries(room[k] || {}).forEach(([g, v]) => { o[g] = (o[g] || 0) + v; }); place(); }
  // decorations hanging on a node's top/bottom border (kind tab, step badge, ⤢ badge, author name tag):
  // ports keep off them, routes and labels treat the name tag as an obstacle
  if (map) nodes.forEach(n => {
    n.decoT = []; n.decoB = [];
    let tx = n.x + 12; mapTabs(n).forEach(t => { n.decoT.push([tx - 6, t.w + 12]); tx += t.w + 4; });
    if (n.step) n.decoT.push([n.x - 10, 24]);
    if (n.kids || n.opens) n.decoT.push([n.x + n.w - 46, 40]);
    if (n.author || n.k === 'm-ext') {
      const aMap = dg.authors && typeof dg.authors === 'object' ? dg.authors : null;
      const rawA = aMap && Object.hasOwn(aMap, n.author) ? aMap[n.author] : null;
      const A = rawA && typeof rawA === 'object' && !Array.isArray(rawA) ? rawA : {}, max = n.w - 40;
      let t = n.author ? '@' + n.author : 'unknown';
      // cut by whole grapheme clusters (never half an emoji or ZWJ/keycap sequence): the j-th cut keeps all but j + 1 of them and
      // adds an ellipsis; the first that fits, or is 4 long or less, found by halves (a character at a time was quadratic in the author's length, audit cf1)
      const ends = graphemeEnds(t), nG = ends ? ends.length - 1 : t.length, endAt = j => ends ? ends[j] : j;
      const over = (x, gc) => gc > 4 && sansW(x, 10, .92) + 42 > max;
      if (over(t, nG)) { const cutAt = j => { const k = Math.max(0, nG - 1 - j); return [t.slice(0, endAt(k)) + '…', k + 1]; };
        t = cutAt(lastOk(0, nG - 1, j => over(...cutAt(j))) + 1)[0]; }
      const w = Math.ceil(sansW(t, 10, .92) + 42);
      n.tag = { x: n.x + n.w - 12 - w, y: n.y + n.h - 9, w, h: 22, text: t, img: A.avatar || '', name: A.name || '' };
      n.decoB.push([n.tag.x - 2, n.tag.w + 4]);
    }
  });
  // an author's name tag only: a typed card's tag is its text ("[Container]"), and its NaN box sorted the grid's lines out of order,
  // so the router's binary search marked no card in the way and lines ran through cards (bookshop-c4's order queue)
  const tagRects = nodes.filter(n => n.tag?.w).map(n => ({ x: n.tag.x - 2, y: n.tag.y - 2, w: n.tag.w + 4, h: n.tag.h + 6 }));
  const families = framesNow();
  families.forEach(f => (f.tabs || []).forEach(t => tagRects.push({ x: t.x - 2, y: f.y - 10, w: t.w + 4, h: 19 }))); // lines and labels keep off a box's tabs
  // intake sources: brand badges stacked left of the node they feed, each with its own short feeds line
  const intake = map ? (Array.isArray(dg.intake) ? dg.intake : []).filter(b => b && typeof b === 'object' && !Array.isArray(b) && byId[b.to]).map((b, i, all) => {
    const n = byId[b.to], mine = all.filter(o => o.to === b.to), k = mine.indexOf(b), off = k - (mine.length - 1) / 2;
    const cx = n.x - 72, cy = n.y + n.h / 2 + off * 34, py = n.y + n.h / 2 + off * Math.min(16, (n.h - 20) / Math.max(1, mine.length - 1));
    const ex = n.x - 38 + Math.abs(off) * 6; // nested elbows: an outer badge turns nearer the card, so lines never cross
    return { ...b, cx, cy, r: 14, pts: simplify([[cx + 15, cy], [ex, cy], [ex, py], [n.x, py]]) };
  }) : [];
  intake.forEach(b => tagRects.push({ x: b.cx - b.r - 4, y: b.cy - b.r - 4, w: 2 * b.r + 8, h: 2 * b.r + 8 }));
  /* ---- routing: one orthogonal route per edge, no shared trunks ----
     Ported in approach from archify's router (MIT): renderers/shared/route-quality.mjs
     shortestOrthogonalGridRoute + renderers/architecture/routing.mjs. Each edge gets its own
     port, spread along the node side in the order its far end lies; then a sparse orthogonal
     visibility grid (node edges ± clearance, endpoint stubs, gap centre lines, earlier routes
     ± separation) is searched with Dijkstra, carrying the incoming direction so turns cost a
     bend penalty. Earlier routes may never be overlapped and are crossed only when no clean
     route exists; earlier labels are obstacles, so later routes keep clear of them. */
  // an end may be a container: the line ends on its box's border, whose title the ports keep clear of (not a box and
  // something inside it: that has no line, but a typed view's inner line)
  const ringW = f => (!map && f.ring ? (f.ring.L || 0) + (f.ring.R || 0) : 0);
  const ringOf = f => { const r = !map && f.ring; if (!r) return null; const L = r.L || 0, R = r.R || 0, T = r.T || 0, B = r.B || 0; return TB ? [T, B, L, R] : [L, R, T, B]; };
  const headOf = f => Math.min((TB ? f.h : f.w) - ringW(f) - 16, headW(f)); // the length of a box's title along its header
  // (a box with a fit, its title cut to it: hdFit and decoFit, the title it was sized for, by which placePorts centres its ports as
  // before, those clear of the title as drawn, audit 76)
  const headFit = f => Math.min((TB ? f.h : f.w) - ringW(f) - 16, fitW(f)), fitted = f => !map && typeof f.fit === 'string';
  const boxEnd = Object.fromEntries(families.map(f => { const ring = ringOf(f), dx = ring ? ring[0] : 0; return [f.id, { id: f.id, label: f.label || f.id, box: true, x: f.x, y: f.y, w: f.w, h: f.h, hd: TB ? headOf(f) : 0,
    decoT: TB ? [] : [[f.x + dx + 8, headOf(f)], ...(f.tabs || []).map(t => [t.x - 6, t.w + 12])], decoB: [],
    ...(fitted(f) ? { hdFit: TB ? headFit(f) : 0, decoFit: TB ? [] : [[f.x + dx + 8, headFit(f)], ...(f.tabs || []).map(t => [t.x - 6, t.w + 12])] } : {}),
    ...(byPorts.has(f.id) ? { grew: byPorts.get(f.id) } : {}),
    ...(ring ? { ring } : {}), ...(ring && f.head > 0 ? { headOff: f.head } : {}) }]; }));
  const endOf = Object.assign(Object.create(null), boxEnd, byId), end = id => endOf[id], holds = (b, n) => b.box && n !== b && n.x >= b.x && n.y >= b.y && n.x + n.w <= b.x + b.w && n.y + n.h <= b.y + b.h;
  // a line between a box and something inside it is no line: inside by what the box holds (its cards, its boxes and theirs), not by
  // where it lies, as viewEdges decides it for a map; a box grown over a card it does not hold dropped that card's line to the box
  // (audit 41: the integration fixture's system view, pricing with no pin). A port, on its owner's border, by where it lies, as before
  const famIn = (b, x) => { if (!hasCycle) { const bi = famIdx.get(b), xi = famIdx.get(x); return bi != null && xi != null && bi !== xi && ancIdx(bi, xi); }
    for (let k = 0, y = upOf.get(x); y != null && k <= familyDefs.length; y = upOf.get(y), k++) if (y === b) return true; return false; };
  const joins = (b, n) => b.box && n !== b && (n.box ? famIn(b.id, n.id) : n.owner != null ? holds(b, n) : under(b, n.id));
  const edges = (dg.edges || []).filter(e => { const s = end(e.from), t = end(e.to); if (!s || !t || (e.from === e.to && !loops[e.from])) return false;
    if (!(LP && e[e.inner + 'Port'] != null) && (joins(s, t) || joins(t, s))) { warn(`no line for edge ${e.id ?? e.from + '->' + e.to}: it joins the box "${(joins(s, t) ? s : t).id}" and something inside it`); return false; }
    return true; }).map(e => ({ ...e, s: end(e.from), t: end(e.to) }));
  const segsOf = pts => pts.slice(0, -1).map((a, i) => [a, pts[i + 1]]);
  const segHitsRect = (a, b, r) => { const x1 = Math.min(a[0], b[0]), x2 = Math.max(a[0], b[0]), y1 = Math.min(a[1], b[1]), y2 = Math.max(a[1], b[1]); return x2 > r.x && x1 < r.x + r.w && y2 > r.y && y1 < r.y + r.h; };
  const nodeGridT = nodes.length > 40 ? new Map() : null, nodeHugeT = [];
  if (nodeGridT) nodes.forEach((n, idx) => gridInsert(nodeGridT, nodeHugeT, n, idx));
  const through = (pts, e, m = 2) => {
    const ss = segsOf(pts);
    if (!nodeGridT) return nodes.find(n => n !== e.s && n !== e.t && ss.some(([a, b]) => segHitsRect(a, b, { x: n.x + m, y: n.y + m, w: n.w - 2 * m, h: n.h - 2 * m })));
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < pts.length; i++) { const p = pts[i]; if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
    const box = cellBox(x0 - 4, y0 - 4, x1 + 4, y1 + 4, 256);
    if (!box) return nodes.find(n => n !== e.s && n !== e.t && ss.some(([a, b]) => segHitsRect(a, b, { x: n.x + m, y: n.y + m, w: n.w - 2 * m, h: n.h - 2 * m })));
    const seen = new Set(), [cx0, cx1, cy0, cy1] = box;
    for (let cx = cx0; cx <= cx1; cx++) for (let cy = cy0; cy <= cy1; cy++) {
      const b = nodeGridT.get(cellKey(cx, cy)); if (!b) continue;
      for (let k = 0; k < b.length; k++) { const idx = b[k]; if (seen.has(idx)) continue; seen.add(idx); const n = nodes[idx]; if (n !== e.s && n !== e.t && ss.some(([a, b]) => segHitsRect(a, b, { x: n.x + m, y: n.y + m, w: n.w - 2 * m, h: n.h - 2 * m }))) return n; }
    }
    for (let k = 0; k < nodeHugeT.length; k++) { const n = nodes[nodeHugeT[k]]; if (n !== e.s && n !== e.t && ss.some(([a, b]) => segHitsRect(a, b, { x: n.x + m, y: n.y + m, w: n.w - 2 * m, h: n.h - 2 * m }))) return n; }
    return undefined;
  }; // a card it does not join (m: how far in it may run; less than 0, how far off it keeps)
  const famGrid = new Map(), famHuge = [];
  families.forEach((f, idx) => gridInsert(famGrid, famHuge, f, idx));
  const famsAt = (r, out = []) => {
    const box = cellBox(r.x, r.y, r.x + r.w, r.y + r.h, 256);
    if (!box) return families;
    const [cx0, cx1, cy0, cy1] = box, seen = new Set();
    for (let cx = cx0; cx <= cx1; cx++) for (let cy = cy0; cy <= cy1; cy++) { const b = famGrid.get(cellKey(cx, cy)); if (b) for (let k = 0; k < b.length; k++) if (!seen.has(b[k])) { seen.add(b[k]); out.push(families[b[k]]); } }
    for (let k = 0; k < famHuge.length; k++) out.push(families[famHuge[k]]);
    return out;
  };
  // fixed edges arrive with their route already drawn (the hub comb); the router works around them
  // a loop back out of a family runs under the frames: out the source's right side, down past every frame and card it
  // would cut through, left along the bottom, and up the gap right of its target into its near side, the lowest port
  // there (issue 128); where that would cut through a card, up into the target's bottom, as before. Loops into one target
  // nest: the outer comes up nearer the card, into the lower port.
  const inFamMap = new Map(), inFam = n => { let fs = inFamMap.get(n); if (!fs) { fs = families.length ? famsAt(n).filter(f => n.x >= f.x && n.x + n.w <= f.x + f.w && n.y >= f.y && n.y + n.h <= f.y + f.h) : []; inFamMap.set(n, fs); } return fs; };
  const unders = edges.filter(e => map && e.back && !e.fixed && (inFam(e.s).length || inFam(e.t).length));
  unders.forEach((e, k) => {
    // the source's other outgoing wires keep its middle port; the loop leaves lower down
    const { s, t } = e, sy = s.y + s.h / 2 + (edges.some(o => o !== e && o.from === s.id && !o.back) ? s.h / 4 : 0);
    const xr = Math.max(s.x + s.w + 22, ...inFam(s).map(f => f.x + f.w + 14)) + k * 10;
    const tx = t.tag ? Math.max(t.x + 12, (t.x + t.tag.x - 2) / 2) : t.x + t.w / 2, ty = t.y + t.h + (t.kids || t.opens ? 8 : 0);
    const xn = t.x + t.w + 16 + 10 * unders.slice(k + 1).filter(o => o.t === t).length, near = xn < xr;
    const span = nodes.filter(n => n.x < xr && n.x + n.w > (near ? xn : tx)), yb = Math.max(...[...inFam(s), ...inFam(t)].map(f => f.y + f.h), ...span.map(n => n.y + n.h + (n.tag ? 22 : 8))) + 24 + k * 10;
    const pts = [[s.x + s.w, sy], [xr, sy], [xr, yb]], up = [[xn, yb], [xn, t.y + t.h / 2], [t.x + t.w, t.y + t.h / 2]], bottom = [[tx, yb], [tx, ty]];
    if (near && !through([...pts, ...up], e, -2)) { e.fixed = [...pts, ...up]; e.under = k + 1; }
    else if (!through([...pts, ...bottom], e, -2)) { e.fixed = [...pts, ...bottom]; e.under = true; } // one that would cut through a card is left to the router
  });
  if (LP) LP.mark(edges);
  const free = edges.filter(e => !e.fixed);
  edges.filter(e => e.fixed && !e[OWN_ROUTE]).forEach(e => { e.pts = e.fixed; e.p1 = e.pts[0]; e.p2 = e.pts[e.pts.length - 1]; e.fs = 'R'; e.ts = e.under > 0 ? 'R' : e.under ? 'B' : 'L'; e.stubs = []; e.how = e.under ? 'under' : 'comb'; });
  const sides = {};
  const pushSide = (n, side, e, other) => ((sides[n.id + '|' + side] ||= []).push({ e, other, n }));
  free.forEach(e => {
    const { s, t } = e, sc = s.x + s.w / 2, tc = t.x + t.w / 2, sy = s.y + s.h / 2, ty = t.y + t.h / 2;
    const gapX = tc > sc ? t.x - (s.x + s.w) : s.x - (t.x + t.w), gapY = ty >= sy ? t.y - (s.y + s.h) : s.y - (t.y + t.h);
    if (s.box || t.box ? gapX >= gapY : gapX > 24) { e.fs = tc > sc ? 'R' : 'L'; e.ts = tc > sc ? 'L' : 'R'; } // a box: the sides facing across the wider gap
    else { e.fs = ty >= sy ? 'B' : 'T'; e.ts = ty >= sy ? 'T' : 'B'; }
    if (EDGE_SIDE[e.fromSide]) e.fs = EDGE_SIDE[e.fromSide]; if (EDGE_SIDE[e.toSide]) e.ts = EDGE_SIDE[e.toSide];
    // a line between a port on a box's border and a part inside the box (e.inner: that end leaves the port inwards, and its
    // fromSide or toSide is the way in) meets the part on the side that faces the port. By the centres alone a part left of
    // the middle of its box took the line of the left border's port on its right side, and the passes after brought it round
    // into the part's top with a hook; a side the model or the type gives the part's end still wins
    if (dg.typed && e.inner === 'from' && EDGE_SIDE[e.fromSide] && !EDGE_SIDE[e.toSide] && !t.box) e.ts = FACING[EDGE_SIDE[e.fromSide]];
    if (dg.typed && e.inner === 'to' && EDGE_SIDE[e.toSide] && !EDGE_SIDE[e.fromSide] && !s.box) e.fs = FACING[EDGE_SIDE[e.toSide]];
  });
  // a side holds only as many ports as fit 14px apart; the steepest extras move to the top/bottom side
  const sideSpan = (n, side) => { // longest stretch of a top/bottom border free of decorations
    const decos = side === 'T' ? n.decoT : side === 'B' ? n.decoB : null;
    if (!decos || !decos.length) return null;
    let spans = [[n.x + 8, n.x + n.w - 8]];
    decos.forEach(([dx, dw]) => { spans = spans.flatMap(([a, b]) => { const c = dx - 8, d = dx + dw + 8; if (d <= a || c >= b) return [[a, b]]; return [[a, c], [d, b]].filter(([p, q]) => q - p > 0); }); });
    const best = spans.sort((p, q) => (q[1] - q[0]) - (p[1] - p[0]))[0];
    return best && best[1] - best[0] >= 24 ? best : null;
  };
  const PORT = 14, cap = (n, side) => { const sp = sideSpan(n, side); return Math.max(1, Math.floor(((side === 'L' || side === 'R') ? n.h : sp ? sp[1] - sp[0] : n.w) * 0.84 / PORT)); };
  // a card's loops (TYPED.loops) take the room over its top and right of it: the bottom (top) of another card that faces that
  // room takes no extra line, whose stub would end on a loop (audit 37: laid out right, a line moved to the bottom of the card
  // over a card with a loop ran along the loop's last run); a card's own top holds its lines left of its loop's port
  const loopRooms = LP ? nodes.map(m => { const r = LP.reach(m.id); return r && { m, x: m.x + m.w / 2 - SEP, y: m.y - r.top - SEP, w: m.w / 2 + r.right + 2 * SEP, h: r.top + SEP }; }).filter(Boolean) : [];
  const facesLoop = (n, side) => loopRooms.some(r => r.m !== n && hit(r, side === 'T' ? { x: n.x, y: n.y - STUB, w: n.w, h: STUB } : { x: n.x, y: n.y + n.h, w: n.w, h: STUB }));
  // a typed view's lines between two cards level with each other with a card between them on their row go round it, over or
  // under; FAR (layoutTyped's second try) gives each a way, under but where it would cross one that goes under (each spanning
  // one end of the other, or both the same two cards), shortest first: a line moved off a full side takes the side its way
  // gives, and on a card's side the lines that go over take the ports above the others and those that go under the ports below
  // them (audit 78: two returns each two states back, both over the top, crossed; an activity's two decisions' "no" lines,
  // both under, crossed; two returns from the last state to the first crossed each other)
  const midY = c => c.y + c.h / 2, midX = c => c.x + c.w / 2, flat = (a, b) => Math.abs(midY(a) - midY(b)) < Math.min(a.h, b.h) / 2;
  const skips = dg[FAR] ? free.filter(e => e.s !== e.t && !e.inner && /^[LR]$/.test(e.fs) && /^[LR]$/.test(e.ts) && flat(e.s, e.t)
    && nodes.some(c => c !== e.s && c !== e.t && !c.box && flat(c, e.s) && (midX(c) - midX(e.s)) * (midX(c) - midX(e.t)) < 0)) : [];
  if (dg.typed && !dg[FAR] && nodes.length <= 30) farMoved = true; // layoutTyped may lay it out with FAR
  const way = new Map(); if (dg[FAR]) { const span = e => [Math.min(midX(e.s), midX(e.t)), Math.max(midX(e.s), midX(e.t))], cut = (a, b) => (a[0] < b[0] && b[0] < a[1] && a[1] < b[1]) || (b[0] < a[0] && a[0] < b[1] && b[1] < a[1]) || (a[0] === b[0] && a[1] === b[1]);
    [...skips].sort((a, b) => (span(a)[1] - span(a)[0]) - (span(b)[1] - span(b)[0])).forEach(e => { const p = span(e), hit2 = w => [...way].some(([d, v]) => v === w && cut(p, span(d))); way.set(e, hit2('B') && !hit2('T') ? 'T' : 'B'); }); }
  // twin: a line that goes round with another out of the same side of its card the same way (FAR's), once each line has its side
  const twin = o => way.has(o) && free.some(d => d !== o && way.get(d) === way.get(o) && d.s === o.s && d.fs === o.fs);
  const edgesByNode = new Map();
  free.forEach(e => {
    let a = edgesByNode.get(e.s); if (!a) edgesByNode.set(e.s, a = []); a.push(e);
    if (e.t !== e.s) { let b = edgesByNode.get(e.t); if (!b) edgesByNode.set(e.t, b = []); b.push(e); }
  });
  for (let pass = 0; pass < 2; pass++) nodes.forEach(n => {
    const nEdges = edgesByNode.get(n) || [];
    ['R', 'L'].forEach(side => {
      const mine = nEdges.filter(e => (e.s === n && e.fs === side) || (e.t === n && e.ts === side));
      const over = mine.length - cap(n, side); if (over <= 0) return;
      const far = e => { const o = e.s === n ? e.t : e.s; return (o.y + o.h / 2) - (n.y + n.h / 2); };
      // lines to a box level with the card (NEST: or to a card on its row) take its top and bottom by turns: on one side, two of them leave the box's side one
      // above the other and turn the same way, and the lower one's track ran up through the upper one's stub end (audit 37: laid
      // out right, four transitions from a composite state to the state beside it, two of them on one track; audit 38: seven
      // between two states, all moved went under the card, where the row below left one track)
      const oth = e => e.s === n ? e.t : e.s, level = o => (!TB || NEST) && o.box && o.y < n.y && o.y + o.h > n.y + n.h, turn = new Map();
      // a typed view's main line (an arranged view's, mainLine) keeps its side, the middle port mainPort gives it, and a line
      // beside it moves instead (audit 68: an arranged overview's merge, one port high, sent its main line out of its side and
      // round the loop-back flow that took the port, so the two crossed); layoutTyped lays the view out as before too and keeps
      // the one check() has less to say of (the activity stress view drew a crossing more). A map's lines move as before
      const pin = dg.typed && !dg[MAIN_SIDE], pinned = e => !!(pin && e.mainLine), steep = (a, b) => Math.abs(far(b)) - Math.abs(far(a));
      if (pin && mine.some(e => e.mainLine)) { const was = [...mine].sort(steep).slice(0, over); if (was.some(e => e.mainLine)) kept = true; }
      // (FAR, a typed view's: of lines as steep, the one to the farthest card moves, as it goes round the nearer ones anyway; by
      // the model's order, the line to the state beside the first moved under it, and two returns from the last crossed it, audit 78)
      // (and of lines as steep to cards off its row, the one that climbs most for its run: a line to a card up and far along the row above, moved
      // over the card, came back down under the row and crossed the line to the near card it had passed, audit 79)
      const reach = e => Math.abs(oth(e).x + oth(e).w / 2 - (n.x + n.w / 2)), slope = e => (flat(n, oth(e)) ? 0 : Math.abs(far(e)) / Math.max(1, reach(e)));
      const byFar = (a, b) => { const k = pinned(a) - pinned(b) || steep(a, b), sl = k || dg[FAR_78] ? 0 : slope(b) - slope(a); if (sl) farOnly = true; return k || sl || reach(b) - reach(a); };
      const moved = mine.sort(dg[FAR] ? byFar : (a, b) => pinned(a) - pinned(b) || steep(a, b)).filter(e => !facesLoop(n, far(e) < 0 ? 'T' : 'B')).slice(0, over);
      moved.forEach(e => {
        const o = oth(e), k = turn.get(o) || 0, all = mine.every(d => oth(d) === o), two = !!(level(o) || NEST && !o.box && Math.abs(far(e)) < 1) && (all || NEST && !dg[TURNS] && (TB || !!level(o)) && moved.filter(d => oth(d) === o).length > 1) && moved.length > 1; turn.set(o, k + 1); if (two && (TB || !level(o))) used = true; if (two && !all) turns = true;
        const ns = way.has(e) && !two ? way.get(e) : (far(e) < 0) !== (two && k % 2 === 1) ? 'T' : 'B';
        if (e.s === n) e.fs = ns; else e.ts = ns;
      });
    });
  });
  free.forEach(e => { pushSide(e.s, e.fs, e, e.t); pushSide(e.t, e.ts, e, e.s); });
  edges.filter(e => e.under > 0).forEach(e => pushSide(e.t, 'R', e, e.s)); // a loop under the boxes takes its port with the side's other lines
  if (LP) LP.ports(pushSide, sides);
  const portAt = (it, side, p) => { if (it.n === it.e.s && it.e.fs === side) it.e.p1 = p; else it.e.p2 = p; };
  // A typed view's lines into one side stand as far apart as the labels they carry there take (labelPitch: 0 where neither of
  // two neighbours carries one, and the side's own gap holds). An end's role is drawn 8 px before its line in the side's order
  // (over a line that leaves sideways, left of one that leaves up or down) and its multiplicity 8 px after it (endLabels,
  // src/typed/draw.js), each clear of the next line by 4 px or by that line's end symbol (headRoom); a label of two rows or more on
  // its line, or one cut that TYPED.relabel wraps to two, takes half its height and 3 px either side of a line that leaves sideways
  // (two rows are counted: a label that wraps to three stays cut between close neighbours). 16 px apart,
  // three lines into one side piled their multiplicities by the first line or marched them along it, and a long label
  // between two others stayed cut. Two lines to one node keep the room their far ends' labels take too, so they run level
  const endsRead = new Map(), readEnd = (e, at, kind, wide, v) => { endsRead.set(e.id + '\u0001' + at + kind + (wide ? 1 : 0), [e.id, at, kind, wide, v]); return v; };
  const endRoom = (it, side, kind, far) => { const L = it.e.end && it.e.end.labels, mine = it.n === it.e.s && it.e.fs === side, at = mine !== !!far ? 'from' : 'to', wide = (side === 'L' || side === 'R') === !!TB;
    return readEnd(it.e, at, kind, wide, endRoomOf(L && L[at] && L[at][kind], wide)); };
  const rowsRoom = (it, side) => { const e = it.e; if (!e.label || (side === 'L' || side === 'R') === !!TB) return 0;
    const full = String((e.step != null ? e.step + ' \u00b7 ' : '') + e.label).split(EDGE_BREAK), rows = Math.max(full.length, widest(full, r => textW(r, 10)) > (e.cut || 150) ? 2 : 1);
    return rows > 1 ? (18 + EDGE_LH * (rows - 1)) / 2 + 3 : 0; };
  // the room a line's own end symbol takes of the gap to a neighbour's label: half its height and 1 px, 4 px at least (ENDS, src/typed/draw.js)
  const headRoom = (it, side, far) => { const mine = it.n === it.e.s && it.e.fs === side, at = mine !== !!far ? 'from' : 'to'; return readEnd(it.e, at, 'head', false, headRoomOf(it.e.end && it.e.end[at])); };
  const labelPitch = (a, b, side) => { if (!dg.typed || map) return 0; // a before b in the side's order
    const ends = far => { const m = endRoom(a, side, 'mult', far), r = endRoom(b, side, 'role', far); return m && r ? m + r + 17 : m ? m + 8 + headRoom(b, side, far) : r ? r + 8 + headRoom(a, side, far) : 0; };
    return Math.max(ends(false), a.other === b.other ? ends(true) : 0, rowsRoom(a, side), rowsRoom(b, side)); };
  // the pitches of a side's ports in their order, each the gap or the labels' room where that is more, the more taken down
  // together where the side (room: from its first port to its last) is too short for them; null where no label asks for more
  // (dg.ownGap: the view laid out with each side's own gap, no port moved for a label. layoutTyped lays a view whose ports moved
  // out that way too, and keeps the one that draws fewer crossings, lines on one line and labels on lines; a field, as dg.endSides)
  // (a port moved for a label lies on a 1/64 px grid, onGrid: summed from scaled pitches, two ports that are one coordinate on
  // paper, each where its side's middle 84 % starts, came out 7.68 and 7.679999999999993, two tracks to the router, which
  // compares coordinates as they are and laid one line on the other. A port that kept its place has the side's own coordinate)
  const onGrid = v => Math.round(v * 64) / 64;
  const pitches = (items, side, gap, room) => { if (items.length < 2 || nodes.length > LABEL_PITCH_CAP || dg.ownGap) return null; const P = items.slice(1).map((b, i) => Math.max(gap, labelPitch(items[i], b, side)));
    const more = P.reduce((n, v) => n + v - gap, 0); if (!(more > 0)) return null; const f = Math.min(1, Math.max(0, room - gap * P.length) / more);
    if (f > 0) pitched = true;
    return f > 0 ? P.map(v => gap + (v - gap) * f) : null; };
  Object.entries(sides).sort(([, a], [, b]) => !!a[0].n.box - !!b[0].n.box).forEach(([key, list]) => { // cards first: a box's port lines up with them
    const side = key.split('|').pop(), vertical = side === 'L' || side === 'R';
    const n = list[0].n;
    if (n.box) { // each port in line with its line's other end where the border allows (a straight line): below the title on
      // a side, off the title, tabs and corners on top or bottom; in that order, 16 (26) px apart
      // (a typed view's nodes centred on their rows, not ROW_TOP: a line that leaves its other end's top or bottom for a side of
      // the box comes in over, or under, that end's row, where it runs past what stands between them. In line with that end's
      // top it came down beside the box to a port 5 px over the line of a fork bar taller than its end, which crossed it)
      const over = it => { const o = it.other, os = it.e.s === n ? it.e.ts : it.e.fs; if (!rows || dg[ROW_TOP] || !vertical || o.box || !Number.isFinite(o.row) || (os !== 'T' && os !== 'B')) return null;
        return os === 'T' ? Math.min(o.y - STUB, rowY(o.row) - RG / 2) : Math.max(o.y + o.h + STUB, rowY(o.row) + rows.ht(o.row) + RG / 2); };
      const want = it => { const q = it.e.s === n ? it.e.p2 : it.e.p1, o = it.other; return q ? (vertical ? over(it) ?? q[1] : q[0]) : vertical ? o.y + o.h / 2 : o.x + o.w / 2; };
      // (turned: the title runs down the left side, and the sides across the header room are the top and bottom)
      const across = TB ? !vertical : vertical, a0 = vertical ? n.y : n.x, len = vertical ? n.h : n.w;
      const sp = across ? [a0 + 40, a0 + len - 16] : TB ? [side === 'L' ? n.y + n.hd + 16 : n.y, n.y + n.h] : sideSpan(n, side) || [n.x, n.x + n.w];
      let lo = across ? sp[0] : Math.max(sp[0], a0 + 20), hi = across ? sp[1] : Math.min(sp[1], a0 + len - 20); if (hi < lo) lo = hi = (lo + hi) / 2;
      // a typed view's span too short for its lines (a title that fills the side, audit 44: laid out down, two paths into an
      // execution environment's top met at one point) grows over the title until its ports lie PORT apart; layoutTyped lays the
      // view out without that too and keeps the one check() has less to say of (a dense view's other lines took worse ways)
      let gap = Math.min(vertical ? 16 : 26, (hi - lo) * 0.84 / list.length);
      if (dg.typed && !dg[SPAN] && list.length > 1 && gap < PORT) { grew = true; const need = (list.length - 1) * PORT, f0 = a0 + 20, f1 = a0 + len - 20;
        lo = Math.max(Math.min(f0, lo), Math.min(lo, hi - need)); if (hi - lo < need) hi = Math.max(hi, Math.min(f1, lo + need)); gap = Math.min(PORT, (hi - lo) / (list.length - 1)); }
      const ws = list.map(want), order = list.map((_, i) => i).sort((a, b) => ws[a] - ws[b]);
      const v = order.map(i => Math.min(hi, Math.max(lo, ws[i]))), P = pitches(order.map(i => list[i]), side, gap, hi - lo), step = k => (P ? P[k - 1] : gap); // step(k): from port k - 1 to port k
      const grid = P ? onGrid : x => x; // a port pushed along by its neighbour; one level with its far end keeps that coordinate
      for (let k = 1; k < v.length; k++) v[k] = Math.max(v[k], grid(v[k - 1] + step(k)));
      for (let k = v.length - 1; k >= 0; k--) v[k] = Math.min(v[k], k === v.length - 1 ? hi : grid(v[k + 1] - step(k + 1)));
      order.forEach((i, k) => portAt(list[i], side, vertical ? [side === 'R' ? n.x + n.w : n.x, v[k]] : [v[k], side === 'T' ? n.y : n.y + n.h]));
      return;
    }
    // order ports by where the far end lies, so neighbouring routes do not cross at the node: on a left or right side by its
    // y; on a top or bottom side by its angle from the side, swept from the side's left end (#49). By x, then a y tie-break
    // in one direction, cards in one column on the left of a bottom side came in the wrong order, and their lines crossed.
    const pt = it => { const q = it.e.s === n ? it.e.p2 : it.e.p1; return q && (it.e.s === n ? it.e.toPort != null : it.e.fromPort != null) ? q : null; };
    const mx = n.x + n.w / 2, my = n.y + n.h / 2, turnAt = (x, y) => { let a = Math.atan2(y - my, x - mx) - (side === 'T' ? -Math.PI / 2 : Math.PI / 2);
      while (a <= -Math.PI) a += 2 * Math.PI; while (a > Math.PI) a -= 2 * Math.PI; return side === 'T' ? a : -a; };
    const turn = it => turnAt(it.other.x + it.other.w / 2, it.other.y + it.other.h / 2);
    const turnPt = it => { const q = pt(it); return q ? turnAt(q[0], q[1]) : turn(it); };
    // Far ends level with each other go by the angle they come in at, as on a top or bottom side: of two above the card, the
    // nearer takes the higher port, since the farther one's line passes under it (b10/overview's Reports 7 took the port
    // under Billing 1's, whose line ran below Reports, and had no way in but round the map)
    const lean = it => Math.atan2(it.other.y + it.other.h / 2 - my, Math.abs(it.other.x + it.other.w / 2 - mx));
    const leanPt = it => { const q = pt(it); return q ? Math.atan2(q[1] - my, Math.abs(q[0] - mx)) : lean(it); };
    const py = it => { const q = pt(it); return q ? q[1] : it.other.y + it.other.h / 2; };
    const px = it => { const q = pt(it); return q ? q[0] : it.other.x + it.other.w / 2; };
    const bySlope = map && nodes.length >= 40;
    // a typed view's nodes centred on their rows (not ROW_TOP): by the far end's middle, or by its port where the line names one.
    // The tops of two nodes on one row no longer tell that they are level: a gateway's line from the gateway beside it, 20 px
    // under the row's top, took the port under the line from a boundary event on the activity before, at the row's top, and crossed it
    const oy = rows && !dg[ROW_TOP] ? it => Math.round(py(it) * 8) / 8 : it => it.other.y;
    list.sort((a, b) => vertical
      ? ((a.e.under || 0) - (b.e.under || 0)) || (bySlope ? (lean(a) - lean(b)) || (a.other.y - b.other.y) : (oy(a) - oy(b)) || (lean(a) - lean(b))) || ((side === 'R' ? -1 : 1) * (a.other.x - b.other.x))
        || (a.other === b.other && pt(a) && pt(b) ? (py(a) - py(b)) || (leanPt(a) - leanPt(b)) || ((side === 'R' ? -1 : 1) * (px(a) - px(b))) : 0)
      : (turn(a) - turn(b)) || (a.other === b.other && pt(a) && pt(b) ? turnPt(a) - turnPt(b) : 0));
    // a typed view's three or more lines to cards level with this one: the line to the nearest takes the middle port and the
    // rest go above and below it by turns, so the lines that go round it leave over and under it (audit 78: laid out down, two
    // transitions back to the first state took the two ports above the one to the next state and crossed each other)
    // (FAR: of the lines to cards level with this one, those that go over take the ports above and those that go under below)
    let lvMid = -1; if (dg.typed && vertical) { const near = it => Math.abs(it.other.x + it.other.w / 2 - mx);
      const T = list.filter(it => way.get(it.e) === 'T').sort((a, b) => near(b) - near(a)), B = list.filter(it => way.get(it.e) === 'B').sort((a, b) => near(a) - near(b));
      const lv = it => (T.length && B.length ? flat(n, it.other) : Math.abs(it.other.y + it.other.h / 2 - my) < 1) && !it.e.under && !way.has(it.e);
      const L = list.filter(lv), N = [...L].sort((a, b) => near(a) - near(b)); let out = L;
      if (dg[FAR] && L.length > 2 && near(N[0]) < near(N[1])) { out = [N[0]]; N.slice(1).forEach((it, i) => { if (i % 2) out.push(it); else out.unshift(it); }); }
      if (out !== L || T.length || B.length) { const all = [...T, ...out, ...B], at = new Set(all); let k = 0; list.forEach((it, i) => { if (at.has(it)) list[i] = all[k++]; }); }
      // (FAR: and where two lines out of this side go round the same way, the lines to cards level with this one keep the middle
      // of the side, those that go round above and below them, so the line to the card beside it runs straight and the returns'
      // runs out keep clear of its turn, audit 79)
      if (dg[FAR] && !dg[FAR_78] && out.length && list.some(it => it.e.s === n && it.e.fs === side && twin(it.e)) && T.length + out.length + B.length === list.length) { lvMid = T.length + (out.length - 1) / 2; farOnly = true; } }
    const sp = vertical ? null : sideSpan(n, side);
    const len = vertical ? n.h : sp ? sp[1] - sp[0] : n.w, mid = sp ? (sp[0] + sp[1]) / 2 : n.x + n.w / 2;
    // mainPort (layout-flow note, section 6.2): a main-flow line takes the side's middle, the others spread round it in their
    // order, closer (not under 10 px apart) when they would not fit the side else, so it runs straight between two cards on
    // the main row; as near the middle as they fit when even that is too little
    const mp = vertical ? list.findIndex(it => it.e.mainLine) : -1, reach = mp >= 0 ? Math.max(mp, list.length - 1 - mp) : 0;
    const gap = Math.min(vertical ? 16 : 26, (len * 0.84) / Math.max(1, list.length), reach ? Math.max(10, len * 0.42 / reach) : Infinity), cy = n.y + n.h / 2;
    const lim = len * 0.42 / gap, at0 = mp >= 0 ? mp : lvMid, mid0 = at0 >= 0 ? Math.min(lim, Math.max(list.length - 1 - lim, at0)) : (list.length - 1) / 2;
    // (FAR: a left or right side's ports, as many as two or more, slide together towards the middle of their far ends as far as
    // the side allows: laid out right, an actor's line into a use case whose second line comes from below took the port above
    // the use case's middle, over the actor's line to the use case above, and the two crossed, audit 78)
    let slide = 0; if (dg[FAR] && vertical && list.length > 1 && mp < 0 && lvMid < 0) { const want = list.reduce((a, it) => a + it.other.y + it.other.h / 2, 0) / list.length - cy;
      slide = Math.max(-len * 0.42 - (0 - mid0) * gap, Math.min(len * 0.42 - (list.length - 1 - mid0) * gap, want)); if (!(slide * want > 0)) slide = 0; }
    const underTaken = edges.filter(x => x.under && x.s === n && side === 'R').map(x => x.p1[1]);
    const stepD = gap;
    // (labelled lines: each port its pitch past the one before. A line whose port lay level with its far node, where it can
    // run straight, keeps that port where the rest allow: the ports move together by the middle one of those lines' moves,
    // and with none the port that had the side's middle keeps it; then all together where one would leave the side's middle 84 %)
    const P = pitches(list, side, gap, len * 0.84), at = P && P.reduce((a, v) => (a.push(a[a.length - 1] + v), a), [0]);
    const atMid = P && (i => { const k = Math.min(at.length - 2, Math.max(0, Math.floor(i))); return at[k] + (at[k + 1] - at[k]) * (i - k); })(mid0);
    let fitIn = 0; if (P) { const was = i => (i - mid0) * stepD, now = i => at[i] - atMid, c0 = vertical ? cy : mid;
      const level = list.map((it, i) => { const o = it.other, c = c0 + was(i) + slide, lo = vertical ? o.y : o.x; return c >= lo && c <= lo + (vertical ? o.h : o.w) ? was(i) - now(i) : null; }).filter(d => d != null).sort((a, b) => a - b);
      if (level.length) fitIn = level.length % 2 ? level[(level.length - 1) / 2] : (level[level.length / 2 - 1] + level[level.length / 2]) / 2;
      fitIn += Math.max(0, -len * 0.42 - (now(0) + slide + fitIn)) + Math.min(0, len * 0.42 - (now(list.length - 1) + slide + fitIn)); }
    list.forEach((it, i) => {
      let off = (i - mid0) * stepD + slide; if (P) { const o = at[i] - atMid + slide + fitIn; if (Math.abs(o - off) > 1e-9) off = onGrid(o); } // (a port that kept its place: as without labels, to the bit)
      if (underTaken.length) {
        let vy = cy + off;
        for (const uy of underTaken) if (Math.abs(vy - uy) < 8) vy = uy - 12;
        off = vy - cy;
      }
      const p = side === 'R' ? [n.x + n.w, cy + off] : side === 'L' ? [n.x, cy + off]
        : side === 'T' ? [mid + off, n.y] : [mid + off, n.y + n.h];
      portAt(it, side, p);
    });
  });
  // a typed view's lines between one pair take their ports so that they nest (audit 38: laid out right, five transitions from a
  // composite state to the state beside it, two of them crossed and one ran on another): walked round each end clockwise from
  // the side away from the other, the lines meet one end in the order they meet the other in reverse, as strands between two
  // discs do. Each line keeps its port on the pair's first end; the other end's ports go round among them
  if (NEST && !dg.abs) { const pairsOf = new Map();
    free.forEach(e => { if (e.s === e.t || e.inner || e.fromPort != null || e.toPort != null || !e.p1 || !e.p2) return; const k = e.s.id < e.t.id ? e.s.id + '\u0001' + e.t.id : e.t.id + '\u0001' + e.s.id; pairsOf.set(k, [...(pairsOf.get(k) || []), e]); });
    const TAU = 2 * Math.PI, param = (m, o, p) => { const cx = m.x + m.w / 2, cy = m.y + m.h / 2, a = Math.atan2(p[1] - cy, p[0] - cx) - Math.atan2(cy - o.y - o.h / 2, cx - o.x - o.w / 2); return ((a % TAU) + TAU) % TAU; };
    const at = (e, m) => e.s === m ? ['p1', 'fs'] : ['p2', 'ts'];
    pairsOf.forEach(list => { if (list.length < 2) return; const n = list[0].s, o = list[0].t;
      const byN = [...list].sort((a, b) => param(n, o, a[at(a, n)[0]]) - param(n, o, b[at(b, n)[0]]));
      const O = list.map(e => { const [k, sk] = at(e, o); return [e[k], e[sk]]; }).sort((a, b) => param(o, n, b[0]) - param(o, n, a[0]));
      byN.forEach((e, i) => { const [k, sk] = at(e, o); if (e[k] !== O[i][0]) used = true; [e[k], e[sk]] = O[i]; });
      // a box beside a card, laid out right, with every line of the pair on its side that faces the card: each line meets the box
      // level with where it runs, so none turns in the gap between them. One into the card's side runs straight; one into its
      // top (bottom) runs over (under) the card and turns down (up) into it, the line into the port nearest the box lowest
      // (highest), each a track apart. The gap held a track for each of them, and five crossed or ran on one another (audit 38)
      const B = n.box ? n : o.box ? o : null, Cd = B === n ? o : n; if (!B || Cd.box || TB) return;
      const bs = Cd.x > B.x + B.w ? 'R' : Cd.x + Cd.w < B.x ? 'L' : null; if (!bs || list.some(e => at(e, B)[1] && e[at(e, B)[1]] !== bs)) return;
      const cs = bs === 'R' ? 'L' : 'R', near = p => Math.abs(p[0] - (bs === 'R' ? B.x + B.w : B.x)), ys = new Map();
      list.filter(e => e[at(e, Cd)[1]] === cs).forEach(e => ys.set(e, e[at(e, Cd)[0]][1]));
      for (const [side, sg] of [['T', -1], ['B', 1]]) list.filter(e => e[at(e, Cd)[1]] === side).sort((a, b) => near(a[at(a, Cd)[0]]) - near(b[at(b, Cd)[0]]))
        .forEach((e, i) => ys.set(e, (side === 'T' ? Cd.y : Cd.y + Cd.h) + sg * (STUB + (i + 1) * 16)));
      const lo = B.y + 40, hi = B.y + B.h - 16, mine = new Set(list);
      // a box too short for them: the lines over (under) the card come down (up) to where it starts (ends), in turn
      for (const [side, sg] of [['T', 1], ['B', -1]]) { const g = list.filter(e => e[at(e, Cd)[1]] === side), v = g.map(e => ys.get(e)), d = sg > 0 ? lo - Math.min(...v) : hi - Math.max(...v);
        if (g.length && d * sg > 0) g.forEach(e => ys.set(e, ys.get(e) + d)); }
      const others = (sides[B.id + '|' + bs] || []).filter(it => !mine.has(it.e)).map(it => (it.e.s === B ? it.e.p1 : it.e.p2)[1]);
      const all = [...ys.values()].sort((a, b) => a - b);
      if (ys.size !== list.length || all[0] < lo || all.at(-1) > hi || all.some((y, i) => i && y - all[i - 1] < PORT) || others.some(y => all.some(v => Math.abs(v - y) < PORT))) return;
      list.forEach(e => { const k = at(e, B)[0]; if (e[k][1] !== ys.get(e)) used = true; e[k] = [e[k][0], ys.get(e)]; });
    });
  }
  edges.filter(e => e.under > 0).forEach(e => { const P = e.fixed; e.pts = e.fixed = [...P.slice(0, 4), [P[3][0], e.p2[1]], e.p2]; });
  const corners = LP ? LP.route() : []; // a loop's corners: obstacles to the other routes
  // and each box's title, which the router keeps clear of (audit 25: a fanned line ran up through a boundary's title)
  const headRect = f => { const t = 22 + (!map && f.head || 0); return TB ? { x: f.x + 3, y: f.y + 8, w: t, h: headOf(f) } : { x: f.x + 8, y: f.y + 3, w: headOf(f), h: t }; };
  if (dg.typed && dg.turned && TYPED.fan(free, { simplify, through, STUB, SEP, families, heads: families.map(headRect), nest: NEST })) used = true; // a view laid out down: lines between one pair fan out (src/typed/layout.js)
  const BEND = map ? (nodes.length >= 40 ? 24 : 60) : 26, CROSS = map && nodes.length >= 40 ? 2400 : 900; // maps: few bends, large maps: avoid crossings
  const OUT = { R: [1, 0], L: [-1, 0], T: [0, -1], B: [0, 1] };
  const nodeRects = nodes.map(n => ({ x: n.x, y: n.y, w: n.w, h: n.h, id: n.id }));
  // each card with the room a label keeps from it, strict (its stubs') and relaxed (its title's), found once a pass (fits)
  const cardRoom = [null, null], cardsOf = relax => cardRoom[+relax] ||= nodeRects.map(r => relax ? { x: r.x, y: r.y - 10, w: r.w, h: r.h + 10 } : { x: r.x - STUB - 4, y: r.y - STUB - 4, w: r.w + 2 * STUB + 8, h: r.h + 2 * STUB + 8 });
  // a route's runs as boxes (R: x, y, w, h) and as their least and most x and y (B), and its bounds, found once a pass (fits)
  const RUNS = new WeakMap(), runsOf = P => { let L = RUNS.get(P); if (L) return L; const S = segsOf(P), R = new Float64Array(4 * S.length), B = new Float64Array(4 * S.length);
    L = { R, B, x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
    S.forEach(([p, q], i) => { const k = 4 * i; R[k] = Math.min(p[0], q[0]); R[k + 1] = Math.min(p[1], q[1]); R[k + 2] = Math.abs(q[0] - p[0]); R[k + 3] = Math.abs(q[1] - p[1]);
      B[k] = Math.min(p[0], q[0]); B[k + 1] = Math.max(p[0], q[0]); B[k + 2] = Math.min(p[1], q[1]); B[k + 3] = Math.max(p[1], q[1]);
      L.x0 = Math.min(L.x0, B[k]); L.x1 = Math.max(L.x1, B[k + 1]); L.y0 = Math.min(L.y0, B[k + 2]); L.y1 = Math.max(L.y1, B[k + 3]); });
    RUNS.set(P, L); return L; };
  const gapLinesX = [], gapLinesY = [];
  if (dg.abs) {
    (dg.lanes || []).forEach(l => gapLinesX.push(l.x - (dg.laneGap || 32) / 2, l.x + 8, l.x + l.w - 8, l.x + l.w + (dg.laneGap || 32) / 2));
    nodes.forEach(n => gapLinesY.push(n.y - RG / 2, n.y + n.h + RG / 2));
  } else {
    Object.keys(colX).map(Number).forEach(c => gapLinesX.push(colX[c] - CG / 2, colX[c] + (colW[c] || NW) + CG / 2));
    const rowByY = new Map(); nodes.forEach(n => { const y = rows && !dg[ROW_TOP] ? rowY(n.row) : n.y; if (!rowByY.has(y)) rowByY.set(y, n.row); }); // a typed view's rows by their tops: its nodes are centred on them
    rowByY.forEach((row, y) => gapLinesY.push(y - RG / 2, y + (rows ? rows.ht(row) : NH) + RG / 2));
  }
  const fxSorted = families.length ? Float64Array.from(new Set(families.flatMap(f => [f.x, f.x + f.w]))).sort() : null;
  const fySorted = families.length ? Float64Array.from(new Set(families.flatMap(f => [f.y, f.y + f.h]))).sort() : null;
  const byBorderY = families.length ? families.flatMap(f => { const d = dg.shutBoxes === 1 ? Math.max(0, (f.pad || 0) - 12) : 0; return [{ v: f.y, a: f.x, b: f.x + f.w, hi: !TB && d ? f.y + d : 0 }, { v: f.y + f.h, a: f.x, b: f.x + f.w, lo: TB && d ? f.y + f.h - d : 0 }]; }).sort((p, q) => p.v - q.v) : null;
  const byBorderX = families.length ? families.flatMap(f => { const d = dg.shutBoxes === 1 ? Math.max(0, (f.pad || 0) - 12) : 0; return [{ v: f.x, a: f.y, b: f.y + f.h, hi: TB && d ? f.x + d : 0 }, { v: f.x + f.w, a: f.y, b: f.y + f.h, lo: !TB && d ? f.x + f.w - d : 0 }]; }).sort((p, q) => p.v - q.v) : null;
  const near8 = (sorted, v) => {
    let lo = 0, hi = sorted.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (sorted[m] < v - 8 - 1e-9) lo = m + 1; else hi = m; }
    for (let k = lo; k < sorted.length && sorted[k] < v + 8 + 1e-9; k++) if (Math.abs(v - sorted[k]) < 8) return true;
    return false;
  };
  const nearQuery = (borders, vals) => {
    if (!borders || !borders.length) return () => false;
    const maxPad = borders.reduce((m, b) => Math.max(m, b.hi ? b.hi - b.v : b.lo ? b.v - b.lo : 8), 8);
    const cache = new Array(vals.length);
    return (idx, q0, q1) => {
      let entry = cache[idx];
      if (entry === undefined) {
        const v = vals[idx];
        let lo = 0, hi = borders.length;
        while (lo < hi) { const m = (lo + hi) >> 1; if (borders[m].v < v - maxPad - 1e-9) lo = m + 1; else hi = m; }
        const raw = [];
        for (let k = lo; k < borders.length && borders[k].v < v + maxPad + 1e-9; k++) {
          const bk = borders[k];
          if (Math.abs(v - bk.v) < 8 || (bk.hi && v > bk.v + 0.5 && v < bk.hi - 0.5) || (bk.lo && v > bk.lo + 0.5 && v < bk.v - 0.5)) raw.push(bk);
        }
        if (!raw.length) entry = null;
        else if (raw.length <= 8) entry = raw;
        else {
          const sorted = raw.slice().sort((p, q) => p.a - q.a || p.b - q.b), merged = [];
          for (const it of sorted) { const prev = merged.length && merged[merged.length - 1];
            if (prev && it.a < prev.b) prev.b = Math.max(prev.b, it.b); else merged.push({ a: it.a, b: it.b }); }
          entry = merged;
        }
        cache[idx] = entry;
      }
      if (!entry) return false;
      const a = Math.min(q0, q1), b = Math.max(q0, q1);
      if (entry.length <= 8) { for (let k = 0; k < entry.length; k++) if (b > entry[k].a && a < entry[k].b) return true; return false; }
      let lo = 0, hi = entry.length - 1, hitIdx = -1;
      while (lo <= hi) { const m = (lo + hi) >> 1; if (entry[m].a < b) { hitIdx = m; lo = m + 1; } else hi = m - 1; }
      return hitIdx >= 0 && entry[hitIdx].b > a;
    };
  };
  const obsNodeRects = nodeRects.map(r => ({ x: r.x - C, y: r.y - C, w: r.w + 2 * C, h: r.h + 2 * C, id: r.id }));
  let minBxAll = Infinity, maxBxAll = -Infinity, minByAll = Infinity, maxByAll = -Infinity;
  for (let i = 0; i < obsNodeRects.length; i++) {
    const r = obsNodeRects[i];
    if (r.x < minBxAll) minBxAll = r.x; if (r.x + r.w > maxBxAll) maxBxAll = r.x + r.w;
    if (r.y < minByAll) minByAll = r.y; if (r.y + r.h > maxByAll) maxByAll = r.y + r.h;
  }
  for (let i = 0; i < families.length; i++) {
    const f = families[i];
    if (f.x < minBxAll) minBxAll = f.x; if (f.x + f.w > maxBxAll) maxBxAll = f.x + f.w;
    if (f.y < minByAll) minByAll = f.y; if (f.y + f.h > maxByAll) maxByAll = f.y + f.h;
  }
  const obsGrid = new Map(), obsHuge = [], obsSeen = obsNodeRects.length > 40 ? new Int32Array(obsNodeRects.length) : null;
  let obsGen = 0;
  if (obsSeen) obsNodeRects.forEach((r, idx) => gridInsert(obsGrid, obsHuge, r, idx));
  const obsAtBox = (x0, y0, x1, y1, out = []) => {
    if (!obsSeen) return obsNodeRects;
    const box = cellBox(x0, y0, x1, y1, 256);
    if (!box) return obsNodeRects;
    const g = ++obsGen, [cx0, cx1, cy0, cy1] = box;
    for (let cx = cx0; cx <= cx1; cx++) for (let cy = cy0; cy <= cy1; cy++) {
      const b = obsGrid.get(cellKey(cx, cy));
      if (b) for (let k = 0; k < b.length; k++) { const idx = b[k]; if (obsSeen[idx] !== g) { obsSeen[idx] = g; out.push(obsNodeRects[idx]); } }
    }
    for (let k = 0; k < obsHuge.length; k++) out.push(obsNodeRects[obsHuge[k]]);
    return out;
  };
  const STUBS_BOX = new WeakMap();
  const stubsBox = o => {
    const S = o.stubs; if (!S) return null;
    let b = STUBS_BOX.get(S);
    if (!b) {
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (let k = 0; k < S.length; k++) { const [p, q] = S[k]; x0 = Math.min(x0, p[0], q[0]); x1 = Math.max(x1, p[0], q[0]); y0 = Math.min(y0, p[1], q[1]); y1 = Math.max(y1, p[1], q[1]); }
      STUBS_BOX.set(S, b = { x0, x1, y0, y1 });
    }
    return b;
  };
  const staticX = Float64Array.from((() => {
    const s = new Set(gapLinesX);
    obsNodeRects.forEach(r => { s.add(r.x - 1); s.add(r.x + r.w + 1); });
    tagRects.forEach(r => { s.add(r.x - 1); s.add(r.x + r.w + 1); });
    families.forEach(f => { s.add(f.x - 16); s.add(f.x + f.w + 16); });
    return s;
  })()).sort();
  const staticY = Float64Array.from((() => {
    const s = new Set(gapLinesY);
    obsNodeRects.forEach(r => { s.add(r.y - 1); s.add(r.y + r.h + 1); });
    tagRects.forEach(r => { s.add(r.y - 1); s.add(r.y + r.h + 1); });
    families.forEach(f => { s.add(f.y - 16); s.add(f.y + f.h + 16); });
    return s;
  })()).sort();
  const statFrom = (A, v) => { let a = 0, b = A.length; while (a < b) { const m = (a + b) >> 1; if (A[m] < v) a = m + 1; else b = m; } return a; };
  const mergeCo = (stat, dArr, keep, clipLo = -Infinity, clipHi = Infinity) => {
    const dyn = Float64Array.from(new Set(dArr)).sort(), out = [];
    let i = 0, hi = stat.length;
    if (clipLo > -Infinity && stat.length > 100) {
      i = Math.min(stat.length, statFrom(stat, clipLo));
      while (i > 0 && stat[i] - stat[i - 1] < 5) i--;
    }
    if (clipHi < Infinity && stat.length > 100) hi = Math.min(stat.length, statFrom(stat, clipHi + 1e-9));
    let j = 0, prevIn = 0, first = i === 0;
    if (!first && i > 0) prevIn = stat[i - 1];
    while (i < hi || j < dyn.length) {
      let v;
      if (j >= dyn.length || (i < hi && stat[i] < dyn[j])) v = stat[i++];
      else if (i < hi && stat[i] === dyn[j]) { v = stat[i++]; j++; }
      else v = dyn[j++];
      if (first || keep.has(v) || v - prevIn >= 5) out.push(v);
      prevIn = v; first = false;
    }
    return out;
  };
  const routed = [], reserved = [];
  const inRect = (p, r) => p[0] > r.x && p[0] < r.x + r.w && p[1] > r.y && p[1] < r.y + r.h;
  const colinear = (a, b, c, d) => {
    if (a[0] === b[0] && c[0] === d[0] && Math.abs(a[0] - c[0]) < SEP - 1) return Math.min(Math.max(a[1], b[1]), Math.max(c[1], d[1])) - Math.max(Math.min(a[1], b[1]), Math.min(c[1], d[1])) > 0;
    if (a[1] === b[1] && c[1] === d[1] && Math.abs(a[1] - c[1]) < SEP - 1) return Math.min(Math.max(a[0], b[0]), Math.max(c[0], d[0])) - Math.max(Math.min(a[0], b[0]), Math.min(c[0], d[0])) > 0;
    return false;
  };
  const crosses = (p, q, r, s) => { // perpendicular interior crossing
    const pv = p[0] === q[0], rv = r[0] === s[0]; if (pv === rv) return false;
    const [v, hz] = pv ? [[p, q], [r, s]] : [[r, s], [p, q]];
    return hz[0][1] > Math.min(v[0][1], v[1][1]) && hz[0][1] < Math.max(v[0][1], v[1][1]) && v[0][0] > Math.min(hz[0][0], hz[1][0]) && v[0][0] < Math.max(hz[0][0], hz[1][0]); };
  const onSegInterior = (p, a, b) => (a[0] === b[0] && Math.abs(p[0] - a[0]) < 0.5 && p[1] > Math.min(a[1], b[1]) && p[1] < Math.max(a[1], b[1]))
    || (a[1] === b[1] && Math.abs(p[1] - a[1]) < 0.5 && p[0] > Math.min(a[0], b[0]) && p[0] < Math.max(a[0], b[0]));
  let shut = false; // gridRoute shuts each box that holds neither end of its line (NEST's box pass)
  let headOn = false, sidedIn = false; // headOn: in head on whatever the side costs; sidedIn: a search took the way in from the side, head on costing more (audit 60's rule)
  // the work the last resort (a search that may cross or run along lines) may spend in this pass, in cells built and visited
  // (audit 55: 150 lines into one card's side, too many for its tracks, each fell to the last resort, whose grid holds every
  // line before it and whose search, its crossings dear, visits all of it: 30 s). Past it, the last resort keeps off cards,
  // tags and labels but not other lines, whose grid is small and whose search goes nearly straight to its end.
  // ponytail: 4e6 is some six times what the largest test model spends (requirement-stress: 0.66e6)
  let anyWork = 0, ANY_WORK = 4e6;
  // the work the searches before the last resort (no crossing, then crossings costing) may spend in this pass, in cells built and
  // visited: each grid holds every line routed before it, so a view of n lines cost some n^3 (audit 77: 300 classes with 450
  // associations 34 s, 75 of them 0.7 s). Past it, a line takes the plain elbow, which the last resort routes again round cards,
  // its budget (ANY_WORK) raised for each such line (late) by an eighth of the work a line may spend here, at most to a quarter
  // of this budget, so the lines left keep off the others where they can. A last resort's cell costs some eight times one here
  // (a heap and costs): one raise of a quarter at the first late line made the 160 relationships among five tables, whose
  // passes run a few lines past the budget, spend 48e6 there where 4e6 (13 s, twice as long as with no budget)
  // ponytail: the floor is twice what every example, fixture and bench view spends (a decision's 200 exits, 96e6; under 18e6
  // each) bar the test of 160 relationships among five tables (210e6, a few lines late), and 400 per line squared passes it
  // only past some 700 lines; a cheaper router (one grid kept across a pass) when a bigger view needs it
  let gridWork = 0; const GRID_WORK = Math.max(2e8, 400 * free.length ** 2), late = new Set();
  const over = e => { if (!late.has(e)) { late.add(e); ANY_WORK = Math.min(Math.max(ANY_WORK, GRID_WORK / 4), ANY_WORK + GRID_WORK / Math.max(free.length, 1) / 8); } return null; };
  // a search near its ends (win) that fails for its start or end being shut in, where the grid near them is the whole grid's,
  // fails the same on the whole grid: wide() then skips that search, whose grid of the whole view was most of the time a view
  // of many lines into one card spent (audit 55). sealed: the last search so failed (as bare, or not)
  let sealed = null, forceSharePen = false, overrideMaxExp = null;
  // (FAR) a line's run out of its card across the gap to the card beyond, which a line that goes round the same way keeps out of
  // until it is routed (gridRoute), and a label too (fits)
  const runOutCache = new Map();
  const runOut = o => { let res = runOutCache.get(o); if (res) return res;
    const [dx, dy] = OUT[o.fs], [x, y] = o.p1; let t = STUB;
    nodeRects.forEach(r => { const d = dx > 0 ? r.x - C - 1 - x : dx < 0 ? x - (r.x + r.w + C + 1) : dy > 0 ? r.y - C - 1 - y : y - (r.y + r.h + C + 1);
      if (d >= STUB && (dx ? r.y - C < y && y < r.y + r.h + C : r.x - C < x && x < r.x + r.w + C)) t = t === STUB ? d : Math.min(t, d); });
    res = [o.p1, [x + dx * t, y + dy * t]]; runOutCache.set(o, res); return res; };
  const hasEnclose = families.some(f => f.enclose);
  const enclFamsOf = e => families.filter(f => f.enclose && (
    (e.s !== boxEnd[f.id] && e.t !== boxEnd[f.id] && holds(boxEnd[f.id], e.s) && holds(boxEnd[f.id], e.t))
    || (e.inner && (e.s === boxEnd[f.id] || holds(boxEnd[f.id], e.s)) && (e.t === boxEnd[f.id] || holds(boxEnd[f.id], e.t)))
  ));
  const largeGraph = nodes.length > 110 || free.length > 150;
  const hasPorts = free.some(e => e.fromPort || e.toPort);
  const fastMap = map && !families.length && nodes.length >= 28 && nodes.length < 40 && free.length >= 42;
  const wide = (e, allowCross, spare) => largeGraph
    ? (gridRoute(e, allowCross, allowCross ? 200 : 180, spare)
      || (allowCross >= 2 ? gridRoute(e, allowCross, 400, spare) : null)
      || (hasEnclose && enclFamsOf(e).length ? gridRoute(e, allowCross, 260, spare, false, true) : null))
    : fastMap
      ? (gridRoute(e, allowCross, 200, spare)
        || (allowCross >= 2 ? gridRoute(e, allowCross, 260, spare) : null))
      : dg[SPEC] || dg.quick
      ? (gridRoute(e, allowCross, 240, spare)
        || (hasEnclose && enclFamsOf(e).length ? gridRoute(e, allowCross, 240, spare, false, true) : null))
      : (gridRoute(e, allowCross, 320, spare)
        || (sealed !== null && sealed === (allowCross >= 2 && anyWork > ANY_WORK) ? null : gridRoute(e, allowCross, 0, spare))
        || (hasEnclose && enclFamsOf(e).length ? (gridRoute(e, allowCross, 320, spare, false, true) || gridRoute(e, allowCross, 0, spare, false, true)) : null));
  function gridRoute(e, allowCross, win, spare, soft, innerTracks = false) {
    sealed = null; if (allowCross < 2 && gridWork > GRID_WORK) return over(e); // past its budget (GRID_WORK): built no more
    const st = [e.p1[0] + OUT[e.fs][0] * STUB, e.p1[1] + OUT[e.fs][1] * STUB];
    const en = [e.p2[0] + OUT[e.ts][0] * STUB, e.p2[1] + OUT[e.ts][1] * STUB];
    const enclFams = hasEnclose ? enclFamsOf(e).filter(f => st[0] >= f.x && st[0] <= f.x + f.w && st[1] >= f.y && st[1] <= f.y + f.h && en[0] >= f.x && en[0] <= f.x + f.w && en[1] >= f.y && en[1] <= f.y + f.h) : [];
    const inEncl = p => enclFams.every(f => p[0] >= f.x - 0.01 && p[0] <= f.x + f.w + 0.01 && p[1] >= f.y - 0.01 && p[1] <= f.y + f.h + 0.01);
    const routedSet = new Set(routed);
    // ends that face each other closer than two stubs (a card 32 px beside a box) leave the grid no room: the plain
    // elbow between them is the route, when it keeps off cards and tags and does not run along or across another line
    if (OUT[e.fs][0] === -OUT[e.ts][0] && OUT[e.fs][1] === -OUT[e.ts][1] && (en[0] - st[0]) * OUT[e.fs][0] + (en[1] - st[1]) * OUT[e.fs][1] < 0) {
      const lines = routed.flatMap(r => segsOf(r.pts)), clear = (p, ls) => segsOf(p).every(([a, b]) => inEncl(a) && inEncl(b) && !nodeRects.some(r => segHitsRect(a, b, r)) && !tagRects.some(r => segHitsRect(a, b, r)) && !ls.some(([c, d]) => colinear(a, b, c, d) || (!allowCross && crosses(a, b, c, d))));
      // nor along the stub of a line not yet routed: its turn half way across ran along the stub of another line into the box's
      // end beside its own, and the two joined there (audit 39); so the turn moves 5 px at a time toward either end until it is clear
      const stubs = free.filter(o => o !== e && !routedSet.has(o)).flatMap(o => o.stubs || []), ax = OUT[e.fs][0] ? 0 : 1, half = Math.abs(e.p2[ax] - e.p1[ax]) / 2;
      for (let d = 0; d < half - 4; d = d > 0 ? -d : 5 - d) { const p = fallback(e, d); if (clear(p, [...lines, ...stubs])) return p; }
      const p = fallback(e); if (clear(p, lines)) return p;
    }
    const W = win ? { x: Math.min(st[0], en[0]) - win, y: Math.min(st[1], en[1]) - win, x2: Math.max(st[0], en[0]) + win, y2: Math.max(st[1], en[1]) + win } : null;
    const clipBox = W && (obsNodeRects.length > 100 || free.length > 140 || families.length > 80) ? { x: W.x - SEP - 2, x2: W.x2 + SEP + 2, y: W.y - SEP - 2, y2: W.y2 + SEP + 2 } : null;
    const any = allowCross >= 2, bare = any && anyWork > ANY_WORK; // the last resort: only cards and tags stand in the way; crossing or running along a line, or a label, costs
    const useSharePen = forceSharePen || (any && !bare && shut);
    // past it (3, a typed view's line that would else run through a card, audit 21): a loop's corners cost as a crossing, and the
    // line may run round its own end
    // the name strip of a box the line enters (one that holds one of its ends itself, and not the other), shut to the last resort;
    // (NEST) and of a box that holds neither end (audit 39: a transition from a state over a composite to the state under it ran
    // in through the composite's title)
    const loose = allowCross === 3;
    const nearFams = clipBox && families.length > 16 ? famsAt({ x: clipBox.x, y: clipBox.y, w: clipBox.x2 - clipBox.x, h: clipBox.y2 - clipBox.y }) : families;
    let heads = [], hard = false;
    if (any && !loose && !soft && nearFams.length) {
      const sNodeBoxes = new Set(boxesOf.get(e.s.id) || []);
      const tNodeBoxes = new Set(boxesOf.get(e.t.id) || []);
      heads = nearFams.filter(f => (sNodeBoxes.has(f.id) !== tNodeBoxes.has(f.id) && holds(boxEnd[f.id], e.s) !== holds(boxEnd[f.id], e.t)) || (NEST && !holds(boxEnd[f.id], e.s) && !holds(boxEnd[f.id], e.t))).map(headRect);
      hard = heads.length > 0;
    }
    const nearRes = any ? [] : (clipBox && reserved.length > 20 ? reserved.filter(r => r.x + r.w + 4 >= clipBox.x && r.x - 4 <= clipBox.x2 && r.y + r.h + 4 >= clipBox.y && r.y - 4 <= clipBox.y2) : reserved);
    const nearCorners = loose ? [] : (clipBox && corners.length > 20 ? corners.filter(r => r.x + r.w + 2 >= clipBox.x && r.x - 2 <= clipBox.x2 && r.y + r.h + 2 >= clipBox.y && r.y - 2 <= clipBox.y2) : corners);
    const nearTags = clipBox && tagRects.length > 20 ? tagRects.filter(r => r.x + r.w + 2 >= clipBox.x && r.x - 2 <= clipBox.x2 && r.y + r.h + 2 >= clipBox.y && r.y - 2 <= clipBox.y2) : tagRects;
    const nearObs = clipBox ? obsAtBox(clipBox.x, clipBox.y, clipBox.x2, clipBox.y2) : obsNodeRects;
    const dynObs = [...nearCorners, ...heads, ...(any ? [] : nearRes.map(r => ({ x: r.x - 3, y: r.y - 3, w: r.w + 6, h: r.h + 6 })))];
    const obs = [...nearObs, ...nearTags, ...dynObs];
    // a typed view's line out of a box to something outside it keeps out of that box once it has left it: the box's inside is
    // shut to it, as a card is, though its border makes no grid line (audit 27: a dependency out of an open package turned back
    // in, ran down inside it and crossed its border again)
    // (shut, the box pass below) and a box that holds neither end, as a card is
    // (heldOut: and the rows a line is held out of, an edge's rows)
    const own = dg.typed && !loose && !e.inner ? [...[[e.s, e.t], [e.t, e.s]].filter(([b, o]) => b.box && !holds(b, o)).map(([b]) => ({ x: b.x, y: b.y, w: b.w, h: b.h })),
      ...(shut ? nearFams.filter(f => !holds(boxEnd[f.id], e.s) && !holds(boxEnd[f.id], e.t)).map(f => ({ x: f.x, y: f.y, w: f.w, h: f.h })) : []), ...heldOut(e)] : heldOut(e);
    // (FAR: a line out of the same side of the same card that goes round the same way and is not routed yet holds its run out
    // across the gap to the card beyond, so this one turns outside it: laid out down, a return to the second state turned between
    // the card and the return to the first, whose run out then crossed it, audit 79)
    const nest = o => { const y = dg[FAR] && !dg[FAR_78] && way.has(e) && way.get(o) === way.get(e) && o.s === e.s && o.fs === e.fs; if (y) farOnly = true; return y; };
    const segHitsClip = ([a, b]) => !clipBox || (Math.max(a[0], b[0]) >= clipBox.x && Math.min(a[0], b[0]) <= clipBox.x2 && Math.max(a[1], b[1]) >= clipBox.y && Math.min(a[1], b[1]) <= clipBox.y2);
    const avoid = [];
    if (!bare) {
      for (let k = 0; k < routed.length; k++) {
        const r = routed[k], L = clipBox ? runsOf(r.pts) : null;
        if (L && (L.x1 < clipBox.x || L.x0 > clipBox.x2 || L.y1 < clipBox.y || L.y0 > clipBox.y2)) continue;
        const ss = segsOf(r.pts);
        for (let m = 0; m < ss.length; m++) if (segHitsClip(ss[m])) avoid.push(ss[m]);
      }
      for (let k = 0; k < free.length; k++) {
        const o = free[k]; if (o === e || routedSet.has(o)) continue;
        const sb = clipBox ? stubsBox(o) : null;
        if (sb && !nest(o) && (sb.x1 < clipBox.x || sb.x0 > clipBox.x2 || sb.y1 < clipBox.y || sb.y0 > clipBox.y2)) continue;
        const list = nest(o) ? [runOut(o), ...(o.stubs || []).slice(1)] : (o.stubs || []);
        for (let m = 0; m < list.length; m++) if (segHitsClip(list[m])) avoid.push(list[m]);
      }
    }
    const dxs = [st[0], en[0]], dys = [st[1], en[1]];
    if (innerTracks) for (const f of enclFams) {
      for (const d of [12, 20]) {
        const ix0 = f.x + d, ix1 = f.x + f.w - d, iy0 = f.y + d, iy1 = f.y + f.h - d;
        if (ix0 < ix1) { dxs.push(ix0, ix1); }
        if (iy0 < iy1) { dys.push(iy0, iy1); }
      }
    }
    dynObs.forEach(r => { dxs.push(r.x - 1, r.x + r.w + 1); dys.push(r.y - 1, r.y + r.h + 1); });
    avoid.forEach(([a, b]) => { if (a[0] === b[0]) dxs.push(a[0], a[0] - SEP, a[0] + SEP); else dys.push(a[1], a[1] - SEP, a[1] + SEP); });
    const keep = new Set([st[0], en[0], st[1], en[1]]);
    if (innerTracks) for (const f of enclFams) {
      for (const d of [12, 20]) {
        const ix0 = f.x + d, ix1 = f.x + f.w - d, iy0 = f.y + d, iy1 = f.y + f.h - d;
        if (ix0 < ix1) { keep.add(ix0); keep.add(ix1); }
        if (iy0 < iy1) { keep.add(iy0); keep.add(iy1); }
      }
    }
    avoid.forEach(([a, b]) => { if (a[0] === b[0]) keep.add(a[0]); else keep.add(a[1]); }); // a route's own line is never merged away
    // (FAR: and the tracks a line's width either side of a line that goes round over or under: merged into a row's gap line 3 px
    // off, they left a second return no track outside the first, which it then crossed, audit 79)
    let farKept = null; // those tracks, where nothing else keeps them: FAR's own where one is a line of the grid (farOnly, below)
    if (dg[FAR] && !dg[FAR_78] && !bare) routed.forEach(r => { if (way.has(r)) segsOf(r.pts).forEach(([a, b]) => { const v = a[0] === b[0] ? a[0] : a[1]; for (const k of [v - SEP, v + SEP]) if (!keep.has(k)) { keep.add(k); (farKept ||= new Set()).add(k); } }); });
    const cxLo = clipBox ? W.x - 32 : -Infinity, cxHi = clipBox ? W.x2 + 32 : Infinity, cyLo = clipBox ? W.y - 32 : -Infinity, cyHi = clipBox ? W.y2 + 32 : Infinity;
    let X = mergeCo(staticX, dxs, keep, cxLo, cxHi), Y = mergeCo(staticY, dys, keep, cyLo, cyHi);
    if (families.length) { X = X.filter(v => keep.has(v) || !near8(fxSorted, v)); Y = Y.filter(v => keep.has(v) || !near8(fySorted, v)); } // once, not per line
    const XF = X, YF = Y; // the whole grid's lines, which the window's are among
    if (farKept && !farOnly && (XF.some(v => farKept.has(v)) || YF.some(v => farKept.has(v)))) farOnly = true; // keeping a track that is no line of the grid changes nothing (mergeCo)
    const xfPre = clipBox && staticX.length > 100 && staticX[0] < cxLo ? 1 : 0, xfPost = clipBox && staticX.length > 100 && staticX[staticX.length - 1] > cxHi ? 1 : 0;
    const yfPre = clipBox && staticY.length > 100 && staticY[0] < cyLo ? 1 : 0, yfPost = clipBox && staticY.length > 100 && staticY[staticY.length - 1] > cyHi ? 1 : 0;
    if (W) {
      if (clipBox) { X = X.filter(v => (v >= W.x && v <= W.x2) || (keep.has(v) && v >= clipBox.x && v <= clipBox.x2) || v === st[0] || v === en[0]); Y = Y.filter(v => (v >= W.y && v <= W.y2) || (keep.has(v) && v >= clipBox.y && v <= clipBox.y2) || v === st[1] || v === en[1]); }
      else { X = X.filter(v => keep.has(v) || (v >= W.x && v <= W.x2)); Y = Y.filter(v => keep.has(v) || (v >= W.y && v <= W.y2)); }
    }
    if (largeGraph || fastMap || dg[SPEC] || dg.quick || (map && X.length * Y.length > 12000)) {
      const lim = (dg[SPEC] || dg.quick) ? 26 : fastMap ? 24 : free.length > 500 ? 28 : free.length > 200 ? 32 : largeGraph ? 42 : 96;
      const thin = (arr, mustKeep) => {
        if (arr.length <= lim) return arr;
        const out = [arr[0]];
        const step = Math.max(12, Math.ceil((arr[arr.length - 1] - arr[0]) / (lim - 4)));
        for (let i = 1; i < arr.length - 1; i++) {
          const v = arr[i];
          if (mustKeep.has(v) || v - out[out.length - 1] >= step) out.push(v);
        }
        out.push(arr[arr.length - 1]);
        return out;
      };
      if (X.length * Y.length > ((dg[SPEC] || dg.quick) ? 700 : fastMap ? 650 : free.length > 500 ? 780 : free.length > 200 ? 1050 : largeGraph ? 2000 : 12000)) {
        const mustX = new Set([st[0], en[0]]);
        const mustY = new Set([st[1], en[1]]);
        if (!largeGraph && !fastMap && !dg[SPEC] && !dg.quick) {
          for (const k of keep) { mustX.add(k); mustY.add(k); }
          for (const g of gapLinesX) if (!clipBox || (g >= clipBox.x && g <= clipBox.x2)) mustX.add(g);
          for (const g of gapLinesY) if (!clipBox || (g >= clipBox.y && g <= clipBox.y2)) mustY.add(g);
        }
        X = thin(X, mustX);
        Y = thin(Y, mustY);
      }
    }
    const nx2 = X.length, ny2 = Y.length, N2 = nx2 * ny2;
    if (any && !bare) anyWork += N2; if (!any && (gridWork += N2) > GRID_WORK) return over(e);
    const nx = nx2, ny = ny2, N = N2;
    // an end that lies in an obstacle (or, without crossings, on an earlier line) fails the search: say so before building the grid
    const ptObs = obsSeen ? (p => obsAtBox(p[0], p[1], p[0], p[1]).some(r => inRect(p, r)) || nearTags.some(r => inRect(p, r)) || dynObs.some(r => inRect(p, r))) : (p => obs.some(r => inRect(p, r)));
    const blockedAt = p => ptObs(p) || (!allowCross && avoid.some(([a, b]) => onSegInterior(p, a, b)));
    if (blockedAt(st) || blockedAt(en)) { if (!soft) sealed = bare; return null; }
    // the grid on lines X and Y: which cells are open, which moves are shut, and which cost a crossing or a run along a line
    const grid = (X, Y) => { const nx = X.length, ny = Y.length, N = nx * ny;
      const P = grPool(N), U = (k, v = 0) => P.u8[k].subarray(0, N).fill(v);
      // a cell is open (ok) until an obstacle covers it, or an earlier line runs through it and the route may not cross; one an
      // earlier line runs through costs a crossing (crossAt, read only on an open cell)
      const ok = U(0, 1), crossAt = U(1);
      // each obstacle and earlier line marks only the cells and moves near it (found by binary search, then tested
      // exactly as inRect, segHitsRect, onSegInterior and colinear do); every cell testing every obstacle and line
      // made one route cost O(cells x obstacles)
      const from = (A, v) => { let a = 0, b = A.length; while (a < b) { const m = (a + b) >> 1; if (A[m] < v) a = m + 1; else b = m; } return a; };
      const blockH = U(2), blockV = U(3), alongH = any ? U(4) : blockH, alongV = any ? U(5) : blockV, shareH = useSharePen ? U(7) : null, shareV = useSharePen ? U(8) : null;
      const gx0 = nx ? X[0] - SEP - 2 : 0, gx1 = nx ? X[nx - 1] + SEP + 2 : 0, gy0 = ny ? Y[0] - SEP - 2 : 0, gy1 = ny ? Y[ny - 1] + SEP + 2 : 0;
      const markRects = (obsSeen && nx && ny ? [...obsAtBox(gx0, gy0, gx1, gy1), ...nearTags, ...dynObs, ...own] : own.length ? [...obs, ...own] : obs);
      for (const r of markRects) {
        if (nx && (r.x > gx1 || r.x + r.w < gx0 || r.y > gy1 || r.y + r.h < gy0)) continue;
        const i0 = from(X, r.x - 1), j0 = from(Y, r.y - 1), qx = r.x + .5, qy = r.y + .5, qx2 = qx + (r.w - 1), qy2 = qy + (r.h - 1);
        for (let i = i0; i < nx && X[i] <= r.x + r.w + 1; i++) for (let j = j0; j < ny && Y[j] <= r.y + r.h + 1; j++)
          if (X[i] > r.x && X[i] < r.x + r.w && Y[j] > r.y && Y[j] < r.y + r.h) ok[i * ny + j] = 0;
        const lx = Math.min(qx, qx2), hx = Math.max(qx, qx2), ly = Math.min(qy, qy2), hy = Math.max(qy, qy2), jl = from(Y, ly - 1);
        for (let i = Math.max(0, from(X, lx - 1) - 1); i < nx - 1 && X[i] <= hx + 1; i++) for (let j = jl; j < ny && Y[j] <= hy + 1; j++)
          if (X[i + 1] > qx && X[i] < qx2 && Y[j] > qy && Y[j] < qy2) blockH[i * ny + j] = 1;
        for (let i = from(X, lx - 1); i < nx && X[i] <= hx + 1; i++) for (let j = Math.max(0, jl - 1); j < ny - 1 && Y[j] <= hy + 1; j++)
          if (X[i] > qx && X[i] < qx2 && Y[j + 1] > qy && Y[j] < qy2) blockV[i * ny + j] = 1;
      }
      const onAv = allowCross ? crossAt : ok, onV = allowCross ? 1 : 0; // a cell on an earlier line: a crossing, or shut
      // each line marks whole runs of cells: a vertical one a run down a column, which lies in one piece in the arrays (a fill); a
      // horizontal one a run along a row, noted only at its two ends (+1 where it starts, -1 past it) and summed column by column
      // once every line is in. Cell by cell, the lines into one card's side (each beside the others and spanning the view) cost
      // O(lines x cells) a route (audit 55). The runs are the cells the tests marked: upto finds the first value past v
      const upto = (A, v) => { let a = 0, b = A.length; while (a < b) { const m = (a + b) >> 1; if (A[m] <= v) a = m + 1; else b = m; } return a; };
      let onD = null, alD = null, shD = null; const D = () => { if (!P.dn || P.dn < N + ny) { P.dn = Math.max(N + ny, 2 * (P.dn || 0)); P.d1 = new Int32Array(P.dn); P.d2 = new Int32Array(P.dn); if (useSharePen) P.d3 = new Int32Array(P.dn); }
        if (useSharePen && (!P.d3 || P.d3.length < P.dn)) P.d3 = new Int32Array(P.dn);
        onD = P.d1.subarray(0, N + ny).fill(0); alD = P.d2.subarray(0, N + ny).fill(0); if (useSharePen) shD = P.d3.subarray(0, N + ny).fill(0); };
      for (const [c, d] of avoid) {
        const x1 = Math.min(c[0], d[0]), x2 = Math.max(c[0], d[0]), y1 = Math.min(c[1], d[1]), y2 = Math.max(c[1], d[1]);
        if (nx && (x2 < gx0 || x1 > gx1 || y2 < gy0 || y1 > gy1)) continue;
        if (c[0] === d[0]) { // vertical: cells on its interior; vertical moves alongside it
          const lo = upto(Y, y1), hi = from(Y, y2), alo = Math.max(0, lo - 1), ahi = Math.min(ny - 1, hi);
          if (lo < hi) for (let i = from(X, x1 - 1); i < nx && X[i] <= x2 + 1; i++) if (Math.abs(X[i] - c[0]) < 0.5) onAv.fill(onV, i * ny + lo, i * ny + hi);
          if (y2 > y1 && alo < ahi) {
            for (let i = from(X, x1 - SEP - 1); i < nx && X[i] <= x2 + SEP + 1; i++) if (Math.abs(X[i] - c[0]) < SEP - 1) alongV.fill(1, i * ny + alo, i * ny + ahi);
            if (useSharePen) for (let i = from(X, x1 - SEP); i < nx && X[i] <= x2 + SEP; i++) if (Math.abs(X[i] - c[0]) < SEP - 1) shareV.fill(1, i * ny + alo, i * ny + ahi);
          }
        }
        if (c[1] === d[1]) { // horizontal: the same, across
          const lo = upto(X, x1), hi = from(X, x2), alo = Math.max(0, lo - 1), ahi = Math.min(nx - 1, hi);
          if (lo < hi) for (let j = from(Y, y1 - 1); j < ny && Y[j] <= y2 + 1; j++) if (Math.abs(Y[j] - c[1]) < 0.5) { if (!onD) D(); onD[lo * ny + j]++; onD[hi * ny + j]--; }
          if (x2 > x1 && alo < ahi) {
            for (let j = from(Y, y1 - SEP - 1); j < ny && Y[j] <= y2 + SEP + 1; j++) if (Math.abs(Y[j] - c[1]) < SEP - 1) { if (!onD) D(); alD[alo * ny + j]++; alD[ahi * ny + j]--; }
            if (useSharePen) for (let j = from(Y, y1 - SEP); j < ny && Y[j] <= y2 + SEP; j++) if (Math.abs(Y[j] - c[1]) < SEP - 1) { if (!onD) D(); shD[alo * ny + j]++; shD[ahi * ny + j]--; }
          }
        }
      }
      if (onD) {
        if (useSharePen) for (let i = 0; i < nx; i++) for (let j = 0, k = i * ny; j < ny; j++, k++) {
          if (i) { onD[k] += onD[k - ny]; alD[k] += alD[k - ny]; shD[k] += shD[k - ny]; } if (onD[k] > 0) onAv[k] = onV; if (alD[k] > 0) alongH[k] = 1; if (shD[k] > 0) shareH[k] = 1; }
        else for (let i = 0; i < nx; i++) for (let j = 0, k = i * ny; j < ny; j++, k++) {
          if (i) { onD[k] += onD[k - ny]; alD[k] += alD[k - ny]; } if (onD[k] > 0) onAv[k] = onV; if (alD[k] > 0) alongH[k] = 1; }
      }
      // routed after a port swap, it keeps off the end of its partner's stub, where the partner, routed next, starts
      if (spare) for (const p of [spare.stubs[0][1], spare.stubs[1][0]]) { const i = X.indexOf(p[0]), j = Y.indexOf(p[1]); if (i >= 0 && j >= 0) { if (allowCross) crossAt[i * ny + j] = 1; else ok[i * ny + j] = 0; } }
      // a line never runs round one of its own ends: the grid behind each (past the side opposite its port) is shut to it, unless its
      // other end is there. A route with no crossing went any length, round its own card too (clinic's reminder went over the
      // patient, down its far side and under it to reach the port below the patient's other line), and port repair saw nothing
      if (!loose) for (const [n, side, far] of [[e.s, e.fs, en], [e.t, e.ts, st]]) if (!behind(n, side, far)) {
        const lr = side === 'R' || side === 'L';
        (lr ? X : Y).forEach((v, a) => { if (behind(n, side, lr ? [v, n.y] : [n.x, v])) for (let b = 0; b < (lr ? ny : nx); b++) ok[lr ? a * ny + b : b * ny + a] = 0; });
      }
      const resCheck = any ? (clipBox && reserved.length > 20 ? reserved.filter(r => r.x + r.w + 4 >= clipBox.x && r.x - 4 <= clipBox.x2 && r.y + r.h + 4 >= clipBox.y && r.y - 4 <= clipBox.y2) : reserved) : null;
      if (any) for (const r of [...resCheck, ...(loose ? nearCorners : [])]) for (let i = from(X, r.x - 3); i < nx && X[i] < r.x + r.w + 3; i++) for (let j = from(Y, r.y - 3); j < ny && Y[j] < r.y + r.h + 3; j++) crossAt[i * ny + j] = 1;
      for (const f of enclFams) {
        const x0 = Math.min(f.x, st[0], en[0]) - 0.01, x1 = Math.max(f.x + f.w, st[0], en[0]) + 0.01;
        const y0 = Math.min(f.y, st[1], en[1]) - 0.01, y1 = Math.max(f.y + f.h, st[1], en[1]) + 0.01;
        for (let i = 0; i < nx; i++) {
          const xi = X[i], xOut = xi < x0 || xi > x1;
          for (let j = 0; j < ny; j++) if (xOut || Y[j] < y0 || Y[j] > y1) ok[i * ny + j] = 0;
        }
      }
      return { nx, ny, N, P, U, ok, crossAt, blockH, blockV, alongH, alongV, shareH, shareV }; };
    const DI = [1, -1, 0, 0], DJ = [0, 0, 1, -1]; // the four moves: right, left, down, up
    // a target shut in a small pocket that does not hold the start cannot be reached: flood out from it (moves work
    // both ways) and give up at once, instead of letting the search visit every cell it can reach. 'shut' when it is so shut in;
    // 'part' when, too, a cell of the pocket lies next to a line of this grid not next to it on the whole grid (XF, YF) or at
    // this grid's edge and not the whole one's: on the whole grid the pocket may go on; '' when the target is not shut in
    const at = (A, F, pre) => { const g = new Int32Array(A.length); for (let a = 0, b = 0; a < A.length; a++) { while (F[b] !== A[a]) b++; g[a] = b + pre; } return g; };
    const same = (g, a, n, nf) => (a + 1 < n ? g[a + 1] === g[a] + 1 : g[a] === nf - 1) && (a ? g[a - 1] === g[a] - 1 : g[a] === 0);
    const flood = (G, X, Y, s0, t0) => { const { nx, ny, ok, blockH, blockV } = G, gx = X === XF && !xfPre && !xfPost ? null : at(X, XF, xfPre), gy = gx && at(Y, YF, yfPre);
      const seen = G.U(6), q = [t0]; seen[t0] = 1; let whole = true;
      const passable = (i1, j1, i2, j2) => !(i1 !== i2 ? blockH[Math.min(i1, i2) * ny + j1] : blockV[i1 * ny + Math.min(j1, j2)]);
      for (let h = 0; h < q.length && q.length < 4000; h++) { const c = q[h], i = Math.floor(c / ny), j = c % ny;
        if (c === s0) break;
        if (gx && whole && !(same(gx, i, nx, XF.length + xfPre + xfPost) && same(gy, j, ny, YF.length + yfPre + yfPost))) whole = false;
        for (let nd = 0; nd < 4; nd++) { const i2 = i + DI[nd], j2 = j + DJ[nd]; if (i2 < 0 || j2 < 0 || i2 >= nx || j2 >= ny) continue;
          const c2 = i2 * ny + j2; if (!seen[c2] && ok[c2] && passable(i, j, i2, j2)) { seen[c2] = 1; q.push(c2); } } }
      return q.length < 4000 && (s0 < 0 || !seen[s0]) ? whole ? 'shut' : 'part' : ''; };
    // on a big grid, the pocket is first looked for on a small one round the target: when it lies the same on the whole grid
    // (and so on this one, whose lines near the target are the whole grid's), the search fails without the big grid being built
    // (audit 55: the lines into one card's side, each beside the others, shut most of them in by its port, each on a grid of
    // the whole view)
    if (N > 20000) { const lX = X.filter(v => Math.abs(v - en[0]) <= 160), lY = Y.filter(v => Math.abs(v - en[1]) <= 160), L = grid(lX, lY);
      const li = v => lX.indexOf(v), lj = v => lY.indexOf(v), t = li(en[0]) * L.ny + lj(en[1]), s = li(st[0]) < 0 || lj(st[1]) < 0 ? -1 : li(st[0]) * L.ny + lj(st[1]);
      if (!L.ok[t] || (s >= 0 && !L.ok[s]) || flood(L, lX, lY, s, t) === 'shut') { if (!soft) sealed = bare; return null; } }
    const { P, U, ok, crossAt, blockH, blockV, alongH, alongV, shareH, shareV } = grid(X, Y);
    // a run within 8 px of a box's border costs ten times its length: the grid keeps a port's track and an earlier line's however
    // near a border, and a box levelled half a row from a card (#86) puts its border right by that card's ports
    const near = families.length ? P.near.subarray(0, 2 * N).fill(0) : null, nearQ = families.length ? { y: nearQuery(byBorderY, Y), x: nearQuery(byBorderX, X) } : null;
    const ix = v => X.indexOf(v), iy = v => Y.indexOf(v);
    const s0 = ix(st[0]) * ny + iy(st[1]), t0 = ix(en[0]) * ny + iy(en[1]);
    if (!ok[s0] || !ok[t0]) { if (!soft) sealed = bare; return null; }
    { const f = flood({ nx, ny, ok, blockH, blockV, U }, X, Y, s0, t0); if (f) { if (!soft && (!W || f === 'shut')) sealed = bare; return null; } }
    // Dijkstra over (cell, incoming direction)
    const dist = P.dist.subarray(0, N * 4).fill(Infinity), prev = P.prev.subarray(0, N * 4).fill(-1);
    let hd = P.hd, hk = P.hk, hn = 0;
    const d0 = e.fs === 'R' ? 0 : e.fs === 'L' ? 1 : e.fs === 'B' ? 2 : 3;
    const dEnd = (e.ts === 'R' ? 0 : e.ts === 'L' ? 1 : e.ts === 'B' ? 2 : 3) ^ 1;
    // A*: the heap is keyed by distance plus the straight distance left, which never overestimates (every move costs
    // at least its length), so each route keeps its cost; the search stops visiting cells far from the target
    const hx = Float64Array.from(X, x => Math.abs(x - en[0])), hy = Float64Array.from(Y, y => Math.abs(y - en[1]));
    const sKey = s0 * 4 + d0;
    dist[sKey] = 0;
    hd[0] = hx[(s0 / ny) | 0] + hy[s0 % ny]; hk[0] = sKey; hn = 1;
    let best = -1, expansions = 0;
    const maxExp = overrideMaxExp ?? dg['maxExpansions'] ?? (dg.quick ? 1200 : dg[SPEC] ? 3500 : fastMap ? 2500 : free.length > 260 ? (allowCross >= 2 ? 14000 : 6000) : free.length > 150 ? 8000 : (map && !dg.typed && !families.length && nodes.length >= 28 && nodes.length <= 42 && free.length >= 42) ? 6000 : Math.max(MAX_EXPANSIONS, 4 * N));
    while (hn) {
      if (++expansions > maxExp) return null;
      if (any && !bare && ++anyWork > ANY_WORK) return gridRoute(e, allowCross, win, spare, soft, innerTracks); // past the budget: bare
      if (!any && ++gridWork > GRID_WORK) return over(e); // past its budget: the elbow, routed again by the last resort
      const pd = hd[0], k = hk[0];
      hn--;
      if (hn) {
        const dTail = hd[hn], kTail = hk[hn], half = hn >> 1; let hi = 0;
        while (hi < half) {
          let m = (hi << 1) + 1;
          const r = m + 1;
          let dm = hd[m];
          if (r < hn && hd[r] < dm) { m = r; dm = hd[r]; }
          if (dTail <= dm) break;
          hd[hi] = dm; hk[hi] = hk[m]; hi = m;
        }
        hd[hi] = dTail; hk[hi] = kTail;
      }
      const cell = k >> 2, dir = k & 3, i = (cell / ny) | 0, j = cell - i * ny;
      if (pd > dist[k] + (hx[i] + hy[j])) continue;
      // (NEST) head on only for up to two bends more than the cheapest way in: a route that kept to it at any cost ran along a
      // box's border into its end (audit 38: laid out right, a transition past a two-level composite state, 3616 for 1950)
      if (NEST && best >= 0 && pd > dist[best] + 2 * BEND) { used = true; break; }
      // (a typed view with boxes) nor at the cost of a run along a box's border, which costs more than that and eight px of it:
      // the way in from the side is kept (audit 60: laid out down, a cloud service three groups deep to one outside them all, its
      // port 4 px inside the outer group's border, came in head on down that border for 42 px)
      if (!headOn && !NEST && !map && near && best >= 0 && pd > dist[best] + 2 * BEND + 80) { sidedIn = true; break; }
      const d = dist[k];
      // in head-on if it can; else the cheapest way in, the first found (it kept the last, the dearest: a top-to-top line on
      // the top row ran past its card and back, #80)
      if (cell === t0) { if (dir === dEnd) { best = k; break; } if (best < 0) best = k; continue; }
      const xi = X[i], yj = Y[j], baseH = any ? 2 * CROSS : 0;
      if (dir !== 1 && i + 1 < nx) {
        const mv = cell, c2 = cell + ny;
        if (ok[c2] && !blockH[mv]) {
          const x2 = X[i + 1], len = x2 - xi;
          let w = len + (dir === 0 ? 0 : BEND) + (crossAt[c2] ? CROSS : 0) + (any && alongH[mv] ? baseH + 3 * len : 0);
          if (useSharePen && shareH[mv]) w += 1e6 + 100 * len;
          if (near) { const q = 2 * mv; if (!near[q]) near[q] = nearQ.y(j, xi, x2) ? 2 : 1; if (near[q] === 2) w += 10 * len; }
          if (c2 === t0 && dEnd !== 0) w += BEND;
          const nw = d + w, k2 = c2 * 4;
          if (nw < dist[k2]) {
            dist[k2] = nw; prev[k2] = k;
            const nf = nw + (hx[i + 1] + hy[j]);
            if (hn === hd.length) { const d2 = new Float64Array(hn * 2), k2a = new Int32Array(hn * 2); d2.set(hd); k2a.set(hk); hd = P.hd = d2; hk = P.hk = k2a; P.hn = hn * 2; }
            let hi = hn++; while (hi) { const p = (hi - 1) >> 1; if (hd[p] <= nf) break; hd[hi] = hd[p]; hk[hi] = hk[p]; hi = p; } hd[hi] = nf; hk[hi] = k2;
          }
        }
      }
      if (dir !== 0 && i > 0) {
        const mv = cell - ny, c2 = mv;
        if (ok[c2] && !blockH[mv]) {
          const x2 = X[i - 1], len = xi - x2;
          let w = len + (dir === 1 ? 0 : BEND) + (crossAt[c2] ? CROSS : 0) + (any && alongH[mv] ? baseH + 3 * len : 0);
          if (useSharePen && shareH[mv]) w += 1e6 + 100 * len;
          if (near) { const q = 2 * mv; if (!near[q]) near[q] = nearQ.y(j, xi, x2) ? 2 : 1; if (near[q] === 2) w += 10 * len; }
          if (c2 === t0 && dEnd !== 1) w += BEND;
          const nw = d + w, k2 = c2 * 4 + 1;
          if (nw < dist[k2]) {
            dist[k2] = nw; prev[k2] = k;
            const nf = nw + (hx[i - 1] + hy[j]);
            if (hn === hd.length) { const d2 = new Float64Array(hn * 2), k2a = new Int32Array(hn * 2); d2.set(hd); k2a.set(hk); hd = P.hd = d2; hk = P.hk = k2a; P.hn = hn * 2; }
            let hi = hn++; while (hi) { const p = (hi - 1) >> 1; if (hd[p] <= nf) break; hd[hi] = hd[p]; hk[hi] = hk[p]; hi = p; } hd[hi] = nf; hk[hi] = k2;
          }
        }
      }
      if (dir !== 3 && j + 1 < ny) {
        const mv = cell, c2 = cell + 1;
        if (ok[c2] && !blockV[mv]) {
          const y2 = Y[j + 1], len = y2 - yj;
          let w = len + (dir === 2 ? 0 : BEND) + (crossAt[c2] ? CROSS : 0) + (any && alongV[mv] ? baseH + 3 * len : 0);
          if (useSharePen && shareV[mv]) w += 1e6 + 100 * len;
          if (near) { const q = 2 * mv + 1; if (!near[q]) near[q] = nearQ.x(i, yj, y2) ? 2 : 1; if (near[q] === 2) w += 10 * len; }
          if (c2 === t0 && dEnd !== 2) w += BEND;
          const nw = d + w, k2 = c2 * 4 + 2;
          if (nw < dist[k2]) {
            dist[k2] = nw; prev[k2] = k;
            const nf = nw + (hx[i] + hy[j + 1]);
            if (hn === hd.length) { const d2 = new Float64Array(hn * 2), k2a = new Int32Array(hn * 2); d2.set(hd); k2a.set(hk); hd = P.hd = d2; hk = P.hk = k2a; P.hn = hn * 2; }
            let hi = hn++; while (hi) { const p = (hi - 1) >> 1; if (hd[p] <= nf) break; hd[hi] = hd[p]; hk[hi] = hk[p]; hi = p; } hd[hi] = nf; hk[hi] = k2;
          }
        }
      }
      if (dir !== 2 && j > 0) {
        const mv = cell - 1, c2 = mv;
        if (ok[c2] && !blockV[mv]) {
          const y2 = Y[j - 1], len = yj - y2;
          let w = len + (dir === 3 ? 0 : BEND) + (crossAt[c2] ? CROSS : 0) + (any && alongV[mv] ? baseH + 3 * len : 0);
          if (useSharePen && shareV[mv]) w += 1e6 + 100 * len;
          if (near) { const q = 2 * mv + 1; if (!near[q]) near[q] = nearQ.x(i, yj, y2) ? 2 : 1; if (near[q] === 2) w += 10 * len; }
          if (c2 === t0 && dEnd !== 3) w += BEND;
          const nw = d + w, k2 = c2 * 4 + 3;
          if (nw < dist[k2]) {
            dist[k2] = nw; prev[k2] = k;
            const nf = nw + (hx[i] + hy[j - 1]);
            if (hn === hd.length) { const d2 = new Float64Array(hn * 2), k2a = new Int32Array(hn * 2); d2.set(hd); k2a.set(hk); hd = P.hd = d2; hk = P.hk = k2a; P.hn = hn * 2; }
            let hi = hn++; while (hi) { const p = (hi - 1) >> 1; if (hd[p] <= nf) break; hd[hi] = hd[p]; hk[hi] = hk[p]; hi = p; } hd[hi] = nf; hk[hi] = k2;
          }
        }
      }
    }
    if (best < 0) return hard ? gridRoute(e, allowCross, win, spare, true, innerTracks) : null;
    const cells = []; for (let k = best; k >= 0; k = prev[k]) { cells.push(k >> 2); if (k === s0 * 4 + d0) break; }
    const pts = simplify([e.p1, ...cells.reverse().map(c => [X[Math.floor(c / ny)], Y[c % ny]]), e.p2]);
    // a box's title is shut to the last resort too (audit 37: laid out right, a line into a nested card ran in through its
    // box's name strip), unless keeping out of it makes the line run on another (check()'s share a line): then it costs
    if (hard && segsOf(pts).some(([a, b]) => avoid.some(([c, d]) => a[0] === b[0] ? c[0] === d[0] && Math.abs(a[0] - c[0]) < 1 && Math.min(Math.max(a[1], b[1]), Math.max(c[1], d[1])) - Math.max(Math.min(a[1], b[1]), Math.min(c[1], d[1])) > 1
      : c[1] === d[1] && Math.abs(a[1] - c[1]) < 1 && Math.min(Math.max(a[0], b[0]), Math.max(c[0], d[0])) - Math.max(Math.min(a[0], b[0]), Math.min(c[0], d[0])) > 1))) return gridRoute(e, allowCross, win, spare, true, innerTracks);
    return pts;
  }
  function simplify(pts) {
    const out = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i], a = out[out.length - 1];
      if (Math.abs(p[0] - a[0]) < .01 && Math.abs(p[1] - a[1]) < .01) continue;
      if (out.length > 1) { const b = out[out.length - 2]; if ((b[0] === a[0] && a[0] === p[0]) || (b[1] === a[1] && a[1] === p[1])) out.pop(); }
      out.push(p);
    }
    return out;
  }
  function fallback(e, d = 0) { // last resort: a plain elbow, its turn d px off half way
    const st = [e.p1[0] + OUT[e.fs][0] * STUB, e.p1[1] + OUT[e.fs][1] * STUB], en = [e.p2[0] + OUT[e.ts][0] * STUB, e.p2[1] + OUT[e.ts][1] * STUB];
    const horiz = e.fs === 'R' || e.fs === 'L', mid = (horiz ? (st[0] + en[0]) / 2 : (st[1] + en[1]) / 2) + d;
    return simplify(horiz ? [e.p1, st, [mid, st[1]], [mid, en[1]], en, e.p2] : [e.p1, st, [st[0], mid], [en[0], mid], en, e.p2]);
  }
  // Fast O(1)-gridless orthogonal corridor check (0 crossings, 0 shares, 0 obstacles) before A* allocation
  function fastCorridorRoute(e, allowCross = false) {
    if (NEST || hasEnclose) return null;
    if (dg[FAR] && !dg[FAR_78]) { farOnly = true; return null; }
    const st = [e.p1[0] + OUT[e.fs][0] * STUB, e.p1[1] + OUT[e.fs][1] * STUB];
    const en = [e.p2[0] + OUT[e.ts][0] * STUB, e.p2[1] + OUT[e.ts][1] * STUB];
    const minX = Math.min(st[0], en[0]), maxX = Math.max(st[0], en[0]);
    const minY = Math.min(st[1], en[1]), maxY = Math.max(st[1], en[1]);
    if (maxX - minX > 900 && maxY - minY > 900) return null;
    const padC = Math.max(12, C);
    const bx0 = minX - 64, bx1 = maxX + 64, by0 = minY - 64, by1 = maxY + 64;
    const nearObs = obsAtBox(bx0 - padC, by0 - padC, bx1 + padC, by1 + padC).filter(r => r.id !== e.from && r.id !== e.to);
    const nearTags = tagRects.length > 20 ? tagRects.filter(r => r.x + r.w >= bx0 && r.x <= bx1 && r.y + r.h >= by0 && r.y <= by1) : tagRects;
    const nearRes = allowCross ? [] : (reserved.length > 20 ? reserved.filter(r => r.x + r.w + 4 >= bx0 && r.x - 4 <= bx1 && r.y + r.h + 4 >= by0 && r.y - 4 <= by1) : reserved);
    const ownFams = dg.typed && !e.inner ? [
      ...[[e.s, e.t], [e.t, e.s]].filter(([b, o]) => b.box && !holds(b, o)).map(([b]) => ({ x: b.x, y: b.y, w: b.w, h: b.h })),
      ...(BOXES ? families.filter(f => !holds(boxEnd[f.id], e.s) && !holds(boxEnd[f.id], e.t)).map(f => ({ x: f.x, y: f.y, w: f.w, h: f.h })) : []),
      ...heldOut(e),
    ] : heldOut(e);
    const nearFamBorders = families.length ? families.filter(f => f.x + f.w + 10 >= bx0 && f.x - 10 <= bx1 && f.y + f.h + 10 >= by0 && f.y - 10 <= by1) : [];
    const nearRouted = [];
    for (let i = 0; i < routed.length; i++) {
      const r = routed[i], L = runsOf(r.pts);
      if (L.x1 < bx0 || L.x0 > bx1 || L.y1 < by0 || L.y0 > by1) continue;
      nearRouted.push(segsOf(r.pts));
    }
    const clean = raw => {
      const P = simplify(raw);
      if (!dg.abs) {
        for (const [n, side, far] of [[e.s, e.fs, en], [e.t, e.ts, st]]) {
          if (!behind(n, side, far) && P.some(p => behind(n, side, p))) return null;
        }
      }
      const ss = segsOf(P);
      let crossCnt = 0;
      for (let i = 0; i < ss.length; i++) {
        const [a, b] = ss[i];
        const isFirst = i === 0, isLast = i === ss.length - 1;
        for (let k = 0; k < nearObs.length; k++) {
          const r = nearObs[k];
          if ((isFirst && r.id === e.from) || (isLast && r.id === e.to)) continue;
          if (segHitsRect(a, b, r)) return null;
        }
        for (let k = 0; k < nearTags.length; k++) if (segHitsRect(a, b, nearTags[k])) return null;
        for (let k = 0; k < nearRes.length; k++) {
          const r = nearRes[k];
          if (segHitsRect(a, b, { x: r.x - 3, y: r.y - 3, w: r.w + 6, h: r.h + 6 })) return null;
        }
        for (let k = 0; k < ownFams.length; k++) if (segHitsRect(a, b, ownFams[k])) return null;
        for (let k = 0; k < nearFamBorders.length; k++) {
          const f = nearFamBorders[k];
          if (segHitsRect(a, b, headRect(f))) return null;
          const v = a[0] === b[0];
          if (v ? (Math.abs(a[0] - f.x) < 8 || Math.abs(a[0] - (f.x + f.w)) < 8) && Math.max(a[1], b[1]) > f.y && Math.min(a[1], b[1]) < f.y + f.h
            : (Math.abs(a[1] - f.y) < 8 || Math.abs(a[1] - (f.y + f.h)) < 8) && Math.max(a[0], b[0]) > f.x && Math.min(a[0], b[0]) < f.x + f.w) return null;
        }
        const av = a[0] === b[0];
        for (let r = 0; r < nearRouted.length; r++) {
          const rs = nearRouted[r];
          for (let j = 0; j < rs.length; j++) {
            const [c, d] = rs[j];
            if (colinear(a, b, c, d)) return null;
            if (crosses(a, b, c, d)) {
              if (!allowCross || ++crossCnt > 4) return null;
            }
            if (!allowCross && av === (c[0] === d[0])) {
              const ov = av
                ? Math.min(Math.max(a[1], b[1]), Math.max(c[1], d[1])) - Math.max(Math.min(a[1], b[1]), Math.min(c[1], d[1]))
                : Math.min(Math.max(a[0], b[0]), Math.max(c[0], d[0])) - Math.max(Math.min(a[0], b[0]), Math.min(c[0], d[0]));
              if (ov > 1 && Math.abs(av ? a[0] - c[0] : a[1] - c[1]) < SEP) return null;
            }
          }
        }
      }
      if (ss.length > 2) {
        for (let i = 1; i < ss.length - 1; i++) {
          const [a, b] = ss[i];
          for (let k = 0; k < nearObs.length; k++) if (segHitsRect(a, b, nearObs[k])) return null;
        }
      }
      return P;
    };
    const horiz = e.fs === 'R' || e.fs === 'L', endHoriz = e.ts === 'R' || e.ts === 'L';
    if (horiz && endHoriz) {
      if (Math.abs(e.p1[1] - e.p2[1]) < 0.5 && (en[0] - st[0]) * OUT[e.fs][0] >= 0) {
        const direct = clean([e.p1, e.p2]);
        if (direct) return direct;
      }
      const midX = (st[0] + en[0]) / 2;
      const xs = [midX, st[0], en[0], ...gapLinesX.filter(x => x >= minX - 24 && x <= maxX + 24)].slice(0, 8);
      for (const gx of xs) {
        const p = clean([e.p1, st, [gx, st[1]], [gx, en[1]], en, e.p2]);
        if (p) return p;
      }
    } else if (!horiz && !endHoriz) {
      if (Math.abs(e.p1[0] - e.p2[0]) < 0.5 && (en[1] - st[1]) * OUT[e.fs][1] >= 0) {
        const direct = clean([e.p1, e.p2]);
        if (direct) return direct;
      }
      const midY = (st[1] + en[1]) / 2;
      const ys = [midY, st[1], en[1], ...gapLinesY.filter(y => y >= minY - 24 && y <= maxY + 24)].slice(0, 8);
      for (const gy of ys) {
        const p = clean([e.p1, st, [st[0], gy], [en[0], gy], en, e.p2]);
        if (p) return p;
      }
    } else {
      const L = clean([e.p1, st, horiz ? [en[0], st[1]] : [st[0], en[1]], en, e.p2]);
      if (L) return L;
    }
    return null;
  }
  // Deterministic Orthogonal Channel-Bus Router (O(E log E) interval-colored gutter routing, 12px clearance, share = 0)
  function channelBusRoute(e, avoidBoxes = false, allowNear = false) {
    const r2 = n => Math.round(n * 100) / 100;
    const st = [e.p1[0] + OUT[e.fs][0] * STUB, e.p1[1] + OUT[e.fs][1] * STUB];
    const en = [e.p2[0] + OUT[e.ts][0] * STUB, e.p2[1] + OUT[e.ts][1] * STUB];
    const enclFams = hasEnclose ? enclFamsOf(e).filter(f => st[0] >= f.x && st[0] <= f.x + f.w && st[1] >= f.y && st[1] <= f.y + f.h && en[0] >= f.x && en[0] <= f.x + f.w && en[1] >= f.y && en[1] <= f.y + f.h) : [];
    const inEncl = p => !enclFams.length || enclFams.every(f => p[0] >= f.x - 0.01 && p[0] <= f.x + f.w + 0.01 && p[1] >= f.y - 0.01 && p[1] <= f.y + f.h + 0.01);
    const ownFams = dg.typed ? [
      ...[[e.s, e.t], [e.t, e.s]].filter(([b, o]) => b.box && !holds(b, o)).map(([b]) => ({ x: b.x, y: b.y, w: b.w, h: b.h })),
      ...(avoidBoxes ? families.filter(f => !holds(boxEnd[f.id], e.s) && !holds(boxEnd[f.id], e.t)).map(f => ({ x: f.x, y: f.y, w: f.w, h: f.h })) : []),
    ] : [];
    const padC = Math.max(12, C);
    const minBx = (Number.isFinite(minBxAll) ? Math.min(minBxAll, st[0], en[0]) : Math.min(st[0], en[0])) - 24;
    const maxBx = (Number.isFinite(maxBxAll) ? Math.max(maxBxAll, st[0], en[0]) : Math.max(st[0], en[0])) + 24;
    const minBy = (Number.isFinite(minByAll) ? Math.min(minByAll, st[1], en[1]) : Math.min(st[1], en[1])) - 24;
    const maxBy = (Number.isFinite(maxByAll) ? Math.max(maxByAll, st[1], en[1]) : Math.max(st[1], en[1])) + 24;
    const bx0 = Math.min(st[0], en[0]) - 280, bx1 = Math.max(st[0], en[0]) + 280;
    const by0 = Math.min(st[1], en[1]) - 280, by1 = Math.max(st[1], en[1]) + 280;
    const nearObs = allowNear ? nodeRects.filter(r => r.id !== e.from && r.id !== e.to).map(r => ({ x: r.x + 2, y: r.y + 2, w: Math.max(0, r.w - 4), h: Math.max(0, r.h - 4) })) : obsAtBox(bx0 - padC, by0 - padC, bx1 + padC, by1 + padC).filter(r => r.id !== e.from && r.id !== e.to);
    const segHitCount = (a, b) => {
      let h = (!inEncl(a) || !inEncl(b)) ? 1 : 0;
      for (let i = 0; i < nearObs.length; i++) if (segHitsRect(a, b, nearObs[i])) { h++; break; }
      for (let i = 0; i < tagRects.length; i++) if (segHitsRect(a, b, tagRects[i])) { h++; break; }
      for (let i = 0; i < ownFams.length; i++) if (segHitsRect(a, b, ownFams[i])) { h++; break; }
      return h;
    };
    const localH = [], localV = [];
    for (let i = 0; i < routed.length; i++) {
      const r = routed[i], L = runsOf(r.pts);
      if (L.x1 < bx0 - 40 || L.x0 > bx1 + 40 || L.y1 < by0 - 40 || L.y0 > by1 + 40) continue;
      const ss = segsOf(r.pts);
      for (let j = 0; j < ss.length; j++) {
        const [c, d] = ss[j];
        if (c[0] === d[0]) localV.push([c[0], c[1] < d[1] ? c[1] : d[1], c[1] < d[1] ? d[1] : c[1]]);
        else localH.push([c[1], c[0] < d[0] ? c[0] : d[0], c[0] < d[0] ? d[0] : c[0]]);
      }
    }
    const checkS = !dg.abs && !behind(e.s, e.fs, en), checkT = !dg.abs && !behind(e.t, e.ts, st);
    const trackScore = (pts, allowObs = false, limit = Infinity) => {
      let share = 0, near12 = 0, near4 = 0, cross = 0, obs = 0, roundP = 0, len = 0;
      const pLen = pts.length;
      if (!allowObs) {
        if (checkS) for (let i = 0; i < pLen; i++) if (behind(e.s, e.fs, pts[i])) return null;
        if (checkT) for (let i = 0; i < pLen; i++) if (behind(e.t, e.ts, pts[i])) return null;
        for (let i = 1; i < pLen; i++) if (segHitCount(pts[i - 1], pts[i])) return null;
      }
      for (let i = 1; i < pLen; i++) {
        const a = pts[i - 1], b = pts[i];
        if (allowObs) {
          const hc = segHitCount(a, b);
          if (hc) obs += hc;
        }
        if (a[0] === b[0]) {
          const x = a[0], y0 = a[1] < b[1] ? a[1] : b[1], y1 = a[1] < b[1] ? b[1] : a[1];
          len += y1 - y0;
          for (let j = 0; j < localV.length; j++) {
            const v = localV[j];
            const ov = (y1 < v[2] ? y1 : v[2]) - (y0 > v[1] ? y0 : v[1]);
            if (ov > 0.5) {
              const dist = Math.abs(x - v[0]);
              if (dist < SEP - 1) share++;
              else if (dist < 4) near4++;
              else if (dist < 12) near12++;
            }
          }
          for (let j = 0; j < localH.length; j++) {
            const h = localH[j];
            if (h[0] > y0 && h[0] < y1 && x > h[1] && x < h[2]) cross++;
          }
        } else {
          const y = a[1], x0 = a[0] < b[0] ? a[0] : b[0], x1 = a[0] < b[0] ? b[0] : a[0];
          len += x1 - x0;
          for (let j = 0; j < localH.length; j++) {
            const h = localH[j];
            const ov = (x1 < h[2] ? x1 : h[2]) - (x0 > h[1] ? x0 : h[1]);
            if (ov > 0.5) {
              const dist = Math.abs(y - h[0]);
              if (dist < SEP - 1) share++;
              else if (dist < 4) near4++;
              else if (dist < 12) near12++;
            }
          }
          for (let j = 0; j < localV.length; j++) {
            const v = localV[j];
            if (v[0] > x0 && v[0] < x1 && y > v[1] && y < v[2]) cross++;
          }
        }
        if (share * 1e9 + obs * 1e6 + near4 * 4000 + near12 * 800 + cross * 200 + len >= limit) return null;
      }
      if (allowObs) {
        if (checkS && pts.some(p => behind(e.s, e.fs, p))) roundP++;
        if (checkT && pts.some(p => behind(e.t, e.ts, p))) roundP++;
      }
      return share * 1e9 + obs * 1e6 + roundP * 1e5 + near4 * 4000 + near12 * 800 + cross * 200 + (pLen - 1) * BEND + len;
    };
    const gxCands = [], gyCands = [];
    const midX = (st[0] + en[0]) / 2, midY = (st[1] + en[1]) / 2;
    const baseXs = [midX, st[0], en[0], ...gapLinesX.filter(x => x >= bx0 && x <= bx1), ...nearObs.flatMap(r => [r.x, r.x + r.w]).filter(x => x >= bx0 && x <= bx1), minBx, maxBx];
    const baseYs = [midY, st[1], en[1], ...gapLinesY.filter(y => y >= by0 && y <= by1), ...nearObs.flatMap(r => [r.y, r.y + r.h]).filter(y => y >= by0 && y <= by1), minBy, maxBy];
    const seenX = new Set(), seenY = new Set();
    for (const bx of baseXs) for (const d of [0, 4, -4, 8, -8, 12, -12, 16, -16, 20, -20, 24, -24, 36, -36]) {
      const vx = r2(bx + d); if (!seenX.has(vx)) { seenX.add(vx); gxCands.push(vx); }
    }
    for (const by of baseYs) for (const d of [0, 4, -4, 8, -8, 12, -12, 16, -16, 20, -20, 24, -24, 36, -36]) {
      const vy = r2(by + d); if (!seenY.has(vy)) { seenY.add(vy); gyCands.push(vy); }
    }
    gxCands.sort((a, b) => Math.abs(a - midX) - Math.abs(b - midX));
    gyCands.sort((a, b) => Math.abs(a - midY) - Math.abs(b - midY));
    const gxSt = [...gxCands].sort((a, b) => Math.abs(a - st[0]) - Math.abs(b - st[0])).slice(0, 8);
    const gxEn = [...gxCands].sort((a, b) => Math.abs(a - en[0]) - Math.abs(b - en[0])).slice(0, 8);
    const gySt = [...gyCands].sort((a, b) => Math.abs(a - st[1]) - Math.abs(b - st[1])).slice(0, 8);
    const gyEn = [...gyCands].sort((a, b) => Math.abs(a - en[1]) - Math.abs(b - en[1])).slice(0, 8);
    const maxTry = Math.min(20, gxCands.length), maxTryY = Math.min(20, gyCands.length);
    const horiz = e.fs === 'R' || e.fs === 'L', endHoriz = e.ts === 'R' || e.ts === 'L';
    const perimX = [0, -4, -8, -12, -16, -24, -36, -48, -60, -72].map(d => r2(minBx + d))
      .concat([0, 4, 8, 12, 16, 24, 36, 48, 60, 72].map(d => r2(maxBx + d)));
    const perimY = [0, -4, -8, -12, -16, -24, -36, -48, -60, -72].map(d => r2(minBy + d))
      .concat([0, 4, 8, 12, 16, 24, 36, 48, 60, 72].map(d => r2(maxBy + d)));
    const search = allowObs => {
      let bestPts = null, bestScore = Infinity;
      const consider = raw => {
        const P = simplify(raw);
        const sc = trackScore(P, allowObs, bestScore);
        if (sc != null && sc < bestScore) { bestScore = sc; bestPts = P; }
      };
      if (horiz && endHoriz) {
        for (const gx of [...gxSt, ...gxEn]) { consider([e.p1, st, [gx, st[1]], [gx, en[1]], en, e.p2]); if (bestScore < 1e5) break; }
        for (let i = 0; i < maxTry && bestScore >= 1e5; i++) consider([e.p1, st, [gxCands[i], st[1]], [gxCands[i], en[1]], en, e.p2]);
        if (bestScore >= 1e5) {
          for (const gx of [...gxSt, ...gxEn]) {
            for (const gy of [...gySt, ...gyEn]) {
              consider([e.p1, st, [gx, st[1]], [gx, gy], [en[0], gy], en, e.p2]);
              if (bestScore < 1e5) break;
            }
            if (bestScore < 1e5) break;
          }
        }
        if (bestScore >= 1e5 && !largeGraph && !fastMap && !dg.quick && !dg[SPEC]) {
          const nearSides = [...new Set(nearObs.flatMap(r => [r.x, r.x + r.w]).filter(x => x > Math.min(st[0], en[0]) && x <= Math.max(st[0], en[0]) + 180))];
          const xs = [...new Set([...gxEn.slice(0, 4), ...nearSides.slice(0, 8), ...gxCands.slice(0, 8)])];
          const gy1s = [...new Set([...gySt.slice(0, 4), ...gapLinesY.filter(y => Math.abs(y - st[1]) <= 120)])];
          const gy2s = [...new Set([...gyEn.slice(0, 4), ...gapLinesY.filter(y => Math.abs(y - en[1]) <= 120)])];
          for (const gy1 of gy1s) {
            if (!allowObs && segHitCount(st, [st[0], gy1])) continue;
            for (const gx of xs) {
              if (!allowObs && segHitCount([st[0], gy1], [gx, gy1])) continue;
              for (const gy2 of gy2s) {
                consider([e.p1, st, [st[0], gy1], [gx, gy1], [gx, gy2], [en[0], gy2], en, e.p2]);
                if (bestScore < 1e5) break;
              }
              if (bestScore < 1e5) break;
            }
            if (bestScore < 1e5) break;
          }
        }
        if (bestScore >= 1e5) {
          for (let j = 0; j < Math.min(18, maxTryY); j++) {
            const yM = gyCands[j];
            consider([e.p1, st, [st[0], yM], [en[0], yM], en, e.p2]);
            if (bestScore < 1e5) break;
            if (!dg.quick) for (let i = 0; i < Math.min(12, maxTry); i++) consider([e.p1, st, [gxCands[i], st[1]], [gxCands[i], yM], [en[0], yM], en, e.p2]);
          }
        }
        if (bestScore >= 1e5) {
          for (const pY of perimY) {
            consider([e.p1, st, [st[0], pY], [en[0], pY], en, e.p2]);
            if (bestScore < 1e5) break;
            if (!dg.quick) for (let i = 0; i < gxSt.length; i++) {
              if (!allowObs && (segHitCount(st, [gxSt[i], st[1]]) || segHitCount([gxSt[i], st[1]], [gxSt[i], pY]))) continue;
              for (let k = 0; k < gxEn.length; k++) {
                consider([e.p1, st, [gxSt[i], st[1]], [gxSt[i], pY], [gxEn[k], pY], [gxEn[k], en[1]], en, e.p2]);
                if (bestScore < 1e5) break;
              }
              if (bestScore < 1e5) break;
            }
          }
        }
        if (bestScore >= 1e5) {
          for (const pX of perimX) {
            for (let j = 0; j < Math.min(8, maxTryY); j++) {
              consider([e.p1, st, [pX, st[1]], [pX, gyCands[j]], [en[0], gyCands[j]], en, e.p2]);
              if (bestScore < 1e5) break;
            }
            if (bestScore < 1e5) break;
          }
        }
      } else if (!horiz && !endHoriz) {
        for (const gy of [...gySt, ...gyEn]) { consider([e.p1, st, [st[0], gy], [en[0], gy], en, e.p2]); if (bestScore < 1e5) break; }
        for (let j = 0; j < maxTryY && bestScore >= 1e5; j++) consider([e.p1, st, [st[0], gyCands[j]], [en[0], gyCands[j]], en, e.p2]);
        if (bestScore >= 1e5) {
          for (let i = 0; i < Math.min(18, maxTry); i++) {
            const xM = gxCands[i];
            consider([e.p1, st, [xM, st[1]], [xM, en[1]], en, e.p2]);
            if (bestScore < 1e5) break;
            for (const y1 of gySt) {
              for (const y2 of gyEn) { consider([e.p1, st, [st[0], y1], [xM, y1], [xM, y2], [en[0], y2], en, e.p2]); if (bestScore < 1e5) break; }
              if (bestScore < 1e5) break;
            }
            for (let j = 0; j < Math.min(12, maxTryY) && bestScore >= 1e5; j++) consider([e.p1, st, [st[0], gyCands[j]], [xM, gyCands[j]], [xM, en[1]], en, e.p2]);
          }
        }
        if (bestScore >= 1e5) {
          for (const pX of perimX) {
            consider([e.p1, st, [pX, st[1]], [pX, en[1]], en, e.p2]);
            if (bestScore < 1e5) break;
            for (let j = 0; j < Math.min(8, maxTryY); j++) {
              for (let k = 0; k < Math.min(8, maxTryY); k++) {
                consider([e.p1, st, [st[0], gyCands[j]], [pX, gyCands[j]], [pX, gyCands[k]], [en[0], gyCands[k]], en, e.p2]);
                if (bestScore < 1e5) break;
              }
              if (bestScore < 1e5) break;
            }
          }
        }
      } else {
        consider([e.p1, st, horiz ? [en[0], st[1]] : [st[0], en[1]], en, e.p2]);
        if (bestScore >= 1e5) {
          for (let i = 0; i < Math.min(18, maxTry); i++) for (let j = 0; j < Math.min(18, maxTryY); j++) {
            consider(horiz ? [e.p1, st, [gxCands[i], st[1]], [gxCands[i], gyCands[j]], [en[0], gyCands[j]], en, e.p2]
              : [e.p1, st, [st[0], gyCands[j]], [gxCands[i], gyCands[j]], [gxCands[i], en[1]], en, e.p2]);
            if (bestScore < 1e5) break;
          }
        }
        if (bestScore >= 1e5) {
          for (const pX of perimX) for (const pY of perimY) {
            consider(horiz ? [e.p1, st, [pX, st[1]], [pX, pY], [en[0], pY], en, e.p2]
              : [e.p1, st, [st[0], pY], [pX, pY], [pX, en[1]], en, e.p2]);
            if (bestScore < 1e5) break;
          }
        }
      }
      return bestPts;
    };
    return search(false);
  }
  // labels: on the edge's own segment, in free space — never across another route, node, or label
  const placed = [];
  // every spot on e's line where a label of this text fits, best first, at pass 0 (strict), 1 (strict, but it may touch a box
  // border) or 2 (relaxed); a typed view's late tries (placeLabel) also 3 (relaxed, off box borders), 4 (strict, beside the line)
  // and 5 (relaxed, beside the line, off box borders: a long label on a short line in a box sat on its border, audit 25)
  const subOf = (e, text) => map && text && e.sublabel ? fit(e.sublabel, 9.5, e.under ? 320 : 440) : ''; // a second, smaller line under the label (#44)
  const sizeOf = (e, text, sub = subOf(e, text)) => { const two = !!(text && sub), pill = map && e.step != null;
    // a typed view's label: one line per line break, as wide as its widest, 12 px a line more (audit 22)
    const rows = map ? null : String(text ?? '').split(EDGE_BREAK);
    const w = map ? (text ? pillW(text, two && sub) : 0) + (pill ? stepW(e.step) + (text ? 4 : 6) : 0) : widest(rows, r => textW(r, 10)) + 12, hgt = map ? (two ? 32 : 20) : 18 + EDGE_LH * (rows.length - 1);
    return dg.turned ? { two, w: hgt, hgt: w } : { two, w, hgt }; }; // a view laid out down: turned, as its nodes are (stage 1 note §6)
  function* fits(e, text, pass) { const relax = pass === 2 || pass === 3 || pass === 5, sub = subOf(e, text);
    const segs = segsOf(e.pts).map((s, i) => ({ a: s[0], b: s[1], i, l: Math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1]), h: s[0][1] === s[1][1] }));
    const order = [...segs].sort((p, q) => (q.h - p.h) * 40 + (q.l - p.l));
    // the cards (each with the room its stubs take), tags, labels and runs of lines that meet a segment's corridor (the box every
    // spot's box on it lies in), found once a segment: each spot is tested only against them, and spots() finds its spots only
    // among them, in the order it took them in. Every spot tested every card, label and line, and spots() made a box of each, so a
    // decision of 400 labelled exits took 52 s (audit 70). A line's runs are found once a pass (runsOf: its route is never changed
    // in place, only replaced); the labels are found again after each yield, whose taker may place and take back labels
    // (FAR: and, in the strict passes, the runs out of lines that go round over or under and are not routed yet, so a label
    // in the gap beside a card leaves them their way: laid out down, a transition's trigger by the last state shut in its two returns, audit 79)
    const held = dg[FAR] && !dg[FAR_78] && !relax ? free.filter(o => o !== e && !routed.includes(o) && twin(o)).map(o => { const [a, b] = runOut(o);
      return { x: Math.min(a[0], b[0]) - 3, y: Math.min(a[1], b[1]) - 3, w: Math.abs(b[0] - a[0]) + 6, h: Math.abs(b[1] - a[1]) + 6 }; }) : [];
    if (held.length) farOnly = true;
    const cards = held.length ? [...cardsOf(relax), ...held] : cardsOf(relax), others = routed.filter(r => r !== e).map(r => runsOf(r.pts)), all = [...others, runsOf(e.pts)];
    const meets = (r, C) => r.x < C.x + C.w && C.x < r.x + r.w && r.y < C.y + C.h && C.y < r.y + r.h; // hit
    // runs meeting C: as boxes { x, y, w, h } of the other lines' and then e's (box), else as their least and most x and y of
    // the other lines' (segHitsRect); a line whose bounds miss C is passed over whole
    const runsIn = (C, box) => { const got = [];
      for (const L of box ? all : others) { if (L.x1 < C.x || L.x0 > C.x + C.w || L.y1 < C.y || L.y0 > C.y + C.h) continue;
        const R = L.R, B = L.B; for (let k = 0; k < R.length; k += 4) if (box ? R[k] < C.x + C.w && C.x < R[k] + R[k + 2] && R[k + 1] < C.y + C.h && C.y < R[k + 1] + R[k + 3]
          : B[k + 1] > C.x && B[k] < C.x + C.w && B[k + 3] > C.y && B[k + 2] < C.y + C.h) got.push(box ? { x: R[k], y: R[k + 1], w: R[k + 2], h: R[k + 3] } : [B[k], B[k + 1], B[k + 2], B[k + 3]]); }
      return got; };
    const onLine = (g, near) => near.some(E => E[1] > g.x && E[0] < g.x + g.w && E[3] > g.y && E[2] < g.y + g.h); // segHitsRect
    // the strict spots along a segment: the middle, a third and a fifth of the way, then those just clear of each card's stub room,
    // tag, label and line beside it (rs: those that meet its corridor), the middle's nearest first: where the label fits, one of
    // them is in. The five alone missed a gap 15 px wide, and the label sat on a box's border (clinic's "Queues reminders")
    const spots = (sg, w, hgt, off, rs) => { const v = sg.h ? 0 : 1, lo = sg.a[v], len = sg.b[v] - lo, half = (v ? hgt : w) / 2 + 3.5, mid = sg.a[1 - v] + off, across = (v ? w : hgt) / 2 + 3, fs = [];
      for (const r of rs) { const a0 = v ? r.x : r.y, a1 = v ? r.x + r.w : r.y + r.h; if (!(a0 < mid + across && a1 > mid - across)) continue;
        for (const u of v ? [r.y - half, r.y + r.h + half] : [r.x - half, r.x + r.w + half]) { const f = (u - lo) / len; if (f >= 0 && f <= 1) fs.push(f); } }
      return [.5, .32, .68, .2, .8, ...fs.sort((p, q) => Math.abs(p - .5) - Math.abs(q - .5))]; };
    const { two, w, hgt } = sizeOf(e, text, sub), pill = map && e.step != null;
    for (const sg of order) {
      if (!relax && sg.h && sg.l < w + 10) continue;
      if (!relax && !sg.h && sg.l < hgt + 14) continue;
      // pass 4: beside the segment, either side, as strict (a line along a box's border leaves no spot on itself)
      for (const off of (pass === 4 || pass === 5 ? [-1, 1].map(k => k * ((sg.h ? hgt : w) / 2 + 4)) : [0])) {
        // every spot's box on this segment lies in its corridor C: only the cards, labels and lines that meet C are tested
        // spot by spot (audit 70: each spot tested every card, label and line, and a decision of 400 labelled exits took 52 s).
        // The labels are taken again after each yield, whose taker may place and take back labels before asking for the next
        const ox = sg.h ? 0 : off, oy = sg.h ? off : 0, C = { x: Math.min(sg.a[0], sg.b[0]) + ox - w / 2 - 4, y: Math.min(sg.a[1], sg.b[1]) + oy - hgt / 2 - 4 };
        C.w = Math.max(sg.a[0], sg.b[0]) + ox + w / 2 + 4 - C.x; C.h = Math.max(sg.a[1], sg.b[1]) + oy + hgt / 2 + 4 - C.y;
        const cs = cards.filter(r => meets(r, C)), tg = tagRects.filter(r => meets(r, C)), near = relax ? null : runsIn(C, false);
        let pl = placed.filter(r => meets(r, C));
        for (const f of (relax ? [.5, .32, .68, .2, .8, .1, .9, .42, .58, .26, .74, .05, .95] : spots(sg, w, hgt, off, [...cs, ...tg, ...pl, ...runsIn(C, true)]))) {
          const lx = sg.a[0] + (sg.b[0] - sg.a[0]) * f + (sg.h ? 0 : off), ly = sg.a[1] + (sg.b[1] - sg.a[1]) * f + (sg.h ? off : 0);
          const box = { x: lx - w / 2, y: ly - hgt / 2, w, h: hgt };
          const grow = { x: box.x - 3, y: box.y - 3, w: box.w + 6, h: box.h + 6 };
          if (cs.some(r => hit(r, box))) continue; // keep port stubs free
          if (tg.some(r => hit(r, grow))) continue;
          if ((pl ||= placed.filter(r => meets(r, C))).some(r => (pass === 0 || pass >= 3 || !r.band) && hit(r, grow))) continue;
          if (!relax && onLine(grow, near)) continue;
          if (!relax && segs.some(s2 => s2.i !== sg.i && segHitsRect(s2.a, s2.b, box))) continue;
          yield { box, grow, lbl: { ...box, text, ...(two ? { sub } : {}), step: map ? e.step : null, ...(pill ? { sw: stepW(e.step) } : {}) } };
          pl = null;
        }
      }
    }
  }
  const put = (e, s, full) => { placed.push(s.box); reserved.push(s.grow); e.lbl = { ...s.lbl, short: s.lbl.text !== full }; };
  const unput = e => { const L = e.lbl, same = m => r => r.x === L.x - m && r.y === L.y - m && r.w === L.w + 2 * m && r.h === L.h + 2 * m;
    const p = placed.findIndex(same(0)), q = reserved.findIndex(same(3)); if (p >= 0) placed.splice(p, 1); if (q >= 0) reserved.splice(q, 1); e.lbl = null; };
  const fullOf = e => map ? fit(e.label || '', 10.5, e.under ? 320 : 440) : String((e.step != null ? e.step + ' · ' : '') + (e.label || '')).split(EDGE_BREAK).map(r => fit(r, 10, e.cut || 150)).join('\n');
  function placeLabel(e, late) { // late: a line left with no spot, once every line is routed: a typed view's takes a map's fallbacks too
    if (!e.label && e.step == null) return;
    const full = fullOf(e);
    const tries = [full]; if (e.step != null && e.label && !dg.abs) tries.push(map ? '' : String(e.step));
    const first = (x, text, pass) => fits(x, text, pass).next().value;
    let s = first(e, full, 0); if (s) return put(e, s, full);
    // a label whose spots are all taken by a label placed before it: that label moves to each of its other spots in turn, until
    // this one fits too. Both centred on their lines, the labels of two lines that leave a card side by side (16 px apart, too
    // close to stack) left the second no room, and it fell back to its step (assistant's "a draft", by a jog of 16 px)
    // Only a label within reach of e's line can be in its way: the others are passed over (each try scans every spot of both
    // lines, and over every line it made the late tries of a large typed view three times as slow)
    const { w: lw, hgt: lh } = sizeOf(e, full), xs = e.pts.map(p => p[0]), ys = e.pts.map(p => p[1]);
    const reach = { x: Math.min(...xs) - lw / 2 - 4, y: Math.min(...ys) - lh / 2 - 4, w: Math.max(...xs) - Math.min(...xs) + lw + 8, h: Math.max(...ys) - Math.min(...ys) + lh + 8 };
    if (map ? !late : late) for (const o of routed) { if (moves >= moveCap) break; if (o === e || !o.lbl || o.lbl.short || o.fixed || !hit(o.lbl, reach)) continue;
      const was = o.lbl, back = () => put(o, { box: { x: was.x, y: was.y, w: was.w, h: was.h }, grow: { x: was.x - 3, y: was.y - 3, w: was.w + 6, h: was.h + 6 }, lbl: was }, was.text);
      unput(o); if (!first(e, full, 0)) { back(); continue; } // e finds no spot even without it
      for (const so of fits(o, was.text, 0)) { if (moves >= moveCap) break; moves++; put(o, so, was.text); if ((s = first(e, full, 0))) return put(e, s, full); unput(o); }
      back(); }
    // a typed view's late label that no strict pass placed: before the relaxed passes' first spot, which may lie on another
    // line (check() names it), the first of their spots clear of every other line routed, of up to 48 a pass (audit 73: a
    // requirement view laid out down put a «satisfy» on another satisfy's last run, which the reroute below cannot move,
    // the label being in front of that line's end)
    let looked = !late || map;
    const clearOf = b => { const r = { x: b.x + 1, y: b.y + 1, w: b.w - 2, h: b.h - 2 }; return !routed.some(o => o !== e && o.pts && segsOf(o.pts).some(([a, q]) => segHitsRect(a, q, r))); };
    const clearSpot = () => { for (const pass of [3, 5]) for (const text of tries) { let k = 0; for (const c of fits(e, text, pass)) { if (++k > 48) break; if (clearOf(c.box)) return c; } } return null; };
    for (const pass of (late ? (map ? LABEL_PASSES.mapLate : LABEL_PASSES.late) : map ? LABEL_PASSES.map : LABEL_PASSES.typed)) for (const text of tries) {
      if (!looked && (pass === 3 || pass === 5)) { looked = true; if ((s = clearSpot())) return put(e, s, full); }
      if ((pass || text !== full) && (s = first(e, text, pass))) return put(e, s, full);
    }
  }
  // moves: the searches placeLabel's moved labels took in this pass (ms.moves), at most LABEL_TRIES, or a test's own bound (LABEL_CAP)
  let stats = {}, moves = 0; const moveCap = free.length > 260 ? 0 : (dg[LABEL_CAP] ?? LABEL_TRIES);
  free.forEach(e => { // every port's stub is reserved before routing starts
    const st = [e.p1[0] + OUT[e.fs][0] * STUB, e.p1[1] + OUT[e.fs][1] * STUB], en = [e.p2[0] + OUT[e.ts][0] * STUB, e.p2[1] + OUT[e.ts][1] * STUB];
    e.stubs = [[e.p1, st], [en, e.p2]];
  });
  const stableEdges = dg['stableCache'] && Array.isArray(dg['stableCache'].edges) ? (() => {
    const m = new Map();
    dg['stableCache'].edges.forEach(be => {
      if (!be || (be.how !== 'grid' && be.how !== 'cross' && be.how !== 'channel') || !Array.isArray(be.pts) || be.pts.length < 2) return;
      const k = (be.id != null ? be.id : '') + '\u0000' + be.from + '>' + be.to;
      m.set(k, be);
    });
    return m;
  })() : null;
  const movedRects = (() => {
    if (!dg['stableCache'] || !Array.isArray(dg['stableCache'].nodes)) return [];
    const oldById = new Map(dg['stableCache'].nodes.map(n => [n.id, n]));
    const out = [];
    nodes.forEach(n => {
      const o = oldById.get(n.id);
      if (!o || Math.abs(o.x - n.x) > 0.5 || Math.abs(o.y - n.y) > 0.5 || Math.abs(o.w - n.w) > 0.5 || Math.abs(o.h - n.h) > 0.5) {
        out.push({ x: n.x - C, y: n.y - C, w: n.w + 2 * C, h: n.h + 2 * C });
        if (o) out.push({ x: o.x - C, y: o.y - C, w: o.w + 2 * C, h: o.h + 2 * C });
      }
    });
    const curIds = new Set(nodes.map(n => n.id));
    dg['stableCache'].nodes.forEach(o => {
      if (!curIds.has(o.id)) out.push({ x: o.x - C, y: o.y - C, w: o.w + 2 * C, h: o.h + 2 * C });
    });
    return out;
  })();
  const canReuseStable = e => {
    if (!stableEdges || e.fixed || nodes.length < 24) return null;
    const k = (e.id != null ? e.id : '') + '\u0000' + e.from + '>' + e.to;
    const be = stableEdges.get(k);
    if (!be || (be.how !== 'grid' && !fastMap) || be.fs !== e.fs || be.ts !== e.ts) return null;
    if (!be.p1 || !be.p2) return null;
    const dx = e.p1[0] - be.p1[0], dy = e.p1[1] - be.p1[1];
    const shifted = Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5;
    if (shifted && !fastMap) return null;
    if (Math.abs((e.p2[0] - be.p2[0]) - dx) > 0.5 || Math.abs((e.p2[1] - be.p2[1]) - dy) > 0.5) return null;
    if ((be.label || '') !== (e.label || '') || (be.step ?? null) !== (e.step ?? null)) return null;
    const pts = shifted ? be.pts.map(p => [p[0] + dx, p[1] + dy]) : be.pts.map(p => [p[0], p[1]]);
    pts[0] = [e.p1[0], e.p1[1]];
    pts[pts.length - 1] = [e.p2[0], e.p2[1]];
    const ss = segsOf(pts);
    for (let i = 0; i < ss.length; i++) {
      const [a, b] = ss[i];
      if (!fastMap) {
        for (let m = 0; m < movedRects.length; m++) if (segHitsRect(a, b, movedRects[m])) return null;
      }
      for (let m = 0; m < nodeRects.length; m++) {
        const r = nodeRects[m];
        if (r.id === e.from || r.id === e.to) continue;
        if (segHitsRect(a, b, { x: r.x - C + 0.5, y: r.y - C + 0.5, w: r.w + 2 * C - 1, h: r.h + 2 * C - 1 })) return null;
      }
      for (let m = 0; m < tagRects.length; m++) if (segHitsRect(a, b, tagRects[m])) return null;
      for (let rIdx = 0; rIdx < routed.length; rIdx++) {
        const rs = segsOf(routed[rIdx].pts);
        for (let j = 0; j < rs.length; j++) if (colinear(a, b, rs[j][0], rs[j][1]) || (be.how === 'grid' && crosses(a, b, rs[j][0], rs[j][1]))) return null;
      }
    }
    return { pts, how: be.how };
  };
  const reusedSet = new Set();
  const runRouting = order => {
    routed.length = 0; reserved.length = 0; placed.length = 0; stats = {}; reusedSet.clear();
    (dg.blocks || []).forEach(b => { reserved.push(b); placed.push(b); });
    families.forEach(f => { const h = headRect(f); reserved.push(h); placed.push(h);
      placed.push(...[{ x: f.x, y: f.y - 3, w: f.w, h: 6 }, { x: f.x, y: f.y + f.h - 3, w: f.w, h: 6 }, { x: f.x - 3, y: f.y, w: 6, h: f.h }, { x: f.x + f.w - 3, y: f.y, w: 6, h: f.h }].map(r => ({ ...r, band: true }))); }); // lane headers and arrows stay clear
    edges.filter(e => e.fixed).forEach(e => { routed.push(e); if (e.under || e[OWN_ROUTE]) { placeLabel(e); stats[e.how] = (stats[e.how] || 0) + 1; return; } if (e.lbl) { placed.push(e.lbl); reserved.push({ x: e.lbl.x - 3, y: e.lbl.y - 3, w: e.lbl.w + 6, h: e.lbl.h + 6 }); } stats.comb = (stats.comb || 0) + 1; });
    order.forEach(e => {
      let how = 'grid'; e.lbl = null;
      const reused = canReuseStable(e);
      if (reused) { e.pts = reused.pts; how = reused.how; reusedSet.add(e); }
      else {
        reusedSet.delete(e);
        e.pts = ((largeGraph || fastMap || dg[SPEC] || dg.quick) ? fastCorridorRoute(e, false) : null) || (largeGraph ? (free.length > 200 ? null : gridRoute(e, false, 180)) : (fastMap || dg[SPEC] || dg.quick) ? gridRoute(e, false, 200) : wide(e, false));
        if (map && nodes.length >= 28 && !largeGraph && !dg[SPEC] && !dg.quick && e.pts) {
          const mDist = Math.abs(e.p1[0] - e.p2[0]) + Math.abs(e.p1[1] - e.p2[1]);
          let rLen = 0; for (let k = 1; k < e.pts.length; k++) rLen += Math.abs(e.pts[k][0] - e.pts[k - 1][0]) + Math.abs(e.pts[k][1] - e.pts[k - 1][1]);
          if (rLen > mDist * 1.7 + 160) e.pts = null;
        }
      }
      if (!e.pts) {
        how = 'cross';
        e.pts = (largeGraph ? (fastCorridorRoute(e, true) || gridRoute(e, true, 170) || gridRoute(e, 2, free.length > 500 ? 240 : 360)) : (fastMap || dg[SPEC] || dg.quick) ? (fastCorridorRoute(e, true) || gridRoute(e, true, 220)) : gridRoute(e, true, 0))
          || (!largeGraph && hasEnclose && enclFamsOf(e).length ? gridRoute(e, true, 0, undefined, false, true) : null);
      }
      if (!e.pts) {
        const ch = (largeGraph || fastMap || dg[SPEC] || dg.quick) ? channelBusRoute(e, BOXES && !NEST) : null;
        if (ch) { how = 'channel'; e.pts = ch; }
        else { how = 'fallback'; e.pts = fallback(e); }
      }
      stats[how] = (stats[how] || 0) + 1; e.how = how;
      routed.push(e); placeLabel(e);
    });
    return (stats.cross || 0) + (stats.channel || 0) + (stats.fallback || 0);
  };
  __ms.place = performance.now() - __ms.t; __ms.t = performance.now();
  let order = [...free].sort((a, b) => (Math.abs(a.p1[0] - a.p2[0]) + Math.abs(a.p1[1] - a.p2[1])) - (Math.abs(b.p1[0] - b.p2[0]) + Math.abs(b.p1[1] - b.p2[1])));
  // lines into one side of a card nest (#49). The router turns a line as late as it can, so the line whose turn must lie
  // nearest the card goes first and each next one takes the track beside it: coming from below, the lowest port first;
  // from above, the highest. Shortest first, the last line found no track left and went round its own column.
  const into = {}; free.forEach(e => (into[e.t.id + '|' + e.ts] ||= []).push(e));
  Object.entries(into).forEach(([k, list]) => { if (list.length < 2) return; const ax = /\|[LR]$/.test(k) ? 1 : 0;
    const nearFirst = e => { const d = e.p1[ax] - e.p2[ax]; return d > 0 ? -e.p2[ax] : d < 0 ? e.p2[ax] - 1e6 : 1e7; };
    const slots = list.map(e => order.indexOf(e)).sort((a, b) => a - b), turns = [...list].sort((a, b) => nearFirst(a) - nearFirst(b));
    slots.forEach((at, i) => { order[at] = turns[i]; }); });
  // (FAR: and lines out of one side of a card the same way, the one whose port lies least far that way first, so its turn takes
  // the track nearest its far end and the next turns before it: laid out down, an actor's line to the use case below it turned
  // over its line to the far one and the two crossed, audit 78)
  if (dg[FAR]) { const outOf = {}; free.forEach(e => (outOf[e.s.id + '|' + e.fs] ||= []).push(e));
    Object.entries(outOf).forEach(([k, list]) => { if (list.length < 2) return; const ax = /\|[LR]$/.test(k) ? 1 : 0;
      const owns = e => !!ax && !dg[FAR_78] && way.has(e), farFirst = (e, own = owns(e)) => { const d = own ? (way.get(e) === 'B' ? 1 : -1) : e.p2[ax] - e.p1[ax]; return d > 0 ? e.p1[ax] : d < 0 ? -e.p1[ax] - 1e6 : 1e7; };
      const slots = list.map(e => order.indexOf(e)).sort((a, b) => a - b), turns = [...list].sort((a, b) => farFirst(a) - farFirst(b));
      if (!farOnly && list.some(owns) && [...list].sort((a, b) => farFirst(a, false) - farFirst(b, false)).some((e, i) => e !== turns[i])) farOnly = true; // FAR's own order where FAR_78's is another
      slots.forEach((at, i) => { order[at] = turns[i]; }); }); }
  // fan-in (issue 111): lines into a card that six or more lines come into go first, in that order, so they take the tracks by
  // the card and the rest go round them (r19's logger has seven; its lines crossed the ones routed before them).
  // ponytail: six fits the bench (five made d24's hub worse); a fan-in card's own layout row is what is left
  // (NEST) not a card whose lines all come from one other, which nest (shortest first, above): taken first, the lines one way
  // between two states took the inner tracks, and those the other way went round them and crossed (audit 39: eight
  // transitions, laid out right)
  // dependency lines (an arranged view's, layout-flow.md section 5.2: dep on the line) go after every flow line, so the flow
  // lines take the straight tracks; a view with none keeps its order
  const depLast = list => list.some(e => e.dep) ? [...list.filter(e => !e.dep), ...list.filter(e => e.dep)] : list;
  const srcs = Object.create(null); if (NEST) free.forEach(e => { (srcs[e.t.id] ||= new Set()).add(e.s.id); });
  const fan = Object.create(null), hot = e => fan[e.t.id] >= FAN_IN && !(NEST && srcs[e.t.id].size < 2); free.forEach(e => { fan[e.t.id] = (fan[e.t.id] || 0) + 1; });
  // an arranged map view's main lines (mainLine, section 6.2) go before every other, so each takes the straight track between
  // its two ports on the main row; the lines routed before them took it, and a main line jogged round an empty cell
  const mainFirst = list => map && list.some(e => e.mainLine) ? [...list.filter(e => e.mainLine), ...list.filter(e => !e.mainLine)] : list;
  order = depLast(mainFirst([...order.filter(hot), ...order.filter(e => !hot(e))]));
  let bad = runRouting(order);
  // rip-up and reroute: an edge that had to cross goes first next time; keep the best attempt (not when the view is laid
  // out again with room for lines: that layout's tries seldom gained anything, and they cost a third of its time; with room for
  // a label it tries, as the layout it may replace did; none with reroute: false)
  // reroute: false still tries once when a line that had to cross runs across its own card's loop (audit 27: laid out right, a
  // two-way pair's line out of a card with a loop climbed through the loop; routed first, it keeps clear of it)
  const acrossLoop = () => { const L = edges.filter(e => e[OWN_ROUTE] === 'loop' && e.pts);
    return L.length > 0 && order.some(e => e.how !== 'grid' && L.some(l => (l.s === e.s || l.s === e.t) && segsOf(e.pts || []).some(([p, q]) => segsOf(l.pts).some(([r, s]) => crosses(p, q, r, s))))); };
  for (let tries = 0; bad && !dg.quick && !(largeGraph && free.length > 200) && !(fastMap && dg['stableCache'] && reusedSet.size >= free.length * 0.5) && (dg.reroute !== false || !tries && acrossLoop()) && (!last || room.lx) && tries < (dg[SPEC] || fastMap ? 1 : 4); tries++) {
    const stuck = order.filter(e => e.how !== 'grid');
    const next = depLast([...stuck, ...order.filter(e => e.how === 'grid')]);
    const snap = order.map(e => [e, e.pts, e.lbl, e.how]), snapStats = stats, snapR = [routed.slice(), reserved.slice(), placed.slice()];
    const b2 = runRouting(next);
    if (b2 < bad) { bad = b2; order = next; }
    else { snap.forEach(([e, p, l, hw]) => { e.pts = p; e.lbl = l; e.how = hw; }); stats = snapStats; routed.splice(0, routed.length, ...snapR[0]); reserved.splice(0, reserved.length, ...snapR[1]); placed.splice(0, placed.length, ...snapR[2]); break; }
  }
  __ms.route = performance.now() - __ms.t; __ms.t = performance.now(); __ms.rounds = 0; __ms.reroutes = 0; __ms.sides = 0; // sides: the side swap's routings
  // Lines left with no route get room (#40). Each one's route around the cards (the last resort's, below) shows where it
  // would run along another line: that column (row) gap widens by two lanes for it, and the view is laid out again.
  if (!last && !largeGraph && !dg[SPEC] && !dg.quick && !(fastMap && dg['stableCache'] && reusedSet.size > 0) && map && !dg.abs && free.some(e => e.how === 'fallback')) {
    const need = { x: {}, y: {} }, cs = Object.keys(colX).map(Number), rs = nodes.map(n => n.row), r0 = Math.floor(Math.min(...rs)), r1 = Math.ceil(Math.max(...rs));
    const gapAt = (v, vertical) => { if (vertical) return cs.find(c => colX[c] + (colW[c] || NW) < v && v < colX[c + 1]);
      for (let r = r0; r < r1; r++) if (rowY(r) + NH < v && v < rowY(r + 1)) return r; };
    free.filter(e => e.how === 'fallback').forEach(e => { routed.splice(routed.indexOf(e), 1); const p = wide(e, 2), mine = { x: new Set(), y: new Set() };
      segsOf(p || []).forEach(([a, b]) => { if (!routed.some(o => segsOf(o.pts).some(([c, d]) => colinear(a, b, c, d)))) return;
        const v = a[0] === b[0], g = gapAt(v ? a[0] : a[1], v); if (g != null) mine[v ? 'x' : 'y'].add(g); });
      for (const k of ['x', 'y']) mine[k].forEach(g => { need[k][g] = (need[k][g] || 0) + 2 * SEP; }); });
    if (Object.keys(need.x).length + Object.keys(need.y).length) {
      for (const k of ['x', 'y']) Object.entries((room || {})[k] || {}).forEach(([g, v]) => { need[k][g] = (need[k][g] || 0) + v; });
      return { room: need, ms: { probe: performance.now() - t0 } };
    }
  }
  // port repair: two routes that cross next to a shared node side swap ports, keep it if issues drop. On a map a detour
  // counts, as the layout check counts it: a swap that took u21's Web shop's two lines round the map to save one crossing
  // was kept (unfolding Catalog)
  // a typed view's line on another, or along a box's border, counts as more than a crossing: a swap that saves a crossing so is
  // no gain (audit 38: laid out down, two transitions between one pair swapped ports, and one ran down another's track)
  const issueCount = only => routeAudit({ edges }, '', only).reduce((k, s) => k + (!NEST || / cross$/.test(s) ? 1 : (used = true, 3)), 0) + (map ? (only ? [...only] : edges).filter(e => detour(e.pts)).length : 0);
  const endAt = (e, n, side) => (e.s === n && e.fs === side) ? 'p1' : (e.t === n && e.ts === side) ? 'p2' : null;
  let issues = free.length > 220 || dg[SPEC] ? 0 : issueCount();
  // a swap re-routes only the two swapped edges (ripped up, then routed after every other route), not the whole
  // graph; a round goes on after an improvement; and repair spends at most 2 routings per free edge, so its cost
  // grows with the graph instead of with crossings x edges x routing (it stalled on 26 nodes / 44 edges)
  const restub = e => { e.stubs = [[e.p1, [e.p1[0] + OUT[e.fs][0] * STUB, e.p1[1] + OUT[e.fs][1] * STUB]], [[e.p2[0] + OUT[e.ts][0] * STUB, e.p2[1] + OUT[e.ts][1] * STUB], e.p2]]; };
  const ripUp = e => { const i = routed.indexOf(e); if (i >= 0) routed.splice(i, 1); const L = e.lbl; if (!L) return;
    const same = m => r => r.x === L.x - m && r.y === L.y - m && r.w === L.w + 2 * m && r.h === L.h + 2 * m;
    const p = placed.findIndex(same(0)); if (p >= 0) placed.splice(p, 1); const q = reserved.findIndex(same(3)); if (q >= 0) reserved.splice(q, 1); };
  // a swapped edge tries a clean route near its ends, then one that may cross (near its ends, then anywhere); it
  // skips the clean whole-grid search, which mostly fails here and visits every cell when it does
  const routeOne = (e, spare) => { let how = 'grid'; e.lbl = null; e.pts = (!spare && (largeGraph || fastMap || dg[SPEC] || dg.quick) && fastCorridorRoute(e, false)) || gridRoute(e, false, largeGraph || fastMap || dg[SPEC] || (map && nodes.length >= 28) ? 220 : 320, spare);
    if (!e.pts) { how = 'cross'; e.pts = largeGraph || fastMap || dg[SPEC] ? (gridRoute(e, true, 220, spare)) : (map && nodes.length >= 28 && nodes.length <= 42) ? (gridRoute(e, true, 260, spare) || gridRoute(e, 2, 260, spare)) : wide(e, true, spare); }
    if (!e.pts) { const ch = (largeGraph || fastMap || dg[SPEC] || dg.quick) ? channelBusRoute(e, BOXES && !NEST) : null; if (ch) { how = 'channel'; e.pts = ch; } else { how = 'fallback'; e.pts = fallback(e); } }
    e.how = how; routed.push(e); placeLabel(e); return true; };
  let budget = free.length > 220 ? 0 : largeGraph ? Math.min(10, free.length) : dg[SPEC] ? 0 : fastMap ? Math.min(6, free.length) : (dg['stableCache'] && nodes.length >= 24 && free.length >= 30 ? Math.min(10, free.length) : map && nodes.length >= 28 ? Math.min(20, free.length) : 2 * free.length), swapped = false, rrSwap = false, sideKept = false, endsKept = false;
  // a route moved onto its end's new port: its last run follows it
  // (a route of two points or fewer has no last run to move: a card 1e-300 px high left one of one point, and P[j] threw, audit 77)
  const moved = (e, k, P) => { if (P.length <= 2) return false; const [i, j] = k === 'p1' ? [0, 1] : [P.length - 1, P.length - 2], v = P[i][1] === P[j][1];
    return P.length > 2 && simplify(P.map((p, x) => x === i ? e[k] : x === j ? (v ? [p[0], e[k][1]] : [e[k][0], p[1]]) : p)); };
  const segsE = e => e.pts.slice(0, -1).map((p, i) => [p, e.pts[i + 1]]), xing = (a, b) => segsE(a).some(([p, q]) => segsE(b).some(([r, s]) => crosses(p, q, r, s)));
  // with repair off (S19), two lines between the same two cards that cross (a request and its reply, laid out right) swap their
  // ports at both cards, else at one: their tie in the port order on a side is the model's edge order, which need not match where
  // each turns. Kept when the issues drop; the pairs are found by card pair, so it costs little more than the lines it looks at.
  // A typed view's only: a map's repair:false is its author's, no repair at all
  // the pair's routes moved onto each other's ports are kept only with no more lines along a box's border or across its title
  // (issueCount sees no box): else the two are routed again, the grid keeping off borders (audit 61: laid out right, a call each
  // way between two services beside an account group, one moved route ran 4 px under the group's border)
  const rims = (...l) => families.length ? routeAudit({ edges: l, families, byId }, '').filter(s => / runs along the border | header crossed by /.test(s)).length : 0;
  // ponytail: the swap's routings, two a pair tried, at most eight a free line (audit 70: unbounded, the pairs of 160 lines among
  // five tables were routed again some 20,000 times, 17 s; the most a test, example or bench model spends is 8, of c4-stress's 560)
  let swapBudget = 8 * free.length;
  if (issues && dg.typed && dg.repair === false && !dg.noSwap) { const by = new Map(); free.forEach(e => { if (e.fixed || e.s === e.t || e.fromPort != null || e.toPort != null || e.inner) return; /* a port's end stays on its port */ const k = [e.s.id, e.t.id].sort().join('\n'); by.set(k, [...(by.get(k) || []), e]); });
    by.forEach(l => l.forEach((a, i) => l.slice(i + 1).forEach(b => {
      if (!xing(a, b) || swapBudget <= 0) return;
      const ks = [a.s, a.t].flatMap(n => ['L', 'R', 'T', 'B'].map(side => [endAt(a, n, side), endAt(b, n, side)]).filter(([x, y]) => x && y));
      if (!ks.length || ks.length > 2) return; // at one card only where they share a side at only one (a decision's, a connector's one port a side, audit 77)
      const snap = [a, b].map(e => [e, e.pts, e.lbl, e.how, e.p1, e.p2]), snapR = [routed.slice(), reserved.slice(), placed.slice()], ab = new Set([a, b]), was = issueCount(ab), b0 = rims(a, b);
      const undo = () => { snap.forEach(([e, p, lb, hw, p1, p2]) => { Object.assign(e, { pts: p, lbl: lb, how: hw, p1, p2 }); restub(e); });
        routed.splice(0, routed.length, ...snapR[0]); reserved.splice(0, reserved.length, ...snapR[1]); placed.splice(0, placed.length, ...snapR[2]); };
      for (const sw of ks.length === 2 ? [ks, [ks[0]], [ks[1]]] : [ks]) {
        ripUp(a); ripUp(b);
        let ma = a.pts, mb = b.pts; sw.forEach(([ka, kb]) => { [a[ka], b[kb]] = [b[kb], a[ka]]; ma = ma && moved(a, ka, ma); mb = mb && moved(b, kb, mb); }); restub(a); restub(b);
        let now = Infinity;
        if (ma && mb) { a.pts = ma; b.pts = mb; a.lbl = b.lbl = null; routed.push(a, b); placeLabel(a); placeLabel(b); now = issues - was + issueCount(ab); if (now >= issues || rims(a, b) > b0) { ripUp(a); ripUp(b); now = Infinity; } }
        if (now >= issues) { swapBudget -= 2; routeOne(a); routeOne(b); now = issues - was + issueCount(ab); }
        if (now < issues) { issues = now; swapped = rrSwap = true; return; }
        undo();
      }
    })));
    // two lines that cross and leave or enter one side of a card side by side (between other cards: a do-while's back line from a
    // decision, laid out down, left its top left of the line in and turned right over it, audit 70) swap their ports there, each
    // route's last run moved onto the other's port, else both routed again; kept when the issues drop and none but crossings rise
    // (its routings are charged to the swap's budget, so a view of many crossing lines cannot route them pair by pair unbounded)
    // ponytail: and at most 96 of them a layout (audit 81: eight a line, a decision's 200 labelled exits, none of whose swaps was
    // kept, were routed again some 1,600 times, four times the layout's time without the pass and 17x a quarter's on CI; the most
    // a test, example or bench model's kept swaps spend is 64, the atlas's activity overview laid out down), and none in a view of
    // over 120 lines: a swap kept there has the view laid out once more without it (layoutTyped), twice the time (a decision's 200
    // exits kept one, and check() took the view without it). The most lines a view that keeps one has is 70, tests/flowchart-stress.json's
    const sideFloor = Math.max(0, swapBudget - 96), side0 = swapBudget;
    if (issues && dg.sideSwap && free.length <= 120) free.forEach((a, i) => free.slice(i + 1).forEach(b => { if (swapBudget <= sideFloor || !a.pts || !b.pts || !xing(a, b) || [a, b].some(e => e.fixed || e.s === e.t || e.fromPort != null || e.toPort != null || e.inner)) return;
      const ks = [...new Set([a.s, a.t])].flatMap(n => ['L', 'R', 'T', 'B'].map(side => [endAt(a, n, side), endAt(b, n, side)]).filter(([x, y]) => x && y));
      if (ks.length !== 1) return; const [[ka, kb]] = ks, ab = new Set([a, b]), was = issueCount(ab), b0 = rims(a, b), other = () => routeAudit({ edges }, '', ab).filter(x => !/ cross$/.test(x)).length, o0 = other();
      const snap = [a, b].map(e => [e, e.pts, e.lbl, e.how, e.p1, e.p2]), snapR = [routed.slice(), reserved.slice(), placed.slice()];
      ripUp(a); ripUp(b); [a[ka], b[kb]] = [b[kb], a[ka]]; const ma = moved(a, ka, a.pts), mb = moved(b, kb, b.pts); restub(a); restub(b);
      const keep = () => { const now = issues - was + issueCount(ab); if (now < issues && rims(a, b) <= b0 && other() <= o0) { issues = now; swapped = rrSwap = sideKept = true; return true; } ripUp(a); ripUp(b); return false; };
      if (ma && mb) { a.pts = ma; b.pts = mb; a.lbl = b.lbl = null; routed.push(a, b); placeLabel(a); placeLabel(b); if (keep()) return; }
      swapBudget -= 2; routeOne(a, b); routeOne(b); if (keep()) return;
      snap.forEach(([e, p, lb, hw, p1, p2]) => { Object.assign(e, { pts: p, lbl: lb, how: hw, p1, p2 }); restub(e); });
      routed.splice(0, routed.length, ...snapR[0]); reserved.splice(0, reserved.length, ...snapR[1]); placed.splice(0, placed.length, ...snapR[2]); }));
    __ms.sides = side0 - swapBudget;
  }
  const incByNode = new Map();
  free.forEach(e => {
    let a = incByNode.get(e.s); if (!a) incByNode.set(e.s, a = []); a.push(e);
    let b = incByNode.get(e.t); if (!b) incByNode.set(e.t, b = []); b.push(e);
  });
  if (map && nodes.length >= 28 && nodes.length <= 42 && !dg.typed && free.length >= 42) overrideMaxExp = 8000;
  for (let round = 0; issues && dg.repair !== false && round < (largeGraph ? 1 : dg[SPEC] ? 1 : 8) && budget > 0; round++) {
    let fixed = false; __ms.rounds++;
    const pairs = [], eBoxes = edges.map(e => runsOf(e.pts));
    for (let i = 0; i < edges.length; i++) {
      const a = edges[i], ba = eBoxes[i];
      for (let j = i + 1; j < edges.length; j++) {
        const bb = eBoxes[j];
        if (ba.x1 <= bb.x0 || bb.x1 <= ba.x0 || ba.y1 <= bb.y0 || bb.y1 <= ba.y0) continue;
        if (xing(a, edges[j])) pairs.push([a, edges[j]]);
      }
    }
    const at = new Map(edges.map((e, i) => [e, i]));
    const cand = function* () { const seen = new Set(), add = (a, b) => { const k = at.get(a) + '|' + at.get(b); if (seen.has(k)) return false; seen.add(k); return !a.fixed && !b.fixed && !(reusedSet.has(a) && reusedSet.has(b)); };
      for (const [a, b] of pairs) if (add(a, b)) yield [a, b];
      if (free.length > 40) {
        for (const [a, b] of pairs) {
          const nearA = incByNode.get(a.s) || [], nearA2 = incByNode.get(a.t) || [];
          for (const o of nearA) if (o !== a && o !== b && add(a, o)) yield [a, o];
          for (const o of nearA2) if (o !== a && o !== b && add(a, o)) yield [a, o];
          const nearB = incByNode.get(b.s) || [], nearB2 = incByNode.get(b.t) || [];
          for (const o of nearB) if (o !== a && o !== b && add(b, o)) yield [b, o];
          for (const o of nearB2) if (o !== a && o !== b && add(b, o)) yield [b, o];
        }
      } else {
        for (const [a, b] of pairs) for (const o of free) if (o !== a && o !== b) { if (add(a, o)) yield [a, o]; if (add(b, o)) yield [b, o]; }
      } };
    outer3: for (const [a, b] of cand()) { if (budget <= 0) break; // as the budget's check below would, for every pair after
      for (const n of [a.s, a.t]) for (const side of ['L', 'R', 'T', 'B']) {
        const ka = endAt(a, n, side), kb = endAt(b, n, side); if (!ka || !kb) continue;
        if (budget <= 0) break outer3;
        const pa = a[ka], pb = b[kb]; a[ka] = pb; b[kb] = pa; restub(a); restub(b);
        const snap = [a, b].map(e => [e, e.pts, e.lbl, e.how]), snapR = [routed.slice(), reserved.slice(), placed.slice()];
        const ab = new Set([a, b]), was = issueCount(ab); // issues away from a and b cannot change
        budget -= 2; __ms.reroutes++;
        if (!was) { a[ka] = pa; b[kb] = pb; restub(a); restub(b); continue; } // nothing to gain: the count can only drop by their own issues
        ripUp(a); ripUp(b);
        // first the routes they have, each moved onto the other's port: two lines that cross where they leave one side no longer
        // cross (r15's web: its line to kit turned down past the line to api-client, and routed again they crossed again)
        const ma = moved(a, ka, a.pts), mb = moved(b, kb, b.pts); let now = Infinity;
        if (ma && mb) { a.pts = ma; b.pts = mb; a.lbl = b.lbl = null; routed.push(a, b); placeLabel(a); placeLabel(b); now = issues - was + issueCount(ab); if (now >= issues) { ripUp(a); ripUp(b); } }
        if (now >= issues) now = routeOne(a, b) && routeOne(b) ? issues - was + issueCount(ab) : Infinity;
        if (now < issues) { issues = now; fixed = swapped = true; if (!issues) break outer3; continue outer3; }
        a[ka] = pa; b[kb] = pb; restub(a); restub(b);
        snap.forEach(([e, p, l, hw]) => { e.pts = p; e.lbl = l; e.how = hw; });
        routed.splice(0, routed.length, ...snapR[0]); reserved.splice(0, reserved.length, ...snapR[1]); placed.splice(0, placed.length, ...snapR[2]);
      }
    }
    if (!fixed) break;
  }
  if (map && nodes.length >= 28 && nodes.length <= 42 && !dg.typed && free.length >= 42) overrideMaxExp = null;
  // Crossing-aware rip-up & reroute pass for medium/dense maps (e.g. m50, b69)
  if (map && !largeGraph && !dg[SPEC] && !dg.quick && dg.repair !== false && nodes.length >= 40) {
    const eSegs = e => segsOf(e.pts);
    const segCrossCnt = e => {
      let c = 0; const ea = runsOf(e.pts), sa = eSegs(e);
      for (let i = 0; i < edges.length; i++) {
        const o = edges[i]; if (o === e || !o.pts) continue;
        const ob = runsOf(o.pts);
        if (ea.x1 <= ob.x0 || ob.x1 <= ea.x0 || ea.y1 <= ob.y0 || ob.y1 <= ea.y0) continue;
        const sb = eSegs(o);
        for (let ia = 0; ia < sa.length; ia++) for (let ib = 0; ib < sb.length; ib++) if (crosses(sa[ia][0], sa[ia][1], sb[ib][0], sb[ib][1])) c++;
      }
      return c;
    };
    const isClean = e => !through(e.pts, e) && !routeAudit({ edges }, '', new Set([e])).some(s => / share a line$| runs through /.test(s));
    const portOnAlt = (n, o, side, e) => {
      const lr = side === 'L' || side === 'R';
      const taken = edges.filter(x => x !== e && x.pts).flatMap(x => [[x.s, x.fs, x.p1], [x.t, x.ts, x.p2]]).filter(([m, sd]) => m === n && sd === side).map(([, , q]) => q[lr ? 1 : 0]);
      const mid = lr ? n.y + n.h / 2 : n.x + n.w / 2, len = lr ? n.h : n.w, to = lr ? o.y + o.h / 2 : o.x + o.w / 2;
      const v = [0, -1, 1, -2, 2, -3, 3].map(j => mid + j * PORT).filter(x => Math.abs(x - mid) <= len * .42 && taken.every(t => Math.abs(t - x) >= PORT)).sort((a, b) => Math.abs(a - to) - Math.abs(b - to))[0];
      return v == null ? null : lr ? [side === 'L' ? n.x : n.x + n.w, v] : [v, side === 'T' ? n.y : n.y + n.h];
    };
    let minNodeY = Infinity, maxNodeY = -Infinity;
    for (const nd of nodes) { if (nd.y < minNodeY) minNodeY = nd.y; if (nd.y + nd.h > maxNodeY) maxNodeY = nd.y + nd.h; }
    let topLane = 0, botLane = 0;
    overrideMaxExp = 4000;
    for (let pass = 0; pass < 2; pass++) {
      let improved = false;
      const scored = free.filter(e => !e.fixed && !reusedSet.has(e) && e.pts).map(e => [e, segCrossCnt(e)]).filter(([, c]) => c >= 1).sort((a, b) => b[1] - a[1]);
      for (const [e, c0] of scored.slice(0, 32)) {
        const wasPts = e.pts, wasLbl = e.lbl, wasHow = e.how;
        const wasP1 = e.p1, wasP2 = e.p2, wasFs = e.fs, wasTs = e.ts, wasStubs = e.stubs;
        const snapR = [routed.slice(), reserved.slice(), placed.slice()];
        const wasClean = isClean(e);
        let bestC = c0, bestState = null;
        const tryRoute = (p1, fs, p2, ts, directPts = null) => {
          ripUp(e); e.p1 = p1; e.fs = fs; e.p2 = p2; e.ts = ts; restub(e); e.lbl = null;
          let P = directPts;
          if (!P) {
            const win0 = Math.max(320, Math.min(560, Math.max(Math.abs(p1[0] - p2[0]), Math.abs(p1[1] - p2[1])) + 100));
            const p0 = gridRoute(e, false, win0);
            if (p0) {
              const mDist = Math.abs(p1[0] - p2[0]) + Math.abs(p1[1] - p2[1]);
              let rLen = 0; for (let k = 1; k < p0.length; k++) rLen += Math.abs(p0[k][0] - p0[k - 1][0]) + Math.abs(p0[k][1] - p0[k - 1][1]);
              if (rLen <= mDist * 1.8 + 180) P = p0;
            }
            if (!P) {
              const win1 = Math.max(360, Math.min(640, Math.max(Math.abs(p1[0] - p2[0]), Math.abs(p1[1] - p2[1])) + 140));
              P = gridRoute(e, true, win1) || (!wasClean ? gridRoute(e, 2, win1) : null);
            }
          }
          if (P && !through(P, e)) {
            e.pts = P; e.how = 'grid'; routed.push(e); placeLabel(e);
            const cleanNow = isClean(e);
            if (cleanNow || !wasClean) {
              const c1 = segCrossCnt(e);
              if ((cleanNow && !wasClean) || (cleanNow === wasClean && c1 < bestC)) {
                bestC = c1; bestState = { pts: P, lbl: e.lbl, how: e.how, p1, fs, p2, ts, stubs: e.stubs };
              }
            }
          }
          ripUp(e);
          e.p1 = wasP1; e.fs = wasFs; e.p2 = wasP2; e.ts = wasTs; e.stubs = wasStubs;
          e.pts = wasPts; e.lbl = wasLbl; e.how = wasHow;
          routed.splice(0, routed.length, ...snapR[0]); reserved.splice(0, reserved.length, ...snapR[1]); placed.splice(0, placed.length, ...snapR[2]);
        };
        tryRoute(wasP1, wasFs, wasP2, wasTs);
        if (bestC >= 2 && e.s !== e.t && !EDGE_SIDE[e.fromSide] && !EDGE_SIDE[e.toSide]) {
          const dy = (e.t.y + e.t.h / 2) - (e.s.y + e.s.h / 2);
          const dx = (e.t.x + e.t.w / 2) - (e.s.x + e.s.w / 2);
          if (Math.abs(dy) > 40) {
            const altFs = dy > 0 ? 'B' : 'T', altTs = dy > 0 ? 'T' : 'B';
            if (altFs !== wasFs) { const q1 = portOnAlt(e.s, e.t, altFs, e); if (q1) tryRoute(q1, altFs, wasP2, wasTs); }
            if (bestC >= 2 && altTs !== wasTs) { const q2 = portOnAlt(e.t, e.s, altTs, e); if (q2) tryRoute(wasP1, wasFs, q2, altTs); }
            if (bestC >= 2 && altFs !== wasFs && altTs !== wasTs) {
              const q1 = portOnAlt(e.s, e.t, altFs, e), q2 = portOnAlt(e.t, e.s, altTs, e);
              if (q1 && q2) tryRoute(q1, altFs, q2, altTs);
            }
          } else {
            for (const side of ['T', 'B']) {
              if (bestC < 2) break;
              const q1 = side === wasFs ? wasP1 : portOnAlt(e.s, e.t, side, e);
              const q2 = side === wasTs ? wasP2 : portOnAlt(e.t, e.s, side, e);
              if (q1 && q2) tryRoute(q1, side, q2, side);
            }
          }
          if (bestC >= 2 && dx >= 0) {
            const q1 = wasFs !== 'R' ? portOnAlt(e.s, e.t, 'R', e) : null;
            const q2 = wasTs !== 'L' ? portOnAlt(e.t, e.s, 'L', e) : null;
            if (q1) tryRoute(q1, 'R', wasP2, wasTs);
            if (bestC >= 2 && q2) tryRoute(wasP1, wasFs, q2, 'L');
            if (bestC >= 2 && q1 && q2) tryRoute(q1, 'R', q2, 'L');
          }
          if (bestC >= 2 && dx < 0) {
            const q1 = wasFs !== 'L' ? portOnAlt(e.s, e.t, 'L', e) : null;
            const q2 = wasTs !== 'R' ? portOnAlt(e.t, e.s, 'R', e) : null;
            if (q1) tryRoute(q1, 'L', wasP2, wasTs);
            if (bestC >= 2 && q2) tryRoute(wasP1, wasFs, q2, 'R');
            if (bestC >= 2 && q1 && q2) tryRoute(q1, 'L', q2, 'R');
          }
          // Gutter-assisted outer top/bottom perimeter tracks for high-crossing long edges
          if (c0 >= 3 && bestC >= 2) {
            for (const [isTop, trackY] of [[true, minNodeY - 24 - topLane * 14], [false, maxNodeY + 24 + botLane * 14]]) {
              if (bestC < 2) break;
              const side = isTop ? 'T' : 'B';
              const q1T = portOnAlt(e.s, e.t, side, e), q2T = portOnAlt(e.t, e.s, side, e);
              if (q1T && q2T) {
                const candP = simplify([q1T, [q1T[0], trackY], [q2T[0], trackY], q2T]);
                tryRoute(q1T, side, q2T, side, candP);
                if (bestState && bestState.pts === candP) { if (isTop) topLane++; else botLane++; }
              }
              if (bestC < 2) break;
              const q1R = portOnAlt(e.s, e.t, 'R', e), q2L = portOnAlt(e.t, e.s, 'L', e);
              if (q1R && q2L) {
                const gx1 = e.s.x + e.s.w + 18 + (isTop ? topLane : botLane) * 8;
                const gx2 = e.t.x - 18 - (isTop ? topLane : botLane) * 8;
                const candG = simplify([q1R, [gx1, q1R[1]], [gx1, trackY], [gx2, trackY], [gx2, q2L[1]], q2L]);
                tryRoute(q1R, 'R', q2L, 'L', candG);
                if (bestState && bestState.pts === candG) { if (isTop) topLane++; else botLane++; }
              }
            }
          }
        }
        if (bestState) {
          ripUp(e);
          e.p1 = bestState.p1; e.fs = bestState.fs; e.p2 = bestState.p2; e.ts = bestState.ts; e.stubs = bestState.stubs;
          e.pts = bestState.pts; e.how = bestState.how; e.lbl = null; routed.push(e); placeLabel(e);
          improved = true;
        }
      }
      if (!improved) break;
    }
    // Untangle remaining same-endpoint port crossings by swapping pairs of ports on shared side
    for (let sPass = 0; sPass < 1; sPass++) {
      let swAny = false;
      for (let i = 0; i < free.length; i++) {
        const a = free[i]; if (!a.pts || a.fixed || reusedSet.has(a)) continue;
        const ba = runsOf(a.pts);
        for (let j = i + 1; j < free.length; j++) {
          const b = free[j]; if (!b.pts || b.fixed || reusedSet.has(b)) continue;
          const bb = runsOf(b.pts);
          if (ba.x1 <= bb.x0 || bb.x1 <= ba.x0 || ba.y1 <= bb.y0 || bb.y1 <= ba.y0) continue;
          if (!xing(a, b)) continue;
          let swappedPair = false;
          for (const n of [a.s, a.t]) {
            if (swappedPair || (n !== b.s && n !== b.t)) continue;
            for (const side of ['L', 'R', 'T', 'B']) {
              const ka = endAt(a, n, side), kb = endAt(b, n, side);
              if (!ka || !kb) continue;
              const pa = a[ka], pb = b[kb], snapR = [routed.slice(), reserved.slice(), placed.slice()];
              const snap = [a.pts, a.lbl, a.how, a.stubs, b.pts, b.lbl, b.how, b.stubs];
              const cBefore = segCrossCnt(a) + segCrossCnt(b);
              const cleanBefore = isClean(a) && isClean(b);
              ripUp(a); ripUp(b);
              a[ka] = pb; b[kb] = pa; restub(a); restub(b);
              a.lbl = null; b.lbl = null;
              const Pa = gridRoute(a, false, 320) || gridRoute(a, true, 320);
              let Pb = null;
              if (Pa && !through(Pa, a)) {
                a.pts = Pa; routed.push(a);
                Pb = gridRoute(b, false, 320) || gridRoute(b, true, 320);
              }
              if (Pa && Pb && !through(Pb, b)) {
                b.pts = Pb; routed.push(b);
                if (!cleanBefore || (isClean(a) && isClean(b))) {
                  const cAfter = segCrossCnt(a) + segCrossCnt(b);
                  if (cAfter < cBefore) {
                    placeLabel(a); placeLabel(b); swAny = swappedPair = true; break;
                  }
                }
              }
              ripUp(a); ripUp(b);
              a[ka] = pa; b[kb] = pb;
              [a.pts, a.lbl, a.how, a.stubs, b.pts, b.lbl, b.how, b.stubs] = snap;
              routed.splice(0, routed.length, ...snapR[0]); reserved.splice(0, reserved.length, ...snapR[1]); placed.splice(0, placed.length, ...snapR[2]);
            }
          }
        }
      }
      if (!swAny) break;
    }
    overrideMaxExp = null;
    issues = issueCount();
  }
  const past = (n, side, p) => side === 'T' ? p[1] > n.y + .5 : side === 'B' ? p[1] < n.y + n.h - .5 : side === 'L' ? p[0] > n.x + .5 : p[0] < n.x + n.w - .5;
  const roundOwn = (e, P) => [[e.s, e.fs, P[P.length - 1]], [e.t, e.ts, P[0]]].find(([n, side, far]) => n && !n.box && !behind(n, side, far) && P.some(p => behind(n, side, p)))
    || (NEST ? [[e.s, e.fs, P[P.length - 1], P.slice(2, -1)], [e.t, e.ts, P[0], P.slice(1, -2)]].find(([n, side, far, mid]) => n && !n.box && !past(n, side, far) && mid.some(p => past(n, side, p))) : undefined);
  const lenOf = P => segsOf(P).reduce((k, [a, b]) => k + Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]), 0) + BEND * (P.length - 2);
  // (dg.endSides: the object and state machine views, audit 81) a line that still crosses another in a view of up to 30 cards:
  // each of its ends tried on each other side of its card, routed clean, and the move kept when the view's issues drop and it runs
  // along no more box borders (layoutTyped then judges the view by check()). Instances one slot-row high leave a pair's second
  // line no port on the side that faces (laid out right, two links from an order to a customer, one out of its right, the other
  // out of its bottom into the customer's top, crossed; into its bottom they do not); a ring's back line left its last card's top
  // along the row over the ring's other lines, where under them it crosses none; and laid out down, a state machine's loop back
  // into its first state came in under it round its side exit's label, across the exit, where its side takes it clear
  if (issues && dg.typed && dg.endSides && nodes.length <= 30) { let sideBudget = 32;
    const portOn = (n, o, side, e) => { const lr = side === 'L' || side === 'R';
      const taken = edges.filter(x => x !== e && x.pts).flatMap(x => [[x.s, x.fs, x.p1], [x.t, x.ts, x.p2]]).filter(([m, sd]) => m === n && sd === side).map(([, , q]) => q[lr ? 1 : 0]);
      const mid = lr ? n.y + n.h / 2 : n.x + n.w / 2, len = lr ? n.h : n.w, to = lr ? o.y + o.h / 2 : o.x + o.w / 2;
      const v = [0, -1, 1, -2, 2].map(j => mid + j * PORT).filter(x => Math.abs(x - mid) <= len * .42 && taken.every(t => Math.abs(t - x) >= PORT)).sort((a, b) => Math.abs(a - to) - Math.abs(b - to))[0];
      return v == null ? null : lr ? [side === 'L' ? n.x : n.x + n.w, v] : [v, side === 'T' ? n.y : n.y + n.h]; };
    free.filter(e => !e.fixed && !e.inner && e.s !== e.t && e.fromPort == null && e.toPort == null && e.pts && free.some(o => o !== e && o.pts && xing(e, o))).forEach(e => {
      if (sideBudget <= 0 || !free.some(o => o !== e && o.pts && xing(e, o))) return;
      const was = [e.p1, e.p2, e.fs, e.ts, e.pts, e.how, e.lbl], snapR = [routed.slice(), reserved.slice(), placed.slice()], b0 = rims(e); let best = null;
      const tryMove = (p1, fs, p2, ts) => { if (sideBudget-- <= 0) return;
        ripUp(e); e.p1 = p1; e.fs = fs; e.p2 = p2; e.ts = ts; restub(e);
        const P = gridRoute(e, false, 320);
        if (P && !roundOwn(e, P) && !through(P, e)) { e.pts = P; e.how = 'grid'; e.lbl = null; routed.push(e); placeLabel(e); const now = issueCount();
          if (now < issues && rims(e) <= b0 && (!best || now < best.now || (now === best.now && lenOf(P) < lenOf(best.P)))) best = { now, P, p1, fs, p2, ts }; }
        ripUp(e); [e.p1, e.p2, e.fs, e.ts, e.pts, e.how, e.lbl] = was; restub(e);
        routed.splice(0, routed.length, ...snapR[0]); reserved.splice(0, reserved.length, ...snapR[1]); placed.splice(0, placed.length, ...snapR[2]); };
      for (const [k, fk, n, o, given] of [['p1', 'fs', e.s, e.t, e.fromSide], ['p2', 'ts', e.t, e.s, e.toSide]]) { if (n.box || EDGE_SIDE[given]) continue;
        for (const side of ['R', 'L', 'B', 'T'].filter(sd => sd !== e[fk])) { const q = portOn(n, o, side, e); if (!q) continue;
          tryMove(k === 'p1' ? q : was[0], k === 'p1' ? side : was[2], k === 'p2' ? q : was[1], k === 'p2' ? side : was[3]); } }
      if ((!best || best.now > 0) && !e.s.box && !e.t.box && !EDGE_SIDE[e.fromSide] && !EDGE_SIDE[e.toSide]) {
        for (const side of ['T', 'B']) { if ((side === e.fs && side === e.ts) || sideBudget <= 0) continue;
          const q1 = portOn(e.s, e.t, side, e), q2 = portOn(e.t, e.s, side, e); if (q1 && q2) tryMove(q1, side, q2, side); } }
      if (!best) return;
      ripUp(e); e.p1 = best.p1; e.fs = best.fs; e.p2 = best.p2; e.ts = best.ts; restub(e); e.pts = best.P; e.how = 'grid'; e.lbl = null; routed.push(e); placeLabel(e); issues = issueCount(); swapped = endsKept = true; });
  }
  if (swapped) { ['grid', 'cross', 'channel', 'fallback'].forEach(k => { delete stats[k]; }); free.forEach(e => { stats[e.how] = (stats[e.how] || 0) + 1; }); }
  // a line that jogs 16 px or less between sides that face each other runs straight when one of its ends is the only port on its
  // side: that port moves level with the other end, if no issue comes with it. Ports are spread round the middle of a side, so a
  // line from the lower of a card's two ports into a card level with it jogged just before it (clinic's "Books appointments")
  if ((map || dg.typed) && dg.repair !== false) free.forEach(e => {
    const P = e.pts, ax = e.fs === 'L' || e.fs === 'R' ? 1 : 0, d = P[P.length - 1][ax] - P[0][ax];
    if (P.length !== 4 || !d || Math.abs(d) > 16 || OUT[e.fs][1 - ax] !== -OUT[e.ts][1 - ax]) return;
    const lone = (n, side) => !n.box && sides[n.id + '|' + side]?.length === 1, [k, n, side, v] = lone(e.t, e.ts) ? ['p2', e.t, e.ts, P[0][ax]] : lone(e.s, e.fs) ? ['p1', e.s, e.fs, P[3][ax]] : [];
    const sp = n && (ax ? [n.y + n.h * .08, n.y + n.h * .92] : sideSpan(n, side) || [n.x + n.w * .08, n.x + n.w * .92]);
    if (!k || v < sp[0] || v > sp[1]) return;
    const was = e[k], before = issueCount(new Set([e])), snap = [e.pts, e.lbl, e.how], snapR = [routed.slice(), reserved.slice(), placed.slice()];
    ripUp(e); e[k] = ax ? [was[0], v] : [v, was[1]]; restub(e); routeOne(e);
    if (e.pts.length === 2 && issueCount(new Set([e])) <= before) return;
    e[k] = was; restub(e); [e.pts, e.lbl, e.how] = snap;
    routed.splice(0, routed.length, ...snapR[0]); reserved.splice(0, reserved.length, ...snapR[1]); placed.splice(0, placed.length, ...snapR[2]);
  });
  // the last resort for a line still with no route: around the cards, across or along other lines if it must (it was a
  // plain elbow through whatever lay in its way, and a card's mask made the line look like a connection to that card)
  // A typed view's line first tries one of its ends on its card's top or bottom: two cards a gap of two stubs apart, each with
  // ports on the sides that face, leave a line out of one no track that keeps off a line into the other at its level (audit 24:
  // a state machine's X→Done ran along Waiting→Packed in the gap between X and Packed). Kept only when clean
  let tbBudget = 48; // ponytail: grid searches for all of a view's ends moved so, ample for the few lines a view leaves with no route
  const onTB = (e, cross = false) => { if (!dg.typed || e.inner || e.fromPort != null || e.toPort != null || e.s === e.t) return false;
    const was = [e.p1, e.p2, e.fs, e.ts]; let best = null;
    for (const k of ['p1', 'p2']) { const n = k === 'p1' ? e.s : e.t, o = k === 'p1' ? e.t : e.s, fk = k === 'p1' ? 'fs' : 'ts';
      if (n.box || e[fk] === 'T' || e[fk] === 'B') continue;
      for (const side of ['T', 'B']) { const y = side === 'T' ? n.y : n.y + n.h, taken = edges.filter(x => x !== e && x.pts).flatMap(x => [[x.s, x.fs, x.p1], [x.t, x.ts, x.p2]]).filter(([m, sd]) => m === n && sd === side).map(([, , q]) => q[0]);
        const lo = n.x + n.w * .08, hi = n.x + n.w * .92, ox = o.x + o.w / 2, xs = [0, -1, 1, -2, 2].map(j => n.x + n.w / 2 + j * PORT).filter(x => x >= lo && x <= hi && taken.every(t => Math.abs(t - x) >= PORT)).sort((a, b) => Math.abs(a - ox) - Math.abs(b - ox));
        for (const x of xs) { if (tbBudget-- <= 0) break; e[k] = [x, y]; e[fk] = side; restub(e); const P = wide(e, cross);
          if (P && !(cross && heads(P)) && (!best || lenOf(P) < lenOf(best[0]))) best = [P, k, [x, y], side];
          [e.p1, e.p2, e.fs, e.ts] = was; restub(e); } } }
    if (!best) return false;
    const [P, k, q, side] = best; e[k] = q; e[k === 'p1' ? 'fs' : 'ts'] = side; restub(e); e.pts = P; e.how = 'grid'; return true; };
  // (a box's title the line crosses counts as a line it runs on: the last resort's search, kept out of a title only at the cost
  // of a shared line, goes through it, audit 60: laid out down, a third line out of a card's top in a virtual network, between
  // two that took the one track under its title; its end moved to the card's side clears both). headRect: the title as laid
  // out, turned or not, which check() measures on the picture turned back
  const issuesOf = e => { const ps = routeAudit({ edges, families, byId }, '', new Set([e])), hd = dg.typed ? families.filter(f => segsOf(e.pts).some(([a, b]) => segHitsRect(a, b, headRect(f)))).length : 0;
    return [ps.filter(p => / share a line$/.test(p)).length + hd, ps.filter(p => !/ header crossed by /.test(p)).length + hd, ps.filter(p => / lies on edge /.test(p)).length + lateOn(e)]; };
  // a labelled line with no spot for its label yet: 1 when the first spot the late tries find (placeLabel, the labels before it
  // left where they are) lies on another line, or there is none
  const lateOn = e => { if (e.lbl || (!e.label && e.step == null)) return 0; const full = fullOf(e), tries = [full, ...(e.step != null && e.label && !dg.abs ? [String(e.step)] : [])];
    for (const pass of LABEL_PASSES.late) for (const text of tries) { if (!pass && text === full) continue; const s = fits(e, text, pass).next().value; if (!s) continue;
      const r = { x: s.box.x + 1, y: s.box.y + 1, w: s.box.w - 2, h: s.box.h - 2 }; return edges.some(o => o !== e && o.pts && segsOf(o.pts).some(([a, b]) => segHitsRect(a, b, r))) ? 1 : 0; }
    return 1; };
  const heads = P => dg.typed && families.some(f => segsOf(P).some(([a, b]) => segHitsRect(a, b, headRect(f))));
  // (a view of more than 260 lines routes again only a line left with the plain elbow that runs through a card: the benchmark's
  // 1,000 cards drew one of their 1,700 lines through six)
  const lastR = dg.quick ? [] : largeGraph && free.length > 260 ? free.filter(e => e.how === 'fallback' && through(e.pts, e))
    : free.filter(e => e.how === 'fallback' || (e.how === 'channel' && (dg.typed || nodes.length < 28 || nodes.length > 42)));
  // a line the search brought in from the side rather than head on (audit 60's rule) is routed head on too, and that way kept when
  // it has fewer issues: the rule weighs what the grid knows, and a way in from the side can cross more of the lines into that
  // side (bookshop-c4's containers in Linux CI's fonts: the worker's line to the database came in from above, over the API's two)
  // or, no more issues, fewer of them a shared line (audit 62: laid out down, a GCP service's line into one that two lines from
  // another reach, in from the side, ran down the stub track of one of those; head on it crosses it once)
  lastR.forEach(e => { ripUp(e); sidedIn = false; e.pts = wide(e, 2) || ((dg.typed || largeGraph) && through(e.pts, e) && ((largeGraph && gridRoute(e, 2, 0)) || gridRoute(e, 3, 0) || (hasEnclose && enclFamsOf(e).length ? gridRoute(e, 3, 0, undefined, false, true) : null))) || e.pts; const sided = sidedIn; e.lbl = null; routed.push(e); placeLabel(e);
    if (!sided || !dg.typed) return;
    const k0 = issuesOf(e), was = e.pts; ripUp(e); headOn = true; const P = wide(e, 2); headOn = false;
    if (P) { e.pts = P; e.lbl = null; routed.push(e); placeLabel(e); const k1 = issuesOf(e); if (k1[1] < k0[1] || (k1[0] < k0[0] && k1[1] <= k0[1] && k1[2] <= k0[2])) return; ripUp(e); }
    e.pts = was; e.lbl = null; routed.push(e); placeLabel(e); });
  // then each of them whose route runs round one of its own ends (the last resort may: audit 21), that end tried on each other
  // side of its card, kept when the route there runs round neither end and has no more issues (audit 28: er-through2-min laid
  // out down left its source's bottom and went left of it, over it and down its right side, and crossed a line anyway)
  // or (NEST) one that passes the line of its end's side and comes back to it (audit 38: laid out down, a line into a final state
  // ran down past its top, under the self-transition of the state above, and back up into it)
  // (past and roundOwn: defined before the end-sides pass above, which uses roundOwn too)
  if (dg.typed) lastR.forEach(e => { const r = roundOwn(e, e.pts); if (!r || e.inner || e.fromPort != null || e.toPort != null || e.s === e.t) return;
    const k = r[0] === e.s && r[1] === e.fs ? 'p1' : 'p2', fk = k === 'p1' ? 'fs' : 'ts', n = r[0], o = k === 'p1' ? e.t : e.s, k0 = issuesOf(e)[1];
    const was = [e.p1, e.p2, e.fs, e.ts, e.pts, e.how]; let best = null; ripUp(e);
    for (const side of ['R', 'L', 'B', 'T'].filter(sd => sd !== e[fk])) { const lr = side === 'L' || side === 'R';
      const taken = edges.filter(x => x !== e && x.pts).flatMap(x => [[x.s, x.fs, x.p1], [x.t, x.ts, x.p2]]).filter(([m, sd]) => m === n && sd === side).map(([, , q]) => q[lr ? 1 : 0]);
      const mid = lr ? n.y + n.h / 2 : n.x + n.w / 2, len = lr ? n.h : n.w, lo = mid - len * .42, hi = mid + len * .42, to = lr ? o.y + o.h / 2 : o.x + o.w / 2;
      const vs = [0, -1, 1, -2, 2].map(j => mid + j * PORT).filter(v => v >= lo && v <= hi && taken.every(t => Math.abs(t - v) >= PORT)).sort((a, b) => Math.abs(a - to) - Math.abs(b - to));
      for (const v of vs.slice(0, 1)) { if (tbBudget-- <= 0) break;
        e[k] = lr ? [side === 'L' ? n.x : n.x + n.w, v] : [v, side === 'T' ? n.y : n.y + n.h]; e[fk] = side; restub(e);
        const P = wide(e, 2) || gridRoute(e, 3, 0) || (hasEnclose && enclFamsOf(e).length ? gridRoute(e, 3, 0, undefined, false, true) : null);
        if (P && !roundOwn(e, P) && !through(P, e)) { e.pts = P; e.lbl = null; routed.push(e); placeLabel(e); const k1 = issuesOf(e)[1];
          if (k1 <= k0 && (!best || k1 < best[0] || (k1 === best[0] && lenOf(P) < lenOf(best[1])))) best = [k1, P, e[k], side]; ripUp(e); }
        [e.p1, e.p2, e.fs, e.ts] = was; restub(e); } }
    if (best) { e[k] = best[2]; e[fk] = best[3]; restub(e); e.pts = best[1]; e.how = 'grid'; } else { e.pts = was[4]; e.how = was[5]; }
    e.lbl = null; routed.push(e); placeLabel(e); });
  // then each of them that runs along another line, its end moved (onTB), when that leaves it none and no more issues, nor a label
  // more on a line (its own or another's on it) or with no spot (audit 61: laid out down, the second of two lines from one service
  // to another moved out of its side found no spot for its label, which the late tries then put on the first)
  if (dg.typed) lastR.forEach(e => { const k0 = issuesOf(e); if (!k0[0]) return;
    const was = [e.p1, e.p2, e.fs, e.ts, e.pts, e.how]; ripUp(e);
    if (onTB(e) || (heads(e.pts) && onTB(e, 2))) { e.lbl = null; routed.push(e); placeLabel(e); const k1 = issuesOf(e); if (!k1[0] && k1[1] <= k0[1] && k1[2] <= k0[2]) return; ripUp(e); }
    // else the last resort again, round what the lines before it moved: kept when it runs along fewer (a label more on a line is
    // no bar here: c4-stress's generated view laid out down kept a shared line and crossed 3 more lines with it, tests/m2-fixtures)
    [e.p1, e.p2, e.fs, e.ts, e.pts, e.how] = was; restub(e); const P = wide(e, 2);
    if (P) { e.pts = P; e.lbl = null; routed.push(e); placeLabel(e); const k1 = issuesOf(e); if (k1[0] < k0[0] && k1[1] <= k0[1]) return; ripUp(e); e.pts = was[4]; }
    e.lbl = null; routed.push(e); placeLabel(e); });
  // (a typed view with repair off) then each line the grid routed that runs along another, routed again round every other line,
  // kept on the same terms (audit 61: laid out down, a line into the top of a card under its source, its port level with another
  // line's port on the card's other side, ran on that line, routed earlier, for the 6 px where it turned into its end's track)
  // A view whose box pass takes titles only (dg.shutBoxes 'titles', the use case view, audit 74: two actors' associations, one the
  // last resort's, ran on one track up to a use case) tries every line so, and a route that may cross lines after the one that may not
  const TITLES = dg.shutBoxes === 'titles';
  if (dg.typed && dg.repair === false && !NEST && !dg.quick) free.filter(e => (e.how === 'grid' || TITLES) && !e.fixed && e.s !== e.t).forEach(e => { const k0 = issuesOf(e); if (!k0[0] || !routeAudit({ edges }, '', new Set([e])).some(p => / share a line$/.test(p))) return;
    const was = [e.pts, e.lbl]; ripUp(e); e.lbl = null;
    for (const c of TITLES ? [false, true] : [false]) { const P = wide(e, c); if (!P) continue; e.pts = P; routed.push(e); placeLabel(e); const k1 = issuesOf(e); if (k1[0] < k0[0] && k1[1] <= k0[1] && k1[2] <= k0[2]) return; ripUp(e); e.lbl = null; }
    const L = e.lbl = was[1]; e.pts = was[0]; routed.push(e); if (L) { placed.push(L); reserved.push({ x: L.x - 3, y: L.y - 3, w: L.w + 6, h: L.h + 6 }); } });
  // (NEST) then each line that crosses a box's title, runs along a box's border, runs through a box that holds neither of its
  // ends (drawn so it seems to enter the box and leave it, and a region's title, which state.js draws later, may lie on its
  // way) or runs along a line the last resort drew into a box or along a loop (audit 44: laid out right, the last resort's turn
  // ran on a state's self-transition's top run, half a pixel off, where no grid track lay between the loop and the row above): the line routed again with every box that holds neither end
  // shut to it, from its own sides and with each end on each other side of its card, and the best kept by check()'s rule (a
  // title crossed or a border or line run along before crossings, then all issues, then boxes run through). Audit 39: laid out
  // down, a transition from a state over a composite to the state under it, its way in shut by a loop, ran in through the
  // composite's title and out through its bottom; its way into the state's side was clear. (Each title as headRect has it:
  // routeAudit's strip lies along a box's top, and a turned view's title runs down its left)
  // and each box as the type draws it (dg.drawn: state.js stretches a state's regions across it, so a region's title moves to the
  // state's left; audit 44: laid out right, the initial transition ran through a composite whose region's title, drawn there,
  // it crossed, while a route round the composite crossed one line), in the view's own axes
  const drawnAs = (() => { if (!NEST || typeof dg.drawn !== 'function' || !families.length) return null;
    const flip = r => (TB ? { ...r, x: r.y, y: r.x, w: r.h, h: r.w } : r), out = dg.drawn(nodes.map(flip), families.map(flip)) || [];
    const by = new Map(families.map(f => [f.id, f])), m = new Map();
    out.forEach(d => { const f = by.get(d.id), q = d && flip(d); if (f && q && (q.x !== f.x || q.y !== f.y || q.w !== f.w || q.h !== f.h)) m.set(f, { ...f, x: q.x, y: q.y, w: q.w, h: q.h }); }); return m.size ? m : null; })();
  const titles = e => families.filter(f => segsOf(e.pts).some(([a, b]) => segHitsRect(a, b, headRect(f)) || (drawnAs && drawnAs.has(f) && segHitsRect(a, b, headRect(drawnAs.get(f)))))).length;
  const boxIn = e => families.filter(f => !holds(boxEnd[f.id], e.s) && !holds(boxEnd[f.id], e.t) && segsOf(e.pts).some(([a, b]) => segHitsRect(a, b, { x: f.x + 1, y: f.y + 1, w: f.w - 2, h: f.h - 2 }))).length;
  // [issues other than crossings, all, boxes run through] of the lines in `only` (all: the view's, once each); with dg.shutBoxes 2 (the
  // component view, audit 70; the cloud, requirement and C4 views, audit 71),
  // [issues other than crossings, boxes run through, all]: a line through a box and its ports is worse than a crossing; a class
  // view of up to 30 cards [issues other than crossings, all and boxes run through together, boxes run through]: a line through
  // a box weighs as one crossing, as the layout score has it (D17), so one box pass is never traded for two crossings (audit 74). A
  // deployment view's (shutBoxes 1, audit 71) keeps crossings first: taking them drew tests/deployment-stress.json's all, right, two more
  // (dg.shutBoxes 'titles', the use case view, audit 74: only a line over a box's title or along its border or another line is
  // tried, and a line through a subject is no worse for it: an association runs into the subject that holds its use case)
  const boxSaid = only => { const ps = routeAudit({ edges, families, byId }, '', only).filter(p => !/ header crossed by /.test(p)), x = ps.filter(p => / cross$/.test(p)).length;
    const L = only ? [...only] : edges.filter(e => e.pts), b = L.reduce((k, e) => k + titles(e), 0); const v = [ps.length - x + b, ps.length + b, TITLES ? 0 : L.reduce((k, e) => k + boxIn(e), 0)];
    return (dg.shutBoxes === 2 || dg.shutBoxes === 1) ? [v[0], v[2], v[1]] : nodes.length <= 30 && dg.shutBoxes === true ? [v[0], v[1] + v[2], v[2]] : v; };
  const lt3 = (u, w) => u[0] < w[0] || (u[0] === w[0] && (u[1] < w[1] || (u[1] === w[1] && u[2] < w[2])));
  const relabel = (e, L) => { e.lbl = L; routed.push(e); if (L) { placed.push(L); reserved.push({ x: L.x - 3, y: L.y - 3, w: L.w + 6, h: L.h + 6 }); } };
  // (the pass is kept only when the view as a whole is better for it: a line's move can take a track another line wanted)
  // ponytail: a dozen grid searches a layout, and a line that only runs through a box tried in views of up to 30 cards (as
  // bestFlow): the stress file's 50 states laid out in twice the time
  let boxBudget = 12;
  // (BOXES) a typed view that asks for this pass alone (dg.shutBoxes, the class view): a line that runs through a box holding
  // neither of its ends, just under its title, read as one along the box's border (a «use» line past a package it has no end in)
  // A line ending on a port is tried too: that end keeps its side, as one whose side the type gives (audit 70)
  if (BOXES) { const r0 = [], is0 = routeAudit({ edges, families, byId }, '', null, r0), bad = new Set();
    is0.forEach((p, k) => { if (/ along the border of /.test(p)) bad.add(r0[k][0]); else if (/ share a line$/.test(p) && r0[k].some(x => lastR.includes(x) && (x.s.box || x.t.box || r0[k].some(y => y.s === y.t)))) r0[k].forEach(x => bad.add(x)); });
    // (a class view's line through a box is tried at any size, its pass taking no crossing for it past 30 cards: audit 71)
    const todo = free.filter(e => !e.fixed && !e.inner && e.s !== e.t && e.pts && (bad.has(e) || titles(e) || (!TITLES && (nodes.length <= 30 || dg.shutBoxes === true || dg.shutBoxes === 1 || dg.shutBoxes === 2) && boxIn(e))));
    if (nodes.length <= 30 || dg.shutBoxes === 1 || dg.shutBoxes === 2) boxBudget = Math.max(boxBudget, Math.min(200, 8 * todo.length)); // a try for each side of each end (audit 71: seven cloud lines through a group used the dozen up)
    const v0 = todo.length ? boxSaid() : null, snap = todo.length ? edges.map(e => [e, e.p1, e.p2, e.fs, e.ts, e.pts, e.how, e.lbl, e.stubs]) : null, snapR = todo.length ? [routed.slice(), reserved.slice(), placed.slice()] : null, used0 = used;
    // a run over 12 px along inside a box's padding past stage 2's 12 px, of a line (the second round below)
    const inPad = P => padRun(P, families);
    // (ends: a box's ends only, the second round below; else every end but a box's)
    const tryLine = (e, ends, noChan) => { const k0 = boxSaid(new Set([e])), was = [e.p1, e.p2, e.fs, e.ts, e.pts, e.how, e.lbl]; let best = null; ripUp(e);
      for (const [k, fk, n, o, given] of [['p1', 'fs', e.s, e.t, e.fromSide], ['p2', 'ts', e.t, e.s, e.toSide]]) { if (!n.box === !!ends) continue;
        // (an end whose side the type gives, a bar's long side, stays on it)
        for (const side of ['R', 'L', 'B', 'T'].filter(sd => sd === e[fk] ? k === 'p1' : !EDGE_SIDE[given])) { const lr = side === 'L' || side === 'R', same = side === e[fk];
          const taken = [];
          for (let xi = 0; xi < edges.length; xi++) {
            const x = edges[xi]; if (x === e || !x.pts) continue;
            if (x.s === n && x.fs === side) taken.push(x.p1[lr ? 1 : 0]);
            if (x.t === n && x.ts === side) taken.push(x.p2[lr ? 1 : 0]);
          }
          const mid = lr ? n.y + n.h / 2 : n.x + n.w / 2, len = lr ? n.h : n.w, to = lr ? o.y + o.h / 2 : o.x + o.w / 2;
          const v = [0, -1, 1, -2, 2].map(j => mid + j * PORT).filter(x => Math.abs(x - mid) <= len * .42 && taken.every(t => Math.abs(t - x) >= PORT)).sort((a, b) => Math.abs(a - to) - Math.abs(b - to))[0];
          if ((!same && v == null) || boxBudget-- <= 0) continue; // (its own side: the route again, every such box shut)
          if (!same) { e[k] = lr ? [side === 'L' ? n.x : n.x + n.w, v] : [v, side === 'T' ? n.y : n.y + n.h]; e[fk] = side; restub(e); }
          shut = true;
          const tryP = P => {
            if (!P || roundOwn(e, P) || through(P, e) || ((ends || dg.shutBoxes === 1) && inPad(P))) return false;
            e.pts = P; e.lbl = null; routed.push(e); placeLabel(e); const k1 = boxSaid(new Set([e]));
            const ok1 = lt3(k1, k0);
            if (ok1 && (!best || lt3(k1, best[0]) || (!lt3(best[0], k1) && lenOf(P) < lenOf(best[1])))) best = [k1, P, k, fk, e[k], side];
            ripUp(e);
            return ok1;
          };
          const P = gridRoute(e, true, 320) || gridRoute(e, 2, 320);
          if (!tryP(P) && !noChan) tryP(channelBusRoute(e, true));
          shut = false;
          [e.p1, e.p2, e.fs, e.ts] = was; restub(e); } }
      if (best) { e[best[2]] = best[4]; e[best[3]] = best[5]; restub(e); e.pts = best[1]; e.how = 'grid'; if (NEST) used = true; e.lbl = null; routed.push(e); placeLabel(e); }
      else { e.pts = was[4]; e.how = was[5]; relabel(e, was[6]); } };
    todo.forEach(e => tryLine(e));
    // (dg.shutBoxes 2) lines taken out of boxes that now cross more lines than the view crossed before the pass: each line of
    // those crossings is tried once more, on its own budget, kept only where it is better as the pass weighs it, so a box run
    // through is never taken back for a crossing (CI, PR 585: Arial's widths, a Linux runner's, drew bookshop-aws three
    // crossings where two, the database's lines out of the subnets each across another)
    const cx = u => u[2] - u[0];
    if (todo.length && dg.shutBoxes === 2 && cx(boxSaid()) > cx(v0)) { const r1 = [], is1 = routeAudit({ edges, families, byId }, '', null, r1), again = new Set();
      is1.forEach((p, k) => { if (/ cross$/.test(p)) r1[k].forEach(x => again.add(x)); });
      const more = [...again].filter(e => free.includes(e) && !e.fixed && !e.inner && e.s !== e.t && e.pts);
      const bigPort = hasPorts && nodes.length + families.length > 45; boxBudget = Math.min(bigPort ? 24 : 80, 8 * more.length); more.forEach(e => tryLine(e, false, bigPort)); }
    const back = (snap, snapR) => { snap.forEach(([e, p1, p2, fs, ts, pts, how, lbl, stubs]) => Object.assign(e, { p1, p2, fs, ts, pts, how, lbl, stubs }));
      routed.splice(0, routed.length, ...snapR[0]); reserved.splice(0, reserved.length, ...snapR[1]); placed.splice(0, placed.length, ...snapR[2]); };
    if (todo.length && !lt3(boxSaid(), v0)) { back(snap, snapR); used = used0; }
    // then, in a deployment view (dg.shutBoxes 1) of up to 30 cards and boxes, a line still through a box or its title with an
    // end on a box: that end on each side of its box, the route again with every box that holds neither end shut, kept only when
    // the view is better for it as the pass weighs it and has no more crossings, no more titles crossed and no more boxes run
    // through, each counted alone (audit 81: open to every boxed view and judged by their sum, a component view traded one box
    // run for three more crossings). The pass skipped a box's
    // end, so two communication paths from an execution environment and a node box it holds to another node box, laid out down,
    // ran through a third node box, one across its title (audit 80). A route that runs inside a box's padding past stage 2's 12
    // px (a cube box's faces lie there, deployment.js, which the grid does not know) is not taken; on the deployment stress
    // view's 25 cards in 25 boxes, laid out down, the round drew lines inside cube boxes' faces, so a bigger view skips it
    const twos = dg.shutBoxes === 1 && !NEST && !TITLES ? free.filter(e => !e.fixed && !e.inner && e.s !== e.t && e.pts && (e.s.box || e.t.box) && (titles(e) || boxIn(e))) : [];
    if (twos.length) { const v1 = boxSaid(), sum = () => { const ps = routeAudit({ edges, families, byId }, ''), on = edges.filter(e => e.pts); return [ps.filter(p => / cross$/.test(p)).length, on.reduce((k, e) => k + titles(e), 0), on.reduce((k, e) => k + boxIn(e), 0)]; }, n1 = sum();
      const snap2 = edges.map(e => [e, e.p1, e.p2, e.fs, e.ts, e.pts, e.how, e.lbl, e.stubs]), snapR2 = [routed.slice(), reserved.slice(), placed.slice()], used1 = used;
      boxBudget = Math.min(200, 8 * twos.length); twos.forEach(e => tryLine(e, true));
      if (!lt3(boxSaid(), v1) || (nodes.length + families.length <= 30 && sum().some((k, i) => k > n1[i])) || (nodes.length + families.length > 30 && (sum()[1] > n1[1] || sum()[2] > n1[2]))) { back(snap2, snapR2); used = used1; } } }
  if (((dg.fan && map && dg.repair !== false && (families.length || nodes.length >= 40)) || (!map && !NEST && dg.shutBoxes !== 1 && nodes.length >= 30)) && !dg.quick && !dg.abs && !dg[SPEC] && !largeGraph && (!map || last || !free.some(e => e.how === 'fallback'))) {
    const sharePairs = () => { const refs = []; return routeAudit({ edges, families, byId }, '', null, refs).flatMap((s, k) => / share a line$/.test(s) ? [refs[k]] : []); };
    let sp = sharePairs();
    if (sp.length && (map || sp.length <= 4)) {
      forceSharePen = true;
      const done = new Set();
      for (const pair of sp) {
        const s0 = sharePairs().length; if (!s0) break;
        const cands = pair.filter(e => e && !e.fixed && !done.has(e)).sort((a, b) => (b.how !== 'grid') - (a.how !== 'grid'));
        for (const e of cands) {
          done.add(e);
          const snap = [e.pts, e.lbl, e.how], snapR = [routed.slice(), reserved.slice(), placed.slice()];
          const r0 = rims(e), b0 = BOXES ? boxIn(e) : 0;
          ripUp(e); e.lbl = null;
          let accepted = false;
          const tryCand = (hw, P) => {
            if (!P || roundOwn(e, P) || through(P, e, 1)) return false;
            e.pts = P; e.how = hw; routed.push(e); placeLabel(e);
            if (sharePairs().length < s0 && rims(e) <= r0 && (!BOXES || boxIn(e) <= b0)) { swapped = accepted = true; return true; }
            ripUp(e); return false;
          };
          const P0 = e.how === 'fallback' ? null : gridRoute(e, false, 320);
          const tryNudge = () => {
            const orig = snap[0];
            if (!orig || orig.length < 4) return false;
            for (const d of [12, 24, 36, -12]) {
              const p1 = orig.map(q => [q[0], q[1]]);
              const horiz0 = Math.abs(p1[1][1] - p1[0][1]) < 0.5;
              const ax = horiz0 ? 0 : 1, dir = Math.sign(p1[1][ax] - p1[0][ax]);
              if (dir && ((horiz0 && Math.abs(p1[1][1] - p1[2][1]) < 0.5) === false)) {
                p1[1][ax] += dir * d;
                if (p1[2]) p1[2][ax] += dir * d;
                if (tryCand(snap[2], simplify(p1))) return true;
              }
              const p2 = orig.map(q => [q[0], q[1]]);
              const L = p2.length, horizN = Math.abs(p2[L - 1][1] - p2[L - 2][1]) < 0.5;
              const axN = horizN ? 0 : 1, dirN = Math.sign(p2[L - 2][axN] - p2[L - 1][axN]);
              if (dirN && p2.length >= 4) {
                p2[L - 2][axN] += dirN * d;
                if (p2[L - 3]) p2[L - 3][axN] += dirN * d;
                if (tryCand(snap[2], simplify(p2))) return true;
              }
            }
            return false;
          };
          if (!tryCand('grid', P0)) {
            const P1 = gridRoute(e, true, 320) || gridRoute(e, true, 0) || gridRoute(e, 2, 0);
            if (!tryCand('cross', P1) && !tryCand('channel', channelBusRoute(e, BOXES && !NEST)) && !( !map && tryCand('channel', channelBusRoute(e, BOXES && !NEST, true)))) tryNudge();
          }
          if (accepted) break;
          [e.pts, e.lbl, e.how] = snap;
          routed.splice(0, routed.length, ...snapR[0]); reserved.splice(0, reserved.length, ...snapR[1]); placed.splice(0, placed.length, ...snapR[2]);
        }
      }
      forceSharePen = false;
      if (swapped) { ['grid', 'cross', 'channel', 'fallback'].forEach(k => { delete stats[k]; }); free.forEach(e => { stats[e.how] = (stats[e.how] || 0) + 1; }); }
    }
  }
  if (!dg.quick) edges.forEach(e => { const n = through(e.pts, e); if (n) warn(`the line for edge ${edgeRefIds(e).join(' / ') || e.from + '->' + e.to} runs through card "${n.name ?? n.id}", which it does not join: no route found around it`); });
  __ms.repair = performance.now() - __ms.t; delete __ms.t;
  // a label on a box's border, cut to its step or with no spot asks for room where it is: the column gap it sits in widens by
  // the label's width, else the row gap by its height and 14 px; a label in neither, or with no spot, the gap its line's longest
  // run crosses, a column's first. layoutGraph lays the view out again with it, and keeps that layout if it is better
  // a label still with no spot, once every line is routed: a typed view's tries an earlier label moved, a spot beside its line,
  // one over a line but off box borders, then a map's looser ones; a map's (which had those) the two between. Drawn so, it still
  // asks for room below (it was left off with nothing said, audit 6). One left with none, check() names (leaveIssues). A
  // numbered view's comb places its own labels
  // a typed view's label that a line routed after it, or moved later, runs across is taken off first, and placed again so (audit
  // 32: a block definition view laid out down drew a dependency's label on the generalization, which check() names)
  // with a typed view's late tries; where those find no spot off every line, or only its step, it stays where it was
  const STAYS = new Set(); // labels left on a line: the view is laid out again with room for them, as for one with no spot
  const onLine = (e, L) => { const r = { x: L.x + 1, y: L.y + 1, w: L.w - 2, h: L.h - 2 }; return edges.some(o => o !== e && o.pts && segsOf(o.pts).some(([a, b]) => segHitsRect(a, b, r))); };
  if (!map) edges.forEach(e => { const L = e.lbl; if (!L || e.fixed || !onLine(e, L)) return;
    unput(e); placeLabel(e, true);
    if (e.lbl && !(e.lbl.short && !L.short) && !onLine(e, e.lbl)) { LOOSE.add(e); return; }
    if (e.lbl) unput(e); STAYS.add(e);
    placed.push({ x: L.x, y: L.y, w: L.w, h: L.h }); reserved.push({ x: L.x - 3, y: L.y - 3, w: L.w + 6, h: L.h + 6 }); e.lbl = L; });
  if (free.length <= 400) edges.forEach(e => { if ((e.label || e.step != null) && !e.lbl && e.pts && !(map && e.fixed)) { placeLabel(e, true); if (e.lbl) LOOSE.add(e); } });
  // (a typed view with repair off) a label the late tries left on other lines: those lines, up to three, routed again round it
  // (its box is reserved; crossing lines if they must), kept when the view has fewer issues but crossings, no more in all and
  // no label less (audit 62: the use case gallery example with one association added or deleted, a long extend label on the one
  // gap its line crosses, an include and another extend through it). Not in a nested view (a state machine's, NEST or PLAIN:
  // its own passes weigh its labels) nor one whose boxes have more padding than 12 px (a cube's faces lie there, deployment.js,
  // which the grid does not know)
  if (!map && dg.repair === false && !dg.nest && !dg.quick && !families.some(f => f.pad > 12)) { let lb = 4; const said = () => { const ps = routeAudit({ edges, families, byId }, ''); return [ps.filter(p => !/ cross$/.test(p)).length, ps.length]; }, lbls = () => edges.filter(o => o.lbl).length;
    edges.forEach(e => { const L = e.lbl; if (!L || e.fixed || lb <= 0 || !onLine(e, L)) return; const r = { x: L.x + 1, y: L.y + 1, w: L.w - 2, h: L.h - 2 };
      const os = edges.filter(o => o !== e && o.pts && segsOf(o.pts).some(([a, b]) => segHitsRect(a, b, r)));
      if (!os.length || os.length > 3 || os.some(o => o.fixed || o.inner || o.s === o.t || o.fromPort != null || o.toPort != null)) return; lb--;
      const k0 = [said(), lbls()], snap = os.map(o => [o, o.pts, o.lbl, o.how]), snapR = [routed.slice(), reserved.slice(), placed.slice()];
      os.forEach(ripUp); let all = true; os.forEach(o => { o.lbl = null; const P = wide(o, false), Q = P || wide(o, true); if (Q) { o.pts = Q; o.how = P ? 'grid' : 'cross'; } else all = false; routed.push(o); });
      if (all) { os.forEach(o => { placeLabel(o); if (!o.lbl && (o.label || o.step != null)) placeLabel(o, true); }); const k1 = said(); if (k1[0] < k0[0][0] && k1[1] <= k0[0][1] && lbls() >= k0[1]) return; }
      snap.forEach(([o, P, l, hw]) => { o.pts = P; o.lbl = l; o.how = hw; }); routed.splice(0, routed.length, ...snapR[0]); reserved.splice(0, reserved.length, ...snapR[1]); placed.splice(0, placed.length, ...snapR[2]); }); }
  let labelRoom = null;
  const lost = e => !e.lbl || LOOSE.has(e) || STAYS.has(e) && !dg.labelGaps; // a typed view's rows are of mixed height: only such a label widens a row gap, by its row's foot
  // ponytail: a typed view without labelGaps is laid out again for such a label only up to 30 cards (as bestFlow): the layout
  // more doubled the time of a generated view of 50 (requirement-stress, past CI's 1 s); a larger one keeps the looser spot
  // a snake's (layout-flow note, section 14) label that leaves too little of its line, on the turn line or a store's line
  // between two runs' rows, widens the gap it is in too
  const leaves = e => map && e.lbl && snaked(dg) && leaveIssues({ map: true, edges: [e] }, '').some(m => / leaves its line /.test(m));
  const tight = !last && !dg[SPEC] && !dg.quick && !dg.abs ? free.filter(e => (e.label || e.step != null) && (lost(e) && (map || dg.labelGaps || nodes.length <= 30) || (map || dg.labelGaps) && (e.lbl.short || famsAt({ x: e.lbl.x - 10, y: e.lbl.y - 10, w: e.lbl.w + 20, h: e.lbl.h + 20 }).some(f => onBorder(e.lbl, f))) || leaves(e))) : [];
  if (tight.length) {
    const cs = Object.keys(colX).map(Number), rs = nodes.map(n => n.row), r0 = Math.floor(Math.min(...rs)), r1 = Math.ceil(Math.max(...rs)), need = { x: {}, y: {} };
    const rowBot = new Map(); if (!map) nodes.forEach(n => rowBot.set(n.row, Math.max(rowBot.get(n.row) ?? -Infinity, n.y + n.h)));
    const gaps = [...cs.filter(c => colX[c + 1] != null).map(c => ['x', c, colX[c] + (colW[c] || NW), colX[c + 1]]),
      ...Array.from({ length: r1 - r0 }, (_, k) => ['y', r0 + k, map ? rowY(r0 + k) + NH : Math.max(rowY(r0 + k), rowBot.get(r0 + k) ?? -Infinity), rowY(r0 + k + 1)])];
    const beside = {};
    const shortOf = c => { const G = gaps.find(g => g[0] === 'x' && g[1] === c); return G && gapWide ? (gapWide[c] || 0) - (G[3] - G[2]) : 0; }, wider = (c, w) => { const short = shortOf(c); return short > 1 ? Math.min(w, short) : w; };
    tight.forEach(e => { const { w, hgt: h } = sizeOf(e, fullOf(e)), L = !LOOSE.has(e) && e.lbl, c = L && { x: L.x + L.w / 2, y: L.y + L.h / 2 }, gs = map || lost(e) ? gaps : gaps.filter(g => g[0] === 'x');
      let best = c && ['x', 'y'].map(k => gs.find(([gk, g, p, q]) => gk === k && c[k] >= p && c[k] <= q)).find(Boolean), at = c && c.y;
      if (!best) segsOf(e.pts).forEach(([a, b]) => { const k = a[1] === b[1] ? 'x' : 'y', i = k === 'x' ? 0 : 1, lo = Math.min(a[i], b[i]), hi = Math.max(a[i], b[i]);
        gs.forEach(([gk, g, p, q]) => { const run = Math.min(hi, q) - Math.max(lo, p); if (gk === k && run > 0 && (!best || (k === 'x') > (best[0] === 'x') || ((k === 'x') === (best[0] === 'x') && run > best[2]))) { best = [k, g, run]; at = a[1]; } }); });
      if (best && best[0] === 'x' && dg.typed && !dg.turned) (beside[best[1]] ||= []).push([at, w, h]);
      else if (best) need[best[0]][best[1]] = (need[best[0]][best[1]] || 0) + (best[0] === 'x' ? w : h + 14); });
    // a gap between two ranks of a typed view laid out sideways takes the widest of its labels that found no room, not all of
    // them side by side (as gapAfter: each has its own stretch). Labels of lines that run closer together than a label is high
    // (beside: by the line's height in the gap) cannot stack, so those add up, and a gap that gapAfter opened for less than its
    // labels side by side (gapWide) goes back to that first, the gap it had before LABEL_TRACK. Where the labels stack in the
    // gap (down, and between rows) they add up as ever. gapWide is room for the gap's labels side by side, and a label that
    // has its place stands mid-gap, so a label with no room has half of what is left at most and the gap gapWide gives may
    // not hold it (a data flow's label of 288 px was not drawn in a gap of 510 with two short labels in the middle, where
    // the view before LABEL_TRACK drew it). full: such a gap with its labels in full, for layoutGraph's one more try.
    // old: the gap as it was opened before LABEL_TRACK, gapWide and on it every label of the gap that found no room, one
    // beside the other whatever their lines' heights, for a last try: a line that runs through two gaps has its label
    // beside the labels of the lines next to it along the whole run, and the widest of the gap's own did not hold it (a
    // data flow's label of 288 px between two placed ones, lines 18 px apart: 694 px and not drawn, 1090 px as before)
    const full = {}, old = {};
    Object.keys(beside).forEach(k => { let top = 0, sum = 0, last = null, all = 0; beside[k].sort((a, b) => a[0] - b[0]).forEach(([y, w, h]) => { all += w; sum = last != null && y - last < h + 6 ? sum + w : w; last = y; top = Math.max(top, sum); }); need.x[k] = wider(+k, top); if (need.x[k] < top) full[k] = top;
      const was = all + Math.max(0, shortOf(+k)); if (was > top) old[k] = was; });
    if (Object.keys(need.x).length + Object.keys(need.y).length) labelRoom = { ...room, lx: need.x, ly: need.y, ...(Object.keys(full).length ? { full: { ...need.x, ...full } } : {}), ...(Object.keys(old).length ? { old: { ...need.x, ...full, ...old } } : {}) };
  }
  const groups = (dg.groups || []).map(g => {
    const ms = (g.nodes || []).map(i => byId[i]).filter(Boolean);
    if (!ms.length) return null;
    const P = 18;
    return { ...g, k: kindOf(g.kind || 'external'), x: Math.min(...ms.map(n => n.x)) - P, y: Math.min(...ms.map(n => n.y)) - P - 16,
      x2: Math.max(...ms.map(n => n.x + n.w)) + P, y2: Math.max(...ms.map(n => n.y + n.h)) + P };
  }).filter(Boolean);
  const xs = [...families.flatMap(f => [f.x,f.x+f.w]), ...(dg.lanes || []).flatMap(l => [l.x, l.x + l.w]), ...nodes.flatMap(n => [n.x - 14, n.x + n.w + 8]), ...groups.flatMap(g => [g.x, g.x2]), ...edges.flatMap(e => e.pts.map(p => p[0])), ...placed.flatMap(p => [p.x, p.x + p.w])];
  const ys = [...families.flatMap(f => [f.y,f.y+f.h]), ...(dg.lanes || []).flatMap(l => [l.y, l.y + l.h]), ...nodes.flatMap(n => [n.y - 14, n.y + n.h + (n.tag ? 18 : 8)]), ...groups.flatMap(g => [g.y, g.y2]), ...edges.flatMap(e => e.pts.map(p => p[1])), ...placed.flatMap(p => [p.y, p.y + p.h])];
  intake.forEach(b => { xs.push(b.cx - b.r - 8 - textW(b.label || '', 10.5), b.cx + b.r); ys.push(b.cy - b.r, b.cy + b.r); });
  if (!xs.length) xs.push(0), ys.push(0); // a view with nothing in it: an empty stage
  // folded, not spread: a list of over about 120,000 ends overflowed the call stack as arguments (audit bh1: 12,000 nested boxes)
  const least = a => a.reduce((m, v) => Math.min(m, v), Infinity), most = a => a.reduce((m, v) => Math.max(m, v), -Infinity), M = 36, minX = least(xs) - M, minY = least(ys) - M;
  __ms.moves = moves;
  const outGeo = { ms: __ms, ...(BOXES && !NEST && !TITLES ? { [SHUT_BOXES]: true } : {}), ...(used ? { nested: true } : {}), ...(turns ? { turns: true } : {}), ...(grew ? { grew: true } : {}), ...(kept ? { kept: true } : {}), ...(farMoved ? { far: true } : {}), ...(labelRoom ? { labelRoom } : {}), ...(rrSwap ? { rr: true } : {}), ...(sideKept ? { side: true } : {}), ...(endsKept ? { ends: true } : {}), stats, nodes, edges, subAndChips: !!dg.subAndChips, groups, families, intake, tour: dg.tour || null, byId, map, hub: dg.hub || null, lanes: dg.lanes || [], blocks: dg.blocks || [], bounds: { x: minX, y: minY, w: most(xs) - minX + M, h: most(ys) - minY + M } };
  if (Number(dg['grid']) > 0) snapGeoToGrid(outGeo, Number(dg['grid']));
  if (farOnly) farOwn(outGeo);
  if (pitched) pitchedSo(outGeo);
  endsReadSo(outGeo, endsRead);
  return outGeo;
}

function snapGeoToGrid(geo, grid) {
  const g = Number(grid);
  if (!Number.isFinite(g) || g <= 0 || !geo) return geo;
  const snap = v => { const s = Math.round(v / g) * g; return s === 0 ? 0 : s; };
  const nodes = Array.isArray(geo.nodes) ? geo.nodes : [];
  for (const n of nodes) {
    if (!n || n.holder) continue;
    n.x = snap(n.x); n.y = snap(n.y);
    n.w = Math.max(g, snap(n.w)); n.h = Math.max(g, snap(n.h));
  }
  // Resolve any minimal overlap introduced purely by snapping
  const movable = nodes.filter(n => n && !n.holder && n.owner == null && !/^tm-/.test(n.shape || '')).sort((a, b) => a.x - b.x || a.y - b.y);
  for (let i = 0; i < movable.length; i++) {
    const a = movable[i];
    for (let j = i + 1; j < movable.length && movable[j].x < a.x + a.w; j++) {
      const b = movable[j];
      if (a.y < b.y + b.h && b.y < a.y + a.h) {
        b.y = a.y + a.h + g;
      }
    }
  }
  for (const f of Array.isArray(geo.families) ? geo.families : []) {
    if (!f) continue;
    f.x = snap(f.x); f.y = snap(f.y);
    f.w = Math.max(g, snap(f.w)); f.h = Math.max(g, snap(f.h));
  }
  for (const e of Array.isArray(geo.edges) ? geo.edges : []) {
    if (!e || !Array.isArray(e.pts) || e.pts.length < 2) continue;
    const snapped = e.pts.map(p => [snap(p[0]), snap(p[1])]);
    // Re-attach ends cleanly to snapped source/target boxes when known
    if (e.s && e.fs) {
      snapped[0][0] = e.fs === 'L' ? e.s.x : e.fs === 'R' ? e.s.x + e.s.w : Math.min(e.s.x + e.s.w, Math.max(e.s.x, snapped[0][0]));
      snapped[0][1] = e.fs === 'T' ? e.s.y : e.fs === 'B' ? e.s.y + e.s.h : Math.min(e.s.y + e.s.h, Math.max(e.s.y, snapped[0][1]));
      if (snapped.length > 2) {
        if (e.fs === 'L' || e.fs === 'R') snapped[1][1] = snapped[0][1];
        else snapped[1][0] = snapped[0][0];
      }
    }
    const last = snapped.length - 1;
    if (e.t && e.ts) {
      snapped[last][0] = e.ts === 'L' ? e.t.x : e.ts === 'R' ? e.t.x + e.t.w : Math.min(e.t.x + e.t.w, Math.max(e.t.x, snapped[last][0]));
      snapped[last][1] = e.ts === 'T' ? e.t.y : e.ts === 'B' ? e.t.y + e.t.h : Math.min(e.t.y + e.t.h, Math.max(e.t.y, snapped[last][1]));
      if (snapped.length > 2) {
        if (e.ts === 'L' || e.ts === 'R') snapped[last - 1][1] = snapped[last][1];
        else snapped[last - 1][0] = snapped[last][0];
      }
    }
    e.pts = snapped;
    if (e.lbl) {
      e.lbl.x = snap(e.lbl.x); e.lbl.y = snap(e.lbl.y);
      e.lbl.w = Math.max(g, snap(e.lbl.w)); e.lbl.h = Math.max(g, snap(e.lbl.h));
    }
  }
  if (geo.bounds) {
    geo.bounds.x = snap(geo.bounds.x); geo.bounds.y = snap(geo.bounds.y);
    geo.bounds.w = Math.max(g, snap(geo.bounds.w)); geo.bounds.h = Math.max(g, snap(geo.bounds.h));
  }
  return geo;
}

/* A route's run over 12 px along inside a box's padding past stage 2's 12 px (a cube box's faces lie there, deployment.js, which
   the grid and check() do not know): the box pass's last round (layoutPass) and layoutTyped's second try with FAR and side swap
   (audit 81) take no route or layout that adds one */
function padRun(P, families) {
  return !!P && P.length > 1 && (families || []).some(f => { const d = (f.pad || 0) - 12; return d > 0 && P.slice(0, -1).some((a, i) => { const b = P[i + 1], v = a[0] === b[0], c = v ? a[0] : a[1], [lo, hi] = v ? [f.x, f.x + f.w] : [f.y, f.y + f.h];
    const [s0, s1] = v ? [Math.min(a[1], b[1]), Math.max(a[1], b[1])] : [Math.min(a[0], b[0]), Math.max(a[0], b[0])], [o0, o1] = v ? [f.y, f.y + f.h] : [f.x, f.x + f.w];
    return ((c > lo + .5 && c < lo + d - .5) || (c < hi - .5 && c > hi - d + .5)) && Math.min(s1, o1) - Math.max(s0, o0) > 12; }); });
}

export { MAX_EXPANSIONS, CARD_MAX, CHG, chgW, NW, padRun, OWN_ROUTE, LABEL_TRIES, LABEL_CAP, PLAIN, SPAN, TURNS, MAIN_SIDE, FAR, FAR_78, ROW_TOP, labelW, pillW, selfLoops, stepW, stepOrder, hit, mainFlow, untangle, pullSources, rowsFor, layoutGraph, settlePins, pinCells, unpile, snapGeoToGrid };
