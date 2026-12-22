import { registerDiagramType, idTable, kindWord, countOf } from '../core/registry.js';
import { usedIds, jsonText, labelOr, elName } from '../core/model.js';
import { esc, fit, textW } from '../core/text.js';
import { SHAPE, boxOut, portsOn, r2 } from '../draw/shapes.js';
import { PRIMITIVES, drawPackGlyph, maxOf, placeEdgeLabel } from '../typed/draw.js';
import { layoutTyped } from '../typed/layout.js';

/* ---------- Org & Hierarchy Pack (umlimator/org) ----------
   Three semantic diagram types:
   - org.chart (Reporting + Escalation + Dotted-line Matrix)
   - org.tree (N-ary Balanced Tree)
   - org.nested (Concentric Scope / Containment)
   Zero literal colors; all styling uses --um-* CSS custom properties. */

const O_OBJ = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const O_ARR = x => (Array.isArray(x) ? x : []);
const O_HAS = x => x != null && String(x).trim() !== '';
const O_P = x => (O_OBJ(x && x.props) ? x.props : {});
const oName = elName;
const oPlural = (k, w) => countOf(k, w);
const oNKind = n => (n && typeof n.type === 'string' && n.type.includes('.') ? kindWord(n.type) : 'Element');
const oEKind = e => (e && typeof e.type === 'string' && e.type.includes('.') ? kindWord(e.type) : 'Line');
const ORG_P4_eAria = (e, untypedL, sL, tL) => {
  const k = e && typeof e.type === 'string' && e.type.includes('.') ? kindWord(e.type) : untypedL;
  const lbl = e && typeof e.label === 'string' && e.label.trim() ? ` ${e.label.trim()}` : '';
  return `${k}${lbl} from ${sL} to ${tL}`;
};
const oEAria = (e, sL, tL) => {
  const lbl = e && typeof e.label === 'string' && e.label.trim() ? ` ${e.label.trim()}` : '';
  return `${oEKind(e)}${lbl} from ${sL} to ${tL}`;
};

const ORG_TONES = ['var(--um-cyan)', 'var(--um-green)', 'var(--um-violet)', 'var(--um-amber)', 'var(--um-slate)'];
const oTone = (t, d = 0) =>
  typeof t === 'string' && /^(cyan|green|violet|amber|rose|orange|slate|fuchsia|accent)$/.test(t)
    ? `var(--um-${t})`
    : ORG_TONES[((d % ORG_TONES.length) + ORG_TONES.length) % ORG_TONES.length];

const oLegend = (name, says, svg) =>
  `<span class="lgi" title="${esc(name + ' — ' + says)}"><svg class="lgs" viewBox="0 0 28 16" aria-hidden="true">${svg}</svg><b>${esc(name)}</b><span>${esc(says)}</span></span>`;

const oGrid = (model, view) => {
  const vg = O_OBJ(view) && Number.isInteger(view.grid) && view.grid > 0 ? view.grid : 0;
  const mg = O_OBJ(model) && Number.isInteger(model.grid) && model.grid > 0 ? model.grid : 0;
  return vg || mg || 0;
};
const oSnap = (v, g) => (g > 0 ? Math.round(v / g) * g : r2(v));
const oSnapBox = (b, g) => (!g ? b : { ...b, x: oSnap(b.x, g), y: oSnap(b.y, g), w: Math.max(g, oSnap(b.w, g)), h: Math.max(g, oSnap(b.h, g)) });
const oSnapGeo = (geo, g) => {
  if (!g) return geo;
  const nodes = geo.nodes.map(n => oSnapBox(n, g));
  const byId = idTable();
  nodes.forEach(n => { byId[n.id] = n; });
  const edges = geo.edges.map(e => ({
    ...e,
    s: byId[e.from] || e.s,
    t: byId[e.to] || e.t,
    pts: (e.pts || []).map(([px, py]) => [oSnap(px, g), oSnap(py, g)]),
    ...(e.lbl ? { lbl: oSnapBox(e.lbl, g) } : {}),
  }));
  const families = (geo.families || []).map(f => oSnapBox(f, g));
  const bounds = oSnapBox(geo.bounds, g);
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: oSnap(n.x + n.w / 2, g), y: oSnap(n.y + n.h / 2, g) }));
  return { ...geo, nodes, edges, families, byId, bounds, slots };
};

const orgM_clamp01 = t => (t < 0 ? 0 : t > 1 ? 1 : t);
const orgM_sty = (el, k, v) => { if (el && 'style' in el) /** @type {any} */ (el).style[k] = v; };
const orgM_waapi = (el, frames, opts) => (el && typeof el.animate === 'function' ? el.animate(frames, opts) : null);
function orgM_enter(svg, opts, duration = 450) {
  if (!svg || (opts && (opts.still || opts.seekMode))) return [];
  const anims = [];
  svg.querySelectorAll('.family,.node').forEach((el, i) => {
    const a = orgM_waapi(el, [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration, delay: Math.min(i * 26, 360), easing: 'cubic-bezier(0.22,1,0.36,1)', fill: 'backwards' });
    if (a) anims.push(a);
  });
  return anims;
}
function orgM_depthScrub(svg, geo, t, byCol = false) {
  if (!svg) return;
  const u = orgM_clamp01(t), reset = u >= 0.999;
  const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
  const byId = new Map(nodes.map(n => [n.id, n]));
  const maxD = Math.max(1, maxOf(nodes.map(n => (byCol ? (n.col || 0) : (n.row || 0))), 1));
  svg.querySelectorAll('.family').forEach((el, i) => {
    const f = reset ? 1 : orgM_clamp01((u - i * 0.08) / 0.45);
    orgM_sty(el, 'opacity', String(r2(reset ? 1 : 0.28 + 0.72 * f)));
  });
  svg.querySelectorAll('.node[data-id]').forEach(el => {
    const n = byId.get(el.getAttribute('data-id'));
    const d = n ? (byCol ? (n.col || 0) : (n.row || 0)) / maxD : 0;
    const f = reset ? 1 : orgM_clamp01((u - d * 0.6) / 0.35);
    orgM_sty(el, 'opacity', String(r2(reset ? 1 : 0.22 + 0.78 * f)));
  });
  svg.querySelectorAll('.edge-g').forEach((el, i) => {
    const e = edges[i], s = e && byId.get(e.from);
    const d = s ? (byCol ? (s.col || 0) : (s.row || 0)) / maxD : (i / Math.max(1, edges.length));
    const f = reset ? 1 : orgM_clamp01((u - d * 0.6) / 0.35);
    orgM_sty(el, 'opacity', String(r2(reset ? 1 : 0.2 + 0.8 * f)));
  });
}
function orgM_focusInteract(svg, geo, targetId, active) {
  if (!svg) return;
  if (!active || !targetId) {
    svg.querySelectorAll('.node[data-id],.edge-g,.family').forEach(el => {
      el.classList.remove('um-wave');
      orgM_sty(el, 'opacity', '');
    });
    return;
  }
  const edges = (geo && geo.edges) || [], fams = (geo && geo.families) || [];
  const nbrs = new Set([targetId]);
  edges.forEach(e => { if (e.from === targetId) nbrs.add(e.to); if (e.to === targetId) nbrs.add(e.from); });
  fams.forEach(f => {
    if (f.id === targetId && Array.isArray(f.nodeIds)) f.nodeIds.forEach(id => nbrs.add(id));
    else if (Array.isArray(f.nodeIds) && f.nodeIds.includes(targetId)) nbrs.add(f.id);
  });
  svg.querySelectorAll('.node[data-id],.family[data-family]').forEach(el => {
    const id = el.getAttribute('data-id') || el.getAttribute('data-family');
    el.classList.toggle('um-wave', id === targetId);
    orgM_sty(el, 'opacity', nbrs.has(id) ? '1' : '0.32');
  });
  svg.querySelectorAll('.edge-g').forEach((el, i) => {
    const e = edges[i];
    orgM_sty(el, 'opacity', e && (e.from === targetId || e.to === targetId) ? '1' : '0.2');
  });
}

const oView = (model, view) =>
  (O_OBJ(view) ? view : O_ARR(model && model.views).find(v => O_OBJ(v) && v.id === view)) || null;

const oNewId = (model, base) => {
  const used = usedIds(model, new Set());
  let k = 1;
  while (used.has(`${base}-${k}`)) k++;
  return `${base}-${k}`;
};

function oIndex(model, view) {
  const N = new Map(), E = new Map(), path = new Map();
  O_ARR(model && model.nodes).forEach((n, i) => {
    if (O_OBJ(n) && typeof n.id === 'string' && !N.has(n.id)) { N.set(n.id, n); path.set(n.id, `nodes[${i}]`); }
  });
  O_ARR(view && view.nodes).forEach((n, j) => {
    if (O_OBJ(n) && typeof n.id === 'string' && !N.has(n.id)) { N.set(n.id, n); path.set(n.id, `view.nodes[${j}]`); }
  });
  O_ARR(model && model.edges).forEach((e, i) => {
    if (O_OBJ(e) && typeof e.id === 'string' && !E.has(e.id)) { E.set(e.id, e); path.set(e.id, `edges[${i}]`); }
  });
  const ids = view ? [...new Set(O_ARR(view.nodeIds).filter(id => N.has(id)))] : [...N.keys()];
  const on = new Set(ids);
  const list = view && Array.isArray(view.edges)
    ? [...new Set(view.edges.map(x => (typeof x === 'string' ? E.get(x) : x)))]
    : [...E.values()];
  const lines = list.filter(e => O_OBJ(e) && typeof e.id === 'string' && on.has(e.from) && on.has(e.to));
  return { N, E, path, ids, on, lines };
}

const ORG_DEPT_TONES = ['var(--um-k-public)', 'var(--um-k-lane)', 'var(--um-k-ext)', 'var(--um-k-verb)', 'var(--um-k-board)', 'var(--um-k-script)'];
const oDeptStripe = (dept, fallback, i = 0) => {
  if (typeof dept === 'string' && dept.trim()) {
    let h = 0;
    for (let k = 0; k < dept.length; k++) h = (h * 31 + dept.charCodeAt(k)) | 0;
    return ORG_DEPT_TONES[Math.abs(h) % ORG_DEPT_TONES.length];
  }
  return fallback || ORG_DEPT_TONES[((i % ORG_DEPT_TONES.length) + ORG_DEPT_TONES.length) % ORG_DEPT_TONES.length];
};
const oInitials = name => {
  const parts = String(name || '?').trim().split(/[\s._-]+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

const ORG_CHAMFER = PRIMITIVES.chamferRect({ ch: 8, corners: ['tr', 'bl'] });
const ORG_STADIUM = PRIMITIVES.stadium();
const ORG_ASST = 34; // the room an assistant's ASST tag takes on the row of the name: 30 px and a 4 px gap

/* ---- Org Shapes ---- */
const ORG_SHAPES = {
  'org-card': {
    size: n => {
      const hasAv = n.type === 'org.Person' || n.type === 'org.Role';
      const extra = hasAv ? 52 : 28;
      // an assistant's ASST tag is in the top right corner, on the row of the name: the card is wide enough for both (the
      // name was cut to make room for the tag, and the title with it though the tag is not on its row)
      return {
        w: Math.max(144, Math.min(244, Math.ceil(Math.max(textW(n.label, 12.5) + (n.assistant ? ORG_ASST : 0), textW(n.role || '', 10.5)) + extra))),
        h: n.role ? 56 : 44,
      };
    },
    out: (n, d = 0) => {
      if (n.treeKind === 'branch') return ORG_CHAMFER.out(n, d);
      if (n.nestedRx != null) return boxOut(Math.max(6, n.nestedRx))(n, d);
      return boxOut(n.treeKind === 'root' ? 12 : 8)(n, d);
    },
    face: n => [n.y, n.y + n.h],
    inset: (n, side, t) => {
      if (n.treeKind === 'branch') return ORG_CHAMFER.inset(n, side, t);
      return 0;
    },
    draw(n) {
      const tone = n.tone || 'var(--um-cyan)';
      const stripe = n.stripe || tone;
      const bg = `color-mix(in srgb, ${tone} 11%, var(--um-panel))`;
      if (n.treeKind === 'leaf') {
        const dotX = r2(n.x + 12), cy = r2(n.y + n.h / 2);
        return `<g class="node org-card org-leaf" data-id="${esc(n.id)}" data-shape="org-card" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
          + `<circle cx="${dotX}" cy="${cy}" r="5.5" class="n-mask"/><circle cx="${dotX}" cy="${cy}" r="5.5" class="n-body" fill="${bg}" stroke="${tone}"/>`
          + `<path d="M${r2(n.x + 22)} ${r2(n.y + n.h - 4)}H${r2(n.x + n.w - 6)}" class="n-det n-accent" stroke="${tone}" stroke-width="1.5"/>`
          + `<text x="${r2(n.x + 24)}" y="${r2(cy + 4)}" class="n-label" fill="var(--um-text)" style="font:600 12px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 12, n.w - 30))}</text>`
          + (n.role ? `<text x="${r2(n.x + 24)}" y="${r2(cy + 16)}" class="n-sub" fill="var(--um-muted)" style="font:500 9.5px var(--um-sans, sans-serif)">${esc(fit(n.role, 9.5, n.w - 30))}</text>` : '')
          + `</g>`;
      }
      if (n.treeKind === 'branch') {
        const dOut = ORG_CHAMFER.out(n, 0);
        const cx = r2(n.x + n.w / 2);
        const role = n.role ? `<text x="${cx}" y="${r2(n.y + 42)}" text-anchor="middle" class="n-sub" fill="var(--um-muted)" style="font:500 10px var(--um-sans, sans-serif)">${esc(fit(n.role, 10, n.w - 20))}</text>` : '';
        return `<g class="node org-card org-branch" data-id="${esc(n.id)}" data-shape="org-card" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
          + `<path d="${dOut}" class="n-mask"/><path d="${dOut}" class="n-body" fill="${bg}" stroke="${tone}"/>`
          + `<path d="M${r2(n.x + 6)} ${r2(n.y + 2)}H${r2(n.x + n.w - 10)}" class="n-det n-accent" stroke="${tone}" stroke-width="2.2"/>`
          + `<text x="${cx}" y="${r2(n.y + (n.role ? 23 : n.h / 2 + 4))}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:600 12.5px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 12.5, n.w - 20))}</text>${role}</g>`;
      }
      if (n.nestedRx != null) {
        const rx = Math.max(6, n.nestedRx);
        const pOut = ORG_STADIUM.out({ x: n.x, y: n.y, w: n.w, h: n.h });
        const usePill = rx >= n.h / 2;
        const body = usePill
          ? `<path d="${pOut}" class="n-mask"/><path d="${pOut}" class="n-body" fill="${bg}" stroke="${tone}"/>`
          : `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="${rx}" class="n-mask"/><rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="${rx}" class="n-body" fill="${bg}" stroke="${tone}"/>`;
        return `<g class="node org-card org-nested-leaf" data-id="${esc(n.id)}" data-shape="org-card" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
          + body
          + `<circle cx="${r2(n.x + 14)}" cy="${r2(n.y + n.h / 2)}" r="4" class="n-accent" fill="${tone}" stroke="none"/>`
          + `<text x="${r2(n.x + 25)}" y="${r2(n.y + n.h / 2 + 4)}" class="n-label" fill="var(--um-text)" style="font:600 12px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 12, n.w - 34))}</text></g>`;
      }
      const rx = n.treeKind === 'root' ? 12 : 8;
      const isPerson = n.type === 'org.Person';
      const isRole = n.type === 'org.Role';
      const hasBadge = isPerson || isRole;
      const tx = hasBadge ? r2(n.x + 42) : r2(n.x + n.w / 2);
      const anchor = hasBadge ? 'start' : 'middle';
      const roleTw = hasBadge ? n.w - 50 : n.w - 18, maxTw = roleTw - (n.assistant ? ORG_ASST : 0);
      const badge = isPerson
        ? `<circle cx="${r2(n.x + 23)}" cy="${r2(n.y + n.h / 2)}" r="12" fill="color-mix(in srgb, ${stripe} 20%, var(--um-panel))" stroke="${stripe}" stroke-width="1.4"/><text x="${r2(n.x + 23)}" y="${r2(n.y + n.h / 2 + 3.5)}" text-anchor="middle" fill="${stripe}" style="font:700 9.5px var(--um-mono, monospace)">${esc(oInitials(n.label))}</text>`
        : isRole
          ? `<rect x="${r2(n.x + 11)}" y="${r2(n.y + n.h / 2 - 11)}" width="22" height="22" rx="6" fill="color-mix(in srgb, ${stripe} 18%, var(--um-panel))" stroke="${stripe}" stroke-width="1.2"/>${drawPackGlyph('stakeholder', n.x + 14, n.y + n.h / 2 - 8, 16, { color: stripe })}`
          : '';
      const stripeEl = `<rect x="${r2(n.x + 1.5)}" y="${r2(n.y + 6)}" width="3.5" height="${r2(Math.max(8, n.h - 12))}" rx="1.75" class="n-accent" fill="${stripe}" stroke="none"/>`;
      const asstTag = n.assistant ? `<rect x="${r2(n.x + n.w - 36)}" y="${r2(n.y + 4)}" width="30" height="13" rx="6.5" fill="color-mix(in srgb, var(--um-amber) 14%, var(--um-panel))" stroke="var(--um-amber)"/><text x="${r2(n.x + n.w - 21)}" y="${r2(n.y + 13)}" text-anchor="middle" fill="var(--um-amber)" style="font:700 7.5px var(--um-mono, monospace)">ASST</text>` : '';
      const role = n.role ? `<text x="${tx}" y="${r2(n.y + 41)}" text-anchor="${anchor}" class="n-sub" fill="var(--um-muted)" style="font:500 10.5px var(--um-sans, sans-serif)">${esc(fit(n.role, 10.5, roleTw))}</text>` : '';
      return `<g class="node org-card" data-id="${esc(n.id)}" data-shape="org-card" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="${rx}" class="n-mask"/><rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="${rx}" class="n-body" fill="${bg}" stroke="${tone}"${n.treeKind === 'root' ? ' stroke-width="2"' : ''}/>`
        + stripeEl + badge + asstTag
        + `<text x="${tx}" y="${r2(n.y + (n.role ? 23 : n.h / 2 + 4))}" text-anchor="${anchor}" class="n-label" fill="var(--um-text)" style="font:600 12.5px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 12.5, maxTw))}</text>${role}</g>`;
    },
  },
  'org-scope': {
    frame: f => {
      const tone = f.tone || 'var(--um-cyan)';
      const d = f.depth || 0;
      const rx = Math.max(6, 16 - 2 * d);
      const bg = `color-mix(in srgb, ${tone} ${Math.min(20, 6 + d * 4)}%, var(--um-panel))`;
      const crumb = f.breadcrumb || f.title || f.label || f.id;
      return `<rect class="family-box" x="${f.x}" y="${f.y}" width="${f.w}" height="${f.h}" rx="${rx}" fill="${bg}" stroke="${tone}" stroke-width="1.6"/>`
        + `<rect x="${r2(f.x + 8)}" y="${r2(f.y + 6)}" width="4" height="14" rx="2" class="n-accent" fill="${tone}" stroke="none"/>`
        + `<text class="family-title" x="${r2(f.x + 18)}" y="${r2(f.y + 17)}" fill="${tone}" style="font:700 10.5px var(--um-sans, sans-serif)" data-t="ft" data-o="${esc(f.id)}">${esc(fit(crumb, 10.5, Math.max(16, f.w - 30)))}</text>`;
    },
  },
};
ORG_SHAPES['org-card'].ports = (n, side, c = 1) => portsOn(ORG_SHAPES['org-card'], n, side, c);
SHAPE['org-card'] = ORG_SHAPES['org-card'];
SHAPE['org-scope'] = ORG_SHAPES['org-scope'];

function makeOrgEdits(defaultNodeType, defaultLineType) {
  return {
    add(model, view, entry, label, at) {
      const V = oView(model, view);
      if (!V || !O_OBJ(entry)) return null;
      const text = String(label ?? '').trim() || entry.label || 'Member';
      const type = entry.type || defaultNodeType;
      const sel = O_ARR(at && at.sel).find(id => id != null);
      return [{ op: 'add', element: { id: oNewId(model, type.split('.').pop().toLowerCase()), type, label: text, ...(sel ? { parent: sel } : {}) }, view: V.id }];
    },
    connect(model, view, from, to, _at, line) {
      const V = oView(model, view);
      if (!V) return null;
      if (from === to) return { error: 'Cannot connect an org node to itself' };
      const type = O_OBJ(line) && line.type ? line.type : defaultLineType;
      return [{ op: 'add', element: { id: oNewId(model, 'rel'), type, from, to }, view: V.id }];
    },
    remove(model, view, ids, fromModel) {
      const V = oView(model, view);
      if (!V || !O_ARR(ids).length || !fromModel) return null;
      return ids.map(id => ({ op: 'delete', id }));
    },
    rename(_model, _view, id, text) {
      const s = String(text ?? '').trim();
      if (!s) return { error: 'Name cannot be empty' };
      return [{ op: 'set', id, path: 'label', value: s }];
    },
    moveTo(model, view, id, at) {
      const V = oView(model, view);
      if (!V || !O_OBJ(at)) return null;
      const cur = (V.layout && Array.isArray(V.layout[id]) ? V.layout[id] : [0, 0]);
      const next = Array.isArray(at.by) ? [cur[0] + at.by[0], cur[1] + at.by[1]] : null;
      if (!next) return null;
      return [{ op: 'set', view: V.id, path: ['layout', id], value: next }];
    },
  };
}

/* ============================================================================
   1. org.chart — Reporting + Escalation + Dotted-line Matrix
   ============================================================================ */
const ORG_CHART_RULES = {
  'org-cycle': 'solid reporting hierarchy (org.ReportsTo) must not form a cycle',
  'org-multi-manager': 'a person should have at most one primary solid-line manager (a "Reports to" line runs from the report to its manager)',
};

function orgBoxes(model, view) {
  const I = oIndex(model, view);
  const units = new Set(I.ids.filter(id => I.N.get(id).type === 'org.Unit'));
  const kids = new Map([...units].map(u => [u, []]));
  I.ids.forEach(id => {
    const n = I.N.get(id);
    if (n.parent && units.has(n.parent) && id !== n.parent) kids.get(n.parent).push(id);
  });
  return [...units]
    .filter(u => kids.get(u).length > 0)
    .map(u => {
      const n = I.N.get(u);
      return { id: u, label: oName(n), title: oName(n), nodeIds: kids.get(u).filter(k => !units.has(k) || kids.get(k).length === 0), ...(n.parent && units.has(n.parent) ? { parent: n.parent } : {}) };
    });
}

function orgChartLayout({ model, view, pos, memo }) {
  const I = oIndex(model, view);
  const boxes = orgBoxes(model, view);
  const boxIds = new Set(boxes.map(b => b.id));
  const P = id => (O_OBJ(pos) && Array.isArray(pos[id]) ? pos[id] : [0, 0]);
  const nodes = I.ids
    .filter(id => !boxIds.has(id))
    .map((id, i) => {
      const n = I.N.get(id), p = O_P(n);
      const tone = n.type === 'org.Unit' ? 'var(--um-violet)' : p.assistant ? 'var(--um-amber)' : oTone(p.tone, i);
      const stripe = oDeptStripe(p.department || p.dept, tone, i);
      const d = {
        id,
        label: oName(n),
        role: O_HAS(p.title) ? String(p.title) : O_HAS(p.department) ? String(p.department) : undefined,
        type: n.type || 'org.Person',
        kind: 'file',
        shape: 'org-card',
        tone,
        stripe,
        assistant: p.assistant === true,
        col: P(id)[0],
        row: P(id)[1],
        aria: `${oNKind(n)} ${oName(n)}${O_HAS(p.title) ? ', ' + p.title : ''}`,
      };
      return { ...d, ...SHAPE['org-card'].size(d) };
    });
  const edges = I.lines.map(e => {
    const dotted = e.type === 'org.DottedLine';
    const escLine = e.type === 'org.EscalatesTo';
    const end = e.type === 'uml.CommentLink'
      ? { from: 'none', to: 'none', dashed: true }
      : dotted
        ? { from: 'none', to: 'open', dashed: 'dot' }
        : escLine
          ? { from: 'none', to: 'arrow', dashed: true }
          : { from: 'none', to: 'arrow' };
    return {
      id: e.id,
      _id: e.id,
      type: e.type || 'org.ReportsTo',
      from: e.from,
      to: e.to,
      label: O_HAS(e.label) ? String(e.label).trim() : escLine ? 'escalates' : undefined,
      style: escLine ? 'security' : e.style,
      end,
      aria: oEAria(e, oName(I.N.get(e.from) || { id: e.from }), oName(I.N.get(e.to) || { id: e.to })),
    };
  });
  const g = layoutTyped({
    nodes,
    edges,
    ...(boxes.length ? { containers: boxes } : {}),
    direction: view.direction === 'right' ? 'right' : 'down',
    gap: 44,
    rgap: 56,
    labelGaps: true,
    repair: false,
    reroute: false,
  }, memo);
  // Off-spine Assistant / Chief-of-Staff elbow fork when unpinned & collision-free
  if (view.direction !== 'right') {
    const gById = Object.fromEntries(g.nodes.map(n => [n.id, n]));
    g.edges.forEach(e => {
      const a = gById[e.from], m = gById[e.to];
      if (!a || !m || !a.assistant || (O_OBJ(pos) && pos[a.id])) return;
      const spineX = r2(m.x + m.w / 2);
      const ax = r2(spineX + 28), ay = r2(m.y + m.h + 14);
      const cand = { x: ax, y: ay, w: a.w, h: a.h };
      const collides = g.nodes.some(o => o.id !== a.id && cand.x < o.x + o.w + 8 && o.x < cand.x + cand.w + 8 && cand.y < o.y + o.h + 8 && o.y < cand.y + cand.h + 8);
      if (!collides) {
        a.x = ax; a.y = ay;
        const elbowY = r2(ay + a.h / 2);
        e.pts = [[ax, elbowY], [spineX, elbowY], [spineX, r2(m.y + m.h)]];
        e.p1 = e.pts[0]; e.p2 = e.pts[2]; e.fs = 'L'; e.ts = 'B';
      }
    });
  }
  const grid = oGrid(model, view);
  const out = {
    ...g,
    groups: [],
    order: [...nodes.map(n => n.id), ...edges.map(e => e.id)],
    slots: g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) })),
    legend: [
      oLegend('Reporting', 'direct manager line', '<path d="M2 8H24M19 4L25 8L19 12" fill="none" stroke="var(--um-muted)" stroke-width="1.5"/>'),
      oLegend('Dotted line', 'matrix / functional', '<path d="M2 8H24M19 4L25 8L19 12" fill="none" stroke="var(--um-muted)" stroke-dasharray="3 2" stroke-width="1.5"/>'),
      oLegend('Escalation', 'escalation path', '<path d="M2 8H24M19 4L25 8L19 12" fill="none" stroke="var(--um-rose)" stroke-dasharray="3 2" stroke-width="1.5"/>'),
    ],
  };
  return oSnapGeo(out, grid);
}

function orgChartValidate(model, view) {
  const out = [], I = oIndex(model, view);
  const adj = new Map(), managers = new Map();
  I.lines.forEach(e => {
    if (e.type === 'org.ReportsTo' || !e.type) {
      if (!adj.has(e.from)) adj.set(e.from, []);
      adj.get(e.from).push([e.to, e]);
      managers.set(e.from, (managers.get(e.from) || 0) + 1); // a "Reports to" line runs from the report to its manager
    }
  });
  managers.forEach((cnt, id) => {
    if (cnt > 1) out.push({ level: 'warning', rule: 'org-multi-manager', path: I.path.get(id) || 'node', ids: [id], message: `org-multi-manager: ${oName(I.N.get(id))} has ${cnt} solid-line managers (a "Reports to" line runs from the report to its manager)` });
  });
  const st = new Map();
  for (const id of I.ids) {
    if (st.has(id)) continue;
    const stack = [[id, 0]];
    st.set(id, 1);
    while (stack.length) {
      const top = stack[stack.length - 1], list = adj.get(top[0]) || [];
      if (top[1] >= list.length) { st.set(top[0], 2); stack.pop(); continue; }
      const [nxt, e] = list[top[1]++];
      if (st.get(nxt) === 1) {
        out.push({ level: 'error', rule: 'org-cycle', path: I.path.get(e.id) || 'edge', ids: [e.id, top[0], nxt], message: `org-cycle: reporting cycle detected through ${oName(I.N.get(nxt))}` });
      } else if (!st.has(nxt)) {
        st.set(nxt, 1);
        stack.push([nxt, 0]);
      }
    }
  }
  return out;
}

const ORG_CHART = registerDiagramType('org.chart', {
  title: 'org chart',
  pack: 'org',
  untypedLine: 'Line',
  elements: [
    { type: 'org.Person', label: 'Person' },
    { type: 'org.Role', label: 'Role' },
    { type: 'org.Unit', label: 'Unit' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [
    { type: 'org.ReportsTo', label: 'Reports to' },
    { type: 'org.DottedLine', label: 'Dotted line' },
    { type: 'org.EscalatesTo', label: 'Escalates to' },
    { type: 'uml.CommentLink', label: 'Comment link' },
  ],
  props: {
    'org.Person': [{ key: 'title', label: 'Title', kind: 'text' }, { key: 'department', label: 'Department', kind: 'text' }, { key: 'assistant', label: 'Assistant', kind: 'bool' }],
    'org.Role': [{ key: 'title', label: 'Title', kind: 'text' }],
  },
  boxes: orgBoxes,
  // a reporting, dotted or escalation line runs from the report to the one reported to, who is ranked first: the manager
  // above in a chart laid out down (the lines ranked as written put the root at the bottom)
  rankFlip: e => !e.type || e.type === 'org.ReportsTo' || e.type === 'org.DottedLine' || e.type === 'org.EscalatesTo',
  layout: orgChartLayout,
  validate: orgChartValidate,
  rules: ORG_CHART_RULES,
  word: (model, id) => {
    const n = oIndex(model, null).N.get(id);
    return n ? oNKind(n) : null;
  },
  describe: (model, viewId) => {
    const V = oView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = oIndex(model, V);
    return [`${labelOr(V.title, V.id)}: an org chart of ${oPlural(I.ids.length, 'member')} and ${oPlural(I.lines.length, 'line')}.`,
      ...I.ids.map(id => `${oName(I.N.get(id))} (${oNKind(I.N.get(id)).toLowerCase()}${O_HAS(O_P(I.N.get(id)).title) ? `, ${O_P(I.N.get(id)).title}` : ''}).`)].join('\n');
  },
  rows: (model, view, id) => {
    const n = oIndex(model, oView(model, view)).N.get(id);
    if (!n) return [];
    const p = O_P(n);
    return [p.title ? `Title: ${p.title}` : '', p.department ? `Dept: ${p.department}` : ''].filter(Boolean);
  },
  text: (model, view, id) => {
    const I = oIndex(model, oView(model, view));
    const e = I.E.get(id);
    return e ? `${oName(I.N.get(e.from) || { id: e.from })} -> ${oName(I.N.get(e.to) || { id: e.to })}` : '';
  },
  motion: {
    archetype: 'hierarchy-unfold',
    enter(svg, _geo, opts) { return orgM_enter(svg, opts, 450); },
    interact(svg, geo, targetId, active) {
      if (!svg) return;
      if (!active || !targetId) {
        svg.querySelectorAll('.node[data-id],.edge-g').forEach(el => {
          el.classList.remove('um-wave');
          orgM_sty(el, 'opacity', '');
        });
        return;
      }
      const edges = (geo && geo.edges) || [];
      const chain = new Set([targetId]);
      edges.forEach(e => { if (e.from === targetId) chain.add(e.to); if (e.to === targetId) chain.add(e.from); });
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const id = el.getAttribute('data-id');
        el.classList.toggle('um-wave', id === targetId);
        orgM_sty(el, 'opacity', chain.has(id) ? '1' : '0.32');
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const e = edges[i];
        orgM_sty(el, 'opacity', e && (e.from === targetId || e.to === targetId) ? '1' : '0.2');
      });
    },
    scrub(svg, geo, t) { orgM_depthScrub(svg, geo, t, false); },
  },
  edits: makeOrgEdits('org.Person', 'org.ReportsTo'),
});

/* ============================================================================
   2. org.tree — N-ary Balanced Tree
   ============================================================================ */
const TREE_RULES = {
  'tree-cycle': 'a tree must not contain cycles',
  'tree-root': 'multiple disconnected roots drawn as separate trees',
};

function orgTreeLayout(model, view, { pos = {} } = {}) {
  const I = oIndex(model, view);
  const down = view.direction !== 'right';
  const children = new Map(I.ids.map(id => [id, []]));
  const hasParent = new Set();
  I.ids.forEach(id => {
    const p = I.N.get(id).parent;
    if (p && I.on.has(p) && p !== id) {
      children.get(p).push(id);
      hasParent.add(id);
    }
  });
  I.lines.forEach(e => {
    if (e.type !== 'uml.CommentLink' && e.from !== e.to && !hasParent.has(e.to)) {
      children.get(e.from).push(e.to);
      hasParent.add(e.to);
    }
  });
  const roots = I.ids.filter(id => !hasParent.has(id));
  if (!roots.length && I.ids.length) roots.push(I.ids[0]);
  const sized = new Map();
  I.ids.forEach((id, idx) => {
    const n = I.N.get(id), p = O_P(n);
    const d = { id, label: oName(n), role: O_HAS(p.subtitle) ? String(p.subtitle) : undefined, type: n.type || 'org.Node', k: 'file', shape: 'org-card', tone: oTone(p.tone, idx), aria: `${oNKind(n)} ${oName(n)}` };
    sized.set(id, { ...d, ...SHAPE['org-card'].size(d) });
  });
  const gx = 28, gy = 48;
  const seen = new Set();
  const span = new Map();
  const measure = (id, depth) => {
    seen.add(id);
    const n = sized.get(id);
    n.depth = depth;
    n.tone = oTone(O_P(I.N.get(id)).tone, depth);
    const kids = (children.get(id) || []).filter(k => !seen.has(k));
    kids.forEach(k => measure(k, depth + 1));
    const selfSpan = down ? n.w : n.h;
    const kidsSpan = kids.length ? kids.reduce((s, k, i) => s + span.get(k) + (i ? gx : 0), 0) : 0;
    span.set(id, Math.max(selfSpan, kidsSpan));
    n._kids = kids;
  };
  roots.forEach(r => { if (!seen.has(r)) measure(r, 0); });
  I.ids.forEach(id => { if (!seen.has(id)) measure(id, 0); });
  sized.forEach(n => {
    n.treeKind = n.depth === 0 ? 'root' : (n._kids.length > 0 || n.depth === 1) ? 'branch' : 'leaf';
  });

  const nodes = [];
  const edges = [];
  let cursor = 36;
  const place = (id, bandStart, levelOffset) => {
    const n = sized.get(id);
    const pin = Array.isArray(pos[id]) ? pos[id] : null;
    const mySpan = span.get(id);
    const mid = bandStart + mySpan / 2;
    const x = down ? mid - n.w / 2 + (pin ? pin[0] * 40 : 0) : levelOffset + (pin ? pin[0] * 40 : 0);
    const y = down ? levelOffset + (pin ? pin[1] * 40 : 0) : mid - n.h / 2 + (pin ? pin[1] * 40 : 0);
    const placed = { ...n, x: r2(x), y: r2(y), col: down ? Math.round(x / 120) : n.depth, row: down ? n.depth : Math.round(y / 60) };
    nodes.push(placed);
    let kStart = bandStart + Math.max(0, (mySpan - n._kids.reduce((s, k, i) => s + span.get(k) + (i ? gx : 0), 0)) / 2);
    const nextLvl = levelOffset + (down ? n.h + gy : n.w + gy);
    const kCount = n._kids.length;
    const childPlacements = n._kids.map((k, ki) => {
      const child = place(k, kStart, nextLvl);
      const frac = kCount <= 1 ? 0.5 : 0.2 + 0.6 * (ki / (kCount - 1));
      const pCoord = down ? r2(placed.x + placed.w * frac) : r2(placed.y + placed.h * frac);
      const cCoord = down ? r2(child.x + child.w / 2) : r2(child.y + child.h / 2);
      kStart += span.get(k) + gx;
      return { k, ki, child, pCoord, cCoord, dist: Math.abs(cCoord - pCoord) };
    });
    const orderByOuter = [...childPlacements].sort((a, b) => b.dist - a.dist || a.ki - b.ki);
    const rankOf = new Map(orderByOuter.map((cp, ri) => [cp.ki, ri]));
    childPlacements.forEach(({ k, ki, child, pCoord }) => {
      const rk = rankOf.get(ki) ?? ki;
      const bFrac = kCount <= 1 ? 0.5 : 0.22 + 0.56 * (rk / (kCount - 1));
      const bend = down ? r2(placed.y + placed.h + gy * bFrac) : r2(placed.x + placed.w + gy * bFrac);
      const pts = down
        ? [[pCoord, r2(placed.y + placed.h)], [pCoord, bend], [r2(child.x + child.w / 2), bend], [r2(child.x + child.w / 2), r2(child.y)]]
        : [[r2(placed.x + placed.w), pCoord], [bend, pCoord], [bend, r2(child.y + child.h / 2)], [r2(child.x), r2(child.y + child.h / 2)]];
      edges.push({ id: `${id}->${k}`, type: 'org.Branch', from: id, to: k, pts, end: { from: 'none', to: 'arrow' } });
    });
    return placed;
  };
  roots.forEach(r => {
    if (nodes.some(n => n.id === r)) return;
    place(r, cursor, 36);
    cursor += span.get(r) + 48;
  });
  I.ids.filter(id => !nodes.some(n => n.id === id)).forEach(id => {
    place(id, cursor, 36);
    cursor += span.get(id) + 48;
  });

  const grid = oGrid(model, view);
  const byId = idTable();
  nodes.forEach(n => { byId[n.id] = n; });
  const lineByPair = new Map();
  I.lines.forEach(e => { lineByPair.set(`${e.from}->${e.to}`, e); });
  const usedLines = new Set();
  const finalEdges = edges.map(e => {
    const m = lineByPair.get(`${e.from}->${e.to}`);
    if (m) usedLines.add(m.id);
    const s = byId[e.from], t = byId[e.to];
    return {
      ...e,
      ...(m ? { id: m.id, _id: m.id, type: m.type || e.type, label: O_HAS(m.label) ? String(m.label).trim() : undefined } : { _id: e.id }),
      s,
      t,
      p1: e.pts[0],
      p2: e.pts.at(-1),
      fs: down ? 'B' : 'R',
      ts: down ? 'T' : 'L',
      aria: oEAria(m || e, s.label, t.label),
    };
  });
  I.lines.forEach(e => {
    if (usedLines.has(e.id) || !byId[e.from] || !byId[e.to]) return;
    const s = byId[e.from], t = byId[e.to];
    const pts = [[r2(s.x + s.w / 2), r2(s.y + s.h / 2)], [r2(t.x + t.w / 2), r2(t.y + t.h / 2)]];
    finalEdges.push({
      ...e,
      _id: e.id,
      s,
      t,
      p1: pts[0],
      p2: pts[1],
      fs: 'R',
      ts: 'L',
      pts,
      label: O_HAS(e.label) ? String(e.label).trim() : undefined,
      end: { from: 'none', to: 'arrow' },
      aria: oEAria(e, s.label, t.label),
    });
  });
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  nodes.forEach(n => { x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y); x1 = Math.max(x1, n.x + n.w); y1 = Math.max(y1, n.y + n.h); });
  const bounds = nodes.length ? { x: r2(x0 - 24), y: r2(y0 - 24), w: r2(x1 - x0 + 48), h: r2(y1 - y0 + 48) } : { x: 0, y: 0, w: 320, h: 200 };
  finalEdges.forEach(e => placeEdgeLabel(e, nodes, finalEdges, bounds));
  const geo = {
    nodes,
    edges: finalEdges,
    groups: [],
    families: [],
    byId,
    bounds,
    map: false,
    order: [...nodes.map(n => n.id), ...finalEdges.map(e => e.id)],
    slots: nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) })),
    legend: [oLegend('Tree node', 'balanced N-ary hierarchy', '<rect x="3" y="3" width="22" height="10" rx="3" fill="var(--um-cyan-f)" stroke="var(--um-cyan)"/>')],
  };
  return oSnapGeo(geo, grid);
}

function orgTreeValidate(model, view) {
  const out = [], I = oIndex(model, view);
  const visited = new Set();
  I.ids.forEach(id => {
    const chain = new Set();
    let cur = id;
    while (cur && I.on.has(cur)) {
      if (chain.has(cur)) {
        if (!visited.has(cur)) {
          visited.add(cur);
          out.push({ level: 'error', rule: 'tree-cycle', path: I.path.get(cur) || 'node', ids: [...chain], message: `tree-cycle: cycle detected at ${oName(I.N.get(cur))}` });
        }
        break;
      }
      chain.add(cur);
      cur = I.N.get(cur).parent;
    }
  });
  const roots = I.ids.filter(id => !I.N.get(id).parent || !I.on.has(I.N.get(id).parent));
  if (roots.length > 1) {
    out.push({ level: 'warning', rule: 'tree-root', path: 'view.nodeIds', ids: roots, message: `tree-root: ${roots.length} roots present` });
  }
  return out;
}

const ORG_TREE = registerDiagramType('org.tree', {
  title: 'N-ary balanced tree',
  pack: 'org',
  untypedLine: 'Line',
  elements: [{ type: 'org.Node', label: 'Node' }, { type: 'uml.Comment', label: 'Comment' }],
  lines: [{ type: 'org.Branch', label: 'Branch' }, { type: 'uml.CommentLink', label: 'Comment link' }],
  props: { 'org.Node': [{ key: 'subtitle', label: 'Subtitle', kind: 'text' }] },
  layout: { run: orgTreeLayout, rank: false },
  validate: orgTreeValidate,
  rules: TREE_RULES,
  word: (model, id) => {
    const n = oIndex(model, null).N.get(id);
    return n ? oNKind(n) : null;
  },
  describe: (model, viewId) => {
    const V = oView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = oIndex(model, V);
    return [`${labelOr(V.title, V.id)}: an N-ary balanced tree of ${oPlural(I.ids.length, 'node')}.`,
      ...I.ids.map(id => `${oName(I.N.get(id))} (${oNKind(I.N.get(id)).toLowerCase()}${I.N.get(id).parent ? `, under ${I.N.get(id).parent}` : ', root'}).`)].join('\n');
  },
  rows: (model, view, id) => {
    const n = oIndex(model, oView(model, view)).N.get(id);
    return n && n.parent ? [`Parent: ${n.parent}`] : ['Root'];
  },
  text: () => '',
  motion: {
    archetype: 'hierarchy-unfold',
    enter(svg, _geo, opts) { return orgM_enter(svg, opts, 450); },
    interact: orgM_focusInteract,
    scrub(svg, geo, t) { orgM_depthScrub(svg, geo, t, true); },
  },
  edits: makeOrgEdits('org.Node', 'org.Branch'),
});

/* ============================================================================
   3. org.nested — Concentric Scope / Containment
   ============================================================================ */
const NESTED_RULES = {
  'nested-cycle': 'containment scopes cannot contain themselves',
  'nested-parent': 'parent scope should reference an existing element',
};

function orgNestedLayout(model, view, { pos = {} } = {}) {
  const I = oIndex(model, view);
  const down = view.direction === 'down';
  const kids = new Map(I.ids.map(id => [id, []]));
  const roots = [];
  I.ids.forEach(id => {
    const p = I.N.get(id).parent;
    if (p && I.on.has(p) && p !== id) kids.get(p).push(id);
    else roots.push(id);
  });
  const pad = 18, head = 28, gap = I.lines.some(e => O_HAS(e.label)) ? 80 : 16;
  const boxes = new Map();
  const seen = new Set();
  const measure = (id, depth) => {
    seen.add(id);
    const n = I.N.get(id), ks = (kids.get(id) || []).filter(k => !seen.has(k));
    if (!ks.length) {
      const d = { id, label: oName(n), type: n.type || 'org.Member', k: 'file', shape: 'org-card', nestedRx: Math.max(6, 14 - 2 * depth), tone: oTone(O_P(n).tone, depth), aria: `${oNKind(n)} ${oName(n)}` };
      const sz = SHAPE['org-card'].size(d);
      boxes.set(id, { ...d, ...sz, isLeaf: true, depth, kids: [] });
      return;
    }
    ks.forEach(k => measure(k, depth + 1));
    let w = 0, h = 0;
    if (down) {
      w = Math.max(180, maxOf(ks.map(k => boxes.get(k).w), 180)) + 2 * pad;
      h = head + ks.reduce((s, k, i) => s + boxes.get(k).h + (i ? gap : 0), 0) + pad;
    } else {
      const cols = Math.min(3, ks.length);
      let rowW = 0, rowH = 0, totalH = 0, maxW = 0;
      ks.forEach((k, i) => {
        const b = boxes.get(k);
        if (i > 0 && i % cols === 0) {
          totalH += rowH + gap;
          maxW = Math.max(maxW, rowW - gap);
          rowW = 0;
          rowH = 0;
        }
        rowW += b.w + gap;
        rowH = Math.max(rowH, b.h);
      });
      maxW = Math.max(maxW, rowW - gap);
      totalH += rowH;
      w = Math.max(180, maxW + 2 * pad);
      h = head + totalH + pad;
    }
    boxes.set(id, { id, label: oName(n), title: oName(n), type: n.type || 'org.Scope', w: r2(w), h: r2(h), isLeaf: false, depth, tone: oTone(O_P(n).tone, depth), kids: ks });
  };
  roots.forEach(r => { if (!seen.has(r)) measure(r, 0); });
  I.ids.forEach(id => { if (!seen.has(id)) measure(id, 0); });

  const nodes = [], families = [];
  const place = (id, x, y) => {
    const b = boxes.get(id);
    const pin = Array.isArray(pos[id]) ? pos[id] : null;
    const px = r2(x + (pin ? pin[0] * 32 : 0)), py = r2(y + (pin ? pin[1] * 32 : 0));
    if (b.isLeaf) {
      nodes.push({ ...b, x: px, y: py, col: Math.round(px / 120), row: Math.round(py / 60) });
      return;
    }
    const crumbs = [];
    const cSeen = new Set([id]);
    for (let cur = I.N.get(id); cur && cur.parent && I.N.has(cur.parent) && !cSeen.has(cur.parent);) {
      cSeen.add(cur.parent);
      cur = I.N.get(cur.parent);
      crumbs.unshift(oName(cur));
    }
    crumbs.push(b.title);
    families.push({ id: b.id, label: b.label, title: b.title, breadcrumb: crumbs.join(' / '), shape: 'org-scope', depth: b.depth, tone: b.tone, parent: I.N.get(id).parent || null, nodeIds: b.kids, x: px, y: py, w: b.w, h: b.h });
    if (down) {
      let cy = py + head;
      b.kids.forEach(k => { place(k, px + pad, cy); cy += boxes.get(k).h + gap; });
    } else {
      const cols = Math.min(3, b.kids.length);
      let cx = px + pad, cy = py + head, rowH = 0;
      b.kids.forEach((k, i) => {
        if (i > 0 && i % cols === 0) { cx = px + pad; cy += rowH + gap; rowH = 0; }
        place(k, cx, cy);
        cx += boxes.get(k).w + gap;
        rowH = Math.max(rowH, boxes.get(k).h);
      });
    }
  };
  let curX = 32;
  roots.forEach(r => { place(r, curX, 32); curX += boxes.get(r).w + 28; });

  const byId = idTable();
  nodes.forEach(n => { byId[n.id] = n; });
  families.forEach(f => { byId[f.id] = f; });
  const clipBox = (n, ux, uy) => {
    const hw = Math.max(1, n.w / 2), hh = Math.max(1, n.h / 2);
    const sx = Math.abs(ux) > 1e-6 ? hw / Math.abs(ux) : Infinity;
    const sy = Math.abs(uy) > 1e-6 ? hh / Math.abs(uy) : Infinity;
    const k = Math.min(sx, sy);
    return [r2(n.x + hw + ux * k), r2(n.y + hh + uy * k)];
  };
  const edges = I.lines.filter(e => byId[e.from] && byId[e.to]).map(e => {
    const s = byId[e.from], t = byId[e.to];
    const ax = s.x + s.w / 2, ay = s.y + s.h / 2, bx = t.x + t.w / 2, by = t.y + t.h / 2;
    const len = Math.hypot(bx - ax, by - ay) || 1;
    const ux = (bx - ax) / len, uy = (by - ay) / len;
    const pts = s === t ? [[r2(s.x + s.w), r2(ay)], [r2(s.x + s.w + 20), r2(ay)], [r2(s.x + s.w + 20), r2(s.y - 14)], [r2(ax), r2(s.y)]] : [clipBox(s, ux, uy), clipBox(t, -ux, -uy)];
    const fs = Math.abs(ux) >= Math.abs(uy) ? (ux >= 0 ? 'R' : 'L') : (uy >= 0 ? 'B' : 'T');
    const ts = fs === 'R' ? 'L' : fs === 'L' ? 'R' : fs === 'B' ? 'T' : 'B';
    return { ...e, _id: e.id, s, t, p1: pts[0], p2: pts[pts.length - 1], fs, ts, pts, label: O_HAS(e.label) ? String(e.label).trim() : undefined, end: { from: 'none', to: 'arrow' }, aria: oEAria(e, s.label, t.label) };
  });
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  [...nodes, ...families].forEach(b => { x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); });
  const bounds = Number.isFinite(x0) ? { x: r2(x0 - 24), y: r2(y0 - 24), w: r2(x1 - x0 + 48), h: r2(y1 - y0 + 48) } : { x: 0, y: 0, w: 320, h: 220 };
  const hdrObs = families.flatMap(f => [
    { x: f.x, y: f.y, w: f.w, h: 28 },
    { x: f.x, y: f.y + f.h - 4, w: f.w, h: 8 },
    { x: f.x - 4, y: f.y, w: 8, h: f.h },
    { x: f.x + f.w - 4, y: f.y, w: 8, h: f.h },
  ]);
  edges.forEach(e => placeEdgeLabel(e, [...nodes, ...hdrObs], edges, bounds));
  const geo = {
    nodes,
    edges,
    groups: [],
    families,
    byId,
    bounds,
    map: false,
    order: [...families.map(f => f.id), ...nodes.map(n => n.id), ...edges.map(e => e.id)],
    slots: [...nodes, ...families].map(b => ({ after: b.id, parent: null, x: r2(b.x + b.w / 2), y: r2(b.y + b.h / 2) })),
    legend: [oLegend('Nested scope', 'concentric containment', '<rect x="3" y="2" width="22" height="12" rx="4" fill="var(--um-cyan-f)" stroke="var(--um-cyan)"/><rect x="7" y="5" width="14" height="6" rx="2" fill="var(--um-panel)" stroke="var(--um-green)"/>')],
  };
  return oSnapGeo(geo, oGrid(model, view));
}

function orgNestedValidate(model, view) {
  const out = [], I = oIndex(model, view);
  I.ids.forEach(id => {
    const n = I.N.get(id), at = I.path.get(id) || 'node';
    if (n.parent && !I.N.has(n.parent)) {
      out.push({ level: 'warning', rule: 'nested-parent', path: `${at}.parent`, ids: [id], message: `nested-parent: ${oName(n)} references missing parent ${jsonText(n.parent)}` });
    }
    const seen = new Set([id]);
    for (let p = n.parent; p && I.N.has(p); p = I.N.get(p).parent) {
      if (seen.has(p)) {
        out.push({ level: 'error', rule: 'nested-cycle', path: `${at}.parent`, ids: [...seen], message: `nested-cycle: ${oName(n)} is contained inside itself` });
        break;
      }
      seen.add(p);
    }
  });
  return out;
}

const ORG_NESTED = registerDiagramType('org.nested', {
  title: 'nested concentric scopes',
  pack: 'org',
  untypedLine: 'Line',
  elements: [
    { type: 'org.Scope', label: 'Scope' },
    { type: 'org.Member', label: 'Member' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [{ type: 'org.Link', label: 'Link' }, { type: 'uml.CommentLink', label: 'Comment link' }],
  props: { 'org.Scope': [{ key: 'tone', label: 'Tone', kind: 'text' }] },
  layout: { run: orgNestedLayout, rank: false },
  validate: orgNestedValidate,
  rules: NESTED_RULES,
  word: (model, id) => {
    const n = oIndex(model, null).N.get(id);
    return n ? oNKind(n) : null;
  },
  describe: (model, viewId) => {
    const V = oView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = oIndex(model, V);
    return [`${labelOr(V.title, V.id)}: a nested containment view of ${oPlural(I.ids.length, 'element')}.`,
      ...I.ids.map(id => `${oName(I.N.get(id))} (${oNKind(I.N.get(id)).toLowerCase()}${I.N.get(id).parent ? `, inside ${I.N.get(id).parent}` : ''}).`)].join('\n');
  },
  rows: (model, view, id) => {
    const n = oIndex(model, oView(model, view)).N.get(id);
    return n && n.parent ? [`Scope: ${n.parent}`] : ['Top-level scope'];
  },
  text: () => '',
  motion: {
    archetype: 'hierarchy-unfold',
    enter(svg, _geo, opts) { return orgM_enter(svg, opts, 450); },
    interact: orgM_focusInteract,
    scrub(svg, geo, t) { orgM_depthScrub(svg, geo, t, false); },
  },
  edits: makeOrgEdits('org.Member', 'org.Link'),
});

/* ============================================================================
   Phase 4 Extensions (prefix ORG_P4_ / orgP4_):
   4. ed.concept-map  — Novak Concept Map (Labeled Proposition Graph)
   5. ed.argument-map — Toulmin Argument / Claim-Evidence Map
   ============================================================================ */
const ORG_P4_CONCEPT_RULES = {
  'concept-linking-phrase': 'Novak concept map propositions should carry a linking phrase label',
  'concept-focus': 'a concept map should contain at least 2 concepts',
};
const ORG_P4_ARG_RULES = {
  'argument-cycle': 'argument support and objection chains must not form a cycle',
  'argument-evidence': 'a claim should be supported by at least one reason or evidence node',
};

const ORG_P4_FOLDED = PRIMITIVES.foldedDoc({ fold: 12 });
const ORG_P4_CLAIM_CHAMFER = PRIMITIVES.chamferRect({ ch: 10, corners: 'all' });

const ORG_P4_SHAPES = {
  'org-p4-concept': {
    size: n => ({
      w: Math.max(128, Math.min(230, Math.ceil(Math.max(textW(n.label, 12), textW(n.sub || '', 9.5)) + (n.focus ? 42 : 34)))),
      h: n.sub ? 50 : 38,
    }),
    out: (n, d = 0) => ORG_STADIUM.out(n, d),
    face: n => ORG_STADIUM.face(n),
    inset: (n, side, t) => ORG_STADIUM.inset(n, side, t),
    draw(n) {
      const tone = n.tone || 'var(--um-cyan)';
      const bg = `color-mix(in srgb, ${tone} ${n.focus ? 18 : 11}%, var(--um-panel))`;
      const dOut = ORG_STADIUM.out(n, 0);
      const cx = r2(n.x + n.w / 2);
      const innerRing = n.focus
        ? `<path d="${ORG_STADIUM.out({ x: n.x + 3.5, y: n.y + 3.5, w: Math.max(8, n.w - 7), h: Math.max(8, n.h - 7) }, 0)}" class="n-det n-accent" fill="none" stroke="${tone}" stroke-width="1.3"/>`
        : `<circle cx="${r2(n.x + 9)}" cy="${r2(n.y + n.h / 2)}" r="3" class="n-accent" fill="${tone}" stroke="none"/>`; // 5 px clear of a label as wide as the node holds (it starts 17 px in)
      const sub = n.sub
        ? `<text x="${cx}" y="${r2(n.y + 37)}" text-anchor="middle" class="n-sub" fill="var(--um-muted)" style="font:500 9.5px var(--um-sans, sans-serif)">${esc(fit(n.sub, 9.5, n.w - 28))}</text>`
        : '';
      return `<g class="node org-p4-concept" data-id="${esc(n.id)}" data-shape="org-p4-concept" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<path d="${dOut}" class="n-mask"/><path d="${dOut}" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="${n.focus ? '2' : '1.5'}"/>`
        + innerRing
        + `<text x="${cx}" y="${r2(n.y + (n.sub ? 21 : n.h / 2 + 4))}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:${n.focus ? 700 : 600} 12px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 12, n.w - 34))}</text>`
        + sub + `</g>`;
    },
  },
  'org-p4-argument': {
    size: n => ({
      w: Math.max(152, Math.min(256, Math.ceil(Math.max(textW(n.label, 12), textW(n.sub || '', 9.5)) + 44))),
      h: n.sub ? 56 : 42,
    }),
    out: (n, d = 0) => {
      if (n.argKind === 'claim') return ORG_P4_CLAIM_CHAMFER.out(n, d);
      if (n.argKind === 'evidence') return ORG_P4_FOLDED.out(n, d);
      return boxOut(8)(n, d);
    },
    face: n => [n.y, n.y + n.h],
    inset: (n, side, t) => {
      if (n.argKind === 'claim') return ORG_P4_CLAIM_CHAMFER.inset(n, side, t);
      if (n.argKind === 'evidence') return ORG_P4_FOLDED.inset(n, side, t);
      return 0;
    },
    draw(n) {
      const tone = n.tone || 'var(--um-cyan)';
      const bg = `color-mix(in srgb, ${tone} 12%, var(--um-panel))`;
      const dOut = ORG_P4_SHAPES['org-p4-argument'].out(n, 0);
      const isObj = n.argKind === 'objection';
      const isEv = n.argKind === 'evidence';
      const cx = r2(n.x + n.w / 2);
      let accent = '';
      if (isEv) {
        accent = ORG_P4_FOLDED.det(n, tone, bg);
      } else {
        const badgeTxt = n.argKind === 'claim' ? 'CLAIM' : isObj ? '-' : '+';
        const bw = n.argKind === 'claim' ? 38 : 16;
        accent = `<rect x="${r2(n.x + 8)}" y="${r2(n.y + 6)}" width="${bw}" height="14" rx="7" class="n-accent" fill="${tone}" stroke="none"/>`
          + `<text x="${r2(n.x + 8 + bw / 2)}" y="${r2(n.y + 16)}" text-anchor="middle" fill="var(--um-panel)" style="font:700 8.5px var(--um-mono, monospace)">${badgeTxt}</text>`;
      }
      const tx = isEv ? cx : r2(n.x + (n.argKind === 'claim' ? 52 : 30));
      const anchor = isEv ? 'middle' : 'start';
      const maxTw = isEv ? n.w - 28 : n.w - (n.argKind === 'claim' ? 60 : 38);
      const sub = n.sub
        ? `<text x="${tx}" y="${r2(n.y + 42)}" text-anchor="${anchor}" class="n-sub" fill="var(--um-muted)" style="font:500 9.5px var(--um-sans, sans-serif)">${esc(fit(n.sub, 9.5, maxTw))}</text>`
        : '';
      return `<g class="node org-p4-argument" data-id="${esc(n.id)}" data-shape="org-p4-argument" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<path d="${dOut}" class="n-mask"/><path d="${dOut}" class="n-body" fill="${bg}" stroke="${tone}" stroke-width="${n.argKind === 'claim' ? '2' : '1.5'}"${isObj ? ' stroke-dasharray="5 3"' : ''}/>`
        + accent
        + `<text x="${tx}" y="${r2(n.y + (n.sub ? 22 : n.h / 2 + 4))}" text-anchor="${anchor}" class="n-label" fill="var(--um-text)" style="font:${n.argKind === 'claim' ? 700 : 600} 12px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 12, maxTw))}</text>`
        + sub + `</g>`;
    },
  },
};
for (const [k, S] of Object.entries(ORG_P4_SHAPES)) {
  S.ports = (n, side, c = 1) => portsOn(S, n, side, c);
  SHAPE[k] = S;
}

function orgP4_conceptLayout({ model, view, pos, memo }) {
  const I = oIndex(model, view);
  const P = id => (O_OBJ(pos) && Array.isArray(pos[id]) ? pos[id] : [0, 0]);
  const nodes = I.ids.map((id, i) => {
    const n = I.N.get(id), p = O_P(n);
    const focus = n.type === 'ed.FocusQuestion' || p.focus === true;
    const tone = focus ? 'var(--um-violet)' : oTone(p.tone, i);
    const kind = n.type && String(n.type).includes('.') ? oNKind(n) : 'Concept';
    const d = {
      id,
      label: oName(n),
      sub: O_HAS(p.domain) ? String(p.domain) : O_HAS(p.question) ? String(p.question) : undefined,
      focus,
      type: n.type || 'ed.Concept',
      k: 'file',
      shape: 'org-p4-concept',
      tone,
      col: P(id)[0],
      row: P(id)[1],
      aria: `${kind} ${oName(n)}${focus ? ', focus concept' : ''}`,
    };
    return { ...d, ...SHAPE['org-p4-concept'].size(d) };
  });
  const edges = I.lines.map(e => {
    const cross = e.type === 'ed.CrossLink' || O_P(e).crossLink === true;
    const isComment = e.type === 'uml.CommentLink';
    const sL = oName(I.N.get(e.from) || { id: e.from });
    const tL = oName(I.N.get(e.to) || { id: e.to });
    const lbl = O_HAS(e.label) ? String(e.label).trim() : undefined;
    return {
      id: e.id,
      _id: e.id,
      type: e.type || 'ed.Proposition',
      from: e.from,
      to: e.to,
      label: lbl,
      style: cross ? 'dashed' : e.style,
      end: isComment ? { from: 'none', to: 'none', dashed: true } : cross ? { from: 'none', to: 'arrow', dashed: true } : { from: 'none', to: 'arrow' },
      aria: ORG_P4_eAria(e, 'Proposition', sL, tL),
    };
  });
  const g = layoutTyped({
    nodes,
    edges,
    direction: view.direction === 'right' ? 'right' : 'down',
    gap: 54,
    rgap: 72,
    labelGaps: true,
    repair: false,
    reroute: false,
  }, memo);
  const out = {
    ...g,
    groups: [],
    order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)],
    slots: g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) })),
    legend: [
      oLegend('Focus / Concept', 'Novak concept capsule', '<rect x="3" y="3" width="22" height="10" rx="5" fill="var(--um-violet-f)" stroke="var(--um-violet)"/>'),
      oLegend('Proposition', 'labeled linking phrase', '<path d="M2 8H24M19 4L25 8L19 12" fill="none" stroke="var(--um-muted)" stroke-width="1.5"/>'),
      oLegend('Cross-link', 'cross-domain proposition', '<path d="M2 8H24M19 4L25 8L19 12" fill="none" stroke="var(--um-violet)" stroke-dasharray="3 2" stroke-width="1.5"/>'),
    ],
  };
  return oSnapGeo(out, oGrid(model, view));
}

function orgP4_conceptValidate(model, view) {
  const out = [], I = oIndex(model, view);
  if (I.ids.length < 2) {
    out.push({ level: 'warning', rule: 'concept-focus', path: 'view.nodeIds', ids: I.ids, message: `concept-focus: concept map has ${I.ids.length} concept(s); 2+ recommended` });
  }
  I.lines.forEach(e => {
    if (e.type !== 'uml.CommentLink' && !O_HAS(e.label)) {
      out.push({ level: 'warning', rule: 'concept-linking-phrase', path: I.path.get(e.id) || 'edge', ids: [e.id], message: `concept-linking-phrase: edge ${e.id} lacks a linking phrase label` });
    }
  });
  return out;
}

const ORG_P4_CONCEPT_MAP = registerDiagramType('ed.concept-map', {
  title: 'Novak concept map',
  pack: 'org',
  untyped: 'Concept',
  untypedLine: 'Proposition',
  elements: [
    { type: 'ed.FocusQuestion', label: 'Focus concept' },
    { type: 'ed.Concept', label: 'Concept' },
    { type: 'ed.Note', label: 'Note' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [
    { type: 'ed.Proposition', label: 'Proposition' },
    { type: 'ed.CrossLink', label: 'Cross-link' },
    { type: 'uml.CommentLink', label: 'Comment link' },
  ],
  props: {
    'ed.FocusQuestion': [{ key: 'domain', label: 'Domain', kind: 'text' }, { key: 'question', label: 'Focus question', kind: 'text' }],
    'ed.Concept': [{ key: 'domain', label: 'Domain', kind: 'text' }, { key: 'focus', label: 'Focus', kind: 'bool' }],
  },
  layout: orgP4_conceptLayout,
  validate: orgP4_conceptValidate,
  rules: ORG_P4_CONCEPT_RULES,
  word: (model, id) => {
    const n = oIndex(model, null).N.get(id);
    return n ? (n.type && String(n.type).includes('.') ? oNKind(n) : 'Concept') : null;
  },
  rows: (model, view, id) => {
    const n = oIndex(model, oView(model, view)).N.get(id);
    if (!n) return [];
    const p = O_P(n);
    return [p.domain ? `Domain: ${p.domain}` : '', p.question ? `Focus: ${p.question}` : ''].filter(Boolean);
  },
  text: (model, view, id) => {
    const I = oIndex(model, oView(model, view));
    const e = I.E.get(id);
    return e ? `${oName(I.N.get(e.from) || { id: e.from })} ${O_HAS(e.label) ? e.label : '->'} ${oName(I.N.get(e.to) || { id: e.to })}` : '';
  },
  describe: (model, viewId) => {
    const V = oView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = oIndex(model, V);
    return [
      `${labelOr(V.title, V.id)}: a Novak concept map of ${oPlural(I.ids.length, 'concept')} and ${oPlural(I.lines.length, 'proposition')}.`,
      ...I.ids.map(id => {
        const n = I.N.get(id);
        return `${oName(n)} (${(n.type && String(n.type).includes('.') ? oNKind(n) : 'Concept').toLowerCase()}).`;
      }),
    ].join('\n');
  },
  motion: {
    archetype: 'hierarchy-unfold',
    enter(svg, _geo, opts) { return orgM_enter(svg, opts, 440); },
    interact: orgM_focusInteract,
    scrub(svg, geo, t) { orgM_depthScrub(svg, geo, t, false); },
    story(model, viewId) {
      const V = oView(model, viewId);
      if (!V) return null;
      const I = oIndex(model, V);
      if (!I.ids.length) return null;
      return [{
        id: `concept-${V.id}`,
        title: `${labelOr(V.title, V.id)}: propositions`,
        steps: I.lines.length
          ? I.lines.map((e, idx) => ({
            view: V.id,
            select: e.from,
            highlight: [e.from, e.to, e.id],
            tour: [e.from, e.to],
            caption: `${idx + 1}. ${oName(I.N.get(e.from) || { id: e.from })} ${O_HAS(e.label) ? e.label : 'relates to'} ${oName(I.N.get(e.to) || { id: e.to })}.`,
            duration: 950,
          }))
          : I.ids.map((id, idx) => ({ view: V.id, select: id, highlight: [id], caption: `${idx + 1}. ${oName(I.N.get(id))}.`, duration: 850 })),
      }];
    },
  },
  edits: makeOrgEdits('ed.Concept', 'ed.Proposition'),
});

function orgP4_argumentLayout({ model, view, pos, memo }) {
  const I = oIndex(model, view);
  const P = id => (O_OBJ(pos) && Array.isArray(pos[id]) ? pos[id] : [0, 0]);
  const nodes = I.ids.map((id, i) => {
    const n = I.N.get(id), p = O_P(n);
    const t = String(n.type || '');
    const argKind = t === 'ed.Claim' ? 'claim'
      : (t === 'ed.Objection' || t === 'ed.Rebuttal' || p.stance === 'against' || p.stance === '-') ? 'objection'
        : t === 'ed.Evidence' ? 'evidence'
          : 'reason';
    const tone = argKind === 'claim' ? 'var(--um-violet)'
      : argKind === 'objection' ? 'var(--um-rose)'
        : argKind === 'evidence' ? 'var(--um-cyan)'
          : p.tone ? oTone(p.tone, i) : 'var(--um-green)';
    const kind = n.type && String(n.type).includes('.') ? oNKind(n) : 'Claim';
    const sub = O_HAS(p.source) ? String(p.source) : O_HAS(p.citation) ? String(p.citation) : O_HAS(p.warrant) ? String(p.warrant) : undefined;
    const d = {
      id,
      label: oName(n),
      sub,
      argKind,
      type: n.type || 'ed.Claim',
      k: 'file',
      shape: 'org-p4-argument',
      tone,
      col: P(id)[0],
      row: P(id)[1],
      aria: `${kind} ${oName(n)}${argKind === 'objection' ? ', objection' : argKind === 'reason' ? ', supporting reason' : ''}`,
    };
    return { ...d, ...SHAPE['org-p4-argument'].size(d) };
  });
  const edges = I.lines.map(e => {
    const t = String(e.type || '');
    const isObj = t === 'ed.Objects' || t === 'ed.Rebuts' || O_P(e).stance === '-';
    const isSup = t === 'ed.Supports' || O_P(e).stance === '+';
    const isCite = t === 'ed.Cites';
    const isComment = t === 'uml.CommentLink';
    const sL = oName(I.N.get(e.from) || { id: e.from });
    const tL = oName(I.N.get(e.to) || { id: e.to });
    const lbl = O_HAS(e.label) ? String(e.label).trim() : isObj ? '-' : isSup ? '+' : isCite ? 'cites' : undefined;
    return {
      id: e.id,
      _id: e.id,
      type: e.type || 'ed.Supports',
      from: e.from,
      to: e.to,
      label: lbl,
      style: isObj ? 'security' : isSup ? 'added' : e.style,
      end: isComment ? { from: 'none', to: 'none', dashed: true } : isObj ? { from: 'none', to: 'arrow', dashed: true } : isCite ? { from: 'none', to: 'open', dashed: 'dot' } : { from: 'none', to: 'arrow' },
      aria: ORG_P4_eAria(e, 'Support', sL, tL),
    };
  });
  const g = layoutTyped({
    nodes,
    edges,
    direction: view.direction === 'right' ? 'right' : 'down',
    gap: 50,
    rgap: 66,
    labelGaps: true,
    repair: false,
    reroute: false,
  }, memo);
  const out = {
    ...g,
    groups: [],
    order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)],
    slots: g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) })),
    legend: [
      oLegend('Claim', 'central thesis', '<rect x="3" y="3" width="22" height="10" rx="2" fill="var(--um-violet-f)" stroke="var(--um-violet)" stroke-width="1.8"/>'),
      oLegend('Reason (+)', 'supporting premise', '<rect x="3" y="3" width="22" height="10" rx="3" fill="var(--um-green-f)" stroke="var(--um-green)"/>'),
      oLegend('Objection (-)', 'rebuttal or counter-claim', '<rect x="3" y="3" width="22" height="10" rx="3" fill="var(--um-rose-f)" stroke="var(--um-rose)" stroke-dasharray="3 2"/>'),
      oLegend('Evidence', 'citation or backing', '<path d="M5 2h13l4 4v8H5z" fill="var(--um-cyan-f)" stroke="var(--um-cyan)"/>'),
    ],
  };
  return oSnapGeo(out, oGrid(model, view));
}

function orgP4_argumentValidate(model, view) {
  const out = [], I = oIndex(model, view);
  const adj = new Map();
  const supported = new Set();
  I.lines.forEach(e => {
    if (e.type !== 'uml.CommentLink') {
      if (!adj.has(e.from)) adj.set(e.from, []);
      adj.get(e.from).push([e.to, e]);
      supported.add(e.to);
      supported.add(e.from);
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
      const [nxt, e] = list[top[1]++];
      if (st.get(nxt) === 1) {
        out.push({ level: 'error', rule: 'argument-cycle', path: I.path.get(e.id) || 'edge', ids: [e.id, top[0], nxt], message: `argument-cycle: circular reasoning detected at ${oName(I.N.get(nxt))}` });
      } else if (!st.has(nxt)) {
        st.set(nxt, 1);
        stack.push([nxt, 0]);
      }
    }
  }
  const claims = I.ids.filter(id => I.N.get(id).type === 'ed.Claim');
  if (claims.length && I.lines.length) {
    claims.forEach(id => {
      if (!supported.has(id)) {
        out.push({ level: 'warning', rule: 'argument-evidence', path: I.path.get(id) || 'node', ids: [id], message: `argument-evidence: claim ${oName(I.N.get(id))} has no supporting reason or evidence` });
      }
    });
  }
  return out;
}

const ORG_P4_ARGUMENT_MAP = registerDiagramType('ed.argument-map', {
  title: 'Toulmin argument map',
  pack: 'org',
  untyped: 'Claim',
  untypedLine: 'Support',
  elements: [
    { type: 'ed.Claim', label: 'Claim' },
    { type: 'ed.Reason', label: 'Reason (+)' },
    { type: 'ed.Objection', label: 'Objection (-)' },
    { type: 'ed.Rebuttal', label: 'Rebuttal (-)' },
    { type: 'ed.Evidence', label: 'Evidence' },
    { type: 'uml.Comment', label: 'Comment' },
  ],
  lines: [
    { type: 'ed.Supports', label: 'Supports (+)' },
    { type: 'ed.Objects', label: 'Objects (-)' },
    { type: 'ed.Rebuts', label: 'Rebuts (-)' },
    { type: 'ed.Cites', label: 'Cites' },
    { type: 'uml.CommentLink', label: 'Comment link' },
  ],
  props: {
    'ed.Claim': [{ key: 'warrant', label: 'Warrant', kind: 'text' }],
    'ed.Evidence': [{ key: 'source', label: 'Source / citation', kind: 'text' }],
    'ed.Reason': [{ key: 'warrant', label: 'Warrant', kind: 'text' }],
  },
  layout: orgP4_argumentLayout,
  validate: orgP4_argumentValidate,
  rules: ORG_P4_ARG_RULES,
  word: (model, id) => {
    const n = oIndex(model, null).N.get(id);
    return n ? (n.type && String(n.type).includes('.') ? oNKind(n) : 'Claim') : null;
  },
  rows: (model, view, id) => {
    const n = oIndex(model, oView(model, view)).N.get(id);
    if (!n) return [];
    const p = O_P(n);
    return [p.warrant ? `Warrant: ${p.warrant}` : '', p.source ? `Source: ${p.source}` : '', p.citation ? `Citation: ${p.citation}` : ''].filter(Boolean);
  },
  text: (model, view, id) => {
    const I = oIndex(model, oView(model, view));
    const e = I.E.get(id);
    return e ? `${oName(I.N.get(e.from) || { id: e.from })} -> ${oName(I.N.get(e.to) || { id: e.to })}` : '';
  },
  describe: (model, viewId) => {
    const V = oView(model, viewId);
    if (!V) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = oIndex(model, V);
    return [
      `${labelOr(V.title, V.id)}: an argument map of ${oPlural(I.ids.length, 'statement')} and ${oPlural(I.lines.length, 'relation')}.`,
      ...I.ids.map(id => {
        const n = I.N.get(id);
        return `${oName(n)} (${(n.type && String(n.type).includes('.') ? oNKind(n) : 'Claim').toLowerCase()}).`;
      }),
    ].join('\n');
  },
  motion: {
    archetype: 'hierarchy-unfold',
    enter(svg, _geo, opts) { return orgM_enter(svg, opts, 440); },
    interact: orgM_focusInteract,
    scrub(svg, geo, t) { orgM_depthScrub(svg, geo, t, false); },
    story(model, viewId) {
      const V = oView(model, viewId);
      if (!V) return null;
      const I = oIndex(model, V);
      if (!I.ids.length) return null;
      return [{
        id: `argument-${V.id}`,
        title: `${labelOr(V.title, V.id)}: argument chain`,
        steps: I.ids.map((id, idx) => {
          const n = I.N.get(id);
          const k = n.type && String(n.type).includes('.') ? oNKind(n) : 'Claim';
          return {
            view: V.id,
            select: id,
            highlight: [id],
            caption: `${idx + 1}. ${k}: ${oName(n)}.`,
            duration: 900,
          };
        }),
      }];
    },
  },
  edits: makeOrgEdits('ed.Reason', 'ed.Supports'),
});

export { ORG_CHART, ORG_TREE, ORG_NESTED, ORG_P4_CONCEPT_MAP, ORG_P4_ARGUMENT_MAP };
