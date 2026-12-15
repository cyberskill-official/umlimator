// Mermaid flowchart adapter (official CLI mmdc, every setting at its default). See mermaid.notes.md.
// mermaid-elk.mjs and mermaid-dagre.mjs reuse everything here and only add the documented `layout` frontmatter.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DEPS = fileURLToPath(new URL('../deps/mermaid/', import.meta.url));
const ver = (pkg) => JSON.parse(readFileSync(`${DEPS}node_modules/${pkg}/package.json`, 'utf8')).version;
export const VERSIONS = `mermaid ${ver('mermaid')} via @mermaid-js/mermaid-cli ${ver('@mermaid-js/mermaid-cli')}, puppeteer ${ver('puppeteer')} driving the system Chrome`;

export const meta = {
  tool: 'mermaid',
  version: ver('mermaid'),
  role: 'direct',
  config: `${VERSIONS}; flowchart, no config at all (in this version the default layout is ELK, bundled), default theme, fonts embedded (mmdc default), maxEdges 500 and maxTextSize 50000 left at default`,
  artifact: 'svg',
};

// Mermaid's documented escape for label text is the entity code `#NN;` inside a double-quoted string.
const q = (s) => '"' + String(s).replace(/[#"<>&\\`]/g, (c) => `#${c.charCodeAt(0)};`) + '"';

// layout: undefined (tool default) | 'elk' | 'dagre', selected the documented way (frontmatter config).
export function toSource(graph, layout) {
  const groups = graph.groups ?? [], nodes = graph.nodes ?? [], edges = graph.edges ?? [];
  const out = layout ? ['---', 'config:', `  layout: ${layout}`, '---'] : [];
  out.push(`flowchart ${graph.direction === 'TB' ? 'TB' : 'LR'}`);
  const emit = (parent, ind) => {
    for (const n of nodes) if ((n.group ?? null) === parent) out.push(`${ind}${n.id}[${q(n.label ?? n.id)}]`);
    for (const g of groups) if ((g.parent ?? null) === parent) {
      out.push(`${ind}subgraph ${g.id}[${q(g.label ?? g.id)}]`);
      emit(g.id, ind + '  ');
      out.push(`${ind}end`);
    }
  };
  emit(null, '  ');
  for (const e of edges) out.push(`  ${e.from} -->${e.label != null ? `|${q(e.label)}|` : ''} ${e.to}`);
  return { ext: 'mmd', text: out.join('\n') + '\n' };
}

export function cmd(srcPath, outPath) {
  return ['node', `${DEPS}node_modules/@mermaid-js/mermaid-cli/src/cli.js`, '-i', srcPath, '-o', outPath, '-p', `${DEPS}puppeteer.json`, '-q'];
}

// The artifact is a standalone .svg document; its webfont is embedded as a data: URL and loads after first layout.
export const ready = `() => {
  const r = document.documentElement;
  if (!r || r.localName !== 'svg' || document.readyState !== 'complete') return false;
  r.getBoundingClientRect();
  return document.fonts.status === 'loaded';
}`;

// Runs in the page. Id mapping, all from Mermaid's own attributes:
//   node   g.node    id = `<svgId>-flowchart-<nodeId>-<n>`
//   group  g.cluster id = `<svgId>-<subgraphId>`
//   edge   path[data-edge=true] data-id = `L_<from>_<to>_<n>`; split on the `_` that leaves two drawn node ids
//          (from/to null if no split or more than one split fits)
//   edge label  g.edgeLabel g.label[data-id] = the same data-id
// The root has width="100%" plus a viewBox and no height, so Chrome fits it to the window: everything is mapped back
// through the root's inverse screen matrix, i.e. returned at natural size (1 viewBox unit = 1 px = Mermaid's max-width).
export const extract = String((graph) => {
  const root = document.documentElement;
  const inv = root.getScreenCTM().inverse();
  const r2 = (v) => Math.round(v * 100) / 100;
  const sid = root.id;
  // Client rect (screen px) -> natural px. The root matrix is scale + translate only.
  const nat = (r) => ({ x: r2(r.left * inv.a + inv.e), y: r2(r.top * inv.d + inv.f), w: r2(r.width * inv.a), h: r2(r.height * inv.d) });
  const box = (el) => {
    const b = el.getBBox(), m = inv.multiply(el.getScreenCTM());
    const ps = [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]]
      .map(([x, y]) => new DOMPoint(x, y).matrixTransform(m));
    const xs = ps.map((p) => p.x), ys = ps.map((p) => p.y);
    const x = Math.min(...xs), y = Math.min(...ys);
    return { x: r2(x), y: r2(y), w: r2(Math.max(...xs) - x), h: r2(Math.max(...ys) - y) };
  };
  // Label text as drawn; line breaks (<br>, <p>, one tspan per row) count as a space.
  const textOf = (el) => {
    if (!el) return null;
    let s = '';
    const w = document.createTreeWalker(el, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      if (n.nodeType === 3) s += n.nodeValue;
      else if (/^(br|p)$/.test(n.localName) || n.classList.contains('text-outer-tspan')) s += ' ';
    }
    return s.replace(/\s+/g, ' ').trim() || null;
  };
  // Tight box of the drawn glyphs: HTML label (foreignObject) through a Range, SVG <text> through its bbox.
  const textBox = (el) => {
    const fo = el.querySelector('foreignObject');
    if (!fo) { const t = el.querySelector('text'); return t ? box(t) : null; }
    const rg = document.createRange();
    rg.selectNodeContents(fo);
    return nat(rg.getBoundingClientRect());
  };
  const out = { size: null, canvas: null, nodes: [], groups: [], edges: [], texts: [], fontPx: null };
  const fonts = [];
  const addText = (labelEl, kind) => {
    const text = textOf(labelEl);
    if (!text) return null;
    const b = textBox(labelEl);
    if (b) out.texts.push({ ...b, text, kind });
    return text;
  };

  for (const el of root.querySelectorAll('g.cluster')) {
    const shape = el.querySelector(':scope > rect, :scope > path, :scope > g:not(.cluster-label)') || el;
    const id = el.id.startsWith(sid + '-') ? el.id.slice(sid.length + 1) : el.id;
    out.groups.push({ id, ...box(shape), text: addText(el.querySelector('.cluster-label'), 'group') });
  }
  for (const el of root.querySelectorAll('g.node')) {
    const m = new RegExp('^' + sid + '-flowchart-(.*)-\\d+$').exec(el.id);
    const label = el.querySelector(':scope > .label, .label');
    const shape = [...el.children].find((c) => c !== label && c.localName !== 'title') || el;
    // dagre draws a subgraph with no members as a g.node whose id is the cluster form `<svgId>-<subgraphId>`.
    if (!m && el.id.startsWith(sid + '-')) {
      out.groups.push({ id: el.id.slice(sid.length + 1), ...box(shape), text: addText(label, 'group') });
      continue;
    }
    out.nodes.push({ id: m ? m[1] : el.id, ...box(shape), text: addText(label, 'node') });
    const f = label && label.querySelector('.nodeLabel, text');
    if (f) fonts.push(parseFloat(getComputedStyle(f).fontSize));
  }
  const ids = new Set(out.nodes.map((n) => n.id));
  const ends = (did) => {
    const m = /^L_(.+)_\d+$/.exec(did || '');
    const fits = [];
    if (m) for (let i = m[1].indexOf('_'); i >= 0; i = m[1].indexOf('_', i + 1)) {
      const a = m[1].slice(0, i), b = m[1].slice(i + 1);
      if (ids.has(a) && ids.has(b)) fits.push([a, b]);
    }
    return fits.length === 1 ? fits[0] : [null, null];
  };
  const labels = new Map([...root.querySelectorAll('g.edgeLabel g.label[data-id]')].map((l) => [l.getAttribute('data-id'), l]));
  for (const path of root.querySelectorAll('path[data-edge="true"]')) {
    const did = path.getAttribute('data-id');
    const [from, to] = ends(did);
    // ponytail: getPointAtLength is O(length) per call in Chrome; 500 edges over 7.4M px took 170 s. Walk segments if that ever matters.
    const m = inv.multiply(path.getScreenCTM()), len = path.getTotalLength(), n = Math.max(1, Math.ceil(len / 5));
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const p = path.getPointAtLength((len * i) / n).matrixTransform(m);
      pts.push([r2(p.x), r2(p.y)]);
    }
    out.edges.push({ from, to, label: labels.has(did) ? addText(labels.get(did), 'edge') : null, pts, toolId: did });
  }

  // size = bounding box of the ink; canvas = the SVG's own natural size (viewBox, includes Mermaid's padding).
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const grow = (x, y) => { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; };
  for (const b of [...out.nodes, ...out.groups, ...out.texts]) { grow(b.x, b.y); grow(b.x + b.w, b.y + b.h); }
  for (const e of out.edges) for (const [x, y] of e.pts) grow(x, y);
  out.size = x1 >= x0 ? { w: r2(x1 - x0), h: r2(y1 - y0) } : { w: 0, h: 0 };
  const vb = root.viewBox.baseVal;
  out.canvas = { w: vb.width, h: vb.height };
  fonts.sort((a, b) => a - b);
  out.fontPx = fonts.length ? fonts[fonts.length >> 1] : null;
  return out;
});
