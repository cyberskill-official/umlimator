// One scoring script for every tool. Input: the neutral graph and the geometry an adapter read from the drawn artifact.
// Everything here follows bench/competitive/PROTOCOL.md; the constants are the protocol's.
const strip = s => String(s ?? '').replace(/\s+/g, '');
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const area = b => Math.max(0, b.w) * Math.max(0, b.h);
const inter = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const distToBox = (p, b) => Math.hypot(Math.max(b.x - p[0], 0, p[0] - (b.x + b.w)), Math.max(b.y - p[1], 0, p[1] - (b.y + b.h)));
const inside = (a, b, tol = 2) => a.x >= b.x - tol && a.y >= b.y - tol && a.x + a.w <= b.x + b.w + tol && a.y + a.h <= b.y + b.h + tol;
const pathLen = pts => pts.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0);

export function rdp(pts, tol = 0.5) {   // Douglas-Peucker: fewer segments for the crossing count, same shape within half a pixel
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1; const stack = [[0, pts.length - 1]];
  while (stack.length) { const [a, b] = stack.pop(); let worst = 0, at = -1; const [ax, ay] = pts[a], [bx, by] = pts[b], dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1;
    for (let i = a + 1; i < b; i++) { const d = Math.abs(dy * (pts[i][0] - ax) - dx * (pts[i][1] - ay)) / L; if (d > worst) { worst = d; at = i; } }
    if (worst > tol) { keep[at] = 1; stack.push([a, at], [at, b]); } }
  return pts.filter((_, i) => keep[i]);
}
const cross = (p, q, r, s) => {   // proper intersection of segments pq and rs
  const o = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const d1 = o(r, s, p), d2 = o(r, s, q), d3 = o(p, q, r), d4 = o(p, q, s);
  return ((d1 > 1e-9 && d2 < -1e-9) || (d1 < -1e-9 && d2 > 1e-9)) && ((d3 > 1e-9 && d4 < -1e-9) || (d3 < -1e-9 && d4 > 1e-9));
};
// does the polyline enter the open rectangle (x0,y0)-(x1,y1)? Liang-Barsky per segment, so the answer does not depend on how densely the path was sampled
function segsHitBox(pts, bb, x0, y0, x1, y1) {
  if (bb.x >= x1 || bb.x + bb.w <= x0 || bb.y >= y1 || bb.y + bb.h <= y0) return false;
  for (let i = 1; i < pts.length; i++) { const [ax, ay] = pts[i - 1], dx = pts[i][0] - ax, dy = pts[i][1] - ay; let t0 = 0, t1 = 1, ok = true;
    for (const [p, q] of [[-dx, ax - x0], [dx, x1 - ax], [-dy, ay - y0], [dy, y1 - ay]]) { if (Math.abs(p) < 1e-12) { if (q <= 0) { ok = false; break; } } else { const r = q / p; if (p < 0) { if (r > t1) { ok = false; break; } if (r > t0) t0 = r; } else { if (r < t0) { ok = false; break; } if (r < t1) t1 = r; } } }
    if (ok && t1 - t0 > 1e-9) return true; }
  return false;
}
const bboxOf = pts => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; };

export function normalise(geo) {   // undo a viewer zoom the adapter reported
  const k = geo.scale && geo.scale !== 1 ? 1 / geo.scale : 1, B = b => ({ ...b, x: b.x * k, y: b.y * k, w: b.w * k, h: b.h * k });
  return { ...geo, nodes: (geo.nodes || []).map(B), groups: (geo.groups || []).map(B), texts: (geo.texts || []).map(B),
    edges: (geo.edges || []).map(e => ({ ...e, pts: (e.pts || []).map(([x, y]) => [x * k, y * k]) })), fontPx: geo.fontPx ? geo.fontPx * k : geo.fontPx };
}

export function measure(graph, rawGeo) {
  const geo = normalise(rawGeo), ATTACH = 16;
  const srcIds = new Set(graph.nodes.map(n => n.id)), drawn = new Map();
  let phantomNodes = 0; for (const n of geo.nodes) { if (!srcIds.has(n.id) || drawn.has(n.id)) phantomNodes++; else drawn.set(n.id, n); }
  const allBoxes = geo.nodes;

  // --- fidelity
  let nr = 0; const nodeIssues = [];
  for (const n of graph.nodes) { const d = drawn.get(n.id); if (!d) { nodeIssues.push(`${n.id}: not drawn`); continue; }
    if (strip(d.text) === strip(n.label)) nr += 1; else { nr += 0.5; nodeIssues.push(`${n.id}: label drawn as ${JSON.stringify(d.text)}`); } }
  const NR = graph.nodes.length ? nr / graph.nodes.length : null;

  const nearest = p => { let best = null, bd = Infinity; for (const n of geo.nodes) { const d = distToBox(p, n); if (d < bd) { bd = d; best = n; } } return bd <= ATTACH ? best.id : null; };
  const edges = geo.edges.filter(e => e.pts && e.pts.length >= 2).map((e, i) => {
    const a = e.pts[0], z = e.pts[e.pts.length - 1]; let from = e.from, to = e.to, attached;
    if (from == null || to == null) { from = nearest(a); to = nearest(z); attached = from != null && to != null; }
    else { const f = allBoxes.find(n => n.id === from), t = allBoxes.find(n => n.id === to);
      attached = !!(f && t) && ((distToBox(a, f) <= ATTACH && distToBox(z, t) <= ATTACH) || (distToBox(z, f) <= ATTACH && distToBox(a, t) <= ATTACH)); }
    const simple = rdp(e.pts);
    return { ...e, from, to, attached, i, used: 0, simple, bb: bboxOf(simple) };
  });
  const edgeTexts = geo.texts.filter(t => t.kind === 'edge').map(t => ({ ...t, used: false }));
  let er = 0, lr = 0, labelled = 0, detached = 0; const edgeIssues = [];
  for (const s of graph.edges) {
    if (s.label) labelled++;
    let d = edges.find(e => !e.bidir && !e.used && e.attached && e.from === s.from && e.to === s.to)
      || edges.find(e => e.bidir && e.attached && ((e.from === s.from && e.to === s.to && !(e.used & 1)) || (e.from === s.to && e.to === s.from && !(e.used & 2))));
    if (!d) { const loose = edges.find(e => !e.used && !e.attached && e.from === s.from && e.to === s.to);
      if (loose) { loose.used = 4; detached++; edgeIssues.push(`${s.id} ${s.from}>${s.to}: line drawn but not attached to its boxes`); } else edgeIssues.push(`${s.id} ${s.from}>${s.to}: not drawn`); continue; }
    d.used |= d.bidir ? (d.from === s.from && d.to === s.to ? 1 : 2) : 1; er++;
    if (s.label) { const want = strip(s.label), got = strip(d.label);
      if (got && (got === want || got.includes(want))) lr++;
      else { const t = !got && edgeTexts.find(t => !t.used && strip(t.text) === want); if (t) { t.used = true; lr++; } else edgeIssues.push(`${s.id}: label ${JSON.stringify(s.label)} drawn as ${JSON.stringify(d.label)}`); } }
  }
  const phantomEdges = edges.filter(e => !e.used).length;
  const ER = graph.edges.length ? er / graph.edges.length : null, LR = labelled ? lr / labelled : null;

  const gBox = new Map(geo.groups.map(g => [g.id, g])); let gr = 0, gItems = 0; const groupIssues = [];
  for (const n of graph.nodes) if (n.group) { gItems++; const d = drawn.get(n.id), g = gBox.get(n.group); if (d && g && inside(d, g)) gr++; else groupIssues.push(`${n.id} not inside ${n.group}${g ? '' : ' (box not drawn)'}`); }
  for (const g of graph.groups) if (g.parent) { gItems++; const c = gBox.get(g.id), p = gBox.get(g.parent); if (c && p && inside(c, p)) gr++; else groupIssues.push(`${g.id} not inside ${g.parent}`); }
  const GR = gItems ? gr / gItems : null;
  const drawnCount = geo.nodes.length + edges.length, P = drawnCount ? 1 - (phantomNodes + phantomEdges) / drawnCount : 0;
  const terms = [[0.25, NR], [0.40, ER], [0.15, LR], [0.20, GR]].filter(t => t[1] != null), wsum = terms.reduce((s, t) => s + t[0], 0);
  const F = 100 * terms.reduce((s, t) => s + t[0] * t[1], 0) / (wsum || 1) * P;

  // --- readability
  let overlapPairs = 0; for (let i = 0; i < allBoxes.length; i++) for (let j = i + 1; j < allBoxes.length; j++) { const x = inter(allBoxes[i], allBoxes[j]); if (x > 0.01 * Math.min(area(allBoxes[i]), area(allBoxes[j]))) overlapPairs++; }
  let through = 0; const throughList = [];
  for (const e of edges) for (const n of allBoxes) { if (n.id === e.from || n.id === e.to) continue; const x0 = n.x + 4, y0 = n.y + 4, x1 = n.x + n.w - 4, y1 = n.y + n.h - 4; if (x1 <= x0 || y1 <= y0) continue;
    if (segsHitBox(e.simple, e.bb, x0, y0, x1, y1)) { through++; if (throughList.length < 12) throughList.push(`${e.from}>${e.to} through ${n.id}`); } }
  const simp = edges.map(e => ({ e, pts: e.simple, bb: e.bb })); let crossings = 0;
  for (let i = 0; i < simp.length; i++) for (let j = i + 1; j < simp.length; j++) { const A = simp[i], B = simp[j];
    if (A.e.from === B.e.from || A.e.from === B.e.to || A.e.to === B.e.from || A.e.to === B.e.to) continue;
    if (A.bb.x > B.bb.x + B.bb.w || B.bb.x > A.bb.x + A.bb.w || A.bb.y > B.bb.y + B.bb.h || B.bb.y > A.bb.y + A.bb.h) continue;
    for (let a = 1; a < A.pts.length; a++) for (let b = 1; b < B.pts.length; b++) if (cross(A.pts[a - 1], A.pts[a], B.pts[b - 1], B.pts[b])) crossings++; }
  const eLabs = geo.texts.filter(t => t.kind === 'edge'), nLabs = geo.texts.filter(t => t.kind === 'node'); let clashes = 0; const clashList = [];
  eLabs.forEach((t, i) => { const a = area(t) || 1;
    const onNode = allBoxes.find(n => inter(t, n) > 0.10 * Math.min(a, area(n) || 1)), onLab = eLabs.find((o, j) => j !== i && inter(t, o) > 0.10 * Math.min(a, area(o) || 1));
    if (onNode || onLab) { clashes++; if (clashList.length < 12) clashList.push(`edge label ${JSON.stringify(t.text)} over ${onNode ? 'node ' + onNode.id : 'label ' + JSON.stringify(onLab.text)}`); } });
  for (const t of nLabs) { const c = [t.x + t.w / 2, t.y + t.h / 2], n = allBoxes.find(n => c[0] >= n.x && c[0] <= n.x + n.w && c[1] >= n.y && c[1] <= n.y + n.h);
    if (n && !inside(t, n, 2)) { clashes++; if (clashList.length < 12) clashList.push(`node label ${JSON.stringify(t.text)} sticks out of ${n.id}`); } }
  const labels = eLabs.length + nLabs.length;
  const all = [...allBoxes, ...geo.groups, ...geo.texts, ...edges.map(e => bboxOf(e.pts))]; let W = 0, H = 0;
  if (all.length) { const x0 = Math.min(...all.map(b => b.x)), y0 = Math.min(...all.map(b => b.y)); W = Math.max(...all.map(b => b.x + b.w)) - x0; H = Math.max(...all.map(b => b.y + b.h)) - y0; }
  const fit = Math.min(1, 1920 / (W || 1), 1080 / (H || 1)), fitFont = geo.fontPx ? geo.fontPx * fit : null;
  const ratios = edges.filter(e => e.from !== e.to).map(e => { const a = e.pts[0], z = e.pts[e.pts.length - 1]; return Math.max(1, pathLen(e.pts) / Math.max(1, Math.abs(a[0] - z[0]) + Math.abs(a[1] - z[1]))); });
  const detour = ratios.length ? ratios.reduce((s, x) => s + x, 0) / ratios.length : 1;
  const s = { ov: allBoxes.length ? Math.max(0, 1 - overlapPairs / allBoxes.length) : 0, th: edges.length ? Math.max(0, 1 - through / edges.length) : 1, cr: edges.length ? 1 / (1 + crossings / edges.length) : 1,
    lb: labels ? Math.max(0, 1 - clashes / labels) : 1, fit: fitFont == null ? 0 : clamp((fitFont - 6) / 6), dt: clamp(2 - detour) };
  const R = geo.nodes.length ? 100 * (0.20 * s.ov + 0.25 * s.th + 0.20 * s.cr + 0.15 * s.lb + 0.10 * s.fit + 0.10 * s.dt) : 0;

  // Not in the score (added after the dry run, see DEVIATIONS.md): boxes of unrelated groups that overlap, and nodes lying in a group they are not a member of.
  const parentOf = new Map(graph.groups.map(g => [g.id, g.parent])), anc = (a, b) => { for (let p = parentOf.get(a); p; p = parentOf.get(p)) if (p === b) return true; return false; };
  let groupOverlapPairs = 0, foreignInGroup = 0;
  for (let i = 0; i < geo.groups.length; i++) for (let j = i + 1; j < geo.groups.length; j++) { const a = geo.groups[i], b = geo.groups[j]; if (anc(a.id, b.id) || anc(b.id, a.id)) continue; if (inter(a, b) > 0.01 * Math.min(area(a), area(b))) groupOverlapPairs++; }
  const groupOfNode = new Map(graph.nodes.map(n => [n.id, n.group]));
  for (const n of geo.nodes) for (const g of geo.groups) { const own = groupOfNode.get(n.id); if (own === g.id || (own && anc(own, g.id))) continue; if (inter(n, g) > 0.5 * area(n)) foreignInGroup++; }

  return {
    F, R, unscored: { groupOverlapPairs, foreignInGroup },
    fidelity: { NR, ER, LR, GR, P, nodesDrawn: drawn.size, nodesSource: graph.nodes.length, edgesMatched: er, edgesSource: graph.edges.length, edgesDrawn: edges.length, mergedBidir: edges.filter(e => e.bidir).length,
      labelsMatched: lr, labelsSource: labelled, groupItems: gItems, groupOk: gr, phantomNodes, phantomEdges, detached, issues: [...nodeIssues, ...edgeIssues, ...groupIssues].slice(0, 40) },
    readability: { overlapPairs, through, crossings, clashes, labels, width: Math.round(W), height: Math.round(H), fontPx: geo.fontPx ?? null, fitScale: +fit.toFixed(3), fitFontPx: fitFont == null ? null : +fitFont.toFixed(2), detour: +detour.toFixed(3), sub: s,
      throughList, clashList },
  };
}

// Same picture? Share of nodes whose box differs by more than 0.5 px, and whether every edge path is the same.
export function sameGeometry(a, b) {
  const A = normalise(a), B = normalise(b), q = v => Math.round(v * 2) / 2, mb = new Map(B.nodes.map(n => [n.id, n]));
  let diff = 0; for (const n of A.nodes) { const m = mb.get(n.id); if (!m || q(n.x) !== q(m.x) || q(n.y) !== q(m.y) || q(n.w) !== q(m.w) || q(n.h) !== q(m.h)) diff++; }
  diff += Math.max(0, B.nodes.length - A.nodes.length);
  const sig = g => g.edges.map(e => `${e.from}>${e.to}:${e.pts.map(p => q(p[0]) + ',' + q(p[1])).join(' ')}`).sort().join('|');
  return { nodeShare: A.nodes.length ? diff / A.nodes.length : (B.nodes.length ? 1 : 0), edgesSame: sig(A) === sig(B) };
}

export function editStability(before, after) {
  const A = normalise(before), B = normalise(after), mb = new Map(B.nodes.map(n => [n.id, n])), common = A.nodes.filter(n => mb.has(n.id));
  if (common.length < 2) return { order: null, shift: null, common: common.length };
  const c = n => [n.x + n.w / 2, n.y + n.h / 2], med = xs => { const s = [...xs].sort((x, y) => x - y); return s[s.length >> 1]; };
  const tolW = 0.5 * med(common.map(n => n.w)), tolH = 0.5 * med(common.map(n => n.h)), rel = (d, tol) => Math.abs(d) < tol ? 0 : Math.sign(d);
  let same = 0, pairs = 0;
  for (let i = 0; i < common.length; i++) for (let j = i + 1; j < common.length; j++) { const a1 = c(common[i]), a2 = c(common[j]), b1 = c(mb.get(common[i].id)), b2 = c(mb.get(common[j].id)); pairs++;
    if (rel(a1[0] - a2[0], tolW) === rel(b1[0] - b2[0], tolW) && rel(a1[1] - a2[1], tolH) === rel(b1[1] - b2[1], tolH)) same++; }
  const dx = med(common.map(n => c(mb.get(n.id))[0] - c(n)[0])), dy = med(common.map(n => c(mb.get(n.id))[1] - c(n)[1]));
  const bb = bboxOf(A.nodes.flatMap(n => [[n.x, n.y], [n.x + n.w, n.y + n.h]])), diag = Math.hypot(bb.w, bb.h) || 1;
  const shift = common.reduce((s, n) => { const a = c(n), b = c(mb.get(n.id)); return s + Math.hypot(b[0] - a[0] - dx, b[1] - a[1] - dy); }, 0) / common.length / diag;
  const moved = common.filter(n => { const a = c(n), b = c(mb.get(n.id)); return Math.hypot(b[0] - a[0] - dx, b[1] - a[1] - dy) > med(common.map(n => n.h)); }).length / common.length;
  const order = same / pairs;
  return { order: +order.toFixed(4), shift: +shift.toFixed(4), moved: +moved.toFixed(3), common: common.length, score: +(100 * clamp((order - 0.5) / 0.5)).toFixed(1) };
}

export const timeScore = (seconds, nodes) => { const [good, bad] = nodes <= 16 ? [1, 10] : nodes <= 60 ? [2, 20] : [5, 60]; return { score: 100 * clamp((bad - seconds) / (bad - good)), good, bad }; };
export const taskScore = ({ F, R, T, S }) => 0.40 * F + 0.35 * R + 0.10 * T + 0.15 * S;
