// umlimator adapter: the neutral graph as a one-view map model, drawn by the documented CLI (`umlimator.py render`).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
// The repository checkout this benchmark lives in (bench/competitive/adapters -> the root). UMLIMATOR_REPO: measure another checkout.
const REPO = process.env.UMLIMATOR_REPO || fileURLToPath(new URL('../../../', import.meta.url)).replace(/\/$/, '');

export const meta = {
  tool: 'umlimator',
  version: process.env.UMLIMATOR_VERSION || JSON.parse(readFileSync(`${REPO}/package.json`, 'utf8')).version, // UMLIMATOR_VERSION: the label of a checkout measured before its release is numbered
  role: 'direct',
  config: 'map model (no schemaVersion), every node kind "backend", containers for groups (nested by parent); CLI render --no-check; page set to 1:1 zoom before extraction',
  artifact: 'html',
};

export function toSource(g) {
  const model = {
    title: g.title,
    nodes: g.nodes.map(n => ({ id: n.id, label: n.label, kind: 'backend' })),
    edges: g.edges.map(e => ({ id: e.id, from: e.from, to: e.to, ...(e.label ? { label: e.label } : {}) })),
    views: [{
      id: 'overview', parent: null, title: g.title, nodeIds: g.nodes.map(n => n.id),
      ...(g.groups.length ? { containers: g.groups.map(c => ({ id: c.id, label: c.label, nodeIds: g.nodes.filter(n => n.group === c.id).map(n => n.id), ...(c.parent ? { parent: c.parent } : {}) })) } : {}),
    }],
  };
  return { ext: 'json', text: JSON.stringify(model, null, 1) };
}

export const cmd = (src, out) => [process.env.UMLIMATOR_PYTHON || 'python3', `${REPO}/umlimator.py`, 'render', src, '--out', out, '--no-check'];
export const cmdValidated = (src, out) => [process.env.UMLIMATOR_PYTHON || 'python3', `${REPO}/umlimator.py`, 'render', src, '--out', out];

const ROOT = `const root = (function find(r){ if (r.querySelector('svg.map-svg')) return r; for (const el of r.querySelectorAll('*')) if (el.shadowRoot) { const f = find(el.shadowRoot); if (f) return f; } return null; })(document);`;
export const ready = `() => { ${ROOT} return !!(root && root.querySelector('svg.map-svg g.node')); }`;

// ids: g.node[data-id], g.family[data-family], g.edge-g[data-from][data-to][data-i]; g.e-lab[data-i] is that line's label.
// Coordinates are the svg's user units, which are CSS px at 1:1 zoom.
export const extract = `async (graph) => {
  ${ROOT}
  const one = root.querySelector('.ctl button[data-z="one"]'); if (one) { one.click(); await new Promise(r => setTimeout(r, 400)); }
  const svg = root.querySelector('svg.map-svg'), inv = svg.getScreenCTM().inverse();
  const shown = el => { for (let e = el; e && e !== svg; e = e.parentNode) { const c = getComputedStyle(e); if (c.display === 'none' || c.visibility === 'hidden' || +c.opacity < 0.05) return false; } return true; };
  const box = el => { const b = el.getBBox(), m = inv.multiply(el.getScreenCTM()); const p = [[b.x, b.y], [b.x + b.width, b.y + b.height]].map(([x, y]) => new DOMPoint(x, y).matrixTransform(m)); return { x: Math.min(p[0].x, p[1].x), y: Math.min(p[0].y, p[1].y), w: Math.abs(p[1].x - p[0].x), h: Math.abs(p[1].y - p[0].y) }; };
  const txt = el => (el.textContent || '').replace(/\\s+/g, ' ').trim();
  const texts = [], hidden = [];
  const nodes = [...root.querySelectorAll('svg.map-svg g.node[data-id]')].filter(g => shown(g) || (hidden.push(g.dataset.id), false)).map(g => {
    const lab = g.querySelector('text.n-label');
    for (const t of g.querySelectorAll('text')) if (shown(t) && txt(t)) texts.push({ ...box(t), text: txt(t), kind: 'node' });
    return { id: g.dataset.id, ...box(g.querySelector('rect.n-body') || g), text: lab ? txt(lab) : '' };
  });
  const groups = [...root.querySelectorAll('svg.map-svg g.family[data-family]')].filter(shown).map(g => {
    const t = g.querySelector('text.family-title'); if (t && shown(t) && txt(t)) texts.push({ ...box(t), text: txt(t), kind: 'group' });
    return { id: g.dataset.family, ...box(g.querySelector('rect.family-box') || g), text: t ? txt(t) : '' };
  });
  const labOf = {}; for (const l of root.querySelectorAll('svg.map-svg g.e-lab[data-i]')) { if (!shown(l)) continue; const t = l.querySelector('text.e-label'), bg = l.querySelector('rect.e-lbg');
    if (t && txt(t)) { labOf[l.dataset.i] = txt(t); texts.push({ ...box(bg || t), text: txt(t), kind: 'edge' }); } }
  const edges = [...root.querySelectorAll('svg.map-svg g.edge-g[data-from]')].filter(shown).map(g => {
    const p = g.querySelector('path.edge'), m = inv.multiply(p.getScreenCTM()), L = p.getTotalLength(), n = Math.max(2, Math.ceil(L / 5)), pts = [];
    for (let i = 0; i <= n; i++) { const q = new DOMPoint(...(a => [a.x, a.y])(p.getPointAtLength(L * i / n))).matrixTransform(m); pts.push([q.x, q.y]); }
    return { from: g.dataset.from, to: g.dataset.to, label: labOf[g.dataset.i] ?? null, pts, bidir: !!(p.getAttribute('marker-start') && p.getAttribute('marker-end')) };
  });
  const fs = [...root.querySelectorAll('svg.map-svg text.n-label')].map(t => parseFloat(getComputedStyle(t).fontSize)).sort((a, b) => a - b);
  return { nodes, groups, edges, texts, hidden, fontPx: fs[fs.length >> 1] || null, size: { w: +svg.dataset.w, h: +svg.dataset.h } };
}`;
