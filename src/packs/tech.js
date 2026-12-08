import { registerDiagramType, idTable, kindWord } from '../core/registry.js';
import { usedIds, jsonText, labelOr, elName } from '../core/model.js';
import { esc, fit, textW } from '../core/text.js';
import { SHAPE, boxOut, portsOn, r2 } from '../draw/shapes.js';
import { layoutTyped } from '../typed/layout.js';

/* ---------- Protocol & Hardware Pack (umlimator/tech) ----------
   Five semantic diagram types:
   - tech.git-graph (Branches / Commits / Merges / Tags / Rebases)
   - tech.dependency (Module / Package Fan-in + Cycle Highlighter)
   - tech.packet (Bitfield / Bytefield Protocol Header)
   - tech.wavedrom (Clock / Signal HDL Timing Waveforms)
   - tech.wireviz (Cables / Connectors / Hardware Pinout)
   Zero literal colors; all styling uses --um-* CSS custom properties. */

const T_OBJ = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const T_ARR = x => (Array.isArray(x) ? x : []);
const T_HAS = x => x != null && String(x).trim() !== '';
const T_P = x => (T_OBJ(x && x.props) ? x.props : {});
const T_NUM = (x, d = 0) => (typeof x === 'number' && Number.isFinite(x) ? x : d);
const tName = elName;
const tPlural = (k, w) => `${k} ${k === 1 ? w : /(s|x|z|ch|sh)$/i.test(w) ? w + 'es' : /[^aeiou]y$/i.test(w) ? w.slice(0, -1) + 'ies' : w + 's'}`;
const tNKind = n => (n && n.type ? kindWord(n.type) : 'Element');
const tEKind = e => (e && e.type ? kindWord(e.type) : 'Line');
const tEAria = (e, sL, tL) => {
  const lbl = e && typeof e.label === 'string' && e.label.trim() ? ` ${e.label.trim()}` : '';
  return `${tEKind(e)}${lbl} from ${sL} to ${tL}`;
};

const TECH_TONES = ['var(--um-cyan)', 'var(--um-green)', 'var(--um-violet)', 'var(--um-amber)', 'var(--um-rose)', 'var(--um-orange)'];
const tTone = (t, i = 0) =>
  typeof t === 'string' && /^(cyan|green|violet|amber|rose|orange|slate|fuchsia|accent)$/.test(t)
    ? `var(--um-${t})`
    : TECH_TONES[((i % TECH_TONES.length) + TECH_TONES.length) % TECH_TONES.length];

const tLegend = (name, says, svg) =>
  `<span class="lgi" title="${esc(name + ' — ' + says)}"><svg class="lgs" viewBox="0 0 28 16" aria-hidden="true">${svg}</svg><b>${esc(name)}</b><span>${esc(says)}</span></span>`;

const tGrid = (model, view) => {
  const vg = T_OBJ(view) && Number.isInteger(view.grid) && view.grid > 0 ? view.grid : 0;
  const mg = T_OBJ(model) && Number.isInteger(model.grid) && model.grid > 0 ? model.grid : 0;
  return vg || mg || 0;
};
const tSnap = (v, g) => (g > 0 ? Math.round(v / g) * g : r2(v));
const tSnapBox = (b, g) => (!g ? b : { ...b, x: tSnap(b.x, g), y: tSnap(b.y, g), w: Math.max(g, tSnap(b.w, g)), h: Math.max(g, tSnap(b.h, g)) });
const tSnapGeo = (geo, g) => {
  if (!g) return geo;
  const nodes = geo.nodes.map(n => tSnapBox(n, g));
  const byId = idTable();
  nodes.forEach(n => { byId[n.id] = n; });
  const edges = geo.edges.map(e => ({
    ...e,
    s: byId[e.from] || e.s,
    t: byId[e.to] || e.t,
    pts: (e.pts || []).map(([px, py]) => [tSnap(px, g), tSnap(py, g)]),
    ...(e.lbl ? { lbl: tSnapBox(e.lbl, g) } : {}),
  }));
  const families = (geo.families || []).map(f => tSnapBox(f, g));
  const bounds = tSnapBox(geo.bounds, g);
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: tSnap(n.x + n.w / 2, g), y: tSnap(n.y + n.h / 2, g) }));
  return { ...geo, nodes, edges, families, byId, bounds, slots };
};

const tView = (model, view) =>
  (T_OBJ(view) ? view : T_ARR(model && model.views).find(v => T_OBJ(v) && v.id === view)) || null;

const tNewId = (model, base) => {
  const used = usedIds(model, new Set());
  let k = 1;
  while (used.has(`${base}-${k}`)) k++;
  return `${base}-${k}`;
};

function tIndex(model, view) {
  const N = new Map(), E = new Map(), path = new Map();
  T_ARR(model && model.nodes).forEach((n, i) => {
    if (T_OBJ(n) && typeof n.id === 'string' && !N.has(n.id)) { N.set(n.id, n); path.set(n.id, `nodes[${i}]`); }
  });
  T_ARR(view && view.nodes).forEach((n, j) => {
    if (T_OBJ(n) && typeof n.id === 'string' && !N.has(n.id)) { N.set(n.id, n); path.set(n.id, `view.nodes[${j}]`); }
  });
  T_ARR(model && model.edges).forEach((e, i) => {
    if (T_OBJ(e) && typeof e.id === 'string' && !E.has(e.id)) { E.set(e.id, e); path.set(e.id, `edges[${i}]`); }
  });
  const ids = view ? [...new Set(T_ARR(view.nodeIds).filter(id => N.has(id)))] : [...N.keys()];
  const on = new Set(ids);
  const list = view && Array.isArray(view.edges)
    ? [...new Set(view.edges.map(x => (typeof x === 'string' ? E.get(x) : x)))]
    : [...E.values()];
  const lines = list.filter(e => T_OBJ(e) && typeof e.id === 'string' && on.has(e.from) && on.has(e.to));
  return { N, E, path, ids, on, lines };
}

/* ---- Tech Shapes ---- */
const TECH_SHAPES = {
  'tech-commit': {
    size: n => ({ w: Math.max(92, Math.min(180, Math.ceil(textW(n.label, 11) + 34))), h: 32 }),
    out: boxOut(16),
    face: n => [n.y, n.y + n.h],
    inset: () => 0,
    draw(n) {
      const tone = n.tone || 'var(--um-cyan)';
      const bg = `color-mix(in srgb, ${tone} 13%, var(--um-panel))`;
      const cx = r2(n.x + 15), cy = r2(n.y + n.h / 2);
      const tag = n.tag ? `<rect x="${r2(n.x + 4)}" y="${r2(n.y - 16)}" width="${Math.max(40, Math.ceil(textW(n.tag, 9) + 12))}" height="14" rx="7" fill="var(--um-panel)" stroke="${tone}"/><text x="${r2(n.x + 10)}" y="${r2(n.y - 6)}" fill="${tone}" style="font:700 9px var(--um-mono, monospace)">${esc(n.tag)}</text>` : '';
      return `<g class="node tech-commit" data-id="${esc(n.id)}" data-shape="tech-commit" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `${tag}<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="16" class="n-mask"/><rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="16" class="n-body" fill="${bg}" stroke="${tone}"/>`
        + `<circle cx="${cx}" cy="${cy}" r="6" fill="${n.merge ? 'var(--um-panel)' : tone}" stroke="${tone}" stroke-width="2"/>`
        + `<text x="${r2(n.x + 28)}" y="${r2(cy + 4)}" class="n-label" fill="var(--um-text)" style="font:600 11px var(--um-mono, monospace)" data-o="${esc(n.id)}">${esc(fit(n.label, 11, n.w - 34))}</text></g>`;
    },
  },
  'tech-card': {
    size: n => ({
      w: Math.max(124, Math.min(230, Math.ceil(Math.max(textW(n.label, 12), textW(n.sub || '', 10)) + 24))),
      h: n.sub ? 52 : 38,
    }),
    out: boxOut(7),
    face: n => [n.y, n.y + n.h],
    inset: () => 0,
    draw(n) {
      const tone = n.tone || 'var(--um-cyan)';
      const bg = `color-mix(in srgb, ${tone} 10%, var(--um-panel))`;
      const cx = r2(n.x + n.w / 2);
      const sub = n.sub ? `<text x="${cx}" y="${r2(n.y + 39)}" text-anchor="middle" class="n-sub" fill="var(--um-muted)" style="font:500 10px var(--um-mono, monospace)">${esc(fit(n.sub, 10, n.w - 16))}</text>` : '';
      return `<g class="node tech-card" data-id="${esc(n.id)}" data-shape="tech-card" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="7" class="n-mask"/><rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="7" class="n-body" fill="${bg}" stroke="${tone}"/>`
        + `<text x="${cx}" y="${r2(n.y + (n.sub ? 22 : n.h / 2 + 4))}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:600 12px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 12, n.w - 16))}</text>${sub}</g>`;
    },
  },
  'tech-bit': {
    size: n => ({ w: Math.max(24, n.w || 64), h: Math.max(36, n.h || 44) }),
    out: boxOut(3),
    face: n => [n.y, n.y + n.h],
    inset: () => 0,
    draw(n) {
      const tone = n.tone || 'var(--um-cyan)';
      const bg = `color-mix(in srgb, ${tone} 12%, var(--um-panel))`;
      const cx = r2(n.x + n.w / 2);
      const bitSpan = n.bits != null ? `${n.bits}b` : '';
      return `<g class="node tech-bit" data-id="${esc(n.id)}" data-shape="tech-bit" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)} (${bitSpan})</title>`
        + `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="3" class="n-mask"/><rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="3" class="n-body" fill="${bg}" stroke="${tone}"/>`
        + `<text x="${cx}" y="${r2(n.y + 19)}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:600 11px var(--um-mono, monospace)" data-o="${esc(n.id)}">${esc(fit(n.label, 11, n.w - 8))}</text>`
        + `<text x="${cx}" y="${r2(n.y + 34)}" text-anchor="middle" class="n-sub" fill="var(--um-muted)" style="font:500 9.5px var(--um-mono, monospace)">${esc(bitSpan)}</text></g>`;
    },
  },
  'tech-connector': {
    size: n => {
      const pins = T_ARR(n.pins);
      const rows = Math.max(1, pins.length);
      const maxPin = pins.reduce((m, p) => Math.max(m, textW(String(p), 10)), 0);
      return {
        w: Math.max(136, Math.min(220, Math.ceil(Math.max(textW(n.label, 12), maxPin + 30) + 22))),
        h: 30 + rows * 16 + 8,
      };
    },
    out: boxOut(6),
    face: n => [n.y, n.y + n.h],
    inset: () => 0,
    draw(n) {
      const tone = n.tone || 'var(--um-cyan)';
      const bg = `color-mix(in srgb, ${tone} 10%, var(--um-panel))`;
      const pins = T_ARR(n.pins);
      const pinRows = pins.map((p, i) => {
        const py = r2(n.y + 30 + i * 16);
        return `<line x1="${n.x}" y1="${py}" x2="${n.x + n.w}" y2="${py}" stroke="var(--um-border)"/>`
          + `<text x="${r2(n.x + 10)}" y="${r2(py + 12)}" fill="var(--um-text)" style="font:500 10px var(--um-mono, monospace)">${esc(fit(String(p), 10, n.w - 20))}</text>`;
      }).join('');
      return `<g class="node tech-connector" data-id="${esc(n.id)}" data-shape="tech-connector" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="6" class="n-mask"/><rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="6" class="n-body" fill="${bg}" stroke="${tone}"/>`
        + `<text x="${r2(n.x + n.w / 2)}" y="${r2(n.y + 20)}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:700 12px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 12, n.w - 16))}</text>${pinRows}</g>`;
    },
  },
};
for (const [k, S] of Object.entries(TECH_SHAPES)) {
  S.ports = (n, side, c = 1) => portsOn(S, n, side, c);
  SHAPE[k] = S;
}

function makeTechEdits(defaultNodeType, defaultLineType) {
  return {
    add(model, view, entry, label) {
      const V = tView(model, view);
      if (!V || !T_OBJ(entry)) return null;
      const text = String(label ?? '').trim() || entry.label || 'Node';
      const type = entry.type || defaultNodeType;
      return [{ op: 'add', element: { id: tNewId(model, type.split('.').pop().toLowerCase()), type, label: text }, view: V.id }];
    },
    connect(model, view, from, to, _at, line) {
      const V = tView(model, view);
      if (!V) return null;
      const type = T_OBJ(line) && line.type ? line.type : defaultLineType;
      return [{ op: 'add', element: { id: tNewId(model, 'edge'), type, from, to }, view: V.id }];
    },
    remove(model, view, ids, fromModel) {
      const V = tView(model, view);
      if (!V || !T_ARR(ids).length || !fromModel) return null;
      return ids.map(id => ({ op: 'delete', id }));
    },
    rename(_model, _view, id, text) {
      const s = String(text ?? '').trim();
      if (!s) return { error: 'Label cannot be empty' };
      return [{ op: 'set', id, path: 'label', value: s }];
    },
    moveTo(model, view, id, at) {
      const V = tView(model, view);
      if (!V || !T_OBJ(at)) return null;
      const cur = (V.layout && Array.isArray(V.layout[id]) ? V.layout[id] : [0, 0]);
      const next = Array.isArray(at.by) ? [cur[0] + at.by[0], cur[1] + at.by[1]] : null;
      if (!next) return null;
      return [{ op: 'set', view: V.id, path: ['layout', id], value: next }];
    },
  };
}

/* ============================================================================
   1. tech.git-graph — Branches / Commits / Merges / Tags / Rebases
   ============================================================================ */
const GIT_RULES = {
  'git-cycle': 'git commit history must be a DAG without cycles',
  'git-merge': 'a merge commit should have at least 2 parent edges',
};

function gitLayout(model, view, { pos = {} } = {}) {
  const I = tIndex(model, view);
  const down = view.direction === 'down';
  const commits = I.ids.map(id => I.N.get(id)).filter(n => n.type !== 'uml.Comment');
  const branches = [];
  const laneOf = new Map();
  commits.forEach(c => {
    const br = String(T_P(c).branch || 'main');
    if (!laneOf.has(br)) { laneOf.set(br, branches.length); branches.push(br); }
  });
  const colPitch = 154, lanePitch = 72, padX = 110, padY = 56;
  const nodes = commits.map((c, idx) => {
    const p = T_P(c), br = String(p.branch || 'main'), lane = laneOf.get(br) || 0;
    const pin = Array.isArray(pos[c.id]) ? pos[c.id] : null;
    const col = pin ? pin[0] : idx;
    const row = pin ? pin[1] : lane;
    const tag = T_HAS(p.tag) ? String(p.tag) : T_ARR(p.tags).length ? String(p.tags[0]) : undefined;
    const d = {
      id: c.id,
      label: tName(c),
      type: c.type || 'tech.Commit',
      k: 'file',
      shape: 'tech-commit',
      tone: tTone(p.tone, lane),
      merge: p.type === 'merge',
      tag,
      col,
      row,
      aria: `${tNKind(c)} ${tName(c)} on ${br}${tag ? ` (${tag})` : ''}`,
    };
    const sz = SHAPE['tech-commit'].size(d);
    const x = down ? padX + row * 180 : padX + col * colPitch;
    const y = down ? padY + col * 64 : padY + row * lanePitch;
    return { ...d, ...sz, x: r2(x), y: r2(y) };
  });
  const byId = idTable();
  nodes.forEach(n => { byId[n.id] = n; });
  const rawEdges = I.lines.length
    ? I.lines
    : commits.slice(1).map((c, i) => ({ id: `git-${i}`, type: 'tech.Parent', from: commits[i].id, to: c.id }));
  const edges = rawEdges.filter(e => byId[e.from] && byId[e.to]).map(e => {
    const s = byId[e.from], t = byId[e.to];
    const rebase = e.type === 'tech.Rebase';
    const merge = e.type === 'tech.Merge';
    const pts = down
      ? [[r2(s.x + s.w / 2), r2(s.y + s.h)], [r2(s.x + s.w / 2), r2((s.y + s.h + t.y) / 2)], [r2(t.x + t.w / 2), r2((s.y + s.h + t.y) / 2)], [r2(t.x + t.w / 2), r2(t.y)]]
      : [[r2(s.x + s.w), r2(s.y + s.h / 2)], [r2((s.x + s.w + t.x) / 2), r2(s.y + s.h / 2)], [r2((s.x + s.w + t.x) / 2), r2(t.y + t.h / 2)], [r2(t.x), r2(t.y + t.h / 2)]];
    return {
      ...e,
      _id: e.id,
      s,
      t,
      p1: pts[0],
      p2: pts[pts.length - 1],
      fs: down ? 'B' : 'R',
      ts: down ? 'T' : 'L',
      pts,
      label: T_HAS(e.label) ? String(e.label).trim() : undefined,
      style: rebase ? 'dashed' : merge ? 'added' : e.style,
      end: { from: 'none', to: 'arrow', dashed: rebase },
      aria: tEAria(e, s.label, t.label),
    };
  });
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  nodes.forEach(n => { x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y); x1 = Math.max(x1, n.x + n.w); y1 = Math.max(y1, n.y + n.h); });
  const bounds = nodes.length ? { x: r2(x0 - 80), y: r2(y0 - 32), w: r2(x1 - x0 + 110), h: r2(y1 - y0 + 64) } : { x: 0, y: 0, w: 360, h: 200 };
  const geo = {
    nodes,
    edges,
    groups: [],
    families: [],
    byId,
    bounds,
    map: false,
    order: [...nodes.map(n => n.id), ...edges.map(e => e.id)],
    slots: nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) })),
    legend: [
      tLegend('Commit', 'branch commit node', '<circle cx="14" cy="8" r="5" fill="var(--um-cyan)"/>'),
      tLegend('Merge', 'branch merge edge', '<path d="M2 8H24M19 4L25 8L19 12" fill="none" stroke="var(--um-green)" stroke-width="1.5"/>'),
      tLegend('Rebase', 'rebased history', '<path d="M2 8H24M19 4L25 8L19 12" fill="none" stroke="var(--um-violet)" stroke-dasharray="3 2" stroke-width="1.5"/>'),
    ],
    git: { branches, down, padX, padY, lanePitch, minX: bounds.x + 12, maxX: bounds.x + bounds.w - 12 },
  };
  return tSnapGeo(geo, tGrid(model, view));
}

function gitDraw(g) {
  const gt = g.git;
  if (!gt) return { under: '', over: '' };
  const rails = gt.branches.map((br, i) => {
    const tone = tTone(null, i);
    if (gt.down) {
      const x = r2(gt.padX + i * 180 + 60);
      return `<line x1="${x}" y1="${gt.bounds.y + 10}" x2="${x}" y2="${gt.bounds.y + gt.bounds.h - 10}" stroke="${tone}" stroke-opacity="0.3" stroke-dasharray="4 4"/>`
        + `<text x="${x}" y="${gt.bounds.y + 20}" text-anchor="middle" fill="${tone}" style="font:700 10.5px var(--um-mono, monospace)">${esc(br)}</text>`;
    }
    const y = r2(gt.padY + i * gt.lanePitch + 16);
    return `<line x1="${gt.minX}" y1="${y}" x2="${gt.maxX}" y2="${y}" stroke="${tone}" stroke-opacity="0.3" stroke-dasharray="4 4"/>`
      + `<text x="${gt.minX}" y="${r2(y - 6)}" fill="${tone}" style="font:700 10.5px var(--um-mono, monospace)">${esc(br)}</text>`;
  }).join('');
  return { under: `<g class="git-lanes">${rails}</g>`, over: '' };
}

function gitValidate(model, view) {
  const out = [], I = tIndex(model, view);
  const adj = new Map(), inc = new Map();
  I.lines.forEach(e => {
    if (!adj.has(e.from)) adj.set(e.from, []);
    adj.get(e.from).push(e);
    inc.set(e.to, (inc.get(e.to) || 0) + 1);
  });
  I.ids.forEach(id => {
    const n = I.N.get(id);
    if (T_P(n).type === 'merge' && (inc.get(id) || 0) < 2) {
      out.push({ level: 'warning', rule: 'git-merge', path: I.path.get(id) || 'node', ids: [id], message: `git-merge: merge commit ${tName(n)} has fewer than 2 parent edges` });
    }
  });
  const st = new Map();
  for (const id of I.ids) {
    if (st.has(id)) continue;
    const stack = [[id, 0]];
    st.set(id, 1);
    while (stack.length) {
      const top = stack[stack.length - 1], list = adj.get(top[0]) || [];
      if (top[1] >= list.length) { st.set(top[0], 2); stack.pop(); continue; }
      const e = list[top[1]++];
      if (st.get(e.to) === 1) {
        out.push({ level: 'error', rule: 'git-cycle', path: I.path.get(e.id) || 'edge', ids: [e.id, top[0], e.to], message: `git-cycle: commit cycle detected at ${e.to}` });
      } else if (!st.has(e.to)) {
        st.set(e.to, 1);
        stack.push([e.to, 0]);
      }
    }
  }
  return out;
}

const TECH_GIT_GRAPH = registerDiagramType('tech.git-graph', {
  title: 'git commit graph',
  pack: 'tech',
  elements: [{ type: 'tech.Commit', label: 'Commit' }, { type: 'uml.Comment', label: 'Comment' }],
  lines: [
    { type: 'tech.Parent', label: 'Parent' },
    { type: 'tech.Merge', label: 'Merge' },
    { type: 'tech.Rebase', label: 'Rebase' },
    { type: 'uml.CommentLink', label: 'Comment link' },
  ],
  props: {
    'tech.Commit': [
      { key: 'branch', label: 'Branch', kind: 'text' },
      { key: 'tag', label: 'Tag', kind: 'text' },
      { key: 'type', label: 'Kind (normal/merge)', kind: 'text' },
    ],
  },
  layout: { run: gitLayout, rank: false },
  draw: gitDraw,
  validate: gitValidate,
  rules: GIT_RULES,
  describe: (model, viewId) => {
    const V = tView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = tIndex(model, V);
    return [`${labelOr(V.title, V.id)}: a git graph of ${tPlural(I.ids.length, 'commit')} and ${tPlural(I.lines.length, 'link')}.`,
      ...I.ids.map(id => `${tName(I.N.get(id))} (${tNKind(I.N.get(id)).toLowerCase()}, ${T_P(I.N.get(id)).branch || 'main'}).`)].join('\n');
  },
  rows: (model, view, id) => {
    const n = tIndex(model, tView(model, view)).N.get(id);
    if (!n) return [];
    const p = T_P(n);
    return [`Branch: ${p.branch || 'main'}`, p.tag ? `Tag: ${p.tag}` : ''].filter(Boolean);
  },
  text: () => '',
  edits: makeTechEdits('tech.Commit', 'tech.Parent'),
});

/* ============================================================================
   2. tech.dependency — Module / Package Fan-in + Cycle Highlighter
   ============================================================================ */
const DEP_RULES = {
  'dep-cycle': 'circular module dependency detected',
  'dep-hotspot': 'high fan-in module (>= 5 incoming dependencies)',
};

function findSccs(ids, edges) {
  const adj = new Map(ids.map(id => [id, []]));
  edges.forEach(e => { if (adj.has(e.from) && adj.has(e.to)) adj.get(e.from).push(e.to); });
  let idx = 0;
  const index = new Map(), low = new Map(), onStack = new Set(), stack = [], sccs = [];
  const strong = v => {
    index.set(v, idx); low.set(v, idx); idx++;
    stack.push(v); onStack.add(v);
    for (const w of adj.get(v) || []) {
      if (!index.has(w)) { strong(w); low.set(v, Math.min(low.get(v), low.get(w))); }
      else if (onStack.has(w)) low.set(v, Math.min(low.get(v), index.get(w)));
    }
    if (low.get(v) === index.get(v)) {
      const comp = [];
      for (;;) {
        const w = stack.pop();
        onStack.delete(w);
        comp.push(w);
        if (w === v) break;
      }
      if (comp.length > 1 || (comp.length === 1 && (adj.get(v) || []).includes(v))) sccs.push(comp);
    }
  };
  ids.forEach(id => { if (!index.has(id)) strong(id); });
  return sccs;
}

function depBoxes(model, view) {
  const I = tIndex(model, view);
  const pkgs = new Set(I.ids.filter(id => I.N.get(id).type === 'tech.Package'));
  const kids = new Map([...pkgs].map(p => [p, []]));
  I.ids.forEach(id => {
    const n = I.N.get(id);
    if (n.parent && pkgs.has(n.parent) && id !== n.parent) kids.get(n.parent).push(id);
  });
  return [...pkgs].filter(p => kids.get(p).length > 0).map(p => ({
    id: p, label: tName(I.N.get(p)), title: tName(I.N.get(p)),
    nodeIds: kids.get(p).filter(k => !pkgs.has(k) || kids.get(k).length === 0),
  }));
}

function depLayout({ model, view, pos, memo }) {
  const I = tIndex(model, view);
  const boxes = depBoxes(model, view);
  const boxIds = new Set(boxes.map(b => b.id));
  const P = id => (T_OBJ(pos) && Array.isArray(pos[id]) ? pos[id] : [0, 0]);
  const fanIn = new Map(), fanOut = new Map();
  I.lines.forEach(e => {
    fanOut.set(e.from, (fanOut.get(e.from) || 0) + 1);
    fanIn.set(e.to, (fanIn.get(e.to) || 0) + 1);
  });
  const sccs = findSccs(I.ids, I.lines);
  const cycNodes = new Set(sccs.flat());
  const cycEdges = new Set();
  sccs.forEach(c => {
    const set = new Set(c);
    I.lines.forEach(e => { if (set.has(e.from) && set.has(e.to)) cycEdges.add(e.id); });
  });
  const nodes = I.ids.filter(id => !boxIds.has(id)).map(id => {
    const n = I.N.get(id), fi = fanIn.get(id) || 0, fo = fanOut.get(id) || 0;
    const inCyc = cycNodes.has(id);
    const d = {
      id,
      label: tName(n),
      sub: `in:${fi} · out:${fo}${inCyc ? ' · CYCLE' : ''}`,
      type: n.type || 'tech.Module',
      kind: 'file',
      shape: 'tech-card',
      tone: inCyc ? 'var(--um-rose)' : fi >= 5 ? 'var(--um-amber)' : 'var(--um-cyan)',
      col: P(id)[0],
      row: P(id)[1],
      aria: `${tNKind(n)} ${tName(n)}, fan-in ${fi}, fan-out ${fo}${inCyc ? ', in dependency cycle' : ''}`,
    };
    return { ...d, ...SHAPE['tech-card'].size(d) };
  });
  const edges = I.lines.map(e => {
    const inCyc = cycEdges.has(e.id);
    return {
      id: e.id,
      _id: e.id,
      type: e.type || 'tech.Imports',
      from: e.from,
      to: e.to,
      label: T_HAS(e.label) ? String(e.label).trim() : inCyc ? 'cycle' : undefined,
      style: inCyc ? 'security' : e.style,
      end: { from: 'none', to: 'arrow', dashed: inCyc },
      aria: tEAria(e, tName(I.N.get(e.from) || { id: e.from }), tName(I.N.get(e.to) || { id: e.to })),
    };
  });
  const g = layoutTyped({
    nodes,
    edges,
    ...(boxes.length ? { containers: boxes } : {}),
    direction: view.direction === 'down' ? 'down' : 'right',
    gap: 48,
    rgap: 56,
    labelGaps: true,
    repair: false,
    reroute: false,
  }, memo);
  const out = {
    ...g,
    groups: [],
    order: [...nodes.map(n => n.id), ...edges.map(e => e.id)],
    slots: g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) })),
    legend: [
      tLegend('Module', 'fan-in / fan-out metrics', '<rect x="3" y="3" width="22" height="10" rx="2" fill="var(--um-cyan-f)" stroke="var(--um-cyan)"/>'),
      tLegend('Cycle edge', 'strongly connected cycle', '<path d="M2 8H24M19 4L25 8L19 12" fill="none" stroke="var(--um-rose)" stroke-dasharray="3 2" stroke-width="1.5"/>'),
    ],
  };
  return tSnapGeo(out, tGrid(model, view));
}

function depValidate(model, view) {
  const out = [], I = tIndex(model, view);
  const fanIn = new Map();
  I.lines.forEach(e => { fanIn.set(e.to, (fanIn.get(e.to) || 0) + 1); });
  fanIn.forEach((cnt, id) => {
    if (cnt >= 5) out.push({ level: 'warning', rule: 'dep-hotspot', path: I.path.get(id) || 'node', ids: [id], message: `dep-hotspot: ${tName(I.N.get(id))} has fan-in ${cnt}` });
  });
  findSccs(I.ids, I.lines).forEach(comp => {
    out.push({ level: 'error', rule: 'dep-cycle', path: 'edges', ids: comp, message: `dep-cycle: circular dependency among ${comp.map(id => tName(I.N.get(id))).join(' -> ')}` });
  });
  return out;
}

const TECH_DEPENDENCY = registerDiagramType('tech.dependency', {
  title: 'module dependency graph',
  pack: 'tech',
  elements: [{ type: 'tech.Module', label: 'Module' }, { type: 'tech.Package', label: 'Package' }, { type: 'uml.Comment', label: 'Comment' }],
  lines: [{ type: 'tech.Imports', label: 'Imports' }, { type: 'uml.CommentLink', label: 'Comment link' }],
  props: { 'tech.Module': [{ key: 'layer', label: 'Layer', kind: 'text' }] },
  boxes: depBoxes,
  layout: depLayout,
  validate: depValidate,
  rules: DEP_RULES,
  describe: (model, viewId) => {
    const V = tView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = tIndex(model, V);
    const sccs = findSccs(I.ids, I.lines);
    return [`${labelOr(V.title, V.id)}: a module dependency graph of ${tPlural(I.ids.length, 'module')} and ${tPlural(I.lines.length, 'dependency')}${sccs.length ? ` (${sccs.length} cycle${sccs.length > 1 ? 's' : ''})` : ''}.`,
      ...I.ids.map(id => `${tName(I.N.get(id))} (${tNKind(I.N.get(id)).toLowerCase()}).`)].join('\n');
  },
  rows: (model, view, id) => {
    const I = tIndex(model, tView(model, view));
    const fi = I.lines.filter(e => e.to === id).length;
    const fo = I.lines.filter(e => e.from === id).length;
    return [`Fan-in: ${fi}`, `Fan-out: ${fo}`];
  },
  text: () => '',
  edits: makeTechEdits('tech.Module', 'tech.Imports'),
});

/* ============================================================================
   3. tech.packet — Bitfield / Bytefield Protocol Header
   ============================================================================ */
const PACKET_RULES = {
  'packet-bits': 'each protocol field must specify a positive integer bit width',
  'packet-overlap': 'explicit bit offsets must not overlap another field',
};

function packetLayout(model, view, { pos = {} } = {}) {
  const I = tIndex(model, view);
  const down = view?.direction === 'down';
  const bitsPerRow = Math.max(8, T_NUM(view.bitsPerRow ?? T_P(view).bitsPerRow, 32));
  const bitW = 18, rowH = 52, colW = 132, padX = 64, padY = 46;
  let cursor = 0;
  const nodes = [];
  const placements = [];
  I.ids.forEach((id, idx) => {
    const n = I.N.get(id), p = T_P(n);
    const bits = Math.max(1, Math.round(T_NUM(p.bits, 8)));
    const startBit = p.offset != null && Number.isFinite(p.offset) ? Math.max(0, Math.round(p.offset)) : cursor;
    cursor = Math.max(cursor, startBit + bits);
    const row = Math.floor(startBit / bitsPerRow);
    const bitCol = startBit % bitsPerRow;
    const drawBits = Math.min(bits, bitsPerRow - bitCol);
    const autoX = down ? padX + row * colW : padX + bitCol * bitW;
    const autoY = down ? padY + bitCol * bitW : padY + row * rowH;
    const w = down ? 116 : drawBits * bitW;
    const h = down ? drawBits * bitW : 44;
    const pin = pos[id];
    const x = Array.isArray(pin) ? autoX + (pin[0] || 0) * 18 : pin && Number.isFinite(pin.x) ? pin.x : autoX;
    const y = Array.isArray(pin) ? autoY + (pin[1] || 0) * 16 : pin && Number.isFinite(pin.y) ? pin.y : autoY;
    const d = {
      id, label: tName(n), bits, offset: startBit, type: n.type || 'tech.Field', k: 'file', shape: 'tech-bit',
      tone: tTone(p.tone, idx), w: r2(w), h: r2(h), x: r2(x), y: r2(y), col: down ? row : bitCol, row: down ? bitCol : row,
      aria: `${tNKind(n)} ${tName(n)}, ${bits} bits at offset ${startBit}`,
    };
    nodes.push(d);
    placements.push({ row, startBit, bits });
  });
  const totalRows = Math.max(1, ...placements.map(pl => Math.floor(pl.startBit / bitsPerRow) + 1));
  const byId = idTable();
  nodes.forEach(n => { byId[n.id] = n; });
  const edges = I.lines.filter(e => byId[e.from] && byId[e.to]).map(e => {
    const s = byId[e.from], t = byId[e.to];
    const pts = [[r2(s.x + s.w / 2), r2(s.y + s.h / 2)], [r2(t.x + t.w / 2), r2(t.y + t.h / 2)]];
    return { ...e, _id: e.id, s, t, p1: pts[0], p2: pts[1], fs: 'R', ts: 'L', pts, label: T_HAS(e.label) ? String(e.label).trim() : undefined, end: { from: 'none', to: 'arrow' }, aria: tEAria(e, s.label, t.label) };
  });
  let x1 = down ? padX + totalRows * colW + 24 : padX + bitsPerRow * bitW + 24;
  let y1 = down ? padY + bitsPerRow * bitW + 24 : padY + totalRows * rowH + 24;
  nodes.forEach(n => { x1 = Math.max(x1, n.x + n.w + 24); y1 = Math.max(y1, n.y + n.h + 24); });
  const bounds = { x: 16, y: 16, w: r2(x1 - 16), h: r2(y1 - 16) };
  const geo = {
    nodes,
    edges,
    groups: [],
    families: [],
    byId,
    bounds,
    map: false,
    order: [...nodes.map(n => n.id), ...edges.map(e => e.id)],
    slots: nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) })),
    legend: [tLegend('Bitfield', 'protocol header field', '<rect x="3" y="3" width="22" height="10" rx="2" fill="var(--um-cyan-f)" stroke="var(--um-cyan)"/>')],
    packet: { bitsPerRow, bitW, rowH, colW, padX, padY, totalRows, down },
  };
  return tSnapGeo(geo, tGrid(model, view));
}

function packetDraw(g) {
  const pk = g.packet;
  if (!pk) return { under: '', over: '' };
  if (pk.down) {
    const ticks = Array.from({ length: pk.bitsPerRow }, (_, i) => {
      const y = r2(pk.padY + i * pk.bitW + pk.bitW / 2 + 3);
      return i % 4 === 0 || i === pk.bitsPerRow - 1
        ? `<text x="${pk.padX - 10}" y="${y}" text-anchor="end" fill="var(--um-muted)" style="font:600 9px var(--um-mono, monospace)">${i}</text>` : '';
    }).join('');
    const offsets = Array.from({ length: pk.totalRows }, (_, r) => {
      const x = r2(pk.padX + r * pk.colW + 58);
      const byteOff = `0x${((r * pk.bitsPerRow) >> 3).toString(16).padStart(2, '0')}`;
      return `<text x="${x}" y="${pk.padY - 12}" text-anchor="middle" fill="var(--um-muted)" style="font:600 10px var(--um-mono, monospace)">${byteOff}</text>`;
    }).join('');
    return { under: `<g class="packet-ruler">${ticks}${offsets}</g>`, over: '' };
  }
  const ticks = Array.from({ length: pk.bitsPerRow }, (_, i) => {
    const x = r2(pk.padX + i * pk.bitW + pk.bitW / 2);
    return i % 4 === 0 || i === pk.bitsPerRow - 1
      ? `<text x="${x}" y="${pk.padY - 10}" text-anchor="middle" fill="var(--um-muted)" style="font:600 9px var(--um-mono, monospace)">${i}</text>` : '';
  }).join('');
  const offsets = Array.from({ length: pk.totalRows }, (_, r) => {
    const y = r2(pk.padY + r * pk.rowH + 26);
    const byteOff = `0x${((r * pk.bitsPerRow) >> 3).toString(16).padStart(2, '0')}`;
    return `<text x="${pk.padX - 10}" y="${y}" text-anchor="end" fill="var(--um-muted)" style="font:600 10px var(--um-mono, monospace)">${byteOff}</text>`;
  }).join('');
  return { under: `<g class="packet-ruler">${ticks}${offsets}</g>`, over: '' };
}

function packetValidate(model, view) {
  const out = [], I = tIndex(model, view);
  const used = [];
  I.ids.forEach(id => {
    const n = I.N.get(id), p = T_P(n), at = I.path.get(id) || 'node';
    if (p.bits != null && (!Number.isInteger(p.bits) || p.bits <= 0)) {
      out.push({ level: 'error', rule: 'packet-bits', path: `${at}.props.bits`, ids: [id], message: `packet-bits: ${tName(n)} bits ${jsonText(p.bits)} must be a positive integer` });
    }
    if (typeof p.offset === 'number' && Number.isFinite(p.offset) && typeof p.bits === 'number' && p.bits > 0) {
      const a = p.offset, b = p.offset + p.bits;
      const hit = used.find(u => a < u.b && u.a < b);
      if (hit) out.push({ level: 'error', rule: 'packet-overlap', path: `${at}.props.offset`, ids: [id, hit.id], message: `packet-overlap: ${tName(n)} overlaps ${tName(I.N.get(hit.id))}` });
      used.push({ id, a, b });
    }
  });
  return out;
}

const TECH_PACKET = registerDiagramType('tech.packet', {
  title: 'packet bitfield header',
  pack: 'tech',
  elements: [{ type: 'tech.Field', label: 'Field' }, { type: 'uml.Comment', label: 'Comment' }],
  lines: [{ type: 'tech.FieldRef', label: 'Reference' }, { type: 'uml.CommentLink', label: 'Comment link' }],
  props: { 'tech.Field': [{ key: 'bits', label: 'Bits', kind: 'number' }, { key: 'offset', label: 'Bit offset', kind: 'number' }] },
  layout: { run: packetLayout, rank: false },
  draw: packetDraw,
  validate: packetValidate,
  rules: PACKET_RULES,
  describe: (model, viewId) => {
    const V = tView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = tIndex(model, V);
    return [`${labelOr(V.title, V.id)}: a protocol packet diagram of ${tPlural(I.ids.length, 'field')}.`,
      ...I.ids.map(id => `${tName(I.N.get(id))} (${tNKind(I.N.get(id)).toLowerCase()}, ${T_NUM(T_P(I.N.get(id)).bits, 8)} bits).`)].join('\n');
  },
  rows: (model, view, id) => {
    const n = tIndex(model, tView(model, view)).N.get(id);
    return n ? [`Bits: ${T_NUM(T_P(n).bits, 8)}`] : [];
  },
  text: () => '',
  edits: makeTechEdits('tech.Field', 'tech.FieldRef'),
});

/* ============================================================================
   4. tech.wavedrom — Clock / Signal HDL Timing Waveforms
   ============================================================================ */
const WAVE_RULES = {
  'wavedrom-wave': 'signal wave string must only contain valid waveform tokens (0,1,x,z,p,n,h,l,.,=)',
  'wavedrom-data': 'data array should supply labels for all = data segments',
};

function expandWave(w) {
  let prev = '0';
  const out = [];
  for (const ch of String(w || '')) {
    if (ch === '|') continue;
    const tok = ch === '.' ? prev : ch;
    out.push(tok);
    prev = tok;
  }
  return out;
}

function wavedromLayout(model, view, { pos = {} } = {}) {
  const I = tIndex(model, view);
  const down = view?.direction === 'down';
  const tickW = 44, laneH = down ? 64 : 48, labelW = 140, padX = 28, padY = 40;
  const sigs = I.ids.map(id => I.N.get(id)).filter(n => n.type !== 'uml.Comment');
  const maxTicks = Math.max(4, ...sigs.map(s => expandWave(T_P(s).wave || '01').length));
  const nodes = [];
  const waves = [];
  sigs.forEach((s, idx) => {
    const p = T_P(s), tokens = expandWave(p.wave || 'p..'), data = T_ARR(p.data);
    const autoY = padY + idx * laneH;
    const pin = pos[s.id];
    const x = Array.isArray(pin) ? padX + (pin[0] || 0) * 24 : pin && Number.isFinite(pin.x) ? pin.x : padX;
    const y = Array.isArray(pin) ? r2(autoY + 4 + (pin[1] || 0) * 16) : pin && Number.isFinite(pin.y) ? pin.y : r2(autoY + 4);
    const waveY = Array.isArray(pin) ? r2(autoY + (pin[1] || 0) * 16) : pin && Number.isFinite(pin.y) ? pin.y - 4 : autoY;
    const tone = tTone(p.tone, idx);
    nodes.push({
      id: s.id, label: tName(s), type: s.type || 'tech.Signal', k: 'file', shape: 'tech-card', tone,
      w: labelW - 12, h: 34, x: r2(x), y: r2(y), col: 0, row: idx,
      aria: `${tNKind(s)} ${tName(s)}${T_HAS(p.wave) ? `, wave ${p.wave}` : ''}`,
    });
    waves.push({ id: s.id, tokens, data, y: r2(waveY), tone, startX: r2(x + labelW) });
  });
  const byId = idTable();
  nodes.forEach(n => { byId[n.id] = n; });
  const edges = I.lines.filter(e => byId[e.from] && byId[e.to]).map(e => {
    const s = byId[e.from], t = byId[e.to], ep = T_P(e);
    const sw = waves.find(w => w.id === s.id), tw = waves.find(w => w.id === t.id);
    const x1 = r2((sw ? sw.startX : padX + labelW) + T_NUM(ep.fromTick, 1) * tickW);
    const x2 = r2((tw ? tw.startX : padX + labelW) + T_NUM(ep.toTick, 2) * tickW);
    const y1 = r2(s.y + s.h / 2), y2 = r2(t.y + t.h / 2);
    return {
      ...e,
      _id: e.id,
      s,
      t,
      p1: [x1, y1],
      p2: [x2, y2],
      fs: 'R',
      ts: 'L',
      pts: [[x1, y1], [x2, y2]],
      label: T_HAS(e.label) ? String(e.label).trim() : undefined,
      style: 'added',
      end: { from: 'none', to: 'arrow' },
      aria: tEAria(e, s.label, t.label),
    };
  });
  let maxX = padX + labelW + maxTicks * tickW + 24;
  let maxY = padY + Math.max(1, sigs.length) * laneH + 24;
  nodes.forEach(n => { maxX = Math.max(maxX, n.x + labelW + maxTicks * tickW + 24); maxY = Math.max(maxY, n.y + laneH + 20); });
  const bounds = { x: 16, y: 16, w: r2(maxX - 16), h: r2(maxY - 16) };
  const geo = {
    nodes,
    edges,
    groups: [],
    families: [],
    byId,
    bounds,
    map: false,
    order: [...nodes.map(n => n.id), ...edges.map(e => e.id)],
    slots: nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) })),
    legend: [
      tLegend('Clock / Digital', 'HDL timing waveform', '<path d="M2 12H8V4H14V12H20V4H26" fill="none" stroke="var(--um-cyan)" stroke-width="1.6"/>'),
      tLegend('Data bus', 'multi-bit value envelope', '<path d="M2 8L6 4H20L24 8L20 12H6Z" fill="var(--um-green-f)" stroke="var(--um-green)" stroke-width="1.4"/>'),
    ],
    wavedrom: { waves, tickW, laneH, padX, padY, labelW, maxTicks },
  };
  return tSnapGeo(geo, tGrid(model, view));
}

function wavedromDraw(g) {
  const wd = g.wavedrom;
  if (!wd) return { under: '', over: '' };
  const { waves, tickW, padY, labelW, padX, maxTicks, laneH } = wd;
  const gridX = Array.from({ length: maxTicks + 1 }, (_, i) => {
    const x = r2(padX + labelW + i * tickW);
    return `<line x1="${x}" y1="${padY - 12}" x2="${x}" y2="${padY + waves.length * laneH}" stroke="var(--um-border)" stroke-dasharray="3 3"/>`
      + (i < maxTicks ? `<text x="${r2(x + tickW / 2)}" y="${padY - 16}" text-anchor="middle" fill="var(--um-muted)" style="font:600 9.5px var(--um-mono, monospace)">t${i}</text>` : '');
  }).join('');
  const paths = waves.map(w => {
    const top = w.y + 8, bot = w.y + 34, mid = w.y + 21;
    let d = '', di = 0, labels = '';
    w.tokens.forEach((tok, i) => {
      const x0 = r2(w.startX + i * tickW), xm = r2(x0 + tickW / 2), x1 = r2(x0 + tickW);
      if (tok === 'p' || tok === 'P') {
        d += `M${x0} ${bot}V${top}H${xm}V${bot}H${x1}`;
      } else if (tok === 'n' || tok === 'N') {
        d += `M${x0} ${top}V${bot}H${xm}V${top}H${x1}`;
      } else if (tok === '1' || tok === 'h' || tok === 'H') {
        d += `${i ? `L${x0} ${top}` : `M${x0} ${top}`}H${x1}`;
      } else if (tok === '0' || tok === 'l' || tok === 'L') {
        d += `${i ? `L${x0} ${bot}` : `M${x0} ${bot}`}H${x1}`;
      } else if (tok === '=' || /^[2-9]$/.test(tok)) {
        const lbl = w.data[di] != null ? String(w.data[di]) : '';
        if (i === 0 || w.tokens[i - 1] !== tok) di++;
        d += `M${x0} ${mid}L${x0 + 6} ${top}H${x1 - 6}L${x1} ${mid}L${x1 - 6} ${bot}H${x0 + 6}Z`;
        if (lbl) labels += `<text x="${xm}" y="${mid + 4}" text-anchor="middle" fill="var(--um-text)" style="font:600 10px var(--um-mono, monospace)">${esc(fit(lbl, 10, tickW - 10))}</text>`;
      } else {
        d += `M${x0} ${mid}H${x1}`;
      }
    });
    return `<path d="${d}" fill="none" stroke="${w.tone}" stroke-width="1.8" stroke-linejoin="round"/>${labels}`;
  }).join('');
  return { under: `<g class="wavedrom">${gridX}${paths}</g>`, over: '' };
}

function wavedromValidate(model, view) {
  const out = [], I = tIndex(model, view);
  I.ids.forEach(id => {
    const n = I.N.get(id), p = T_P(n), at = I.path.get(id) || 'node';
    if (p.wave != null && !/^[01xXzZpPnNhHlL.=|2-9]+$/.test(String(p.wave))) {
      out.push({ level: 'error', rule: 'wavedrom-wave', path: `${at}.props.wave`, ids: [id], message: `wavedrom-wave: ${tName(n)} wave ${jsonText(p.wave)} has invalid characters` });
    }
    if (typeof p.wave === 'string') {
      const eq = (p.wave.match(/[=2-9]/g) || []).length;
      if (eq > 0 && T_ARR(p.data).length < eq) {
        out.push({ level: 'warning', rule: 'wavedrom-data', path: `${at}.props.data`, ids: [id], message: `wavedrom-data: ${tName(n)} has ${eq} data segments but ${T_ARR(p.data).length} data labels` });
      }
    }
  });
  return out;
}

const TECH_WAVEDROM = registerDiagramType('tech.wavedrom', {
  title: 'digital timing waveform',
  pack: 'tech',
  elements: [{ type: 'tech.Signal', label: 'Signal' }, { type: 'uml.Comment', label: 'Comment' }],
  lines: [{ type: 'tech.Trigger', label: 'Timing edge' }, { type: 'uml.CommentLink', label: 'Comment link' }],
  props: { 'tech.Signal': [{ key: 'wave', label: 'Wave', kind: 'text' }] },
  layout: { run: wavedromLayout, rank: false },
  draw: wavedromDraw,
  validate: wavedromValidate,
  rules: WAVE_RULES,
  describe: (model, viewId) => {
    const V = tView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = tIndex(model, V);
    return [`${labelOr(V.title, V.id)}: a timing waveform diagram of ${tPlural(I.ids.length, 'signal')}.`,
      ...I.ids.map(id => `${tName(I.N.get(id))} (${tNKind(I.N.get(id)).toLowerCase()})${T_HAS(T_P(I.N.get(id)).wave) ? `: ${T_P(I.N.get(id)).wave}` : ''}.`)].join('\n');
  },
  rows: (model, view, id) => {
    const n = tIndex(model, tView(model, view)).N.get(id);
    return n ? [`Wave: ${T_P(n).wave || ''}`] : [];
  },
  text: () => '',
  edits: makeTechEdits('tech.Signal', 'tech.Trigger'),
});

/* ============================================================================
   5. tech.wireviz — Cables / Connectors / Hardware Pinout
   ============================================================================ */
const WIREVIZ_RULES = {
  'wireviz-pin': 'wire endpoint pin must be within connector pin list',
  'wireviz-ends': 'wires must connect valid connectors or cables',
};

function wirevizLayout({ model, view, pos, memo }) {
  const I = tIndex(model, view);
  const P = id => (T_OBJ(pos) && Array.isArray(pos[id]) ? pos[id] : [0, 0]);
  const nodes = I.ids.map((id, i) => {
    const n = I.N.get(id), p = T_P(n), isCable = n.type === 'tech.Cable';
    const rawPins = T_ARR(p.pins).length ? p.pins : Array.from({ length: Math.max(1, T_NUM(p.pinCount ?? p.wireCount, 3)) }, (_, k) => `Pin ${k + 1}`);
    const d = isCable
      ? { id, label: tName(n), sub: `${rawPins.length}W${p.gauge ? ' · ' + p.gauge : ''}`, type: n.type || 'tech.Cable', kind: 'file', shape: 'tech-card', tone: 'var(--um-amber)', col: P(id)[0], row: P(id)[1], aria: `${tNKind(n)} ${tName(n)}` }
      : { id, label: tName(n), pins: rawPins.map(x => (T_OBJ(x) ? `${x.num ?? ''} ${x.label ?? ''}`.trim() : String(x))), type: n.type || 'tech.Connector', kind: 'file', shape: 'tech-connector', tone: tTone(p.tone, i), col: P(id)[0], row: P(id)[1], aria: `${tNKind(n)} ${tName(n)}, ${rawPins.length} pins` };
    return { ...d, ...SHAPE[d.shape].size(d) };
  });
  const edges = I.lines.map(e => {
    const ep = T_P(e);
    const lbl = [T_HAS(ep.fromPin) ? `p${ep.fromPin}` : '', T_HAS(e.label) ? String(e.label).trim() : '', T_HAS(ep.toPin) ? `p${ep.toPin}` : ''].filter(Boolean).join(' · ');
    return {
      id: e.id,
      _id: e.id,
      type: e.type || 'tech.Wire',
      from: e.from,
      to: e.to,
      label: lbl || undefined,
      end: { from: 'none', to: 'none', dashed: e.type === 'uml.CommentLink' },
      aria: tEAria({ ...e, label: lbl }, tName(I.N.get(e.from) || { id: e.from }), tName(I.N.get(e.to) || { id: e.to })),
    };
  });
  const g = layoutTyped({
    nodes,
    edges,
    direction: view.direction === 'down' ? 'down' : 'right',
    gap: 56,
    rgap: 48,
    labelGaps: true,
    repair: false,
    reroute: false,
  }, memo);
  return tSnapGeo({
    ...g,
    groups: [],
    order: [...nodes.map(n => n.id), ...edges.map(e => e.id)],
    slots: g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) })),
    legend: [
      tLegend('Connector', 'multi-pin hardware terminal', '<rect x="3" y="2" width="22" height="12" rx="2" fill="var(--um-cyan-f)" stroke="var(--um-cyan)"/><line x1="3" y1="8" x2="25" y2="8" stroke="var(--um-border)"/>'),
      tLegend('Cable', 'wire harness bundle', '<rect x="3" y="3" width="22" height="10" rx="2" fill="var(--um-amber-f)" stroke="var(--um-amber)"/>'),
    ],
  }, tGrid(model, view));
}

function wirevizValidate(model, view) {
  const out = [], I = tIndex(model, view);
  I.lines.forEach(e => {
    const ep = T_P(e), at = I.path.get(e.id) || 'edge';
    [['from', 'fromPin'], ['to', 'toPin']].forEach(([end, pk]) => {
      const n = I.N.get(e[end]);
      if (!n) return;
      const np = T_P(n), max = T_ARR(np.pins).length || T_NUM(np.pinCount, 0);
      if (max > 0 && typeof ep[pk] === 'number' && (ep[pk] < 1 || ep[pk] > max)) {
        out.push({ level: 'error', rule: 'wireviz-pin', path: `${at}.props.${pk}`, ids: [e.id, n.id], message: `wireviz-pin: pin ${ep[pk]} out of range 1..${max} on ${tName(n)}` });
      }
    });
  });
  return out;
}

const TECH_WIREVIZ = registerDiagramType('tech.wireviz', {
  title: 'wireviz harness & pinout',
  pack: 'tech',
  elements: [{ type: 'tech.Connector', label: 'Connector' }, { type: 'tech.Cable', label: 'Cable' }, { type: 'uml.Comment', label: 'Comment' }],
  lines: [{ type: 'tech.Wire', label: 'Wire' }, { type: 'uml.CommentLink', label: 'Comment link' }],
  props: {
    'tech.Connector': [{ key: 'pinCount', label: 'Pin count', kind: 'number' }, { key: 'gender', label: 'Gender', kind: 'text' }],
    'tech.Cable': [{ key: 'wireCount', label: 'Wire count', kind: 'number' }, { key: 'gauge', label: 'Gauge', kind: 'text' }],
  },
  layout: wirevizLayout,
  validate: wirevizValidate,
  rules: WIREVIZ_RULES,
  describe: (model, viewId) => {
    const V = tView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = tIndex(model, V);
    return [`${labelOr(V.title, V.id)}: a WireViz harness diagram of ${tPlural(I.ids.length, 'component')} and ${tPlural(I.lines.length, 'wire')}.`,
      ...I.ids.map(id => `${tName(I.N.get(id))} (${tNKind(I.N.get(id)).toLowerCase()}).`)].join('\n');
  },
  rows: (model, view, id) => {
    const n = tIndex(model, tView(model, view)).N.get(id);
    if (!n) return [];
    const p = T_P(n);
    return T_ARR(p.pins).length ? p.pins.map(String) : [p.pinCount ? `Pins: ${p.pinCount}` : ''];
  },
  text: () => '',
  edits: makeTechEdits('tech.Connector', 'tech.Wire'),
});

export { TECH_GIT_GRAPH, TECH_DEPENDENCY, TECH_PACKET, TECH_WAVEDROM, TECH_WIREVIZ };
