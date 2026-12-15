// LikeC4 adapter: `likec4 build --output-single-file` (static HTML viewer), geometry read from the DOM.
// See likec4.notes.md. Layout engine underneath: Graphviz `dot` compiled to WASM (bundled, no system Graphviz).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));

export const meta = {
  tool: 'likec4',
  version: JSON.parse(readFileSync(here('../deps/likec4/node_modules/likec4/package.json'), 'utf8')).version,
  role: 'direct',
  config: 'likec4 build --output-single-file (bundled Graphviz WASM); one element kind; one view `index` = include * + every top-level group.**; autoLayout from the direction hint; default theme',
  artifact: 'html',
};

// LikeC4 string: single-quoted, backslash escapes.
const q = (s) => "'" + String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";

export function toSource(graph) {
  const groups = graph.groups ?? [], nodes = graph.nodes ?? [], edges = graph.edges ?? [];
  const parentOf = new Map(groups.map((g) => [g.id, g.parent ?? null]));
  const groupOf = new Map(nodes.map((n) => [n.id, n.group ?? null]));
  // Fully qualified name: chain of parent groups, neutral id last. An undeclared id is passed through bare.
  const fqn = (id) => { const p = [id]; for (let g = groupOf.get(id) ?? null; g != null; g = parentOf.get(g)) p.unshift(g); return p.join('.'); };

  const out = ['specification {', '  element node', '}', '', 'model {'];
  const emit = (parent, ind) => {
    for (const n of nodes) if ((n.group ?? null) === parent) out.push(`${ind}node ${n.id} ${q(n.label ?? n.id)}`);
    for (const g of groups) if ((g.parent ?? null) === parent) {
      out.push(`${ind}node ${g.id} ${q(g.label ?? g.id)} {`);
      emit(g.id, ind + '  ');
      out.push(`${ind}}`);
    }
  };
  emit(null, '  ');
  for (const e of edges) out.push(`  ${fqn(e.from)} -> ${fqn(e.to)}` + (e.label != null ? ` ${q(e.label)}` : ''));
  const tops = groups.filter((g) => (g.parent ?? null) === null).map((g) => `${g.id}.**`);
  out.push('}', '', 'views {', '  view index {', `    include ${['*', ...tops].join(', ')}`,
    `    autoLayout ${graph.direction === 'TB' ? 'TopBottom' : 'LeftRight'}`, '  }', '}');
  return { ext: 'c4', text: out.join('\n') + '\n' };
}

export function cmd(srcPath, outPath) { return ['node', here('./likec4-run.mjs'), srcPath, outPath]; }

// The built site opens on a project overview (a card with a small thumbnail of the view). The diagram itself is the
// route #/view/index/ : `ready` goes there (the one click a reader makes) and waits until React Flow has measured
// every node.
export const ready = String(() => {
  if (!location.hash.startsWith('#/view/index')) { location.hash = '#/view/index/'; return false; }
  if (!document.querySelector('.react-flow__viewport')) return false;
  const nodes = [...document.querySelectorAll('.react-flow__node')];
  if (nodes.some((n) => getComputedStyle(n).visibility !== 'visible' || !n.getBoundingClientRect().width)) return false;
  // Two identical viewport transforms 300 ms apart = the initial fit-to-window has settled (also true for an empty view).
  const t = getComputedStyle(document.querySelector('.react-flow__viewport')).transform, w = window, now = performance.now();
  if (w.__lk_t !== t) { w.__lk_t = t; w.__lk_at = now; return false; }
  return now - w.__lk_at >= 300;
});

// Runs in the page. LikeC4 draws with React Flow: every node is `.react-flow__node[data-id="<FQN>"]` (neutral id =
// last dotted segment), every edge is `g.react-flow__edge[data-id]` with its curve in `path.likec4-edge__path` and
// its label in `.likec4-edge-label[data-edge-id]`. The viewer starts fitted to the window; everything is mapped back
// through the inverse of the `.react-flow__viewport` transform, i.e. returned at natural (zoom 100%) size, and the
// on-screen zoom is reported as `screenScale`.
// Edge ends: the DOM carries no endpoint ids, only `aria-label="Relationship from <title> to <title>[. Label: ...]."`.
// from/to are resolved through that when the pair of titles is unambiguous among the drawn leaf nodes, else null.
export const extract = String((graph) => {
  const vp = document.querySelector('.react-flow__viewport');
  const m = new DOMMatrixReadOnly(getComputedStyle(vp).transform), s = m.a;
  const o = vp.parentElement.getBoundingClientRect();
  const r2 = (v) => Math.round(v * 100) / 100;
  const nat = (x, y) => [r2((x - o.left - m.e) / s), r2((y - o.top - m.f) / s)];
  const box = (r) => { const [x, y] = nat(r.left, r.top); return { x, y, w: r2(r.width / s), h: r2(r.height / s) }; };
  const tbox = (el) => { const r = document.createRange(); r.selectNodeContents(el); return box(r.getBoundingClientRect()); };
  const txt = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : null);
  const last = (id) => id.split('.').pop();
  const groupIds = new Set((graph.groups || []).map((g) => g.id));
  const out = { size: null, nodes: [], groups: [], edges: [], texts: [], fontPx: null, screenScale: Math.round(s * 1e4) / 1e4, hiddenEdgeLabels: 0,
    reducedGraphics: !!document.querySelector('[data-likec4-reduced-graphics="true"]') };
  const fonts = [];
  for (const n of document.querySelectorAll('.react-flow__node')) {
    const id = last(n.getAttribute('data-id')), isGroup = groupIds.has(id);
    const t = n.querySelector('.likec4-compound-title, .likec4-element-title');
    (isGroup ? out.groups : out.nodes).push({ id, ...box(n.getBoundingClientRect()), text: txt(t) });
    if (t) {
      out.texts.push({ ...tbox(t), text: txt(t), kind: isGroup ? 'group' : 'node' });
      if (!isGroup) fonts.push(parseFloat(getComputedStyle(t).fontSize));
    }
  }
  // "from <title> to <title>" -> the pair(s) of drawn leaf nodes with those titles
  const pairs = new Map();
  for (const a of out.nodes) for (const b of out.nodes) {
    const k = `Relationship from ${a.text} to ${b.text}`;
    pairs.set(k, pairs.has(k) ? null : [a.id, b.id]);
  }
  for (const g of document.querySelectorAll('g.react-flow__edge')) {
    const path = g.querySelector('path.likec4-edge__path');
    if (!path) continue;
    const id = g.getAttribute('data-id');
    const lab = [...document.querySelectorAll('.likec4-edge-label')].find((l) => l.getAttribute('data-edge-id') === id);
    const lt = lab && (lab.querySelector('.likec4-edge-label__text') || lab);
    // In LikeC4's "reduced graphics" mode (it switches itself on for large views) edge labels are display:none.
    const lbox = lt ? tbox(lt) : null, shown = !!lbox && lbox.w > 0 && lbox.h > 0;
    const label = shown ? txt(lt) || null : null;
    if (lt && !shown) out.hiddenEdgeLabels++;
    const aria = (g.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim();
    const ends = pairs.get(aria.replace(/\.$/, '')) || (aria.includes('. Label: ') && pairs.get(aria.slice(0, aria.lastIndexOf('. Label: ')))) || [null, null];
    const pm = path.getScreenCTM(), len = path.getTotalLength(), k = Math.max(1, Math.ceil(len / 6));
    const pts = [];
    for (let i = 0; i <= k; i++) { const p = path.getPointAtLength((len * i) / k).matrixTransform(pm); pts.push(nat(p.x, p.y)); }
    out.edges.push({ from: ends[0], to: ends[1], label, pts });
    if (label) out.texts.push({ ...lbox, text: label, kind: 'edge' });
  }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const grow = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
  for (const b of [...out.nodes, ...out.groups, ...out.texts]) { grow(b.x, b.y); grow(b.x + b.w, b.y + b.h); }
  for (const e of out.edges) for (const [x, y] of e.pts) grow(x, y);
  out.size = x1 >= x0 ? { w: r2(x1 - x0), h: r2(y1 - y0) } : { w: 0, h: 0 };
  fonts.sort((a, b) => a - b);
  out.fontPx = fonts.length ? fonts[fonts.length >> 1] : null;
  return out;
});
