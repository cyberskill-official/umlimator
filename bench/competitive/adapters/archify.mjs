// Archify adapter: the neutral graph as an Archify `architecture` JSON IR with `layout.mode: "auto"`, drawn by the
// documented CLI (`archify.mjs render`, the render step of `finalize`). See archify.notes.md.
import { readFileSync } from 'node:fs';

import { fileURLToPath } from 'node:url';
// The clone setup.sh makes at the pinned commit (deps/.archify, a dot folder so node --test never looks inside it).
const SKILL = fileURLToPath(new URL('../deps/.archify/archify', import.meta.url));
const CLI = `${SKILL}/bin/archify.mjs`;
// QUALITY is the only knob: 'showcase' is the documented default (SKILL.md step 3-4). archify-standard.mjs reuses
// this module with 'standard' (the documented "dense" profile) as a labelled variant.
export const make = (QUALITY) => {
  const meta = {
    tool: QUALITY === 'showcase' ? 'archify' : `archify-${QUALITY}`,
    version: JSON.parse(readFileSync(`${SKILL}/package.json`, 'utf8')).version + ' (git 3383334)',
    role: 'direct',
    config: `architecture IR, layout.mode "auto" (no positions), every component type "backend", every boundary kind "region", quality ${QUALITY}, default theme/preset/legend; CLI \`render\` (no browser gate); update check disabled; offline`,
    artifact: 'html',
  };

  // Groups that hold at least one node (directly or through sub-groups), in source order. Archify boundaries are
  // `wraps: [component ids]` with minItems 1, so an empty group cannot be expressed; the drawn frame's
  // data-composition-frame-id is the index into this list. Kept as a string so `extract` can run the same code in the page.
  const BOUNDARIES = `(graph) => {
    const groups = graph.groups || [], nodes = graph.nodes || [];
    const parent = new Map(groups.map((g) => [g.id, g.parent ?? null]));
    const inside = (gid, id) => { for (let g = gid, i = 0; g != null && i < 64; g = parent.get(g) ?? null, i++) if (g === id) return true; return false; };
    return groups.map((g) => ({ id: g.id, label: g.label ?? g.id, wraps: nodes.filter((n) => inside(n.group ?? null, g.id)).map((n) => n.id) }))
      .filter((b) => b.wraps.length);
  }`;
  const boundaries = (0, eval)(BOUNDARIES);

  function toSource(graph) {
    const ir = {
      schema_version: 1,
      diagram_type: 'architecture',
      meta: { title: graph.title || graph.id, output: `${graph.id}.html`, quality_profile: QUALITY },
      layout: { mode: 'auto' },
      components: (graph.nodes || []).map((n) => ({ id: n.id, type: 'backend', label: n.label ?? n.id })),
      boundaries: boundaries(graph).map((b) => ({ kind: 'region', label: b.label, wraps: b.wraps })),
      connections: (graph.edges || []).map((e) => ({ id: e.id, from: e.from, to: e.to, ...(e.label != null && e.label !== '' ? { label: e.label } : {}) })),
    };
    if (!ir.boundaries.length) delete ir.boundaries;
    return { ext: 'json', text: JSON.stringify(ir, null, 1) + '\n' };
  }

  // `env` only pins ARCHIFY_UPDATE_CHECK_DISABLED=1: `finalize`/`deliver` otherwise spawn a network update check.
  // `render` never does, but the switch is kept on both so no run can phone home.
  const ENV = ['/usr/bin/env', 'ARCHIFY_UPDATE_CHECK_DISABLED=1', 'node', CLI];
  const cmd = (srcPath, outPath) => [...ENV, 'render', 'architecture', srcPath, outPath, '--quality', QUALITY];
  // The documented agent flow: validate + deliver + strict check + real-browser check (system Chrome over a CDP pipe).
  // Writes the same HTML bytes as `render`, plus receipts next to outPath (<stem>.finalize.json, .browser-check.json ...).
  const cmdValidated = (srcPath, outPath) => [...ENV, 'finalize', 'architecture', srcPath, outPath, '--quality', QUALITY, '--json', '--no-update-notice'];

  const ready = `() => !!document.querySelector('svg[data-node-ui] [data-node-id]')`;

  // ids come from Archify's own data attributes:
  //   node   g[data-node-id]                       box = its visible rect (rect:not(.c-mask)), label = text[data-node-label]
  //   group  rect[data-graph-role="structural-frame"][data-composition-frame-id=N] -> Nth emitted boundary (see BOUNDARIES)
  //   edge   path[data-edge-id][data-edge-from][data-edge-to] (arrowhead is an SVG marker, so the path is the bare line);
  //          its label is g[data-edge-key=K][data-detail] > text with the same data-edge-key.
  // Coordinates are SVG user units = CSS px at natural size (mapped through the diagram svg's inverse screen matrix).
  // The viewer shows the svg fitted to its reader column at its own "100%"; that on-screen factor is `viewerScale`.
  const extract = `async (graph) => {
    // Same settle hook Archify's own browser check awaits (bin/visual-check-browser.mjs); only viewerScale depends on it.
    const A = window.Archify, stable = A && A.viewerChromeLayout && A.viewerChromeLayout.whenStable;
    if (stable) { try { await Promise.race([A.viewerChromeLayout.whenStable(), new Promise((r) => setTimeout(r, 3000))]); } catch {} }
    const svg = document.querySelector('svg[data-node-ui]'), ctm = svg.getScreenCTM(), inv = ctm.inverse();
    const r2 = (v) => Math.round(v * 100) / 100;
    const shown = (el) => { for (let e = el; e && e.nodeType === 1; e = e.parentNode) { const c = getComputedStyle(e); if (c.display === 'none' || c.visibility === 'hidden' || +c.opacity < 0.05) return false; if (e === svg) break; } return true; };
    const box = (el) => { const b = el.getBBox(), m = inv.multiply(el.getScreenCTM());
      const ps = [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]].map(([x, y]) => new DOMPoint(x, y).matrixTransform(m));
      const xs = ps.map((p) => p.x), ys = ps.map((p) => p.y), x = Math.min(...xs), y = Math.min(...ys);
      return { x: r2(x), y: r2(y), w: r2(Math.max(...xs) - x), h: r2(Math.max(...ys) - y) }; };
    const txt = (el) => (el ? el.textContent : '').replace(/\\s+/g, ' ').trim();
    const out = { size: null, canvas: null, nodes: [], groups: [], edges: [], texts: [], hidden: [], fontPx: null };
    const fonts = [];
    for (const g of svg.querySelectorAll('g[data-node-id]')) {
      const id = g.getAttribute('data-node-id');
      if (!shown(g)) { out.hidden.push(id); continue; }
      const labels = [...g.querySelectorAll(':scope > text')].filter(shown);
      const main = labels.filter((t) => t.hasAttribute('data-node-label'));
      out.nodes.push({ id, ...box(g.querySelector(':scope > rect:not(.c-mask)') || g), text: main.map(txt).join(' ') });
      for (const t of labels) if (txt(t)) out.texts.push({ ...box(t), text: txt(t), kind: 'node' });
      for (const t of main) fonts.push(parseFloat(getComputedStyle(t).fontSize));
    }
    const bounds = (${BOUNDARIES})(graph);
    for (const r of svg.querySelectorAll('rect[data-graph-role="structural-frame"][data-composition-frame-id]')) {
      const k = r.getAttribute('data-composition-frame-id'), b = bounds[+k];
      if (!shown(r)) { if (b) out.hidden.push(b.id); continue; }
      const t = svg.querySelector('g[data-graph-role="structural-frame-label"][data-composition-frame-id="' + k + '"] text');
      const lab = t && shown(t) ? txt(t) : '';
      out.groups.push({ id: b ? b.id : null, ...box(r), text: lab });
      if (lab) out.texts.push({ ...box(t.parentNode.querySelector('rect') || t), text: lab, kind: 'group' });
    }
    for (const p of svg.querySelectorAll('path[data-edge-from][data-edge-to]')) {
      if (!shown(p)) { out.hidden.push(p.getAttribute('data-edge-id')); continue; }
      const key = p.getAttribute('data-edge-key');
      const lg = [...svg.querySelectorAll('g[data-edge-from][data-edge-key="' + key + '"]')].find((g) => g.querySelector(':scope > text'));
      const lt = lg && lg.querySelector(':scope > text');
      const label = lt && shown(lt) && txt(lt) ? txt(lt) : null;
      if (label) out.texts.push({ ...box(lg.querySelector(':scope > rect') || lt), text: label, kind: 'edge' });
      const m = inv.multiply(p.getScreenCTM()), len = p.getTotalLength(), n = Math.max(1, Math.ceil(len / 5)), pts = [];
      for (let i = 0; i <= n; i++) { const q = p.getPointAtLength((len * i) / n).matrixTransform(m); pts.push([r2(q.x), r2(q.y)]); }
      out.edges.push({ id: p.getAttribute('data-edge-id'), from: p.getAttribute('data-edge-from'), to: p.getAttribute('data-edge-to'), label, pts,
        bidir: !!(p.getAttribute('marker-start') && p.getAttribute('marker-end')) });
    }
    // size = bounding box of the ink (nodes, frames, labels, lines); canvas = the svg's own natural size, which adds
    // Archify's margins and its in-diagram legend row.
    const xs = [], ys = [];
    for (const b of [...out.nodes, ...out.groups, ...out.texts]) { xs.push(b.x, b.x + b.w); ys.push(b.y, b.y + b.h); }
    for (const e of out.edges) for (const [x, y] of e.pts) { xs.push(x); ys.push(y); }
    out.size = xs.length ? { w: r2(Math.max(...xs) - Math.min(...xs)), h: r2(Math.max(...ys) - Math.min(...ys)) } : { w: 0, h: 0 };
    const vb = svg.viewBox.baseVal;
    out.canvas = { w: vb.width, h: vb.height };
    fonts.sort((a, b) => a - b);
    out.fontPx = fonts.length ? fonts[fonts.length >> 1] : null;
    out.minFontPx = fonts.length ? fonts[0] : null;
    out.viewerScale = r2(ctm.a);          // on-screen px per natural px at the viewer's own 100% (fit to reader column)
    return out;
  }`;

  return { meta, toSource, cmd, cmdValidated, ready, extract };
};

export const { meta, toSource, cmd, cmdValidated, ready, extract } = make('showcase');
