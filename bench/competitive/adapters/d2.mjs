// D2 adapter (dagre, D2's default layout). See d2.notes.md. d2-elk.mjs reuses everything here with --layout elk.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const D2_BIN = fileURLToPath(new URL('../deps/d2/d2-v0.11.0/bin/d2', import.meta.url));

export const meta = {
  tool: 'd2',
  version: execFileSync(D2_BIN, ['--version'], { encoding: 'utf8' }).trim().replace(/^v/, ''),
  role: 'direct',
  config: 'official release binary, --layout dagre (the default engine), default theme, no sketch; direction from the hint',
  artifact: 'svg',
};

// D2 double-quoted string: backslash escapes; `$` escaped so `${x}` is never read as a substitution.
const q = (s) => '"' + String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\$/g, '\\$').replace(/\n/g, '\\n') + '"';

export function toSource(graph) {
  const groups = graph.groups ?? [], nodes = graph.nodes ?? [], edges = graph.edges ?? [];
  const parentOf = new Map(groups.map((g) => [g.id, g.parent ?? null]));
  const groupOf = new Map(nodes.map((n) => [n.id, n.group ?? null]));
  // Absolute D2 path of a group: its chain of parents; the neutral id is always the last segment.
  const gpath = (id) => { const p = []; for (let g = id; g != null; g = parentOf.get(g)) p.unshift(q(g)); return p; };
  // An id that is not a declared node (invalid dataset) is passed through as a bare root-level key.
  const npath = (id) => [...gpath(groupOf.get(id) ?? null), q(id)].join('.');

  const out = [`direction: ${graph.direction === 'TB' ? 'down' : 'right'}`];
  const emit = (parent, ind) => {
    for (const n of nodes) if ((n.group ?? null) === parent) out.push(`${ind}${q(n.id)}: ${q(n.label ?? n.id)}`);
    for (const g of groups) if ((g.parent ?? null) === parent) {
      out.push(`${ind}${q(g.id)}: ${q(g.label ?? g.id)} {`);
      emit(g.id, ind + '  ');
      out.push(`${ind}}`);
    }
  };
  emit(null, '');
  for (const e of edges) out.push(`${npath(e.from)} -> ${npath(e.to)}` + (e.label != null ? `: ${q(e.label)}` : ''));
  return { ext: 'd2', text: out.join('\n') + '\n' };
}

export function cmd(srcPath, outPath) { return [D2_BIN, '--layout', 'dagre', srcPath, outPath]; }

export const ready = `() => !!document.querySelector('svg.d2-svg')`;

// Runs in the page. D2 wraps every shape and connection in <g class="BASE64"> where BASE64 decodes to the object's
// absolute id, HTML-escaped: `g_edge.n_gw` for a shape, `(n_web -&gt; g_edge.n_gw)[0]` for a connection, and
// `g_edge.(n_gw -&gt; inner.n_x)[0]` for a connection whose two ends share a container. The neutral id is the last
// dotted segment. The root <svg> has a viewBox but no width/height, so Chrome fits it to the window: everything is
// mapped back through the root's inverse screen matrix, i.e. returned at natural size (1 viewBox unit = 1 px).
export const extract = String((graph) => {
  const root = document.documentElement;
  const inv = root.getScreenCTM().inverse();
  const r2 = (v) => Math.round(v * 100) / 100;
  const box = (el) => {
    const b = el.getBBox(), m = inv.multiply(el.getScreenCTM());
    const ps = [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]]
      .map(([x, y]) => new DOMPoint(x, y).matrixTransform(m));
    const xs = ps.map((p) => p.x), ys = ps.map((p) => p.y);
    const x = Math.min(...xs), y = Math.min(...ys);
    return { x: r2(x), y: r2(y), w: r2(Math.max(...xs) - x), h: r2(Math.max(...ys) - y) };
  };
  const textOf = (t) => {
    if (!t) return null;
    const spans = [...t.querySelectorAll('tspan')];
    return (spans.length ? spans.map((s) => s.textContent).join(' ') : t.textContent).replace(/\s+/g, ' ').trim();
  };
  const last = (path) => path.split('.').pop().replace(/^"|"$/g, '');
  const groupIds = new Set((graph.groups || []).map((g) => g.id));
  const out = { size: null, canvas: null, nodes: [], groups: [], edges: [], texts: [], fontPx: null };
  const fonts = [];
  for (const g of document.querySelectorAll('svg.d2-svg > g')) {
    let id;
    try { id = atob((g.getAttribute('class') || '').split(/\s+/)[0]); } catch { continue; }
    id = id.replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&');
    const text = g.querySelector(':scope > text') || (/\)\[\d+\]$/.test(id) ? g.querySelector('text') : null);
    const conn = /^(?:.*\.)?\((.*) (?:->|<-|--|<->) (.*)\)\[\d+\]$/.exec(id);
    if (conn) {
      const path = g.querySelector('path.connection');   // D2 wraps the path in <g mask> when the line crosses a container border
      if (!path) continue;
      const m = inv.multiply(path.getScreenCTM()), len = path.getTotalLength(), n = Math.max(1, Math.ceil(len / 6));
      const pts = [];
      for (let i = 0; i <= n; i++) {
        const p = path.getPointAtLength((len * i) / n).matrixTransform(m);
        pts.push([r2(p.x), r2(p.y)]);
      }
      out.edges.push({ from: last(conn[1]), to: last(conn[2]), label: textOf(text), pts });
      if (text) out.texts.push({ ...box(text), text: textOf(text), kind: 'edge' });
      continue;
    }
    const shape = g.querySelector(':scope > g.shape');
    if (!shape) continue;
    const isGroup = groupIds.has(last(id));
    (isGroup ? out.groups : out.nodes).push({ id: last(id), ...box(shape), text: textOf(text) });
    if (text) {
      out.texts.push({ ...box(text), text: textOf(text), kind: isGroup ? 'group' : 'node' });
      if (!isGroup) fonts.push(parseFloat(getComputedStyle(text).fontSize));
    }
  }
  // size = bounding box of the ink; canvas = the SVG's own natural size (D2 adds 100 px of padding per side).
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const grow = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
  for (const b of [...out.nodes, ...out.groups, ...out.texts]) { grow(b.x, b.y); grow(b.x + b.w, b.y + b.h); }
  for (const e of out.edges) for (const [x, y] of e.pts) grow(x, y);
  out.size = x1 >= x0 ? { w: r2(x1 - x0), h: r2(y1 - y0) } : { w: 0, h: 0 };
  const vb = root.viewBox.baseVal;
  out.canvas = { w: vb.width, h: vb.height };
  out.screenScale = Math.round(root.getScreenCTM().a * 1e4) / 1e4;   // Chrome's fit-to-window factor, for information
  fonts.sort((a, b) => a - b);
  out.fontPx = fonts.length ? fonts[fonts.length >> 1] : null;
  return out;
});
