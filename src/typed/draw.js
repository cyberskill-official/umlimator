import { TYPED, kindWord } from '../core/registry.js';
import { brLines, esc, fit, textW, widest, linesW, wrapLines, EDGE_BREAK, EDGE_LH } from '../core/text.js';
import { trimLine } from '../draw/lines.js';
import { SHAPE, boxOut, drawnPts, num, portsOn, r2 } from '../draw/shapes.js';
import { hasKey } from '../map/kinds.js';
import { isGone } from '../core/model.js';

/* What a typed view draws and a map never does (risks.md C5): the classifier shape, a typed line's ends and its end labels.
   Only lib/umlimator-all.js holds this file; it installs SHAPE.classifier and TYPED.lines (registry.js) as it loads. */

// ---- the classifier (1.5). Its drawing input, on a typed view's node (not the model: 1.9 fills it from the model and the
// view's present; a map never draws it): shape 'classifier'; label; type ('uml.Class', named in its accessible name);
// stereotypes [text], shown «…» over the name; abstract (the name in italics); underline (the name underlined: an instance, notes/stage-2.md §9.1); compartments [{ name, members }] in order
// ('attributes', 'operations', 'literals'), each member in the model's envelope ({ type, label, props }); collapsed
// [compartment names], hidden with no divider; rows: at most that many rows in a compartment, then "+k more" (stage 1 note §5);
// a compartment's title: true draws its name as its first row, centred and muted (SysML's named compartments, notes/milestone-3.md
// §7.1); ariaOwn: the accessible name in full, in place of the one built here (§6.1). No UML type sets either; aria, the
// type's own accessible name, wins over the one built here too (audit 30)
const CL = { pad: 8, name: 13, row: 11, st: 14, nl: 18, nlh: 16, rl: 15, gap: 5, empty: 10, minW: 96, maxW: 320 };
const VIS = { public: '+', private: '-', protected: '#', package: '~' };
// a member's row in UML's form, its «stereotypes» first: "+ total: Money [1]", "+ /count: Integer = 0", "+ place(at: Date): Order"; a literal's label
const obj = x => !!x && typeof x === 'object'; // an entry the classifier reads; null, text or a number is passed over
/* An operation's name and what follows it, one text for its row in the box (memberText) and for its text form, which the PDF's
   member tables and the editor read (TYPED.opSign: src/uml/class.js printMember). A name that ends with its own parameter
   list ("selfTest()", "place(at: Date): Order") is written as it is: no second list after it (it read "selfTest()()"), and
   what props.parameters holds is not written (TYPED.opOwn: validate() says so, src/map/codes.js); its return type follows
   unless the name ends with one. Any other name is followed by the list its parameters give. dir(a): a parameter's
   direction as the caller writes it (the box leaves out "in", UML's default) */
const OP_OWN = /\([^()]*\)\s*(:\s*\S.*)?$/;
function opSign(m, dir) { const p = obj(m.props) ? m.props : {}, has = x => x != null && x !== '', label = String(m.label ?? ''), own = OP_OWN.exec(label), ret = has(p.returnType) ? ': ' + p.returnType : '';
  if (own) return label + (own[1] ? '' : ret);
  return label + '(' + (Array.isArray(p.parameters) ? p.parameters : []).filter(a => obj(a) && !Array.isArray(a)).map(a => dir(a) + (a.name ?? '') + (has(a.valueType) ? ': ' + a.valueType : '')).join(', ') + ')' + ret; }
TYPED.opSign = opSign; TYPED.opOwn = label => OP_OWN.test(String(label ?? ''));
function memberText(m) { const p = obj(m.props) ? m.props : {}, has = x => x != null && x !== '', pre = (Array.isArray(p.stereotypes) ? p.stereotypes.filter(has).map(t => `«${t}» `).join('') : '') + (hasKey(VIS, p.visibility) ? VIS[p.visibility] + ' ' : '') + (p.isDerived ? '/' : '');
  if (/Operation$/.test(m.type || '')) return pre + opSign(m, a => (has(a.direction) && a.direction !== 'in' ? a.direction + ' ' : ''));
  return pre + (m.label ?? '') + (has(p.valueType) ? ': ' + p.valueType : '') + (has(p.multiplicity) ? ` [${p.multiplicity}]` : '') + (has(p.default) ? ' = ' + p.default : ''); }
// the classifier as drawn: its stereotypes, its compartments (all: every one, each with every member; comps: those shown,
// with their rows and how many they leave out), the head's height, and the size its text needs: as wide as its widest text,
// within minW and maxW (a longer row is cut: classSvg). An abstract name is in italics, which the measure (upright) does
// not see: it is measured a tenth wider (slant)
function classParts(n) {
  const hidden = new Set(Array.isArray(n.collapsed) ? n.collapsed : []), cap = Number.isFinite(n.rows) ? Math.max(0, Math.floor(n.rows)) : Infinity, slant = n.abstract ? 1.1 : 1;
  const stereo = (Array.isArray(n.stereotypes) ? n.stereotypes : []).filter(t => t != null && t !== '').map(String), st = stereo.map(t => `«${t}»`);
  const all = (Array.isArray(n.compartments) ? n.compartments : []).filter(obj).map(c => ({ name: String(c.name ?? ''), title: c.title === true, members: Array.isArray(c.members) ? c.members.filter(obj) : [] }));
  const comps = all.filter(c => !hidden.has(c.name)).map(c => ({ name: c.name, title: c.title, rows: c.members.slice(0, cap).map(m => ({ m, text: memberText(m) })), more: Math.max(0, c.members.length - cap) }));
  const name = brLines(n.label), texts = [...name.map(l => [l, CL.name, slant]), ...st.map(t => [t, CL.row, 1]), ...comps.flatMap(c => [...(c.title ? [[c.name, CL.row, 1]] : []), ...c.rows.map(r => [r.text, CL.row, 1]), ...(c.more ? [[`+${c.more} more`, CL.row, 1]] : [])])];
  const w = Math.ceil(Math.min(CL.maxW, Math.max(CL.minW, widest(texts, ([t, px, k]) => textW(t, px) * k + 2 * CL.pad))));
  const head = 2 * CL.gap + st.length * CL.st + CL.nl + (name.length - 1) * CL.nlh, tall = c => { const k = +c.title + c.rows.length + (c.more ? 1 : 0); return k ? 2 * CL.gap - 2 + k * CL.rl : CL.empty; };
  return { stereo, st, name, all, comps, head, tall, slant, size: { w, h: comps.reduce((a, c) => a + tall(c), head) } };
}
const words = kindWord; // 'uml.DataType': "Data type"; of no notation, as written (registry.js, audit 30)
function classSvg(n, c, f) { // its outline, its head, then each compartment under a divider, every text cut to the box (fit)
  const { stereo, st, name: nm, all, comps, head, tall, slant } = classParts(n), { x, y, w, h } = n, max = w - 2 * CL.pad, cx = r2(x + w / 2);
  const font = (px, wt, it) => `style="font:${it ? 'italic ' : ''}${wt} ${px}px var(--um-sans, sans-serif)"`;
  const row = (cls, fill, ty, t, more = '') => `<text x="${r2(x + CL.pad)}" y="${r2(ty)}" class="${cls}" fill="${fill}"${more}>${esc(fit(t, CL.row, max))}</text>`;
  const out = [`<rect x="${x}" y="${y}" width="${w}" height="${h}" class="n-mask"/><rect x="${x}" y="${y}" width="${w}" height="${h}" class="n-body" fill="${f}" stroke="${c}"/>`];
  let ty = y + CL.gap; const hd = [];
  st.forEach(t => { hd.push(`<text x="${cx}" y="${r2(ty + 11)}" text-anchor="middle" class="c-st" fill="var(--um-muted)" ${font(CL.row, 400)}>${esc(fit(t, CL.row, max))}</text>`); ty += CL.st; });
  nm.forEach((l, i) => hd.push(`<text x="${cx}" y="${r2(ty + 14 + i * CL.nlh)}" text-anchor="middle" class="c-name" fill="var(--um-text)" ${font(CL.name, 600, n.abstract)}${n.underline ? ' text-decoration="underline"' : ''} data-o="${esc(n.id)}">${esc(fit(l, CL.name, max / slant))}</text>`));
  out.push(`<g class="c-head" data-band="${r2(y)} ${r2(y + head)}">${hd.join('')}</g>`);
  let top = y + head;
  comps.forEach((C, i) => { const bh = i === comps.length - 1 ? Math.max(y + h - top, 0) : tall(C), at = j => top + CL.gap - 1 + (j + C.title) * CL.rl + 11.5;
    const rows = C.rows.map((r, j) => { const p = obj(r.m.props) ? r.m.props : {};
      return row('c-row', 'var(--um-text)', at(j), r.text, ` ${font(CL.row, 400, /Operation$/.test(r.m.type || '') && p.isAbstract)}${p.isStatic ? ' text-decoration="underline"' : ''}`); });
    if (C.title) rows.unshift(`<text x="${cx}" y="${r2(at(-1))}" text-anchor="middle" class="c-title" fill="var(--um-muted)" ${font(CL.row, 400)}>${esc(fit(C.name, CL.row, max))}</text>`);
    if (C.more) rows.push(row('c-more', 'var(--um-muted)', at(C.rows.length), `+${C.more} more`, ` ${font(CL.row, 400)}`));
    out.push(`<g class="c-comp" data-comp="${esc(C.name)}" data-band="${r2(top)} ${r2(top + bh)}"><path d="M${x} ${r2(top)}H${x + w}" class="n-det" stroke="${c}"/>${rows.join('')}</g>`);
    top += bh; });
  // its accessible name (A1): "Class Order (entity, abstract), 2 attributes, 1 operation", every member counted, shown or not
  const counts = all.map(C => `${C.members.length} ${C.members.length === 1 ? C.name.replace(/s$/, '') : C.name}`), why = [...stereo, ...(n.abstract ? ['abstract'] : [])];
  // the name the type computed (n.aria: the one describe() and the outline give) wins over the one built here, which reads an
  // implied keyword twice ("Interface Payable (interface)") and drops what only the type knows (an interface's providers) (audit 30)
  const name = typeof n.ariaOwn === 'string' && n.ariaOwn ? n.ariaOwn : typeof n.aria === 'string' && n.aria ? n.aria : [`${words(n.type || 'uml.Class')} ${n.label ?? ''}${why.length ? ` (${why.join(', ')})` : ''}`, ...counts, ...(n.opensTo ? [`opens ${n.opensTo}`] : [])].join(', ');
  return `<g class="node classifier" data-id="${esc(n.id)}" data-shape="classifier" tabindex="-1" role="img" aria-label="${esc(name)}">${out.join('')}</g>`;
}
const CLASSIFIER = { // UML's class box (1.5): a rectangle, its name compartment, then one compartment per member kind (classParts)
  size: n => classParts(n).size, out: boxOut(0), face: n => [n.y, n.y + n.h], inset: () => 0, draw: classSvg };
CLASSIFIER.ports = (n, side, k = 1) => portsOn(CLASSIFIER, n, side, k);
SHAPE.classifier = CLASSIFIER;

// A typed view's line (1.5; a map's lines never read it) says how it is drawn in e.end: { from, to, dashed, labels }. from
// and to name an end in this table, the line's ends as UML draws them (none, or a name it does not hold, draws no marker);
// dashed: a dependency's or realization's line, 'dot' a dotted one (BPMN's association, notes/milestone-4b.md §10);
// labels: each end's role and multiplicity (endLabels). Each end: [its length, half its height, its path pointing right
// with the tip at its length, its fill]. Its tip is where the line ends, on the node's outline. Hollow is the stage's
// background, filled the line's own colour (T2), in either theme. The socket (notes/stage-5.md §9.2) is a usage's end on
// an interface drawn as a 16 px ball: a half circle of radius 11 open towards the ball, its middle on the line 3 px before
// the end (the ball's outline), its centre 8 px past it (the ball's)
const ENDS = { none: null, arrow: [10, 4, 'M0 0L10 4L0 8Z', 'line'], open: [10, 5, 'M0 0L10 5L0 10', 'none'], triangle: [13, 7, 'M0 0L13 7L0 14Z', 'hollow'],
  diamond: [16, 6, 'M0 6L8 0L16 6L8 12Z', 'hollow'], 'filled-diamond': [16, 6, 'M0 6L8 0L16 6L8 12Z', 'line'], socket: [3, 11, 'M11 0A11 11 0 0 0 11 22', 'none'],
  'filled-triangle': [13, 7, 'M0 0L13 7L0 14Z', 'line'], // an extension's, at the metaclass (notes/stage-6.md §4.1)
  circle: [8, 4, 'M0 4A4 4 0 1 0 8 4A4 4 0 1 0 0 4Z', 'hollow'], // a message flow's start, its far side the line's end (notes/milestone-4b.md §10)
  // a BPMN default flow's slash across the line near its source: of length 0, so the line is not cut back, the slash 6 to 14 px
  // along it (negative x: back along the line from its end)
  slash: [0, 6, 'M-14 1L-8 11', 'none'] };
const endOf = (E, w) => hasKey(ENDS, E[w]) && ENDS[E[w]] ? E[w] : null;

// a typed line's end labels (1.5): each end's role and multiplicity (e.end.labels: { from: { role, mult }, to: { role, mult } }),
// each in a box reserved by its end. First choice: 4 px out from the outline along the line, 8 px to one side of it, clear of
// the end's marker; the role above a line that leaves sideways and left of one that leaves up or down, the multiplicity on
// the other side. A box that would meet a segment of its own line (7.5 px round it, so markers too), either end's node or
// a box placed before it moves away from the line, 4 px at a time, on its side and then the other, at the end or centred
// across it (a short end segment, a loop). pts: the line as drawn; e.s and e.t: its nodes. Layout (1.4) may take the boxes
// as obstacles; it moves them apart where many lines meet (L5). A role the author broke (a Mermaid <br>) is a line each, 12 px apart, its box as tall (audit 23)
const TD_BOXES = Symbol('boxes');
const tdMeets = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
function tdBoxGrid(boxes = []) {
  const small = new Map(), coarse = new Map(), big = [];
  const put = (grid, s, b) => {
    const x0 = Math.min(b.x, b.x + b.w), x1 = Math.max(b.x, b.x + b.w), y0 = Math.min(b.y, b.y + b.h), y1 = Math.max(b.y, b.y + b.h);
    const cx0 = Math.floor(x0 / s), cx1 = Math.floor(x1 / s), cy0 = Math.floor(y0 / s), cy1 = Math.floor(y1 / s);
    if ((cx1 - cx0 + 1) * (cy1 - cy0 + 1) > 64) return false;
    for (let cx = cx0; cx <= cx1; cx++) {
      let col = grid.get(cx); if (!col) grid.set(cx, col = new Map());
      for (let cy = cy0; cy <= cy1; cy++) { let cell = col.get(cy); if (!cell) col.set(cy, cell = []); cell.push(b); }
    }
    return true;
  };
  const add = b => {
    if (!b || !Number.isFinite(b.x) || !Number.isFinite(b.y) || !Number.isFinite(b.w) || !Number.isFinite(b.h)) return;
    if (!put(small, 64, b) && !put(coarse, 512, b)) big.push(b);
  };
  const hitGrid = (grid, s, c, skip) => {
    if (!grid.size) return false;
    const cx0 = Math.floor(c.x / s), cx1 = Math.floor((c.x + c.w) / s), cy0 = Math.floor(c.y / s), cy1 = Math.floor((c.y + c.h) / s);
    for (let cx = cx0; cx <= cx1; cx++) {
      const col = grid.get(cx); if (!col) continue;
      for (let cy = cy0; cy <= cy1; cy++) {
        const cell = col.get(cy); if (!cell) continue;
        for (let i = 0; i < cell.length; i++) { const k = cell[i]; if (k._alive !== false && (skip === undefined || k._skip !== skip) && tdMeets(c, k)) return true; }
      }
    }
    return false;
  };
  const hits = (c, skip) => {
    for (let i = 0; i < big.length; i++) { const k = big[i]; if (k._alive !== false && (skip === undefined || k._skip !== skip) && tdMeets(c, k)) return true; }
    return hitGrid(coarse, 512, c, skip) || hitGrid(small, 64, c, skip);
  };
  for (let i = 0; i < boxes.length; i++) add(boxes[i]);
  return { [TD_BOXES]: true, add, hits };
}

function endLabels(e, pts = e.pts, also = [], skip) { // also: boxes to keep clear of too (other lines, their labels: svgOf)
  const T = e.end && e.end.labels, out = []; if (!T || !pts || pts.length < 2) return out;
  // a port's name (e.port: { r, side, lined, box, sibs, all }, portsDrawn's): by its own port where it can be (portName)
  if (e.port && also && also[TD_BOXES] && T.from && T.from.role) { const b = portName(T.from.role, e.port.r, e.port.side, pts, e.s, also, e.port.lined, e.port.box, e.port.sibs, e.port.all); if (b) return [b]; }
  const local = [];
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1], q = pts[i];
    local.push({ x: Math.min(p[0], q[0]) - 7.5, y: Math.min(p[1], q[1]) - 7.5, w: Math.abs(q[0] - p[0]) + 15, h: Math.abs(q[1] - p[1]) + 15 });
  }
  for (const n of [e.s, e.t]) if (n && Number.isFinite(n.x)) local.push({ x: n.x - 2, y: n.y - 2, w: n.w + 4, h: n.h + 4 });
  const indexed = also && also[TD_BOXES] ? also : Array.isArray(also) && also.length >= 24 ? tdBoxGrid(also) : null;
  const extra = indexed || !Array.isArray(also) ? null : also;
  const blocked = c => {
    for (let i = 0; i < local.length; i++) if (tdMeets(c, local[i])) return true;
    for (let i = 0; i < out.length; i++) if (tdMeets(c, out[i])) return true;
    if (indexed) return indexed.hits(c, skip);
    if (extra) for (let i = 0; i < extra.length; i++) if (tdMeets(c, extra[i])) return true;
    return false;
  };
  [['from', pts[0], pts[1]], ['to', pts[pts.length - 1], pts[pts.length - 2]]].forEach(([end, p, q]) => {
    const at = T[end] || {}, flat = Math.abs(q[0] - p[0]) >= Math.abs(q[1] - p[1]), dir = Math.sign(flat ? q[0] - p[0] : q[1] - p[1]) || 1;
    [['role', at.role, -1], ['mult', at.mult, 1]].forEach(([kind, t, side]) => { if (t == null || t === '') return;
      const ls = brLines(t), w = r2(widest(ls, l => textW(l, 10)) + 6), h = 14 + (ls.length - 1) * 12, along = (v, d, mid) => mid ? v - d / 2 : dir > 0 ? v + 4 : v - 4 - d, aside = (v, d, s, o) => s < 0 ? v - o - d : v + o;
      const box = (o, s, mid) => ({ end, kind, text: String(t), x: r2(flat ? along(p[0], w, mid) : aside(p[0], w, s, o)), y: r2(flat ? aside(p[1], h, s, o) : along(p[1], h, mid)), w, h });
      let b = null;
      search: for (let o = 8; o <= 400; o += 4) for (const s of [side, -side]) for (const mid of [false, true]) { const c = box(o, s, mid); if (!blocked(c)) { b = c; break search; } }
      out.push(b || box(8, side, false)); }); });
  return out;
}

// a port's name (portsDrawn, src/uml/structure.js): by its own port, outside its owner, beside the port's first line out. r: the
// port's square; side: the side of its owner it is on; pts: its first line from the port outwards (lined false: a line straight
// out, where one would be); owner: its node or box; grid: what a name keeps clear of (tdBoxGrid: nodes, ports, lines, labels, the
// names before it). First 4 px out from the square and 3 px off the line, over a line that leaves sideways and left of one that
// leaves up or down (a role's side; a port with no line: level with its square), then on the line's other side, then by the
// square's own ends (over or under it, 2 px off the owner's border), then further out along the line's first stretch 8 px at
// a time, beside its next two stretches, (a node's port: box0 false) past the node's nearer corner, or further from its line
// 4 px at a time: of these the free one nearest the square. null where none of those is free: the end labels' march then (endLabels: 4 px at a time away from the line, however
// far), which with ports 20 px apart put every name of a side in one stack 55 to 70 px from its port, in the reverse of the ports' order
function portName(text, r, side, pts0, owner, grid, lined = true, box0 = false, sibs = [], all = null) {
  const ls = brLines(text), w = r2(widest(ls, l => textW(l, 10)) + 6), h = 14 + (ls.length - 1) * 12, v = side === 'L' || side === 'R', d = side === 'R' || side === 'B' ? 1 : -1;
  // the line's turns only: a point on a straight stretch (its stub's end) is no turn
  const pts = pts0.filter((q, k) => !k || k === pts0.length - 1 || !((Math.abs(pts0[k - 1][0] - q[0]) < 1e-6 && Math.abs(q[0] - pts0[k + 1][0]) < 1e-6) || (Math.abs(pts0[k - 1][1] - q[1]) < 1e-6 && Math.abs(q[1] - pts0[k + 1][1]) < 1e-6)));
  const A = v ? w : h, C = v ? h : w, i = v ? 0 : 1, face = (v ? r.x : r.y) + (d > 0 ? (v ? r.w : r.h) : 0), p = pts[0];
  const lc = lined ? p[1 - i] : (v ? r.y + r.h / 2 : r.x + r.w / 2);
  const r0 = v ? r.y : r.x, near = k => (d > 0 ? face + k : face - k - A), off = lined ? [r0 + 3 - C, r0 + (v ? r.h : r.w) - 3] : [lc - 3 - C, lc + 3]; // over its first line, under its last
  const box = (a, c) => ({ end: 'from', kind: 'role', text: String(text), x: r2(v ? a : c), y: r2(v ? c : a), w, h });
  const free = b => !(owner && tdMeets(b, owner)) && !grid.hits(b);
  const len = v ? r.h : r.w, bc = (v ? r.x + r.w / 2 : r.y + r.h / 2), by = d > 0 ? bc + 2 : bc - 2 - A, end = lined ? pts[1][i] : null;
  // a name under its line (right of one that leaves up or down) is over the next port's line: only the last port of a side
  // takes that side of its line, and only the first and last go past their owner's corner (sibs: the squares of the side's ports)
  const at = q => (v ? q.y : q.x), last = !sibs.some(q => q !== r && at(q) > r0), first = !sibs.some(q => q !== r && at(q) < r0), ok = c => c < lc || last;
  const tries = lined ? [] : [box(near(4), lc - C / 2)];
  for (const c of off) if (ok(c)) tries.push(box(near(4), c));
  for (const c of [r0 - 2 - C, r0 + len + 2]) if (ok(c)) tries.push(box(by, c)); // by the square's end, from 2 px off its owner's border: where the line turns at once
  const first1 = tries.length; // so far: by the square itself, the first that is free; from here on: the free one nearest the square
  if (lined) for (let k = 12; k <= 52 && (d > 0 ? near(k) + A <= end + 4 : near(k) >= end - 4); k += 8) for (const c of off) if (ok(c)) tries.push(box(near(k), c));
  // beside the line's next two stretches, within 60 px of the port along the line: from each one's start, 8 px at a time
  if (lined) for (let k = 1, reach = Math.abs(end - p[i]); k < 3 && k + 1 < pts.length && reach <= 60; k++) { const a = pts[k], b = pts[k + 1], hz = Math.abs(a[1] - b[1]) < 1e-6, L = Math.abs(hz ? b[0] - a[0] : b[1] - a[1]), dr = Math.sign(hz ? b[0] - a[0] : b[1] - a[1]) || 1;
    for (let t = 4; t + (hz ? w : h) <= L + 4 && t <= 44; t += 8) for (const sd of hz !== v ? [-d, d] : [-1, 1]) { if (hz === v && sd > 0 && !last) continue;
      tries.push({ ...box(0, 0), x: r2(hz ? (dr > 0 ? a[0] + t : a[0] - t - w) : sd < 0 ? a[0] - 3 - w : a[0] + 3), y: r2(hz ? (sd < 0 ? a[1] - 3 - h : a[1] + 3) : dr > 0 ? a[1] + t : a[1] - t - h) }); }
    reach += L; }
  // a node's port in a gap narrower than its name: past the node's nearer corner, along the side the port is not on
  if (owner && !box0) { const o0 = v ? owner.y : owner.x, o1 = o0 + (v ? owner.h : owner.w), a = d > 0 ? bc - A : bc, cs = [o0 - 2 - C, o1 + 2];
    for (const c of lc - o0 <= o1 - lc ? cs : cs.reverse()) if (c < lc ? first : last) tries.push(box(a, c)); }
  // further from its line, 4 px at a time: over it (as far as the port before it leaves room), under it the side's last only
  for (let m = 4; m <= 96; m += 4) for (const c of [off[0] - m, off[1] + m]) if (c < lc ? first || m <= 12 : last) tries.push(box(near(4), c));
  // never nearer another port's square than its own (all: every port's square, a Map's values)
  const gapTo = (b, q) => Math.max(b.x - q.x - q.w, q.x - b.x - b.w, b.y - q.y - q.h, q.y - b.y - b.h), far = b => gapTo(b, r);
  const mine = b => { if (all) { const f = far(b); for (const q of all.values()) if (q !== r && gapTo(b, q) < f) return false; } return true; };
  let best = null, bd = Infinity;
  for (let k = 0; k < tries.length; k++) { const b = tries[k]; if (k >= first1 && far(b) >= bd) continue; if (!free(b) || !mine(b)) continue; if (k < first1) return b; best = b; bd = far(b); }
  return best;
}

/* ---- a typed view's line labels, looked at again once every line is routed (TYPED.relabel) ----
   The label placer (src/layout/layered.js) cuts a label at a fixed width before it knows the room there is, centres one on a
   line shorter than it is, over the arrowhead, and may leave one over a turn of its line or off it. relabel() takes the
   finished geometry: every node, box and line, and each label where it was put. A label with none of these flaws stays where
   it is. One with a flaw is tried whole on a straight stretch of its line, clear of the stretch's ends (12 px from an end of
   the line and from a turn, so the line shows either side of it); then wrapped in two or three rows there; then whole or wrapped 5 px beside a stretch (over one
   that runs sideways, right of one that runs up or down, then the other side); then, where it was cut, as it was cut, on a
   stretch or beside one (on the stretch it is on now: as near where it is as fits; on another: its middle first). The first spot clear of every node, every other line and label and every box's border and title
   wins. A label with no such spot stays as it was. A whole label the placer put beside its line, a few px off it, is tried on
   the line's stretches only, and stays beside where none is clear. Where the geometry has lanes (g.lanes: an activity's
   partitions, acFinish), a label astride a lane's border is misplaced too, and no spot is astride one or on a lane's header. */
const LB_END = 12, LB_TURN = 12, LB_OFF = 5;
const lbGap = (a, b) => Math.max(b.x - a.x - a.w, a.x - b.x - b.w, b.y - a.y - a.h, a.y - b.y - b.h); // under 0: they overlap
const lbGrow = (r, m) => ({ x: r.x - m, y: r.y - m, w: r.w + 2 * m, h: r.h + 2 * m });
const lbRect = (p, q) => ({ x: Math.min(p[0], q[0]), y: Math.min(p[1], q[1]), w: Math.abs(q[0] - p[0]), h: Math.abs(q[1] - p[1]) });
const lbNum = r => !!r && Number.isFinite(r.x) && Number.isFinite(r.y) && Number.isFinite(r.w) && Number.isFinite(r.h);
/* What a spot is tested against, found by where it lies: rectangles (each with a value: a node, a stretch of a line, a
   line whose label it is) in cells of 64 px, those too large for 64 of them in cells eight times as wide, and so on to
   32768 px (a long line's stretch is long and thin), the rest in a list. some(r, test): test(value, rectangle) is asked
   of every rectangle in a cell r lies in, so of each one that lies over r and of some that do not: `test` is the whole
   test, as it was against every rectangle of the view, and a spot's answer is the same. put() returns what drop() takes
   out again (a label that moved). Built once a call of relabel, which then looks at what is near a spot, not at the
   whole view (on a view of 1600 nodes it took 1.2 s of the layout) */
function lbIndex() {
  const tiers = [64, 512, 4096, 32768].map(c => [c, new Map()]), big = [];
  const span = (r, c) => { const i0 = Math.floor(r.x / c), i1 = Math.floor((r.x + r.w) / c), j0 = Math.floor(r.y / c), j1 = Math.floor((r.y + r.h) / c); return i1 >= i0 && j1 >= j0 ? [i0, i1, j0, j1] : null; };
  const put = (r, v) => { const it = { r, v, tier: null, sp: null };
    for (const tier of tiers) { const sp = span(r, tier[0]); if (!sp || (sp[1] - sp[0] + 1) * (sp[3] - sp[2] + 1) > 64) continue;
      for (let i = sp[0]; i <= sp[1]; i++) { let col = tier[1].get(i); if (!col) tier[1].set(i, col = new Map());
        for (let j = sp[2]; j <= sp[3]; j++) { const cell = col.get(j); if (cell) cell.push(it); else col.set(j, [it]); } }
      it.tier = tier; it.sp = sp; return it; }
    big.push(it); return it; };
  const drop = it => { if (!it.tier) { big.splice(big.indexOf(it), 1); return; }
    for (let i = it.sp[0]; i <= it.sp[1]; i++) { const col = it.tier[1].get(i); for (let j = it.sp[2]; j <= it.sp[3]; j++) { const cell = col.get(j); cell.splice(cell.indexOf(it), 1); } } };
  const some = (r, test) => { for (const it of big) if (test(it.v, it.r)) return true;
    for (const [c, grid] of tiers) { if (!grid.size) continue; const sp = span(r, c);
      if (!sp || (sp[1] - sp[0] + 1) * (sp[3] - sp[2] + 1) > 4096) { for (const col of grid.values()) for (const cell of col.values()) for (const it of cell) if (test(it.v, it.r)) return true; continue; } // no rectangle, or one over a great many cells: every cell
      for (let i = sp[0]; i <= sp[1]; i++) { const col = grid.get(i); if (!col) continue;
        for (let j = sp[2]; j <= sp[3]; j++) { const cell = col.get(j); if (cell) for (const it of cell) if (test(it.v, it.r)) return true; } } }
    return false; };
  return { put, drop, some };
}
TYPED.relabel = g => {
  if (!g || !Array.isArray(g.edges)) return g;
  const pt = p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]);
  const lines = g.edges.filter(e => e && Array.isArray(e.pts) && e.pts.length > 1 && e.pts.every(pt));
  const mine = lines.filter(e => lbNum(e.lbl) && e.label && e.lbl.step == null && e.from !== e.to && !e.fixed);
  if (!mine.length) return g;
  const segs = new Map(lines.map(e => [e, e.pts.slice(1).map((q, k) => { const p = e.pts[k];
    return { p, q, hz: Math.abs(p[1] - q[1]) < 1e-6, vt: Math.abs(p[0] - q[0]) < 1e-6, len: Math.hypot(q[0] - p[0], q[1] - p[1]), first: !k, last: k === e.pts.length - 2, r: lbRect(p, q) }; })]));
  const nodes = (g.nodes || []).filter(lbNum), fams = (g.families || []).filter(lbNum), all = g.edges.filter(e => e && lbNum(e.lbl)), B = lbNum(g.bounds) ? g.bounds : null, lanes = (g.lanes || []).filter(lbNum);
  const within = (b, f) => b.x >= f.x + 2 && b.y >= f.y + 2 && b.x + b.w <= f.x + f.w - 2 && b.y + b.h <= f.y + f.h - 2, astride = b => lanes.some(l => lbGap(b, l) < 0 && !within(b, l));
  // the last 12 px of a line at each end: its arrowhead's, diamond's or crow's foot's room
  const endsOf = e => { const P = e.pts, n = P.length, z = (p, q) => { const t = Math.min(1, LB_END / (Math.hypot(q[0] - p[0], q[1] - p[1]) || 1)); return lbRect(p, [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); };
    return [z(P[0], P[1]), z(P[n - 1], P[n - 2])]; };
  const onTurn = (e, b) => e.pts.slice(1, -1).some(p => p[0] > b.x - 3 && p[0] < b.x + b.w + 3 && p[1] > b.y - 3 && p[1] < b.y + b.h + 3), onEnd = (e, b) => endsOf(e).some(z => lbGap(b, z) < 0);
  const toLine = (e, b) => Math.min(...segs.get(e).map(s => lbGap(b, s.r))), offLine = (e, b) => toLine(e, b) > LB_OFF + 2;
  // a spot is clear: in the picture, off every node, off every other line and label, across no box's border and on no box's
  // title; beside its line it is off its own line too, on a stretch it is off the line's other stretches. The nodes, the
  // lines' stretches and the labels are looked up by where the spot lies (lbIndex); a label that moves is put in again
  const nodeAt = lbIndex(), segAt = lbIndex(), lblAt = lbIndex(), lblOf = new Map();
  for (const n of nodes) nodeAt.put(n, n);
  for (const [o, ss] of segs) for (const s of ss) { s.e = o; segAt.put(s.r, s); }
  for (const o of all) if (!lblOf.has(o)) lblOf.set(o, lblAt.put(o.lbl, o));
  const clear = (e, b, on) => { const b1 = lbGrow(b, 1), b2 = lbGrow(b, 2), b3 = lbGrow(b, 3);
    if (B && (b.x < B.x || b.y < B.y || b.x + b.w > B.x + B.w || b.y + b.h > B.y + B.h)) return false;
    if (nodeAt.some(b2, n => lbGap(b2, n) < 0)) return false;
    for (const f of fams) if (within(b, f) ? b.y < f.y + 28 : lbGap(b2, f) < 0) return false;
    if (astride(b) || lanes.some(l => lbNum(l.head) && lbGap(b2, l.head) < 0)) return false;
    if (segAt.some(b2, s => (s.e === e ? s !== on && lbGap(b1, s.r) < 0 : lbGap(b2, s.r) < 0))) return false;
    if (lblAt.some(b3, (o, r) => o !== e && lbGap(b3, r) < 0)) return false;
    return !onTurn(e, b) && !onEnd(e, b); };
  const sizeOf = rows => ({ w: r2(widest(rows, r => textW(r, 10)) + 12), h: 18 + EDGE_LH * (rows.length - 1) });
  // a label's text: whole, each row of the model's a row; then, wider than 160 px, wrapped to two rows and to three (least: a
  // misplaced label with no spot for those is wrapped from 60 px wide, the last thing tried)
  const shapesOf = (e, least = 160) => { const full = String((e.step != null ? e.step + ' \u00b7 ' : '') + e.label).split(EDGE_BREAK), W = widest(full, r => textW(r, 10)), out = [full];
    if (W > least) for (const k of [2, 3]) { const max = Math.max(least < 160 ? 40 : 120, Math.ceil(W / k) + 12), rows = full.flatMap(r => (textW(r, 10) > max ? wrapLines(r, 10, max).map(l => l[0]) : [r]));
      if (rows.length > out[out.length - 1].length && rows.length <= 4) out.push(rows); }
    return out; };
  // the spots of a text, [box, the stretch it is on or null]: on each straight stretch, the one it is on now first, then the
  // longest; then beside each
  const spots = (e, cur, rows) => { const { w, h } = sizeOf(rows), text = rows.join('\n'), cx = cur.x + cur.w / 2, cy = cur.y + cur.h / 2, out = [];
    const box = (x, y) => ({ x: r2(x), y: r2(y), w, h, text }), now = s => (lbGap(cur, s.r) < 0 ? 0 : 1);
    const S = segs.get(e).filter(s => (s.hz || s.vt) && s.len >= 8).sort((a, b) => now(a) - now(b) || b.len - a.len);
    const along = s => { const d = Math.sign(s.hz ? s.q[0] - s.p[0] : s.q[1] - s.p[1]) || 1, at0 = s.hz ? s.p[0] : s.p[1]; return { d, at0, was: ((s.hz ? cx : cy) - at0) * d }; };
    for (const s of S) { const A = s.hz ? w : h, lo = (s.first ? LB_END : LB_TURN) + A / 2, hi = s.len - (s.last ? LB_END : LB_TURN) - A / 2; if (hi < lo - 1e-6) continue;
      const { d, at0, was } = along(s), near = Math.max(lo, Math.min(hi, was)), mids = [(lo + hi) / 2, lo + (hi - lo) / 4, hi - (hi - lo) / 4], ts = now(s) ? [...mids, near, lo, hi] : [near, ...mids, lo, hi];
      ts.filter((t, i) => ts.findIndex(u => Math.abs(u - t) < 1) === i).forEach(t => { const c = at0 + d * t; out.push([s.hz ? box(c - w / 2, s.p[1] - h / 2) : box(s.p[0] - w / 2, c - h / 2), s]); }); }
    for (const s of S) { const A = s.hz ? w : h, { d, at0, was } = along(s), ts = [s.len / 2]; if (s.len > A) ts.unshift(Math.max(A / 2, Math.min(s.len - A / 2, was)));
      for (const t of ts) { const c = at0 + d * t;
        out.push(...(s.hz ? [box(c - w / 2, s.p[1] - LB_OFF - h), box(c - w / 2, s.p[1] + LB_OFF)] : [box(s.p[0] + LB_OFF, c - h / 2), box(s.p[0] - LB_OFF - w, c - h / 2)]).map(b => [b, null])); } }
    return out; };
  for (const e of mine) { const cur = e.lbl, shapes = shapesOf(e), was = String(cur.text ?? ''), cut = was !== shapes[0].join('\n');
    const misplaced = offLine(e, cur) || onTurn(e, cur) || onEnd(e, cur) || astride(cur), aside = !cut && !misplaced && toLine(e, cur) >= 0; if (!cut && !misplaced && !aside) continue;
    const tries = shapes.map(rows => spots(e, cur, rows)); if (cut && misplaced) tries.push(spots(e, cur, was.split(EDGE_BREAK)));
    let found = null;
    for (const beside of aside ? [false] : [false, true]) { for (let k = 0; k < shapes.length && !found; k++) found = tries[k].find(([b, s]) => !s === beside && clear(e, b, s)); if (found) break; }
    if (!found && tries.length > shapes.length) found = tries[shapes.length].find(([b, s]) => clear(e, b, s));
    if (!found && misplaced) { const had = new Set(shapes.map(r => r.join('\n'))), more = shapesOf(e, 60).filter(r => !had.has(r.join('\n'))).map(rows => spots(e, cur, rows));
      for (const beside of [false, true]) { for (let k = 0; k < more.length && !found; k++) found = more[k].find(([b, s]) => !s === beside && clear(e, b, s)); if (found) break; } }
    // (a label put back as it was cut says of itself what it said before: one that shows its step alone, short, is still short,
    // so check() still says its text has no room, audit.js leaveIssues)
    if (found) { e.lbl = { ...cur, ...found[0], short: found[0].text === was ? !!cur.short : false }; lblAt.drop(lblOf.get(e)); lblOf.set(e, lblAt.put(e.lbl, e)); } }
  return g;
};

// svgOf's typed lines (TYPED.lines): { id, edges, drawn, lstyle, MC } -> defs, the markers of the ends drawn; edge(e, i), a
// line with ends: its style, its points trimmed for its flow, its markers; labels(i): its end labels' text.
// First each end on a node drawn by a typed shape with an inset (a circle, a diamond: notes/stage-4.md §4.2) is slid from
// the node's box onto its outline, as a map's on its cards: drawn[i] becomes a copy (drawnPts), so the layout's points,
// which a memo hands back (Q13), are never changed. Every typed shape with an inset gets the
// copy, its ends rounded; where the inset is 0 (the classifier, a package, an object) the ends stay on the box
const insetLook = n => { const S = n && hasKey(SHAPE, n.shape) ? SHAPE[n.shape] : null; return S && S.draw && S.inset ? { ...n, S } : null; };
// a line drawn added or removed, as svgOf's estyle reads it: its style when it has one, else its change mark in any letter case
const chgStyle = e => { const c = typeof e.change === 'string' ? e.change.toLowerCase() : '', s = e.style || (c === 'added' || c === 'new' ? 'added' : c === 'removed' ? 'removed' : '');
  return s === 'added' || s === 'removed'; };
TYPED.lines = ({ id, nodes = [], families = [], edges, drawn, lstyle, MC }) => {
  edges.forEach((e, i) => { if (e.pts) drawn[i] = drawnPts(e, insetLook); });
  const ends = [...new Set(edges.flatMap(e => e.end ? ['from', 'to'].map(w => endOf(e.end, w)).filter(Boolean).map(k => k + '-' + lstyle(e).m) : []))];
  const endMark = km => { const k = km.slice(0, km.lastIndexOf('-')), m = km.slice(k.length + 1), [L, H, p, fl] = ENDS[k];
    return `<marker id="${id}-${km}" markerWidth="${L || 16}" markerHeight="${2 * H}" refX="${L}" refY="${H}" orient="auto-start-reverse" markerUnits="userSpaceOnUse" overflow="visible"><path d="${p}" fill="${fl === 'line' ? MC[m] : fl === 'hollow' ? 'var(--um-stage-bg)' : 'none'}" stroke="${MC[m]}" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/></marker>`; };
  // a typed line's end labels keep clear of the other lines, every line's label (its own too: audit 38), every node drawn
  // and each box's header room (audit 38, as portsDrawn's port names) and the end labels placed before them (1.9, L5)
  let grid = null;
  const fin = b => b && Number.isFinite(b.x) && Number.isFinite(b.y) && Number.isFinite(b.w) && Number.isFinite(b.h);
  const endGrid = () => {
    if (grid) return grid;
    grid = tdBoxGrid();
    if (Array.isArray(nodes)) nodes.forEach(n => { if (fin(n)) grid.add({ x: n.x - 2, y: n.y - 2, w: n.w + 4, h: n.h + 4 }); });
    if (Array.isArray(families)) families.forEach(f => { if (fin(f)) grid.add({ x: f.x - 2, y: f.y - 2, w: f.w + 4, h: 26 }); });
    edges.forEach((e, j) => {
      if (fin(e.lbl)) grid.add(e.lbl);
      const p = drawn[j];
      if (p) for (let k = 1; k < p.length; k++) grid.add({ x: Math.min(p[k - 1][0], p[k][0]) - 3, y: Math.min(p[k - 1][1], p[k][1]) - 3, w: Math.abs(p[k][0] - p[k - 1][0]) + 6, h: Math.abs(p[k][1] - p[k - 1][1]) + 6, _skip: j });
    });
    return grid;
  };
  const endLabs = i => {
    const e = edges[i], pts = drawn[i];
    if (!e.end || !e.end.labels || !pts || pts.length < 2) return [];
    const bs = endLabels(e, pts, endGrid(), i);
    bs.forEach(b => grid.add(b));
    return bs;
  };
  return {
    defs: ends.map(endMark).join(''),
    edge(e, i) { const E = e.end; if (!E) return null;
      // a dashed notation keeps its dash when the line is added: a flowing line's own dash would draw a dependency as an
      // association, a message flow as a sequence flow (audit 46); and a solid one stays solid when it is added or removed, so
      // an added generalization is no realization, a removed association no dependency (audit 47): the change is its colour
      const st = E.dashed ? { ...lstyle(e), dash: E.dashed === 'dot' ? '2 3' : '6 4', flow: false } : chgStyle(e) ? { ...lstyle(e), dash: '', flow: false } : lstyle(e), cut = w => endOf(E, w) ? ENDS[endOf(E, w)][0] : 0, at = w => endOf(E, w) ? `url(#${id}-${endOf(E, w)}-${st.m})` : '';
      return { st, pts: trimLine(drawn[i], cut('from'), cut('to')), marks: `${at('to') ? `marker-end="${at('to')}"` : ''} ${at('from') ? `marker-start="${at('from')}"` : ''}` }; },
    labels: i => edges[i].end ? endLabs(i).map(b => brLines(b.text).map((l, k) => `<text x="${r2(b.x + b.w / 2)}" y="${r2(b.y + 10.5 + k * 12)}" text-anchor="middle" class="end-lab" data-i="${i}" data-end="${b.end}" data-box="${b.x} ${b.y} ${b.w} ${b.h}" fill="var(--um-muted)" style="font:500 10px var(--um-sans, sans-serif)">${esc(l)}</text>`).join('')).join('') : '',
  };
};

/* ---- the diff page's live members (audit 56): what a count in a name says there is the model after's ----
   goneIn(view, el) asks isGone (src/core/model.js) of an id on a picture of view, el(id) its element: a card taken out of the
   view too, which diff() marks in view.nodeOverrides only. A count of what a view shows reads goneIn, a count of the model's
   members isGone, as the model after counts each */
const goneIn = (view, el) => { const ov = view !== null && typeof view === 'object' && view.nodeOverrides !== null && typeof view.nodeOverrides === 'object' ? view.nodeOverrides : {};
  return id => isGone(el(id)) || (typeof id === 'string' && Object.hasOwn(ov, id) && isGone(ov[id])); };
// a line the model after draws, which a card's name counts on the diff page: not one diff() drew back removed, nor one to or
// from a card gone(id) says it drew back removed (a card itself removed counts all it had, the model before's)
const liveLine = (e, gone) => !isGone(e) && !gone(e.from) && !gone(e.to);
// which of ids the model after holds there: a gone one gives, in its place, what it holds (kids(id)), which the model after
// moves up to its owner (audit 56: a package or a topic taken out of a view, its own still drawn in it on the diff page)
function liveOf(ids, gone, kids = () => [], seen = new Set()) { const out = [];
  for (const id of ids) { if (seen.has(id)) continue; seen.add(id); if (gone(id)) out.push(...liveOf(kids(id), gone, kids, seen)); else out.push(id); }
  return out; }

const tdClamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const tdBox = (n, d = 0) => {
  const dd = Number.isFinite(d) ? d : 0;
  const x0 = num(n && n.x), y0 = num(n && n.y);
  const w0 = Math.max(1, num(n && n.w)), h0 = Math.max(1, num(n && n.h));
  return { x: x0 - dd, y: y0 - dd, w: Math.max(1, w0 + 2 * dd), h: Math.max(1, h0 + 2 * dd) };
};
const tdNorm = n => (n && typeof n === 'object' ? { ...n, ...tdBox(n, 0) } : tdBox(n, 0));
function tdRrect(x, y, w, h, r) {
  const [a, b, c, d] = Array.isArray(r) ? r : [r, r, r, r];
  const mx = Math.min(w / 2, h / 2);
  const ra = tdClamp(a, 0, mx), rb = tdClamp(b, 0, mx), rc = tdClamp(c, 0, mx), rd = tdClamp(d, 0, mx);
  const A = (q, X, Y) => (q > 0 ? `A${r2(q)} ${r2(q)} 0 0 1 ${r2(X)} ${r2(Y)}` : '');
  return `M${r2(x + ra)} ${r2(y)}H${r2(x + w - rb)}${A(rb, x + w, y + rb)}V${r2(y + h - rc)}${A(rc, x + w - rc, y + h)}H${r2(x + rd)}${A(rd, x, y + h - rd)}V${r2(y + ra)}${A(ra, x + ra, y)}Z`;
}
const tdCornerIn = (r, t, a, b) => (t < a + r ? r - Math.sqrt(Math.max(0, r * r - (a + r - t) ** 2)) : t > b - r ? r - Math.sqrt(Math.max(0, r * r - (t - b + r) ** 2)) : 0);
const tdRectIn = (n, s, t, r) => (s === 'L' || s === 'R' ? tdCornerIn(r, t, n.y, n.y + n.h) : tdCornerIn(r, t, n.x, n.x + n.w));
const tdEllIn = (e, u, r) => (r > 0 ? e * (1 - Math.sqrt(Math.max(0, 1 - Math.min(1, Math.abs(u) / r) ** 2))) : 0);
function tdPrim(spec) {
  const out = (n, d = 0) => spec.out(tdBox(n, d), Number.isFinite(d) ? d : 0);
  const inset = (n, side, t) => spec.inset(tdNorm(n), side, num(t));
  const face = n => spec.face(tdNorm(n));
  const base = {
    out,
    inset,
    face,
    ...(spec.det ? { det: (n, stroke, fill, opts) => spec.det(tdNorm(n), stroke, fill, opts) } : {}),
  };
  const ports = (n, side, k = 1, S = base) => portsOn(S, tdNorm(n), side, k);
  return Object.freeze({ ...base, ports });
}

const PRIMITIVES = Object.freeze({
  chamferRect: (opts = {}) => {
    const cSpec = opts.corners ?? 'tr';
    const has = k => cSpec === 'all' || (Array.isArray(cSpec) ? cSpec.includes(k) : cSpec === k);
    const tl = has('tl'), tr = has('tr'), br = has('br'), bl = has('bl');
    const chOf = (w, h) => tdClamp(num(opts.ch ?? 10), 0, Math.min(w, h) / 2);
    return tdPrim({
      out({ x, y, w, h }) {
        const c = chOf(w, h);
        const pts = [
          [x + (tl ? c : 0), y], [x + w - (tr ? c : 0), y],
          ...(tr ? [[x + w, y + c]] : []),
          [x + w, y + h - (br ? c : 0)],
          ...(br ? [[x + w - c, y + h]] : []),
          [x + (bl ? c : 0), y + h],
          ...(bl ? [[x, y + h - c]] : []),
          [x, y + (tl ? c : 0)],
        ];
        return 'M' + pts.map(([px, py]) => `${r2(px)} ${r2(py)}`).join('L') + 'Z';
      },
      inset({ x, y, w, h }, side, t) {
        const c = chOf(w, h);
        if (!c) return 0;
        if (side === 'L') return tl && t < y + c ? Math.max(0, y + c - t) : bl && t > y + h - c ? Math.max(0, t - (y + h - c)) : 0;
        if (side === 'R') return tr && t < y + c ? Math.max(0, y + c - t) : br && t > y + h - c ? Math.max(0, t - (y + h - c)) : 0;
        if (side === 'T') return tl && t < x + c ? Math.max(0, x + c - t) : tr && t > x + w - c ? Math.max(0, t - (x + w - c)) : 0;
        return bl && t < x + c ? Math.max(0, x + c - t) : br && t > x + w - c ? Math.max(0, t - (x + w - c)) : 0;
      },
      face: ({ y, h }) => [y, y + h],
    });
  },
  bevelOctagon: (opts = {}) => PRIMITIVES.chamferRect({ ch: opts.ch ?? 12, corners: 'all' }),
  elongatedHex: (opts = {}) => {
    const ptOf = (w, h) => tdClamp(num(opts.point ?? Math.min(16, h * 0.34)), 2, Math.max(2, w / 2 - 1));
    return tdPrim({
      out({ x, y, w, h }) {
        const p = ptOf(w, h);
        return `M${r2(x + p)} ${r2(y)}H${r2(x + w - p)}L${r2(x + w)} ${r2(y + h / 2)}L${r2(x + w - p)} ${r2(y + h)}H${r2(x + p)}L${r2(x)} ${r2(y + h / 2)}Z`;
      },
      inset({ x, y, w, h }, side, t) {
        const p = ptOf(w, h);
        if (side === 'L' || side === 'R') return p * Math.min(1, Math.abs(t - y - h / 2) / (h / 2));
        const a = x + p, b = x + w - p;
        return t < a ? (a - t) * (h / 2) / p : t > b ? (t - b) * (h / 2) / p : 0;
      },
      face: ({ y, h }) => [y, y + h],
    });
  },
  splitBottomRound: (opts = {}) => {
    const rxOf = (w, h) => tdClamp(num(opts.rx ?? 12), 2, Math.min(w / 2, h));
    return tdPrim({
      out({ x, y, w, h }) {
        return tdRrect(x, y, w, h, [0, 0, rxOf(w, h), rxOf(w, h)]);
      },
      inset({ x, y, w, h }, side, t) {
        const r = rxOf(w, h);
        if (side === 'T') return 0;
        if (side === 'B') return tdCornerIn(r, t, x, x + w);
        return t > y + h - r ? tdCornerIn(r, t, -1e6, y + h) : 0;
      },
      face: ({ y, h }) => [y, y + h],
    });
  },
  stadium: () => tdPrim({
    out: ({ x, y, w, h }) => tdRrect(x, y, w, h, Math.min(w, h) / 2),
    inset: (n, side, t) => tdRectIn(n, side, t, Math.min(n.w, n.h) / 2),
    face: ({ y, h }) => [y, y + h],
  }),
  chevron: (opts = {}) => {
    const tipOf = (w, h) => tdClamp(num(opts.tip ?? Math.min(16, h * 0.35, w * 0.25)), 2, Math.max(2, w / 2 - 1));
    return tdPrim({
      out({ x, y, w, h }) {
        const p = tipOf(w, h);
        return `M${r2(x)} ${r2(y)}H${r2(x + w - p)}L${r2(x + w)} ${r2(y + h / 2)}L${r2(x + w - p)} ${r2(y + h)}H${r2(x)}L${r2(x + p)} ${r2(y + h / 2)}Z`;
      },
      inset({ x, y, w, h }, side, t) {
        const p = tipOf(w, h);
        if (side === 'L') return p * Math.max(0, 1 - Math.abs(t - y - h / 2) / (h / 2));
        if (side === 'R') return p * Math.min(1, Math.abs(t - y - h / 2) / (h / 2));
        return t > x + w - p ? (t - (x + w - p)) * (h / 2) / p : 0;
      },
      face: ({ y, h }) => [y, y + h],
    });
  },
  foldedDoc: (opts = {}) => {
    const foldOf = (w, h) => tdClamp(num(opts.fold ?? 12), 4, Math.min(w / 2, h / 2));
    return tdPrim({
      out({ x, y, w, h }) {
        const f = foldOf(w, h), r = Math.min(4, f / 2);
        return `M${r2(x + r)} ${r2(y)}H${r2(x + w - f)}L${r2(x + w)} ${r2(y + f)}V${r2(y + h - r)}A${r2(r)} ${r2(r)} 0 0 1 ${r2(x + w - r)} ${r2(y + h)}H${r2(x + r)}A${r2(r)} ${r2(r)} 0 0 1 ${r2(x)} ${r2(y + h - r)}V${r2(y + r)}A${r2(r)} ${r2(r)} 0 0 1 ${r2(x + r)} ${r2(y)}Z`;
      },
      inset(n, side, t) {
        const f = foldOf(n.w, n.h), r = Math.min(4, f / 2);
        if (side === 'R' && t < n.y + f) return f - (t - n.y);
        if (side === 'T' && t > n.x + n.w - f) return t - (n.x + n.w - f);
        return tdRectIn(n, side, t, r);
      },
      face: ({ y, h }) => [y, y + h],
      det({ x, y, w, h }, stroke, fill) {
        const f = foldOf(w, h);
        return `<path d="M${r2(x + w - f)} ${r2(y)}V${r2(y + f)}H${r2(x + w)}Z" fill="color-mix(in srgb, var(--um-text) 10%, ${fill || 'var(--um-panel)'})" stroke="${stroke || 'var(--um-border-2)'}" class="n-det n-accent"/>`;
      },
    });
  },
  stickyNote: (opts = {}) => {
    const curlOf = (w, h) => tdClamp(num(opts.curl ?? 14), 5, Math.min(w / 2, h / 2));
    return tdPrim({
      out({ x, y, w, h }) {
        const c = curlOf(w, h);
        return `M${r2(x)} ${r2(y)}H${r2(x + w)}V${r2(y + h - c)}L${r2(x + w - c)} ${r2(y + h)}H${r2(x)}Z`;
      },
      inset({ x, y, w, h }, side, t) {
        const c = curlOf(w, h);
        if (side === 'R' && t > y + h - c) return t - (y + h - c);
        if (side === 'B' && t > x + w - c) return t - (x + w - c);
        return 0;
      },
      face: ({ y, h }) => [y, y + h],
      det({ x, y, w, h }, stroke) {
        const c = curlOf(w, h);
        return `<path d="M${r2(x + w - c)} ${r2(y + h)}V${r2(y + h - c)}H${r2(x + w)}Z" fill="color-mix(in srgb, var(--um-text) 12%, transparent)" stroke="${stroke || 'var(--um-border-2)'}" class="n-det n-accent"/>`;
      },
    });
  },
  cylinder: (opts = {}) => {
    const ratio = num(opts.ryRatio ?? 0.14) || 0.14;
    const ryOf = h => tdClamp(Math.round(h * ratio), 5, Math.max(5, Math.min(16, Math.floor(h / 2) - 1)));
    return tdPrim({
      out({ x, y, w, h }) {
        const ry = ryOf(h), rx = w / 2;
        return `M${r2(x)} ${r2(y + ry)}A${r2(rx)} ${r2(ry)} 0 0 1 ${r2(x + w)} ${r2(y + ry)}V${r2(y + h - ry)}A${r2(rx)} ${r2(ry)} 0 0 1 ${r2(x)} ${r2(y + h - ry)}Z`;
      },
      inset({ x, y, w, h }, side, t) {
        const ry = ryOf(h), rx = w / 2;
        if (side === 'T' || side === 'B') return tdEllIn(ry, t - x - rx, rx);
        const a = y + ry, b = y + h - ry;
        return t >= a && t <= b ? 0 : tdEllIn(rx, t < a ? a - t : t - b, ry);
      },
      face({ y, h }) {
        const ry = ryOf(h);
        return [y + ry, Math.max(y + ry, y + h - ry)];
      },
      det({ x, y, w, h }, stroke, fill) {
        const ry = ryOf(h);
        return `<ellipse cx="${r2(x + w / 2)}" cy="${r2(y + ry)}" rx="${r2(Math.max(1, w / 2 - 0.75))}" ry="${r2(Math.max(1, ry - 0.75))}" fill="color-mix(in srgb, ${stroke || 'var(--um-accent)'} 10%, ${fill || 'var(--um-panel)'})"/><path d="M${r2(x)} ${r2(y + ry)}A${r2(w / 2)} ${r2(ry)} 0 0 0 ${r2(x + w)} ${r2(y + ry)}" class="n-det n-accent" stroke="${stroke || 'var(--um-border-2)'}"/>`;
      },
    });
  },
  openStore: () => tdPrim({
    out: ({ x, y, w, h }) => `M${r2(x + w)} ${r2(y)}H${r2(x)}V${r2(y + h)}H${r2(x + w)}`,
    inset: () => 0,
    face: ({ y, h }) => [y, y + h],
    det: ({ x, y, h }, stroke) => `<path d="M${r2(x + 6)} ${r2(y)}V${r2(y + h)}" class="n-det n-accent" stroke="${stroke || 'var(--um-border-2)'}"/>`,
  }),
  isoCube: (opts = {}) => {
    const dxOf = w => tdClamp(num(opts.dx ?? 10), 3, Math.max(3, w * 0.35));
    const dyOf = h => tdClamp(num(opts.dy ?? 8), 3, Math.max(3, h * 0.35));
    return tdPrim({
      out({ x, y, w, h }) {
        const dx = dxOf(w), dy = dyOf(h);
        return `M${r2(x)} ${r2(y + dy)}L${r2(x + dx)} ${r2(y)}H${r2(x + w)}V${r2(y + h - dy)}L${r2(x + w - dx)} ${r2(y + h)}H${r2(x)}Z`;
      },
      inset({ x, y, w, h }, side, t) {
        const dx = dxOf(w), dy = dyOf(h);
        if (side === 'L') return t < y + dy ? dx * (y + dy - t) / dy : 0;
        if (side === 'R') return t > y + h - dy ? dx * (t - (y + h - dy)) / dy : 0;
        if (side === 'T') return t < x + dx ? dy * (x + dx - t) / dx : 0;
        return t > x + w - dx ? dy * (t - (x + w - dx)) / dx : 0;
      },
      face: ({ y, h }) => [y + dyOf(h), y + h],
      det({ x, y, w, h }, stroke, fill) {
        const dx = dxOf(w), dy = dyOf(h), s = stroke || 'var(--um-border-2)', f = fill || 'var(--um-panel)';
        return `<path d="M${r2(x + 1)} ${r2(y + dy)}L${r2(x + dx)} ${r2(y + 1)}H${r2(x + w - 1)}L${r2(x + w - dx)} ${r2(y + dy)}Z" fill="color-mix(in srgb, var(--um-text) 8%, ${f})"/>`
          + `<path d="M${r2(x + w - dx)} ${r2(y + dy)}L${r2(x + w - 1)} ${r2(y + 1)}V${r2(y + h - dy)}L${r2(x + w - dx)} ${r2(y + h - 1)}Z" fill="color-mix(in srgb, var(--um-text) 16%, ${f})"/>`
          + `<path d="M${r2(x)} ${r2(y + dy)}H${r2(x + w - dx)}V${r2(y + h)}" class="n-det n-accent" stroke="${s}"/><path d="M${r2(x + w - dx)} ${r2(y + dy)}L${r2(x + w)} ${r2(y)}" class="n-det" stroke="${s}"/>`;
      },
    });
  },
  shield: (opts = {}) => {
    const shOf = h => tdClamp(Math.round(h * 0.14), 3, Math.max(3, h * 0.25));
    const axOf = h => tdClamp(num(opts.apex ?? Math.min(18, h * 0.36)), 5, Math.max(5, h * 0.55));
    return tdPrim({
      out({ x, y, w, h }) {
        const sh = shOf(h), ax = axOf(h);
        return `M${r2(x)} ${r2(y + sh)}L${r2(x + w / 2)} ${r2(y)}L${r2(x + w)} ${r2(y + sh)}V${r2(y + h - ax)}L${r2(x + w / 2)} ${r2(y + h)}L${r2(x)} ${r2(y + h - ax)}Z`;
      },
      inset({ x, y, w, h }, side, t) {
        const sh = shOf(h), ax = axOf(h);
        if (side === 'L' || side === 'R') {
          if (t < y + sh) return (w / 2) * (y + sh - t) / sh;
          if (t > y + h - ax) return (w / 2) * (t - (y + h - ax)) / ax;
          return 0;
        }
        return (side === 'T' ? sh : ax) * Math.min(1, Math.abs(t - x - w / 2) / (w / 2));
      },
      face: ({ y, h }) => [y + shOf(h), Math.max(y + shOf(h), y + h - axOf(h))],
      det({ x, y, w, h }, stroke) {
        return `<path d="M${r2(x + w / 2)} ${r2(y + 4)}V${r2(y + h - 4)}" class="n-det n-accent" stroke="${stroke || 'var(--um-accent)'}" opacity=".4"/>`;
      },
    });
  },
  diamond: (opts = {}) => {
    const chOf = (w, h) => tdClamp(num(opts.ch ?? 0), 0, Math.min(w, h) * 0.2);
    return tdPrim({
      out({ x, y, w, h }) {
        const c = chOf(w, h);
        if (!c) return `M${r2(x + w / 2)} ${r2(y)}L${r2(x + w)} ${r2(y + h / 2)}L${r2(x + w / 2)} ${r2(y + h)}L${r2(x)} ${r2(y + h / 2)}Z`;
        return `M${r2(x + w / 2 - c)} ${r2(y)}H${r2(x + w / 2 + c)}L${r2(x + w)} ${r2(y + h / 2 - c)}V${r2(y + h / 2 + c)}L${r2(x + w / 2 + c)} ${r2(y + h)}H${r2(x + w / 2 - c)}L${r2(x)} ${r2(y + h / 2 + c)}V${r2(y + h / 2 - c)}Z`;
      },
      inset({ x, y, w, h }, side, t) {
        const c = chOf(w, h);
        if (side === 'L' || side === 'R') {
          const dy = Math.max(0, Math.abs(t - y - h / 2) - c), span = Math.max(1, h / 2 - c);
          return (w / 2) * Math.min(1, dy / span);
        }
        const dx = Math.max(0, Math.abs(t - x - w / 2) - c), span = Math.max(1, w / 2 - c);
        return (h / 2) * Math.min(1, dx / span);
      },
      face: ({ y, h }) => [y, y + h],
    });
  },
  wireframeWin: (opts = {}) => {
    const barOf = h => tdClamp(num(opts.barH ?? 16), 10, Math.max(10, h * 0.45));
    return tdPrim({
      out: ({ x, y, w, h }, d) => tdRrect(x, y, w, h, 8 + d),
      inset: (n, side, t) => tdRectIn(n, side, t, 8),
      face: ({ y, h }) => [y + barOf(h), y + h],
      det({ x, y, w, h }, stroke, fill) {
        const b = barOf(h), s = stroke || 'var(--um-border-2)', f = fill || 'var(--um-panel)';
        const dots = [9, 15, 21].map(dx => `<circle cx="${r2(x + dx)}" cy="${r2(y + b / 2)}" r="2" class="n-dot" fill="${s}"/>`).join('');
        return `<path d="${tdRrect(x + 0.75, y + 0.75, Math.max(2, w - 1.5), Math.max(2, b - 0.75), [7.25, 7.25, 0, 0])}" fill="color-mix(in srgb, ${stroke || 'var(--um-accent)'} 10%, ${f})"/>`
          + `<path d="M${r2(x)} ${r2(y + b)}H${r2(x + w)}" class="n-det n-accent" stroke="${s}"/>${dots}`;
      },
    });
  },
  actorSilh: () => {
    const geom = ({ x, y, w, h }) => {
      const r = tdClamp(Math.round(Math.min(w, h) * 0.18), 6, 13);
      const cx = x + w / 2, hy = y + r;
      const bt = y + Math.max(6, r - 1);
      const sx = tdClamp(Math.round(w * 0.2), Math.min(6, Math.max(1, w / 2 - r)), Math.max(1, Math.min(20, w / 2 - r)));
      const sy = tdClamp(Math.round(h * 0.16), 5, Math.min(12, Math.max(5, h - r - 4)));
      const R = Math.min(10, w / 4, Math.max(2, (y + h - bt) / 2));
      const k = Math.sqrt(Math.max(0, r * r - (bt - hy) ** 2));
      return { r, cx, hy, bt, sx, sy, R, k };
    };
    return tdPrim({
      out(n) {
        const { x, y, w, h } = n, { r, cx, hy, bt, sx, sy, R, k } = geom(n), b = y + h;
        return `M${r2(x)} ${r2(bt + sy)}A${r2(sx)} ${r2(sy)} 0 0 1 ${r2(x + sx)} ${r2(bt)}H${r2(cx - k)}A${r2(r)} ${r2(r)} 0 ${bt > hy ? 1 : 0} 1 ${r2(cx + k)} ${r2(bt)}H${r2(x + w - sx)}A${r2(sx)} ${r2(sy)} 0 0 1 ${r2(x + w)} ${r2(bt + sy)}V${r2(b - R)}A${r2(R)} ${r2(R)} 0 0 1 ${r2(x + w - R)} ${r2(b)}H${r2(x + R)}A${r2(R)} ${r2(R)} 0 0 1 ${r2(x)} ${r2(b - R)}Z`;
      },
      inset(n, s, t) {
        const { x, y, w } = n, { r, cx, hy, bt, sx, sy, R } = geom(n);
        if (s === 'L' || s === 'R') {
          if (t < bt) return Math.max(0, (s === 'L' ? cx - x : x + w - cx) - Math.sqrt(Math.max(0, r * r - (t - hy) ** 2)));
          return t < bt + sy ? tdEllIn(sx, bt + sy - t, sy) : tdRectIn(n, s, t, R);
        }
        if (s === 'B') return tdRectIn(n, s, t, R);
        const u = t - cx;
        if (Math.abs(u) < r) return Math.max(0, Math.min(hy - Math.sqrt(Math.max(0, r * r - u * u)), bt) - y);
        const e = t < x + sx ? x + sx - t : t > x + w - sx ? t - x - w + sx : 0;
        return Math.max(0, bt - y + tdEllIn(sy, e, sx));
      },
      face: n => [geom(n).bt, n.y + n.h],
      det(n, stroke) {
        const { r, cx, hy, bt, k } = geom(n);
        return `<path d="M${r2(cx - k)} ${r2(bt)}A${r2(r)} ${r2(r)} 0 ${bt < hy ? 1 : 0} 0 ${r2(cx + k)} ${r2(bt)}" class="n-det n-accent" stroke="${stroke || 'var(--um-border-2)'}"/>`;
      },
    });
  },
  doubleWall: (opts = {}) => {
    const sideOf = (w, h) => tdClamp(num(opts.side ?? 6), 3, Math.max(3, Math.min(w, h) / 4));
    return tdPrim({
      out: ({ x, y, w, h }, d) => tdRrect(x, y, w, h, 8 + d),
      inset: (n, side, t) => tdRectIn(n, side, t, 8),
      face: ({ y, h }) => [y, y + h],
      det({ x, y, w, h }, stroke) {
        const s = sideOf(w, h);
        return `<path d="${tdRrect(x + s, y + s, Math.max(2, w - 2 * s), Math.max(2, h - 2 * s), Math.max(2, 8 - s))}" class="n-det n-accent" fill="none" stroke="${stroke || 'var(--um-border-2)'}"/>`;
      },
    });
  },
  wavyBoundary: (opts = {}) => {
    const ampOf = (w, h) => tdClamp(num(opts.amp ?? 3), 1, Math.min(8, w / 8, h / 8));
    return tdPrim({
      out({ x, y, w, h }) {
        const a = ampOf(w, h);
        const seg = (x0, y0, x1, y1) => {
          const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy) || 1;
          const nx = -dy / len, ny = dx / len;
          const cnt = Math.max(2, Math.round(len / 20) * 2);
          let out = '';
          for (let i = 0; i < cnt; i++) {
            const t0 = i / cnt, t1 = (i + 1) / cnt, tm = (t0 + t1) / 2, dir = i % 2 === 0 ? a : -a;
            out += `Q${r2(x0 + dx * tm + nx * dir)} ${r2(y0 + dy * tm + ny * dir)} ${r2(x0 + dx * t1)} ${r2(y0 + dy * t1)}`;
          }
          return out;
        };
        return `M${r2(x)} ${r2(y)}` + seg(x, y, x + w, y) + seg(x + w, y, x + w, y + h) + seg(x + w, y + h, x, y + h) + seg(x, y + h, x, y) + 'Z';
      },
      inset: () => 0,
      face: ({ y, h }) => [y, y + h],
      det: ({ x, y, w, h }, stroke) => `<path d="${tdRrect(x + 4, y + 4, Math.max(2, w - 8), Math.max(2, h - 8), 6)}" class="n-det n-accent" fill="none" stroke="${stroke || 'var(--um-rose)'}" stroke-dasharray="4 3" opacity=".45"/>`,
    });
  },
  markerCallout: (opts = {}) => {
    const radOf = (w, h) => tdClamp(num(opts.r ?? 6), 2.5, Math.min(w, h) / 2);
    const tail = Math.max(0, num(opts.tail ?? 0));
    return tdPrim({
      out({ x, y, w, h }, d) {
        const cx = x + w / 2, cy = y + h / 2, r = tdClamp(num(opts.r ?? 6) + d, 2.5, Math.min(w, h) / 2);
        return `M${r2(cx - r)} ${r2(cy)}A${r2(r)} ${r2(r)} 0 1 0 ${r2(cx + r)} ${r2(cy)}A${r2(r)} ${r2(r)} 0 1 0 ${r2(cx - r)} ${r2(cy)}Z`;
      },
      inset({ x, y, w, h }, side, t) {
        const cx = x + w / 2, cy = y + h / 2, r = radOf(w, h);
        if (side === 'L') return Math.max(0, (cx - x) - (Math.abs(t - cy) <= r ? Math.sqrt(Math.max(0, r * r - (t - cy) ** 2)) : 0));
        if (side === 'R') return Math.max(0, (x + w - cx) - (Math.abs(t - cy) <= r ? Math.sqrt(Math.max(0, r * r - (t - cy) ** 2)) : 0));
        if (side === 'T') return Math.max(0, (cy - y) - (Math.abs(t - cx) <= r ? Math.sqrt(Math.max(0, r * r - (t - cx) ** 2)) : 0));
        return Math.max(0, (y + h - cy) - (Math.abs(t - cx) <= r ? Math.sqrt(Math.max(0, r * r - (t - cx) ** 2)) : 0));
      },
      face({ y, w, h }) {
        const cy = y + h / 2, r = radOf(w, h);
        return [cy - r, cy + r];
      },
      det({ x, y, w, h }, stroke) {
        const cx = x + w / 2, cy = y + h / 2, r = radOf(w, h), s = stroke || 'var(--um-accent)';
        const dot = `<circle cx="${r2(cx)}" cy="${r2(cy)}" r="${r2(Math.max(1.5, r * 0.42))}" class="n-accent" fill="${s}"/>`; // filled, so no detail mark: the page hollows every n-det
        return tail > 0 ? `<path d="M${r2(cx + r)} ${r2(cy)}H${r2(cx + r + tail)}" class="n-det" stroke="${s}"/>${dot}` : dot;
      },
    });
  },
});

const PACK_GLYPHS = Object.freeze({
  // ArchiMate (12)
  goal: '<circle cx="8" cy="8" r="6"/><circle cx="8" cy="8" r="3"/><circle cx="8" cy="8" r=".8" fill="currentColor"/>',
  driver: '<circle cx="8" cy="8" r="5.5"/><path d="M8 1.5v13M1.5 8h13M3.5 3.5l9 9M12.5 3.5l-9 9"/>',
  stakeholder: '<circle cx="8" cy="5" r="2.4"/><path d="M3.2 13.5a4.8 4.2 0 0 1 9.6 0"/>',
  principle: '<path d="M3 2.5h10v11H3z"/><path d="M8 5.2v3.6M8 11v.4"/>',
  capability: '<rect x="2" y="2" width="3.5" height="3.5"/><rect x="6.25" y="2" width="3.5" height="3.5"/><rect x="10.5" y="2" width="3.5" height="3.5"/><rect x="2" y="6.25" width="3.5" height="3.5"/><rect x="6.25" y="6.25" width="3.5" height="3.5"/><rect x="10.5" y="6.25" width="3.5" height="3.5"/><rect x="2" y="10.5" width="3.5" height="3.5"/><rect x="6.25" y="10.5" width="3.5" height="3.5"/><rect x="10.5" y="10.5" width="3.5" height="3.5"/>',
  component: '<path d="M4.5 2.5h9v11h-9v-2M4.5 6.5v3M2 4.2h4v2.3H2zM2 9.5h4v2.3H2z"/>',
  interface: '<path d="M2 8h6"/><circle cx="11" cy="8" r="3"/>',
  service: '<rect x="2" y="4.5" width="12" height="7" rx="3.5"/>',
  process: '<path d="M2 5h8V3l4 5-4 5v-2H2z"/>',
  artifact: '<path d="M3.5 2h6.5l2.5 2.5V14h-9zM10 2v2.5h2.5M5.5 8h5M5.5 11h5"/>',
  node: '<path d="M2.5 5l5.5-3 5.5 3v6L8 14l-5.5-3zM2.5 5L8 8l5.5-3M8 8v6"/>',
  actor: '<circle cx="8" cy="3.5" r="2"/><path d="M8 5.5v4.5M4 7.5h8M8 10l-3 4.5M8 10l3 4.5"/>',
  // Security & Infra (12)
  shield: '<path d="M8 2L3 4v4c0 3.2 2.2 5.4 5 6 2.8-.6 5-2.8 5-6V4z"/><path d="M5.8 8.2L7.3 9.7l3-3.2"/>',
  lock: '<rect x="3.5" y="7" width="9" height="6.5" rx="1.2"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/>',
  key: '<circle cx="5.5" cy="8" r="2.6"/><path d="M8.1 8H14v2.2M11.5 8v1.8"/>',
  skull: '<path d="M3.5 8.5a4.5 4.5 0 1 1 9 0c0 1.6-.8 2.6-1.5 3.1V13.5H5v-1.9c-.7-.5-1.5-1.5-1.5-3.1z"/><circle cx="6.2" cy="8" r=".8" fill="currentColor"/><circle cx="9.8" cy="8" r=".8" fill="currentColor"/><path d="M7 13.5v-1.5M9 13.5v-1.5"/>',
  firewall: '<rect x="2" y="3" width="12" height="10" rx="1"/><path d="M2 6.3h12M2 9.7h12M6 3v3.3M10 6.3v3.4M6 9.7V13"/>',
  router: '<circle cx="8" cy="8" r="5.5"/><path d="M5 5l6 6M11 5l-6 6M5 7V5h2M11 9v2H9"/>',
  lb: '<circle cx="3.5" cy="8" r="1.5"/><path d="M5 8h3l4-4M8 8h5M8 8l4 4"/>',
  pod: '<path d="M8 1.8l5.2 3v6.4L8 14.2l-5.2-3V4.8z"/><path d="M5.5 6.5L8 5l2.5 1.5v3L8 11l-2.5-1.5z"/>',
  ingress: '<path d="M3 13V7a5 5 0 0 1 10 0v6M8 12V6.5M6 8.5L8 6.5l2 2"/>',
  secret: '<path d="M2.5 4h11v8h-11zM2.5 4l5.5 4.2L13.5 4"/><circle cx="8" cy="9.8" r="1.1"/>',
  hpa: '<path d="M2 8h12M4.5 5.5L2 8l2.5 2.5M11.5 5.5L14 8l-2.5 2.5M6.5 4.5v7M9.5 4.5v7"/>',
  rack: '<rect x="3" y="2" width="10" height="12" rx="1"/><path d="M3 6h10M3 10h10"/><circle cx="5.2" cy="4" r=".6" fill="currentColor"/><circle cx="5.2" cy="8" r=".6" fill="currentColor"/><circle cx="5.2" cy="12" r=".6" fill="currentColor"/>',
  // Data & Ops (12)
  bronze: '<ellipse cx="8" cy="4.2" rx="4.5" ry="1.8"/><path d="M3.5 4.2v7.6a4.5 1.8 0 0 0 9 0V4.2M6 8.5h4"/>',
  silver: '<ellipse cx="8" cy="4.2" rx="4.5" ry="1.8"/><path d="M3.5 4.2v7.6a4.5 1.8 0 0 0 9 0V4.2M5.5 7.5h5M5.5 10h5"/>',
  gold: '<ellipse cx="8" cy="4.2" rx="4.5" ry="1.8"/><path d="M3.5 4.2v7.6a4.5 1.8 0 0 0 9 0V4.2M5.5 6.8h5M5.5 9h5M5.5 11.2h5"/>',
  stream: '<path d="M2 5c2-1.5 4-1.5 6 0s4 1.5 6 0M2 8.5c2-1.5 4-1.5 6 0s4 1.5 6 0M2 12c2-1.5 4-1.5 6 0s4 1.5 6 0"/>',
  filter: '<path d="M2.5 3h11l-4.2 5v4.5l-2.6 1V8z"/>',
  pk: '<circle cx="5" cy="6" r="2.2"/><path d="M7.2 6H14v2M11.5 6v1.8M3 12h10"/>',
  fk: '<path d="M5.5 5.5H4a2.5 2.5 0 0 0 0 5h1.5M10.5 5.5H12a2.5 2.5 0 0 1 0 5h-1.5M5.5 8h5"/>',
  index: '<circle cx="6.8" cy="6.8" r="3.8"/><path d="M9.6 9.6l3.8 3.8"/>',
  play: '<path d="M4.5 3l8.5 5-8.5 5z"/>',
  gate: '<path d="M8 2l6 6-6 6-6-6zM5.8 8.2L7.3 9.7l3-3.2"/>',
  auto: '<circle cx="8" cy="8" r="2.4"/><path d="M8 2v2M8 12v2M2 8h2M12 8h2M3.8 3.8l1.4 1.4M10.8 10.8l1.4 1.4M12.2 3.8l-1.4 1.4M5.2 10.8l-1.4 1.4"/>',
  alert: '<path d="M8 2.2L1.8 13.2h12.4zM8 6.5v3.2M8 11.4v.4"/>',
  // Tech & Sci (6)
  branch: '<circle cx="4.5" cy="3.5" r="1.5"/><circle cx="4.5" cy="12.5" r="1.5"/><circle cx="11.5" cy="5.5" r="1.5"/><path d="M4.5 5v6M11.5 7c0 2.5-7 2-7 4"/>',
  tag: '<path d="M2.5 8.2V3h5.2l5.8 5.8-5.2 5.2z"/><circle cx="5.5" cy="6" r=".8" fill="currentColor"/>',
  merge: '<circle cx="4.5" cy="3.5" r="1.5"/><circle cx="11.5" cy="3.5" r="1.5"/><circle cx="8" cy="12.5" r="1.5"/><path d="M4.5 5c0 3 3.5 3 3.5 6M11.5 5c0 3-3.5 3-3.5 6"/>',
  fastener: '<path d="M4 3h8l-1 3H5zM6 6v7.5M10 6v7.5M5.5 8.5h5M5.5 11h5"/>',
  catalyst: '<path d="M2 11l6.5-5"/><circle cx="10.8" cy="4.8" r="2.2"/><path d="M8.5 11.5h5"/>',
  pin: '<circle cx="6.5" cy="8" r="2.5"/><path d="M9 8h5"/>',
  // Phase 4 (18)
  'ai.agent': '<circle cx="8" cy="5.2" r="2.2"/><path d="M8 7.4v2.6M4.2 13.2a3.8 2.8 0 0 1 7.6 0"/><circle cx="3" cy="4" r="1.2"/><circle cx="13" cy="4" r="1.2"/><path d="M4.1 4.5l1.8.6M11.9 4.5l-1.8.6"/>',
  'ai.vector': '<path d="M3 13V3M3 13h10"/><path d="M3 13l8.5-8.5M8.5 4.5h3v3"/><path d="M3 13l5-2.5M6.5 9.2l1.5 1.3-1.3 1.5"/>',
  'ai.tensor': '<rect x="2.5" y="4.5" width="8.5" height="8.5" rx="1"/><path d="M5.3 4.5v8.5M8.2 4.5v8.5M2.5 7.3h8.5M2.5 10.2h8.5M5 4.5l2.2-2.2h6.3v8.5l-2.5 2.2"/>',
  'ai.eval': '<path d="M2.5 13.5h11"/><rect x="3.5" y="8" width="2.2" height="5.5"/><rect x="6.9" y="5" width="2.2" height="8.5"/><rect x="10.3" y="6.8" width="2.2" height="6.7"/><path d="M4 4.5l2-2 2 2"/>',
  'cloud.oci': '<path d="M4.5 12.5h7a3 3 0 0 0 .4-5.97A4 4 0 0 0 4.3 5.7 2.8 2.8 0 0 0 4.5 12.5z"/><rect x="5.5" y="8" width="5" height="2.4" rx="1.2"/>',
  'cloud.cloudflare': '<path d="M4 12.2h8.2a2.6 2.6 0 0 0 .3-5.18A3.6 3.6 0 0 0 5.5 6.2 2.5 2.5 0 0 0 4 12.2z"/><path d="M2 10h2M12.5 6l1.5-1.2M13 8.5h1.5"/>',
  'cloud.alibaba': '<path d="M5 4.5H3a1 1 0 0 0-1 1v5a1 1 0 0 0 1 1h2M11 4.5h2a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-2"/><path d="M5.5 8h5"/><circle cx="8" cy="8" r="1" fill="currentColor"/>',
  'cloud.cncf': '<circle cx="8" cy="8" r="4.5"/><circle cx="8" cy="8" r="1.5"/><path d="M8 2v2M8 12v2M2 8h2M12 8h2M3.8 3.8l1.4 1.4M10.8 10.8l1.4 1.4M12.2 3.8l-1.4 1.4M5.2 10.8l-1.4 1.4"/>',
  'devops.pipeline': '<path d="M2 5h4l2 3-2 3H2l2-3zM8 5h4l2 3-2 3H8l2-3z"/>',
  'sec.mitre': '<rect x="2.5" y="2.5" width="11" height="11" rx="1.2"/><path d="M2.5 6.2h11M2.5 9.8h11M6.2 2.5v11M9.8 2.5v11"/><circle cx="8" cy="8" r="1.1" fill="currentColor"/>',
  'rel.andGate': '<path d="M2 5.5h2.5M2 10.5h2.5M11.5 8H14M4.5 3.5h3.5a4.5 4.5 0 0 1 0 9H4.5z"/>',
  'rel.orGate': '<path d="M2 5.5h3M2 10.5h3M12 8h2M4 3.5c1.8 2.5 1.8 6.5 0 9h3c2.5 0 4.2-1.8 5-4.5-.8-2.7-2.5-4.5-5-4.5z"/>',
  'proc.petri': '<circle cx="5.5" cy="8" r="3.5"/><circle cx="5.5" cy="8" r="1" fill="currentColor"/><path d="M9 8h2.5"/><rect x="11.5" y="3.5" width="2" height="9" fill="currentColor"/>',
  'ux.browser': '<rect x="2" y="2.5" width="12" height="11" rx="1.5"/><path d="M2 5.8h12"/><circle cx="4" cy="4.1" r=".5" fill="currentColor"/><circle cx="5.8" cy="4.1" r=".5" fill="currentColor"/><path d="M4 8.2h4v3.2H4zM9.8 8.2H12M9.8 10.6H12"/>',
  'hw.andGate': '<path d="M2 5.5h2.5M2 10.5h2.5M11.8 8H14M4.5 3.5h3.3a4.5 4.5 0 0 1 0 9H4.5z"/><circle cx="8" cy="8" r=".7" fill="currentColor"/>',
  'hw.orGate': '<path d="M2 5.5h2.5M2 10.5h2.5M12.2 8H14M3.8 3.5c1.6 2.5 1.6 6.5 0 9h3.2c2.6 0 4.3-1.8 5.2-4.5-.9-2.7-2.6-4.5-5.2-4.5z"/>',
  'ind.valve': '<path d="M2.5 5l11 6V5l-11 6zM8 8V3.5M5.5 3.5h5"/>',
  'ind.pump': '<circle cx="7.5" cy="8.5" r="4.2"/><path d="M7.5 4.3H14v2.5M4.5 12.7l-1.5 1.5h9l-1.5-1.5"/>',
});

function tdIconDataSrc(raw) {
  const s = typeof raw === 'string' ? raw : raw && typeof raw === 'object' ? raw.src : null;
  const m = typeof s === 'string' ? /^([^;,]*[;,])([\s\S]*)$/.exec(s) : null;
  const head = m ? m[1].replace(/[\t\n\r]/g, '').replace(/^[\0- ]+/, '') : '';
  return /^data:image\/[\w.+-]+[;,]$/i.test(head) ? head + m[2] : null;
}

function drawPackGlyph(id, x, y, size = 16, opts = {}) {
  const key = String(id ?? '');
  if (!key) return '';
  const nx = num(x), ny = num(y), sz = Math.max(1, num(size || 16));
  const cls = opts && typeof opts.className === 'string' && opts.className.trim() ? opts.className.trim() : '';
  const clsAttr = cls ? ` class="${esc(cls)}"` : '';
  const icons = (opts && opts.icons) || (opts && opts.D && opts.D.icons) || null;
  if (icons && typeof icons === 'object' && Object.hasOwn(icons, key)) {
    const src = tdIconDataSrc(icons[key]);
    if (src) {
      return `<image href="${esc(src)}" x="${r2(nx)}" y="${r2(ny)}" width="${r2(sz)}" height="${r2(sz)}" preserveAspectRatio="xMidYMid meet"${clsAttr}/>`;
    }
  }
  if (!Object.hasOwn(PACK_GLYPHS, key)) return '';
  const color = opts && typeof opts.color === 'string' && opts.color ? opts.color : 'currentColor';
  return `<svg x="${r2(nx)}" y="${r2(ny)}" width="${r2(sz)}" height="${r2(sz)}" viewBox="0 0 16 16" fill="none" stroke="${esc(color)}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${clsAttr}>${PACK_GLYPHS[key]}</svg>`;
}

const tdCircPath = (cx, cy, r) => `M${r2(cx - r)} ${r2(cy)}A${r2(r)} ${r2(r)} 0 1 0 ${r2(cx + r)} ${r2(cy)}A${r2(r)} ${r2(r)} 0 1 0 ${r2(cx - r)} ${r2(cy)}Z`;

function gatePath(kind, x, y, w, h) {
  const gx = num(x), gy = num(y), gw = Math.max(8, num(w || 48)), gh = Math.max(8, num(h || 32));
  const k = String(kind ?? 'AND').trim().toUpperCase().replace(/[_\s]+/g, '-');
  const neg = k === 'NAND' || k === 'NOR' || k === 'XNOR' || k === 'NOT';
  const br = neg ? tdClamp(Math.min(gw, gh) * 0.12, 2.5, 5) : 0;
  const bx1 = gx + gw - br * 2;
  const bub = neg ? tdCircPath(bx1 + br, gy + gh / 2, br) : '';
  if (k === 'NOT' || k === 'BUF' || k === 'BUFFER') {
    return `M${r2(gx)} ${r2(gy)}L${r2(bx1)} ${r2(gy + gh / 2)}L${r2(gx)} ${r2(gy + gh)}Z${bub}`;
  }
  if (k === 'INHIBIT') {
    const p = Math.min(gw * 0.25, gh * 0.35);
    return `M${r2(gx + p)} ${r2(gy)}H${r2(gx + gw - p)}L${r2(gx + gw)} ${r2(gy + gh / 2)}L${r2(gx + gw - p)} ${r2(gy + gh)}H${r2(gx + p)}L${r2(gx)} ${r2(gy + gh / 2)}Z`;
  }
  if (k === 'OR' || k === 'NOR' || k === 'XOR' || k === 'XNOR') {
    const isXor = k === 'XOR' || k === 'XNOR';
    const x0 = isXor ? gx + Math.max(4, gw * 0.12) : gx;
    const span = Math.max(4, bx1 - x0);
    const cin = Math.max(3, span * 0.22);
    const body = `M${r2(x0)} ${r2(gy)}Q${r2(x0 + span * 0.55)} ${r2(gy)} ${r2(bx1)} ${r2(gy + gh / 2)}Q${r2(x0 + span * 0.55)} ${r2(gy + gh)} ${r2(x0)} ${r2(gy + gh)}Q${r2(x0 + cin)} ${r2(gy + gh / 2)} ${r2(x0)} ${r2(gy)}Z`;
    const xorArc = isXor ? `M${r2(gx)} ${r2(gy)}Q${r2(gx + cin)} ${r2(gy + gh / 2)} ${r2(gx)} ${r2(gy + gh)}` : '';
    return `${xorArc}${body}${bub}`;
  }
  const rad = Math.min(gh / 2, Math.max(2, (bx1 - gx) * 0.6));
  const fx = Math.max(gx + 1, bx1 - rad);
  const body = `M${r2(gx)} ${r2(gy)}H${r2(fx)}A${r2(rad)} ${r2(gh / 2)} 0 0 1 ${r2(fx)} ${r2(gy + gh)}H${r2(gx)}Z`;
  const pand = k === 'PRIORITY-AND' || k === 'PAND' ? `M${r2(gx)} ${r2(gy + gh * 0.72)}H${r2(bx1 - rad * 0.2)}` : '';
  return `${body}${pand}${bub}`;
}

function pidSymbol(kind, x, y, r = 16) {
  const cx = num(x), cy = num(y), rad = Math.max(4, num(r || 16));
  const k = String(kind ?? 'valve').trim().toLowerCase().replace(/[_\s]+/g, '-');
  if (k === 'centrifugal-pump' || k === 'pump') {
    const cr = rad * 0.72;
    return `${tdCircPath(cx, cy, cr)}M${r2(cx)} ${r2(cy - cr)}H${r2(cx + rad)}V${r2(cy - rad * 0.3)}M${r2(cx - rad * 0.55)} ${r2(cy + rad * 0.65)}L${r2(cx - rad * 0.8)} ${r2(cy + rad)}H${r2(cx + rad * 0.8)}L${r2(cx + rad * 0.55)} ${r2(cy + rad * 0.65)}`;
  }
  if (k === 'vessel' || k === 'tank') {
    const vw = rad * 0.65, vh = rad * 0.55, ry = rad * 0.42;
    return `M${r2(cx - vw)} ${r2(cy - vh)}A${r2(vw)} ${r2(ry)} 0 0 1 ${r2(cx + vw)} ${r2(cy - vh)}V${r2(cy + vh)}A${r2(vw)} ${r2(ry)} 0 0 1 ${r2(cx - vw)} ${r2(cy + vh)}Z`;
  }
  if (k === 'heat-exchanger' || k === 'exchanger') {
    const cr = rad * 0.82;
    return `${tdCircPath(cx, cy, cr)}M${r2(cx - cr)} ${r2(cy)}H${r2(cx - rad * 0.4)}L${r2(cx - rad * 0.15)} ${r2(cy - rad * 0.4)}L${r2(cx + rad * 0.15)} ${r2(cy + rad * 0.4)}L${r2(cx + rad * 0.4)} ${r2(cy)}H${r2(cx + cr)}`;
  }
  if (k === 'sensor') {
    const cr = rad * 0.72;
    return `${tdCircPath(cx, cy, cr)}M${r2(cx - rad)} ${r2(cy)}H${r2(cx + rad)}M${r2(cx)} ${r2(cy - rad)}V${r2(cy + rad)}`;
  }
  if (k === 'transmitter') {
    const cr = rad * 0.78;
    return `${tdCircPath(cx, cy, cr)}M${r2(cx - cr)} ${r2(cy)}H${r2(cx + cr)}M${r2(cx)} ${r2(cy + cr)}V${r2(cy + rad * 1.15)}`;
  }
  const dy = rad * 0.65;
  return `M${r2(cx - rad)} ${r2(cy - dy)}L${r2(cx + rad)} ${r2(cy + dy)}V${r2(cy - dy)}L${r2(cx - rad)} ${r2(cy + dy)}ZM${r2(cx)} ${r2(cy)}V${r2(cy - rad * 0.85)}M${r2(cx - rad * 0.45)} ${r2(cy - rad * 0.85)}H${r2(cx + rad * 0.45)}`;
}

function arcSlice(cx, cy, rIn, rOut, a0, a1) {
  const x = num(cx), y = num(cy), ri = Math.max(0, num(rIn)), ro = Math.max(ri + 0.5, num(rOut || 24));
  const s0 = num(a0), s1 = num(a1), span = s1 - s0;
  if (Math.abs(span) < 1e-6) return '';
  if (Math.abs(span) >= Math.PI * 2 - 1e-4) {
    const outer = tdCircPath(x, y, ro);
    return ri > 0.01 ? `${outer}${tdCircPath(x, y, ri)}` : outer;
  }
  const pt = (r, a) => [x + r * Math.cos(a), y + r * Math.sin(a)];
  const p0 = pt(ro, s0), p1 = pt(ro, s1);
  const large = Math.abs(span) > Math.PI ? 1 : 0, sweep = span >= 0 ? 1 : 0;
  if (ri <= 0.01) {
    return `M${r2(x)} ${r2(y)}L${r2(p0[0])} ${r2(p0[1])}A${r2(ro)} ${r2(ro)} 0 ${large} ${sweep} ${r2(p1[0])} ${r2(p1[1])}Z`;
  }
  const q1 = pt(ri, s1), q0 = pt(ri, s0);
  return `M${r2(p0[0])} ${r2(p0[1])}A${r2(ro)} ${r2(ro)} 0 ${large} ${sweep} ${r2(p1[0])} ${r2(p1[1])}L${r2(q1[0])} ${r2(q1[1])}A${r2(ri)} ${r2(ri)} 0 ${large} ${sweep ? 0 : 1} ${r2(q0[0])} ${r2(q0[1])}Z`;
}

function sparkPath(pts, x, y, w, h) {
  if (!Array.isArray(pts) || !pts.length) return '';
  const bx = num(x), by = num(y), bw = Math.max(1, num(w || 64)), bh = Math.max(1, num(h || 24));
  const pairs = Array.isArray(pts[0]);
  const coords = pairs
    ? pts.filter(p => Array.isArray(p) && p.length >= 2 && Number.isFinite(+p[0]) && Number.isFinite(+p[1])).map(p => [+p[0], +p[1]])
    : pts.filter(v => Number.isFinite(+v)).map((v, i) => [i, +v]);
  if (!coords.length) return '';
  if (coords.length === 1) return `M${r2(bx)} ${r2(by + bh / 2)}H${r2(bx + bw)}`;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const [px, py] of coords) {
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;
  }
  const spanX = maxX - minX || 1, spanY = maxY - minY || 1;
  return 'M' + coords.map(([px, py]) => {
    const sx = bx + ((px - minX) / spanX) * bw;
    const sy = by + bh - ((py - minY) / spanY) * bh;
    return `${r2(sx)} ${r2(sy)}`;
  }).join('L');
}

function railroadTurn(x0, y0, x1, y1, r = 10) {
  const ax = num(x0), ay = num(y0), bx = num(x1), by = num(y1);
  const dx = bx - ax, dy = by - ay;
  if (Math.abs(dy) < 0.5) return `M${r2(ax)} ${r2(ay)}H${r2(bx)}`;
  if (Math.abs(dx) < 0.5) return `M${r2(ax)} ${r2(ay)}V${r2(by)}`;
  const rad = tdClamp(num(r || 10), 1, Math.min(Math.abs(dx) / 2, Math.abs(dy) / 2));
  const sx = Math.sign(dx), sy = Math.sign(dy), mx = (ax + bx) / 2;
  const sw1 = sx * sy > 0 ? 1 : 0, sw2 = sw1 ? 0 : 1;
  return `M${r2(ax)} ${r2(ay)}H${r2(mx - sx * rad)}A${r2(rad)} ${r2(rad)} 0 0 ${sw1} ${r2(mx)} ${r2(ay + sy * rad)}V${r2(by - sy * rad)}A${r2(rad)} ${r2(rad)} 0 0 ${sw2} ${r2(mx + sx * rad)} ${r2(by)}H${r2(bx)}`;
}

const TYPED_SHAPES = Object.freeze({ gatePath, pidSymbol, arcSlice, sparkPath, railroadTurn });
TYPED.shapes = TYPED_SHAPES;

function minOf(arr, fallback = 0) {
  if (!Array.isArray(arr) || !arr.length) return fallback;
  let m = Infinity;
  for (let i = 0; i < arr.length; i++) {
    const v = Number(arr[i]);
    if (Number.isFinite(v) && v < m) m = v;
  }
  return m === Infinity ? fallback : m;
}

function maxOf(arr, fallback = 0) {
  if (!Array.isArray(arr) || !arr.length) return fallback;
  let m = -Infinity;
  for (let i = 0; i < arr.length; i++) {
    const v = Number(arr[i]);
    if (Number.isFinite(v) && v > m) m = v;
  }
  return m === -Infinity ? fallback : m;
}

function safeNum(v, fallback = 0, lo = -1e5, hi = 1e5) {
  if (v === null || v === undefined || v === '') return fallback;
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return n < lo ? lo : n > hi ? hi : n;
}

function safePin(raw, lo = -1e4, hi = 1e4) {
  if (!raw) return null;
  if (Array.isArray(raw)) {
    const x = Number(raw[0]), y = Number(raw[1]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    return [x < lo ? lo : x > hi ? hi : x, y < lo ? lo : y > hi ? hi : y];
  }
  if (typeof raw === 'object') {
    const x = Number(raw.x), y = Number(raw.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    return { x: x < lo ? lo : x > hi ? hi : x, y: y < lo ? lo : y > hi ? hi : y };
  }
  return null;
}

function tdSegHitsBox(a, b, r) {
  if (!(Math.max(a[0], b[0]) > r.x && Math.min(a[0], b[0]) < r.x + r.w && Math.max(a[1], b[1]) > r.y && Math.min(a[1], b[1]) < r.y + r.h)) return false;
  if (a[0] === b[0] || a[1] === b[1]) return true;
  let t0 = 0, t1 = 1;
  const dx = b[0] - a[0], dy = b[1] - a[1];
  for (const [p, q] of [[-dx, a[0] - r.x], [dx, r.x + r.w - a[0]], [-dy, a[1] - r.y], [dy, r.y + r.h - a[1]]]) {
    const t = q / p;
    if (p < 0) { if (t > t0) t0 = t; } else if (t < t1) t1 = t;
  }
  return t0 < t1;
}

function tdBoxesHit(a, b, pad = 2) {
  return a.x < b.x + b.w + pad && a.x + a.w + pad > b.x && a.y < b.y + b.h + pad && a.y + a.h + pad > b.y;
}

function placeEdgeLabel(e, nodes, edges, bounds) {
  if (!e || e.lbl || e.label == null || String(e.label).trim() === '') return null;
  const pts = Array.isArray(e.pts) ? e.pts : [];
  if (pts.length < 2) return null;
  const text = String(e.label).trim();
  const lines = text.split(EDGE_BREAK);
  const w = Math.max(24, Math.ceil(linesW(lines, 11)) + 14);
  const h = Math.max(18, 10 + lines.length * EDGE_LH);

  const segs = [];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len > 1) segs.push({ a, b, len });
  }
  if (!segs.length) return null;
  segs.sort((u, v) => v.len - u.len);

  const boxNodes = Array.isArray(nodes) ? nodes.filter(n => n && !n.holder && n.shape !== 'sec-boundary' && n.w > 0 && n.h > 0) : [];
  const otherEdges = Array.isArray(edges) ? edges.filter(x => x && x !== e) : [];
  const cands = [];
  for (let si = 0; si < Math.min(3, segs.length); si++) {
    const { a, b, len } = segs[si];
    const ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len;
    const nx = -uy, ny = ux;
    const fracSet = len >= w + 24 ? [0.5, 0.35, 0.65, 0.25, 0.75] : [0.5, 0.3, 0.7];
    const offSet = [0, -16, 16, -26, 26, -38, 38, -52, 52];
    for (const off of offSet) {
      for (const frac of fracSet) {
        const cx = a[0] + (b[0] - a[0]) * frac + nx * off;
        const cy = a[1] + (b[1] - a[1]) * frac + ny * off;
        const cand = { x: r2(cx - w / 2), y: r2(cy - h / 2), w, h, text };
        const Lcheck = { x: cand.x - 1, y: cand.y - 1, w: cand.w + 2, h: cand.h + 2 };
        let otherEdgeHits = 0, labelHits = 0, nodeHits = 0, ownHit = 0;
        for (const oe of otherEdges) {
          const ops = oe.pts || [];
          for (let k = 1; k < ops.length; k++) {
            if (tdSegHitsBox(ops[k - 1], ops[k], { x: cand.x + 1, y: cand.y + 1, w: cand.w - 2, h: cand.h - 2 })) { otherEdgeHits++; break; }
          }
          if (oe.lbl && tdBoxesHit(Lcheck, oe.lbl, 2)) labelHits++;
        }
        for (const bn of boxNodes) {
          if (tdBoxesHit(Lcheck, bn, 2)) nodeHits++;
        }
        if (Math.abs(off) > 0) {
          for (let k = 1; k < pts.length; k++) {
            if (tdSegHitsBox(pts[k - 1], pts[k], { x: cand.x + 1, y: cand.y + 1, w: cand.w - 2, h: cand.h - 2 })) { ownHit++; break; }
          }
        }
        const score = otherEdgeHits * 100 + labelHits * 60 + nodeHits * 10 + ownHit * 4 + Math.abs(off) * 0.1 + Math.abs(frac - 0.5) * 2;
        cands.push({ cand, score, cleanHard: otherEdgeHits === 0 && labelHits === 0 });
      }
    }
  }
  cands.sort((u, v) => (u.cleanHard !== v.cleanHard ? (u.cleanHard ? -1 : 1) : u.score - v.score));
  const best = cands[0] ? cands[0].cand : { x: r2((pts[0][0] + pts[1][0]) / 2 - w / 2), y: r2((pts[0][1] + pts[1][1]) / 2 - h / 2), w, h, text };
  e.lbl = best;
  if (bounds && Number.isFinite(bounds.x) && Number.isFinite(bounds.y) && Number.isFinite(bounds.w) && Number.isFinite(bounds.h)) {
    const x0 = Math.min(bounds.x, best.x - 12);
    const y0 = Math.min(bounds.y, best.y - 12);
    const x1 = Math.max(bounds.x + bounds.w, best.x + best.w + 12);
    const y1 = Math.max(bounds.y + bounds.h, best.y + best.h + 12);
    bounds.x = r2(x0);
    bounds.y = r2(y0);
    bounds.w = r2(x1 - x0);
    bounds.h = r2(y1 - y0);
  }
  return best;
}

function resolveOverlaps(nodes, pad = 12, { axis = 'both', maxPasses = 28, filter = null } = {}) {
  const list = Array.isArray(nodes) ? nodes.filter(n => n && !n.holder && n.shape !== 'sec-boundary' && n.w > 0 && n.h > 0 && (!filter || filter(n))) : [];
  for (let pass = 0; pass < maxPasses; pass++) {
    let moved = false;
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        if (a.owner === b.id || b.owner === a.id) continue;
        const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) + pad;
        const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) + pad;
        if (ox > 0 && oy > 0) {
          moved = true;
          const acx = a.x + a.w / 2, acy = a.y + a.h / 2;
          const bcx = b.x + b.w / 2, bcy = b.y + b.h / 2;
          let dirX = bcx - acx, dirY = bcy - acy;
          if (Math.abs(dirX) < 1e-3 && Math.abs(dirY) < 1e-3) { dirX = (j % 2 ? 1 : -1); dirY = 1; }
          const moveX = axis === 'x' || (axis === 'both' && ox <= oy);
          if (moveX) {
            const sx = dirX >= 0 ? 1 : -1;
            const shift = ox / 2 + 0.5;
            a.x = r2(a.x - sx * shift);
            b.x = r2(b.x + sx * shift);
          } else {
            const sy = dirY >= 0 ? 1 : -1;
            const shift = oy / 2 + 0.5;
            a.y = r2(a.y - sy * shift);
            b.y = r2(b.y + sy * shift);
          }
        }
      }
    }
    if (!moved) break;
  }
  return list;
}

export { brLines, endLabels, ENDS, goneIn, liveLine, liveOf, tdBoxGrid, PRIMITIVES, PACK_GLYPHS, drawPackGlyph, TYPED_SHAPES, minOf, maxOf, safeNum, safePin, placeEdgeLabel, resolveOverlaps };
