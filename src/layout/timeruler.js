import { brLines, textW, widest } from '../core/text.js';
import { r2 } from '../draw/shapes.js';

/* ---------- the time ruler (work package 6.4, notes/stage-6.md §6) ----------
   layoutTimeRuler(input) -> out, the geometry of a timing view: no DOM, no model, in layoutTimeAxis's contract (sizes come
   in measured by the type, problems go out, never warn(); slots for the gestures). Time here is a quantity, not an order:
   x is linear in it, one base for every lane (§6.3). Only lib/umlimator-all.js holds this file.

   input = {
     lanes: [{ id, name: { w, h }, form: 'states' | 'values', rows: [{ state, w }],   lifelines, top to bottom; rows: the
              changes: [{ id, at, state, w, n }] }],                                 states, top first (values: []); a
                                                                                     change's w: its text's width, n: its lines
     messages: [{ id, from, to, sentAt, receivedAt, w, h }],                          from, to: lane ids; w, h: the label
     constraints: [{ id, kind: 'duration' | 'time', from, to, w, h }],                from, to: change ids (time: from only)
     unit,                                                                            text or null
   }
   out = { lanes: [{ id, x, y, w, h, name: { x, y }, rows: [{ state, y }], strip: { y, h } }],
           steps: [{ lane, pts }], bands: [{ lane, h, segs: [{ x0, x1, text, cut }] }], changes: [{ id, x, y, w, h }],
           lines: [{ id, pts, lbl }], marks: [{ id, kind, pts, lbl }],
           ruler: { y, x0, x1, ticks: [{ t, x, major, label }], unit }, slots: [{ index, x, y, parent, after, t }],
           scale: { t0, t1, k, step }, bounds, problems }
   A lane's rows: its states', then one per state its changes name that the lane does not list (drawn at the bottom; the
   type's change-state says it). Changes are drawn by `at`; two on one lane at one instant: the one whose id sorts last
   (the type's change-instant says it); the other gets no hit box, and a constraint on it is on the one drawn. A step
   line starts at a lane's first change; a band segment's text is null under 16 px, and `cut` when the text (cut at
   160 px) and 12 px do not fit it: the type fits it to x1 - x0 - 12. A duration mark's pts run up the extension line at
   its earlier change, along the dimension line, up the other: [a, b, c, d], the arrows on b and c, its label on the
   line; a time mark's are its 6 px tick, its label to the right, bottoms level. A strip's level is 20 px, or its tallest
   label and 4 px. Ticks start at the first minor tick at or after t0. Slots: on each lane one at every minor tick (a
   fifth of the step); index: how many of the lane's drawn changes are at or before t, after: the last of them.
   Problems: { level, rule, message, ids }: timing-dense (the plot at its 4,800 px cap and changes still under 12 px
   apart, or values cut), timing-label (a message label that meets a step, a value or a label within its sender's lane's
   height), and an item not drawn (a time past ±1e300, an end that is not here, a constraint kind not known). */

const TR = {
  edge: 16, pad: 8, cut: 160, // the margin; a column's padding each side; the widest name and value text
  row: 24, above: 12, band: 24, rl: 13, // a state row's pitch; above the first row and below the last; a value band's height; each
  // line more a state's or the unit's text the author broke takes (a row's pitch grown by it, audit 26)
  gap: 12, room: 12, bare: 16, // two changes' least distance; a value's room in its segment; a segment too short for text
  plot: 480, max: 4800, tick: 64, font: 10, // the plot's least and greatest width; majors' least distance; their labels' size
  lift: 4, level: 20, hit: 12, mark: 6, ruler: 28, // a label over its line, and each move; a strip's level; a change's hit width; a tick; the ruler's height
  head: 12, // a message's arrowhead: the end of its line its own label keeps off
};

const trArr = x => (Array.isArray(x) ? x : []);
const trNum = x => (Number.isFinite(x) ? x : 0);
const trLines = r => Math.max(1, Math.floor(trNum(r.n))); // n: a state's or a value's text's lines, 1 when not given
const trTime = t => Number.isFinite(t) && Math.abs(t) <= 1e300; // past it the span, a step or t1 + a step is no number
const trNice = x => Number(x.toPrecision(12));
const trFmt = (t, s) => (Math.round(t / s) * s).toFixed(Math.max(0, -Math.floor(Math.log10(s) + 1e-9)));
const trMeets = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const TR_BIN = 64;
function trAddObst(bins, o) {
  const it = { x: o.x, y: o.y, w: o.w, h: o.h, st: 0 };
  const b0 = Math.floor(o.x / TR_BIN), b1 = Math.floor((o.x + o.w) / TR_BIN);
  for (let b = b0; b <= b1; b++) { let arr = bins.m.get(b); if (!arr) bins.m.set(b, arr = []); arr.push(it); }
}
function trHits(bins, o) {
  const b0 = Math.floor(o.x / TR_BIN), b1 = Math.floor((o.x + o.w) / TR_BIN), gen = ++bins.st;
  for (let b = b0; b <= b1; b++) {
    const arr = bins.m.get(b); if (!arr) continue;
    for (let i = 0; i < arr.length; i++) {
      const x = arr[i];
      if (x.st !== gen) { x.st = gen; if (trMeets(o, x)) return true; }
    }
  }
  return false;
}
function trSegIn(a, b, r) {
  const rx2 = r.x + r.w, ry2 = r.y + r.h;
  if (!(Math.max(a[0], b[0]) > r.x && Math.min(a[0], b[0]) < rx2 && Math.max(a[1], b[1]) > r.y && Math.min(a[1], b[1]) < ry2)) return false;
  if (a[0] === b[0] || a[1] === b[1]) return true;
  let t0 = 0, t1 = 1;
  const dx = b[0] - a[0], dy = b[1] - a[1];
  let t = (a[0] - r.x) / -dx; if (-dx < 0) { if (t > t0) t0 = t; } else if (t < t1) t1 = t;
  t = (rx2 - a[0]) / dx; if (dx < 0) { if (t > t0) t0 = t; } else if (t < t1) t1 = t;
  if (t0 >= t1) return false;
  t = (a[1] - r.y) / -dy; if (-dy < 0) { if (t > t0) t0 = t; } else if (t < t1) t1 = t;
  t = (ry2 - a[1]) / dy; if (dy < 0) { if (t > t0) t0 = t; } else if (t < t1) t1 = t;
  return t0 < t1;
}

function layoutTimeRuler(input = {}) {
  const problems = [], say = (level, rule, message, ids) => problems.push({ level, rule, message, ids });
  const unit = input.unit == null || input.unit === '' ? null : String(input.unit);

  // ---- each lane's changes in time order, one per instant (§7.2's change-instant): the id that sorts last
  const byId = new Map(), lanes = trArr(input.lanes).map((ln, j) => {
    const all = trArr(ln.changes).filter(c => trTime(c.at) || (say('error', 'change-time', `change ${c.id}: its time is not a number within ±1e300: not drawn`, [c.id]), false))
      .sort((a, b) => a.at - b.at || (String(a.id) < String(b.id) ? -1 : String(a.id) > String(b.id) ? 1 : 0));
    const cs = all.filter((c, i) => !(all[i + 1] && all[i + 1].at === c.at)), L = { ln, j, form: ln.form === 'values' ? 'values' : 'states', cs };
    for (let i = all.length - 1, d; i >= 0; i--) { if (!all[i + 1] || all[i + 1].at !== all[i].at) d = all[i]; byId.set(all[i].id, { L, c: d }); } // a skipped id: the change drawn at its instant
    return L; });
  const laneOf = new Map(lanes.map(L => [L.ln.id, L]));
  const msgs = trArr(input.messages).filter(m => {
    if (!laneOf.has(m.from) || !laneOf.has(m.to)) say('error', 'message-ends', `message ${m.id}: ${laneOf.has(m.from) ? m.to : m.from} is not a lifeline here: not drawn`, [m.id]);
    else if (!trTime(m.sentAt) || !trTime(m.receivedAt)) say('error', 'change-time', `message ${m.id}: its times are not numbers within ±1e300: not drawn`, [m.id]);
    else return true;
    return false; });

  // ---- the scale (§6.3): k the least px per unit that keeps changes 12 px apart, values in their segments and the plot
  // 480 px wide, capped at 4,800; t1 the latest time and half a step; the step the least 1, 2 or 5 × 10ⁿ 64 px apart
  let t0 = 0, tMax = 0;
  const time = t => { if (t < t0) t0 = t; if (t > tMax) tMax = t; };
  lanes.forEach(L => L.cs.forEach(c => time(c.at))); msgs.forEach(m => { time(m.sentAt); time(m.receivedAt); });
  const vw = c => Math.min(TR.cut, trNum(c.w)) + TR.room, top = tMax - t0 >= 1e-90 ? tMax : t0 + 1; // all at one instant (or within 1e-90, past toFixed's digits): one unit
  let need = 0;
  lanes.forEach(L => L.cs.forEach((c, i) => { const n = L.cs[i + 1]; if (n) need = Math.max(need, TR.gap / (n.at - c.at), L.form === 'values' ? vw(c) / (n.at - c.at) : 0); }));
  const stepOf = k => { const wide = s => Math.max(textW(trFmt(t0, s), TR.font), textW(trFmt(tMax + s, s), TR.font)) + TR.gap;
    for (let n = Math.floor(Math.log10(TR.tick / k)) - 1; ; n++) for (const m of [1, 2, 5]) { const s = trNice(m * 10 ** n); if (s * k >= TR.tick && s * k >= wide(s)) return s; } };
  const endOf = (k, s) => {
    let end = Math.max(top, tMax + s / 2);
    for (const L of lanes) if (L.form === 'values' && L.cs.length) { const c = L.cs[L.cs.length - 1]; end = Math.max(end, c.at + vw(c) / k); }
    return end;
  };
  const kOf = t1 => Math.min(Math.max(need, TR.plot / (t1 - t0)), TR.max / (t1 - t0));
  let k = kOf(top), step, t1;
  for (let n = 0; n < 40; n++) { step = stepOf(k); t1 = endOf(k, step); const kk = kOf(t1); if (kk === k) break; k = kk; }
  step = stepOf(k); t1 = endOf(k, step);
  if ((t1 - t0) * k > TR.max) { k = TR.max / (t1 - t0); step = stepOf(k); } // not settled in 40 rounds: the cap holds
  let nameW = 0; for (const L of lanes) nameW = Math.max(nameW, trNum((L.ln.name || {}).w));
  const name = Math.min(TR.cut, nameW) + 2 * TR.pad;

  // ---- each lane's rows, height, and the strip its constraints need
  lanes.forEach(L => {
    const lines = trLines;
    L.rows = L.form === 'values' ? [] : trArr(L.ln.rows).map(r => ({ state: r.state, w: trNum(r.w), n: lines(r) }));
    const listed = new Set(L.rows.map(r => r.state));
    L.cs.forEach(c => { if (L.form === 'states' && !listed.has(c.state)) { listed.add(c.state); L.rows.push({ state: c.state, w: trNum(c.w), n: lines(c) }); } });
    // each row's level, from the lane's top: its pitch's middle, a row of one line 24 px (TR.row) apart
    let at = 0; L.at = new Map(); L.rows.forEach(r => { const p = TR.row + (r.n - 1) * TR.rl; if (!L.at.has(r.state)) L.at.set(r.state, at + p / 2); at += p; });
    const nh = trNum((L.ln.name || {}).h) + 2 * TR.pad;
    let maxL = 1; for (const c of L.cs) maxL = Math.max(maxL, lines(c));
    L.bh = TR.band + (maxL - 1) * TR.rl; // a values band, grown a line for each its tallest value's text has more (audit 27)
    L.h = Math.max(nh, L.form === 'values' ? L.bh + 2 * TR.above : L.rows.length ? at : TR.row);
    L.levels = []; L.lh = []; L.marks = []; });
  let states = 0; for (const L of lanes) for (const r of L.rows) states = Math.max(states, r.w);
  const X0 = TR.edge + name + (states ? states + 2 * TR.pad : 0);
  // Auto-Break piecewise time axis when linear TR.max cap cannot separate dense bursts by TR.gap / value width.
  const rulerBreaks = [];
  let xOf = t => X0 + (t - t0) * k, X1 = xOf(t1), bpT = null, bpX = null;
  const needLinear = need * (t1 - t0);
  if (input.autoBreak && needLinear > TR.max + 1e-6 && tMax > t0) {
    const tsSet = new Set([t0, tMax]);
    lanes.forEach(L => L.cs.forEach(c => tsSet.add(c.at)));
    msgs.forEach(m => { tsSet.add(m.sentAt); tsSet.add(m.receivedAt); });
    const ts = [...tsSet].sort((a, b) => a - b);
    const minPx = new Float64Array(Math.max(1, ts.length - 1));
    const idxOf = new Map(); ts.forEach((t, i) => idxOf.set(t, i));
    lanes.forEach(L => L.cs.forEach((c, i) => {
      const n = L.cs[i + 1]; if (!n) return;
      const i0 = idxOf.get(c.at), i1 = idxOf.get(n.at);
      if (i1 > i0) {
        const req = Math.max(TR.gap, L.form === 'values' ? vw(c) : 0);
        if (i1 === i0 + 1) minPx[i0] = Math.max(minPx[i0], req);
        else { const per = req / (i1 - i0); for (let j = i0; j < i1; j++) minPx[j] = Math.max(minPx[j], per); }
      }
    }));
    const rawW = new Float64Array(ts.length - 1);
    let minSum = 0;
    for (let i = 0; i < ts.length - 1; i++) {
      const req = Math.max(2, minPx[i]);
      rawW[i] = req;
      minSum += req;
    }
    // Distribute remaining plot width up to TR.max proportionally, compressing wide idle spans with rulerBreaks
    const budget = Math.max(minSum, TR.max);
    const extra = Math.max(0, budget - minSum);
    let dtSum = 0;
    for (let i = 0; i < ts.length - 1; i++) dtSum += Math.sqrt(Math.max(0, ts[i + 1] - ts[i]));
    bpT = [ts[0]]; bpX = [X0];
    let curX = X0;
    const baseSlope = (tMax - t0) > 0 ? Math.min(TR.max / (tMax - t0), need || TR.plot / (tMax - t0)) : 1;
    for (let i = 0; i < ts.length - 1; i++) {
      const dt = ts[i + 1] - ts[i];
      const add = dtSum > 0 ? extra * (Math.sqrt(Math.max(0, dt)) / dtSum) : 0;
      const dx = Math.max(rawW[i], Math.min(TR.tick * 1.5, rawW[i] + add));
      if (dt * baseSlope > dx * 1.6 && dt > step * 0.5) {
        rulerBreaks.push({ t0: ts[i], t1: ts[i + 1], x0: r2(curX), x1: r2(curX + dx) });
      }
      curX += dx;
      bpT.push(ts[i + 1]); bpX.push(curX);
    }
    const tailNeed = lanes.reduce((mx, L) => {
      if (L.form !== 'values' || !L.cs.length) return mx;
      const c = L.cs[L.cs.length - 1]; return Math.max(mx, vw(c));
    }, TR.gap);
    X1 = curX + Math.max(tailNeed, TR.tick * 0.6);
    xOf = t => {
      if (!bpT || bpT.length < 2) return X0 + (t - t0) * k;
      if (t <= bpT[0]) return bpX[0];
      const last = bpT.length - 1;
      if (t >= bpT[last]) return bpX[last] + (t1 > tMax ? ((t - tMax) / (t1 - tMax)) * (X1 - bpX[last]) : 0);
      let lo = 0, hi = last - 1;
      while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (bpT[mid] <= t) lo = mid; else hi = mid - 1; }
      const dt = bpT[lo + 1] - bpT[lo];
      return dt > 0 ? bpX[lo] + ((t - bpT[lo]) / dt) * (bpX[lo + 1] - bpX[lo]) : bpX[lo];
    };
  }

  const marks = trArr(input.constraints).filter(c => {
    if (c.kind !== 'time' && c.kind !== 'duration') { say('error', 'constraint-kind', `constraint ${c.id}: its kind ${c.kind} is not duration or time: not drawn`, [c.id]); return false; }
    const a = byId.get(c.from), b = c.kind === 'time' ? a : byId.get(c.to);
    if (!a || !b) { say('error', 'constraint-ends', `constraint ${c.id}: ${a ? c.to : c.from} is not a change here: not drawn`, [c.id]); return false; }
    const lo = a.c.at <= b.c.at ? a : b, hi = lo === a ? b : a, L = a.L.j >= b.L.j ? a.L : b.L, w = trNum(c.w), h = trNum(c.h);
    const xa = xOf(lo.c.at), xb = xOf(hi.c.at), cx = (xa + xb) / 2;
    const it = c.kind === 'time' ? { c, a, x0: xa - TR.mark / 2, x1: xa + TR.mark / 2 + TR.lift + w, w, h } : { c, a: lo, b: hi, x0: Math.min(xa, cx - w / 2), x1: Math.max(xb, cx + w / 2), w, h };
    L.marks.push(it); return true; });
  lanes.forEach(L => L.marks.slice().sort((p, q) => p.x0 - q.x0 || (String(p.c.id) < String(q.c.id) ? -1 : 1)).forEach(it => { // greedy, by start
    let v = L.levels.findIndex(end => end + TR.mark <= it.x0); if (v < 0) { v = L.levels.length; L.levels.push(0); }
    L.levels[v] = it.x1; L.lh[v] = Math.max(L.lh[v] || TR.level, trNum(it.h) + TR.lift); it.v = v; })); // a level as tall as its labels, 20 px at least

  // ---- down the page: lanes, their strips, the ruler
  let y = TR.edge;
  lanes.forEach(L => { L.y = y; L.mid = y + L.h / 2; y += L.h; L.sy = y;
    L.top = L.lh.map((h, v) => L.lh.slice(0, v).reduce((s, x) => s + x, 0)); L.sh = L.lh.length ? L.lh.reduce((s, x) => s + x, 0) + TR.lift : 0; y += L.sh; });
  const rulerY = y + TR.pad;
  const rowY = (L, s) => L.y + (L.at.has(s) ? L.at.get(s) : TR.above - TR.row); // a state no row holds (every change's has one) a row above the first, as before
  const lvl = (L, c) => (L.form === 'values' ? L.mid : rowY(L, c.state));
  const levelAt = (L, t) => { let c = null; for (const d of L.cs) { if (d.at > t) break; c = d; } return c ? lvl(L, c) : L.mid; };

  // ---- steps, bands, the changes' hit boxes
  const steps = [], bands = [], changes = [], obst = [], dense = new Set();
  lanes.forEach(L => {
    const pts = [], segs = [], cs = L.cs;
    cs.forEach((c, i) => { const x = xOf(c.at), yc = lvl(L, c), yp = i ? lvl(L, cs[i - 1]) : yc, n = cs[i + 1];
      if (n && xOf(n.at) - x < TR.gap - 1e-6) dense.add(n.id);
      if (L.form === 'values') { const x1 = n ? xOf(n.at) : X1, cut = x1 - x < vw(c) - 1e-6;
        if (cut) dense.add(c.id);
        segs.push({ x0: x, x1, text: x1 - x < TR.bare ? null : c.state ?? '', cut: cut || trNum(c.w) > TR.cut });
        if (x1 - x >= TR.bare) { const tw = Math.min(TR.cut, trNum(c.w), x1 - x - TR.room), th = 14 + (trLines(c) - 1) * TR.rl; obst.push({ x: (x + x1 - tw) / 2, y: L.mid - th / 2, w: tw, h: th }); if (input.staggeredLabels && x1 - x > 12) obst.push({ x: x + 6, y: L.mid - 7, w: x1 - x - 12, h: 14 }); }
        changes.push({ id: c.id, x: x - TR.hit / 2, y: L.mid - L.bh / 2, w: TR.hit, h: L.bh }); return; }
      if (i) pts.push([x, yp]); pts.push([x, yc]);
      const h = Math.max(TR.hit, Math.abs(yc - yp));
      changes.push({ id: c.id, x: x - TR.hit / 2, y: (yc + yp) / 2 - h / 2, w: TR.hit, h }); });
    if (L.form === 'values') { if (segs.length) bands.push({ lane: L.ln.id, h: L.bh, segs }); return; }
    if (!cs.length) return;
    pts.push([X1, lvl(L, cs[cs.length - 1])]);
    steps.push({ lane: L.ln.id, pts });
    pts.slice(1).forEach((q, i) => { const p = pts[i]; obst.push({ x: Math.min(p[0], q[0]), y: Math.min(p[1], q[1]), w: Math.abs(q[0] - p[0]) || (input.staggeredLabels ? .01 : 0), h: Math.abs(q[1] - p[1]) || (input.staggeredLabels ? .01 : 0) }); }); });
  // a duplicate at one instant is not dense: it is skipped, and the type's change-instant says so
  if (dense.size) say('warning', 'timing-dense', `the ruler is at its ${TR.max} px cap: ${dense.size} change${dense.size > 1 ? 's are' : ' is'} closer than ${TR.gap} px to the one before, or ${dense.size > 1 ? 'have their values' : 'has its value'} cut`, [...dense].sort());

  // ---- constraints in their strips (§6.6), placed before the messages, whose labels then keep off theirs
  const outMarks = lanes.flatMap(L => L.marks.map(it => {
    const yl = L.sy + L.top[it.v] + L.lh[it.v] - TR.lift; // the dimension line, or the tick's middle; its label on it
    if (it.c.kind === 'time') { const x = xOf(it.a.c.at);
      return { id: it.c.id, kind: 'time', pts: [[x, yl - TR.mark / 2], [x, yl + TR.mark / 2]], lbl: { x: x + TR.mark / 2 + TR.lift, y: yl + TR.mark / 2 - it.h, w: it.w, h: it.h } }; }
    const xa = xOf(it.a.c.at), xb = xOf(it.b.c.at);
    return { id: it.c.id, kind: 'duration', pts: [[xa, lvl(it.a.L, it.a.c)], [xa, yl], [xb, yl], [xb, lvl(it.b.L, it.b.c)]], lbl: { x: (xa + xb) / 2 - it.w / 2, y: yl - it.h, w: it.w, h: it.h } }; }))
    .map(o => ({ ...o, pts: o.pts.map(p => p.map(r2)), lbl: { x: r2(o.lbl.x), y: r2(o.lbl.y), w: r2(o.lbl.w), h: r2(o.lbl.h) } }));
  const obstBins = { m: new Map(), st: 0 };
  obst.forEach(o => trAddObst(obstBins, o));
  outMarks.forEach(o => { obst.push(o.lbl); trAddObst(obstBins, o.lbl); });
  if (input.staggeredLabels) {
    trAddObst(obstBins, { x: 0, y: 0, w: X0 + 2, h: Math.max(1, rulerY + TR.ruler + 24) });
    trAddObst(obstBins, { x: X0, y: rulerY - 2, w: Math.max(1, X1 - X0), h: TR.ruler + 4 });
  }

  // ---- messages: straight from the sender's level at sentAt to the receiver's at receivedAt; each label 4 px over its
  // middle, placed cleanly using staggered lanes/horizontal offsets without colliding with steps, values, labels, or other message edges.
  const msgPts = msgs.map(m => {
    const A = laneOf.get(m.from), B = laneOf.get(m.to);
    return [A, B, [xOf(m.sentAt), levelAt(A, m.sentAt)], [xOf(m.receivedAt), levelAt(B, m.receivedAt)]];
  });
  const segBins = new Map();
  msgPts.forEach(([, , p, q], idx) => {
    const b0 = Math.floor(Math.min(p[0], q[0]) / TR_BIN), b1 = Math.floor(Math.max(p[0], q[0]) / TR_BIN);
    for (let b = b0; b <= b1; b++) { let arr = segBins.get(b); if (!arr) segBins.set(b, arr = []); arr.push([idx, p, q]); }
  });
  const segStamp = new Int32Array(msgPts.length);
  let segGen = 0;
  const segL = { x: 0, y: 0, w: 1, h: 1 };
  const hitsSeg = (lbl, selfIdx) => {
    segL.x = lbl.x + 1; segL.y = lbl.y + 1; segL.w = Math.max(1, lbl.w - 2); segL.h = Math.max(1, lbl.h - 2);
    const b0 = Math.floor(segL.x / TR_BIN), b1 = Math.floor((segL.x + segL.w) / TR_BIN), gen = ++segGen;
    for (let b = b0; b <= b1; b++) {
      const arr = segBins.get(b); if (!arr) continue;
      for (let i = 0; i < arr.length; i++) {
        const it = arr[i], idx = it[0];
        if (idx === selfIdx || segStamp[idx] === gen) continue;
        segStamp[idx] = gen;
        if (trSegIn(it[1], it[2], segL)) return true;
      }
    }
    return false;
  };
  const padLbl = { x: 0, y: 0, w: 0, h: 0 };
  const lines = msgs.map((m, mIdx) => {
    const [A, B, p, q] = msgPts[mIdx];
    const w = trNum(m.w), h = trNum(m.h), xMid = r2((p[0] + q[0]) / 2 - w / 2), y0 = r2((p[1] + q[1]) / 2 - TR.lift - h);
    const lbl = { x: xMid, y: y0, w: r2(w), h: r2(h) };
    // the line's own arrowhead: its last 12 px (half the line, of a shorter one) and 4 px round them. A label 4 px over the
    // middle of a line under 48 px tall lay on it
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, hl = Math.min(TR.head, len / 2), hx = q[0] - (q[0] - p[0]) * hl / len, hy = q[1] - (q[1] - p[1]) * hl / len;
    const head = { x: Math.min(q[0], hx) - 4, y: Math.min(q[1], hy) - 4, w: Math.abs(q[0] - hx) + 8, h: Math.abs(q[1] - hy) + 8 };
    const hits = () => {
      if (!w || !h) return false;
      if (input.staggeredLabels) {
        if (lbl.x < X0 + 1 || trMeets(lbl, head)) return true;
        padLbl.x = lbl.x - 0.5; padLbl.y = lbl.y - 0.5; padLbl.w = lbl.w + 1; padLbl.h = lbl.h + 1;
        return trHits(obstBins, padLbl) || hitsSeg(lbl, mIdx);
      }
      return trHits(obstBins, lbl);
    };
    // 1. Classic upward climb within A.h
    while (hits() && y0 - lbl.y + TR.lift <= A.h) lbl.y = r2(lbl.y - TR.lift);
    // a climb that ends past the top end of its own line (more than the 4 px a label sits over a line) has left the line: the
    // search below starts again from the middle and takes the nearest clear place, beside the line before over its end
    if (input.staggeredLabels && lbl.y < y0 && lbl.y + h < Math.min(p[1], q[1]) - TR.lift - 1e-6) lbl.y = y0;
    // 2. Staggered lane search (up/down/horizontal) when enabled, else legacy timing-label warning
    if (hits()) {
      let placed = false;
      if (input.staggeredLabels) {
        const dxs = [0, -w * 0.65, w * 0.65, -w * 1.35, w * 1.35, -w * 2.1, w * 2.1, -w * 3.0, w * 3.0, -w * 4.0, w * 4.0];
        const maxDist = Math.max(48 * TR.lift, A.h + B.h + 420);
        const coarse = Math.max(TR.lift * 2, Math.ceil(h * 0.75));
        const offsets = [0];
        for (let s = 1; s <= 12 && s * TR.lift <= maxDist; s++) offsets.push(s * TR.lift);
        for (let d = 12 * TR.lift + coarse; d <= maxDist; d += coarse) offsets.push(d);
        outer: for (let stepIdx = 0; stepIdx < offsets.length; stepIdx++) {
          const dOff = offsets[stepIdx];
          const dys = dOff === 0 ? [0] : [-dOff, dOff];
          for (const dy of dys) {
            const cy = r2(y0 + dy);
            for (const dx of dxs) {
              const cx = r2(xMid + dx);
              if (cx < X0 + 1) continue;
              lbl.x = cx;
              lbl.y = cy;
              if (!hits()) { placed = true; break outer; }
            }
          }
        }
        if (!placed) {
          // Guaranteed clear slot above the top lane or below the ruler if the message fan fills the entire body
          const bandsY = [TR.edge - h - TR.lift, rulerY + TR.ruler + TR.lift];
          outer2: for (let k = 0; k < 20; k++) {
            for (const by of [bandsY[1] + k * (h + TR.lift), bandsY[0] - k * (h + TR.lift)]) {
              const cy = r2(by);
              for (const dx of [0, -w * 1.1, w * 1.1, -w * 2.2, w * 2.2, -w * 3.4, w * 3.4]) {
                const cx = r2(xMid + dx);
                if (cx < X0 + 1) continue;
                lbl.x = cx;
                lbl.y = cy;
                if (!hits()) { placed = true; break outer2; }
              }
            }
          }
        }
      }
      if (!placed) {
        lbl.x = xMid; lbl.y = y0;
        say('warning', 'timing-label', `message ${m.id}: its label meets a step, a value or a label within ${A.h} px above it`, [m.id]);
      }
    }
    obst.push(lbl); trAddObst(obstBins, lbl);
    return { id: m.id, pts: [p, q].map(pt => pt.map(r2)), lbl: { x: r2(lbl.x), y: r2(lbl.y), w: r2(w), h: r2(h) } }; });

  // ---- the ruler and the slots: a tick at every fifth of the step from the first at or after t0
  const minor = step / 5, ticks = [], slots = [];
  if (rulerBreaks.length && bpT) {
    const pushTick = (t, major) => {
      const x = r2(xOf(t));
      if (ticks.length && Math.abs(x - ticks[ticks.length - 1].x) < (major ? 20 : 6)) return;
      ticks.push({ t: trNice(t), x, major, label: major ? trFmt(t, step) : null });
    };
    const count = Math.ceil((t1 - t0) / minor);
    if (count <= 2000) {
      for (let i = Math.ceil(t0 / minor - 1e-9), e = Math.floor(t1 / minor + 1e-9); i <= e; i++) {
        pushTick(trNice(i * minor), i % 5 === 0);
      }
    } else {
      bpT.forEach((t, idx) => pushTick(t, idx % 5 === 0 || idx === bpT.length - 1));
    }
  } else {
    for (let i = Math.ceil(t0 / minor - 1e-9), e = Math.floor(t1 / minor + 1e-9); i <= e; i++) { const t = trNice(i * minor), major = i % 5 === 0;
      ticks.push({ t, x: r2(xOf(t)), major, label: major ? trFmt(t, step) : null }); }
  }
  lanes.forEach(L => { let n = 0;
    ticks.forEach(tk => { while (n < L.cs.length && L.cs[n].at <= tk.t) n++;
      slots.push({ index: n, x: tk.x, y: r2(L.mid), parent: L.ln.id, after: n ? L.cs[n - 1].id : null, t: tk.t }); }); });

  // ---- out
  // the room a lane's name has: 160 px (TR.cut), or more where the state names on the rows beside it are short: up to 12 px
  // before the widest of them (a name was cut at 160 px with 135 px free beside it)
  const nameCut = L => { const nh = trNum((L.ln.name || {}).h), top = L.y + (L.h - nh) / 2; let sw = 0;
    for (const r of L.rows) { const ry = rowY(L, r.state), half = 8 + (r.n - 1) * TR.rl / 2; if (ry + half > top && ry - half < top + nh) sw = Math.max(sw, r.w); }
    return Math.max(TR.cut, X0 - TR.pad - sw - TR.gap - TR.edge - TR.pad); };
  const outLanes = lanes.map(L => ({ id: L.ln.id, x: TR.edge, y: r2(L.y), w: r2(X1 - TR.edge), h: r2(L.h),
    name: { x: TR.edge + TR.pad, y: r2(L.y + (L.h - trNum((L.ln.name || {}).h)) / 2), cut: r2(nameCut(L)) }, rows: L.rows.map(r => ({ state: r.state, y: r2(rowY(L, r.state)) })),
    strip: { y: r2(L.sy), h: r2(L.sh) } }));
  const uls = unit == null ? [] : brLines(unit); // a unit the author broke: a line each, under the one before (audit 26)
  const last = ticks.filter(t => t.major).pop(), right = X1 + (last ? textW(last.label, TR.font) / 2 : 0) + (unit ? TR.lift + widest(uls, l => textW(l, TR.font)) : 0);
  let xMin = Math.min(right, X1), xMax = Math.max(right, X1), yMin = rulerY + TR.ruler + Math.max(0, uls.length - 1) * (TR.font + 2), yMax = yMin;
  const bound = b => { xMin = Math.min(xMin, b.x, b.x + b.w); xMax = Math.max(xMax, b.x, b.x + b.w); yMin = Math.min(yMin, b.y, b.y + b.h); yMax = Math.max(yMax, b.y, b.y + b.h); };
  lines.forEach(l => bound(l.lbl)); outMarks.forEach(o => bound(o.lbl));
  const bx0 = Math.min(0, xMin - TR.edge), by0 = Math.min(0, yMin - TR.edge);
  return {
    lanes: outLanes, steps: steps.map(s => ({ lane: s.lane, pts: s.pts.map(p => p.map(r2)) })),
    bands: bands.map(b => ({ lane: b.lane, h: b.h, segs: b.segs.map(s => ({ ...s, x0: r2(s.x0), x1: r2(s.x1) })) })),
    changes: changes.map(c => ({ id: c.id, x: r2(c.x), y: r2(c.y), w: c.w, h: r2(c.h) })), lines, marks: outMarks,
    ruler: { y: r2(rulerY), x0: r2(X0), x1: r2(X1), ticks, unit, breaks: rulerBreaks }, slots, scale: { t0, t1: trNice(t1), k, step },
    bounds: { x: r2(bx0), y: r2(by0), w: r2(xMax + TR.edge - bx0), h: r2(yMax + TR.edge - by0) }, problems,
  };
}

export { TR, layoutTimeRuler };
