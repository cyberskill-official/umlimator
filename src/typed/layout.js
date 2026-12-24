import { TYPED } from '../core/registry.js';
import { held, warn } from '../core/warn.js';
import { kindOf } from '../map/kinds.js';
import { FAR, FAR_78, MAIN_SIDE, NW, OWN_ROUTE, PLAIN, ROW_TOP, SPAN, TURNS, labelW, layoutGraph, padRun, selfLoops } from '../layout/layered.js';
import { SHUT_BOXES, boxThroughIssues, leaveIssues, overlapIssues, routeAudit, throughIssues } from '../layout/audit.js';

/* A typed view's layout (work package 1.4): layoutGraph's plain layout with what a typed view needs, none of it on a map.
   The parts of layoutPass only a typed view takes are here too (TYPED, registry.js); only lib/umlimator-all.js holds this
   file, as a map never reaches it (risks.md C5).
   Rows as tall as their tallest node (stage 1 note §4); a line from a node to itself drawn as a loop (risks.md F1); lines
   between one pair each with its own ports and label (F2); `direction: "down"` (note §6); and a memo that lays the view out
   again only when its geometry changed (F7). Nodes come with their sizes, `w` and `h`, which their shapes give (1.5). */

// what moves a typed view's geometry: every field of the view layoutGraph reads but VIEW_PAINT (a test holds the two lists to
// layered.js), and these of a node and a line. Anything else (a colour, a `props` field) only repaints
const VIEW_GEO = ['abs', 'authors', 'blocks', 'containers', 'direction', 'drawn', 'endSides', 'fan', 'flipped', 'gap', 'groups', 'hub', 'intake', 'labelGaps', 'laneGap', 'lanes', 'mainSteps', 'nest', 'nodeH', 'noFar', 'noSwap', 'ownGap', 'quick', 'repair', 'reroute', 'rgap', 'shutBoxes', 'sideSwap', 'turned', 'typed'];
const VIEW_PAINT = ['tour', 'subAndChips'], NODE_GEO = ['id', 'col', 'row', 'w', 'h', 'ax', 'ay'], EDGE_GEO = ['id', 'from', 'to', 'label', 'step', 'fromSide', 'toSide', 'back', 'fixed', 'sublabel', 'cut', 'fromPort', 'toPort', 'inner', 'portRank', 'portMin', 'rows', 'softFrom', 'softTo'];
const geometryKey = dg => JSON.stringify([VIEW_GEO.map(k => dg[k]), (dg.nodes || []).map(n => NODE_GEO.map(k => n[k])), (dg.edges || []).map(e => EDGE_GEO.map(k => e[k]))]);
// (a line's end labels and end symbols are not in the key: they move a port only where two neighbouring ends make room for one
// (layoutPass's labelPitch), and a layout notes each end it read and the room that took (endsRead). While each still takes
// that room the layout would be made the same again, and the view is drawn from its memo; a multiplicity typed where it
// moves a port lays the view out again. Without that, the canvas kept the ports of the layout made before the label)
const endsHold = (memo, dg) => { const E = memo.ends; if (!E) return true; const by = new Map((dg.edges || []).map(e => [e.id, e]));
  for (const [id, at, kind, wide, v] of E.reads.values()) { const d = (by.get(id) || {}).end || {}, L = d.labels;
    if ((kind === 'head' ? E.head(d[at]) : E.room(L && L[at] && L[at][kind], wide)) !== v) return false; }
  return true; };

// direction "down": laid out left to right with every box turned, then turned back, x for y and the sides L for T, R for B
const SIDE_T = { L: 'T', T: 'L', R: 'B', B: 'R' }, swapXY = p => [p[1], p[0]];
const flipBox = r => { if (r) [r.x, r.y, r.w, r.h] = [r.y, r.x, r.h, r.w]; };
function transpose(g) {
  g.down = true; // the canvas's drops and Alt + arrows read its columns down
  [...g.nodes, ...(g.families || []), ...new Set(g.edges.flatMap(e => [e.s, e.t]).filter(n => n && n.box)), g.bounds].forEach(flipBox); // a line's end on a box too
  (g.groups || []).forEach(r => { [r.x, r.y, r.x2, r.y2] = [r.y, r.x, r.y2, r.x2]; });
  g.edges.forEach(e => { e.pts = e.pts.map(swapXY); if (e.fixed) e.fixed = e.pts; e.p1 = swapXY(e.p1); e.p2 = swapXY(e.p2);
    e.fs = SIDE_T[e.fs]; e.ts = SIDE_T[e.ts]; e.stubs = (e.stubs || []).map(s => s.map(swapXY)); flipBox(e.lbl); flipBox(e.fpb); flipBox(e.tpb); });
  return g;
}

// the geometry kept, with the paint of the view given in place of the paint it was laid out with: each node's own fields, and
// each line's, by its id (typed lines have ids); a field the view no longer gives goes. The geometric fields are the same in both
// A node's k is the layout's own, the known kind its colours are kept under (layoutGraph), read again from the kind the view
// gives now: a pack that writes a word of its own in k ('ops') had it put back here, and the second draw from one memo threw
function repaint(g, was, dg) {
  const by = (list, key) => new Map((list || []).filter(x => x && x[key] != null).map(x => [x[key], x]));
  [[g.nodes, was.nodes, dg.nodes], [g.edges, was.edges, dg.edges]].forEach(([out, a, b], i) => { const A = by(a, 'id'), B = by(b, 'id');
    out.forEach(x => { const old = A.get(x.id), now = B.get(x.id); if (!now) return; for (const k in old) if (!(k in now)) delete x[k]; Object.assign(x, now);
      if (!i) x.k = kindOf(now.kind); }); }); // never a map's kinds: a map does not reach this file
  return g;
}

/* dg: layoutGraph's input, with `direction` ("right", the default, or "down"). memo: an object kept for the view between
   calls; while the geometry key is the same, the geometry it holds is repainted and returned, and nothing is laid out or
   routed. memo.runs counts the layouts, memo.passes the ways one call laid out, memo.tops those at the rows' tops.
   dg.reroute false: lines that had to cross are not routed again in a new order (the rip-up and reroute pass, layered.js),
   for a type whose edits must be quick (risks.md P1); a map never sets it. */
function layoutTyped(dg0, memo) {
  // an arranged view's lines by their part in the flow (memo.flow, set by the host, src/map/context.js: layout-flow.md section
  // 12 step 10): a main line takes the middle port of its sides, a dependency line is routed after the flow lines, as a map's
  // and a main card is centred on its row, so main lines between cards of other heights run straight (layoutPass)
  // a snake's (memo.flow's run and dir): each main card's run and each line's reading way, which the route audit and the score read
  const F = memo && memo.flow, R = F && F.run, dg = F ? { ...dg0, nodes: (dg0.nodes || []).map(n => (F.cards && F.cards.has(n.id) ? { ...n, mainCard: true, ...(R && R[n.id] != null && { run: R[n.id] }) } : n)),
    edges: (dg0.edges || []).map(e => { const k = e._id ?? e.id, m = F.main.has(k), d = F.dep.has(k), w = F.dir && F.dir.get(k);
      return m || d || w ? { ...e, ...(m && { mainLine: true }), ...(d && { dep: true }), ...(w && { dir: w }) } : e; }) } : dg0;
  const key = memo && geometryKey(dg);
  if (memo && memo.key === key && endsHold(memo, dg)) { const g = repaint(memo.g, memo.dg, dg); memo.dg = dg; return g; }
  // each layout tried keeps its warnings back (held), and only the one kept says them, at the end: a try dropped for another
  // (FAR's above all, run on every small view with a crossing) named a line through a card the view drawn has not (audit 79)
  const said0 = new WeakMap();
  let sided = false; // a layout tried kept a side swap (dg.sideSwap): the view is laid out without them too, below
  let moved = false; // a layout tried moved a line's end to another side (dg.endSides)
  let farOwn = false; // a layout tried with FAR took a way FAR_78 does not (its farOwn, layoutPass)
  // the tries below reach one way by several roads (FAR's try after the ports' one, the side swaps' retry through every try):
  // each way is laid out once per call and its layout reused, by the flags and fields that tell the ways apart (audit: nested
  // retries laid one view out 89 times). A layout is a pure function of its way, so the view drawn is the same
  // A call lays out at most LAY_BUDGET ways: past it the optional retries below are skipped and the best layout so far kept
  // (no shipped example or fixture comes near it; a dense view laid out down with every try firing took 89 and 14 s). A retry
  // that cannot win is skipped too: none beats a layout check() has nothing to say of
  const tried0 = new Map(), nodeSets = new Map(), endReads = new Map(); let endsOf = null, passes = 0, tops = 0; // endReads: what the layouts tried read of the lines' ends (endsRead) // tops: the layouts among them with each node at its row's top, where the view is centred (memo.tops)
  const room = () => passes < LAY_BUDGET, clean = a => !a[0] && !a[1];
  const wayKey = u => { if (!nodeSets.has(u.nodes)) nodeSets.set(u.nodes, nodeSets.size);
    return [PLAIN, TURNS, SPAN, MAIN_SIDE, FAR, FAR_78, PORTS_PLAIN, ROW_TOP].map(k => (u[k] ? 1 : 0)).join('') + `|${u.noSwap ? 1 : 0}|${u.sideSwap}|${u.endSides}|${u.ownGap ? 1 : 0}|${u.sidesOff ? 1 : 0}|${nodeSets.get(u.nodes)}`; };
  // (a view of more than CENTRE_CAP nodes is laid out with each node at its row's top, ROW_TOP, as up to 2026.12.8: centred, a
  // view that leaves check() something to say is laid out both ways below, which a large view cannot afford)
  const t = { ...dg, typed: true, noSwap: !!(memo && memo.noSwap), ...((dg.nodes || []).length > CENTRE_CAP ? { [ROW_TOP]: true } : {}) }, lay = u => { const wk = wayKey(u);
    if (tried0.has(wk)) { const g = tried0.get(wk); if (g.side) sided = true; if (g.ends) moved = true; if (g.farOwn) farOwn = true; return g; }
    passes++; if (u[ROW_TOP] && !t[ROW_TOP]) tops++; const [g, w] = held(() => { const g = dg.direction === 'down'
    ? transpose(layoutGraph({ ...u, turned: true, nodes: (dg.nodes || []).map(n => ({ ...n, w: n.h || dg.nodeH || 64, h: n.w || NW })) }, false))
    : layoutGraph(u, false); unhook(g, dg.mainSteps ? 12 : 18); if (TYPED.relabel) TYPED.relabel(g); return g; }); said0.set(g, w); tried0.set(wk, g); if (g.endsRead) { endsOf = g.endsRead; g.endsRead.forEach((v, k) => endReads.set(k, v)); } if (g.side) sided = true; if (g.ends) moved = true; if (g.farOwn) farOwn = true; return g; };
  // a layout that took audit 38's ways (nesting the lines between one pair, a box grown for them, a route that meets its end's
  // stub from the side) and that check() still has more than crossings to say of: the view is laid out as before them too, and
  // the one with fewer such issues kept (then fewer in all), so none is drawn worse than it was
  // Each is judged as buildGeo will draw it (context.js): one that kept the request/reply port swap, in a view of up to 30
  // cards, laid out once more without it and the better of the two taken (audit 39: the layout as before, judged with its swap,
  // lost to the nested one by two crossings, and without the swap it had one fewer than that)
  // (each judged with its boxes as the type draws them, dg.drawn: a state's regions stretched across it, audit 44)
  const seen = h => (typeof dg.drawn === 'function' && (h.families || []).length ? { ...h, families: dg.drawn(h.nodes, h.families) || h.families } : h);
  // what check() says of a layout, each sentence as its kind (teller, src/layout/audit.js) and none read by its words: a
  // sentence holds its cards' names, so a count by a word counted a card named "Pay through" as a line through a card and a
  // line to "Rail cross" with a label on it as a crossing, and a title, which is paint, chose the picture
  const tell = (h, ...audits) => { const r = []; audits.forEach(f => f === routeAudit ? f(h, '', null, r) : f(h, '', r)); return r; };
  const kinds = (h, ...audits) => tell(h, ...audits).map(a => a.kind);
  const said = h0 => { const ks = kinds(seen(h0), routeAudit, throughIssues); return [ks.filter(k => k !== 'cross').length, ks.length]; };
  const less = (b, a) => b[0] < a[0] || (b[0] === a[0] && b[1] < a[1]);
  // [layout, laid out without the swap too]: buildGeo need not try that one again
  // a layout whose lines to one card took its top and bottom by turns though the card has other lines (layoutPass, audit 39) is
  // laid out without those turns too, and that one kept when check() has less to say of it (audit 40: laid out right, the turns
  // of two lines into a composite crossed the lines between its state and the state beside it, twice)
  // a layout with a box side grown over its title (layoutPass, audit 44) is laid out without that too, and kept only when check()
  // has less to say of it; one whose main line kept its side of a card one port high (layoutPass, audit 68) is laid out with the
  // main line moved as before too, and that one kept when check() has less to say of it
  const best = u => { let g = lay(u), tried = false;
    if (g.grew && room()) { const v = { ...u, [SPAN]: true }, h = lay(v); if (!less(said(g), said(h))) { g = h; u = v; } }
    if (g.turns && room() && !clean(said(g))) { const v = { ...u, [TURNS]: true }, h = lay(v); if (less(said(h), said(g))) { g = h; u = v; } }
    if (g.kept && room() && !clean(said(g))) { const v = { ...u, [MAIN_SIDE]: true }, h = lay(v); if (less(said(h), said(g))) { g = h; u = v; } }
    if (g.nested && room()) { const a0 = said(g);
      const judged = (v, h = lay(v), b = said(h)) => { if (!memo || v.noSwap || !h.rr || (h.nodes || []).length > 30 || !room()) return [h, b, false];
        // (nor is the try without the swap taken where it draws fewer of the labels: it was, and the picture below then lost to one wider)
        const h2 = lay({ ...v, noSwap: true }), b2 = said(h2); return less(b2, b) && lostN(h2) <= lostN(h) ? [h2, b2, true] : [h, b, true]; };
      // the plain picture is not taken where it draws fewer of the labels: `said` counts a label on a line and not one
      // that is not drawn, so a picture that lost a label beat the one that drew them all with one on a line (lostN, below)
      if (a0[0] || a0[1]) { const n = judged(u, g, a0), p = judged({ ...u, [PLAIN]: true }), w = less(p[1], n[1]) && lostN(p[0]) <= lostN(n[0]) ? p : n; g = w[0]; tried = w[2]; } }
    return [g, tried]; };
  // check()'s problems of a layout: [crossings, the rest]
  const told = h0 => { const ks = kinds(seen(h0), overlapIssues, routeAudit, throughIssues, leaveIssues), k = ks.filter(x => x === 'cross').length; return [k, ks.length - k]; };
  // a small layout (g.far: up to 30 cards) with crossings is laid out with FAR too (layoutPass: lines round a card go over or
  // under by turns, ports slide towards their far ends, audit 78), and that kept when check() finds fewer crossings and no more
  // other problems; on a view whose type runs the box pass (SHUT_BOXES: the class view's packages), no more lines through a box
  // that holds neither of their ends either, which the layout score weighs as crossings (D17): audit 74's class view laid out
  // down took FAR's two fewer crossings for a second line through a package
  const boxed = h => (h[SHUT_BOXES] ? boxThroughIssues(seen(h), '').length : 0);
  // (one that still has crossings laid out once more with FAR as audit 78 left it, and the better of the two tried: audit 79's
  // ways gave returns and lines to two linked states their way in most views, and in some of the rest drew a crossing more)
  // (and no more lines with a run inside a box's padding past 12 px, padRun: a cube box's faces lie there, which check() does
  // not see; audit 78 kept deployment views off FAR for it, and a ring of four nodes and a leaf crossed in every direction, audit 81)
  const faced = h => (h.edges || []).filter(e => padRun(e.pts, h.families)).length;
  // (or as many crossings, fewer other issues and fewer labels not drawn: a label with no room is an other issue, and the
  // far ways' picture that drew it was refused for crossing as often as the one that lost it)
  const lostN = h => (h.edges || []).filter(e => (e.label || e.step != null) && !e.lbl).length;
  const fewer = (b, a, h, g) => ((b[0] < a[0] && b[1] <= a[1]) || (b[0] === a[0] && b[1] < a[1] && lostN(h) < lostN(g))) && boxed(h) <= boxed(g) && faced(h) <= faced(g);
  // the tries below, from the way t: [layout, laid out without the swap too]
  const pick = t => {
    let [g, tried] = best(t), u0 = t; // u0: the way g was laid out
    // a view whose port ends followed the far ports' places (spreadPorts, audit 39) is laid out with them in their own ports'
    // order too, as up to 0.41, and that one is kept unless following has no more crossings and no more other issues (check()'s),
    // so following them never draws a view worse
    if (room() && g.edges.some(e => e[FOLLOWED])) {
      const a = told(g); if (a[0] || a[1]) { const u = { ...t, [PORTS_PLAIN]: true }, [h, ht] = best(u), b = told(h); if (a[0] > b[0] || a[1] > b[1]) { g = h; tried = ht; u0 = u; } } }
    // main cards centred on the tallest main card of their row (an arranged view's, memo.flow, laid out with each node at its
    // row's top, ROW_TOP: layoutPass's place) are laid out top-aligned too, and that kept when check() has less to say of it: a
    // centred event can push a line into a crossing (tests/bpmn-stress.json's edge cases). A view centred on its rows reads no
    // mainCard, so it is not laid out again for them: the layout would be the same one
    if (F && t[ROW_TOP] && room() && !clean(said(g)) && (t.nodes || []).some(n => n.mainCard)) { const u = { ...t, nodes: t.nodes.map(n => (n.mainCard ? { ...n, mainCard: false } : n)) }, [h, ht] = best(u); if (less(said(h), said(g))) { g = h; tried = ht; u0 = u; } }
    // (where none of FAR's layouts took a way FAR_78 does not, farOwn, those of FAR_78 would be the same ones: not laid out)
    if (g.far && !dg.noFar && room()) { const a = told(g); if (a[0]) { const u = { ...u0, [FAR]: true }; farOwn = false; let [h, ht] = best(u), b = told(h);
      if (b[0] && room() && farOwn) { const v = { ...u, [FAR_78]: true }, [h2, ht2] = best(v), b2 = told(h2); if (fewer(b2, b, h2, h)) { h = h2; ht = ht2; b = b2; } }
      if (fewer(b, a, h, g)) { g = h; tried = ht; } } }
    return [g, tried]; };
  const run = t => {
    sided = false;
    let [g, tried] = pick(t);
    // a view of which a layout tried kept a side swap (dg.sideSwap, layoutPass) is laid out without them too, through every try
    // above (FAR's among them), and the swaps kept only where check() says no more of the view, crossings or other (audit 71: a
    // do-while loop among 25 other cards, laid out down, kept a swap that its two lines judged better and the finished view drew
    // one crossing more; audit 81: a boxed component view whose FAR try kept a swap drew a crossing that FAR without it had not),
    // nor more lines through a box that holds neither of their ends or inside a cube box's faces (boxed, faced: as FAR's)
    if (sided && t.sideSwap && room() && !(clean(told(g)) && !boxed(g) && !faced(g))) { const a = told(g), [h, ht] = pick({ ...t, sideSwap: false }), b = told(h); if (a[0] > b[0] || a[1] > b[1] || boxed(g) > boxed(h) || faced(g) > faced(h)) { g = h; tried = ht; } }
    return [g, tried];
  };
  // a view laid out with dg.endSides (layoutPass: a line that still crosses another has an end moved to another side) in which a
  // layout moved one is laid out as before without them too, every try above taken again, and the move kept only where check()
  // finds fewer crossings, or as many and fewer other problems (audit 81): judged at routing, a move can trade a crossing for a
  // line along a box's border, or spare the second try (FAR) that drew the view better. Two lines on one track count first, as the
  // layout score's hard faults: laid out down, example 10 traded a crossing and two labels on lines for one such (src/layout/score.js)
  const ranked = h0 => { const ks = kinds(seen(h0), overlapIssues, routeAudit, throughIssues, leaveIssues), n = w => ks.filter(k => k === w).length;
    return [n('share'), n('cross'), ks.length]; };
  const below = (a, b) => a[0] < b[0] || (a[0] === b[0] && (a[1] < b[1] || (a[1] === b[1] && a[2] < b[2])));
  // what moving a port can draw worse: [lines on one line, crossings and lines through a card, pairs of lines side by side
  // closer than two lines can be told apart (beside, which check() does not see), labels left with no room and not drawn,
  // labels on lines]
  const drawn = h0 => { const h = seen(h0), ks = kinds(h, routeAudit, throughIssues), n = (...w) => ks.filter(k => w.includes(k)).length;
    return [n('share'), n('cross', 'through'), besideRuns(h).length, kinds(h, leaveIssues).filter(k => k === 'none').length, n('on')]; };
  const fewerDrawn = (b, a) => { const i = b.findIndex((v, k) => v !== a[k]); return i >= 0 && b[i] < a[i]; };
  const size = h => h.bounds.w * h.bounds.h;
  const whole = t => { moved = false; let [g, tried] = run(t);
    // (on a tie the smaller of the two pictures: the one without endSides was taken whatever its size, half as wide again)
    if (t.endSides && moved && room()) { const [h, ht] = run({ ...t, endSides: false }), a = ranked(g), b = ranked(h);
      if (below(b, a) || (!below(a, b) && size(h) <= size(g))) { g = h; tried = ht; } }
    return [g, tried]; };
  const full = t => { let [g, tried] = whole(t);
  // a view with a row of nodes of other sizes is laid out with each node centred on its row (layoutPass's place), so a chain of
  // them runs straight. Where check() has something to say of that view, it is laid out with each node at its row's top too
  // (ROW_TOP, as up to 2026.12.8), every try above taken again, and that kept only where check() says less of it: centring a
  // node can move a line into a crossing the view did not have
  // (with as much to say of each: the one with fewer lines the router found no way for, drawn by the last resort, whose hooks
  // check() says nothing of; then the one with fewer turns in its lines, which is what centring is for)
  const lost = h => (h.edges || []).filter(e => e.how === 'fallback').length, turnsOf = h => (h.edges || []).reduce((n, e) => n + Math.max(0, (e.pts || []).length - 2), 0);
  // (a label not drawn comes first, after two lines on one line: in ranked it is one sentence as a crossing is, counted a
  // place later, so the picture with no crossing and a name missing beat the one that crossed once and drew every name, and a
  // class view of three classes lost an association's name the release before drew. b and a are ranked(h) and ranked(g))
  const topBetter = (h, g, b, a) => (lostN(h) < lostN(g) && b[0] <= a[0]) ||
    (lostN(h) <= lostN(g) && (below(b, a) || (!below(a, b) && (lost(h) < lost(g) || (lost(h) === lost(g) && turnsOf(h) < turnsOf(g))))));
  // The second view costs as much as the first: a centred view with more than DENSE crossings is not laid out again here
  // (the view with each side's own gap, further down, is tried at its rows' tops whatever it crosses) (of the
  // 108 views of the examples, fixtures and stress models that are laid out both ways, right or down, the row-top view won
  // 22, none with more than 6 crossings; the five with more, of 12 to 141, kept theirs or drew more). The row-top view takes
  // every try: judged as first laid out it lost views its FAR try then drew clean (audit 74's second class view)
  let way = t; // the way g was laid out: t, or t at its rows' tops
  if (!dg.abs && !t[ROW_TOP] && room() && mixedRows(dg) && !(clean(told(g)) && !boxed(g) && !faced(g) && !lost(g))) { const a = ranked(g);
    if (a[1] <= DENSE) { const u = { ...t, [ROW_TOP]: true }, [h, ht] = whole(u), b = ranked(h);
      if (boxed(h) <= boxed(g) && faced(h) <= faced(g) && topBetter(h, g, b, a)) { g = h; tried = ht; way = u; } } }
  // a view in which a label moved ports apart (g.pitched, layoutPass's labelPitch) and that draws two lines on one line, a
  // crossing, a line through a card or a label on a line is laid out with each side's own gap too (ownGap, as up to
  // 2026.12.8), every try above taken again, and that kept where it draws fewer of those, in that order: the later passes see a
  // moved port elsewhere, and in some small views they took a worse route for it or swapped two ports (three nodes in one
  // column and one role: the line round the middle node crossed the labelled one). With as many, the moved ports stay: check()
  // does not see what they are for, a label cut short or a multiplicity piled on the next. The second view costs as much as
  // the first, so it is not made for a view with more than DENSE crossings (as the row-top one) unless it has no more than
  // 32 lines: six nodes and seven lines drew 9 crossings for the own gap's 7, three classes and ten associations 10 for none,
  // and five classes and 17 associations 9 for 2 (the bound was DENSE lines, then 16, and the views the moved ends drew worst
  // were the ones left out). It costs a fifth of the time of class views of 9 to 16 lines, 29 % of those of 8 to 14 classes
  // and 17 to 28 lines, and more than as much again where 4 to 9 classes hold 17 to 32 (of 300 such views 74 said more than
  // the release before and 35 do now); a fan of 39 lines is past it. Like every choice here it counts two lines on one line
  // before a crossing and a crossing before a label on a line, so the picture it
  // takes can have more of those (a class view laid out down: 10 crossings and 16 labels on lines for 17 crossings). The
  // row-top view above keeps its bound for that: laid out again for up to 16 lines, 2 flowcharts of 500 took a picture with
  // 6 and 10 more labels on a line for fewer crossings, and check() said more of 3
  // (two lines side by side under BESIDE px apart count as well: a port moved towards its neighbour's line drew a composition and
  // a dependency 3 px apart for 298 px, which the side's own gap draws 16 px apart; and so does a label not drawn: three nodes
  // in one column and five lines, laid out down, were 214 px narrower with the ports moved and had no room for one label)
  // The own-gap view has its row placement to choose too, and the one the moved ports kept need not be its better one (five
  // nodes and six lines: centred, both drew one crossing; at its rows' tops the moved ports drew one and the own gap none). So
  // where the own-gap view laid out as g was still draws one of those, it is laid out the other way as well, the two judged
  // as the row-top view is above, and the winner then against g
  const rowsBoth = !dg.abs && !t[ROW_TOP] && mixedRows(dg);
  const topWins = (h, c) => boxed(h) <= boxed(c) && faced(h) <= faced(c) && topBetter(h, c, ranked(h), ranked(c));
  if (g.pitched && room()) { const a = drawn(g);
    if (a.some(Boolean) && (a[1] <= DENSE || (dg.edges || []).length <= 32)) { let [h, ht] = whole({ ...way, ownGap: true });
      if (rowsBoth && room() && drawn(h).some(Boolean)) { const [h2, ht2] = whole({ ...t, ownGap: true, [ROW_TOP]: !way[ROW_TOP] }), [top, mid] = way[ROW_TOP] ? [h, h2] : [h2, h];
        if (topWins(top, mid) !== (top === h)) { h = h2; ht = ht2; } }
      // (where the own gap wins by lines side by side alone, and those of g are each no longer than BESIDE_SHORT, it may not
      // cost turns: the shipped C4 deployment view traded a 10 px step 2 px beside a line for a notch of four turns in that line)
      const b = drawn(h), step = b[0] === a[0] && b[1] === a[1] && b[2] < a[2] && Math.max(...besideRuns(seen(g))) <= BESIDE_SHORT;
      // (and it wins where it draws more of the labels, no more lines on one line, and is no larger: a label not drawn is
      // the fourth count, and the picture that drew every label was refused for one crossing, in a view the ports were moved
      // in for the labels. Where it is larger the wider gaps are tried for the label, as before)
      if ((fewerDrawn(b, a) || (b[3] < a[3] && b[0] <= a[0] && size(h) <= size(g))) && !(step && turnsOf(h) > turnsOf(g)) && boxed(h) <= boxed(g) && faced(h) <= faced(g)) { g = h; tried = ht; } } }
    return [g, tried]; };
  let [g, tried] = full(t);
  // a line's side that its type gave as a wish (softFrom, softTo: the side point of a decision's exit in a flowchart or an interaction overview)
  // holds only where it draws no worse: a view that draws two lines on one line, a crossing or a line through a card is laid
  // out with those ends left to the router too, every try above taken again, and that kept where check() finds fewer lines on
  // one line, then fewer crossings, then less in all (a decision and a terminator a lane apart, one flow back and two in,
  // laid out down: the flow back, held to the decision's side point, crossed a flow in). A fault anywhere in the view asks
  // for the second layout, not only one of a line with such a side: a held side moves the lines beside it too (600 random
  // flowcharts: asking only for a fault of such a line spared 58 of 262 second layouts and drew two views worse, one with a
  // crossing where there was none). What asks is read from check()'s kinds alone: lines side by side are not counted here.
  // A label on a line asks too: a held side put one label on two lines where the router's side drew none (six nodes down,
  // 540 px against 591), and of 3000 random flowcharts the wider trigger changed 8, each for fewer of check()'s sentences
  if ((t.edges || []).some(e => e.softFrom || e.softTo) && room()) {
    if (kinds(seen(g), routeAudit, throughIssues).some(k => k === 'share' || k === 'cross' || k === 'through' || k === 'on')) { const a = ranked(g); const [h, ht] = full({ ...t, sidesOff: true, edges: t.edges.map(e => { if (!e.softFrom && !e.softTo) return e; const { fromSide, toSide, ...o } = e; return { ...o, ...(e.softFrom ? {} : fromSide && { fromSide }), ...(e.softTo ? {} : toSide && { toSide }) }; }) });
      if (below(ranked(h), a) && boxed(h) <= boxed(g) && faced(h) <= faced(g)) { g = h; tried = ht; } } }
  (said0.get(g) || []).forEach(warn);
  delete g.far; // the layout's own note (layoutPass) that FAR may be tried: not part of the geometry, which is as before audit 78
  if (memo) Object.assign(memo, { key, g, dg, runs: (memo.runs || 0) + 1, passes, tops, rr: !!g.rr && !tried, ends: endsOf && { reads: endReads, room: endsOf.room, head: endsOf.head } });
  return g;
}

/* A route that steps back near a turn (audit 25): two stretches the opposite way round one shorter than a stub, an S-shaped
   notch the router's grid leaves where it meets an end's stub. Each is folded by moving one stretch onto another's line: the
   one between (the two opposite stretches each shorter by the less of them), one of the two opposite ones onto the other's
   (the one between gone), or the stretch before or after them onto the one between (the stretch that steps back gone). A fold is kept when it moves neither end nor the way a line leaves or
   meets its card, leaves the first and last stretches a stub long (or as long as they were), takes the route through no card
   it did not cross, takes no label off its line, and gives check() nothing new to say of that line; then the next. A forward
   stair, two stretches the same way round one shorter than a stub, is folded the same way where it is the last turns before
   an end (audit 26: the shipped container view's Order worker to Database, 10 px across and 7 px up into the card) */
const LAY_BUDGET = 24;
// two lines side by side closer than this, for more than BESIDE_RUN px, read as one thick line (check() counts lines on one line,
// under 1 px apart, and says nothing of these); BESIDE_SHORT: a stretch no longer than the gap between two ports, a step's
const BESIDE = 4, BESIDE_RUN = 8, BESIDE_SHORT = 16;
// the pairs of lines of a layout with such a stretch, each by its longest; the branches of one comb (fixed) run together by design
const besideRuns = h => { const E = h.edges || [], segs = E.map(e => (e.pts || []).slice(1).map((q, k) => [e.pts[k], q])), runs = [];
  const run = ([a, b], [c, d]) => Math.max(0, ...[0, 1].map(k => { const d0 = Math.abs(a[k] - c[k]), o = 1 - k;
    return a[k] === b[k] && c[k] === d[k] && d0 >= 1 && d0 < BESIDE ? Math.min(Math.max(a[o], b[o]), Math.max(c[o], d[o])) - Math.max(Math.min(a[o], b[o]), Math.min(c[o], d[o])) : 0; }));
  for (let i = 0; i < E.length; i++) for (let j = i + 1; j < E.length; j++) { if (E[i].fixed && E[j].fixed) continue;
    const r = Math.max(0, ...segs[i].flatMap(s => segs[j].map(u => run(s, u)))); if (r > BESIDE_RUN) runs.push(r); }
  return runs; };
// ponytail: a view's nodes are centred on their rows only up to this many nodes; a larger one keeps each at its row's top
const CENTRE_CAP = 40;
// ponytail: a centred view with more crossings than this is not laid out at its rows' tops too (layoutTyped); the view laid
// out with each side's own gap, made for up to 32 lines whatever it crosses, is tried at its rows' tops all the same
const DENSE = 8;
// a view with a row that holds nodes of other sizes across it (their heights; laid out down, their widths): centring moves one
const mixedRows = dg => { const H = new Map(), k = dg.direction === 'down' ? 'w' : 'h', d = dg.direction === 'down' ? NW : dg.nodeH || 64, ns = dg.nodes || [];
  const rs = n => { const r = n.row ?? 0; return [Math.floor(r), Math.ceil(r)]; }, sz = n => (typeof n[k] === 'number' && n[k] > 0 ? n[k] : d);
  const ported = new Set(); (dg.edges || []).forEach(e => { if (e.fromPort != null) ported.add(e.from); if (e.toPort != null) ported.add(e.to); }); // these keep their row's top
  ns.forEach(n => rs(n).forEach(r => H.set(r, Math.max(H.get(r) ?? 0, sz(n)))));
  return ns.some(n => { if (ported.has(n.id)) return false; const [a, b] = rs(n); return a === b ? sz(n) < H.get(a) : sz(n) < Math.max(H.get(a), H.get(b)) || H.get(a) !== H.get(b); }); };
const UH_EQ = (p, q) => Math.abs(p[0] - q[0]) < 1e-6 && Math.abs(p[1] - q[1]) < 1e-6;
const uhDir = (p, q) => [Math.sign(Math.round((q[0] - p[0]) * 1e6)), Math.sign(Math.round((q[1] - p[1]) * 1e6))];
const uhLen = (p, q) => Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]);
// the points with no repeats and no point between two stretches along one line
const uhTidy = pts => { const o = [];
  for (const q of pts) { if (o.length && UH_EQ(o[o.length - 1], q)) continue;
    if (o.length >= 2) { const a = o[o.length - 2], b = o[o.length - 1]; if ((Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(b[0] - q[0]) < 1e-6) || (Math.abs(a[1] - b[1]) < 1e-6 && Math.abs(b[1] - q[1]) < 1e-6)) { o[o.length - 1] = q; continue; } }
    o.push(q); }
  return o; };
// the stretches k between two opposite ones, k shorter than a stub; and between two the same way next to an end's stretch
const uhAt = (p, stub, all) => { const o = []; for (let k = 1; k + 2 < p.length; k++) { const a = uhDir(p[k - 1], p[k]), c = uhDir(p[k + 1], p[k + 2]);
  if ((a[0] || a[1]) && uhLen(p[k], p[k + 1]) < stub && ((a[0] === -c[0] && a[1] === -c[1]) || (a[0] === c[0] && a[1] === c[1] && (all || k === 2 || k === p.length - 4)))) o.push(k); } return o; };
// stretch k (points k and k + 1) moved onto the line through point q, along the other axis
const uhMove = (p, k, q) => { const o = p.map(x => [...x]), ax = Math.abs(p[k][1] - p[k + 1][1]) < 1e-6 ? 1 : 0; o[k][ax] = q[ax]; o[k + 1][ax] = q[ax]; return o; };
const uhIn = (a, b, r) => Math.max(a[0], b[0]) > r.x + 0.5 && Math.min(a[0], b[0]) < r.x + r.w - 0.5 && Math.max(a[1], b[1]) > r.y + 0.5 && Math.min(a[1], b[1]) < r.y + r.h - 0.5;
// (each card grown by 7 px: a port drawn later on its border stands 6 px out of it, and a fold ran through one, audit 25)
// and each port box a line ends in (e.fpb, e.tpb), grown by 2 px, so no fold runs through a port with lines either (audit 26)
const uhGrow = (r, d) => ({ x: r.x - d, y: r.y - d, w: r.w + 2 * d, h: r.h + 2 * d });
const uhCards = (g, p) => [...(g.nodes || []).map(n => [n, 7]), ...(g.edges || []).flatMap(e => [e.fpb, e.tpb]).filter(b => b && typeof b.x === 'number').map(b => [b, 2])]
  .filter(([r, d]) => p.slice(1).some((b, i) => uhIn(p[i], b, uhGrow(r, d)))).map(([r]) => r);
const uhNear = (p, L) => Math.min(...p.slice(1).map((b, i) => { const a = p[i], x = Math.max(Math.min(a[0], b[0]), Math.min(Math.max(a[0], b[0]), L.x + L.w / 2)), y = Math.max(Math.min(a[1], b[1]), Math.min(Math.max(a[1], b[1]), L.y + L.h / 2));
  return Math.max(0, Math.abs(x - L.x - L.w / 2) - L.w / 2) + Math.max(0, Math.abs(y - L.y - L.h / 2) - L.h / 2); }));
function unhook(g, stub) {
  for (const e of g.edges || []) {
    if (e.fixed || e.from === e.to || !Array.isArray(e.pts) || e.pts.length < 4 || e.pts.some((b, i) => i && e.pts[i - 1][0] !== b[0] && e.pts[i - 1][1] !== b[1])) continue;
    for (let round = 0; round < 6; round++) {
      const p = e.pts, ks = uhAt(p, stub); if (!ks.length) break;
      const n = p.length - 1, first = uhLen(p[0], p[1]), last = uhLen(p[n - 1], p[n]), d0 = uhDir(p[0], p[1]), d1 = uhDir(p[n - 1], p[n]);
      let was = null, cards = null, got = null;
      for (const k of ks) { const a = uhLen(p[k - 1], p[k]), c = uhLen(p[k + 1], p[k + 2]);
        const tries = [uhMove(p, k, a <= c ? p[k - 1] : p[k + 2]), ...(k - 1 >= 1 ? [uhMove(p, k - 1, p[k + 1])] : []), ...(k + 1 <= n - 2 ? [uhMove(p, k + 1, p[k])] : []),
          ...(k - 2 >= 1 ? [uhMove(p, k - 2, p[k])] : []), ...(k + 2 <= n - 2 ? [uhMove(p, k + 2, p[k])] : [])];
        for (const t of tries.map(uhTidy)) { const m = t.length - 1;
          // (two stairs in a row before an end: folding the last leaves the one before it next to the end, as many as there were;
          // that fold is kept too, as it leaves fewer stairs along the whole line, and the next round folds the other)
          if (m < 1 || !UH_EQ(t[0], p[0]) || !UH_EQ(t[m], p[n]) || (uhAt(t, stub).length >= ks.length && uhAt(t, stub, true).length >= uhAt(p, stub, true).length)) continue;
          const e0 = uhDir(t[0], t[1]), e1 = uhDir(t[m - 1], t[m]);
          if (e0[0] !== d0[0] || e0[1] !== d0[1] || e1[0] !== d1[0] || e1[1] !== d1[1] || uhLen(t[0], t[1]) < Math.min(stub, first) || uhLen(t[m - 1], t[m]) < Math.min(stub, last)) continue;
          if (e.lbl && uhNear(t, e.lbl) > uhNear(p, e.lbl) + 0.5) continue;
          cards ||= uhCards(g, p); if (uhCards(g, t).some(x => !cards.includes(x))) continue;
          // (and no line through a card or back inside its own box, throughIssues: a fold moved a line's run out of a box onto
          // the run back past the box's border, inside it, audit 80)
          const own = () => [...routeAudit(g, '', new Set([e])), ...throughIssues({ ...g, edges: [e] }, '')];
          if (was == null) was = new Set(own());
          e.pts = t; if (own().every(x => was.has(x))) { got = t; break; } e.pts = p; }
        if (got) break; }
      if (!got) break;
    }
  }
  return g;
}

/* Ports on borders and lines from a box's port inward (work package 5.1, notes/stage-5.md §4, §5, §7, §9.3). The fields a
   typed view's layout input may carry for them, optional and provisional, none of them read on a map (registry.js points here):
   - a line's fromPort and toPort: the port (any name, the type's id for it) its from or to end leaves by, on the border of the
     node or box it names. The type gives every line of a port the port's side as its fromSide or toSide (§4.2); the router
     never moves it (the side cap's move is undone here), and the ends of one port sit side by side on one square
   - a line's inner: 'from' or 'to', the end on a box that leaves the box's port inward, to something the box holds (a
     delegation, §5): the line is not refused for joining a box and what it holds; that end's fromSide or toSide is the way it
     leaves (a port on the left border leaves right) and its point is on the port's own border
   - a line's portRank: the port's place in its owner's members, breaking ties in the order of ports along a side; a number,
     or [from, to] for a line with a port at each end
   - a line's portMin: the least length in px of its port's box along the border (milestone 4b's boundary event, a 32 px
     circle: notes/milestone-4b.md §6.2), its ends centred in it; a number, or [from, to] as portRank. None: 2 + 10 k px
   - a box's pad: its padding in px where it is more than stage 2's 12 (48 where it or a box it holds has ports with lines, §7);
     a box's round: true grows its frame by √2 about its centre, so the ellipse drawn in it holds its contents (§9.3)
   - a box's head: px of header room over stage 2's 24, on the side its title is on (the top; laid out down, the left, which
     becomes the top): a second line of title, a keyword above the name (the deployment type's, decision of 13 Nov 2026);
     its two lines go in the box's kw and name, and its title (both lines) is measured at their 12 px (layered.js headW)
   - a box's fit: the text the box grows to hold where it is not its title (a type that draws a longer header than the box need
     hold, cut to it: SysML's frame, audit 76); the lines keep clear of the title as drawn, its ports on the title's side are
     centred past the fit as before unless that puts them under the title, and the box grows for ports on its title's side
     (layered.js headPorts) so they sit past the title
   - a view's labelGaps: true lays the view out once more where a line's label found no spot, was cut short or sits on a box's
     border, with the column gap it needs widened by the label's width (a map's labelRoom, layered.js; column gaps only, as a
     typed view's rows are of mixed height; laid out down, the picture's row gaps, by the label's height, so fewer labels
     gain room); kept if it has fewer issues and labels cut short (§8). The component and
     deployment types set it (5.4, 5.5); a view without it lays out as before
   Out of the layout, each line with a port has e.fpb and e.tpb, its port's box at each end: 12 px across the border, centred
   on it, and 12 + 10 (k - 1) px along it for k lines on one face. A view with ports passes repair: false (risks.md P1): port
   repair would swap a port's end with another line's.
   placePorts(sides, turned), from LP.ports: every end that names a port leaves its side's list for the border its port is on,
   with the other ends on that border, each a group of one; the groups are ordered by the mean of their far ends along the
   border, ties as spreadPorts orders them, and spread over the border's free span (a box's: below its title, off its corners, as layoutPass
   spreads a box's ends), 16 px apart (down to 4 where they do not fit, and a warning where they still leave the side),
   centred; a port's ends 10 px apart on each face */
const PORT_SIDE = Object.assign(Object.create(null), { left: 'L', right: 'R', top: 'T', bottom: 'B' }), PORT_OPP = { L: 'R', R: 'L', T: 'B', B: 'T' };
function placePorts(sides, turned, plain) {
  const hot = new Map(), at = (n, side) => { const k = n.id + '|' + side; if (!hot.has(k)) hot.set(k, { n, side, ends: [] }); return hot.get(k).ends; };
  Object.entries(sides).forEach(([key, list]) => { sides[key] = list.filter(it => { const { e, n } = it, from = n === e.s && (e.s !== e.t || key.endsWith('|R')), port = from ? e.fromPort : e.toPort;
    if (port == null) return true;
    const leave = PORT_SIDE[from ? e.fromSide : e.toSide] || key.slice(-1), inner = e.inner === (from ? 'from' : 'to');
    e[from ? 'fs' : 'ts'] = leave; at(n, inner ? PORT_OPP[leave] : leave).push({ ...it, from, port, inner }); return false; }); });
  hot.forEach((H, k) => { (sides[k] || []).forEach(it => H.ends.push({ ...it, from: it.n === it.e.s && (it.e.s !== it.e.t || k.endsWith('|R')) })); delete sides[k]; });
  Object.keys(sides).forEach(k => { if (!sides[k].length) delete sides[k]; });
  // in order of node id, so a node's ends to a node whose id sorts earlier can follow where that node's ports were put (audit 39)
  const placed = new Map(), id = H => String(H.n.id);
  [...hot.values()].sort((a, b) => id(a) < id(b) ? -1 : id(a) > id(b) ? 1 : 0).forEach(H => spreadPorts(H, turned, placed, plain));
}
// ends whose far ends are level (two parts joined by several lines) tie on far. Ordered by their own ports' ranks alone (as up
// to 0.41), a side draws an X wherever the two types list their ports in opposite orders (audit 38), and following the far
// port's rank drew one where the far side had not put its ports in rank order (audit 39: one of them also had a line elsewhere).
// So the nodes are spread in order of id, and an end whose far end was already put on a parallel border follows where it was
// put; then its own port's rank; then, for two lines from one port to two ports of one part, the far ports' ranks (audit 39).
// Where that orders a side otherwise than the ranks alone, its ends are marked FOLLOWED and layoutTyped lays the view out the
// old way too (PORTS_PLAIN), keeping the one check() has less to say of
const FOLLOWED = Symbol('followed'), PORTS_PLAIN = Symbol('portsPlain');
function spreadPorts({ n, side, ends }, turned, placed, plain) {
  const v = side === 'L' || side === 'R', a0 = v ? n.y : n.x, len = v ? n.h : n.w, far = x => v ? x.other.y + x.other.h / 2 : x.other.x + x.other.w / 2;
  const remotePt = x => { if (!x.other || x.other === n) return null; const q = x.e.s === n ? x.e.p2 : x.e.p1; return q && (x.from ? x.e.toPort != null : x.e.fromPort != null) ? (v ? q[1] : q[0]) : null; };
  const per = (x, r) => Array.isArray(r) ? r[x.from ? 0 : 1] : r, least = x => { const m = per(x, x.e.portMin); return Number.isFinite(m) ? m : 0; };
  const at = x => { const p = x.other && x.other !== n && placed.get(x.e)?.[x.from ? 'to' : 'from']; return p && p.v === v ? p.c : null; };
  const rk = r => Number.isFinite(r) ? r : 1e9, own = x => rk(per(x, x.e.portRank)), farRank = x => rk(Array.isArray(x.e.portRank) ? x.e.portRank[x.from ? 1 : 0] : (x.port == null ? x.e.portRank : null));
  const follow = (a, b) => { const p = at(a), q = at(b), rp = remotePt(a), rq = remotePt(b);
    return (p != null && q != null ? p - q : 0) || own(a) - own(b) || farRank(a) - farRank(b) || (a.other === b.other && rp != null && rq != null ? rp - rq : 0); };
  const groups = [];
  ends.forEach(x => { const g = x.port != null && groups.find(o => o.port === x.port); if (g) g.ends.push(x); else groups.push({ port: x.port, ends: [x] }); });
  // three or more named lines inward from one port (a composite's delegations) sit 28 px apart, so each one's label keeps clear of
  // the next line: 10 px apart, the first one's label shut the second out of the gap between the parts, and it went round and crossed (audit 6)
  const pitch = f => f.filter(x => x.inner && x.e.label).length > 2 ? 28 : 10;
  // of a port's inward lines, two whose far ends are level (a part behind a part): the one farther off goes round the nearer one's part, so it
  // takes the outer place, the first on the low side of the lines' middle, the last on the high side
  const deep = x => v ? Math.abs(x.other.x + x.other.w / 2 - n.x) : Math.abs(x.other.y + x.other.h / 2 - n.y);
  const order = fw => { const t = fw ? follow : () => 0, byFar = (a, b) => (at(a) != null && at(b) != null && (a.e.inner || b.e.inner) ? at(a) - at(b) : 0) || far(a) - far(b) || t(a, b);
    const named = f => { const mid = f.reduce((a, x) => a + far(x), 0) / f.length;
      return f.sort((a, b) => far(a) - far(b) || (far(a) <= mid ? deep(b) - deep(a) : deep(a) - deep(b)) || t(a, b)); };
    return [...groups].sort((a, b) => a.at - b.at || (fw ? follow : (x, y) => own(x) - own(y))(a.ends[0], b.ends[0]))
      .map(g => ({ g, faces: [g.ends.filter(x => !x.inner).sort(byFar), named(g.ends.filter(x => x.inner).sort(byFar))] })); };
  groups.forEach(g => g.at = g.ends.reduce((a, x) => a + far(x), 0) / g.ends.length);
  const was = order(false), now = order(true), key = o => o.flatMap(({ faces }) => faces.flat()).map(x => ends.indexOf(x)).join();
  if (key(was) !== key(now)) ends.forEach(x => x.e[FOLLOWED] = true);
  (plain ? was : now).forEach(({ g, faces }, j) => { g.faces = faces; groups[j] = g; });
  groups.forEach(g => { g.need = g.port == null ? 2 : 2 + Math.max(...g.faces.map(f => pitch(f) * f.length));
    g.L = g.port == null ? 2 : Math.max(g.need, ...g.ends.map(least)); });
  let lo = a0 + 8, hi = a0 + len - 8, lo0 = lo;
  if (n.box) { const across = turned ? !v : v; // as layoutPass spreads a box's ends: below the title on a side, off the title and corners elsewhere
    const [rL, rR, rT, rB] = n.ring || [0, 0, 0, 0], r0 = v ? rT : rL, r1 = v ? rB : rR;
    const past = (hd, deco) => (across ? a0 + r0 + 40 + (n.headOff || 0) : Math.max(a0 + r0 + 20, turned && side === 'L' ? n.y + r0 + hd + 16 : -Infinity, ...(side === 'T' ? deco : []).map(([x, w]) => x + w + 8)));
    lo = past(n.hd, n.decoT); lo0 = n.decoFit ? past(n.hdFit, n.decoFit) : lo;
    // the side across from the title, of a box grown past its far end for its ports on its title's side: its ports centred on
    // the side as it was, in line with what the box holds (audit 76)
    hi = a0 + len - r1 - (across ? 16 : 20) - (n.grew > 0 && side === (turned ? 'R' : 'B') ? n.grew : 0); }
  // a box with a fit (layoutPass's boxEnd): its ports centred past the title it was sized for, as before, unless that puts them
  // under the title as drawn; then past that (audit 76)
  // (16 px apart where the side has the room: a port's name, 14 px high, goes between its line and the next port's; 8 px apart,
  // 20 from centre to centre, left a name no room by its own port, and the names of a side were stacked away from all of them.
  // A side with a port of a length of its own, portMin, a boundary event's, keeps 8 px: those carry no name beside them)
  const sum = groups.reduce((a, g) => a + g.L, 0), k = groups.length - 1, wide = groups.some(g => g.ends.some(x => least(x) > 0)) ? 8 : 16, spread = a => (k ? Math.max(4, Math.min(wide, (hi - a - sum) / k)) : 0);
  let gap = spread(lo0), s = (lo0 + hi - sum - gap * k) / 2;
  if (s < lo) { gap = spread(lo); s = (lo + hi - sum - gap * k) / 2; }
  if (sum + gap * k > (n.box ? hi - lo : len)) warn(`the ports on the ${Object.keys(PORT_SIDE).find(w => PORT_SIDE[w] === (turned ? SIDE_T[side] : side))} side of "${n.id}" do not fit it: they need ${Math.ceil(sum + gap * k)} px, it has ${Math.floor(n.box ? hi - lo : len)}`);
  const B = side === 'L' ? n.x : side === 'R' ? n.x + n.w : side === 'T' ? n.y : n.y + n.h;
  groups.forEach(g => { const box = v ? { x: B - 6, y: s, w: 12, h: g.L } : { x: s, y: B - 6, w: g.L, h: 12 };
    g.faces.forEach(face => face.forEach((x, j) => { const c = g.port == null ? s + 1 : s + (g.L - g.need) / 2 + 6 + pitch(face) * j;
      x.e[x.from ? 'p1' : 'p2'] = v ? [B, c] : [c, B]; if (g.port != null) x.e[x.from ? 'fpb' : 'tpb'] = { ...box };
      if (!placed.has(x.e)) placed.set(x.e, {}); placed.get(x.e)[x.from ? 'from' : 'to'] = { c, v }; }));
    s += g.L + gap; });
}
// A typed view's box as frameOf measured it with stage 2's 12 px of padding and 24 px of header room: its head grows the
// header room (turned: laid out down), its pad widens the padding on every side, and round grows it by √2 about its centre
// (above). None of them: the box as it was
TYPED.frame = (b, turned) => { const d = b.pad > 12 ? b.pad - 12 : 0, k = b.round ? Math.SQRT2 : 1, t = b.head > 0 ? b.head : 0;
  if (t) Object.assign(b, turned ? { x: b.x - t, w: b.w + t } : { y: b.y - t, h: b.h + t });
  if (!d && k === 1) return b;
  const w = (b.w + 2 * d) * k, h = (b.h + 2 * d) * k; return Object.assign(b, { x: b.x + (b.w - w) / 2, y: b.y + (b.h - h) / 2, w, h }); };

// A typed view's lines from a node to itself (risks.md F1): selfLoops' (layered.js), a map's too, and the room a port with
// several lines on one face needs, and the ends of lines that name a port (placePorts, above)
TYPED.loops = (loops, dg, o) => {
  const { byId, extraX, extraY, RG, CG, SEP, STUB, gapAfter } = o, LP = selfLoops(loops, dg, o);
  // a port with k lines on one face (5.1) needs k tracks between its stubs and the next column's (row's): room beside it. A
  // box's port: beside the column (row) of its cards its border faces, and its pad more
  const boxes = dg.containers || [], inBox = (id, seen = new Set()) => seen.has(id) ? [] : (seen.add(id), boxes.filter(f => f.id === id)
    .flatMap(f => [...(f.nodeIds || []).map(i => byId[i]).filter(Boolean), ...boxes.filter(c => c.parent === id).flatMap(c => inBox(c.id, seen))]));
  const busy = {}; (dg.edges || []).forEach(e => [[e.from, e.fromPort, e.fromSide, 'from'], [e.to, e.toPort, e.toSide, 'to']].forEach(([id, p, side, end]) => {
    if (p != null && e.inner !== end && PORT_SIDE[side]) { const k = id + '|' + PORT_SIDE[side] + '|' + p; busy[k] = (busy[k] || 0) + 1; } }));
  Object.entries(busy).forEach(([k, m]) => { const [id, side] = k.split('|'), ns = byId[id] ? [byId[id]] : inBox(id); if (m < 2 || !ns.length) return;
    const need = m * SEP + 2 * STUB + 8 + (byId[id] ? 0 : Math.max(12, ...boxes.filter(f => f.id === id).map(f => f.pad || 0))), at = x => ns.map(n => n[x]);
    if (side === 'R' || side === 'L') { const c = side === 'R' ? Math.floor(Math.max(...at('col'))) : Math.ceil(Math.min(...at('col'))) - 1; extraX[c] = Math.max(extraX[c] || 0, need - Math.max(CG, gapAfter[c] || 0)); }
    else { const r = side === 'B' ? Math.max(...at('row')) + .5 : Math.min(...at('row')) - .5; extraY[r] = Math.max(extraY[r] || 0, need - RG); } });
  return { ...LP, ports(pushSide, sides) { LP.ports(pushSide); if (sides) placePorts(sides, dg.turned, !!dg[PORTS_PLAIN]); } };
};

// a typed view's rows (stage 1 note §4): each as tall as its tallest node, a node on a half row counting toward both rows, and
// NH with none. With every node NH tall, the pitch is a map's. at(r): a row's top; ht(r): its height, a half row's the taller of its two
TYPED.rows = (dg, nodes, pitch, NH, RG) => {
  const rowH = {}, rowTop = {}; if (!dg.abs && nodes.length) {
    nodes.forEach(n => [Math.floor(n.row), Math.ceil(n.row)].forEach(k => { rowH[k] = Math.max(rowH[k] ?? 0, n.h); }));
    const r0 = Math.min(...Object.keys(rowH).map(Number)), r1 = Math.max(...Object.keys(rowH).map(Number));
    for (let k = r0, y = r0 * pitch; k <= r1 + 1; k++) { rowTop[k] = y; y += (rowH[k] ?? NH) + RG; } }
  // off(r, h): how far under its row's top a node h tall lies when centred on the row; on a part row, between its two rows' centre lines
  return { at: r => { const k = Math.floor(r), f = r - k; return rowTop[k] == null || rowTop[k + 1] == null ? r * pitch : rowTop[k] + f * (rowTop[k + 1] - rowTop[k]); },
    ht: r => Math.max(rowH[Math.floor(r)] ?? NH, rowH[Math.ceil(r)] ?? NH),
    off: (r, h) => { const k = Math.floor(r), f = r - k, a = rowH[k] ?? NH, b = f ? rowH[k + 1] ?? NH : a; return Math.max(0, (a + f * (b - a) - h) / 2); } };
};

// A view laid out down (turned): the labels of lines between one pair are wider than the 16 px between the lines, so the
// lines fan out in the gap between the pair's columns, each to a lane of its own that holds its label. Above the middle, the
// outer line turns nearer each node, so none crosses another; a group the gap or another node leaves no room for goes to the router
TYPED.fan = (free, { simplify, through, STUB, SEP, families = [], heads = [], nest = false }) => { const pairs = new Map(), lr = e => e.fs === 'R' ? [e.p1, e.p2] : [e.p2, e.p1]; let held = false;
  free.forEach(e => { const [l, r] = e.fs === 'R' ? [e.s, e.t] : [e.t, e.s], k = l.id + '\u0001' + r.id;
    if (/^(RL|LR)$/.test(e.fs + e.ts) && l.x + l.w < r.x) pairs.set(k, [...(pairs.get(k) || []), e]); });
  pairs.forEach(list => { if (list.length < 2 || !list.some(e => e.label || e.step != null)) return;
    list.sort((a, b) => lr(a)[0][1] - lr(b)[0][1]); if (list.some((e, i) => i && lr(e)[1][1] <= lr(list[i - 1])[1][1])) return;
    const bh = list.map(e => e.label || e.step != null ? labelW(e) : 0), gaps = bh.map((h, i) => i ? Math.max(SEP, (bh[i - 1] + h) / 2 + 6) : 0);
    const mid = list.reduce((a, e) => a + lr(e)[0][1] + lr(e)[1][1], 0) / (2 * list.length), lanes = [];
    gaps.reduce((y, g, i) => (lanes[i] = y + g), mid - gaps.reduce((a, g) => a + g, 0) / 2);
    // (lines that run level, each pair of neighbours no more than 2 px closer than their labels ask: they stay straight, each on
    // its ports' line. A retry loop's line back labelled "no", 24 px wide, asked 18 px of the 16 between the two lines' ports,
    // and each line was drawn with two 1 px steps)
    const level = list.every(e => lr(e)[0][1] === lr(e)[1][1]), own = list.map(e => lr(e)[0][1]);
    if (level && gaps.every((g, i) => !i || g <= own[i] - own[i - 1] + 2)) own.forEach((y, i) => { lanes[i] = y; });
    // each line's turn on each side: the k-th line turning towards its lane from the outside turns k SEP px past the stub
    // (nest: a state machine's) lines of the pair the side could not hold leave the same side past the fanned ones and go round
    // the far card: each takes a turn nearer that side than the fanned lines on its way (audit 39: laid out down, six to nine
    // transitions between a composite state and the state below it, the moved one turned where the outer fanned line did and crossed it)
    const ends = [list[0].fs === 'R' ? list[0].s : list[0].t, list[0].fs === 'R' ? list[0].t : list[0].s];
    const round = side => { const n = ends[side], sd = side ? 'L' : 'R', ys = list.map(e => lr(e)[side][1]), o = [0, 0];
      if (nest) free.forEach(e => { if (list.includes(e) || !((e.s === ends[0] && e.t === ends[1]) || (e.s === ends[1] && e.t === ends[0]))) return;
        const p = e.s === n && e.fs === sd ? e.p1 : e.t === n && e.ts === sd ? e.p2 : null; if (!p) return;
        if (p[1] < Math.min(...ys)) o[0]++; else if (p[1] > Math.max(...ys)) o[1]++; });
      return o; };
    let gave = false; const turns = side => { const at = [], o = round(side); if (o[0] || o[1]) gave = true; const up = list.map((e, i) => i).filter(i => lanes[i] < lr(list[i])[side][1]), down = list.map((e, i) => i).filter(i => lanes[i] >= lr(list[i])[side][1]).reverse();
      [up, down].forEach((g, u) => g.forEach((i, k) => { at[i] = lr(list[i])[side][0] + (side ? -1 : 1) * (STUB + (k + o[u]) * SEP); })); return at; };
    const xl = turns(0), xr = turns(1);
    if (Math.min(...xr) - Math.max(...xl) < 18 + 16) return;
    const pts = list.map((e, i) => { const [a, b] = lr(e), P = simplify([a, [xl[i], a[1]], [xl[i], lanes[i]], [xr[i], lanes[i]], [xr[i], b[1]], b]); return e.fs === 'R' ? P : P.reverse(); });
    // each lane keeps 4 px off every other card: the router's test lets a line run 2 px inside one, and a pair's second lane,
    // pushed out by the first's label, ran 1 px inside the card beyond the gap for its whole height (audit 20)
    if (list.some((e, i) => through(pts[i], e, -4))) return;
    // and each lane keeps off every box (a C4 boundary, a deployment node): it neither runs along a border (8 px, 40 px long:
    // check()'s test) nor crosses one, but where the box holds one end of it (audit 21)
    if (list.some((e, i) => families.some(f => fanBox(pts[i], f, e)))) return;
    // nor through a box's title (audit 25: a line out of a boundary ran up through "Shop [Software System]")
    if (list.some((e, i) => heads.some(h => pts[i].slice(1).some((b, k) => uhIn(pts[i][k], b, h))))) return;
    if (gave) held = true; list.forEach((e, i) => { Object.assign(e, { [OWN_ROUTE]: 'fan', fixed: pts[i], pts: pts[i], stubs: [], how: 'fan' }); free.splice(free.indexOf(e), 1); }); });
  return held; }; // (a turn held for a line round the far card: the layout took audit 38's ways, layoutTyped's PLAIN)

// a fanned path's trouble with box f: a run along one of its borders, or a crossing of one where f holds neither end or both
const fanIn = (f, n) => n.x >= f.x && n.y >= f.y && n.x + n.w <= f.x + f.w && n.y + n.h <= f.y + f.h;
const fanBox = (pts, f, e) => pts.slice(1).some((b, i) => { const a = pts[i], v = a[0] === b[0], c = v ? a[0] : a[1], p = v ? [a[1], b[1]] : [a[0], b[0]];
  const lo = Math.max(Math.min(...p), v ? f.y : f.x), hi = Math.min(Math.max(...p), v ? f.y + f.h : f.x + f.w);
  if (hi - lo > 40 && (v ? [f.x, f.x + f.w] : [f.y, f.y + f.h]).some(u => Math.abs(c - u) < 8)) return true;
  if (fanIn(f, e.s) !== fanIn(f, e.t)) return false;
  const inA = a[0] > f.x && a[0] < f.x + f.w && a[1] > f.y && a[1] < f.y + f.h, inB = b[0] > f.x && b[0] < f.x + f.w && b[1] > f.y && b[1] < f.y + f.h;
  return inA !== inB || (!inA && (v ? c > f.x && c < f.x + f.w && Math.min(...p) < f.y && Math.max(...p) > f.y + f.h : c > f.y && c < f.y + f.h && Math.min(...p) < f.x && Math.max(...p) > f.x + f.w)); });

// a type's lines, each with its path: the model's, then those written inline in the edges of the views keep(view) takes (model.md)
function typedLines(model, keep) {
  const arr = x => (Array.isArray(x) ? x : []), es = arr(model && model.edges), seen = new Set(es), out = es.map((e, i) => [e, `edges[${i}]`]);
  arr(model && model.views).forEach((v, i) => { if (v && typeof v === 'object' && keep(v)) arr(v.edges).forEach((e, k) => { if (e && typeof e === 'object' && !seen.has(e)) { seen.add(e); out.push([e, `views[${i}].edges[${k}]`]); } }); });
  return out;
}
// the lines a type derived in the model before a diff and no longer draws (audit 47: a C4 implied line, a requirement's
// containment, from an element that moved to another owner): view.diffMarks.gone, as diff() writes it, read as hostile. Each
// between two shapes the view draws (ids: the drawn ids), its geometry id one no element takes ('->' in it, model.md rule 5)
// and no line of the view's own (taken): { id, from, to, label }, the label text only
function goneLines(view, ids, taken) {
  const d = view && typeof view.diffMarks === 'object' && view.diffMarks ? view.diffMarks.gone : null, seen = new Set();
  return (Array.isArray(d) ? d : []).filter(x => x && typeof x === 'object' && typeof x.id === 'string' && x.id.includes('->') && !taken.has(x.id) && !seen.has(x.id)
    && typeof x.from === 'string' && typeof x.to === 'string' && x.from !== x.to && ids.has(x.from) && ids.has(x.to) && seen.add(x.id))
    .map(x => ({ id: x.id, from: x.from, to: x.to, ...(typeof x.label === 'string' && x.label ? { label: x.label } : {}) }));
}
/** Indexes non-top-level endpoints (nested members, edges, fragments, timeline items, and view container boxes) absent from topIds. */
function extraEnds(model, topIds, view) {
  const obj = x => x !== null && typeof x === 'object' && !Array.isArray(x), arr = x => (Array.isArray(x) ? x : []);
  const at = new Map(), mem = new Set(), edge = new Set(), frag = new Set(), allBoxes = new Map(), viewBoxes = new Map(), seen = new Set();
  const walk = (x0, owner, tag) => {
    for (const s = [[x0, owner, tag]]; s.length;) {
      const [x, up, kindTag] = s.pop();
      if (!obj(x) || seen.has(x)) continue;
      seen.add(x);
      if (typeof x.id === 'string' && !topIds.has(x.id) && !at.has(x.id)) {
        at.set(x.id, x);
        if (up) mem.add(x.id);
        else if (kindTag === 'edge') edge.add(x.id);
        else if (kindTag === 'frag') frag.add(x.id);
      }
      const ms = arr(x.members);
      for (let j = ms.length - 1; j >= 0; j--) if (j in ms) s.push([ms[j], x, 'mem']);
    }
  };
  arr(model && model.nodes).forEach(n => walk(n, null, 'node'));
  arr(model && model.edges).forEach(e => { if (obj(e) && e.type != null) walk(e, null, 'edge'); });
  const views = arr(model && model.views), vi = views.indexOf(view);
  const putView = (v, key) => {
    if (!obj(v)) return;
    const vb = new Map();
    arr(v.containers).forEach(c => {
      if (obj(c) && typeof c.id === 'string') {
        if (!allBoxes.has(c.id)) allBoxes.set(c.id, c);
        if (!vb.has(c.id)) vb.set(c.id, c);
      }
    });
    viewBoxes.set(key, vb);
    if (v.diagram == null || v.diagram === 'map') return;
    arr(v.nodes).forEach(n => walk(n, null, 'node'));
    arr(v.edges).forEach(e => walk(e, null, 'edge'));
    arr(v.fragments).forEach(f => walk(f, null, 'frag'));
    if (obj(v.timeline)) ['changes', 'constraints'].forEach(k => arr(v.timeline[k]).forEach(c => walk(c, null, 'frag')));
  };
  views.forEach((v, idx) => putView(v, idx));
  if (obj(view) && vi < 0) putView(view, -1);
  return { at, mem, edge, frag, allBoxes, viewBoxes };
}
export { VIEW_GEO, VIEW_PAINT, extraEnds, geometryKey, goneLines, layoutTyped, typedLines };
