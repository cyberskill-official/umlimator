// PlantUML adapter: the neutral graph as a component diagram (components, packages for groups), drawn by the official
// PlantUML container image (Java, with its bundled Graphviz for the layout). See plantuml.notes.md.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const IMAGE = 'plantuml/plantuml:1.2026.10@sha256:2cf2f097652701319e29b9e6a809e68d4ddb06fbeeb696705c097da8fa6d0507';
const WRAP = fileURLToPath(new URL('./docker-run.mjs', import.meta.url));

export const meta = {
  tool: 'plantuml',
  // `-version` prints `PlantUML version 1.2026.10 / a00edda ...` first
  version: spawnSync('docker', ['run', '--rm', IMAGE, '-version'], { encoding: 'utf8' }).stdout?.match(/PlantUML version (\S+)/)?.[1] ?? 'not installed (run setup.sh)',
  role: 'direct',
  config: 'official image plantuml/plantuml 1.2026.10 (Java 21, bundled Graphviz 14.0.1 for layout); component diagram: every node a `component`, groups as nested `package`, `left to right direction` from the hint; default skin; -tsvg -pipe; time includes container start',
  artifact: 'svg',
};

// Every character outside a small safe set is written as PlantUML's `<U+XXXX>` escape, so no label text can be read
// as creole markup (`**`, `__`, `--`, `~~`, `""`, `[[`, `<b>`), a quote or a `\n`. Characters above U+FFFF go as is.
const q = (s) => '"' + [...String(s)].map((c) => /[A-Za-z0-9 .,:;()=?!/@#%$+]/.test(c) || c.codePointAt(0) > 0xffff ? c
  : c.codePointAt(0) > 127 && !/\s/.test(c) ? c : `<U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}>`).join('') + '"';

export function toSource(graph) {
  const groups = graph.groups ?? [], nodes = graph.nodes ?? [], edges = graph.edges ?? [];
  const out = ['@startuml'];
  if (graph.direction !== 'TB') out.push('left to right direction');
  const emit = (parent, ind) => {
    for (const n of nodes) if ((n.group ?? null) === parent) out.push(`${ind}component ${q(n.label ?? n.id)} as ${n.id}`);
    for (const g of groups) if ((g.parent ?? null) === parent) {
      out.push(`${ind}package ${q(g.label ?? g.id)} as ${g.id} {`);
      emit(g.id, ind + '  ');
      out.push(`${ind}}`);
    }
  };
  emit(null, '');
  for (const e of edges) out.push(`${e.from} --> ${e.to}${e.label != null ? ` : ${q(e.label)}` : ''}`);
  out.push('@enduml');
  return { ext: 'puml', text: out.join('\n') + '\n' };
}

export function cmd(srcPath, outPath) { return ['node', WRAP, srcPath, outPath, IMAGE, '-tsvg', '-pipe']; }

export const ready = `() => document.readyState === 'complete' && document.documentElement.localName === 'svg' && !!document.querySelector('g.entity, g.cluster')`;

// Runs in the page. Id mapping, all from PlantUML's own attributes:
//   node   g.entity[data-qualified-name]  (dotted path through its packages; the neutral id is the last segment)
//   group  g.cluster[data-qualified-name]  edge  g.link[data-entity-1][data-entity-2] -> the id="entNNNN" of the two
//   entities, in source order (from, to). The SVG has absolute px width/height, so Chrome draws it at 1:1.
export const extract = String((graph) => {
  const root = document.documentElement, r2 = (v) => Math.round(v * 100) / 100;
  const box = (el) => {
    const b = el.getBBox(), m = el.getScreenCTM();
    const ps = [[b.x, b.y], [b.x + b.width, b.y + b.height]].map(([x, y]) => new DOMPoint(x, y).matrixTransform(m));
    return { x: r2(Math.min(ps[0].x, ps[1].x)), y: r2(Math.min(ps[0].y, ps[1].y)), w: r2(Math.abs(ps[1].x - ps[0].x)), h: r2(Math.abs(ps[1].y - ps[0].y)) };
  };
  const out = { size: null, nodes: [], groups: [], edges: [], texts: [], fontPx: null }, fonts = [];
  const last = (g) => (g.getAttribute('data-qualified-name') || '').split('.').pop();
  // One <text> per run of differently styled text; the runs of one label are joined with a space and whitespace collapsed.
  const label = (g, kind) => {
    const ts = [...g.querySelectorAll(':scope > text')];
    if (ts.length) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const t of ts) { const b = box(t); x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); if (kind === 'node') fonts.push(parseFloat(getComputedStyle(t).fontSize) * t.getScreenCTM().a); }
      out.texts.push({ x: r2(x0), y: r2(y0), w: r2(x1 - x0), h: r2(y1 - y0), text: ts.map((t) => t.textContent).join(' ').replace(/\s+/g, ' ').trim(), kind });
    }
    return ts.map((t) => t.textContent).join(' ').replace(/\s+/g, ' ').trim() || null;
  };
  const byEnt = {};
  for (const g of root.querySelectorAll('g.cluster[data-qualified-name]')) out.groups.push({ id: last(g), ...box(g.querySelector(':scope > path, :scope > rect') || g), text: label(g, 'group') });
  for (const g of root.querySelectorAll('g.entity[data-qualified-name]')) {
    byEnt[g.id] = last(g);
    out.nodes.push({ id: last(g), ...box(g.querySelector(':scope > rect, :scope > path, :scope > polygon, :scope > ellipse') || g), text: label(g, 'node') });
  }
  for (const g of root.querySelectorAll('g.link')) {
    const path = g.querySelector(':scope > path');
    if (!path) { label(g, 'edge'); continue; }
    const m = path.getScreenCTM(), len = path.getTotalLength(), n = Math.max(1, Math.ceil((len * m.a) / 5)), pts = [];
    for (let i = 0; i <= n; i++) { const p = path.getPointAtLength((len * i) / n).matrixTransform(m); pts.push([r2(p.x), r2(p.y)]); }
    out.edges.push({ from: byEnt[g.getAttribute('data-entity-1')] ?? null, to: byEnt[g.getAttribute('data-entity-2')] ?? null, label: label(g, 'edge'), pts });
  }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const grow = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
  for (const b of [...out.nodes, ...out.groups, ...out.texts]) { grow(b.x, b.y); grow(b.x + b.w, b.y + b.h); }
  for (const e of out.edges) for (const [x, y] of e.pts) grow(x, y);
  out.size = x1 >= x0 ? { w: r2(x1 - x0), h: r2(y1 - y0) } : { w: 0, h: 0 };
  fonts.sort((a, b) => a - b); out.fontPx = fonts.length ? r2(fonts[fonts.length >> 1]) : null;
  return out;
});
