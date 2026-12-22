import { registerDiagramType, idTable, kindWord, countOf } from '../core/registry.js';
import { usedIds, jsonText, labelOr, elName } from '../core/model.js';
import { esc, fit, textW } from '../core/text.js';
import { SHAPE, boxOut, portsOn, r2 } from '../draw/shapes.js';
import { PRIMITIVES, drawPackGlyph, maxOf, safeNum, safePin, placeEdgeLabel } from '../typed/draw.js';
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
const tPlural = (k, w) => countOf(k, w);
const tNKind = n => (n && n.type ? kindWord(n.type) : 'Element');
const tEKind = e => (e && e.type ? kindWord(e.type) : 'Line');
const tEAria = (e, sL, tL) => {
  const lbl = e && typeof e.label === 'string' && e.label.trim() ? ` ${e.label.trim()}` : '';
  return `${tEKind(e)}${lbl} from ${sL} to ${tL}`;
};

const TECH_TONES = ['var(--um-chart-1, var(--um-cyan))', 'var(--um-chart-2, var(--um-green))', 'var(--um-chart-3, var(--um-violet))', 'var(--um-chart-4, var(--um-amber))', 'var(--um-chart-5, var(--um-rose))', 'var(--um-chart-6, var(--um-orange))'];
const tTone = (t, i = 0) =>
  typeof t === 'string' && /^(cyan|green|violet|amber|rose|orange|slate|fuchsia|accent)$/.test(t)
    ? `var(--um-${t})`
    : TECH_TONES[((i % TECH_TONES.length) + TECH_TONES.length) % TECH_TONES.length];

const TECH_IEC_COLORS = {
  red: 'var(--um-rose)',
  brown: 'var(--um-orange)',
  orange: 'var(--um-orange)',
  yellow: 'var(--um-amber)',
  green: 'var(--um-green)',
  blue: 'var(--um-cyan)',
  violet: 'var(--um-violet)',
  purple: 'var(--um-violet)',
  grey: 'var(--um-slate)',
  gray: 'var(--um-slate)',
  black: 'var(--um-text)',
  white: 'var(--um-muted)',
};
const tWireColor = (c, i = 0) => {
  const k = typeof c === 'string' ? c.trim().toLowerCase() : '';
  return TECH_IEC_COLORS[k] || tTone(null, i);
};

const TECH_CONN_PRIM = PRIMITIVES.chamferRect({ ch: 8, corners: ['tr', 'br'] });
const TECH_MOD_PRIM = PRIMITIVES.chamferRect({ ch: 7, corners: ['tl'] });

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

const techM_clamp01 = t => (t < 0 ? 0 : t > 1 ? 1 : t);
const techM_sty = (el, k, v) => { if (el && 'style' in el) /** @type {any} */ (el).style[k] = v; };
const techM_waapi = (el, frames, opts) => (el && typeof el.animate === 'function' ? el.animate(frames, opts) : null);
function techM_enter(svg, opts, duration = 420) {
  if (!svg || (opts && (opts.still || opts.seekMode))) return [];
  const anims = [];
  svg.querySelectorAll('.node,.family').forEach((el, i) => {
    const a = techM_waapi(el, [{ opacity: 0, transform: 'translateY(5px)' }, { opacity: 1, transform: 'none' }], { duration, delay: Math.min(i * 25, 340), easing: 'cubic-bezier(0.22,1,0.36,1)', fill: 'backwards' });
    if (a) anims.push(a);
  });
  return anims;
}
function techM_along(pts, u) {
  if (!pts || !pts.length) return null;
  if (pts.length === 1) return pts[0];
  let total = 0;
  const segs = [];
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i][0] - pts[i - 1][0], dy = pts[i][1] - pts[i - 1][1], l = Math.hypot(dx, dy);
    segs.push(l); total += l;
  }
  if (!total) return pts[0];
  let d = techM_clamp01(u) * total;
  for (let i = 0; i < segs.length; i++) {
    if (d <= segs[i] || i === segs.length - 1) {
      const f = segs[i] > 0 ? d / segs[i] : 0;
      return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f];
    }
    d -= segs[i];
  }
  return pts[pts.length - 1];
}
function techM_nbrInteract(svg, geo, targetId, active) {
  if (!svg) return;
  if (!active || !targetId) {
    svg.querySelectorAll('.node[data-id],.edge-g').forEach(el => {
      el.classList.remove('um-wave');
      techM_sty(el, 'opacity', '');
    });
    return;
  }
  const edges = (geo && geo.edges) || [];
  const nbrs = new Set([targetId]);
  edges.forEach(e => { if (e.from === targetId) nbrs.add(e.to); if (e.to === targetId) nbrs.add(e.from); });
  svg.querySelectorAll('.node[data-id]').forEach(el => {
    const id = el.getAttribute('data-id');
    el.classList.toggle('um-wave', id === targetId);
    techM_sty(el, 'opacity', nbrs.has(id) ? '1' : '0.32');
  });
  svg.querySelectorAll('.edge-g').forEach((el, i) => {
    const e = edges[i];
    techM_sty(el, 'opacity', e && (e.from === targetId || e.to === targetId) ? '1' : '0.22');
  });
}
function techM_setPlayhead(svg, x, y1, y2, show) {
  if (!svg || !svg.ownerDocument || typeof svg.ownerDocument.createElementNS !== 'function') return;
  let layer = svg.querySelector('.um-playhead-layer');
  if (!show) { if (layer && layer.parentNode) layer.parentNode.removeChild(layer); return; }
  const ns = 'http://www.w3.org/2000/svg';
  if (!layer) {
    layer = svg.ownerDocument.createElementNS(ns, 'g');
    layer.setAttribute('class', 'um-trip um-playhead-layer');
    layer.setAttribute('aria-hidden', 'true');
    const line = svg.ownerDocument.createElementNS(ns, 'line');
    line.setAttribute('class', 'um-playhead');
    const cap = svg.ownerDocument.createElementNS(ns, 'circle');
    cap.setAttribute('class', 'um-playhead-cap');
    cap.setAttribute('r', '4');
    layer.appendChild(line);
    layer.appendChild(cap);
    svg.appendChild(layer);
  }
  const line = layer.querySelector('.um-playhead'), cap = layer.querySelector('.um-playhead-cap');
  if (line) { line.setAttribute('x1', String(r2(x))); line.setAttribute('x2', String(r2(x))); line.setAttribute('y1', String(r2(y1))); line.setAttribute('y2', String(r2(y2))); }
  if (cap) { cap.setAttribute('cx', String(r2(x))); cap.setAttribute('cy', String(r2(y1))); }
}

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
    size: n => {
      const shaW = n.sha ? textW(n.sha, 9.5) + 8 : 0;
      return { w: Math.max(88, Math.min(184, Math.ceil(28 + shaW + textW(n.label, 11)))), h: 28 };
    },
    out: (n, d = 0) => {
      const cx = n.x + 14, cy = n.y + n.h / 2, r = (n.merge ? 8.5 : 7) + d;
      return `M${r2(cx - r)} ${r2(cy)}A${r2(r)} ${r2(r)} 0 1 0 ${r2(cx + r)} ${r2(cy)}A${r2(r)} ${r2(r)} 0 1 0 ${r2(cx - r)} ${r2(cy)}Z`;
    },
    face: n => [n.y, n.y + n.h],
    inset: () => 0,
    draw(n) {
      const tone = n.tone || 'var(--um-chart-1, var(--um-cyan))';
      const cx = r2(n.x + 14), cy = r2(n.y + n.h / 2);
      const r = n.merge ? 8.5 : 7;
      const dot = `<circle cx="${cx}" cy="${cy}" r="${r}" class="n-mask"/><circle cx="${cx}" cy="${cy}" r="${r}" class="n-body" fill="${n.merge ? 'var(--um-panel)' : tone}" stroke="${tone}" stroke-width="2"/>`
        + (n.merge
          ? `<circle cx="${cx}" cy="${cy}" r="4.2" class="n-accent" fill="${tone}" stroke="none"/>`
          : `<circle cx="${cx}" cy="${cy}" r="2.4" class="n-accent" fill="var(--um-panel)" stroke="none"/>`);
      let tag = '';
      if (n.tag) {
        const tw = Math.max(46, Math.ceil(textW(n.tag, 9) + 22));
        const tx = r2(n.x + 2), ty = r2(n.y - 18);
        tag = `<path d="M${tx} ${ty}H${r2(tx + tw - 6)}L${r2(tx + tw)} ${r2(ty + 7.5)}L${r2(tx + tw - 6)} ${r2(ty + 15)}H${tx}Z" fill="color-mix(in srgb, ${tone} 18%, var(--um-panel))" stroke="${tone}" stroke-width="1.1"/>`
          + drawPackGlyph('tag', tx + 3, ty + 2, 11, { color: tone })
          + `<text x="${r2(tx + 16)}" y="${r2(ty + 10.5)}" fill="${tone}" style="font:700 9px var(--um-mono, monospace)">${esc(n.tag)}</text>`;
      }
      const shaText = n.sha ? `${n.sha} ` : '';
      const shaSpan = n.sha ? `<tspan fill="var(--um-muted)" style="font:600 9.5px var(--um-mono, monospace)">${esc(shaText)}</tspan>` : '';
      const maxMsgW = Math.max(24, n.w - 28 - (n.sha ? textW(shaText, 9.5) : 0));
      return `<g class="node tech-commit" data-id="${esc(n.id)}" data-shape="tech-commit" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `${tag}${dot}`
        + `<text x="${r2(n.x + 26)}" y="${r2(cy + 3.5)}" class="n-label" fill="var(--um-text)" style="font:600 10.5px var(--um-mono, monospace)" data-o="${esc(n.id)}">${shaSpan}${esc(fit(n.label, 10.5, maxMsgW))}</text></g>`;
    },
  },
  'tech-card': {
    size: n => ({
      w: Math.max(128, Math.min(238, Math.ceil(Math.max(textW(n.label, 12), textW(n.sub || '', 10)) + (n.fanIn != null ? 54 : 26)))),
      h: n.cableSheath ? Math.max(54, Math.min(120, 16 + Math.max(1, n.wireCount || 1) * 16)) : n.sub ? 54 : 40,
    }),
    out: (n, d = 0) => (n.depCard ? TECH_MOD_PRIM.out(n, d) : boxOut(7)(n, d)),
    face: n => [n.y, n.y + n.h],
    inset: (n, side, t) => (n.depCard ? TECH_MOD_PRIM.inset(n, side, t) : 0),
    draw(n) {
      const tone = n.tone || 'var(--um-cyan)';
      if (n.waveSignal) {
        const py = r2(n.y + n.h / 2), px = r2(n.x + n.w - 6);
        return `<g class="node tech-card tech-signal" data-id="${esc(n.id)}" data-shape="tech-card" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
          + `<circle cx="${px}" cy="${py}" r="4.5" class="n-mask"/><circle cx="${px}" cy="${py}" r="4.5" class="n-body" fill="var(--um-panel)" stroke="${tone}" stroke-width="1.6"/>`
          + `<circle cx="${px}" cy="${py}" r="2" class="n-accent" fill="${tone}" stroke="none"/>`
          + `<text x="${r2(px - 10)}" y="${r2(py + 4)}" text-anchor="end" class="n-label" fill="var(--um-text)" style="font:600 11.5px var(--um-mono, monospace)" data-o="${esc(n.id)}">${esc(fit(n.label, 11.5, n.w - 18))}</text></g>`;
      }
      if (n.cableSheath) {
        const rx = Math.min(20, r2(n.h / 2));
        const bg = `color-mix(in srgb, ${tone} 12%, var(--um-panel))`;
        const cx = r2(n.x + n.w / 2);
        const wc = Math.max(1, n.wireCount || 1);
        const span = Math.max(16, n.h - 20);
        const coreDots = Array.from({ length: wc }, (_, k) => {
          const py = r2(n.y + 10 + ((k + 0.5) * span) / wc);
          return `<circle cx="${r2(n.x + 2)}" cy="${py}" r="2.2" fill="var(--um-panel)" stroke="${tone}" stroke-width="1.1"/><circle cx="${r2(n.x + n.w - 2)}" cy="${py}" r="2.2" fill="var(--um-panel)" stroke="${tone}" stroke-width="1.1"/>`;
        }).join('');
        const sub = n.sub ? `<text x="${cx}" y="${r2(n.y + n.h / 2 + 13)}" text-anchor="middle" class="n-sub" fill="var(--um-muted)" style="font:600 9.5px var(--um-mono, monospace)">${esc(fit(n.sub, 9.5, n.w - 28))}</text>` : '';
        return `<g class="node tech-card tech-cable" data-id="${esc(n.id)}" data-shape="tech-card" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
          + `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="${rx}" class="n-mask"/><rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="${rx}" class="n-body" fill="${bg}" stroke="${tone}"/>`
          + `<ellipse cx="${r2(n.x + 8)}" cy="${r2(n.y + n.h / 2)}" rx="5" ry="${r2(n.h / 2 - 4)}" fill="color-mix(in srgb, ${tone} 18%, var(--um-panel))" stroke="${tone}" stroke-width="1.2"/>`
          + coreDots
          + `<path d="M${r2(n.x + 18)} ${r2(n.y + n.h - 4)}H${r2(n.x + n.w - 18)}" class="n-det n-accent" stroke="${tone}" stroke-width="1.8" stroke-dasharray="4 3"/>`
          + `<text x="${cx}" y="${r2(n.y + n.h / 2 - (n.sub ? 3 : -4))}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:600 11.5px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 11.5, n.w - 30))}</text>${sub}</g>`;
      }
      const bg = `color-mix(in srgb, ${tone} 10%, var(--um-panel))`;
      const cx = r2(n.x + n.w / 2);
      const dOut = n.depCard ? TECH_MOD_PRIM.out(n, 0) : null;
      const halo = n.inCycle ? `<rect x="${r2(n.x - 4)}" y="${r2(n.y - 4)}" width="${r2(n.w + 8)}" height="${r2(n.h + 8)}" rx="10" fill="none" stroke="var(--um-rose)" stroke-width="1.5" stroke-dasharray="4 3"/>` : '';
      const tab = n.depCard ? `<rect x="${r2(n.x + 8)}" y="${r2(n.y - 6)}" width="34" height="8" rx="3" fill="${tone}" opacity="0.85"/>` : '';
      const fanBadge = n.fanIn != null && n.fanIn >= 2
        ? `<rect x="${r2(n.x + n.w - 34)}" y="${r2(n.y + 5)}" width="28" height="14" rx="7" class="n-det n-accent" fill="color-mix(in srgb, ${tone} 20%, var(--um-panel))" stroke="${tone}" stroke-width="1"/><text x="${r2(n.x + n.w - 20)}" y="${r2(n.y + 15)}" text-anchor="middle" fill="${tone}" style="font:700 8.5px var(--um-mono, monospace)">×${n.fanIn}</text>`
        : `<path d="M${r2(n.x + 8)} ${r2(n.y + 2)}H${r2(n.x + n.w - 8)}" class="n-det n-accent" stroke="${tone}" stroke-width="1.8"/>`;
      const sub = n.sub ? `<text x="${cx}" y="${r2(n.y + 40)}" text-anchor="middle" class="n-sub" fill="var(--um-muted)" style="font:500 10px var(--um-mono, monospace)">${esc(fit(n.sub, 10, n.w - 16))}</text>` : '';
      return `<g class="node tech-card" data-id="${esc(n.id)}" data-shape="tech-card" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + halo + tab
        + (dOut ? `<path d="${dOut}" class="n-mask"/><path d="${dOut}" class="n-body" fill="${bg}" stroke="${tone}"/>` : `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="7" class="n-mask"/><rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="7" class="n-body" fill="${bg}" stroke="${tone}"/>`)
        + fanBadge
        + `<text x="${r2(n.fanIn >= 2 ? n.x + 10 : cx)}" y="${r2(n.y + (n.sub ? 23 : n.h / 2 + 4))}" text-anchor="${n.fanIn >= 2 ? 'start' : 'middle'}" class="n-label" fill="var(--um-text)" style="font:600 12px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 12, n.w - (n.fanIn >= 2 ? 48 : 16)))}</text>${sub}</g>`;
    },
  },
  'tech-bit': {
    size: n => ({ w: Math.max(24, n.w || 64), h: Math.max(36, n.h || 44) }),
    out: boxOut(3),
    face: n => [n.y, n.y + n.h],
    inset: () => 0,
    draw(n) {
      const tone = n.tone || 'var(--um-cyan)';
      const tintPct = n.alt ? 16 : 9;
      const bg = `color-mix(in srgb, ${tone} ${tintPct}%, var(--um-panel))`;
      const cx = r2(n.x + n.w / 2);
      const bitSpan = n.bits != null ? `${n.bits}b` : '';
      const chipW = Math.min(n.w - 4, Math.max(20, Math.ceil(textW(bitSpan, 8.5) + 8)));
      let bodyEl;
      if (n.truncated) {
        const z = 4;
        const p = `M${r2(n.x)} ${r2(n.y)}H${r2(n.x + n.w - z)}L${r2(n.x + n.w)} ${r2(n.y + n.h * 0.25)}L${r2(n.x + n.w - z)} ${r2(n.y + n.h * 0.5)}L${r2(n.x + n.w)} ${r2(n.y + n.h * 0.75)}L${r2(n.x + n.w - z)} ${r2(n.y + n.h)}H${r2(n.x)}Z`;
        bodyEl = `<path d="${p}" class="n-mask"/><path d="${p}" class="n-body" fill="${bg}" stroke="${tone}"/>`;
      } else {
        bodyEl = `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="3" class="n-mask"/><rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="3" class="n-body" fill="${bg}" stroke="${tone}"/>`;
      }
      const chip = bitSpan && n.w >= 34
        ? `<rect x="${r2(n.x + n.w - chipW - 3)}" y="${r2(n.y + n.h - 14)}" width="${chipW}" height="12" rx="3" fill="var(--um-panel)" stroke="${tone}" stroke-width="0.8"/><text x="${r2(n.x + n.w - chipW / 2 - 3)}" y="${r2(n.y + n.h - 5)}" text-anchor="middle" class="n-sub" fill="${tone}" style="font:700 8.5px var(--um-mono, monospace)">${esc(bitSpan)}</text>`
        : '';
      return `<g class="node tech-bit" data-id="${esc(n.id)}" data-shape="tech-bit" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)} (${bitSpan})</title>`
        + bodyEl
        + `<path d="M${r2(n.x + 2)} ${r2(n.y + 1.5)}H${r2(n.x + n.w - 4)}" class="n-det n-accent" stroke="${tone}" stroke-width="2"/>`
        + `<text x="${cx}" y="${r2(n.y + 19)}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:600 11px var(--um-mono, monospace)" data-o="${esc(n.id)}">${esc(fit(n.label, 11, n.w - 8))}</text>`
        + chip + `</g>`;
    },
  },
  'tech-connector': {
    size: n => {
      const pins = T_ARR(n.pins);
      const rows = Math.max(1, pins.length);
      const maxPin = pins.reduce((m, p) => Math.max(m, textW(String(p), 10)), 0);
      return {
        w: Math.max(146, Math.min(228, Math.ceil(Math.max(textW(n.label, 12), maxPin + 42) + 26))),
        h: 32 + rows * 18 + 8,
      };
    },
    out: (n, d = 0) => TECH_CONN_PRIM.out(n, d),
    face: n => TECH_CONN_PRIM.face(n),
    inset: (n, side, t) => TECH_CONN_PRIM.inset(n, side, t),
    draw(n) {
      const tone = n.tone || 'var(--um-cyan)';
      const bg = `color-mix(in srgb, ${tone} 10%, var(--um-panel))`;
      const pins = T_ARR(n.pins);
      const dOut = TECH_CONN_PRIM.out(n, 0);
      const pinRows = pins.map((p, i) => {
        const py = r2(n.y + 32 + i * 18);
        const cy = r2(py + 9);
        return `<line x1="${n.x}" y1="${py}" x2="${n.x + n.w}" y2="${py}" stroke="var(--um-border)"/>`
          + `<circle cx="${r2(n.x + n.w - 4)}" cy="${cy}" r="3.2" fill="var(--um-panel)" stroke="${tone}" stroke-width="1.4"/>`
          + `<circle cx="${r2(n.x + 4)}" cy="${cy}" r="3.2" fill="var(--um-panel)" stroke="${tone}" stroke-width="1.4"/>`
          + `<text x="${r2(n.x + 12)}" y="${r2(py + 12.5)}" fill="var(--um-muted)" style="font:700 9px var(--um-mono, monospace)">${i + 1}</text>`
          + `<text x="${r2(n.x + 26)}" y="${r2(py + 12.5)}" fill="var(--um-text)" style="font:500 10px var(--um-mono, monospace)">${esc(fit(String(p), 10, n.w - 42))}</text>`;
      }).join('');
      return `<g class="node tech-connector" data-id="${esc(n.id)}" data-shape="tech-connector" tabindex="-1" role="img" aria-label="${esc(n.aria)}"><title>${esc(n.label)}</title>`
        + `<path d="${dOut}" class="n-mask"/><path d="${dOut}" class="n-body" fill="${bg}" stroke="${tone}"/>`
        + `<path d="M${r2(n.x + 1.5)} ${r2(n.y + 2)}H${r2(n.x + n.w - 10)}" class="n-det n-accent" stroke="${tone}" stroke-width="2.4"/>`
        + `<text x="${r2(n.x + n.w / 2)}" y="${r2(n.y + 21)}" text-anchor="middle" class="n-label" fill="var(--um-text)" style="font:700 12px var(--um-sans, sans-serif)" data-o="${esc(n.id)}">${esc(fit(n.label, 12, n.w - 22))}</text>${pinRows}</g>`;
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
  const colPitch = 196, lanePitch = 72, padX = 110, padY = 56;
  const nodes = commits.map((c, idx) => {
    const p = T_P(c), br = String(p.branch || 'main'), lane = laneOf.get(br) || 0;
    const pin = Array.isArray(pos[c.id]) ? pos[c.id] : null;
    const col = pin ? pin[0] : idx;
    const row = pin ? pin[1] : lane;
    const tag = T_HAS(p.tag) ? String(p.tag) : T_ARR(p.tags).length ? String(p.tags[0]) : undefined;
    const sha = T_HAS(p.sha) ? String(p.sha).slice(0, 7) : undefined;
    const d = {
      id: c.id,
      label: tName(c),
      type: c.type || 'tech.Commit',
      k: 'file',
      shape: 'tech-commit',
      tone: tTone(p.tone, lane),
      merge: p.type === 'merge',
      tag,
      sha,
      col,
      row,
      aria: `${tNKind(c)} ${tName(c)} on ${br}${tag ? ` (${tag})` : ''}`,
    };
    const sz = SHAPE['tech-commit'].size(d);
    const x = down ? padX + row * 196 : padX + col * colPitch;
    const y = down ? padY + col * 64 : padY + row * lanePitch;
    return { ...d, ...sz, x: r2(x), y: r2(y) };
  });
  const byId = idTable();
  nodes.forEach(n => { byId[n.id] = n; });
  const rawEdges = I.lines.length
    ? I.lines
    : commits.slice(1).map((c, i) => ({ id: `git-${i}`, type: 'tech.Parent', from: commits[i].id, to: c.id }));
  const segHitsBox = (a, b, r, pad = 3) => {
    const rx0 = r.x - pad, ry0 = r.y - pad, rx1 = r.x + r.w + pad, ry1 = r.y + r.h + pad;
    if (Math.max(a[0], b[0]) <= rx0 || Math.min(a[0], b[0]) >= rx1 || Math.max(a[1], b[1]) <= ry0 || Math.min(a[1], b[1]) >= ry1) return false;
    if (Math.abs(a[0] - b[0]) < 1e-6 || Math.abs(a[1] - b[1]) < 1e-6) return true;
    let t0 = 0, t1 = 1;
    const dx = b[0] - a[0], dy = b[1] - a[1];
    for (const [P, Q] of [[-dx, a[0] - rx0], [dx, rx1 - a[0]], [-dy, a[1] - ry0], [dy, ry1 - a[1]]]) {
      const t = Q / P;
      if (P < 0) { if (t > t0) t0 = t; } else if (t < t1) t1 = t;
    }
    return t0 < t1;
  };
  const hitsNode = (pts, s, t) => nodes.some(o => o !== s && o !== t && pts.some((_, k) => k > 0 && segHitsBox(pts[k - 1], pts[k], o, 3)));
  const cubicPts = (ax, ay, c1x, c1y, c2x, c2y, bx, by) => Array.from({ length: 9 }, (_, k) => {
    const u = k / 8, mu = 1 - u;
    return [
      r2(mu * mu * mu * ax + 3 * mu * mu * u * c1x + 3 * mu * u * u * c2x + u * u * u * bx),
      r2(mu * mu * mu * ay + 3 * mu * mu * u * c1y + 3 * mu * u * u * c2y + u * u * u * by),
    ];
  });
  const edges = rawEdges.filter(e => byId[e.from] && byId[e.to]).map((e, ei) => {
    const s = byId[e.from], t = byId[e.to];
    const rebase = e.type === 'tech.Rebase';
    const merge = e.type === 'tech.Merge';
    const scx = r2(s.x + 14), scy = r2(s.y + s.h / 2), sr = s.merge ? 8.5 : 7;
    const tcx = r2(t.x + 14), tcy = r2(t.y + t.h / 2), tr = t.merge ? 8.5 : 7;
    const x0 = down ? scx : r2(scx + sr), y0 = down ? r2(scy + sr) : scy;
    const x1 = down ? tcx : r2(tcx - tr), y1 = down ? r2(tcy - tr) : tcy;
    const diffLane = down ? Math.abs(x0 - x1) > 0.5 : Math.abs(y0 - y1) > 0.5;
    let pts;
    if (!diffLane) {
      pts = [[x0, y0], [x1, y1]];
      if (hitsNode(pts, s, t)) {
        for (const off of [28, -28, 44, -44]) {
          const cand = down
            ? [[x0, y0], [r2(x0 + off), r2(y0 + 18)], [r2(x1 + off), r2(y1 - 18)], [x1, y1]]
            : [[x0, y0], [r2(x0 + 18), r2(y0 - off)], [r2(x1 - 18), r2(y1 - off)], [x1, y1]];
          if (!hitsNode(cand, s, t)) { pts = cand; break; }
        }
      }
    } else {
      const c1 = down ? [x0, (y0 + y1) / 2] : [(x0 + x1) / 2, y0];
      const c2 = down ? [x1, (y0 + y1) / 2] : [(x0 + x1) / 2, y1];
      pts = cubicPts(x0, y0, c1[0], c1[1], c2[0], c2[1], x1, y1);
      if (hitsNode(pts, s, t)) {
        const cands = down
          ? [
            // delayed turn along source rail past intermediate nodes
            ...(y1 - 68 > y0 + 12 ? [[[x0, y0], ...cubicPts(x0, Math.max(y0, y1 - 74), x0, (Math.max(y0, y1 - 74) + y1) / 2, x1, (Math.max(y0, y1 - 74) + y1) / 2, x1, y1)]] : []),
            // early turn onto target rail
            ...(y0 + 68 < y1 - 12 ? [[...cubicPts(x0, y0, x0, (y0 + Math.min(y1, y0 + 74)) / 2, x1, (y0 + Math.min(y1, y0 + 74)) / 2, x1, Math.min(y1, y0 + 74)), [x1, y1]]] : []),
            [[x0, y0], [r2(x0 + 30 + ei * 8), y0], [r2(x0 + 30 + ei * 8), y1], [x1, y1]],
          ]
          : [
            // delayed turn: stay on source branch rail until close to target commit (ideal for merges)
            ...(x1 - 68 > x0 + 12 ? [[[x0, y0], ...cubicPts(Math.max(x0, x1 - 74), y0, (Math.max(x0, x1 - 74) + x1) / 2, y0, (Math.max(x0, x1 - 74) + x1) / 2, y1, x1, y1)]] : []),
            // early turn: branch immediately from source onto target branch rail
            ...(x0 + 68 < x1 - 12 ? [[...cubicPts(x0, y0, (x0 + Math.min(x1, x0 + 74)) / 2, y0, (x0 + Math.min(x1, x0 + 74)) / 2, y1, Math.min(x1, x0 + 74), y1), [x1, y1]]] : []),
            // tight elbow just left of target into outer channel
            [[x0, y0], [r2(Math.max(x0 + 12, tcx - 24)), y0], [r2(Math.max(x0 + 12, tcx - 24)), y1], [x1, y1]],
          ];
        const clean = cands.find(c => !hitsNode(c, s, t));
        if (clean) pts = clean;
      }
    }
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
  edges.forEach(e => (e.pts || []).forEach(p => { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }));
  const bounds = nodes.length ? { x: r2(x0 - 80), y: r2(y0 - 32), w: r2(x1 - x0 + 110), h: r2(y1 - y0 + 64) } : { x: 0, y: 0, w: 360, h: 200 };
  edges.forEach(e => placeEdgeLabel(e, nodes, edges, bounds));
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
      tLegend('Commit', 'metro commit dot on rail', '<line x1="2" y1="8" x2="26" y2="8" stroke="var(--um-chart-1, var(--um-cyan))" stroke-width="2"/><circle cx="14" cy="8" r="4.5" fill="var(--um-chart-1, var(--um-cyan))"/>'),
      tLegend('Merge', 'double-ring branch merge', '<circle cx="14" cy="8" r="5" fill="var(--um-panel)" stroke="var(--um-green)" stroke-width="1.8"/><circle cx="14" cy="8" r="2.5" fill="var(--um-green)"/>'),
      tLegend('Rebase', 'rebased history', '<path d="M2 8H24M19 4L25 8L19 12" fill="none" stroke="var(--um-violet)" stroke-dasharray="3 2" stroke-width="1.5"/>'),
    ],
    git: { branches, down, padX, padY, lanePitch, minX: bounds.x + 12, maxX: bounds.x + bounds.w - 12, bounds },
  };
  return tSnapGeo(geo, tGrid(model, view));
}

function gitDraw(g) {
  const gt = g.git;
  if (!gt) return { under: '', over: '' };
  const rails = gt.branches.map((br, i) => {
    const tone = tTone(null, i);
    if (gt.down) {
      const x = r2(gt.padX + i * 196 + 14);
      return `<line x1="${x}" y1="${gt.bounds.y + 24}" x2="${x}" y2="${gt.bounds.y + gt.bounds.h - 10}" stroke="${tone}" stroke-opacity="0.35" stroke-width="2.2"/>`
        + `<rect x="${r2(x - 28)}" y="${gt.bounds.y + 4}" width="56" height="16" rx="8" fill="color-mix(in srgb, ${tone} 14%, var(--um-panel))" stroke="${tone}" stroke-width="1"/>`
        + `<text x="${x}" y="${gt.bounds.y + 15}" text-anchor="middle" fill="${tone}" style="font:700 9.5px var(--um-mono, monospace)">${esc(br)}</text>`;
    }
    const y = r2(gt.padY + i * gt.lanePitch + 14);
    const bw = Math.max(42, Math.ceil(textW(br, 9.5) + 14));
    return `<line x1="${gt.minX + bw + 6}" y1="${y}" x2="${gt.maxX}" y2="${y}" stroke="${tone}" stroke-opacity="0.35" stroke-width="2.2"/>`
      + `<rect x="${gt.minX}" y="${r2(y - 9)}" width="${bw}" height="18" rx="9" fill="color-mix(in srgb, ${tone} 14%, var(--um-panel))" stroke="${tone}" stroke-width="1"/>`
      + `<text x="${r2(gt.minX + bw / 2)}" y="${r2(y + 3.5)}" text-anchor="middle" fill="${tone}" style="font:700 9.5px var(--um-mono, monospace)">${esc(br)}</text>`;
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
  motion: {
    archetype: 'timeline-sweep',
    controls: ['replay'],
    enter(svg, _geo, opts) { return techM_enter(svg, opts, 420); },
    interact: techM_nbrInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = techM_clamp01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
      const order = new Map(nodes.map((n, i) => [n.id, i / Math.max(1, nodes.length)]));
      const byId = new Map(nodes.map(n => [n.id, n]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const p = order.get(el.getAttribute('data-id')) || 0;
        const f = reset ? 1 : techM_clamp01((u - p * 0.65) / 0.3);
        techM_sty(el, 'opacity', String(r2(reset ? 1 : 0.18 + 0.82 * f)));
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const e = edges[i], s = e && byId.get(e.from);
        const p = s && order.has(s.id) ? order.get(s.id) : (i / Math.max(1, edges.length));
        const f = reset ? 1 : techM_clamp01((u - p * 0.65) / 0.3);
        techM_sty(el, 'opacity', String(r2(reset ? 1 : 0.15 + 0.85 * f)));
      });
    },
    story(model, viewId) {
      const I = tIndex(model, tView(model, viewId));
      if (!I.ids.length) return null;
      const merges = I.ids.filter(id => T_P(I.N.get(id)).commitType === 'merge' || T_P(I.N.get(id)).type === 'merge');
      const tagged = I.ids.filter(id => T_HAS(T_P(I.N.get(id)).tag));
      const base = I.ids.filter(id => !merges.includes(id));
      const steps = [
        base.length ? { focus: base.slice(0, 3), title: 'Branch History & Commits', caption: `${tPlural(base.length, 'commit')} forming repository timeline.` } : null,
        merges.length ? { focus: merges, title: 'Branch Merges', caption: `${tPlural(merges.length, 'merge commit')} integrating feature lines.` } : null,
        tagged.length ? { focus: tagged, title: 'Tagged Releases', caption: `${tPlural(tagged.length, 'tagged milestone')} marked along the graph.` } : null,
      ].filter(Boolean);
      if (!steps.length) return null;
      return { id: `${viewId || 'git'}-replay`, title: 'Git Commit History', steps };
    },
  },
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
      depCard: true,
      inCycle: inCyc,
      fanIn: fi,
      layer: T_P(n).layer,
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
  const layerBands = new Map();
  g.nodes.forEach(n => {
    const key = n.layer || `L${n.col ?? 0}`;
    const cur = layerBands.get(key) || { name: key, x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    cur.x0 = Math.min(cur.x0, n.x - 12); cur.y0 = Math.min(cur.y0, n.y - 20);
    cur.x1 = Math.max(cur.x1, n.x + n.w + 12); cur.y1 = Math.max(cur.y1, n.y + n.h + 12);
    layerBands.set(key, cur);
  });
  const out = {
    ...g,
    groups: [],
    order: [...nodes.map(n => n.id), ...edges.map(e => e.id)],
    slots: g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) })),
    legend: [
      tLegend('Module', 'fan-in / fan-out metrics', '<rect x="3" y="3" width="22" height="10" rx="2" fill="var(--um-cyan-f)" stroke="var(--um-cyan)"/>'),
      tLegend('Cycle edge', 'strongly connected cycle', '<path d="M2 8H24M19 4L25 8L19 12" fill="none" stroke="var(--um-rose)" stroke-dasharray="3 2" stroke-width="1.5"/>'),
    ],
    depBands: [...layerBands.values()],
  };
  return tSnapGeo(out, tGrid(model, view));
}

function depDraw(g) {
  const bands = g.depBands;
  if (!bands || !bands.length) return { under: '', over: '' };
  const svg = bands.map((b, i) => {
    const tone = tTone(null, i);
    return `<rect x="${r2(b.x0)}" y="${r2(b.y0)}" width="${r2(b.x1 - b.x0)}" height="${r2(b.y1 - b.y0)}" rx="8" fill="color-mix(in srgb, ${tone} 4%, transparent)" stroke="var(--um-border)" stroke-dasharray="4 4"/>`
      + `<text x="${r2(b.x0 + 8)}" y="${r2(b.y0 + 12)}" fill="var(--um-dim)" style="font:700 8.5px var(--um-mono, monospace)">${esc(b.name.toUpperCase())}</text>`;
  }).join('');
  return { under: `<g class="tech-dep-layers">${svg}</g>`, over: '' };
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
  draw: depDraw,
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
  motion: {
    archetype: 'topology-pulse',
    enter(svg, _geo, opts) { return techM_enter(svg, opts, 420); },
    interact(svg, geo, targetId, active) {
      if (!svg) return;
      if (!active || !targetId) {
        svg.querySelectorAll('.node[data-id],.edge-g').forEach(el => {
          el.classList.remove('um-wave');
          techM_sty(el, 'opacity', '');
        });
        return;
      }
      const edges = (geo && geo.edges) || [];
      const nbrs = new Set([targetId]);
      edges.forEach(e => { if (e.from === targetId) nbrs.add(e.to); if (e.to === targetId) nbrs.add(e.from); });
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const id = el.getAttribute('data-id');
        el.classList.toggle('um-wave', id === targetId);
        techM_sty(el, 'opacity', nbrs.has(id) ? '1' : '0.3');
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const e = edges[i];
        techM_sty(el, 'opacity', e && (e.from === targetId || e.to === targetId) ? '1' : '0.2');
      });
    },
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = techM_clamp01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [], edges = (geo && geo.edges) || [];
      const byId = new Map(nodes.map(n => [n.id, n]));
      const order = new Map(nodes.map((n, i) => [n.id, i / Math.max(1, nodes.length)]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const n = byId.get(el.getAttribute('data-id'));
        const p = n && order.has(n.id) ? order.get(n.id) : 0;
        const f = reset ? 1 : techM_clamp01((u - p * 0.55) / 0.35);
        el.classList.toggle('um-wave', !reset && Boolean(n && n.inCycle && u > 0.25));
        techM_sty(el, 'opacity', String(r2(reset ? 1 : 0.25 + 0.75 * f)));
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const e = edges[i];
        const f = reset ? 1 : techM_clamp01((u - (i / Math.max(1, edges.length)) * 0.5) / 0.38);
        el.classList.toggle('um-attack-edge', !reset && Boolean(e && e.style === 'security' && u > 0.35));
        techM_sty(el, 'opacity', String(r2(reset ? 1 : 0.2 + 0.8 * f)));
      });
    },
  },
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
    const bits = Math.round(safeNum(p.bits, 8, 1, 256));
    let startBit = p.offset != null && Number.isFinite(Number(p.offset)) ? Math.round(safeNum(p.offset, cursor, 0, 2048)) : cursor;
    const clashes = sb => {
      const r0 = Math.floor(sb / bitsPerRow), c0 = sb % bitsPerRow, d0 = Math.min(bits, bitsPerRow - c0);
      return placements.some(pl => pl.row === r0 && c0 < pl.bitCol + pl.drawBits && pl.bitCol < c0 + d0);
    };
    while (clashes(startBit) && startBit < 2048) startBit++;
    cursor = Math.min(2048, Math.max(cursor, startBit + bits));
    const row = Math.floor(startBit / bitsPerRow);
    const bitCol = startBit % bitsPerRow;
    const drawBits = Math.min(bits, bitsPerRow - bitCol);
    const autoX = down ? padX + row * colW : padX + bitCol * bitW;
    const autoY = down ? padY + bitCol * bitW : padY + row * rowH;
    const w = down ? 116 : drawBits * bitW;
    const h = down ? drawBits * bitW : 44;
    const pin = safePin(pos[id], -200, 200);
    const x = Array.isArray(pin) ? autoX + pin[0] * 18 : pin ? pin.x : autoX;
    const y = Array.isArray(pin) ? autoY + pin[1] * 16 : pin ? pin.y : autoY;
    const d = {
      id, label: tName(n), bits, offset: startBit, type: n.type || 'tech.Field', k: 'file', shape: 'tech-bit',
      alt: idx % 2 === 1,
      truncated: p.variable === true || p.truncated === true || bits > bitsPerRow - bitCol,
      tone: tTone(p.tone, idx), w: r2(w), h: r2(h), x: r2(x), y: r2(y), col: down ? row : bitCol, row: down ? bitCol : row,
      aria: `${tNKind(n)} ${tName(n)}, ${bits} bits at offset ${startBit}`,
    };
    nodes.push(d);
    placements.push({ row, bitCol, drawBits, startBit, bits });
  });
  const totalRows = Math.max(1, maxOf(placements.map(pl => Math.floor(pl.startBit / bitsPerRow) + 1), 1));
  const byId = idTable();
  nodes.forEach(n => { byId[n.id] = n; });
  const edges = I.lines.filter(e => byId[e.from] && byId[e.to]).map((e, ei) => {
    const s = byId[e.from], t = byId[e.to];
    const lbl = T_HAS(e.label) ? String(e.label).trim() : undefined;
    let pts, fs, ts;
    if (!down) {
      const sTop = Math.abs(s.y - padY) < 4, tTop = Math.abs(t.y - padY) < 4;
      const lastY = padY + (totalRows - 1) * rowH;
      const sBot = Math.abs(s.y - lastY) < 4, tBot = Math.abs(t.y - lastY) < 4;
      const sCx = r2(s.x + s.w / 2), tCx = r2(t.x + t.w / 2);
      if (sTop && tTop) {
        const yBus = r2(padY - 38 - (ei % 4) * 18);
        pts = [[sCx, r2(s.y)], [sCx, yBus], [tCx, yBus], [tCx, r2(t.y)]];
        fs = 'T'; ts = 'T';
      } else if (sBot && tBot) {
        const yBus = r2(padY + totalRows * rowH + 14 + (ei % 4) * 18);
        pts = [[sCx, r2(s.y + s.h)], [sCx, yBus], [tCx, yBus], [tCx, r2(t.y + t.h)]];
        fs = 'B'; ts = 'B';
      } else {
        const xBus = r2(padX + bitsPerRow * bitW + 22 + (ei % 4) * 18);
        const sy = r2(s.y + s.h / 2), ty = r2(t.y + t.h / 2);
        pts = [[r2(s.x + s.w), sy], [xBus, sy], [xBus, ty], [r2(t.x + t.w), ty]];
        fs = 'R'; ts = 'R';
      }
    } else {
      const sCx = r2(s.x + s.w), sy = r2(s.y + s.h / 2);
      const tCx = r2(t.x + t.w), ty = r2(t.y + t.h / 2);
      const xBus = r2(Math.max(sCx, tCx) + 22 + (ei % 4) * 18);
      pts = [[sCx, sy], [xBus, sy], [xBus, ty], [tCx, ty]];
      fs = 'R'; ts = 'R';
    }
    return { ...e, _id: e.id, s, t, p1: pts[0], p2: pts[pts.length - 1], fs, ts, pts, label: lbl, end: { from: 'none', to: 'arrow' }, aria: tEAria(e, s.label, t.label) };
  });
  let x0 = 16, y0 = 16;
  let x1 = down ? padX + totalRows * colW + 24 : padX + bitsPerRow * bitW + 24;
  let y1 = down ? padY + bitsPerRow * bitW + 24 : padY + totalRows * rowH + 24;
  nodes.forEach(n => { x0 = Math.min(x0, n.x - 16); y0 = Math.min(y0, n.y - 16); x1 = Math.max(x1, n.x + n.w + 24); y1 = Math.max(y1, n.y + n.h + 24); });
  edges.forEach(e => (e.pts || []).forEach(p => { x0 = Math.min(x0, p[0] - 18); y0 = Math.min(y0, p[1] - 18); x1 = Math.max(x1, p[0] + 18); y1 = Math.max(y1, p[1] + 18); }));
  const bounds = { x: r2(x0), y: r2(y0), w: r2(x1 - x0), h: r2(y1 - y0) };
  edges.forEach(e => placeEdgeLabel(e, nodes, edges, bounds));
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
    const xLine = r2(pk.padX + i * pk.bitW);
    const major = i % 8 === 0 || i === pk.bitsPerRow - 1;
    const tickLine = `<line x1="${xLine}" y1="${pk.padY - (major ? 8 : 4)}" x2="${xLine}" y2="${pk.padY - 1}" stroke="var(--um-border-2)" stroke-width="${major ? 1.2 : 0.7}"/>`;
    return tickLine + (major
      ? `<text x="${x}" y="${pk.padY - 10}" text-anchor="middle" fill="var(--um-muted)" style="font:600 9px var(--um-mono, monospace)">${i}</text>` : '');
  }).join('');
  const endRule = `<line x1="${r2(pk.padX)}" y1="${pk.padY - 1}" x2="${r2(pk.padX + pk.bitsPerRow * pk.bitW)}" y2="${pk.padY - 1}" stroke="var(--um-border-2)" stroke-width="1"/>`;
  const offsets = Array.from({ length: pk.totalRows }, (_, r) => {
    const y = r2(pk.padY + r * pk.rowH + 26);
    const byteOff = `0x${((r * pk.bitsPerRow) >> 3).toString(16).padStart(2, '0')}`;
    return `<text x="${pk.padX - 10}" y="${y}" text-anchor="end" fill="var(--um-muted)" style="font:600 10px var(--um-mono, monospace)">${byteOff}</text>`;
  }).join('');
  return { under: `<g class="packet-ruler">${endRule}${ticks}${offsets}</g>`, over: '' };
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
  layout: { run: packetLayout, rank: false, pins: false }, // pins: false: a field's place is its bit offset and width; a pin moved it 18 px a column off its bits (a drag is put back)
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
  motion: {
    archetype: 'sequence-cascade',
    enter(svg, _geo, opts) { return techM_enter(svg, opts, 400); },
    interact: techM_nbrInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = techM_clamp01(t), reset = u >= 0.999;
      const nodes = (geo && geo.nodes) || [];
      const order = new Map(nodes.map((n, i) => [n.id, i / Math.max(1, nodes.length)]));
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const p = order.get(el.getAttribute('data-id')) || 0;
        const f = reset ? 1 : techM_clamp01((u - p * 0.65) / 0.3);
        techM_sty(el, 'opacity', String(r2(reset ? 1 : 0.22 + 0.78 * f)));
      });
    },
  },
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
  const maxTicks = Math.max(4, maxOf(sigs.map(s => expandWave(T_P(s).wave || '01').length), 4));
  const nodes = [];
  const waves = [];
  sigs.forEach((s, idx) => {
    const p = T_P(s), tokens = expandWave(p.wave || 'p..'), data = T_ARR(p.data);
    const autoY = padY + idx * laneH;
    const pin = safePin(pos[s.id], -500, 500);
    const x = Array.isArray(pin) ? padX + pin[0] * 24 : pin ? pin.x : padX;
    const y = Array.isArray(pin) ? r2(autoY + 4 + pin[1] * 16) : pin ? pin.y : r2(autoY + 4);
    const waveY = Array.isArray(pin) ? r2(autoY + pin[1] * 16) : pin ? pin.y - 4 : autoY;
    const tone = tTone(p.tone, idx);
    nodes.push({
      id: s.id, label: tName(s), type: s.type || 'tech.Signal', k: 'file', shape: 'tech-card', waveSignal: true, tone,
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
    const x1 = r2((sw ? sw.startX : padX + labelW) + safeNum(ep.fromTick, 1, 0, maxTicks) * tickW);
    const x2 = r2((tw ? tw.startX : padX + labelW) + safeNum(ep.toTick, 2, 0, maxTicks) * tickW);
    const y1 = r2(s.y + s.h / 2), y2 = r2(t.y + t.h / 2);
    const midX = r2(Math.max(x1, x2) + (Math.abs(x2 - x1) < 8 ? 22 : 0));
    const pts = Math.abs(x2 - x1) < 8
      ? [[x1, y1], [midX, r2((y1 + y2) / 2)], [x2, y2]]
      : [[x1, y1], [r2((x1 + x2) / 2), y1], [r2((x1 + x2) / 2), y2], [x2, y2]];
    return {
      ...e,
      _id: e.id,
      s,
      t,
      p1: [x1, y1],
      p2: [x2, y2],
      fs: 'R',
      ts: 'L',
      pts,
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
  const defs = `<defs><pattern id="wd-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="var(--um-muted)" stroke-width="1.3" opacity="0.5"/></pattern></defs>`;
  const gridX = Array.from({ length: maxTicks + 1 }, (_, i) => {
    const x = r2(padX + labelW + i * tickW);
    return `<line x1="${x}" y1="${padY - 12}" x2="${x}" y2="${padY + waves.length * laneH}" stroke="var(--um-border)" stroke-dasharray="3 3"/>`
      + (i < maxTicks ? `<text x="${r2(x + tickW / 2)}" y="${padY - 16}" text-anchor="middle" fill="var(--um-muted)" style="font:600 9.5px var(--um-mono, monospace)">t${i}</text>` : '');
  }).join('');
  const paths = waves.map(w => {
    const top = w.y + 8, bot = w.y + 34, mid = w.y + 21;
    let d = '', bus = '', hatch = '', zLines = '', pips = '', di = 0, labels = '';
    w.tokens.forEach((tok, i) => {
      const x0 = r2(w.startX + i * tickW), xm = r2(x0 + tickW / 2), x1 = r2(x0 + tickW);
      if (tok === 'p' || tok === 'P') {
        d += `M${x0} ${bot}V${top}H${xm}V${bot}H${x1}`;
        pips += `<polygon points="${x0},${r2(mid - 3.5)} ${r2(x0 - 3)},${r2(mid + 2.5)} ${r2(x0 + 3)},${r2(mid + 2.5)}" class="n-accent" fill="${w.tone}"/>`;
      } else if (tok === 'n' || tok === 'N') {
        d += `M${x0} ${top}V${bot}H${xm}V${top}H${x1}`;
        pips += `<polygon points="${x0},${r2(mid + 3.5)} ${r2(x0 - 3)},${r2(mid - 2.5)} ${r2(x0 + 3)},${r2(mid - 2.5)}" class="n-accent" fill="${w.tone}"/>`;
      } else if (tok === '1' || tok === 'h' || tok === 'H') {
        d += `${i ? `L${x0} ${top}` : `M${x0} ${top}`}H${x1}`;
      } else if (tok === '0' || tok === 'l' || tok === 'L') {
        d += `${i ? `L${x0} ${bot}` : `M${x0} ${bot}`}H${x1}`;
      } else if (tok === '=' || /^[2-9]$/.test(tok)) {
        const lbl = w.data[di] != null ? String(w.data[di]) : '';
        if (i === 0 || w.tokens[i - 1] !== tok) di++;
        const seg = `M${x0} ${mid}L${x0 + 6} ${top}H${x1 - 6}L${x1} ${mid}L${x1 - 6} ${bot}H${x0 + 6}Z`;
        bus += `<path d="${seg}" fill="color-mix(in srgb, ${w.tone} 14%, var(--um-panel))" stroke="${w.tone}" stroke-width="1.6" stroke-linejoin="round"/>`;
        if (lbl) labels += `<text x="${xm}" y="${mid + 4}" text-anchor="middle" fill="var(--um-text)" style="font:600 10px var(--um-mono, monospace)">${esc(fit(lbl, 10, tickW - 10))}</text>`;
      } else if (tok === 'x' || tok === 'X') {
        hatch += `<rect x="${x0}" y="${top}" width="${tickW}" height="${r2(bot - top)}" fill="url(#wd-hatch)" stroke="var(--um-muted)" stroke-width="0.8"/>`;
      } else if (tok === 'z' || tok === 'Z') {
        zLines += `<line x1="${x0}" y1="${mid}" x2="${x1}" y2="${mid}" stroke="${w.tone}" stroke-width="1.6" stroke-dasharray="4 3"/>`;
      } else {
        d += `M${x0} ${mid}H${x1}`;
      }
    });
    return `${hatch}${bus}${zLines}<path d="${d}" fill="none" stroke="${w.tone}" stroke-width="1.8" stroke-linejoin="round"/>${pips}${labels}`;
  }).join('');
  return { under: `<g class="wavedrom">${defs}${gridX}${paths}</g>`, over: '' };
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
  motion: {
    archetype: 'sequence-cascade',
    controls: ['playhead'],
    enter(svg, _geo, opts) { return techM_enter(svg, opts, 420); },
    interact: techM_nbrInteract,
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = techM_clamp01(t), reset = u >= 0.999;
      const wd = geo && geo.wavedrom;
      const xStart = wd ? wd.padX + wd.labelW : 0;
      const xSpan = wd ? Math.max(1, wd.maxTicks * wd.tickW) : 1;
      const playX = xStart + u * xSpan;
      if (wd) techM_setPlayhead(svg, playX, wd.padY - 12, wd.padY + wd.waves.length * wd.laneH, !reset && u > 0.001);
      svg.querySelectorAll('.wavedrom path[stroke-width="1.8"]').forEach(p => {
        if (reset) { techM_sty(p, 'strokeDasharray', ''); techM_sty(p, 'strokeDashoffset', ''); techM_sty(p, 'opacity', ''); return; }
        if (typeof /** @type {any} */ (p).getTotalLength === 'function') {
          const len = /** @type {any} */ (p).getTotalLength() || 1;
          techM_sty(p, 'strokeDasharray', String(r2(len)));
          techM_sty(p, 'strokeDashoffset', String(r2(len * (1 - u))));
        } else {
          techM_sty(p, 'opacity', String(r2(0.2 + 0.8 * u)));
        }
      });
      svg.querySelectorAll('.wavedrom polygon.n-accent').forEach(pip => {
        if (reset) { pip.classList.remove('um-wave'); techM_sty(pip, 'opacity', ''); techM_sty(pip, 'transform', ''); return; }
        const ptsAttr = pip.getAttribute('points') || '';
        const px = Number((ptsAttr.split(/[\s,]+/)[0]) || 0);
        const near = Math.abs(px - playX) <= (wd ? wd.tickW * 0.65 : 20);
        pip.classList.toggle('um-wave', near);
        techM_sty(pip, 'opacity', playX >= px - 4 ? '1' : '0.25');
      });
      svg.querySelectorAll('.node[data-id]').forEach(el => techM_sty(el, 'opacity', reset ? '1' : String(r2(0.35 + 0.65 * u))));
    },
  },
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
      ? { id, label: tName(n), sub: `${rawPins.length}W${p.gauge ? ' · ' + p.gauge : ''}`, cableSheath: true, wireCount: rawPins.length, pins: rawPins.map(x => String(x)), gauge: p.gauge || '', type: n.type || 'tech.Cable', kind: 'file', shape: 'tech-card', tone: 'var(--um-amber)', col: P(id)[0], row: P(id)[1], aria: `${tNKind(n)} ${tName(n)}` }
      : { id, label: tName(n), pins: rawPins.map(x => (T_OBJ(x) ? `${x.num ?? ''} ${x.label ?? ''}`.trim() : String(x))), type: n.type || 'tech.Connector', kind: 'file', shape: 'tech-connector', tone: tTone(p.tone, i), col: P(id)[0], row: P(id)[1], aria: `${tNKind(n)} ${tName(n)}, ${rawPins.length} pins` };
    return { ...d, ...SHAPE[d.shape].size(d) };
  });
  const edges = I.lines.map((e, i) => {
    const ep = T_P(e);
    const lbl = [T_HAS(ep.fromPin) ? `p${ep.fromPin}` : '', T_HAS(e.label) ? String(e.label).trim() : '', T_HAS(ep.toPin) ? `p${ep.toPin}` : ''].filter(Boolean).join(' · ');
    return {
      id: e.id,
      _id: e.id,
      type: e.type || 'tech.Wire',
      from: e.from,
      to: e.to,
      fromPin: ep.fromPin,
      toPin: ep.toPin,
      wireColor: tWireColor(ep.color, i),
      label: lbl || undefined,
      end: { from: 'none', to: 'none', dashed: e.type === 'uml.CommentLink' },
      aria: tEAria({ ...e, label: lbl }, tName(I.N.get(e.from) || { id: e.from }), tName(I.N.get(e.to) || { id: e.to })),
    };
  });
  const g = layoutTyped({
    nodes,
    edges,
    direction: view.direction === 'down' ? 'down' : 'right',
    gap: 108,
    rgap: 56,
    labelGaps: true,
    repair: false,
    reroute: false,
  }, memo);
  const gById = Object.fromEntries(g.nodes.map(n => [n.id, n]));
  const pinY = (node, pinNo, fallbackY) => {
    if (!node || !Number.isFinite(pinNo)) return fallbackY;
    if (node.shape === 'tech-connector') {
      const cnt = Math.max(1, T_ARR(node.pins).length);
      const idx = Math.max(0, Math.min(cnt - 1, Math.round(pinNo) - 1));
      return r2(node.y + 32 + idx * 18 + 9);
    }
    if (node.cableSheath) {
      const cnt = Math.max(1, node.wireCount || T_ARR(node.pins).length || 1);
      const idx = Math.max(0, Math.min(cnt - 1, Math.round(pinNo) - 1));
      const span = Math.max(16, node.h - 20);
      return r2(node.y + 10 + ((idx + 0.5) * span) / cnt);
    }
    return fallbackY;
  };
  const conductors = [];
  if (view.direction !== 'down') {
    const portUsed = new Map();
    const allocPortY = (nodeId, side, baseY) => {
      const key = `${nodeId}:${side}:${Math.round(baseY)}`;
      const c = portUsed.get(key) || 0;
      portUsed.set(key, c + 1);
      if (c === 0) return baseY;
      return r2(baseY + (c % 2 === 1 ? 1 : -1) * Math.ceil(c / 2) * 4);
    };
    const pairGroups = new Map();
    g.edges.forEach((e, i) => {
      const s = gById[e.from], t = gById[e.to];
      if (!s || !t) return;
      const goRight = s.x + s.w <= t.x + t.w / 2;
      const sx = goRight ? r2(s.x + s.w) : r2(s.x);
      const tx = goRight ? r2(t.x) : r2(t.x + t.w);
      const fs = goRight ? 'R' : 'L', ts = goRight ? 'L' : 'R';
      const sy = allocPortY(s.id, fs, pinY(s, e.fromPin, r2(s.y + s.h / 2 + ((i % 3) - 1) * 5)));
      const ty = allocPortY(t.id, ts, pinY(t, e.toPin, r2(t.y + t.h / 2 + ((i % 3) - 1) * 5)));
      const pk = [e.from, e.to].sort().join('|');
      if (!pairGroups.has(pk)) pairGroups.set(pk, []);
      pairGroups.get(pk).push({ e, sx, tx, sy, ty, fs, ts });
    });
    pairGroups.forEach(items => {
      items.sort((a, b) => (a.sy + a.ty) - (b.sy + b.ty) || a.sy - b.sy || a.ty - b.ty);
      const m = items.length;
      const avgDy = items.reduce((sum, it) => sum + (it.ty - it.sy), 0);
      items.forEach((it, k) => {
        const { e, sx, tx, sy, ty, fs, ts } = it;
        const xLo = Math.min(sx, tx), xHi = Math.max(sx, tx);
        const avail = Math.max(12, xHi - xLo - 32);
        const step = Math.min(12, avail / Math.max(1, m));
        const slot = avgDy > 0 ? m - 1 - k : k;
        const mx = r2((xLo + xHi) / 2 + (slot - (m - 1) / 2) * step);
        if (Math.abs(ty - sy) < 1) {
          e.pts = [[sx, sy], [tx, sy]];
          e.p1 = e.pts[0]; e.p2 = e.pts[1]; e.fs = fs; e.ts = ts;
          conductors.push({ d: `M${sx} ${sy}H${tx}`, color: e.wireColor, from: e.from, to: e.to });
        } else {
          e.pts = [[sx, sy], [mx, sy], [mx, ty], [tx, ty]];
          e.p1 = e.pts[0]; e.p2 = e.pts[3]; e.fs = fs; e.ts = ts;
          conductors.push({ d: `M${sx} ${sy}C${mx} ${sy} ${mx} ${ty} ${tx} ${ty}`, color: e.wireColor, from: e.from, to: e.to });
        }
        e._wv = { sx, tx, sy, ty, mx };
      });
    });
    const segHitsBox = (a, b, r) => {
      if (!(Math.max(a[0], b[0]) > r.x && Math.min(a[0], b[0]) < r.x + r.w && Math.max(a[1], b[1]) > r.y && Math.min(a[1], b[1]) < r.y + r.h)) return false;
      if (a[0] === b[0] || a[1] === b[1]) return true;
      let t0 = 0, t1 = 1;
      const dx = b[0] - a[0], dy = b[1] - a[1];
      for (const [p, q] of [[-dx, a[0] - r.x], [dx, r.x + r.w - a[0]], [-dy, a[1] - r.y], [dy, r.y + r.h - a[1]]]) {
        const u = q / p;
        if (p < 0) t0 = Math.max(t0, u);
        else t1 = Math.min(t1, u);
      }
      return t0 < t1;
    };
    const boxHit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
    const placedLbls = [];
    g.edges.forEach((e, i) => {
      if (!e.label || !e._wv) { if (!e.label) e.lbl = null; return; }
      const { sx, tx, sy, ty, mx } = e._wv;
      delete e._wv;
      const lw = (e.lbl && e.lbl.w) ? e.lbl.w : Math.ceil(textW(e.label, 10) + 12);
      const lh = (e.lbl && e.lbl.h) ? e.lbl.h : 18;
      const midX = r2((sx + tx) / 2), midY = r2((sy + ty) / 2);
      const q1X = r2((sx + mx) / 2), q3X = r2((mx + tx) / 2);
      const candidates = [
        [midX, midY], [mx, midY], [q1X, sy], [q3X, ty],
        [midX, sy], [midX, ty], [mx, sy], [mx, ty],
        [midX, sy - lh / 2 - 4], [midX, sy + lh / 2 + 4],
        [midX, ty - lh / 2 - 4], [midX, ty + lh / 2 + 4],
        [q1X, sy - lh / 2 - 4], [q1X, sy + lh / 2 + 4],
        [q3X, ty - lh / 2 - 4], [q3X, ty + lh / 2 + 4],
        [mx, midY - lh - 2], [mx, midY + lh + 2],
      ];
      let chosen = null;
      for (const [cx, cy] of candidates) {
        const bx = r2(cx - lw / 2), by = r2(cy - lh / 2);
        const testR = { x: bx - 1, y: by - 1, w: lw + 2, h: lh + 2 };
        if (g.nodes.some(n => boxHit(testR, n))) continue;
        if (placedLbls.some(p => boxHit(testR, p))) continue;
        const hitsOther = g.edges.some((o, j) => j !== i && (o.pts || []).slice(0, -1).some((a, k) => segHitsBox(a, o.pts[k + 1], testR)));
        if (!hitsOther) { chosen = { x: bx, y: by, w: lw, h: lh, text: e.label }; break; }
      }
      e.lbl = chosen || { x: r2(midX - lw / 2), y: r2(midY - lh / 2), w: lw, h: lh, text: e.label };
      placedLbls.push(e.lbl);
    });
  } else {
    g.edges.forEach(e => {
      const P = e.pts || [];
      if (P.length >= 2) {
        const [x0, y0] = P[0], [x1, y1] = P[P.length - 1], my = r2((y0 + y1) / 2);
        conductors.push({ d: `M${x0} ${y0}C${x0} ${my} ${x1} ${my} ${x1} ${y1}`, color: e.wireColor, from: e.from, to: e.to });
      }
    });
  }
  const shields = g.nodes.filter(n => n.cableSheath).map(n => ({
    cx: r2(n.x + n.w / 2), cy: r2(n.y + n.h / 2), rx: r2(n.w / 2 + 6), ry: r2(n.h / 2 + 5), gauge: n.gauge || 'AWG',
  }));
  return tSnapGeo({
    ...g,
    groups: [],
    order: [...nodes.map(n => n.id), ...edges.map(e => e.id)],
    slots: g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) })),
    legend: [
      tLegend('Connector', 'D-sub hardware pinout', '<path d="M3 2H21L25 6V10L21 14H3Z" fill="var(--um-cyan-f)" stroke="var(--um-cyan)"/><line x1="3" y1="8" x2="25" y2="8" stroke="var(--um-border)"/>'),
      tLegend('Cable & Shield', 'multi-core IEC harness', '<rect x="3" y="3" width="22" height="10" rx="5" fill="var(--um-amber-f)" stroke="var(--um-amber)" stroke-dasharray="3 2"/>'),
    ],
    wireviz: { conductors, shields },
  }, tGrid(model, view));
}

function wirevizDraw(g) {
  const wv = g.wireviz;
  if (!wv) return { under: '', over: '' };
  const shSvg = wv.shields.map(s =>
    `<ellipse cx="${s.cx}" cy="${s.cy}" rx="${s.rx}" ry="${s.ry}" fill="none" stroke="var(--um-muted)" stroke-width="1.3" stroke-dasharray="4 3"/>`
  ).join('');
  const cSvg = wv.conductors.map(c =>
    `<path d="${c.d}" fill="none" stroke="${c.color}" stroke-width="2.2" stroke-opacity="0.75"${c.from ? ` data-from="${esc(c.from)}"` : ''}${c.to ? ` data-to="${esc(c.to)}"` : ''}/>`
  ).join('');
  return { under: `<g class="wireviz-harness">${shSvg}${cSvg}</g>`, over: '' };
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
  draw: wirevizDraw,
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
  motion: {
    archetype: 'packet-flow',
    controls: ['continuity'],
    enter(svg, _geo, opts) { return techM_enter(svg, opts, 420); },
    interact(svg, geo, targetId, active) {
      if (!svg) return;
      if (!active || !targetId) {
        svg.querySelectorAll('.um-trace-hot,.um-wave').forEach(el => el.classList.remove('um-trace-hot', 'um-wave'));
        svg.querySelectorAll('.node[data-id],.edge-g,.wireviz-harness path').forEach(el => techM_sty(el, 'opacity', ''));
        return;
      }
      const edges = (geo && geo.edges) || [];
      const nbrs = new Set([targetId]);
      edges.forEach(e => { if (e.from === targetId) nbrs.add(e.to); if (e.to === targetId) nbrs.add(e.from); });
      svg.querySelectorAll('.wireviz-harness path').forEach(p => {
        const f = p.getAttribute('data-from'), t = p.getAttribute('data-to');
        const hit = f === targetId || t === targetId;
        p.classList.toggle('um-trace-hot', hit);
        techM_sty(p, 'opacity', hit ? '1' : '0.25');
      });
      svg.querySelectorAll('.node[data-id]').forEach(el => {
        const id = el.getAttribute('data-id');
        el.classList.toggle('um-wave', id === targetId);
        techM_sty(el, 'opacity', nbrs.has(id) ? '1' : '0.32');
      });
      svg.querySelectorAll('.edge-g').forEach((el, i) => {
        const e = edges[i];
        const hit = Boolean(e && (e.from === targetId || e.to === targetId));
        el.classList.toggle('um-trace-hot', hit);
        techM_sty(el, 'opacity', hit ? '1' : '0.22');
      });
    },
    simulate(svg, _geo, on, opts) {
      if (!svg) return null;
      if (!on) {
        svg.querySelectorAll('.um-trace-hot').forEach(el => el.classList.remove('um-trace-hot'));
        svg.querySelectorAll('.wireviz-harness path').forEach(p => {
          techM_sty(p, 'strokeDasharray', '');
          techM_sty(p, 'strokeDashoffset', '');
        });
        return null;
      }
      const anims = [];
      const dur = Math.round(1600 / Math.max(0.25, (opts && opts.speed) || 1));
      svg.querySelectorAll('.wireviz-harness path').forEach((p, i) => {
        p.classList.add('um-trace-hot');
        techM_sty(p, 'strokeDasharray', '8 5');
        if (!opts || !opts.still) {
          const a = techM_waapi(p, [{ strokeDashoffset: '26' }, { strokeDashoffset: '0' }], { duration: dur, delay: (i % 4) * 90, iterations: Infinity });
          if (a) anims.push(a);
        }
      });
      return {
        cancel() {
          anims.forEach(a => a && a.cancel && a.cancel());
          svg.querySelectorAll('.um-trace-hot').forEach(el => el.classList.remove('um-trace-hot'));
          svg.querySelectorAll('.wireviz-harness path').forEach(p => {
            techM_sty(p, 'strokeDasharray', '');
            techM_sty(p, 'strokeDashoffset', '');
          });
        },
      };
    },
    scrub(svg, geo, t) {
      if (!svg) return;
      const u = techM_clamp01(t), reset = u >= 0.999;
      const edges = (geo && geo.edges) || [];
      const edgeByIdx = new Map(edges.map((e, i) => [String(i), e]));
      svg.querySelectorAll('.node[data-id]').forEach((el, i, arr) => {
        const f = reset ? 1 : techM_clamp01((u - (i / Math.max(1, arr.length)) * 0.4) / 0.4);
        techM_sty(el, 'opacity', String(r2(reset ? 1 : 0.3 + 0.7 * f)));
      });
      svg.querySelectorAll('.wireviz-harness path').forEach((p, i) => {
        if (reset) { p.classList.remove('um-trace-hot'); techM_sty(p, 'strokeDasharray', ''); techM_sty(p, 'strokeDashoffset', ''); techM_sty(p, 'opacity', ''); return; }
        p.classList.toggle('um-trace-hot', u > 0.05 && u < 0.95);
        if (typeof /** @type {any} */ (p).getTotalLength === 'function') {
          const len = /** @type {any} */ (p).getTotalLength() || 1;
          techM_sty(p, 'strokeDasharray', String(r2(len)));
          techM_sty(p, 'strokeDashoffset', String(r2(len * (1 - u))));
        } else {
          techM_sty(p, 'opacity', String(r2(0.2 + 0.8 * Math.min(1, u * 1.4 - i * 0.05))));
        }
      });
      svg.querySelectorAll('.flow-packets .tour-packet').forEach((pkt, pi) => {
        const idx = pkt.getAttribute('data-i');
        const e = idx != null ? edgeByIdx.get(idx) : edges[pi];
        const pts = e && (e.pts || (e.p1 && e.p2 ? [e.p1, e.p2] : null));
        if (reset || u <= 0.001 || !pts) { techM_sty(pkt, 'opacity', ''); pkt.removeAttribute('transform'); return; }
        const phase = techM_clamp01((u * 1.3 - (pi % 4) * 0.08) % 1);
        const pt = techM_along(pts, phase);
        if (pt) {
          pkt.setAttribute('transform', `translate(${r2(pt[0])} ${r2(pt[1])})`);
          techM_sty(pkt, 'opacity', String(r2(Math.sin(phase * Math.PI) * 0.85 + 0.15)));
        }
      });
    },
  },
  edits: makeTechEdits('tech.Connector', 'tech.Wire'),
});

export { TECH_GIT_GRAPH, TECH_DEPENDENCY, TECH_PACKET, TECH_WAVEDROM, TECH_WIREVIZ };
