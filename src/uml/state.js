import { apply } from '../core/apply.js';
import { aKind, everyOwn, passCtx, registerDiagramType, countOf } from '../core/registry.js';
import { esc, fit, textW, widest, wrap2, wrapLines } from '../core/text.js';
import { SHAPE, portsOn, r2, accentRing } from '../draw/shapes.js';
import { layoutTyped } from '../typed/layout.js';
import { brLines } from '../typed/draw.js';
import '../typed/edit.js'; // TYPED.edit, which asks edits.member for the activity rows below
import { commentConnect, commentLinkProblems, umlModelMemo } from './class.js'; // SHAPE.note, a comment's look too
import { flowWrap } from './flow.js'; // SHAPE.initial, final, diamond and bar too
import { lineRemoved, ovGone, ownIndex, ownersOn, readingOrder } from './owners.js';
import { parseTransition, printTransition, transitionText } from './transition.js';
import { copyOf, usedIds, jsonText, labelOr, elName, isGone } from '../core/model.js';
import { snKindName } from './structure.js';

/* ---------- the state machine diagram, uml.state-machine (work package 4.6, notes/stage-4.md §6, §10) ----------
   States (a rounded box, its name, then one compartment of rows: entry, do and exit, then each internal transition), a
   composite state with a shown substate as a box (src/uml/owners.js's look) and closed with UML's decomposition
   indicator, its regions nested boxes with no border when it has two or more (a dashed divider in the gap before each but
   the first, the regions stretched across their state after the layout, on a copy); pseudostates by kind (initial, choice,
   junction, fork, join, shallow and deep history, terminate) and the final state; transitions as lines with an open arrow,
   their label the printed `trigger [guard] / effect` (src/uml/transition.js) cut at 280 px; comments. Laid out by
   layoutTyped from the host's ranking, repair and reroute off (§17). Ships in lib/umlimator-all.js only. */

const ST_OBJ = x => x !== null && typeof x === 'object' && !Array.isArray(x), ST_ARR = x => (Array.isArray(x) ? x : []);
const ST_HAS = x => x != null && String(x).trim() !== '';
const ST_PROPS = x => (ST_OBJ(x && x.props) ? x.props : {});
const ST_OWN = (o, k) => { try { return o != null && Object.hasOwn(o, k) ? o[k] : undefined; } catch { return undefined; } };
const stName = elName;
const stStereo = x => ST_ARR(ST_PROPS(x).stereotypes).filter(ST_HAS).map(String);
const stPlural = (k, w) => countOf(k, w);
const ST_VERTEX = ['uml.State', 'uml.Pseudostate', 'uml.FinalState'];
const ST_LINES = ['uml.Transition', 'uml.CommentLink'];
const ST_ACTS = ['entry', 'do', 'exit'];
const ST_KINDS = ['initial', 'choice', 'junction', 'fork', 'join', 'shallowHistory', 'deepHistory', 'terminate'];
const ST_KIND_WORD = { initial: 'Initial pseudostate', choice: 'Choice', junction: 'Junction', fork: 'Fork', join: 'Join', shallowHistory: 'Shallow history', deepHistory: 'Deep history', terminate: 'Terminate' };
const ST_KIND_SHAPE = { initial: 'initial', choice: 'diamond', junction: 'junction', fork: 'bar', join: 'bar', shallowHistory: 'history', deepHistory: 'history', terminate: 'terminate' };
const stKind = x => { const k = ST_PROPS(x).kind; return ST_KINDS.includes(k) ? k : null; };
const stMembers = (x, t) => ST_ARR(x && x.members).filter(m => ST_OBJ(m) && m.type === t);
// a transition's parts as text (§7): the printed form, or the parts joined when they would not read back
const stPartsText = x => { const p = ST_PROPS(x); return printTransition(p) ?? transitionText(p); };

/* ---- the shapes (§4.1): junction, history, terminate, and the state's look and frames ---- */
const ST = { line: 'var(--um-muted)', ink: 'var(--um-text)', bg: 'var(--um-stage-bg)', hit: 12, name: 12, nlh: 16, nmax: 180, st: 11, sth: 14, row: 11, rl: 15, padX: 10, padY: 8, minW: 96, maxW: 320, minH: 36, dec: 12 };
const stNode = (n, shape, said, inner) => `<g class="node ${shape}" data-id="${esc(n.id)}" data-shape="${shape}" tabindex="-1" role="img" aria-label="${esc(n.aria || said)}">${inner}</g>`;
// ponytail: flow.js's circle helpers, which it does not export
const stCircle = (n, d = 0) => { const r = n.w / 2 + d, cx = n.x + n.w / 2, cy = n.y + n.h / 2;
  return `M${r2(cx - r)} ${r2(cy)}A${r2(r)} ${r2(r)} 0 1 0 ${r2(cx + r)} ${r2(cy)}A${r2(r)} ${r2(r)} 0 1 0 ${r2(cx - r)} ${r2(cy)}Z`; };
const stCircleIn = (n, s, t) => { const r = n.w / 2, u = t - (s === 'L' || s === 'R' ? n.y + n.h / 2 : n.x + n.w / 2); return r * (1 - Math.sqrt(Math.max(0, 1 - (u / r) ** 2))); };
const stHit = n => `<circle cx="${r2(n.x + n.w / 2)}" cy="${r2(n.y + n.h / 2)}" r="${ST.hit}" class="fl-hit" fill="transparent"/>`;
const stBody = (d, fill, stroke = ST.line) => `<path d="${d}" class="n-mask"/><path d="${d}" class="n-body" fill="${fill}" stroke="${stroke}"/>`;
SHAPE.junction = { size: () => ({ w: 12, h: 12 }), out: stCircle, inset: stCircleIn, draw: n => stNode(n, 'junction', 'Junction', stHit(n) + stBody(stCircle(n), ST.ink, ST.ink) + accentRing(stCircle(n), ST.line)) };
SHAPE.history = { size: () => ({ w: 24, h: 24 }), out: stCircle, inset: stCircleIn,
  draw: n => stNode(n, 'history', n.deep ? 'Deep history' : 'Shallow history', stBody(stCircle(n), ST.bg)
    + accentRing(stCircle(n), ST.line)
    + `<text x="${r2(n.x + n.w / 2)}" y="${r2(n.y + n.h / 2 + 4)}" text-anchor="middle" class="c-name" fill="${ST.ink}" style="font:600 11px var(--um-sans, sans-serif)">${n.deep ? 'H*' : 'H'}</text>`) };
SHAPE.terminate = { size: () => ({ w: 20, h: 20 }), out: (n, d = 0) => `M${r2(n.x - d)} ${r2(n.y - d)}H${r2(n.x + n.w + d)}V${r2(n.y + n.h + d)}H${r2(n.x - d)}Z`, inset: () => 0,
  draw: n => stNode(n, 'terminate', 'Terminate', stHit(n) + `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" class="n-mask" style="fill:transparent"/>`
    + `<path d="M${n.x} ${n.y}L${n.x + n.w} ${n.y + n.h}M${n.x + n.w} ${n.y}L${n.x} ${n.y + n.h}" class="n-body n-accent" fill="none" stroke="${ST.ink}" stroke-width="2"/>`) };

// a state's texts: stereotypes, its name on up to three lines, then its compartment's rows (n.rows: [text]; n.collapsed holds
// 'activities' to hide it; n.cap: at most that many, then "+k more"), and the decomposition indicator's strip (n.composite)
function stParts(n) {
  const st = ST_ARR(n.stereotypes).filter(ST_HAS).map(t => `«${t}»`), ls = flowWrap(n.label, ST.name, ST.nmax, 3);
  const all = ST_ARR(n.acts), shown = ST_ARR(n.collapsed).includes('activities') ? null : all, cap = Number.isFinite(n.cap) ? Math.max(0, Math.floor(n.cap)) : Infinity;
  // each row a line per break its author put in (an entry, an internal transition: F2's Shift+Enter), the compartment grown
  // for them, so a break is never drawn as a space (audit 26); more: the "+k more" row's line
  const rows = (shown ? [...shown.slice(0, cap), ...(shown.length > cap ? [`+${shown.length - cap} more`] : [])] : []).flatMap((r, j) => brLines(r).map(t => ({ t, more: j >= cap })));
  const head = 2 * ST.padY + st.length * ST.sth + Math.max(1, ls.length) * ST.nlh, comp = rows.length ? 8 + rows.length * ST.rl : 0, dec = n.composite ? ST.dec : 0;
  const w = Math.ceil(Math.min(ST.maxW, Math.max(ST.minW, widest(st, t => textW(t, ST.st) + 2 * ST.padX), widest(ls, l => textW(l, ST.name) + 2 * ST.padX), widest(rows, r => textW(r.t, ST.row) + 2 * ST.padX))));
  return { st, ls, rows, head, comp, dec, w, h: Math.max(ST.minH, head + comp + dec) };
}
const ST_TL = 16; // a composite state's title line, the second and after
SHAPE.state = {
  size: n => { const p = stParts(n); return { w: p.w, h: p.h }; },
  out: SHAPE.box.out, inset: SHAPE.box.inset,
  draw(n) {
    const p = stParts(n), { x, y, w, h } = n, cx = x + w / 2, max = w - 2 * ST.padX, text = (tx, ty, t, px, wt, fill, cls, more = '') => `<text x="${r2(tx)}" y="${r2(ty)}"${more} class="${cls}" fill="${fill}" style="font:${wt} ${px}px var(--um-sans, sans-serif)">${esc(fit(t, px, max))}</text>`;
    const hh = p.comp || p.dec ? p.head : h; let ty = y + (hh - p.st.length * ST.sth - Math.max(1, p.ls.length) * ST.nlh) / 2; const hd = [];
    p.st.forEach(t => { hd.push(text(cx, ty + 11, t, ST.st, 400, ST.line, 'c-st', ' text-anchor="middle"')); ty += ST.sth; });
    p.ls.forEach(l => { hd.push(text(cx, ty + 12, l, ST.name, 600, ST.ink, 'c-name', ` text-anchor="middle" data-o="${esc(n.id)}"`)); ty += ST.nlh; });
    const out = [stBody(SHAPE.box.out(n), ST.bg), `<g class="c-head" data-band="${r2(y)} ${r2(y + hh)}">${hd.join('')}</g>`];
    if (p.comp) { const top = y + p.head;
      out.push(`<g class="c-comp" data-comp="activities" data-band="${r2(top)} ${r2(top + p.comp)}"><path d="M${x} ${r2(top)}H${x + w}" class="n-det n-accent" stroke="${ST.line}"/>`
        + p.rows.map((r, j) => text(x + ST.padX, top + 4 + j * ST.rl + 11, r.t, ST.row, 400, r.more ? ST.line : ST.ink, r.more ? 'c-more' : 'c-row')).join('') + '</g>'); }
    else out.push(`<path d="M${r2(x + 10)} ${r2(y + 3)}H${r2(x + w - 10)}" class="n-det n-accent" stroke="${ST.line}" stroke-opacity="0.4"/>`);
    // UML's decomposition indicator: two small rounded rectangles joined, at the bottom right
    if (p.dec) { const by = y + h - 9, bx = x + w - 27;
      out.push(`<g class="st-dec" fill="none" stroke="${ST.line}" stroke-width="1.2"><rect x="${r2(bx)}" y="${r2(by - 2.5)}" width="7" height="5" rx="2"/><rect x="${r2(bx + 12)}" y="${r2(by - 2.5)}" width="7" height="5" rx="2"/><path d="M${r2(bx + 7)} ${r2(by)}H${r2(bx + 12)}"/></g>`); }
    return stNode(n, 'state', `State ${n.label ?? ''}`, out.join(''));
  },
  // open: a rectangle with 10 px corners on the box's border, the name centred in the 24 px header room, a line under it
  // a title the author broke (a Mermaid <br>): a line each, the header room grown by stPic's head (audit 22)
  frame: f => { const ls = brLines(f.title ?? f.label ?? f.id), hd = (ls.length - 1) * ST_TL;
    return `<rect class="family-box" x="${f.x}" y="${f.y}" width="${f.w}" height="${f.h}" rx="10" stroke="var(--um-muted)"/>`
      + ls.map((l, i) => `<text class="family-title" x="${r2(f.x + f.w / 2)}" y="${r2(f.y + 16 + i * ST_TL)}" text-anchor="middle" fill="var(--um-text)" style="font:600 12px var(--um-sans, sans-serif)" data-t="ft" data-o="${esc(f.id)}">${esc(fit(l, 12, f.w - 24))}</text>`).join('')
      + `<path d="M${f.x} ${r2(f.y + 24 + hd)}H${f.x + f.w}" class="st-head" stroke="var(--um-muted)"/>`; },
};
// a region: no border (its box is there to select, drop into and outline), its name at its top left in 10 px, and the
// dashed divider before it (f.div: [x1, y1, x2, y2]) when it is not its state's first; a name the author broke a line each,
// 12 px apart, its room grown by its head (titleLh: src/uml/owners.js, audit 23)
SHAPE.region = { titleLh: 12,
  frame: f => `<rect class="family-box" x="${f.x}" y="${f.y}" width="${f.w}" height="${f.h}" stroke="transparent" style="fill-opacity:0"/>`
    + (f.div ? `<path d="M${r2(f.div[0])} ${r2(f.div[1])}L${r2(f.div[2])} ${r2(f.div[3])}" class="st-div" fill="none" stroke="var(--um-muted)" stroke-dasharray="6 4"/>` : '')
    + (t => ST_HAS(t) ? brLines(t).map((l, i) => `<text class="family-title" x="${r2(f.x + 8)}" y="${r2(f.y + 14 + i * 12)}" fill="var(--um-muted)" style="font:400 10px var(--um-sans, sans-serif)" data-t="ft" data-o="${esc(f.id)}">${esc(fit(l, 10, f.w - 16))}</text>`).join('') : '')(f.rname ?? f.label), // rname: its «stereotypes» and name (stPic)
};
for (const k of ['junction', 'history', 'terminate', 'state']) { const S = SHAPE[k]; S.face = n => [n.y, n.y + n.h]; S.ports = (n, side, j = 1) => portsOn(S, n, side, j); }

/* ---- the view read: its owners (§6.1, §8.2), its lines, and every element's words ---- */
const ST_LOOK = { boxTypes: ['uml.State'], qualify: false, members: ['uml.Region'], shape: x => (x.type === 'uml.Region' ? 'region' : 'state'), word: x => (x.type === 'uml.Region' ? 'Region' : 'Composite state') };
// every node by id, every member with its owner
function stIndex(model) {
  const N = new Map(), M = new Map();
  ST_ARR(model && model.nodes).forEach((n, i) => { if (!ST_OBJ(n) || typeof n.id !== 'string' || N.has(n.id)) return; N.set(n.id, { x: n, path: `nodes[${i}]` });
    ST_ARR(n.members).forEach((m, j) => { if (ST_OBJ(m) && typeof m.id === 'string' && !M.has(m.id)) M.set(m.id, { x: m, owner: n, path: `nodes[${i}].members[${j}]` }); }); });
  const kids = new Map();
  N.forEach(({ x }) => { if (x.parent != null && x.type !== 'uml.Comment') { let a = kids.get(x.parent); if (!a) kids.set(x.parent, a = []); a.push(x); } });
  // a state's substates in the model: those it owns, directly or through its regions
  const subsCache = new Map();
  const subs = id => {
    if (subsCache.has(id)) return subsCache.get(id);
    const r = [...(kids.get(id) || []), ...stMembers((N.get(id) || {}).x, 'uml.Region').flatMap(rg => kids.get(rg.id) || [])];
    subsCache.set(id, r);
    return r;
  };
  // place(s, r): region r's place among state s's regions, from 1, or 0; each state's read once (audit 81: an indexOf for every
  // region cost a state of n regions n * n)
  const rk = new Map(), place = (s, r) => { if (!ST_OBJ(s)) return 0; let m = rk.get(s);
    if (!m) { m = new Map(); stMembers(s, 'uml.Region').forEach((x, i) => { if (!m.has(x)) m.set(x, i + 1); }); rk.set(s, m); } return m.get(r) || 0; };
  // lazy cycle-safe Euler tour for O(1) stWithin(I, id, anc) queries
  let wReady = false, cycId, tinW, toutW, cycEnt, missEnt;
  const hasAny = id => M.has(id) || N.has(id);
  const parOf = id => { const r = M.get(id); return r ? r.owner.id : N.has(id) ? N.get(id).x.parent : undefined; };
  const ensureWithin = () => {
    if (wReady) return;
    wReady = true;
    cycId = new Map(); tinW = new Map(); toutW = new Map(); cycEnt = new Map(); missEnt = new Map();
    const allIds = [], stMap = new Map();
    for (const id of M.keys()) allIds.push(id);
    for (const id of N.keys()) if (!M.has(id)) allIds.push(id);
    let nextCyc = 0;
    for (let idx = 0; idx < allIds.length; idx++) {
      const id0 = allIds[idx];
      if (stMap.has(id0)) continue;
      const path = [];
      let p = id0;
      while (p != null && hasAny(p) && !stMap.has(p)) { stMap.set(p, 1); path.push(p); p = parOf(p); }
      if (p != null && stMap.get(p) === 1) { const cid = nextCyc++; for (let k = path.indexOf(p); k < path.length; k++) cycId.set(path[k], cid); }
      for (let k = 0; k < path.length; k++) stMap.set(path[k], 2);
    }
    const kidsW = new Map(), rootsW = [];
    for (let idx = 0; idx < allIds.length; idx++) {
      const u = allIds[idx];
      if (cycId.has(u)) continue;
      const p = parOf(u);
      if (p != null && hasAny(p) && !cycId.has(p)) { let a = kidsW.get(p); if (!a) kidsW.set(p, a = []); a.push(u); }
      else rootsW.push(u);
    }
    let tW = 0;
    const sN = [], sI = [];
    for (let ri = 0; ri < rootsW.length; ri++) {
      const r = rootsW[ri], p = parOf(r);
      const cEnt = p != null && hasAny(p) && cycId.has(p) ? cycId.get(p) : -1;
      const mEnt = p != null && !hasAny(p) ? p : null;
      sN.push(r); sI.push(-1);
      while (sN.length) {
        const k = sN.length - 1, u = sN[k], i = sI[k];
        if (i < 0) { tinW.set(u, ++tW); if (cEnt >= 0) cycEnt.set(u, cEnt); if (mEnt != null) missEnt.set(u, mEnt); sI[k] = 0; continue; }
        const ks = kidsW.get(u);
        if (ks && i < ks.length) { sI[k] = i + 1; sN.push(ks[i]); sI.push(-1); }
        else { toutW.set(u, tW); sN.pop(); sI.pop(); }
      }
    }
  };
  const within = (id, anc) => {
    if (id == null || anc == null) return false;
    if (id === anc) return true;
    if (!hasAny(id)) return false;
    ensureWithin();
    if (cycId.has(id)) return cycId.has(anc) && cycId.get(id) === cycId.get(anc);
    if (hasAny(anc)) {
      if (cycId.has(anc)) return cycEnt.get(id) === cycId.get(anc);
      return tinW.get(anc) <= tinW.get(id) && toutW.get(id) <= toutW.get(anc);
    }
    return missEnt.get(id) === anc;
  };
  // lazy cycle-safe binary lifting LCA over state/region containment for region-cross & fork-join
  let lcaReady = false, V = 0, LOG = 1, regIdx, nodeIdx, idAt, isReg, tPar, color, tinL, toutL, depthL, up2;
  const resolveStep = p => (p == null ? -1 : regIdx.has(p) ? regIdx.get(p) : nodeIdx.has(p) ? nodeIdx.get(p) : -1);
  const startStep = id => {
    const x = (N.get(id) || M.get(id) || {}).x;
    return x ? resolveStep(x.parent) : -1;
  };
  const ensureLca = () => {
    if (lcaReady) return;
    lcaReady = true;
    regIdx = new Map(); nodeIdx = new Map();
    const ids = [], regFlag = [];
    for (const [id, r] of M) if (r.x.type === 'uml.Region') { regIdx.set(id, ids.length); ids.push(id); regFlag.push(1); }
    for (const id of N.keys()) { nodeIdx.set(id, ids.length); ids.push(id); regFlag.push(0); }
    V = ids.length; idAt = ids; isReg = Uint8Array.from(regFlag);
    tPar = new Int32Array(V).fill(-1);
    color = new Uint8Array(V);
    for (const [id, u] of regIdx) {
      tPar[u] = nodeIdx.get(M.get(id).owner.id);
      if (nodeIdx.has(id)) { color[u] = 3; color[nodeIdx.get(id)] = 3; }
    }
    for (const [id, u] of nodeIdx) tPar[u] = resolveStep(N.get(id).x.parent);
    for (let u = 0; u < V; u++) {
      if (color[u]) continue;
      const path = [];
      let cur = u;
      while (cur >= 0 && !color[cur]) { color[cur] = 1; path.push(cur); cur = tPar[cur]; }
      const mark = cur >= 0 && (color[cur] === 1 || color[cur] === 3) ? 3 : 2;
      for (let k = 0; k < path.length; k++) color[path[k]] = mark;
    }
    const kidsL = new Array(V), rootsL = [];
    for (let u = 0; u < V; u++) {
      if (color[u] !== 2) continue;
      const p = tPar[u];
      if (p >= 0) (kidsL[p] ||= []).push(u);
      else rootsL.push(u);
    }
    tinL = new Int32Array(V); toutL = new Int32Array(V); depthL = new Int32Array(V);
    let tL = 0, maxD = 0;
    const sN = [], sI = [];
    for (let ri = 0; ri < rootsL.length; ri++) {
      const r = rootsL[ri];
      depthL[r] = 0; sN.push(r); sI.push(-1);
      while (sN.length) {
        const k = sN.length - 1, u = sN[k], i = sI[k];
        if (i < 0) { tinL[u] = ++tL; if (depthL[u] > maxD) maxD = depthL[u]; sI[k] = 0; continue; }
        const ks = kidsL[u];
        if (ks && i < ks.length) { sI[k] = i + 1; const c = ks[i]; depthL[c] = depthL[u] + 1; sN.push(c); sI.push(-1); }
        else { toutL[u] = tL; sN.pop(); sI.pop(); }
      }
    }
    LOG = Math.max(1, Math.ceil(Math.log2(maxD + 2)));
    up2 = new Int32Array(LOG * V).fill(-1);
    for (let u = 0; u < V; u++) if (color[u] === 2) up2[u] = tPar[u];
    for (let k = 1; k < LOG; k++) {
      const pOff = (k - 1) * V, cOff = k * V;
      for (let u = 0; u < V; u++) { const m = up2[pOff + u]; if (m >= 0) up2[cOff + u] = up2[pOff + m]; }
    }
  };
  const liftL = (u, d) => { for (let k = 0; d > 0 && u >= 0; k++, d >>>= 1) if (d & 1) u = up2[k * V + u]; return u; };
  const lcaPair = (u, v) => {
    if ((tinL[u] <= tinL[v] && toutL[v] <= toutL[u]) || (tinL[v] <= tinL[u] && toutL[u] <= toutL[v])) return null;
    let a = u, b = v;
    if (depthL[a] > depthL[b]) a = liftL(a, depthL[a] - depthL[b]);
    else if (depthL[b] > depthL[a]) b = liftL(b, depthL[b] - depthL[a]);
    for (let k = LOG - 1; k >= 0; k--) { const pa = up2[k * V + a], pb = up2[k * V + b]; if (pa !== pb) { a = pa; b = pb; } }
    const s = up2[a];
    return s >= 0 && isReg[a] && isReg[b] ? [s, a, b] : null;
  };
  const regionCross = (fromId, toId, fallback) => {
    ensureLca();
    const u = startStep(fromId), v = startStep(toId);
    if (u < 0 || v < 0 || u === v) return null;
    if (color[u] !== 2 || color[v] !== 2) return fallback(fromId, toId);
    const r = lcaPair(u, v);
    return r ? [idAt[r[0]], idAt[r[1]], idAt[r[2]]] : null;
  };
  const forkJoinRun = (farIds, wantRegs) => {
    if (farIds.length < 2) return null;
    ensureLca();
    const us = new Array(farIds.length);
    for (let j = 0; j < farIds.length; j++) { const u = startStep(farIds[j]); if (u < 0) return null; us[j] = u; }
    for (let j = 0; j < us.length; j++) if (color[us[j]] !== 2) return 'cycle';
    if (us[0] === us[1]) return null;
    const r0 = lcaPair(us[0], us[1]);
    if (!r0) return null;
    const sIdx = r0[0], targetDep = depthL[sIdx] + 1, used = new Set([r0[1], r0[2]]), regs = wantRegs ? [idAt[r0[1]], idAt[r0[2]]] : null;
    for (let j = 2; j < us.length; j++) {
      const u = us[j];
      if (!(tinL[sIdx] < tinL[u] && toutL[u] <= toutL[sIdx])) return null;
      const c = liftL(u, depthL[u] - targetDep);
      if (!isReg[c] || used.has(c)) return null;
      used.add(c);
      if (wantRegs) regs.push(idAt[c]);
    }
    return wantRegs ? [idAt[sIdx], regs] : true;
  };
  const forkJoinOk = (farIds, fallback) => { const r = forkJoinRun(farIds, false); return r === 'cycle' ? fallback(farIds) : r !== null; };
  const forkJoinRegs = farIds => forkJoinRun(farIds, true);
  const inCycle = id => { ensureLca(); const u = resolveStep(id); return u >= 0 && color[u] !== 2; };
  return { N, M, kids, subs, place, within, regionCross, forkJoinOk, forkJoinRegs, inCycle };
}
// an element's owner (a region's is its state), and whether id is anc or lies under it
const stUp = (I, id) => { const r = I.M.get(id); return r ? r.owner.id : (I.N.get(id) || { x: {} }).x.parent; };
const stWithin = (I, id, anc) => I.within(id, anc);
// the words of an element as its accessible name says them: "Initial pseudostate", "Final state", "Placed"
const stWord = x => (x.type === 'uml.Pseudostate' ? (ST_OWN(ST_KIND_WORD, stKind(x)) || 'Pseudostate') + (ST_HAS(x.label) ? ' ' + x.label : '') : x.type === 'uml.FinalState' ? 'Final state' + (ST_HAS(x.label) ? ' ' + x.label : '')
  // a kind outside the state machine's (a class, an element of no type) in words, as the use case view names one: "Class Order",
  // "Element Plain" (audit 28)
  : ST_OWN_KINDS.includes(x.type) ? stName(x) : `${snKindName(x.type)} ${stName(x)}`);
const ST_OWN_KINDS = ['uml.State', 'uml.Region', 'uml.Comment'];
// a state's activities as its compartment and its name say them
const stActs = x => ST_ACTS.filter(k => ST_HAS(ST_PROPS(x)[k])).map(k => [k, String(ST_PROPS(x)[k])]);
const stRows = x => [...stActs(x).map(([k, t]) => `${k} / ${t}`), ...stMembers(x, 'uml.InternalTransition').map(stPartsText)];
const stHasNestedCmt = ns => ST_ARR(ns).some(n => ST_OBJ(n) && n.type === 'uml.Comment' && n.parent != null);
const stStripCmt = ns => (stHasNestedCmt(ns) ? ns.map(n => (ST_OBJ(n) && n.type === 'uml.Comment' && n.parent != null ? { ...n, parent: undefined } : n)) : ns);
function stPic(model, view, ctx = null) {
  const picModel = ctx ? ctx.picModel : (ST_OBJ(model) && stHasNestedCmt(model.nodes) ? { ...model, nodes: stStripCmt(model.nodes) } : model);
  const picView = ST_OBJ(view) && stHasNestedCmt(view.nodes) ? { ...view, nodes: stStripCmt(view.nodes) } : view;
  const pic = ownersOn(picModel, picView, ST_LOOK, ctx ? ctx.getPicIdx() : null), I = ctx ? ctx.I : stIndex(model);
  const boxes = pic.boxes.map(b => { const x = pic.at.get(b.id);
    if (x.type === 'uml.Region') { const s = pic.at.get(b.parent), k = I.place(s, x); // s: none when ownersOn broke a cycle
      const st = stStereo(x); // its «stereotypes» before its name, drawn and said (audit 17)
      // the states the model after draws in it on the diff page, none when it draws no region; a region diff() drew back removed
      // counts what it held, as the model before's (audit 56)
      const n = pic.counted(b.id).length;
      return { ...b, rname: [...st.map(t => `«${t}»`), ...ST_HAS(x.label) ? [x.label] : []].join(' '),
        aria: `Region ${ST_HAS(x.label) ? x.label : k}${st.length ? ` (${st.join(', ')})` : ''} of ${s ? stName(s) : String(b.parent ?? '')}${n ? ', ' + stPlural(n, 'state') : ''}` }; }
    const k = brLines(b.title ?? b.label).length; // a title the author broke: a line each, the header room grown for them (audit 22)
    return { ...b, aria: stNodeName(x, pic, I, true), ...(k > 1 ? { head: (k - 1) * ST_TL } : {}) }; });
  return { ...pic, I, boxes };
}
// what a vertex lies in, as that box is said: an unnamed region by its place among its state's ("region 2 of Moving"), as the
// region's own name numbers it, never by its id (audit 55)
const stPlace = (up, I) => { const o = up.type === 'uml.Region' && !ST_HAS(up.label) && I.M.get(up.id), k = o ? I.place(o.owner, up) : 0;
  return k ? `region ${k} of ${stName(o.owner)}` : stName(up); };
// accessible names (§14): "State Placed, entry reserve the books, …, 1 internal transition"; "Composite state Fulfilling,
// 2 regions"; "Initial pseudostate in Parcel"; "Final state"
function stNodeName(x, pic, I, open) {
  if (x.type === 'uml.Comment') return 'Comment: ' + stName(x);
  const st = stStereo(x), why = st.length ? ` (${st.join(', ')})` : '', up = x.parent != null && pic.at.get(x.parent), within = up && !open && x.type !== 'uml.State' ? ` in ${stPlace(up, I)}` : '';
  if (x.type !== 'uml.State') return stWord(x) + why + within;
  // the model's live ones on the diff page (audit 55); a state only taken out of the view still counts, as the model after counts it (audit 56)
  const it = stMembers(x, 'uml.InternalTransition').filter(y => !isGone(y)).length, rs = stMembers(x, 'uml.Region').filter(y => !isGone(y)).length, subs = I.subs(x.id).filter(y => !isGone(y)).length;
  const parts = [...stActs(x).map(([k, t]) => `${k} ${t}`), ...(it ? [stPlural(it, 'internal transition')] : [])];
  if (!subs && !rs) return [`State ${stName(x)}${why}`, ...parts].join(', ');
  return [`Composite state ${stName(x)}${why}`, ...parts, rs ? stPlural(rs, 'region') : stPlural(subs, 'state'), ...(open ? [] : ['closed'])].join(', ');
}
// the lines drawn: those the view lists, or with no list the model's of this type's kinds, between two elements it shows; a
// line between an open composite state and a state it holds is left out (composite-inner: the router refuses it)
function stLines(model, view, pic, edgeMap = null) {
  let E = edgeMap;
  if (!E) { E = new Map(); ST_ARR(model && model.edges).forEach(e => { if (ST_OBJ(e) && typeof e.id === 'string' && !E.has(e.id)) E.set(e.id, e); }); }
  const shown = new Set(pic.ids);
  let list;
  if (Array.isArray(view.edges)) {
    list = [...new Set(view.edges.map(x => (typeof x === 'string' ? E.get(x) : x)))];
  } else if (edgeMap && edgeMap._byEnd) {
    const hit = [], seenIdx = new Set();
    for (const id of shown) {
      const ps = edgeMap._byEnd.get(id);
      if (!ps) continue;
      for (const p of ps) if (shown.has(p[0].from) && shown.has(p[0].to) && !seenIdx.has(p[1])) { seenIdx.add(p[1]); hit.push(p); }
    }
    hit.sort((a, b) => a[1] - b[1]);
    list = hit.map(([e]) => e);
  } else {
    list = [...E.values()];
  }
  return list.filter(e => ST_OBJ(e) && typeof e.id === 'string' && ST_LINES.includes(e.type) && shown.has(e.from) && shown.has(e.to)
    && ![[e.from, e.to], [e.to, e.from]].some(([b, x]) => b !== x && pic.open.has(b) && pic.under(x, b)));
}
const stLineLabel = e => (e.type === 'uml.Transition' ? [...stStereo(e).map(t => `«${t}»`), stPartsText(e)].filter(ST_HAS).join(' ') : stStereo(e).map(t => `«${t}»`).join(' '));
// a transition's label as drawn: on one row to ST_CUT px. A longer one has its "/ effect" on a row of its own, where it was
// cut on one ("... / count the att..."); what is before the effect, where that is still too long, has its "[guard]" on a
// row too; and a row still too long is broken between words, on two rows of about one width where two hold it, and a
// word wider than a row between its characters. So no row is cut, unless it holds a run with no place to break (or the
// rows find no room: stGeo's one row). The line's name says it all on one line.
// Wider than ST_CUT: one of its lines is. A label the author broke into lines that each fit has those lines for its rows,
// and its parts stay on them (measured as one line it was taken for too wide, and its "[guard]" put on a row of its own)
const ST_CUT = 280;
const stLabelRows = e => { const t = stLineLabel(e), wide = r => r.split('\n').some(x => textW(x, 10) > ST_CUT); if (e.type !== 'uml.Transition' || !(wide(t) || t.includes('\n'))) return [[t, true, false]];
  const p = ST_PROPS(e), off = (r, tail) => (tail && r.endsWith(tail) && r.length > tail.length ? [r.slice(0, r.length - tail.length).trimEnd(), tail] : [r]);
  let rows = wide(t) ? off(t, transitionText({ effect: p.effect })) : [t];
  if (wide(rows[0])) rows = [...off(rows[0], transitionText({ guard: p.guard })), ...rows.slice(1)];
  // each row with whether a space was where it starts (wrapLines says so: none between two ideographs, none inside a word)
  const words = r => { const two = wrap2(r, 10, ST_CUT); return two && !two.some(wide) && two.join(' ') === r ? two.map(x => [x, true]) : wrapLines(r, 10, ST_CUT).map(([x, gap], k) => [x, gap || !k]); };
  // a line break the author wrote ends a row as it stands: each of its lines is measured, and broken, by itself. A row
  // says so, third: the break before it is the author's. An empty line is no row (the line after it is the author's too)
  return rows.flatMap(r => r.split('\n').map((x, j) => [x, j > 0])).flatMap(([r, mine]) => (wide(r) ? words(r) : [[r, true]]).map(([x, gap], k) => [x.trim(), gap, mine && !k])).filter(r => r[0]); };
const stLineRows = e => stLabelRows(e).map(r => r[0]).join('\n');
// the label on the rows its author wrote, and no other: a break the rows made is the space (or nothing) it took the place of
const stOwnRows = e => stLabelRows(e).reduce((a, r, k) => a + (k ? (r[2] ? '\n' : r[1] ? ' ' : '') : '') + r[0], '');
// the text F2 gives back, read as the label was written. A break the rows made is the space (or nothing) it took the
// place of, and a break the author wrote is a break: so a word changed in one row changes that part alone, and no break
// is read into a part that the author did not write (a part set with the rows' breaks in it kept them for good: the
// label no longer flowed, and its exports held a break inside a word). Which row's break a typed break is, stBreaks
// says. A break that is no row's is one the user typed, and stays
//
// stBreaks: for each line of a typed text the drawn row whose break stands before it, 0 for a break the user typed.
// The typed text is laid along the drawn one by the longest text the two have in common. What they share holds only as
// a run of three characters or more: a letter or two here and there in words written anew are chance (of the lengths
// tried on generated edits, one to seven, three and four misread the fewest). A break in such a run is its row's. Between two runs, where
// the letters differ (the words on both sides of a break changed, or the whole text written anew), the breaks are read
// by their place, the first typed one the first drawn one and so on, and one more typed than drawn is the user's; where
// the letters are the same the breaks were moved (two rows joined and Enter pressed a word further on), and are the
// user's. And one of the user's that stands where a row ended, or where one starts, is that row's all the same: a line
// typed between two rows is text of the part it stands in. (Read line by line, an edit that changed a word in one row
// and broke another kept every break, the rows' own with it, or took the typed one for a row's.) What the two start and
// end with is theirs in common before the rest is laid out, which is most of an edit; texts too long to lay along each
// other (no text that reads as a transition, 4,096 characters at most, against a label of that size) are held by that
// alone. Where two layings are as long, which one is taken is not told
const stBreaks = (a, b) => { const n = a.length, m = b.length, to = new Int32Array(n + 1).fill(-1), gap = c => c === ' ' || c === '\t' || c === '\r'; let p = 0, s = 0;
  while (p < n && p < m && a[p] === b[p]) p++;
  while (s < n - p && s < m - p && a[n - 1 - s] === b[m - 1 - s]) s++;
  for (let x = 0; x < p; x++) to[x] = x;
  for (let x = n - s; x < n; x++) to[x] = x + m - n;
  const A = n - p - s, B = m - p - s, W = B + 1;
  if (A * B <= 2e7) { const L = new Uint16Array((A + 1) * W);
    for (let i = 1; i <= A; i++) for (let j = 1; j <= B; j++) { const c = a[p + i - 1];
      L[i * W + j] = c === b[p + j - 1] ? L[(i - 1) * W + j - 1] + 1 : Math.max(L[(i - 1) * W + j], L[i * W + j - 1]); }
    for (let i = A, j = B; i && j;) { if (a[p + i - 1] === b[p + j - 1]) to[p + --i] = p + --j; else if (L[(i - 1) * W + j] >= L[i * W + j - 1]) i--; else j--; } }
  // a shorter run is let go
  for (let x = 0, y; x < n; x = y) { y = x + 1; if (to[x] < 0) continue; while (y < n && to[y] === to[y - 1] + 1) y++;
    if (y - x < 3) to.fill(-1, x, y); }
  // row[q]: the row the drawn character q stands in (a break: the row it ends); from[r], till[r]: where row r starts and ends
  const row = new Uint32Array(m + 1), from = [0], till = [], at = [0], bare = t => t.replace(/\s+/g, ''); for (let q = 0; q < m; q++) { row[q + 1] = row[q] + (b[q] === '\n'); if (b[q] === '\n') { till.push(q); from.push(q + 1); } } till.push(m);
  // slid: the text between the break and the first character held after it is how that character's row starts, or the
  // text between the last one held before it and the break is how that one's row ends
  const slid = x => { let u = x - 1, v = x + 1, u1, v1; while (gap(a[u])) u--; while (gap(a[v])) v++;
    for (v1 = v; v1 < n && a[v1] !== '\n' && to[v1] < 0;) v1++; for (u1 = u; u1 >= 0 && a[u1] !== '\n' && to[u1] < 0;) u1--;
    const next = to[v1] >= 0 ? row[to[v1]] : 0, prev = u1 >= 0 && to[u1] >= 0 ? row[to[u1]] + 1 : 0;
    return next && a.slice(v, v1) === b.slice(from[next], to[v1]) ? next : prev && prev < from.length && a.slice(u1 + 1, u + 1) === b.slice(to[u1] + 1, till[prev - 1]) ? prev : 0; };
  for (let x = 0; x < n; x++) { if (a[x] !== '\n') continue; if (to[x] >= 0) { at.push(row[to[x] + 1]); continue; }
    let lo = x, hi = x; while (lo >= 0 && to[lo] < 0) lo--; while (hi < n && to[hi] < 0) hi++;
    const qlo = lo < 0 ? -1 : to[lo], qhi = hi < n ? to[hi] : m, mine = a.slice(lo + 1, hi), theirs = b.slice(qlo + 1, qhi), drawn = theirs.split('\n').length - 1, moved = bare(mine) === bare(theirs);
    for (let y = x, k = 0; y < hi; y++) if (a[y] === '\n') at.push(!moved && k < drawn ? row[qlo + 1] + ++k : slid(y));
    x = hi - 1; }
  return at; };
const stUnrow = (e, typed) => { const rows = stLabelRows(e), T = String(typed).split('\n'), by = stBreaks(T.join('\n'), rows.map(r => r[0]).join('\n'));
  return T.reduce((a, x, i) => (!by[i] || rows[by[i]][2] ? a + '\n' + x : a.trimEnd() + (rows[by[i]][1] ? ' ' : '') + x.trimStart())); };
// "Transition from Capturing payment to itself: capture failed [attempts < 3] / count the attempt"
function stLineName(e, pic) {
  const nm = id => stWord(pic.at.get(id)), said = stLineLabel(e), word = e.type === 'uml.CommentLink' ? 'Comment link' : 'Transition';
  return `${word} from ${nm(e.from)} to ${e.from === e.to ? 'itself' : nm(e.to)}${said ? ': ' + said : ''}`;
}
// reading order (§14): readingOrder (a box, then what it holds, depth first), the top initial pseudostates first; then the lines
function stOrder(pic, lines) {
  const ids = readingOrder(pic), first = ids.filter(id => pic.owner(id) == null && stKind(pic.at.get(id)) === 'initial'), firstSet = new Set(first);
  return [...first, ...ids.filter(id => !firstSet.has(id)), ...lines.map(e => e.id)];
}

/* ---- the legend: each line kind drawn, then each glyph ---- */
const stLegendItem = (svg, name, says) => `<span class="lgi" title="${esc(name + ' — ' + says)}"><svg class="lgs" viewBox="0 0 28 16" aria-hidden="true">${svg}</svg><b>${esc(name)}</b><span>${esc(says)}</span></span>`;
const ST_LEGEND = [
  ['uml.Transition', 'Transition', 'trigger [guard] / effect: from one state to the next', '<g stroke="var(--um-muted)" stroke-width="1.4" stroke-linejoin="round" fill="none"><path d="M2 8H26"/><path d="M17 4L26 8L17 12"/></g>'],
  ['uml.CommentLink', 'Comment link', 'what a comment is about', '<path d="M2 8H26" stroke="var(--um-muted)" stroke-width="1.4" stroke-dasharray="3 2"/>'],
  ['initial', 'Initial', 'where a region starts', '<circle cx="14" cy="8" r="5" fill="var(--um-text)"/>'],
  ['final', 'Final state', 'where a region ends', '<circle cx="14" cy="8" r="6" fill="none" stroke="var(--um-muted)" stroke-width="1.2"/><circle cx="14" cy="8" r="3.5" fill="var(--um-text)"/>'],
  ['diamond', 'Choice', 'one exit, by the guards', '<path d="M14 2L20 8L14 14L8 8Z" fill="none" stroke="var(--um-muted)" stroke-width="1.2"/>'],
  ['junction', 'Junction', 'transitions joined or split', '<circle cx="14" cy="8" r="3.5" fill="var(--um-text)"/>'],
  ['bar', 'Fork or join', 'into or out of regions at once', '<rect x="12.5" y="1" width="3" height="14" fill="var(--um-text)"/>'],
  ['history', 'History', 'H back to the last substate, H* at any depth', '<circle cx="14" cy="8" r="6.5" fill="none" stroke="var(--um-muted)" stroke-width="1.2"/><text x="14" y="11" text-anchor="middle" fill="var(--um-text)" style="font:600 8px var(--um-sans, sans-serif)">H</text>'],
  ['terminate', 'Terminate', 'the machine stops', '<path d="M9 3L19 13M19 3L9 13" stroke="var(--um-text)" stroke-width="1.6"/>'],
];
const stLegend = (nodes, edges) => { const has = new Set([...edges.map(e => e.type), ...nodes.map(n => n.shape)]); return ST_LEGEND.filter(([k]) => has.has(k)).map(([, name, says, svg]) => stLegendItem(svg, name, says)); };

/* ---- the view laid out (§10.1) ---- */
// after the layout, on a copy (§2.4): each state's regions stretched across it when they are stacked on one axis, and a
// dashed divider in the gap before each but the first; regions that part on both axes (a line between them ranked one
// before the other, region-cross) get a divider across the two only where they part on one
function stRegions(g, pic) {
  const by = new Map([...(g.nodes || []), ...(g.families || [])].map(f => [f.id, f])), regByParent = new Map(), out = new Map();
  for (const r of pic.boxes) if (r.parent != null && pic.at.get(r.id).type === 'uml.Region') { let a = regByParent.get(r.parent); if (!a) regByParent.set(r.parent, a = []); a.push(r); }
  for (const b of pic.boxes) {
    if (pic.at.get(b.id).type !== 'uml.State') continue;
    const S = by.get(b.id), raw = regByParent.get(b.id);
    if (!S || !raw || raw.length < 2) continue;
    const rs = raw.map(r => by.get(r.id)).filter(Boolean);
    if (rs.length < 2) continue;
    const parts = (a, c, v) => (v ? c.y >= a.y + a.h : c.x >= a.x + a.w), meets = (a, c, v) => (v ? a.x < c.x + c.w && c.x < a.x + a.w : a.y < c.y + c.h && c.y < a.y + a.h);
    const along = v => { const s = rs.slice().sort((a, c) => (v ? a.y - c.y || a.x - c.x : a.x - c.x || a.y - c.y)); return s.slice(1).every((c, i) => parts(s[i], c, v) && meets(s[i], c, v)) ? s : null; };
    // a substate the state holds directly (region-mixed) stays beside its regions: none is stretched over it
    const own = (pic.I.kids.get(b.id) || []).map(k => by.get(k.id)).filter(Boolean), over = (r, v) => own.some(k => v ? k.y < r.y + r.h && r.y < k.y + k.h : k.x < r.x + r.w && r.x < k.x + k.w);
    const V = along(true), H = !V && along(false), s = (V || H) && !(V || H).some(r => over(r, !!V)) ? V || H : null;
    if (s) s.forEach((r, i) => { const p = s[i - 1], mid = p && (V ? (p.y + p.h + r.y) / 2 : (p.x + p.w + r.x) / 2);
      out.set(r.id, { ...r, ...(V ? { x: S.x + 6, w: S.w - 12 } : { y: S.y + 30, h: S.h - 36 }), ...(p ? { div: V ? [S.x, mid, S.x + S.w, mid] : [mid, S.y + 24, mid, S.y + S.h] } : {}) }); });
    else rs.slice().sort((a, c) => a.y - c.y || a.x - c.x).forEach((r, i, l) => { const p = l[i - 1]; if (!p) return;
      const v = parts(p, r, true) && meets(p, r, true), h = parts(p, r, false) && meets(p, r, false); if (!v && !h) return;
      const m = v ? (p.y + p.h + r.y) / 2 : (p.x + p.w + r.x) / 2;
      out.set(r.id, { ...r, div: v ? [Math.min(p.x, r.x), m, Math.max(p.x + p.w, r.x + r.w), m] : [m, Math.min(p.y, r.y), m, Math.max(p.y + p.h, r.y + r.h)] }); });
  }
  return out.size ? (g.families || []).map(f => out.get(f.id) || f) : g.families;
}
const ST_FLAT = new WeakMap();
function stGeo({ model, view, pos, memo }) {
  const pic = stPic(model, view), I = pic.I, lines = stLines(model, view, pic), down = view.direction === 'down', present = ST_OBJ(view.present) ? view.present : {};
  const P = id => (ST_OWN(pos, id) || [0, 0]), bars = new Set(), busy = new Map();
  lines.forEach(e => { if (e.type !== 'uml.Transition') return; [['out', e.from], ['in', e.to]].forEach(([w, id]) => { const b = busy.get(id) || { in: 0, out: 0 }; b[w]++; busy.set(id, b); }); });
  const nodes = pic.ids.filter(id => !pic.open.has(id)).map(id => { const x = pic.at.get(id), st = stStereo(x), pv = ST_OWN(present, id), pr = ST_OBJ(pv) ? pv : {};
    let look;
    if (x.type === 'uml.State') look = { shape: 'state', label: stName(x), stereotypes: st, acts: stRows(x), collapsed: ST_ARR(pr.collapsed), ...(Number.isFinite(pr.rows) ? { cap: pr.rows } : {}), composite: I.subs(id).length > 0 || stMembers(x, 'uml.Region').length > 0 };
    else if (x.type === 'uml.Pseudostate') { const k = stKind(x); look = { shape: k ? ST_KIND_SHAPE[k] : 'junction', label: '' };
      if (look.shape === 'bar') { const b = busy.get(id) || { in: 0, out: 0 }; bars.add(id); Object.assign(look, { busy: Math.max(b.in, b.out), down }); }
      if (k === 'deepHistory') look.deep = true; }
    else if (x.type === 'uml.FinalState') look = { shape: 'final', label: '' };
    else if (x.type === 'uml.Comment') look = { shape: 'note', label: stName(x) };
    else look = { shape: 'classifier', label: stName(x), stereotypes: st, compartments: [], ariaOwn: stNodeName(x, pic, I, false) }; // named as describe() names it, not by the type it is drawn as (audit 28)
    const d = { id, type: x.type || 'uml.State', kind: 'file', ...look, aria: stNodeName(x, pic, I, false), col: P(id)[0], row: P(id)[1] };
    return { ...d, ...SHAPE[d.shape].size(d) }; });
  const edges = lines.map(e => { const label = stLineRows(e), T = e.type === 'uml.Transition', said = stLineLabel(e).replace(/\s+/g, ' ').trim();
    return { id: e.id, _id: e.id, type: e.type, from: e.from, to: e.to, label: label || undefined, ...(label.includes('\n') ? { said } : {}), end: T ? { from: 'none', to: 'open' } : { from: 'none', to: 'none', dashed: true }, aria: stLineName(e, pic),
      ...(T ? { cut: ST_CUT } : {}), ...(bars.has(e.from) ? { fromSide: 'right' } : {}), ...(bars.has(e.to) ? { toSide: 'left' } : {}), // a bar's long sides, in the layout's own axes
      ...(ST_OBJ(e.style) || typeof e.style === 'string' ? { style: e.style } : {}) }; });
  // the columns are not spread by the widest label as a class view's are (class.js typeGeo): with transitions cut at 280 px
  // that made 10-state-machine.json 6,700 px wide; a label with no room between two boxes is left to its tooltip and name.
  // Gaps of 48 and 40 px: the router's grid is the picture's area, and on 50 states three composites deep they route a fifth
  // faster than 64 and 56 (P1), with fewer crossings and every label drawn in 10-state-machine.json laid out right
  // endSides: a transition that still crosses another has an end tried on each other side of its state (layered.js, audit 81:
  // laid out down, a loop back into the first state crossed its side exit)
  const lay = (es, mm) => layoutTyped({ nodes, edges: es, ...(pic.boxes.length ? { containers: pic.boxes } : {}), direction: down ? 'down' : 'right',
    gap: 48, rgap: 40, repair: false, reroute: false, nest: true, endSides: true, drawn: (ns, fs) => stRegions({ nodes: ns, families: fs }, pic) }, mm);
  let g = lay(edges, memo);
  // a label on rows that found no room (three rows do not fit between lines 18 px apart): the view once more with each such
  // label on one row, cut at 280 px as it was before labels took rows, and that picture kept where it draws more of the
  // labels. The rows an author broke are theirs, and stay: such a label is back on those alone (stOwnRows: as the rows
  // draw them, with no empty row and no space round one). The second picture's memo
  // is kept by the first picture (ST_FLAT), not on the view's memo: the host may hand that picture to another memo (the
  // try without the port swap, src/map/context.js), and a draw from there must find the picture it was given beside
  const byId = new Map(lines.map(e => [e.id, e])), lost = h => h.edges.filter(e => e.label && !e.lbl), flat = new Map(lost(g).map(e => [e.id, stOwnRows(byId.get(e.id))]).filter(([id, t]) => t !== stLineRows(byId.get(id))));
  if (flat.size) { const sub = ST_FLAT.get(g) || (memo && memo.noSwap ? { noSwap: true } : {}); ST_FLAT.set(g, sub); if (memo && memo.flow) sub.flow = memo.flow; else delete sub.flow;
    const g2 = lay(edges.map(e => (flat.has(e.id) ? { ...e, label: flat.get(e.id) } : e)), sub); if (lost(g2).length < lost(g).length) g = g2; }
  const families = stRegions(g, pic);
  // a slot on each node and box: src/typed/edit.js hands the add hook its `at`, with the ids selected (sel), only where the
  // geometry has slots; the Region entry reads the state selected there. No default gesture of this type reads a slot
  const slots = [...g.nodes, ...(families || [])].map(n => ({ after: n.id, parent: null, x: n.x + n.w / 2, y: n.y + n.h / 2 }));
  return { ...g, families, slots, legend: stLegend(g.nodes, g.edges), order: stOrder(pic, lines) }; // a new object: what layoutTyped returned is never edited (§2.4)
}

// connect: a comment link through commentConnect (src/uml/class.js), as the activity view's (audit 46); a transition added
// through stGuard, refused when it brings an error (into an initial pseudostate, out of a final state, onto a region), as the
// activity's acGuard and the timing view's tmGuard refuse theirs (audit 48)
function stConnect(model, view, from, to, at, line) {
  if (!ST_OBJ(line) || line.type === 'uml.CommentLink') return commentConnect(model, view, from, to, line);
  if (!ST_OBJ(view) || typeof line.type !== 'string') return null;
  return stGuard(model, view, [{ op: 'add', element: { id: stFresh(model, 'transition'), type: line.type, from, to, ...(ST_OBJ(line.props) ? { props: copyOf(line.props) } : {}) }, view: view.id }]);
}

/* ---- validators (§10.2). Each problem: { level, rule, path, message, ids } ---- */
const ST_RULES = {
  'transition-ends': 'a transition joins states, pseudostates or final states, never a region, a comment or a line',
  'owner-kinds': 'a substate\'s or pseudostate\'s owner is a state or a region of one; a region is a member of a state',
  'initial-one': 'a region, a state with no regions, or the top has at most one initial pseudostate',
  'initial-out': 'an initial pseudostate has no incoming transition and one outgoing, with no trigger or guard',
  'final-out': 'a final state and a terminate pseudostate have no outgoing transition',
  'final-kind': 'a final state has no regions, no entry, do or exit, and no internal transitions',
  'choice-guards': 'each transition out of a choice has a guard, and at most one is else',
  'fork-join': 'a fork has one incoming transition and two or more outgoing into different regions of one state; a join the reverse; none with a trigger or a guard',
  'history-owner': 'a history pseudostate\'s owner is a state or a region',
  'history-one': 'a region or a state has at most one shallow and one deep history, and a history at most one outgoing transition',
  'composite-entry': 'a transition onto a composite state\'s border finds an initial pseudostate in each of its regions',
  'reserved-trigger': 'no internal transition\'s trigger is entry, do or exit',
  'region-mixed': 'a state does not hold both regions and direct substates',
  'region-cross': 'no transition joins the contents of two regions of one state',
  'composite-inner': 'a transition between a composite state and a state it holds (a local transition) is not drawn',
  'internal-trigger': 'an internal transition has a trigger',
  'pseudo-kind': 'a pseudostate\'s kind is one of initial, choice, junction, fork, join, shallowHistory, deepHistory, terminate',
  'label-syntax': 'a transition\'s trigger, guard and effect print as text that reads back as them',
  'comment-link': 'a comment link has a comment at one end',
};
const ST_DEG_KINDS = new Set(['initial', 'terminate', 'choice', 'fork', 'join', 'shallowHistory', 'deepHistory']);
const stProb = (level, rule, path, ids, msg) => ({ level, rule, path, ids: ids.filter(x => x != null), message: `${rule}: ${msg}` });
const stPushAdj = (m, id, x) => { let a = m.get(id); if (!a) m.set(id, a = []); a.push(x); };
/** Check per-transition Phase 1 rules (`transition-ends`, `label-syntax`) and collect endpoint adjacency. */
function stCheckTsPhase1(helpers, ts, emit, ins, outs) {
  const { liveN, el, q, vertex } = helpers;
  for (let idx = 0; idx < ts.length; idx++) {
    const [e, path] = ts[idx];
    if (isGone(e)) continue;
    stPushAdj(outs, e.from, [e, path]);
    stPushAdj(ins, e.to, [e, path]);
    const bad = [e.from, e.to].filter(id => !vertex(id));
    if (bad.length) emit('error', 'transition-ends', path, [e.id, ...bad], `${e.id} ends on ${bad.map(id => `${q(id)}${liveN(id) ? `, ${aKind(ST_TYPE, el(id))}` : el(id) && !isGone(el(id)) ? `, ${aKind(ST_TYPE, el(id))}` : ', which is no element'}`).join(' and ')}: a transition joins states, pseudostates or final states`);
    if (printTransition(ST_PROPS(e)) == null) emit('warning', 'label-syntax', `${path}.props`, [e.id], `${e.id}'s parts do not read back as "${transitionText(ST_PROPS(e))}": edit them in the properties panel`);
  }
}
/** Check per-transition Phase 3 rules (`composite-entry`, `composite-inner`, `region-cross`). */
function stCheckTsPhase3(I, helpers, ts, emit) {
  const { liveN, q, hasLiveSub, noneIn, crossFallback } = helpers;
  for (let idx = 0; idx < ts.length; idx++) {
    const [e, path] = ts[idx];
    if (isGone(e)) continue;
    const from = liveN(e.from), to = liveN(e.to);
    if (!from || !to) continue;
    if (to.x.type === 'uml.State' && hasLiveSub(e.to, to.x)) {
      const [hasRs, none] = noneIn(e.to, to.x);
      if (none.length) emit('warning', 'composite-entry', path, [e.id, e.to, ...(hasRs ? none : [])], `${e.id} ends on ${q(e.to)}'s border, and ${hasRs ? `${none.map(q).join(', ')} ${none.length === 1 ? 'has' : 'have'}` : 'it has'} no initial pseudostate`);
    }
    const cross = I.regionCross(e.from, e.to, crossFallback);
    if (e.from !== e.to && (stWithin(I, e.from, e.to) || stWithin(I, e.to, e.from))) emit('warning', 'composite-inner', path, [e.id, e.from, e.to], `${e.id} joins ${q(e.from)} and ${q(e.to)}, which one holds: it is not drawn`);
    if (cross) emit('warning', 'region-cross', path, [e.id, cross[1], cross[2]], `${e.id} joins ${q(e.from)} in ${q(cross[1])} and ${q(e.to)} in ${q(cross[2])}, two regions of ${q(cross[0])}`);
  }
}
/** Check transition-degree rules for a live `uml.FinalState` or `uml.Pseudostate` vertex. */
function stCheckVertexDeg(I, helpers, id, x, path, i, o, emit) {
  const { liveN, q, ups } = helpers;
  const has = (e, k) => ST_HAS(ST_PROPS(e)[k]), list = es => es.map(([e]) => e.id).join(', '), ids = es => [id, ...es.map(([e]) => e.id)];
  if (x.type === 'uml.FinalState') {
    if (o.length) emit('error', 'final-out', path, ids(o), `${q(id)} has ${stPlural(o.length, 'outgoing transition')} (${list(o)}); a final state has none`);
    return;
  }
  const k = stKind(x);
  const guarded = es => es.filter(([e]) => has(e, 'trigger') || has(e, 'guard'));
  if (k === 'initial') {
    if (i.length) emit('error', 'initial-out', path, ids(i), `${q(id)} has ${stPlural(i.length, 'incoming transition')} (${list(i)}); it may have none`);
    if (o.length > 1) emit('error', 'initial-out', path, ids(o), `${q(id)} has ${o.length} outgoing transitions (${list(o)}); it may have one`);
    if (guarded(o).length) emit('error', 'initial-out', path, ids(guarded(o)), `the transition out of ${q(id)} (${list(guarded(o))}) has a trigger or a guard`);
    if (!o.length) emit('warning', 'initial-out', path, [id], `${q(id)} has no outgoing transition yet`);
  } else if (k === 'terminate') {
    if (o.length) emit('error', 'final-out', path, ids(o), `${q(id)} has ${stPlural(o.length, 'outgoing transition')} (${list(o)}); a terminate pseudostate has none`);
  } else if (k === 'choice') {
    const g = ([e]) => String(ST_PROPS(e).guard ?? '').trim(), bare = o.filter(t => !g(t)), elses = o.filter(t => g(t) === 'else');
    if (bare.length) emit('warning', 'choice-guards', path, ids(bare), `${stPlural(bare.length, 'transition')} out of ${q(id)} ${bare.length === 1 ? 'has' : 'have'} no guard (${list(bare)})`);
    if (elses.length > 1) emit('warning', 'choice-guards', path, ids(elses), `${q(id)} has ${elses.length} exits guarded else (${list(elses)}); at most one may be`);
  } else if (k === 'fork' || k === 'join') {
    const [one, many, w1, w2] = k === 'fork' ? [i, o, 'incoming', 'outgoing'] : [o, i, 'outgoing', 'incoming'];
    if (one.length > 1) emit('error', 'fork-join', path, ids(one), `${q(id)} has ${one.length} ${w1} transitions (${list(one)}); it may have one`);
    if (guarded(many).length) emit('error', 'fork-join', path, ids(guarded(many)), `the transitions ${k === 'fork' ? 'out of' : 'into'} ${q(id)} (${list(guarded(many))}) have a trigger or a guard`);
    if (many.length < 2) emit('warning', 'fork-join', path, ids(many), `${q(id)} has ${stPlural(many.length, w2 + ' transition')}; it wants two or more`);
    else {
      const far = many.map(([e]) => (k === 'fork' ? e.to : e.from));
      const ok = far.every(f => liveN(f)) && I.forkJoinOk(far, fs => {
        const maps = fs.map(f => new Map(ups(f).filter(([, r]) => r).map(([s, r]) => [s, r])));
        return [...maps[0].keys()].some(s => maps.every(m => m.has(s)) && new Set(maps.map(m => m.get(s))).size === fs.length);
      });
      if (!ok) emit('error', 'fork-join', path, [id, ...far], `the ${k === 'fork' ? 'targets' : 'sources'} of ${q(id)} (${far.map(q).join(', ')}) do not lie in different regions of one state`);
    }
  } else if ((k === 'shallowHistory' || k === 'deepHistory') && o.length > 1) {
    emit('error', 'history-one', path, ids(o), `${q(id)} has ${o.length} outgoing transitions (${list(o)}); a history has one default at most`);
  }
}
/** Validate the model-level transitions and index node degree checks for incremental per-view inline transitions. */
function stValidateModel(I, helpers, modelTs) {
  const { N } = I, { liveN, liveM, q } = helpers;
  const p1Model = [], p2Tagged = [], p3Model = [], flexComments = [], flexCommentsById = new Map();
  const ins = new Map(), outs = new Map(), nOrd = new Map(), hasDegInModel = new Set();
  stCheckTsPhase1(helpers, modelTs, (l, r, p, ids, m) => p1Model.push(stProb(l, r, p, ids, m)), ins, outs);
  const inits = new Map(), hist = new Map();
  let nextOrd = 0;
  N.forEach(({ x, path }, id) => {
    if (isGone(x)) return;
    const ord = nextOrd++;
    const pushP2 = (slot, degId, l, r, p, ids, m) => p2Tagged.push([ord * 4 + slot, degId, stProb(l, r, p, ids, m)]);
    if (ST_VERTEX.includes(x.type) && x.parent != null) {
      const r = liveM(x.parent), p = liveN(x.parent);
      if (!(r && r.x.type === 'uml.Region' && r.owner.type === 'uml.State') && !(p && p.x.type === 'uml.State')) pushP2(0, null, 'error', 'owner-kinds', `${path}.parent`, [id, x.parent], `${q(id)} is owned by ${q(x.parent)}, which is not a state or a region of one`);
    }
    if (x.type === 'uml.Comment' && x.parent != null) {
      const r = liveM(x.parent), p = liveN(x.parent);
      const prob = stProb('error', 'owner-kinds', `${path}.parent`, [id, x.parent], `${q(id)} is a comment and has no owner: a comment is not nested in a state or region`);
      if ((r && r.x.type === 'uml.Region') || (p && ST_VERTEX.includes(p.x.type))) p2Tagged.push([ord * 4, null, prob]);
      else {
        const isExtPkg = !r && !!p && ['uml.Package', 'uml.Profile', 'sysml.Requirement'].includes(p.x.type);
        const item = { id, pid: x.parent, isExtPkg, prob };
        flexComments.push(item);
        flexCommentsById.set(id, item);
      }
    }
    ST_ARR(x.members).forEach((m, j) => { if (ST_OBJ(m) && !isGone(m) && m.type === 'uml.Region' && x.type !== 'uml.State') pushP2(0, null, 'error', 'owner-kinds', `${path}.members[${j}]`, [id, m.id], `region ${m.id} is a member of ${q(id)}, which is not a state`); });
    const i = ins.get(id) || [], o = outs.get(id) || [];
    if (x.type === 'uml.FinalState') {
      nOrd.set(id, ord);
      stCheckVertexDeg(I, helpers, id, x, path, i, o, (l, r, p, ids, m) => { hasDegInModel.add(id); pushP2(1, id, l, r, p, ids, m); });
      const bad = [...stMembers(x, 'uml.Region'), ...stMembers(x, 'uml.InternalTransition')].filter(m => !isGone(m)), acts = stActs(x).map(([k]) => k);
      if (bad.length || acts.length) pushP2(2, null, 'error', 'final-kind', path, [id, ...bad.map(m => m.id)], `${q(id)} has ${[...(bad.length ? [stPlural(bad.length, 'region or internal transition')] : []), ...acts].join(', ')}; a final state has none`);
    }
    if (x.type === 'uml.State') {
      const rs = stMembers(x, 'uml.Region').filter(m => !isGone(m)), direct = (I.kids.get(id) || []).filter(d => !isGone(d));
      if (rs.length && direct.length) pushP2(2, null, 'warning', 'region-mixed', path, [id, ...direct.map(d => d.id)], `${q(id)} holds regions and also ${direct.map(d => q(d.id)).join(', ')} directly`);
      ST_ARR(x.members).forEach((m, j) => {
        if (!ST_OBJ(m) || isGone(m) || m.type !== 'uml.InternalTransition') return;
        const t = ST_PROPS(m).trigger, mp = `${path}.members[${j}]`;
        if (ST_ACTS.includes(String(t ?? '').trim())) pushP2(2, null, 'error', 'reserved-trigger', `${mp}.props.trigger`, [id, m.id], `internal transition ${m.id} of ${q(id)} has the trigger "${String(t).trim()}", which names the state's ${String(t).trim()} activity`);
        else if (!ST_HAS(t)) pushP2(2, null, 'warning', 'internal-trigger', mp, [id, m.id], `internal transition ${m.id} of ${q(id)} has no trigger`);
        if (printTransition(ST_PROPS(m)) == null) pushP2(2, null, 'warning', 'label-syntax', `${mp}.props`, [m.id], `internal transition ${m.id}'s parts do not read back as "${transitionText(ST_PROPS(m))}"`);
      });
    }
    if (x.type !== 'uml.Pseudostate') return;
    const k = stKind(x), where = x.parent ?? null;
    if (!k) pushP2(0, null, 'warning', 'pseudo-kind', `${path}.props.kind`, [id], `${q(id)}'s kind is ${jsonText(ST_PROPS(x).kind ?? null)}, not one of ${ST_KINDS.join(', ')}; drawn as a junction`);
    if (k === 'initial') stPushAdj(inits, where, id);
    if (k === 'shallowHistory' || k === 'deepHistory') {
      stPushAdj(hist, JSON.stringify([where, k]), id);
      if (where == null) pushP2(0, null, 'error', 'history-owner', path, [id], `${q(id)} is at the top; a history is owned by a state or a region`);
    }
    if (ST_DEG_KINDS.has(k)) {
      nOrd.set(id, ord);
      stCheckVertexDeg(I, helpers, id, x, path, i, o, (l, r, p, ids, m) => { hasDegInModel.add(id); pushP2(1, id, l, r, p, ids, m); });
    }
  });
  inits.forEach((ids, where) => { if (ids.length > 1) p2Tagged.push([Infinity, null, stProb('error', 'initial-one', N.has(ids[1]) ? N.get(ids[1]).path : 'nodes', [...ids, where], `${where == null ? 'the top' : q(where)} has ${ids.length} initial pseudostates (${ids.join(', ')})`)]); });
  hist.forEach((ids, k) => { if (ids.length > 1) { const [where, kind] = JSON.parse(k);
    p2Tagged.push([Infinity, null, stProb('error', 'history-one', N.get(ids[1]).path, [...ids, where], `${where == null ? 'the top' : q(where)} has ${ids.length} ${ST_KIND_WORD[kind].toLowerCase()} pseudostates (${ids.join(', ')})`)]); } });
  stCheckTsPhase3(I, helpers, modelTs, (l, r, p, ids, m) => p3Model.push(stProb(l, r, p, ids, m)));
  const p2Model = p2Tagged.map(t => t[2]);
  return { baseProbs: [...p1Model, ...p2Model, ...p3Model], p1Model, p2Model, p2Tagged, p3Model, ins, outs, nOrd, hasDegInModel, flexComments, flexCommentsById };
}
function stBuild(model) {
  const mObj = ST_OBJ(model) ? model : {}, I = stIndex(mObj), { N, M } = I;
  const liveN = id => { const r = N.get(id); return r && !isGone(r.x) ? r : null; };
  const liveM = id => { const r = M.get(id); return r && !isGone(r.x) && (!r.owner || !isGone(r.owner)) ? r : null; };
  const el = id => (N.get(id) || M.get(id) || {}).x, q = id => { const x = el(id); if (!x) return JSON.stringify(String(id)); if (x.type === 'uml.Region') return `region ${ST_HAS(x.label) ? JSON.stringify(String(x.label)) : x.id}`;
    return JSON.stringify(x.type === 'uml.State' ? stName(x) : (x.type === 'uml.Pseudostate' || x.type === 'uml.FinalState') && !ST_HAS(x.label) ? `${stWord(x)} ${id}`.trim() : stWord(x)); };
  const liveEl = id => (liveN(id) || liveM(id) || {}).x;
  const ty = id => (liveEl(id) || {}).type, vertex = id => !!liveN(id) && ST_VERTEX.includes(ty(id)), kind = id => (liveN(id) && ty(id) === 'uml.Pseudostate' ? stKind(el(id)) : null);
  const ups = id => { const out2 = [], seen = new Set(); let p = (liveEl(id) || {}).parent;
    while (p != null && !seen.has(p)) { seen.add(p); const r = liveM(p);
      if (r && r.x.type === 'uml.Region') { out2.push([r.owner.id, p]); p = r.owner.parent; } else if (liveN(p)) { out2.push([p, null]); p = liveN(p).x.parent; } else break; }
    return out2; };
  const hasLiveSubMemo = new Map(), noneMemo = new Map();
  const hasLiveSub = (toId, toX) => {
    if (hasLiveSubMemo.has(toId)) return hasLiveSubMemo.get(toId);
    const r = (I.kids.get(toId) || []).some(c => !isGone(c)) || stMembers(toX, 'uml.Region').some(rg => !isGone(rg) && (I.kids.get(rg.id) || []).some(c => !isGone(c)));
    hasLiveSubMemo.set(toId, r);
    return r;
  };
  const noneIn = (toId, toX) => {
    if (noneMemo.has(toId)) return noneMemo.get(toId);
    const rs = stMembers(toX, 'uml.Region').filter(m => !isGone(m)), places = rs.length ? rs.map(r => r.id) : [toId];
    const res = [rs.length > 0, places.filter(p => !(I.kids.get(p) || []).some(c => !isGone(c) && kind(c.id) === 'initial'))];
    noneMemo.set(toId, res);
    return res;
  };
  const crossFallback = (fromId, toId) => {
    const a = new Map(ups(fromId).filter(([, r]) => r)), b = new Map(ups(toId).filter(([, r]) => r)), s = [...a.keys()].find(k => b.has(k) && a.get(k) !== b.get(k));
    return s != null ? [s, a.get(s), b.get(s)] : null;
  };
  const helpers = { liveN, liveM, el, q, ty, vertex, kind, ups, hasLiveSub, noneIn, crossFallback };
  const es = ST_ARR(model && model.edges), vs = ST_ARR(model && model.views);
  const modelTs = [], tids = new Set(), cids = new Set(), E = new Map(), stByEnd = new Map(), clByEnd = new Map(), modelCommentLinks = [], viewIdx = new Map();
  const addEnd = (m, id, pair) => { let a = m.get(id); if (!a) m.set(id, a = []); a.push(pair); };
  for (let i = 0; i < es.length; i++) {
    const e = es[i], isO = ST_OBJ(e);
    if (isO) cids.add(e.id); else cids.add(false);
    if (isO && typeof e.id === 'string' && !E.has(e.id)) {
      E.set(e.id, e);
      if (ST_LINES.includes(e.type)) {
        const pair = [e, i];
        addEnd(stByEnd, e.from, pair);
        if (e.to !== e.from) addEnd(stByEnd, e.to, pair);
      }
    }
    if (isO && !isGone(e) && e.type === 'uml.Transition') { tids.add(e.id); modelTs.push([e, `edges[${i}]`]); }
    else if (isO && e.type === 'uml.Transition') tids.add(e.id);
    if (isO && !isGone(e) && e.type === 'uml.CommentLink') {
      const pair = [e, `edges[${i}]`, i];
      modelCommentLinks.push([e, `edges[${i}]`]);
      addEnd(clByEnd, e.from, pair);
      if (e.to !== e.from) addEnd(clByEnd, e.to, pair);
    }
  }
  E._byEnd = stByEnd;
  for (let i = 0; i < vs.length; i++) {
    const v = vs[i];
    if (!viewIdx.has(v)) viewIdx.set(v, i);
  }
  const parts = stValidateModel(I, helpers, modelTs);
  const picModel = ST_OBJ(model) && stHasNestedCmt(model.nodes) ? { ...model, nodes: stStripCmt(model.nodes) } : model;
  let picIdx = null;
  const getPicIdx = () => (picIdx ||= ownIndex(picModel, ['uml.Region']));
  return { I, helpers, ...parts, modelTs, tids, cids, E, clByEnd, modelCommentLinks, viewIdx, picModel, getPicIdx };
}
const stCtx = passCtx(stBuild);
function stProblems(model, view) {
  const ctx = stCtx(model, view), { liveN, ty, q } = ctx.helpers;
  if (ST_OBJ(view)) {
    const rawIds = ST_ARR(view.nodeIds);
    if (isGone(view) || (rawIds.length > 0 && rawIds.every(id => ovGone(view, id) || (ctx.I.N.has(id) && isGone(ctx.I.N.get(id).x))) && ST_ARR(view.nodes).every(n => !ST_OBJ(n) || isGone(n)))) return [];
  }
  const vi = ctx.viewIdx.get(view) ?? -1, isSM = vi >= 0 && view.diagram === 'uml.state-machine';
  const vEdges = ST_OBJ(view) ? ST_ARR(view.edges) : null;
  let inlineTs = null, inlineCLs = null;
  if (isSM && vEdges) {
    const seenT = new Set();
    for (let j = 0; j < vEdges.length; j++) {
      const e = vEdges[j];
      if (!ST_OBJ(e) || lineRemoved(view, e)) continue;
      if (e.type === 'uml.Transition' && !ctx.tids.has(e.id) && !seenT.has(e.id)) {
        seenT.add(e.id);
        (inlineTs ||= []).push([e, `views[${vi}].edges[${j}]`]);
      }
      if (!ctx.cids.has(e.id) && e.type === 'uml.CommentLink') (inlineCLs ||= []).push([e, `views[${vi}].edges[${j}]`]);
    }
  }
  let out;
  if (!inlineTs) {
    out = [...ctx.baseProbs];
  } else {
    const inlineIns = new Map(), inlineOuts = new Map(), inlineP1 = [], inlineP3 = [], touched = new Set();
    stCheckTsPhase1(ctx.helpers, inlineTs, (l, r, p, ids, m) => inlineP1.push(stProb(l, r, p, ids, m)), inlineIns, inlineOuts);
    stCheckTsPhase3(ctx.I, ctx.helpers, inlineTs, (l, r, p, ids, m) => inlineP3.push(stProb(l, r, p, ids, m)));
    for (let idx = 0; idx < inlineTs.length; idx++) {
      const e = inlineTs[idx][0];
      if (isGone(e)) continue;
      if (ctx.nOrd.has(e.from)) touched.add(e.from);
      if (ctx.nOrd.has(e.to)) touched.add(e.to);
    }
    let p2 = ctx.p2Model;
    if (touched.size) {
      const touchedIds = [...touched].sort((a, b) => ctx.nOrd.get(a) - ctx.nOrd.get(b));
      const newDeg = [], mergeAdj = (a, b) => (!a ? b || [] : !b ? a : [...a, ...b]);
      for (let idx = 0; idx < touchedIds.length; idx++) {
        const id = touchedIds[idx], { x, path } = ctx.I.N.get(id), slot = ctx.nOrd.get(id) * 4 + 1;
        stCheckVertexDeg(ctx.I, ctx.helpers, id, x, path, mergeAdj(ctx.ins.get(id), inlineIns.get(id)), mergeAdj(ctx.outs.get(id), inlineOuts.get(id)),
          (l, r, p, ids, m) => newDeg.push([slot, stProb(l, r, p, ids, m)]));
      }
      if (newDeg.length || touchedIds.some(id => ctx.hasDegInModel.has(id))) {
        if (!ctx.p2Tagged.length) {
          p2 = newDeg.map(t => t[1]);
        } else {
          p2 = [];
          let pi = 0, ni = 0;
          while (pi < ctx.p2Tagged.length && ni < newDeg.length) {
            const pt = ctx.p2Tagged[pi];
            if (pt[1] !== null && touched.has(pt[1])) { pi++; continue; }
            if (newDeg[ni][0] <= pt[0]) p2.push(newDeg[ni++][1]);
            else { p2.push(pt[2]); pi++; }
          }
          while (pi < ctx.p2Tagged.length) { const pt = ctx.p2Tagged[pi++]; if (pt[1] === null || !touched.has(pt[1])) p2.push(pt[2]); }
          while (ni < newDeg.length) p2.push(newDeg[ni++][1]);
        }
      }
    }
    out = [...ctx.p1Model, ...inlineP1, ...p2, ...ctx.p3Model, ...inlineP3];
  }
  const shown = ST_OBJ(view) ? new Set([...ST_ARR(view.nodeIds), ...ST_ARR(view.nodes).filter(n => ST_OBJ(n) && !isGone(n)).map(n => n.id)].filter(id => !ovGone(view, id) && liveN(id))) : null;
  if (!shown) {
    for (const f of ctx.flexComments) if (!f.isExtPkg) out.push(f.prob);
  } else if (ctx.flexCommentsById.size) {
    for (const id of shown) {
      const f = ctx.flexCommentsById.get(id);
      if (f && (!f.isExtPkg || shown.has(f.pid))) out.push(f.prob);
    }
  }
  if (!ST_OBJ(view)) {
    if (ctx.modelCommentLinks.length) out.push(...commentLinkProblems(ctx.modelCommentLinks, ty, q));
    return out;
  }
  let hasCL = false;
  if (Array.isArray(view.edges)) {
    for (let j = 0; j < view.edges.length; j++) {
      const x = view.edges[j], e = typeof x === 'string' ? ctx.E.get(x) : x;
      if (ST_OBJ(e) && !lineRemoved(view, e) && e.type === 'uml.CommentLink' && shown.has(e.from) && shown.has(e.to)) { hasCL = true; break; }
    }
  } else if (ctx.clByEnd.size) {
    for (const id of shown) {
      const ps = ctx.clByEnd.get(id);
      if (!ps) continue;
      for (const [e] of ps) if (!lineRemoved(view, e) && shown.has(e.from) && shown.has(e.to)) { hasCL = true; break; }
      if (hasCL) break;
    }
  }
  if (hasCL) {
    const drawn = new Set(stLines(model, view, stPic(model, view, ctx), ctx.E).filter(e => !lineRemoved(view, e)).map(e => e.id));
    const clLines = [], seenCl = new Set();
    for (const id of shown) {
      const ps = ctx.clByEnd.get(id);
      if (!ps) continue;
      for (const p of ps) if (!lineRemoved(view, p[0]) && drawn.has(p[0].id) && !seenCl.has(p[2])) { seenCl.add(p[2]); clLines.push(p); }
    }
    clLines.sort((a, b) => a[2] - b[2]);
    const checkList = clLines.map(([e, path]) => [e, path]);
    if (inlineCLs) for (const p of inlineCLs) if (drawn.has(p[0].id)) checkList.push(p);
    if (checkList.length) out.push(...commentLinkProblems(checkList, ty, q));
  }
  return out;
}

/* ---- describe(): the view in sentences, starting at the top initial pseudostate, each element in reading order by its
   accessible name, then each transition ---- */
function stDescribe(model, viewId) {
  const v = ST_ARR(model && model.views).find(x => ST_OBJ(x) && x.id === viewId); if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
  const pic = stPic(model, v), lines = stLines(model, v, pic), by = new Map(lines.map(e => [e.id, e])), box = new Map(pic.boxes.map(b => [b.id, b]));
  return [`${labelOr(v.title, v.id)}: a state machine diagram of ${stPlural(pic.ids.length, 'element')} and ${stPlural(lines.filter(e => e.type === 'uml.Transition').length, 'transition')}.`,
    ...stOrder(pic, lines).map(id => (by.has(id) ? stLineName(by.get(id), pic) : box.has(id) ? box.get(id).aria : stNodeName(pic.at.get(id), pic, pic.I, false)) + '.')].join('\n');
}

/* ---- editing (§10.3): each hook returns commands, { commands, say }, null for the default, or { error } ---- */
const stFresh = (model, base) => { const used = new Set(); usedIds(model, used);
  let k = 1; while (used.has(base + k)) k++; return base + k; };
// a hook's commands, or { error } when they bring an error the model did not have (notes/stage-3.md S5), as the activity's acGuard;
// a vertex put directly in a state with regions (region-mixed) too: it would sit beside them in no region
// also: warnings refused as errors are (ST_MOVED, for a move)
function stGuard(model, view, commands, also = []) { return stGuardOn(model, view, also)(commands); }
// the guard with the model's own problems read once, for many commands tried on one model (stOwners, audit 77)
function stGuardOn(model, view, also) {
  // the rules as the view sees them: the model's transitions and that view's own (audit 21)
  const key = p => p.rule + ' ' + p.ids.join(' '), errs = m => stProblems(m, ST_ARR(m.views).find(v => ST_OBJ(v) && view && v.id === view.id)).filter(p => p.level === 'error' || p.rule === 'region-mixed' || also.includes(p.rule));
  let was, mixed;
  return commands => {
    let now; try { now = apply(model, commands); } catch (e) { return { error: String(e.message) }; }
    // region-mixed is new only where a state gains a direct vertex: one moved out into a region lessens it (audit 15)
    if (!was) { const before = errs(model); was = new Set(before.map(key)); mixed = new Set(before.filter(p => p.rule === 'region-mixed').flatMap(p => p.ids.slice(1).map(d => p.ids[0] + ' ' + d))); }
    const bad = errs(now).find(p => (p.rule === 'region-mixed' ? p.ids.slice(1).some(d => !mixed.has(p.ids[0] + ' ' + d)) : !was.has(key(p))));
    return bad ? { error: bad.rule === 'region-mixed' ? `${bad.message}: put it in one of its regions` : bad.message } : commands; };
}
// add: a pseudostate with its entry's kind, in the state or region selected (a state's lone region); a region into the state selected
function stAdd(model, view, entry, label, at) {
  if (!ST_OBJ(entry)) return null;
  if (entry.type === 'uml.Pseudostate') { const k = ST_KINDS.includes(ST_PROPS(entry).kind) ? entry.props.kind : 'junction', I = stIndex(model);
    const o = ST_ARR(at && at.sel).map(id => (I.M.has(id) && I.M.get(id).x.type === 'uml.Region' ? id : (I.N.get(id) || {}).x?.type === 'uml.State' ? id : null)).find(x => x != null);
    const rs = o != null && I.N.has(o) ? stMembers(I.N.get(o).x, 'uml.Region') : [], parent = rs.length === 1 ? rs[0].id : o;
    return stGuard(model, view, [{ op: 'add', element: { id: stFresh(model, k.replace(/[A-Z]/g, c => '-' + c.toLowerCase())), type: 'uml.Pseudostate', ...(ST_HAS(label) ? { label: String(label) } : {}), ...(parent != null ? { parent } : {}), props: { kind: k } }, view: view.id }]); }
  if (entry.type !== 'uml.Region') return null;
  const s = ST_ARR(at && at.sel).map(id => ST_ARR(model.nodes).find(n => ST_OBJ(n) && n.id === id)).find(n => n && n.type === 'uml.State');
  if (!s) return { error: 'Select a state to add a region to' };
  // a state holding substates directly gets a first region for them, and the new one beside it (§3's implicit region made one)
  const kids = stMembers(s, 'uml.Region').length ? [] : stIndex(model).kids.get(s.id) || [], first = kids.length ? stFresh(model, `${s.id}.region`) : null;
  const id = stFresh({ model, first: { id: first } }, `${s.id}.region`);
  return stGuard(model, view, [...(first ? [{ op: 'add', element: { id: first, type: 'uml.Region' }, owner: s.id }, ...kids.map(k => ({ op: 'reparent', id: k.id, parent: first }))] : []),
    { op: 'add', element: { id, type: 'uml.Region', ...(ST_HAS(label) ? { label: String(label) } : {}) }, owner: s.id }]);
}
// the commands that give an element of `e`'s the parts `text` reads as, one set per part that changed (undefined clears one)
const stSetParts = (x, r) => ['trigger', 'guard', 'effect'].filter(k => (ST_PROPS(x)[k] ?? undefined) !== r[k]).map(k => ({ op: 'set', id: x.id, path: 'props.' + k, value: r[k] }));
// rename: F2 on a transition or internal transition parses its text (§7.2, audit 89 [8])
function stRename(model, view, id, text, at) {
  // the view's own transition too (audit 20, as flowOf since audit 19)
  const e = [...ST_ARR(view && view.edges), ...ST_ARR(model && model.edges)].find(x => ST_OBJ(x) && x.id === id);
  const m = (!e || e.type !== 'uml.Transition')
    && (stIndex(model).M.get(id)?.x || ST_ARR(view && view.nodes).flatMap(n => ST_OBJ(n) ? ST_ARR(n.members) : []).find(x => ST_OBJ(x) && x.id === id));
  const target = e && e.type === 'uml.Transition' ? e : m && m.type === 'uml.InternalTransition' ? m : null;
  if (!target) return null;
  if (printTransition(ST_PROPS(target)) == null) return { error: `${id}'s text does not read back: edit its trigger, guard and effect in the properties panel` };
  // the text F2 opens is the drawn label, its «stereotypes» first: they are not parts
  // a long label is drawn on rows (stLabelRows), and a row may end inside a part: the rows are joined as the label was written
  const typed = String(text ?? ''), pre = stStereo(target).map(t => `«${t}»`).join(' ');
  const read = s => { const t = s.trimStart(), raw = pre && t.startsWith(pre) ? t.slice(pre.length) : t; return target === e ? parseTransition(raw) : parseTransition(raw, 'an internal transition is trigger [guard] / effect'); };
  // a label drawn on one row for want of room (stGeo's second picture) shows none of the breaks its rows would make, and F2
  // opened that text: a break typed where a row not drawn would end is the user's (it was taken for the row's, and the
  // edit did nothing). The picture tells which it is (at.geo, the editor's): there the line's label is the text with its
  // author's rows alone. With no picture handed in, the label is read against its rows
  const own = target === e ? stOwnRows(e) : '', ge = target === e && ST_OBJ(at) && ST_OBJ(at.geo) ? ST_ARR(at.geo.edges).find(x => ST_OBJ(x) && x.id === e.id) : null;
  const flat = !!ge && ge.label === own;
  const r = read(target === e && !flat ? stUnrow(e, typed) : typed);
  if (r.error) return r;
  if (target === m && ST_ACTS.includes(r.trigger)) return { error: `${r.trigger} / … is the state's ${r.trigger} activity` };
  // rows are drawn with each run of spaces as one space and no empty row, and a part is drawn without the white space
  // round it, so the label as drawn reads back another text than its parts hold: the parts set are those the typed text
  // reads differently from what the drawn label reads as, each read the same way (stUnrow). So an edit of one part sets
  // no other, and a line break typed into a part or taken out of one is an edit of that part
  const drawn = target === e ? read(own) : null;
  return stGuard(model, view, stSetParts(target, r).filter(c => !drawn || r[c.path.slice(6)] !== drawn[c.path.slice(6)]));
}
// a compartment row typed on a state: `entry / …`, `do / …` and `exit / …` set that activity (a second one replaces the
// first, said); null for any other row, which is an internal transition or a region (member below). member: the row's id
// when it edits one, which then goes; a region's row is never one (null: member.edit names the region)
function stActivityRow(model, stateId, text, member) {
  const s = ST_ARR(model && model.nodes).find(n => ST_OBJ(n) && n.id === stateId), r = parseTransition(text);
  if (!s || s.type !== 'uml.State' || r.error || !ST_ACTS.includes(r.trigger)) return null;
  if (member != null && !stMembers(s, 'uml.InternalTransition').some(m => m.id === member)) return null;
  const k = r.trigger, was = ST_PROPS(s)[k];
  if (r.guard != null) return { error: `${k} / … is the state's ${k} activity: it takes no guard` };
  if (r.effect == null) return { error: `${k} / … is the state's ${k} activity: write it after the /` };
  const commands = [{ op: 'set', id: stateId, path: 'props.' + k, value: r.effect }, ...(member != null ? [{ op: 'delete', id: member }] : [])];
  return ST_HAS(was) && was !== r.effect ? { commands, say: `${k} / ${r.effect} replaces ${k} / ${was}` } : commands;
}
// the member rows (§10.3): an internal transition by its printed text; a region as `region <name>`
const stRegionRow = t => { const m = /^\s*region\b\s*(.*)$/s.exec(String(t ?? '')); return m ? m[1].trim() : null; };
const ST_MEMBER = {
  print: m => (m.type === 'uml.Region' ? `region ${m.label ?? ''}`.trim() : stPartsText(m)),
  // `region x / y` and `region x [y]` are internal transitions
  add(text) { const nm = stRegionRow(text); if (nm != null && !/[/[]/.test(nm)) return { type: 'uml.Region', label: nm || undefined, props: {} };
    const r = parseTransition(text, 'an internal transition is trigger [guard] / effect'); if (r.error) return r;
    if (ST_ACTS.includes(r.trigger)) return { error: `${r.trigger} / … is the state's ${r.trigger} activity: select the state and type it again` };
    return { type: 'uml.InternalTransition', props: Object.fromEntries(['trigger', 'guard', 'effect'].filter(k => r[k] != null).map(k => [k, r[k]])) }; },
  edit(m, text) {
    if (m.type === 'uml.Region') { const nm = stRegionRow(text) ?? String(text ?? '').trim(); return { commands: [{ op: 'set', id: m.id, path: 'label', value: nm || undefined }] }; }
    const r = parseTransition(text, 'an internal transition is trigger [guard] / effect'); if (r.error) return r;
    if (ST_ACTS.includes(r.trigger)) return { error: `${r.trigger} / … is the state's ${r.trigger} activity` };
    return { commands: stSetParts(m, r) }; },
  holds: n => n.type === 'uml.State',
};
/* moveTo: a node dropped into the box of a state with exactly one region goes to that region (§6.1, 3): the box is the
   state's, since a lone region is not drawn; into any other state's or region's box, to it. Either is refused when it would
   bring an error (a second initial in that region: stGuard). Anything else: null, the default (a pin, or a drop out of every box) */
function stMoveTo(model, view, id, at) {
  if (!ST_OBJ(at) || !Array.isArray(at.pt) || !ST_OBJ(at.geo)) return null;
  const [x, y] = at.pt, f = ST_ARR(at.geo.families).filter(b => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h).sort((a, b) => a.w * a.h - b.w * b.h)[0];
  const I = stIndex(model), s = f && (I.N.get(f.id) || I.M.get(f.id) || {}).x, n = I.N.get(id)?.x;
  const rs = s && s.type === 'uml.State' ? stMembers(s, 'uml.Region') : [], parent = rs.length === 1 ? rs[0].id : s && (s.type === 'uml.State' || s.type === 'uml.Region') ? s.id : null;
  if (parent == null || !n || n.parent === parent || stWithin(I, s.id, id)) return null; // into itself: the default refuses it
  const L = view.layout; return stGuard(model, view, [{ op: 'reparent', id, parent }, ...(ST_OBJ(L) && Object.hasOwn(L, id) ? [{ op: 'set', view: view.id, path: ['layout', id], value: undefined }] : [])], ST_MOVED);
}
// a move (a drop, the Owner field, move_to_box) is refused when it brings an error, or turns a transition into one the view does
// not draw (composite-inner) or one that joins two regions of a state (region-cross), in the rule's words (audit 77)
const ST_MOVED = ['composite-inner', 'region-cross'];
// owner: the Owner field's choice, a drop out of every box and move_to_box (src/typed/edit.js), refused as stMoveTo refuses a
// drop into a box; else null, the default reparent (and a parent under id, which apply() refuses)
function stBlocks(model, view, id) {
  const I = stIndex(model), g = stGuardOn(model, view, ST_MOVED);
  return parent => { if (!I.N.has(id) || (I.N.get(id).x.parent ?? null) === (parent ?? null) || parent != null && stWithin(I, parent, id)) return null;
    const x = I.N.get(id).x;
    if (x.type === 'uml.Comment' && parent != null) return { error: `owner-kinds: ${JSON.stringify(stName(x))} is a comment and has no owner: a comment is not nested in a state or region` };
    const r = g([{ op: 'reparent', id, parent: parent ?? null }]); return Array.isArray(r) ? null : r; };
}
const stOwner = (model, view, id, parent) => stBlocks(model, view, id)(parent);
// the Owner field (its path stops at an owner that is no element): every state and region of the model by its name from the top ("Fulfilling", "Fulfilling / Parcel"),
// but the element itself and what lies under it
function stOwners(model, x, view) {
  if (!ST_OBJ(x) || x.from != null) return null;
  if (x.type === 'uml.Comment') return x.parent != null ? [] : null;
  if (!ST_VERTEX.includes(x.type)) return null;
  const I = stIndex(model), k = x.type === 'uml.Pseudostate' && stKind(x);
  // an owner that holds another initial, or history of x's kind, is no choice: x there would be a second (initial-one, history-one)
  const taken = ['initial', 'shallowHistory', 'deepHistory'].includes(k) ? new Set([...I.N.values()].filter(({ x: y }) => y !== x && y.type === 'uml.Pseudostate' && stKind(y) === k).map(({ x: y }) => y.parent)) : new Set();
  const fullMemo = new Map(), full = id => {
    if (fullMemo.has(id)) return fullMemo.get(id);
    const chain = [], seen = new Set(); let p = id, base = '';
    while ((I.N.has(p) || I.M.has(p)) && !seen.has(p)) {
      if (fullMemo.has(p)) { base = fullMemo.get(p); break; }
      seen.add(p); const e = (I.N.get(p) || I.M.get(p)).x; chain.push([p, ST_HAS(e.label) ? e.label : p]); p = stUp(I, p);
    }
    const hitCyc = (I.N.has(p) || I.M.has(p)) && seen.has(p);
    let cur = base;
    for (let i = chain.length - 1; i >= 0; i--) { cur = cur ? `${cur} / ${chain[i][1]}` : chain[i][1]; if (!hitCyc) fullMemo.set(chain[i][0], cur); }
    return cur;
  };
  // and none that stOwner refuses (audit 77), precomputed in O(N + E) for cycle-free models with lazy stBlocks fallback on cycles
  const v = ST_OBJ(view) && view.diagram === 'uml.state-machine' ? view : ST_ARR(model.views).find(w => ST_OBJ(w) && w.diagram === 'uml.state-machine' && ST_ARR(w.nodeIds).includes(x.id));
  const xId = typeof x.id === 'string' && I.N.has(x.id) ? x.id : null, xObj = xId != null ? I.N.get(xId).x : null;
  const vInModel = v ? ST_ARR(model && model.views).find(w => ST_OBJ(w) && w.id === v.id) : null;
  const vAllGone = ST_OBJ(vInModel) && (() => {
    const rawIds = ST_ARR(vInModel.nodeIds);
    return isGone(vInModel) || (rawIds.length > 0 && rawIds.every(id => ovGone(vInModel, id) || (I.N.has(id) && isGone(I.N.get(id).x))) && ST_ARR(vInModel.nodes).every(n => !ST_OBJ(n) || isGone(n)));
  })();
  let lazyOk = null;
  const getLazy = () => (lazyOk ||= stBlocks(model, v, xId));
  let isBlocked = () => false;
  if (xId != null && !vAllGone) {
    const liveN = id => { const r = I.N.get(id); return r && !isGone(r.x) ? r : null; };
    const liveM = id => { const r = I.M.get(id); return r && r.x.type === 'uml.Region' && !isGone(r.x) && (!r.owner || !isGone(r.owner)) ? r : null; };
    const tids = new Set(), ts = [];
    let hasBadCL = false;
    const isCommentEnd = id => { const e = (I.N.get(id) || I.M.get(id) || {}).x; return e && !isGone(e) && e.type === 'uml.Comment'; };
    for (const e of ST_ARR(model && model.edges)) {
      if (!ST_OBJ(e)) continue;
      if (e.type === 'uml.Transition') { tids.add(e.id); if (!isGone(e)) ts.push(e); }
      else if (e.type === 'uml.CommentLink' && !isGone(e) && !isCommentEnd(e.from) && !isCommentEnd(e.to)) hasBadCL = true;
    }
    if (ST_OBJ(vInModel) && vInModel.diagram === 'uml.state-machine' && Array.isArray(vInModel.edges)) {
      const seenT = new Set();
      for (const e of vInModel.edges) {
        if (!ST_OBJ(e) || lineRemoved(vInModel, e) || isGone(e)) continue;
        if (e.type === 'uml.Transition' && !tids.has(e.id) && !seenT.has(e.id)) { seenT.add(e.id); ts.push(e); }
        else if (e.type === 'uml.CommentLink' && !isCommentEnd(e.from) && !isCommentEnd(e.to)) hasBadCL = true;
      }
    }
    let useExact = isGone(xObj) || I.inCycle(xId) || hasBadCL;
    const ciBanRoot = new Set(), directOut = new Map(), oldAllowReg = new Map(), ins = new Map(), outs = new Map();
    if (!useExact) {
      for (let idx = 0; idx < ts.length; idx++) {
        const e = ts[idx];
        stPushAdj(outs, e.from, e.to);
        stPushAdj(ins, e.to, e.from);
        if (!liveN(e.from) || !liveN(e.to) || e.from === e.to) continue;
        const inF = stWithin(I, e.from, xId), inT = stWithin(I, e.to, xId);
        if (inF === inT) continue;
        if (I.inCycle(e.from) || I.inCycle(e.to)) { useExact = true; break; }
        const inEnd = inF ? e.from : e.to, outEnd = inF ? e.to : e.from;
        if (!stWithin(I, inEnd, outEnd)) ciBanRoot.add(outEnd);
        const oldCross = I.regionCross(e.from, e.to);
        directOut.set(outEnd, (directOut.get(outEnd) || 0) + 1);
        if (oldCross) {
          const rOldIn = inF ? oldCross[1] : oldCross[2];
          oldAllowReg.set(rOldIn, (oldAllowReg.get(rOldIn) || 0) + 1);
        }
      }
    }
    const forkMust = new Set(), forkBanReg = new Set(), binWeight = new Map();
    let binTotal = 0;
    if (!useExact) {
      for (const [id, { x: fv }] of I.N) {
        if (isGone(fv) || fv.type !== 'uml.Pseudostate') continue;
        const fk = stKind(fv);
        if (fk !== 'fork' && fk !== 'join') continue;
        const far = fk === 'fork' ? outs.get(id) : ins.get(id);
        if (!far || far.length < 2 || !far.every(f => liveN(f))) continue;
        let inCount = 0, inIdx = -1;
        for (let j = 0; j < far.length; j++) if (stWithin(I, far[j], xId)) { inCount++; inIdx = j; }
        if (inCount === 0 || inCount === far.length) continue;
        if (inCount > 1) { useExact = true; break; }
        const w = I.forkJoinRegs(far);
        if (w === 'cycle') { useExact = true; break; }
        if (w === null) continue;
        const [sOld, regs] = w;
        if (far.length === 2) {
          const fOut = far[inIdx === 0 ? 1 : 0];
          if (I.inCycle(fOut)) { useExact = true; break; }
          binWeight.set(fOut, (binWeight.get(fOut) || 0) + 1);
          binTotal++;
        } else {
          forkMust.add(sOld);
          for (let j = 0; j < far.length; j++) if (j !== inIdx) forkBanReg.add(regs[j]);
        }
      }
    }
    if (useExact) {
      isBlocked = id => !!getLazy()(id);
    } else if (!ciBanRoot.size && !directOut.size && !forkMust.size && !binTotal) {
      isBlocked = id => (I.inCycle(id) ? !!getLazy()(id) : !(I.M.has(id) ? liveM(id) : liveN(id)));
    } else {
      const nKids = new Map(), rKids = new Map(), roots = [];
      for (const [id, { x: n }] of I.N) {
        if (I.inCycle(id)) continue;
        const p = n.parent;
        if (p != null && !I.inCycle(p) && ((I.M.has(p) && I.M.get(p).x.type === 'uml.Region') || I.N.has(p))) stPushAdj(nKids, p, id);
        else roots.push(id);
      }
      for (const [rid, { x: r, owner }] of I.M) {
        if (r.type !== 'uml.Region' || I.inCycle(rid) || I.inCycle(owner.id)) continue;
        stPushAdj(rKids, owner.id, rid);
      }
      const order = [], stack = [...roots];
      while (stack.length) {
        const u = stack.pop();
        order.push(u);
        for (const c of ST_ARR(nKids.get(u))) stack.push(c);
        for (const r of ST_ARR(rKids.get(u))) stack.push(r);
      }
      const subOut = new Map(), binSub = new Map(), regOutSum = new Map(), regBinSum = new Map();
      for (let i = order.length - 1; i >= 0; i--) {
        const u = order[i];
        let sO = directOut.get(u) || 0, sB = binWeight.get(u) || 0;
        for (const c of ST_ARR(nKids.get(u))) { sO += subOut.get(c) || 0; sB += binSub.get(c) || 0; }
        const rsU = rKids.get(u);
        if (rsU) {
          let rO = 0, rB = 0;
          for (const r of rsU) { rO += subOut.get(r) || 0; rB += binSub.get(r) || 0; }
          regOutSum.set(u, rO); regBinSum.set(u, rB);
          sO += rO; sB += rB;
        }
        if (sO) subOut.set(u, sO);
        if (sB) binSub.set(u, sB);
      }
      const treeBad = new Set(), mustHits = new Map(), binHits = new Map();
      for (let i = 0; i < order.length; i++) {
        const u = order[i], uBad = treeBad.has(u) || ciBanRoot.has(u), uM = mustHits.get(u) || 0, uB = binHits.get(u) || 0;
        if (uBad) treeBad.add(u);
        for (const c of ST_ARR(nKids.get(u))) {
          if (uBad || ciBanRoot.has(c)) treeBad.add(c);
          mustHits.set(c, uM); binHits.set(c, uB);
        }
        const rsU = rKids.get(u);
        if (rsU) {
          const tO = regOutSum.get(u) || 0, tB = regBinSum.get(u) || 0, mInc = forkMust.has(u) ? 1 : 0;
          for (const r of rsU) {
            const regCrossFail = (tO - (subOut.get(r) || 0) - (oldAllowReg.get(r) || 0)) > 0;
            if (uBad || regCrossFail || forkBanReg.has(r) || ciBanRoot.has(r)) treeBad.add(r);
            mustHits.set(r, uM + mInc);
            binHits.set(r, uB + (tB - (binSub.get(r) || 0)));
          }
        }
      }
      const needM = forkMust.size;
      isBlocked = id => (I.inCycle(id) ? !!getLazy()(id)
        : !(I.M.has(id) ? liveM(id) : liveN(id)) || treeBad.has(id) || (mustHits.get(id) || 0) < needM || (binHits.get(id) || 0) < binTotal);
    }
  }
  // a state with regions is no owner but where x already is (region-mixed): its regions are
  return [...I.N.values()].filter(({ x: n }) => n.type === 'uml.State').flatMap(({ x: n }) => { const rs = stMembers(n, 'uml.Region');
    return [...(rs.length && x.parent !== n.id ? [] : [{ id: n.id, label: full(n.id) }]), ...rs.map(r => ({ id: r.id, label: full(r.id) }))]; })
    .filter(o => !stWithin(I, o.id, x.id) && !taken.has(o.id) && (o.id === x.parent || !isBlocked(o.id)));
}
// remove: a region deleted from the model (Shift + Delete on its box, the member list's ✕) says how many elements it held (§10.3)
function stRemove(model, view, ids, fromModel) {
  // the regions of the view's own states too (remove gets the model as it is: registry.js), audit 25. Delete deletes a selection
  // the view holds as its own (the canvas's Delete), so it is said the same way; a selection with a model element in it is the canvas's
  const own = new Set(), put = (x0, to = own) => { for (const s = [x0], seen = new Set(); s.length;) { const x = s.pop(); if (ST_OBJ(x) && typeof x.id === 'string' && !seen.has(x)) { seen.add(x); to.add(x.id); for (const y of ST_ARR(x.members)) s.push(y); } } }; // a stack: thousands deep (audit 35)
  if (ST_OBJ(view)) [...ST_ARR(view.nodes), ...ST_ARR(view.edges)].forEach(x => put(x));
  // and every other view's own states: apply() deletes one under a model region in any view, so the hint counts it (audit 51, as cloud's)
  const owns = new Set(own); ST_ARR(model && model.views).forEach(w => { if (ST_OBJ(w) && w !== view && !(ST_OBJ(view) && w.id === view.id)) [...ST_ARR(w.nodes), ...ST_ARR(w.edges)].forEach(x => put(x, owns)); });
  const I = stIndex(ST_OBJ(view) ? everyOwn(model, view).model : model), rs = fromModel || ids.every(id => own.has(id)) ? ids.filter(id => I.M.has(id) && I.M.get(id).x.type === 'uml.Region') : [];
  if (!rs.length) return fromModel || !ST_OBJ(view) ? null : stHide(model, view, ids, I, own);
  // a model element under what the view alone holds is lifted out by apply(), not deleted: not counted (audit 47, as cloud's)
  const rsSet = new Set(rs), m0 = new Map(), m1 = new Map();
  const goes = n => {
    const k0 = owns.has(n) ? m1 : m0;
    if (k0.has(n)) return k0.get(n);
    const path = [], seen = new Set([n]);
    let c = n, p = stUp(I, n), res = false, hitCyc = false;
    for (; p != null; c = p, p = stUp(I, p)) {
      if (seen.has(p)) { hitCyc = true; break; }
      if (owns.has(p) && !owns.has(c)) { res = false; break; }
      if (rsSet.has(p)) { res = true; break; }
      const pm = owns.has(p) ? m1 : m0;
      if (pm.has(p)) { res = pm.get(p); break; }
      seen.add(p); path.push(c);
    }
    if (!hitCyc) for (let i = 0; i < path.length; i++) (owns.has(path[i]) ? m1 : m0).set(path[i], res);
    return res;
  };
  const held = [...I.N.keys()].filter(goes).length, x = I.M.get(rs[0]).x;
  return { commands: ids.map(id => ({ op: 'delete', id })), say: `Deleted ${rs.length === 1 ? 'region ' + (ST_HAS(x.label) ? x.label : x.id) : stPlural(rs.length, 'region')} and the ${stPlural(held, 'element')} ${rs.length === 1 ? 'it' : 'they'} held` };
}

// Delete (out of the view) on a state takes the states and pseudostates the view shows within it, at any depth and in every
// region, with it, said on the hint line (docs/editing.md), as a BPMN sub-process takes what it shows (audit 26): a substate
// is not drawn loose at the top, its regions' orthogonality lost. A selection with none under it is the canvas's (null)
function stHide(model, view, ids, I, own) {
  const shown = [...new Set([...ST_ARR(view.nodeIds), ...ST_ARR(view.nodes).filter(ST_OBJ).map(n => n.id)])];
  const isModelReg = id => !own.has(id) && I.M.has(id) && I.M.get(id).x.type === 'uml.Region';
  // a model element that is the view's subject or holds it in members cannot be hidden (apply() refuses it): skipped, said
  const holdsSubj = id => {
    if (view.subject == null || own.has(id)) return false;
    const root = (I.N.get(id) || I.M.get(id) || {}).x;
    if (!ST_OBJ(root)) return id === view.subject;
    for (const s = [root], seen = new Set(); s.length;) {
      const x = s.pop();
      if (!ST_OBJ(x) || seen.has(x)) continue; seen.add(x);
      if (x.id === view.subject) return true;
      ST_ARR(x.members).forEach(m => s.push(m));
    }
    return false;
  };
  const subjKept = [], keepSubj = id => { if (!subjKept.includes(id)) subjKept.push(id); };
  const idSet = new Set(ids), tops = ids.filter(id => (I.N.has(id) || isModelReg(id)) && (!holdsSubj(id) || (keepSubj(id), false))), topSet = new Set(tops);
  const topMemo = new Map();
  const firstTop = p0 => {
    const path = [], seen = new Set();
    let p = p0, res = null;
    for (; p != null; p = stUp(I, p)) {
      if (topSet.has(p)) { res = p; break; }
      if (topMemo.has(p)) { res = topMemo.get(p); break; }
      if (seen.has(p)) { res = null; break; }
      seen.add(p); path.push(p);
    }
    for (let i = 0; i < path.length; i++) topMemo.set(path[i], res);
    return res;
  };
  const underRaw = shown.filter(n => !idSet.has(n) && I.N.has(n) && firstTop(stUp(I, n)) != null);
  const under = underRaw.filter(n => !holdsSubj(n) || (keepSubj(n), false));
  const badMems = ids.filter(id => I.M.has(id) && !own.has(id));
  if (!under.length && !underRaw.length && !badMems.length && !subjKept.length) return null;
  const E = new Set(ST_ARR(model.edges).filter(ST_OBJ).map(e => e.id));
  const all = [...new Set([...ids.filter(id => (!I.M.has(id) || own.has(id)) && (!holdsSubj(id) || (keepSubj(id), false))), ...under])];
  const delSet = new Set(all.filter(id => own.has(id)));
  const allEdges = [...ST_ARR(model.edges), ...ST_ARR(view.edges)].filter(ST_OBJ);
  const regByOwner = new Map(), ownKids = new Map(), edgeByEnd = new Map();
  for (const [id, r] of I.M) if (r.owner) { let a = regByOwner.get(r.owner.id); if (!a) regByOwner.set(r.owner.id, a = []); a.push(id); }
  for (const [id, r] of I.N) if (own.has(id) && r.x.parent != null) { let a = ownKids.get(r.x.parent); if (!a) ownKids.set(r.x.parent, a = []); a.push(id); }
  for (const e of allEdges) if (typeof e.id === 'string') {
    if (e.from != null) { let a = edgeByEnd.get(e.from); if (!a) edgeByEnd.set(e.from, a = []); a.push(e.id); }
    if (e.to != null) { let a = edgeByEnd.get(e.to); if (!a) edgeByEnd.set(e.to, a = []); a.push(e.id); }
  }
  const dq = [...delSet];
  for (let i = 0; i < dq.length; i++) {
    const d = dq[i];
    for (const rId of regByOwner.get(d) || []) if (!delSet.has(rId)) { delSet.add(rId); dq.push(rId); }
    for (const kId of ownKids.get(d) || []) if (!delSet.has(kId)) { delSet.add(kId); dq.push(kId); }
    for (const eId of edgeByEnd.get(d) || []) if (!delSet.has(eId)) { delSet.add(eId); dq.push(eId); }
  }
  // a model line on a view with no edges list is not hidden (apply() refuses it): skipped, said, as the canvas's Delete does
  const kept = !Array.isArray(view.edges) && all.some(id => E.has(id) && !own.has(id) && !delSet.has(id));
  const ownLine = id => own.has(id) && !I.N.has(id) && !I.M.has(id);
  const hides = all.filter(id => !own.has(id) && !delSet.has(id) && !(kept && E.has(id))).map(id => ({ op: 'hide', id, view: view.id }));
  const deletes = [...all.filter(ownLine), ...all.filter(id => own.has(id) && !ownLine(id))].map(id => ({ op: 'delete', id }));
  const commands = [...hides, ...deletes];
  const labelOf = id => { const r = I.N.get(id) || I.M.get(id); return r && ST_HAS(r.x.label) ? r.x.label : id; };
  const keptSay = subjKept.map(id => {
    const r = I.N.get(id) || I.M.get(id);
    return `kept ${r ? stName(r.x) : id}, ${id === view.subject ? 'the' : 'which holds the'} view's subject: change the view's subject, or Shift + Delete deletes it`;
  });
  if (!commands.length) {
    if (badMems.length) {
      const id = badMems[0], m = I.M.get(id), owner = stName(m.owner);
      const memSay = m.x.type === 'uml.Region'
        ? `Region ${labelOf(id)} is a member of ${owner} with no shown elements to hide: remove ${owner} from the view, or Shift + Delete deletes it`
        : `${labelOf(id)} is a member of ${owner}, shown with its owner: Shift + Delete deletes it`;
      return subjKept.length ? { commands: [], say: [memSay, ...keptSay].join('; ') } : { error: memSay };
    }
    return { commands: [], say: keptSay.join('; ').replace(/^[a-z]/, c => c.toUpperCase()) };
  }
  const hostName = t => (isModelReg(t) ? 'region ' + labelOf(t) : stName(I.N.get(t).x));
  const hasUnderDesc = new Set();
  for (const n of under) for (let p = n, seen = new Set(); p != null && !seen.has(p) && !hasUnderDesc.has(p); p = stUp(I, p)) { seen.add(p); hasUnderDesc.add(p); }
  const hostIds = tops.filter(t => { const f = firstTop(stUp(I, t)); return (f == null || f === t) && hasUnderDesc.has(t); });
  const hostSet = new Set(hostIds), underSet = new Set(under), shownLeft = all.filter(id => I.N.has(id) && !underSet.has(id));
  const parts = [], addNodes = (delList, hidList) => {
    const names = list => list.map(id => stName(I.N.get(id).x)).join(', ');
    if (delList.length) parts.push(`deleted ${names(delList)}`);
    if (hidList.length) parts.push(`removed ${names(hidList)} from the view`);
  };
  if (hostIds.length) {
    const counts = new Map(hostIds.map(t => [t, [0, 0]])), rootMemo = new Map();
    const rootHost = t0 => {
      if (hostSet.has(t0)) return t0;
      if (rootMemo.has(t0)) return rootMemo.get(t0);
      const path = [], seen = new Set();
      let t = t0, res = null;
      while (t != null && !seen.has(t)) {
        if (hostSet.has(t)) { res = t; break; }
        if (rootMemo.has(t)) { res = rootMemo.get(t); break; }
        seen.add(t); path.push(t); t = firstTop(stUp(I, t));
      }
      for (let i = 0; i < path.length; i++) rootMemo.set(path[i], res);
      return res;
    };
    for (const n of under) {
      const t = rootHost(firstTop(stUp(I, n)));
      if (t != null) counts.get(t)[delSet.has(n) ? 0 : 1]++;
    }
    const delH = [], hidH = [], regDelH = [];
    for (const t of hostIds) (own.has(t) ? delH : isModelReg(t) && counts.get(t)[1] === 0 ? regDelH : hidH).push(t);
    const sayGroup = (gs, fn) => {
      if (!gs.length) return;
      const [d, h] = gs.reduce(([a, b], t) => { const [td, th] = counts.get(t); return [a + td, b + th]; }, [0, 0]);
      fn(d, h, gs.map(hostName).join(', '), gs.length === 1 ? 'it' : 'they', gs.length === 1 ? 'holds' : 'hold');
    };
    sayGroup(delH, (d, h, names, it, holds) => parts.push(!h ? `deleted ${names} and the ${stPlural(d, 'element')} ${it} ${holds}`
      : !d ? `deleted ${names} and removed the ${stPlural(h, 'element')} ${it} ${holds} from the view`
      : `deleted ${names} and the ${stPlural(d, 'element')} ${it} ${holds}, and removed the ${stPlural(h, 'element')} ${it} held from the view`));
    sayGroup(hidH, (d, h, names, it, holds) => parts.push(!d ? `removed ${names} from the view with the ${stPlural(h, 'element')} ${it} ${holds}`
      : !h ? `removed ${names} from the view and deleted the ${stPlural(d, 'element')} ${it} ${holds}`
      : `removed ${names} from the view with the ${stPlural(h, 'element')} ${it} ${holds} and deleted the ${stPlural(d, 'element')} that lived in this view only`));
    sayGroup(regDelH, (d, _h, names, _it, holds) => parts.push(`deleted the ${stPlural(d, 'element')} ${names} ${holds}`));
    addNodes(shownLeft.filter(id => !hostSet.has(id) && delSet.has(id)), shownLeft.filter(id => !hostSet.has(id) && !delSet.has(id) && firstTop(stUp(I, id)) == null));
  } else if (shownLeft.length) {
    addNodes(shownLeft.filter(id => delSet.has(id)), shownLeft.filter(id => !delSet.has(id)));
  } else {
    if (deletes.length) parts.push(`deleted ${stPlural(deletes.length, 'element')}`);
    if (hides.length) parts.push(`removed ${stPlural(hides.length, 'element')} from the view`);
  }
  const head = parts.join('; ').replace(/^[a-z]/, c => c.toUpperCase());
  return { commands, say: [head, ...(kept ? ['this view shows every line between its cards: Shift + Delete deletes the line'] : []), ...keptSay].join('; ') };
}

/* the panel's member rows (edits.member, src/typed/edit.js; notes/stage-5.md §12.1): a row `entry / …` typed on a selected
   state is read here first, before the panel commits it (§7.2, §10.3); any other row is the panel's (ST_MEMBER) */
const stMemberRow = (model, view, owner, id, text) => stActivityRow(model, owner, text, id);

/* ---- the type ---- */
const ST_STEREO = { key: 'stereotypes', label: 'Stereotypes', kind: 'list' };
const ST_PARTS = [['trigger', 'Trigger'], ['guard', 'Guard'], ['effect', 'Effect']].map(([key, label]) => ({ key, label, kind: 'text' }));
const stPdfIdx = umlModelMemo(model => {
  const N = new Map(), parents = new Set();
  ST_ARR(model && model.nodes).forEach(n => {
    if (!ST_OBJ(n) || typeof n.id !== 'string' || N.has(n.id)) return;
    N.set(n.id, n);
  });
  N.forEach(x => { if (x.parent != null && x.type !== 'uml.Comment') parents.add(x.parent); });
  return { N, parents };
});
const ST_MOTION = (() => {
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
  const orderTrace = geo => {
    const nodes = Array.isArray(geo && geo.nodes) ? geo.nodes : [];
    const edges = Array.isArray(geo && geo.edges) ? geo.edges : [];
    const out = new Map();
    edges.forEach((e, i) => {
      if (!e || e.from == null || e.to == null) return;
      let a = out.get(e.from); if (!a) out.set(e.from, a = []);
      a.push({ e, i });
    });
    const start = nodes.find(n => n && (n.shape === 'initial' || (n.type === 'uml.Pseudostate' && n.kind === 'initial'))) || nodes[0];
    const seqN = [], seqE = [], seenN = new Set(), seenE = new Set();
    if (start) {
      const q = [start.id];
      while (q.length) {
        const id = q.shift();
        if (!seenN.has(id)) { seenN.add(id); seqN.push(id); }
        for (const item of (out.get(id) || [])) {
          if (!seenE.has(item.i)) { seenE.add(item.i); seqE.push(item.i); }
          if (!seenN.has(item.e.to)) q.push(item.e.to);
        }
      }
    }
    nodes.forEach(n => { if (n && !seenN.has(n.id)) { seenN.add(n.id); seqN.push(n.id); } });
    edges.forEach((e, i) => { if (e && !seenE.has(i)) { seenE.add(i); seqE.push(i); } });
    return { seqN, seqE };
  };
  const ensureTokenLayer = svg => {
    let layer = typeof svg.querySelector === 'function' ? svg.querySelector('.um-trip.um-token-layer') : null;
    if (!layer && typeof svg.insertAdjacentHTML === 'function') {
      const cards = typeof svg.querySelector === 'function' ? svg.querySelector(':scope > .nodes') : null;
      (cards || svg).insertAdjacentHTML(cards ? 'afterend' : 'beforeend', '<g class="um-trip um-token-layer" aria-hidden="true"></g>');
      layer = svg.querySelector('.um-trip.um-token-layer');
    }
    return layer;
  };
  return {
    archetype: 'state-transition',
    controls: ['simulate'],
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
            [{ opacity: 1 }, { opacity: 0.54 }, { opacity: 1 }],
            { duration: Math.max(600, Math.round(2200 / spd)), delay: (i % 6) * 160, iterations: Infinity, easing: 'ease-in-out' },
          ));
        } catch {}
      });
      return { stop() { anims.forEach(a => { try { a.cancel(); } catch {} }); } };
    },
    interact(svg, _geo, targetId, active) {
      if (!svg || typeof svg.querySelectorAll !== 'function' || targetId == null) return;
      const tid = String(targetId);
      const hotEdges = new Set();
      svg.querySelectorAll('.node').forEach(el => {
        if (/** @type {SVGElement} */ (el).dataset?.id === tid) el.classList.toggle('um-wave', !!active);
      });
      svg.querySelectorAll('.edge-g').forEach(el => {
        const d = /** @type {SVGElement} */ (el).dataset;
        if (d && (d.from === tid || d.to === tid)) {
          el.classList.toggle('um-trace-hot', !!active);
          if (d.i != null) hotEdges.add(d.i);
        }
      });
      svg.querySelectorAll('.e-lab').forEach(el => {
        const idx = /** @type {SVGElement} */ (el).dataset?.i;
        if (idx != null && hotEdges.has(idx)) el.classList.toggle('um-trace-hot', !!active);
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
      if (u >= 0.999) {
        svg.querySelectorAll('.node, .edge-g, .e-lab').forEach(el => {
          if ('style' in el) { const st = /** @type {SVGElement} */ (el).style; st.opacity = ''; st.transform = ''; }
        });
        svg.querySelectorAll('.um-wave, .um-trace-hot').forEach(el => el.classList.remove('um-wave', 'um-trace-hot'));
        svg.querySelectorAll('.um-token-layer, .um-playhead-layer').forEach(el => { el.innerHTML = ''; if (typeof el.remove === 'function') el.remove(); });
        return;
      }
      const { seqN, seqE } = orderTrace(g);
      const nOrder = new Map(seqN.map((id, i) => [id, i]));
      const activeN = seqN.length ? Math.min(seqN.length - 1, Math.floor(u * seqN.length)) : 0;
      const activeNodeId = seqN[activeN];
      svg.querySelectorAll('.node').forEach(el => {
        const id = /** @type {SVGElement} */ (el).dataset?.id;
        const idx = nOrder.has(id) ? nOrder.get(id) : 0;
        if ('style' in el) /** @type {SVGElement} */ (el).style.opacity = idx === activeN ? '1' : idx < activeN ? '0.78' : '0.42';
        el.classList.toggle('um-wave', id === activeNodeId && u > 0.01);
      });
      let activeEdgeIdx = -1, edgePhase = 0;
      if (seqE.length) {
        const f = u * seqE.length;
        const k = Math.min(seqE.length - 1, Math.floor(f));
        activeEdgeIdx = seqE[k];
        edgePhase = Math.max(0, Math.min(1, f - k));
      }
      svg.querySelectorAll('.edge-g').forEach(el => {
        const ei = Number(/** @type {SVGElement} */ (el).dataset?.i);
        const isHot = ei === activeEdgeIdx && u > 0.01;
        el.classList.toggle('um-trace-hot', isHot);
        if ('style' in el) /** @type {SVGElement} */ (el).style.opacity = isHot ? '1' : '0.55';
      });
      svg.querySelectorAll('.e-lab').forEach(el => {
        const ei = Number(/** @type {SVGElement} */ (el).dataset?.i);
        const txt = String(el.textContent || '');
        const hasGuard = /\[[^\]]+\]/.test(txt);
        const isHot = ei === activeEdgeIdx && u > 0.01;
        el.classList.toggle('um-trace-hot', isHot);
        if ('style' in el) /** @type {SVGElement} */ (el).style.opacity = isHot ? '1' : hasGuard ? '0.72' : '0.5';
      });
      const layer = ensureTokenLayer(svg);
      if (layer) {
        let pt = null;
        const ae = activeEdgeIdx >= 0 ? edges[activeEdgeIdx] : null;
        if (ae && Array.isArray(ae.pts) && ae.pts.length >= 2) pt = ptAt(ae.pts, segLen(ae.pts) * edgePhase);
        else if (activeNodeId && g.byId && g.byId[activeNodeId]) {
          const gn = g.byId[activeNodeId];
          pt = [gn.x + gn.w / 2, gn.y + gn.h / 2];
        }
        layer.innerHTML = pt ? `<circle cx="${pt[0].toFixed(1)}" cy="${pt[1].toFixed(1)}" r="5" class="tour-dot"/>` : '';
      }
    },
    simulate(svg, geo, state) {
      if (!svg || typeof svg.querySelectorAll !== 'function') return;
      const s = state && typeof state === 'object' ? state : null;
      if (!s || s.reset === true || s.active === false) {
        ST_MOTION.scrub(svg, geo, 1);
        return;
      }
      if (s.step == null && s.index == null && s.stateId == null) {
        ST_MOTION.scrub(svg, geo, s.t != null ? Number(s.t) : 0);
        return;
      }
      const g = geo || {}, edges = Array.isArray(g.edges) ? g.edges : [];
      const { seqN } = orderTrace(g);
      const domIds = [...svg.querySelectorAll('.node')].map(el => /** @type {SVGElement} */ (el).dataset?.id).filter(Boolean);
      const list = seqN.length ? seqN : domIds;
      if (!list.length) return;
      const rawIdx = s.stateId != null ? Math.max(0, list.indexOf(String(s.stateId))) : Math.max(0, Math.floor(Number(s.index ?? s.step) || 0));
      const activeN = rawIdx % list.length;
      const activeNodeId = list[activeN];
      const nOrder = new Map(list.map((id, i) => [id, i]));
      svg.querySelectorAll('.node').forEach(el => {
        const id = /** @type {SVGElement} */ (el).dataset?.id;
        const idx = nOrder.has(id) ? nOrder.get(id) : 0;
        if ('style' in el) /** @type {SVGElement} */ (el).style.opacity = idx === activeN ? '1' : idx < activeN ? '0.78' : '0.45';
        el.classList.toggle('um-wave', id === activeNodeId);
      });
      const prevId = activeN > 0 ? list[activeN - 1] : null;
      let fireIdx = prevId != null ? edges.findIndex(e => e && e.from === prevId && e.to === activeNodeId) : -1;
      if (fireIdx < 0) fireIdx = edges.findIndex(e => e && (e.to === activeNodeId || e.from === activeNodeId) && /\[[^\]]+\]/.test(String(e.label || '')));
      if (fireIdx < 0) fireIdx = edges.findIndex(e => e && (e.to === activeNodeId || e.from === activeNodeId));
      svg.querySelectorAll('.edge-g').forEach(el => {
        const ei = Number(/** @type {SVGElement} */ (el).dataset?.i);
        const isHot = ei === fireIdx;
        el.classList.toggle('um-trace-hot', isHot);
        if ('style' in el) /** @type {SVGElement} */ (el).style.opacity = isHot ? '1' : '0.55';
      });
      svg.querySelectorAll('.e-lab').forEach(el => {
        const ei = Number(/** @type {SVGElement} */ (el).dataset?.i);
        const isHot = ei === fireIdx;
        el.classList.toggle('um-trace-hot', isHot);
        if ('style' in el) /** @type {SVGElement} */ (el).style.opacity = isHot ? '1' : /\[[^\]]+\]/.test(String(el.textContent || '')) ? '0.76' : '0.5';
      });
      const layer = ensureTokenLayer(svg);
      if (layer) {
        let pt = null;
        if (activeNodeId && g.byId && g.byId[activeNodeId]) {
          const gn = g.byId[activeNodeId];
          pt = [gn.x + gn.w / 2, gn.y + gn.h / 2];
        } else if (fireIdx >= 0 && edges[fireIdx] && Array.isArray(edges[fireIdx].pts) && edges[fireIdx].pts.length) {
          pt = edges[fireIdx].pts[edges[fireIdx].pts.length - 1];
        }
        layer.innerHTML = pt ? `<circle cx="${pt[0].toFixed(1)}" cy="${pt[1].toFixed(1)}" r="5" class="tour-dot"/>` : '';
      }
    },
    story(model, viewId) {
      const V = ST_ARR(model && model.views).find(v => ST_OBJ(v) && v.id === viewId);
      if (!V) return null;
      const g = stGeo({ model, view: V, pos: undefined, memo: undefined });
      const { seqN } = orderTrace(g);
      const ids = seqN.slice(0, 8);
      if (ids.length < 2) return null;
      const edges = Array.isArray(g.edges) ? g.edges : [];
      const title = labelOr(V.title, V.id);
      return {
        id: `auto-${V.id}`,
        title: `${title}: state transitions`,
        steps: ids.map((id, i) => {
          const prev = i > 0 ? ids[i - 1] : null;
          const tr = prev ? edges.find(e => e.from === prev && e.to === id) : null;
          const gn = g.byId && g.byId[id];
          const lbl = (gn && gn.label) || id;
          return {
            view: V.id,
            select: id,
            highlight: [id, ...(tr ? [tr.id] : [])],
            ...(tr ? { tour: [prev, id] } : {}),
            caption: `${i + 1}. ${tr && tr.label ? `Transition ${tr.said || brLines(tr.label).join(' ')} -> ` : ''}${lbl}.`,
            duration: 3200,
          };
        }),
      };
    },
  };
})();
const ST_TYPE = registerDiagramType('uml.state-machine', {
  title: 'state machine diagram',
  // behaviour with no main flow (no flowRole, no zoneOf): arrange "flow" changes nothing, and validate() says so without
  // calling it structure (audit 68)
  behaviour: true,
  // the kinds of line it draws: any other a view lists is not drawn, which validate() says (src/core/model.js, audit 28)
  drawsOnly: ST_LINES,
  elements: [{ type: 'uml.State', label: 'State' },
    ...[['initial', 'Initial'], ['finalState', 'Final state'], ['choice', 'Choice'], ['junction', 'Junction'], ['fork', 'Fork'], ['join', 'Join'], ['shallowHistory', 'Shallow history'], ['deepHistory', 'Deep history'], ['terminate', 'Terminate']]
      .map(([kind, label]) => (kind === 'finalState' ? { type: 'uml.FinalState', label, name: false } : { type: 'uml.Pseudostate', label, props: { kind }, name: false })),
    { type: 'uml.Region', label: 'Region', name: false }, { type: 'uml.Comment', label: 'Comment' }],
  lines: [{ type: 'uml.Transition', label: 'Transition' }, { type: 'uml.CommentLink', label: 'Comment link' }],
  props: {
    'uml.State': [...ST_ACTS.map(k => ({ key: k, label: k[0].toUpperCase() + k.slice(1), kind: 'text' })), ST_STEREO],
    // a pseudostate and a final state are glyphs with no text, which draw no stereotypes: not offered (audit 17)
    'uml.Pseudostate': [{ key: 'kind', label: 'Kind', kind: 'enum', options: ST_KINDS }],
    'uml.FinalState': [], 'uml.Region': [ST_STEREO],
    'uml.Transition': [...ST_PARTS, ST_STEREO], 'uml.InternalTransition': ST_PARTS, 'uml.CommentLink': [],
  },
  layout: stGeo,
  boxes: (model, view) => stPic(model, view).boxes,
  owners: stOwners,
  member: ST_MEMBER,
  // a transition draws its trigger, guard and effect, never its label: no Name field (audit 21)
  unnamed: ['uml.Transition', 'uml.InternalTransition'],
  validate: stProblems,
  rules: ST_RULES,
  describe: stDescribe,
  // the PDF's tables (§15, decision 18): an element's kind, and a state's rows: entry, do and exit, then its members as the
  // panel prints them (each internal transition's `trigger [guard] / effect`, each region); null: its members as before
  word: (model, id) => { const I = stPdfIdx(model), x = I.N.get(id); if (!x) return null;
    return x.type === 'uml.Pseudostate' ? ST_OWN(ST_KIND_WORD, stKind(x)) || 'Pseudostate' : x.type === 'uml.FinalState' ? 'Final state'
      : x.type === 'uml.State' ? (I.parents.has(id) || stMembers(x, 'uml.Region').length ? 'Composite state' : 'State') : !x.type ? snKindName(x.type) : null; }, // no type (or ""): "Element", as named (audits 28, 29)
  rows: (model, view, id) => { const x = stPdfIdx(model).N.get(id);
    return x && x.type === 'uml.State' ? [...stActs(x).map(([k, t]) => `${k} / ${t}`), ...ST_ARR(x.members).filter(ST_OBJ).map(ST_MEMBER.print)] : null; },
  // member is not enumerable: Object.keys(edits) stays 4.6's four (tests/state.test.mjs), as notes/stage-5.md §12.1 (as built) says,
  // and connect (audit 46): a comment link drawn to a comment is added from it, one with no comment at either end refused
  edits: Object.defineProperty({ add: stAdd, rename: stRename, moveTo: stMoveTo, remove: stRemove, connect: stConnect, owner: stOwner }, 'member', { value: stMemberRow }),
  motion: ST_MOTION,
});

export { ST_TYPE, ST_RULES, stGeo, stProblems, stDescribe, stAdd, stRename, stMoveTo, stActivityRow, stOwners, stOwner, stRemove, ST_MEMBER };
