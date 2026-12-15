// Graphviz adapter (dot layout, WASM build: there is no native Graphviz on the bench machine). See graphviz.notes.md.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Graphviz } from '../deps/graphviz/node_modules/@hpcc-js/wasm-graphviz/dist/index.js';

const PKG = '@hpcc-js/wasm-graphviz';
const pkgVersion = JSON.parse(readFileSync(new URL(`../deps/graphviz/node_modules/${PKG}/package.json`, import.meta.url), 'utf8')).version;

export const meta = {
  tool: 'graphviz',
  version: (await Graphviz.load()).version(),
  role: 'direct',
  config: `WASM build ${PKG} ${pkgVersion} (no native dot, no pango/cairo), layout dot, -Tsvg, rankdir from the hint, node [shape=box], groups as clusters, everything else default`,
  artifact: 'svg',
};

// DOT double-quoted string. `\\` keeps a backslash out of escString sequences (\n, \l, \N ...); `&amp;` because
// Graphviz decodes HTML entities in plain labels.
const q = (s) => '"' + String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/&/g, '&amp;').replace(/\n/g, '\\n') + '"';

export function toSource(graph) {
  const groups = graph.groups ?? [], nodes = graph.nodes ?? [], edges = graph.edges ?? [];
  const out = ['digraph {', `  rankdir=${graph.direction === 'TB' ? 'TB' : 'LR'};`, '  node [shape=box];'];
  const emit = (parent, ind) => {
    for (const n of nodes) if ((n.group ?? null) === parent) out.push(`${ind}"${n.id}" [label=${q(n.label ?? n.id)}];`);
    for (const g of groups) if ((g.parent ?? null) === parent) {
      out.push(`${ind}subgraph "cluster_${g.id}" {`, `${ind}  label=${q(g.label ?? g.id)};`);
      emit(g.id, ind + '  ');
      out.push(`${ind}}`);
    }
  };
  emit(null, '  ');
  for (const e of edges) out.push(`  "${e.from}" -> "${e.to}"${e.label != null ? ` [label=${q(e.label)}]` : ''};`);
  out.push('}');
  return { ext: 'dot', text: out.join('\n') + '\n' };
}

export function cmd(srcPath, outPath) {
  return ['node', fileURLToPath(new URL('./graphviz-run.mjs', import.meta.url)), srcPath, outPath];
}

export const ready = `() => document.readyState === 'complete' && document.documentElement.localName === 'svg' && !!document.querySelector('g.graph')`;

// Runs in the page. Id mapping, all from the <title> Graphviz writes into each group:
//   node  g.node > title = node id        group  g.cluster > title = `cluster_<group id>`
//   edge  g.edge > title = `<from>-><to>` (one g.edge per drawn edge, parallel edges included)
// The SVG has absolute width/height in pt, so Chrome draws it unfitted at 4/3 px per pt. Coordinates are page px as
// drawn (a 14 pt label is 18.67 px); nothing is rescaled.
export const extract = String((graph) => {
  const root = document.documentElement;
  const r2 = (v) => Math.round(v * 100) / 100;
  const box = (el) => {
    const b = el.getBBox(), m = el.getScreenCTM();
    const ps = [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]]
      .map(([x, y]) => new DOMPoint(x, y).matrixTransform(m));
    const xs = ps.map((p) => p.x), ys = ps.map((p) => p.y);
    const x = Math.min(...xs), y = Math.min(...ys);
    return { x: r2(x), y: r2(y), w: r2(Math.max(...xs) - x), h: r2(Math.max(...ys) - y) };
  };
  const out = { size: null, canvas: null, nodes: [], groups: [], edges: [], texts: [], fontPx: null };
  const fonts = [];
  // A label is one <text> per line; each is listed in `texts`, the lines joined by a space are the element's text.
  const label = (g, kind) => {
    const ts = [...g.querySelectorAll(':scope > text, :scope > g > a > text')];
    for (const t of ts) {
      out.texts.push({ ...box(t), text: t.textContent.replace(/\s+/g, ' ').trim(), kind });
      if (kind === 'node') fonts.push(parseFloat(getComputedStyle(t).fontSize) * t.getScreenCTM().a);
    }
    return ts.map((t) => t.textContent).join(' ').replace(/\s+/g, ' ').trim() || null;
  };
  const title = (g) => g.querySelector(':scope > title')?.textContent ?? '';
  const shape = (g) => g.querySelector(':scope > polygon, :scope > ellipse, :scope > path') || g;

  for (const g of root.querySelectorAll('g.cluster')) {
    out.groups.push({ id: title(g).replace(/^cluster_/, ''), ...box(shape(g)), text: label(g, 'group') });
  }
  for (const g of root.querySelectorAll('g.node')) {
    out.nodes.push({ id: title(g), ...box(shape(g)), text: label(g, 'node') });
  }
  for (const g of root.querySelectorAll('g.edge')) {
    const [from, to] = title(g).split('->');
    const path = g.querySelector(':scope > path');
    // When dot's router fails ("triangulation failed" on stderr) it can leave a g.edge with its label but no line:
    // the label is drawn ink (texts), the edge is not drawn.
    if (!path) { label(g, 'edge'); continue; }
    const pts = [];
    {
      const m = path.getScreenCTM(), len = path.getTotalLength(), n = Math.max(1, Math.ceil((len * m.a) / 5));   // <= 5 px on the page
      for (let i = 0; i <= n; i++) {
        const p = path.getPointAtLength((len * i) / n).matrixTransform(m);
        pts.push([r2(p.x), r2(p.y)]);
      }
      // The path stops at the base of the arrowhead, which is a separate <polygon> (10 pt = 13.3 px long). Carry
      // the line on, straight, to the arrowhead's tip (its vertex farthest from the path end): that is where the
      // drawn arrow touches the target. The polygon's outline itself is not sampled.
      const head = g.querySelector(':scope > polygon');
      if (head && pts.length) {
        const hm = head.getScreenCTM(), [ex, ey] = pts[pts.length - 1];
        let tip = null, far = 0;
        for (const q of head.points) {
          const p = new DOMPoint(q.x, q.y).matrixTransform(hm), d = Math.hypot(p.x - ex, p.y - ey);
          if (d > far) { far = d; tip = p; }
        }
        const k = Math.ceil(far / 5);
        for (let i = 1; i <= k; i++) pts.push([r2(ex + ((tip.x - ex) * i) / k), r2(ey + ((tip.y - ey) * i) / k)]);
      }
    }
    out.edges.push({ from: from ?? null, to: to ?? null, label: label(g, 'edge'), pts });
  }

  // size = bounding box of the ink; canvas = the SVG's own size on the page (includes Graphviz's 4 pt margin).
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const grow = (x, y) => { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; };
  for (const b of [...out.nodes, ...out.groups, ...out.texts]) { grow(b.x, b.y); grow(b.x + b.w, b.y + b.h); }
  for (const e of out.edges) for (const [x, y] of e.pts) grow(x, y);
  out.size = x1 >= x0 ? { w: r2(x1 - x0), h: r2(y1 - y0) } : { w: 0, h: 0 };
  const c = root.getBoundingClientRect();
  out.canvas = { w: r2(c.width), h: r2(c.height) };
  fonts.sort((a, b) => a - b);
  out.fontPx = fonts.length ? r2(fonts[fonts.length >> 1]) : null;
  return out;
});
