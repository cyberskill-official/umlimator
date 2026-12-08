import { registerDiagramType, idTable, kindWord } from '../core/registry.js';
import { usedIds, jsonText, labelOr, elName, isGone } from '../core/model.js';
import { esc, fit, textW, widest, wrapLines } from '../core/text.js';
import { SHAPE, boxOut, portsOn, r2 } from '../draw/shapes.js';
import { brLines } from '../typed/draw.js';
import { layoutTyped } from '../typed/layout.js';

/* ---------- Security & Cloud Infrastructure Pack (umlimator/sec) ----------
   Registers 4 security & infrastructure diagram types:
   - sec.threat-model  STRIDE + Trust Boundaries + Attack Paths
   - infra.k8s         Kubernetes Pods/Ingress/Services/Namespaces/HPA/PVC
   - infra.network     VPC/Subnets/Routing/Firewall/Peering
   - infra.rack        Physical Datacenter Rack & Hardware Topology
   Zero color literals: all styling uses CSS custom properties (var(--um-*)). */

const SEC_OBJ = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const SEC_ARR = x => (Array.isArray(x) ? x : []);
const SEC_HAS = x => x != null && String(x).trim() !== '';
const SEC_P = x => (SEC_OBJ(x && x.props) ? x.props : {});
const secPlural = (k, w) => `${k} ${k === 1 ? w : w + 's'}`;
const secIdx = model => {
  const at = new Map(), edges = [];
  SEC_ARR(model && model.nodes).forEach(n => { if (SEC_OBJ(n) && typeof n.id === 'string' && !at.has(n.id)) at.set(n.id, n); });
  SEC_ARR(model && model.edges).forEach(e => { if (SEC_OBJ(e) && typeof e.id === 'string') edges.push(e); });
  return { at, edges };
};
const secEdgeList = (model, view, I) => (Array.isArray(view && view.edges)
  ? view.edges.map(x => (typeof x === 'string' ? I.edges.find(e => e.id === x) : x)).filter(Boolean)
  : I.edges);
const secWord = (untyped, n) => (n && n.type != null && n.type !== '' ? kindWord(n.type) : untyped);
const secLineWord = (untypedL, e) => (!e || !e.type || !String(e.type).includes('.') ? untypedL : kindWord(e.type));
const secWordHook = untyped => (model, id) => {
  const n = secIdx(model).at.get(id);
  return n ? secWord(untyped, n) : null;
};
const secRowsHook = keys => (model, _view, id) => {
  const n = secIdx(model).at.get(id);
  if (!n) return null;
  const p = SEC_P(n);
  const rows = keys.filter(k => SEC_HAS(p[k])).map(k => `${k}: ${Array.isArray(p[k]) ? p[k].join(', ') : p[k]}`);
  return rows.length ? rows : null;
};
const secTextHook = () => (model, view, id) => {
  const edges = [...(Array.isArray(view && view.edges) ? view.edges : []), ...secIdx(model).edges];
  const e = edges.find(x => SEC_OBJ(x) && (x.id === id || x._id === id));
  return e && SEC_HAS(e.label) ? String(e.label) : null;
};
const secFreeId = (model, base) => {
  const used = new Set();
  usedIds(model, used);
  const clean = String(base || 'sec').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || 'sec';
  if (!used.has(clean)) return clean;
  let k = 2;
  while (used.has(`${clean}-${k}`)) k++;
  return `${clean}-${k}`;
};
const secGridVal = (model, view) => {
  const g = view && Number.isInteger(view.grid) && view.grid > 0 ? view.grid : model && Number.isInteger(model.grid) && model.grid > 0 ? model.grid : 0;
  return g;
};
const secSnap = (v, g) => (g > 0 ? Math.round(v / g) * g : r2(v));
function secSnapGeo(geo, g) {
  if (!g) return geo;
  const nodes = geo.nodes.map(n => ({ ...n, x: secSnap(n.x, g), y: secSnap(n.y, g), w: Math.max(g, secSnap(n.w, g)), h: Math.max(g, secSnap(n.h, g)) }));
  const byId = idTable(Object.fromEntries(nodes.map(n => [n.id, n])));
  const families = SEC_ARR(geo.families).map(f => ({ ...f, x: secSnap(f.x, g), y: secSnap(f.y, g), w: Math.max(g, secSnap(f.w, g)), h: Math.max(g, secSnap(f.h, g)) }));
  const edges = SEC_ARR(geo.edges).map(e => ({
    ...e,
    s: byId[e.from] || e.s,
    t: byId[e.to] || e.t,
    ...(Array.isArray(e.pts) ? { pts: e.pts.map(([x, y]) => [secSnap(x, g), secSnap(y, g)]) } : {}),
    ...(e.lbl ? { lbl: { ...e.lbl, x: secSnap(e.lbl.x, g), y: secSnap(e.lbl.y, g) } } : {}),
  }));
  const bounds = { x: secSnap(geo.bounds.x, g), y: secSnap(geo.bounds.y, g), w: Math.max(g, secSnap(geo.bounds.w, g)), h: Math.max(g, secSnap(geo.bounds.h, g)) };
  return { ...geo, nodes, byId, families, edges, bounds };
}
const secLeg = (svg, name, says) => `<span class="lgi" title="${esc(name + ' — ' + says)}"><svg class="lgs" viewBox="0 0 28 16" aria-hidden="true">${svg}</svg><b>${esc(name)}</b><span>${esc(says)}</span></span>`;
const secWrap = (text, px, maxW, maxLines = 2) => {
  const ls = brLines(text).flatMap(p => wrapLines(p, px, maxW).map(x => x[0]));
  return (ls.length ? ls.slice(0, maxLines) : ['']).map((l, i, a) => (i === a.length - 1 && ls.length > maxLines ? fit(l + '…', px, maxW) : fit(l, px, maxW)));
};

const SEC_CARD = { px: 12, lh: 15, sub: 10, slh: 13, padX: 12, padY: 9, minW: 134, maxW: 250 };
function secCardParts(n) {
  const max = SEC_CARD.maxW - 2 * SEC_CARD.padX;
  const ls = secWrap(elName(n), SEC_CARD.px, max, 2);
  const tag = SEC_HAS(n.tag) ? fit(String(n.tag), SEC_CARD.sub, max) : '';
  const sub = SEC_HAS(n.sub) ? fit(String(n.sub), SEC_CARD.sub, max) : '';
  const badge = SEC_HAS(n.badge) ? String(n.badge) : '';
  const bw = badge ? Math.ceil(textW(badge, 9) + 12) : 0;
  const tw = Math.max(widest(ls, l => textW(l, SEC_CARD.px)), tag ? textW(tag, SEC_CARD.sub) + (bw ? bw + 6 : 0) : bw, sub ? textW(sub, SEC_CARD.sub) : 0);
  const w = Math.ceil(Math.min(SEC_CARD.maxW, Math.max(SEC_CARD.minW, tw + 2 * SEC_CARD.padX)));
  const h = Math.ceil(2 * SEC_CARD.padY + (tag || badge ? SEC_CARD.slh + 2 : 0) + ls.length * SEC_CARD.lh + (sub ? SEC_CARD.slh + 2 : 0));
  return { ls, tag, sub, badge, bw, w, h };
}
SHAPE['sec-card'] = {
  size: n => { const p = secCardParts(n); return { w: p.w, h: p.h }; },
  out: boxOut(8),
  face: n => [n.y, n.y + n.h],
  inset: (n, s, t) => SHAPE.box.inset(n, s, t),
  draw(n) {
    const P = secCardParts(n), { x, y, w, h } = n;
    const stroke = n.strokeVar || 'var(--um-border-2)';
    const fill = n.fillVar || 'var(--um-panel)';
    const accent = n.accentVar || stroke;
    const dash = n.dashed ? ' stroke-dasharray="5 3"' : '';
    const out = SHAPE['sec-card'].out(n);
    const max = w - 2 * SEC_CARD.padX;
    let ty = y + SEC_CARD.padY;
    const parts = [
      `<path d="${out}" class="n-mask"/>`,
      `<path d="${out}" class="n-body" fill="${fill}" stroke="${stroke}"${dash}/>`,
      `<rect x="${r2(x)}" y="${r2(y + 4)}" width="3.5" height="${r2(Math.max(8, h - 8))}" rx="1.75" fill="${accent}"/>`,
    ];
    if (P.tag || P.badge) {
      if (P.tag) parts.push(`<text x="${r2(x + SEC_CARD.padX)}" y="${r2(ty + 9.5)}" class="c-st" fill="var(--um-muted)" style="font:600 9.5px var(--um-mono, monospace)">${esc(fit(P.tag, 9.5, max - (P.bw ? P.bw + 6 : 0)))}</text>`);
      if (P.badge) {
        const bx = x + w - SEC_CARD.padX - P.bw;
        parts.push(`<rect x="${r2(bx)}" y="${r2(ty - 1)}" width="${P.bw}" height="13" rx="6.5" fill="var(--um-panel-2)" stroke="${accent}" stroke-width="1"/>`);
        parts.push(`<text x="${r2(bx + P.bw / 2)}" y="${r2(ty + 8.5)}" text-anchor="middle" class="badge-tx" fill="${accent}" style="font:700 8.5px var(--um-mono, monospace)">${esc(P.badge)}</text>`);
      }
      ty += SEC_CARD.slh + 2;
    }
    P.ls.forEach((l, i) => {
      parts.push(`<text x="${r2(x + SEC_CARD.padX)}" y="${r2(ty + 11.5)}" class="c-name" fill="var(--um-text)"${i ? '' : ` data-o="${esc(n.id)}"`} style="font:600 ${SEC_CARD.px}px var(--um-sans, sans-serif)">${esc(fit(l, SEC_CARD.px, max))}</text>`);
      ty += SEC_CARD.lh;
    });
    if (P.sub) parts.push(`<text x="${r2(x + SEC_CARD.padX)}" y="${r2(ty + 10.5)}" class="c-sub" fill="var(--um-muted)" style="font:400 ${SEC_CARD.sub}px var(--um-sans, sans-serif)">${esc(fit(P.sub, SEC_CARD.sub, max))}</text>`);
    return `<g class="node sec-card" data-id="${esc(n.id)}" data-shape="sec-card" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">${parts.join('')}</g>`;
  },
};
SHAPE['sec-card'].ports = (n, side, k = 1) => portsOn(SHAPE['sec-card'], n, side, k);

SHAPE['sec-boundary'] = {
  titleLh: 16,
  frame: f => `<rect class="family-box" x="${r2(f.x)}" y="${r2(f.y)}" width="${r2(f.w)}" height="${r2(f.h)}" rx="8" fill="${f.fillVar || 'none'}" fill-opacity="${f.fillVar ? '0.3' : '0'}" stroke="${f.strokeVar || 'var(--um-rose)'}" stroke-width="1.5" stroke-dasharray="${f.dashed !== false ? '7 4' : 'none'}"/>`
    + brLines(labelOr(f.title, elName(f))).map((l, i) => `<text class="family-title" x="${r2(f.x + 12)}" y="${r2(f.y + 18 + i * 16)}" fill="${f.titleVar || 'var(--um-text)'}" style="font:600 11.5px var(--um-sans, sans-serif)" data-t="ft" data-o="${esc(f.id)}">${esc(fit(l, 11.5, Math.max(24, f.w - 24)))}</text>`).join(''),
};

function secBuildBoxes(model, view, boxTypes, boxShape = 'sec-boundary', extra = () => ({})) {
  const I = secIdx(model), shown = [...new Set(SEC_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const shownSet = new Set(shown), boxes = [], open = new Set(), children = new Map();
  shown.forEach(id => {
    const n = I.at.get(id), p = n.parent;
    if (p != null && p !== id && shownSet.has(p)) {
      let arr = children.get(p); if (!arr) children.set(p, arr = []); arr.push(id);
    }
  });
  shown.forEach(id => {
    const n = I.at.get(id);
    if (!n || !boxTypes.has(n.type)) return;
    const kids = children.get(id) || [];
    if (!kids.length) return;
    open.add(id);
    const p = n.parent != null && shownSet.has(n.parent) && boxTypes.has(I.at.get(n.parent)?.type) ? n.parent : undefined;
    boxes.push({
      id, label: elName(n), title: `${elName(n)} [${kindWord(n.type)}]`,
      nodeIds: kids.filter(k => !boxTypes.has(I.at.get(k)?.type) || !(children.get(k) || []).length),
      ...(p ? { parent: p } : {}),
      shape: boxShape, aria: `${kindWord(n.type)} ${elName(n)}`, ...extra(n),
    });
  });
  return { I, shown, boxes, open };
}

function secEdits(defaultNode, defaultLine) {
  return {
    add(model, view, entry, label, at) {
      const type = (entry && entry.type) || defaultNode;
      const id = secFreeId(model, type.split('.').pop());
      const sel = SEC_ARR(at && at.sel).find(Boolean);
      const I = secIdx(model);
      const parent = sel && I.at.has(sel) ? sel : undefined;
      return [{ op: 'add', element: { id, type, label: SEC_HAS(label) ? label : kindWord(type), ...(SEC_OBJ(entry && entry.props) ? { props: { ...entry.props } } : {}), ...(parent ? { parent } : {}) }, view: view.id }];
    },
    connect(model, _view, from, to, _at, line) {
      if (from === to) return null;
      const I = secIdx(model);
      if (!I.at.has(from) || !I.at.has(to)) return { error: 'Both endpoints must be elements of the model' };
      const type = (line && line.type) || defaultLine;
      return [{ op: 'add', element: { id: secFreeId(model, `${from}-${to}`), type, from, to, ...(line && line.label ? { label: line.label } : {}) } }];
    },
    rename(_model, _view, id, text) {
      return [{ op: 'set', id, path: 'label', value: String(text ?? '').trim() || id }];
    },
  };
}

/* ============================================================================
   7. sec.threat-model — STRIDE + Trust Boundaries + Attack Paths
   ============================================================================ */
const SEC_STRIDE = ['S', 'T', 'R', 'I', 'D', 'E', 'SPOOFING', 'TAMPERING', 'REPUDIATION', 'INFORMATION DISCLOSURE', 'DENIAL OF SERVICE', 'ELEVATION OF PRIVILEGE'];
const SEC_SEV_TOK = { critical: '--um-rose', high: '--um-orange', medium: '--um-amber', low: '--um-green' };
const SEC_TM_RULES = {
  'stride-category': 'threats specify a valid STRIDE category (S/T/R/I/D/E)',
  'trust-boundary-crossing': 'data flows crossing trust boundaries should be encrypted and authenticated',
  'unmitigated-threat': 'critical/high threats should link to a mitigation or be marked mitigated',
};
function secTmGeo({ model, view, pos, memo }) {
  const { I, shown, boxes, open } = secBuildBoxes(model, view, new Set(['sec.TrustBoundary']), 'sec-boundary', n => ({
    title: `${elName(n)}${SEC_P(n).zone ? ` [${SEC_P(n).zone}]` : ' [Trust Boundary]'}`,
    strokeVar: 'var(--um-rose)',
    fillVar: 'color-mix(in srgb, var(--um-rose) 5%, var(--um-panel))',
  }));
  const shownSet = new Set(shown), P = id => (SEC_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const nodes = shown.filter(id => !open.has(id)).map(id => {
    const n = I.at.get(id), p = SEC_P(n), sev = String(p.severity || '').toLowerCase();
    const isThreat = n.type === 'sec.Threat', isMit = n.type === 'sec.Mitigation', isStore = n.type === 'sec.DataStore' || n.type === 'sec.Asset';
    const tok = isThreat ? (SEC_SEV_TOK[sev] || '--um-rose') : isMit ? '--um-green' : isStore ? '--um-violet' : n.type === 'sec.Actor' ? '--um-slate' : '--um-cyan';
    const badge = isThreat ? (p.stride ? String(p.stride).toUpperCase().slice(0, 3) : 'THR') : isMit ? 'CTRL' : sev ? sev.toUpperCase() : '';
    const d = {
      id, label: elName(n), type: n.type || 'sec.Process', k: isThreat ? 'security' : isStore ? 'database' : 'backend',
      shape: 'sec-card', tag: kindWord(n.type || 'sec.Process'), badge,
      sub: isThreat ? [sev || 'high', p.mitigated ? 'mitigated' : 'open'].join(' · ') : SEC_HAS(p.zone) ? String(p.zone) : '',
      strokeVar: `var(${tok})`, accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 10%, var(--um-panel))`,
      dashed: n.type === 'sec.Actor' || (isThreat && !p.mitigated),
      aria: `${secWord('Process', n)} ${elName(n)}${p.stride ? `, STRIDE ${p.stride}` : ''}`,
      col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['sec-card'].size(d) };
  });
  const edges = secEdgeList(model, view, I).filter(e => SEC_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to).map(e => {
    const atk = e.type === 'sec.AttackPath', mit = e.type === 'sec.Mitigates', lw = secLineWord('Data Flow', e);
    const lbl = [SEC_HAS(e.label) ? e.label : '', SEC_P(e).protocol].filter(SEC_HAS).join(' ') || undefined;
    return {
      id: e.id, _id: e.id, type: e.type || 'sec.DataFlow', from: e.from, to: e.to,
      label: lbl,
      style: atk ? 'security' : mit ? 'added' : undefined,
      end: { from: 'none', to: atk ? 'arrow' : 'open', ...(atk || mit ? { dashed: true } : {}) },
      cut: 240, aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
    };
  });
  const g = layoutTyped({ nodes, edges, ...(boxes.length ? { containers: boxes } : {}), direction: view.direction === 'down' ? 'down' : 'right', gap: 56, rgap: 56, labelGaps: true, repair: false, reroute: false }, memo);
  const legend = [
    secLeg('<rect x="3" y="2" width="22" height="12" rx="3" fill="none" stroke="var(--um-rose)" stroke-width="1.4" stroke-dasharray="4 2"/>', 'Trust boundary', 'Privilege or network trust zone'),
    secLeg('<rect x="3" y="2" width="22" height="12" rx="3" fill="var(--um-rose-f)" stroke="var(--um-rose)" stroke-width="1.4"/>', 'STRIDE threat', 'Spoofing/Tampering/Repudiation/Info/DoS/EoP'),
    secLeg('<path d="M2 8H19" stroke="var(--um-rose)" stroke-width="1.4" stroke-dasharray="3 2"/><path d="M18 4L25 8L18 12Z" fill="var(--um-rose)"/>', 'Attack path', 'Adversary exploitation path'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return secSnapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, secGridVal(model, view));
}

registerDiagramType('sec.threat-model', {
  title: 'STRIDE threat model',
  pack: 'sec',
  untyped: 'Process',
  untypedLine: 'Data Flow',
  elements: ['sec.TrustBoundary', 'sec.Actor', 'sec.Process', 'sec.DataStore', 'sec.Asset', 'sec.Threat', 'sec.Mitigation'].map(type => ({ type, label: kindWord(type) })),
  lines: [{ type: 'sec.DataFlow', label: 'Data Flow' }, { type: 'sec.AttackPath', label: 'Attack Path' }, { type: 'sec.Mitigates', label: 'Mitigates' }],
  props: {
    'sec.TrustBoundary': [{ key: 'zone', label: 'Zone', kind: 'enum', options: ['internet', 'dmz', 'internal', 'restricted'] }],
    'sec.Threat': [
      { key: 'stride', label: 'STRIDE', kind: 'enum', options: ['S', 'T', 'R', 'I', 'D', 'E'] },
      { key: 'severity', label: 'Severity', kind: 'enum', options: ['critical', 'high', 'medium', 'low'] },
      { key: 'mitigated', label: 'Mitigated', kind: 'bool' },
    ],
    'sec.DataFlow': [{ key: 'protocol', label: 'Protocol', kind: 'text' }, { key: 'encrypted', label: 'Encrypted', kind: 'bool' }, { key: 'authenticated', label: 'Authenticated', kind: 'bool' }],
    'sec.AttackPath': [],
    'sec.Mitigates': [],
  },
  boxes: (model, view) => secBuildBoxes(model, view, new Set(['sec.TrustBoundary'])).boxes,
  flowRole: (e, model) => (!SEC_OBJ(e) ? null : e.type === 'sec.Mitigates' || [e.from, e.to].some(id => secIdx(model).at.get(id)?.type === 'sec.DataStore') ? 'dep' : 'branch'),
  zoneOf: x => (!SEC_OBJ(x) ? null : x.type === 'sec.Actor' ? 'first' : x.type === 'sec.DataStore' ? 'under' : null),
  layout: secTmGeo,
  validate(model, view) {
    const out = [], I = secIdx(model), shown = new Set(SEC_ARR(view && view.nodeIds));
    const mitTargets = new Set(I.edges.filter(e => !isGone(e) && e.type === 'sec.Mitigates').map(e => e.to));
    SEC_ARR(model && model.nodes).forEach((n, i) => {
      if (!SEC_OBJ(n) || isGone(n) || !shown.has(n.id) || n.type !== 'sec.Threat') return;
      const p = SEC_P(n), st = String(p.stride || '').toUpperCase();
      if (p.stride != null && !SEC_STRIDE.includes(st)) out.push({ level: 'warning', rule: 'stride-category', path: `nodes[${i}].props.stride`, ids: [n.id], message: `stride-category: threat "${elName(n)}" STRIDE ${jsonText(p.stride)} is not S/T/R/I/D/E` });
      const sev = String(p.severity || 'high').toLowerCase();
      if ((sev === 'critical' || sev === 'high') && p.mitigated !== true && !mitTargets.has(n.id)) out.push({ level: 'warning', rule: 'unmitigated-threat', path: `nodes[${i}]`, ids: [n.id], message: `unmitigated-threat: ${sev} threat "${elName(n)}" has no mitigation` });
    });
    SEC_ARR(model && model.edges).forEach((e, i) => {
      if (!SEC_OBJ(e) || isGone(e) || !shown.has(e.from) || !shown.has(e.to) || e.type !== 'sec.DataFlow') return;
      const fn = I.at.get(e.from), tn = I.at.get(e.to), p = SEC_P(e);
      if (fn && tn && fn.parent !== tn.parent && (p.encrypted === false || p.authenticated === false)) {
        out.push({ level: 'warning', rule: 'trust-boundary-crossing', path: `edges[${i}]`, ids: [e.id, e.from, e.to], message: `trust-boundary-crossing: flow "${e.id}" crosses trust boundary unencrypted or unauthenticated` });
      }
    });
    return out;
  },
  rules: SEC_TM_RULES,
  word: secWordHook('Process'),
  rows: secRowsHook(['stride', 'severity', 'mitigated', 'zone']),
  text: secTextHook(),
  describe(model, viewId) {
    const v = SEC_ARR(model && model.views).find(x => SEC_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = secIdx(model), ids = SEC_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a STRIDE threat model of ${secPlural(ids.length, 'element')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${secWord('Process', n)} ${elName(n)}.`; })].join('\n');
  },
  edits: secEdits('sec.Process', 'sec.DataFlow'),
});

/* ============================================================================
   8. infra.k8s — Kubernetes Topology
   ============================================================================ */
const SEC_K8S_BOXES = new Set(['k8s.Cluster', 'k8s.Namespace']);
const SEC_K8S_TOK = {
  'k8s.Ingress': '--um-green', 'k8s.Service': '--um-cyan', 'k8s.Deployment': '--um-accent',
  'k8s.StatefulSet': '--um-accent', 'k8s.Pod': '--um-cyan', 'k8s.ConfigMap': '--um-amber',
  'k8s.Secret': '--um-rose', 'k8s.PVC': '--um-violet', 'k8s.HPA': '--um-orange',
};
const SEC_K8S_RULES = {
  'k8s-hpa-bounds': 'HPA minReplicas must not exceed maxReplicas',
  'k8s-namespace': 'workload pods/deployments belong in a namespace when namespaces are present',
};
function secK8sGeo({ model, view, pos, memo }) {
  const { I, shown, boxes, open } = secBuildBoxes(model, view, SEC_K8S_BOXES, 'sec-boundary', n => ({
    strokeVar: n.type === 'k8s.Cluster' ? 'var(--um-border-2)' : 'var(--um-cyan)',
    fillVar: 'color-mix(in srgb, var(--um-cyan) 4%, var(--um-panel))',
  }));
  const shownSet = new Set(shown), P = id => (SEC_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const nodes = shown.filter(id => !open.has(id)).map(id => {
    const n = I.at.get(id), p = SEC_P(n), tok = SEC_K8S_TOK[n.type] || '--um-cyan';
    const badge = n.type === 'k8s.HPA' && p.maxReplicas ? `${p.minReplicas ?? 1}..${p.maxReplicas}` : p.replicas ? `${p.replicas}x` : '';
    const sub = n.type === 'k8s.Service' ? (p.serviceType || 'ClusterIP') : n.type === 'k8s.PVC' ? (p.size || 'PersistentVolume') : (p.image || p.host || '');
    const d = {
      id, label: elName(n), type: n.type || 'k8s.Pod', k: 'cloud', shape: 'sec-card',
      tag: kindWord(n.type || 'k8s.Pod').toUpperCase(), badge, sub,
      strokeVar: `var(${tok})`, accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 10%, var(--um-panel))`,
      aria: `${secWord('Pod', n)} ${elName(n)}`, col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['sec-card'].size(d) };
  });
  const edges = secEdgeList(model, view, I).filter(e => SEC_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to).map(e => {
    const lw = secLineWord('Routes To', e), lbl = EA_EDGE_LBL(e);
    return {
      id: e.id, _id: e.id, type: e.type || 'k8s.RoutesTo', from: e.from, to: e.to,
      label: lbl,
      end: { from: 'none', to: e.type === 'k8s.Mounts' || e.type === 'k8s.Reads' ? 'open' : 'arrow', ...(e.type === 'k8s.Scales' || e.type === 'k8s.Reads' ? { dashed: true } : {}) },
      cut: 240, aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
    };
  });
  function EA_EDGE_LBL(e) { const p = SEC_P(e); return [SEC_HAS(e.label) ? e.label : '', p.port ? `:${p.port}` : ''].filter(SEC_HAS).join(' ') || undefined; }
  const g = layoutTyped({ nodes, edges, ...(boxes.length ? { containers: boxes } : {}), direction: view.direction === 'down' ? 'down' : 'right', gap: 50, rgap: 54, labelGaps: true, repair: false, reroute: false }, memo);
  const legend = [
    secLeg('<rect x="3" y="2" width="22" height="12" rx="3" fill="var(--um-green-f)" stroke="var(--um-green)" stroke-width="1.4"/>', 'Ingress', 'Cluster ingress gateway'),
    secLeg('<rect x="3" y="2" width="22" height="12" rx="3" fill="var(--um-cyan-f)" stroke="var(--um-cyan)" stroke-width="1.4"/>', 'Service / Pod', 'Kubernetes workload & routing'),
    secLeg('<rect x="3" y="2" width="22" height="12" rx="3" fill="var(--um-violet-f)" stroke="var(--um-violet)" stroke-width="1.4"/>', 'PVC / Storage', 'Persistent storage claim'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return secSnapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, secGridVal(model, view));
}

registerDiagramType('infra.k8s', {
  title: 'Kubernetes architecture',
  pack: 'sec',
  untyped: 'Pod',
  untypedLine: 'Routes To',
  elements: ['k8s.Cluster', 'k8s.Namespace', 'k8s.Ingress', 'k8s.Service', 'k8s.Deployment', 'k8s.StatefulSet', 'k8s.Pod', 'k8s.HPA', 'k8s.PVC', 'k8s.ConfigMap', 'k8s.Secret'].map(type => ({ type, label: kindWord(type) })),
  lines: ['k8s.RoutesTo', 'k8s.Selects', 'k8s.Mounts', 'k8s.Scales', 'k8s.Reads'].map(type => ({ type, label: kindWord(type) })),
  props: {
    'k8s.Service': [{ key: 'serviceType', label: 'Service Type', kind: 'enum', options: ['ClusterIP', 'NodePort', 'LoadBalancer'] }],
    'k8s.Deployment': [{ key: 'replicas', label: 'Replicas', kind: 'number' }, { key: 'image', label: 'Image', kind: 'text' }],
    'k8s.HPA': [{ key: 'minReplicas', label: 'Min Replicas', kind: 'number' }, { key: 'maxReplicas', label: 'Max Replicas', kind: 'number' }],
    'k8s.PVC': [{ key: 'size', label: 'Storage Size', kind: 'text' }],
    'k8s.RoutesTo': [{ key: 'port', label: 'Port', kind: 'number' }],
  },
  boxes: (model, view) => secBuildBoxes(model, view, SEC_K8S_BOXES).boxes,
  flowRole: e => (!SEC_OBJ(e) ? null : ['k8s.Mounts', 'k8s.Reads', 'k8s.Scales'].includes(e.type) ? 'dep' : 'branch'),
  zoneOf: x => (!SEC_OBJ(x) ? null : x.type === 'k8s.Ingress' ? 'first' : ['k8s.PVC', 'k8s.ConfigMap', 'k8s.Secret', 'k8s.HPA'].includes(x.type) ? 'under' : null),
  layout: secK8sGeo,
  validate(model, view) {
    const out = [], I = secIdx(model), shown = new Set(SEC_ARR(view && view.nodeIds));
    const hasNs = [...shown].some(id => I.at.get(id)?.type === 'k8s.Namespace');
    SEC_ARR(model && model.nodes).forEach((n, i) => {
      if (!SEC_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const p = SEC_P(n);
      if (n.type === 'k8s.HPA' && Number.isFinite(p.minReplicas) && Number.isFinite(p.maxReplicas) && p.minReplicas > p.maxReplicas) {
        out.push({ level: 'error', rule: 'k8s-hpa-bounds', path: `nodes[${i}].props`, ids: [n.id], message: `k8s-hpa-bounds: HPA "${elName(n)}" minReplicas (${p.minReplicas}) > maxReplicas (${p.maxReplicas})` });
      }
      if (hasNs && ['k8s.Pod', 'k8s.Deployment', 'k8s.StatefulSet'].includes(n.type) && !n.parent) {
        out.push({ level: 'warning', rule: 'k8s-namespace', path: `nodes[${i}].parent`, ids: [n.id], message: `k8s-namespace: workload "${elName(n)}" has no namespace` });
      }
    });
    return out;
  },
  rules: SEC_K8S_RULES,
  word: secWordHook('Pod'),
  rows: secRowsHook(['serviceType', 'replicas', 'image', 'minReplicas', 'maxReplicas', 'size']),
  text: secTextHook(),
  describe(model, viewId) {
    const v = SEC_ARR(model && model.views).find(x => SEC_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = secIdx(model), ids = SEC_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a Kubernetes topology of ${secPlural(ids.length, 'resource')}.`,
      ...ids.map(id => { const n = I.at.get(id); return `${secWord('Pod', n)} ${elName(n)}.`; })].join('\n');
  },
  edits: secEdits('k8s.Pod', 'k8s.RoutesTo'),
});

/* ============================================================================
   9. infra.network — VPC / Subnets / Routing / Firewall / Peering
   ============================================================================ */
const SEC_NET_BOXES = new Set(['net.Region', 'net.VPC', 'net.Subnet']);
const SEC_CIDR_RE = /^\d{1,3}(?:\.\d{1,3}){3}\/\d{1,2}$/;
const SEC_NET_RULES = {
  'net-cidr': 'VPCs and subnets declare a valid IPv4 CIDR block',
  'net-subnet-tier': 'subnet tier is public, private or isolated',
};
function secNetGeo({ model, view, pos, memo }) {
  const { I, shown, boxes, open } = secBuildBoxes(model, view, SEC_NET_BOXES, 'sec-boundary', n => {
    const p = SEC_P(n), tier = String(p.tier || '').toLowerCase();
    const tok = tier === 'public' ? '--um-green' : tier === 'isolated' ? '--um-rose' : n.type === 'net.VPC' ? '--um-cyan' : '--um-amber';
    return {
      title: `${elName(n)}${p.cidr ? ` (${p.cidr})` : ''}${tier ? ` [${tier}]` : ''}`,
      strokeVar: `var(${tok})`,
      fillVar: `color-mix(in srgb, var(${tok}) 5%, var(--um-panel))`,
      dashed: n.type === 'net.Subnet' || n.type === 'net.Region',
    };
  });
  const shownSet = new Set(shown), P = id => (SEC_OBJ(pos) && Object.hasOwn(pos, id) ? pos[id] : [0, 0]);
  const nodes = shown.filter(id => !open.has(id)).map(id => {
    const n = I.at.get(id), p = SEC_P(n);
    const tok = n.type === 'net.Firewall' ? '--um-rose' : n.type === 'net.Gateway' || n.type === 'net.LoadBalancer' ? '--um-green' : n.type === 'net.Router' ? '--um-amber' : '--um-cyan';
    const d = {
      id, label: elName(n), type: n.type || 'net.Endpoint', k: n.type === 'net.Firewall' ? 'security' : 'cloud', shape: 'sec-card',
      tag: kindWord(n.type || 'net.Endpoint'), badge: p.cidr ? String(p.cidr) : '', sub: [p.az, p.nextHop].filter(SEC_HAS).join(' · '),
      strokeVar: `var(${tok})`, accentVar: `var(${tok})`, fillVar: `color-mix(in srgb, var(${tok}) 10%, var(--um-panel))`,
      aria: `${secWord('Endpoint', n)} ${elName(n)}${p.cidr ? ` ${p.cidr}` : ''}`, col: P(id)[0], row: P(id)[1],
    };
    return { ...d, ...SHAPE['sec-card'].size(d) };
  });
  const edges = secEdgeList(model, view, I).filter(e => SEC_OBJ(e) && typeof e.id === 'string' && shownSet.has(e.from) && shownSet.has(e.to) && e.from !== e.to).map(e => {
    const p = SEC_P(e), block = e.type === 'net.Blocks', lw = secLineWord('Route', e);
    const lbl = [SEC_HAS(e.label) ? e.label : '', p.cidr].filter(SEC_HAS).join(' ') || undefined;
    return {
      id: e.id, _id: e.id, type: e.type || 'net.Route', from: e.from, to: e.to,
      label: lbl,
      style: block ? 'security' : e.type === 'net.Peering' || e.type === 'net.Tunnel' ? 'dashed' : undefined,
      end: { from: e.type === 'net.Peering' ? 'open' : 'none', to: 'open', ...(e.type === 'net.Peering' || e.type === 'net.Tunnel' ? { dashed: true } : {}) },
      cut: 240, aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(I.at.get(e.from) || { id: e.from })} to ${elName(I.at.get(e.to) || { id: e.to })}`,
    };
  });
  const g = layoutTyped({ nodes, edges, ...(boxes.length ? { containers: boxes } : {}), direction: view.direction === 'down' ? 'down' : 'right', gap: 52, rgap: 54, labelGaps: true, repair: false, reroute: false }, memo);
  const legend = [
    secLeg('<rect x="3" y="2" width="22" height="12" rx="3" fill="var(--um-cyan-f)" stroke="var(--um-cyan)" stroke-width="1.4"/>', 'VPC / Subnet', 'Network boundary with CIDR'),
    secLeg('<rect x="3" y="2" width="22" height="12" rx="3" fill="var(--um-rose-f)" stroke="var(--um-rose)" stroke-width="1.4"/>', 'Firewall / NACL', 'Traffic inspection & filtering'),
  ];
  const slots = g.nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return secSnapGeo({ ...g, map: false, legend, slots, order: [...g.nodes.map(n => n.id), ...g.edges.map(e => e.id)] }, secGridVal(model, view));
}

registerDiagramType('infra.network', {
  title: 'network & VPC topology',
  pack: 'sec',
  untyped: 'Endpoint',
  untypedLine: 'Route',
  elements: ['net.Region', 'net.VPC', 'net.Subnet', 'net.Gateway', 'net.Firewall', 'net.LoadBalancer', 'net.Router', 'net.Endpoint'].map(type => ({ type, label: kindWord(type) })),
  lines: ['net.Route', 'net.Peering', 'net.Tunnel', 'net.Allows', 'net.Blocks'].map(type => ({ type, label: kindWord(type) })),
  props: {
    'net.VPC': [{ key: 'cidr', label: 'CIDR', kind: 'text' }],
    'net.Subnet': [{ key: 'cidr', label: 'CIDR', kind: 'text' }, { key: 'tier', label: 'Tier', kind: 'enum', options: ['public', 'private', 'isolated'] }, { key: 'az', label: 'AZ', kind: 'text' }],
    'net.Firewall': [{ key: 'rules', label: 'Rules Summary', kind: 'text' }],
    'net.Route': [{ key: 'cidr', label: 'Destination CIDR', kind: 'text' }],
  },
  boxes: (model, view) => secBuildBoxes(model, view, SEC_NET_BOXES).boxes,
  flowRole: e => (!SEC_OBJ(e) ? null : e.type === 'net.Peering' ? 'dep' : 'branch'),
  zoneOf: x => (!SEC_OBJ(x) ? null : x.type === 'net.Gateway' ? 'first' : x.type === 'net.Router' ? 'under' : null),
  layout: secNetGeo,
  validate(model, view) {
    const out = [], shown = new Set(SEC_ARR(view && view.nodeIds));
    SEC_ARR(model && model.nodes).forEach((n, i) => {
      if (!SEC_OBJ(n) || isGone(n) || !shown.has(n.id)) return;
      const p = SEC_P(n);
      if ((n.type === 'net.VPC' || n.type === 'net.Subnet') && p.cidr != null && !SEC_CIDR_RE.test(String(p.cidr).trim())) {
        out.push({ level: 'warning', rule: 'net-cidr', path: `nodes[${i}].props.cidr`, ids: [n.id], message: `net-cidr: "${elName(n)}" CIDR ${jsonText(p.cidr)} is not valid IPv4 CIDR` });
      }
      if (n.type === 'net.Subnet' && p.tier != null && !['public', 'private', 'isolated'].includes(String(p.tier).toLowerCase())) {
        out.push({ level: 'warning', rule: 'net-subnet-tier', path: `nodes[${i}].props.tier`, ids: [n.id], message: `net-subnet-tier: subnet "${elName(n)}" tier ${jsonText(p.tier)} should be public, private or isolated` });
      }
    });
    return out;
  },
  rules: SEC_NET_RULES,
  word: secWordHook('Endpoint'),
  rows: secRowsHook(['cidr', 'tier', 'az', 'rules']),
  text: secTextHook(),
  describe(model, viewId) {
    const v = SEC_ARR(model && model.views).find(x => SEC_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = secIdx(model), ids = SEC_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a network topology of ${secPlural(ids.length, 'element')}.`,
      ...ids.map(id => { const n = I.at.get(id), cidr = SEC_P(n).cidr; return `${secWord('Endpoint', n)} ${elName(n)}${cidr ? ` (${cidr})` : ''}.`; })].join('\n');
  },
  edits: secEdits('net.Endpoint', 'net.Route'),
});

/* ============================================================================
   10. infra.rack — Physical Datacenter Rack & Hardware Topology
   ============================================================================ */
const SEC_RACK_TOK = { switch: '--um-cyan', router: '--um-green', firewall: '--um-rose', storage: '--um-violet', ups: '--um-amber', pdu: '--um-orange', server: '--um-accent' };
const SEC_RACK_RULES = {
  'rack-u-bounds': 'rack device U range fits within cabinet totalU (1..totalU)',
  'rack-u-overlap': 'two devices in the same rack cabinet cannot occupy overlapping U slots',
};
SHAPE['rack-unit'] = {
  draw(n) {
    const { x, y, w, h } = n;
    const tok = n.accentVar || 'var(--um-accent)';
    return `<g class="node rack-unit" data-id="${esc(n.id)}" data-shape="rack-unit" tabindex="-1" role="img" aria-label="${esc(n.aria || elName(n))}">`
      + `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="3" class="n-mask"/>`
      + `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="3" class="n-body" fill="color-mix(in srgb, ${tok} 14%, var(--um-panel))" stroke="${tok}"/>`
      + `<rect x="${r2(x + 4)}" y="${r2(y + 4)}" width="6" height="${r2(Math.max(4, h - 8))}" rx="1.5" fill="${tok}"/>`
      + `<text x="${r2(x + 16)}" y="${r2(y + h / 2 + 4)}" class="c-name" fill="var(--um-text)" data-o="${esc(n.id)}" style="font:600 11px var(--um-mono, monospace)">${esc(fit(elName(n), 11, w - 82))}</text>`
      + `<text x="${r2(x + w - 8)}" y="${r2(y + h / 2 + 3.5)}" text-anchor="end" class="c-st" fill="var(--um-muted)" style="font:600 9.5px var(--um-mono, monospace)">${esc(n.uTag || '')}</text>`
      + `</g>`;
  },
};
function secRackGeo({ model, view, pos }) {
  const I = secIdx(model), shown = [...new Set(SEC_ARR(view && view.nodeIds))].filter(id => I.at.has(id));
  const cabinets = shown.filter(id => I.at.get(id).type === 'rack.Cabinet');
  const devices = shown.filter(id => I.at.get(id).type !== 'rack.Cabinet');
  const ord = (a, b) => {
    const pa = SEC_OBJ(pos) && Array.isArray(pos[a]) ? pos[a] : null, pb = SEC_OBJ(pos) && Array.isArray(pos[b]) ? pos[b] : null;
    if (pa && pb) return (pa[0] - pb[0]) || (pa[1] - pb[1]);
    return shown.indexOf(a) - shown.indexOf(b);
  };
  cabinets.sort(ord);
  const cabList = cabinets.length ? cabinets : ['__rack'];
  const byCab = new Map(cabList.map(c => [c, []]));
  devices.forEach(did => {
    const d = I.at.get(did), p = d.parent;
    if (p && byCab.has(p)) byCab.get(p).push(did);
    else byCab.get(cabList[0]).push(did);
  });
  const unitH = 18, cabW = 240, padX = 24, headH = 30, cabGap = 48, down = view.direction === 'down';
  const nodes = [], families = [], order = [], rails = [];
  let cursor = 24;
  cabList.forEach((cid, ci) => {
    const cn = cid === '__rack' ? null : I.at.get(cid);
    const totalU = cn && Number.isFinite(SEC_P(cn).totalU) && SEC_P(cn).totalU > 0 ? Math.min(48, Math.floor(SEC_P(cn).totalU)) : 16;
    const devs = byCab.get(cid) || [];
    const maxNeedU = devs.reduce((m, did) => {
      const p = SEC_P(I.at.get(did)), u0 = Number.isFinite(p.uStart) ? p.uStart : 1, uh = Number.isFinite(p.uHeight) && p.uHeight > 0 ? p.uHeight : 2;
      return Math.max(m, u0 + uh - 1);
    }, 0);
    const uCount = Math.max(totalU, maxNeedU);
    const fx = down ? 24 : cursor, fy = down ? cursor : 24;
    const fw = cabW + 2 * padX, fh = headH + uCount * unitH + 14;
    if (cn) {
      families.push({
        id: cid, label: elName(cn), title: `${elName(cn)} (${uCount}U)`,
        nodeIds: devs, shape: 'sec-boundary', strokeVar: 'var(--um-border-2)', dashed: false,
        fillVar: 'var(--um-panel-2)', x: fx, y: fy, w: fw, h: fh,
        aria: `Rack cabinet ${elName(cn)}, ${uCount}U`,
      });
      order.push(cid);
    }
    rails.push({ x: fx + padX, y: fy + headH, w: cabW, h: uCount * unitH, uCount, unitH });
    let nextAutoU = 1;
    devs.forEach((did, di) => {
      const dn = I.at.get(did), dp = SEC_P(dn);
      const uh = Number.isFinite(dp.uHeight) && dp.uHeight > 0 ? dp.uHeight : 2;
      const uStart = Number.isFinite(dp.uStart) && dp.uStart >= 1 ? dp.uStart : nextAutoU;
      nextAutoU = Math.max(nextAutoU, uStart + uh);
      // U1 is bottom-most in standard EIA-310 rack elevation
      const topSlot = uCount - (uStart + uh - 1);
      const ny = fy + headH + Math.max(0, topSlot) * unitH + 1;
      const nh = Math.max(14, uh * unitH - 2);
      const dt = String(dp.deviceType || 'server').toLowerCase();
      const tok = `var(${SEC_RACK_TOK[dt] || '--um-accent'})`;
      nodes.push({
        id: did, label: elName(dn), type: dn.type || 'rack.Device', k: 'cloud', shape: 'rack-unit',
        uTag: `U${uStart}${uh > 1 ? `..${uStart + uh - 1}` : ''}`, accentVar: tok,
        x: fx + padX + 4, y: ny, w: cabW - 8, h: nh, col: down ? 0 : ci, row: down ? ci * uCount + di : di,
        aria: `${secWord('Device', dn)} ${elName(dn)} at U${uStart} (${uh}U, ${dt})`,
      });
      order.push(did);
    });
    cursor += (down ? fh : fw) + cabGap;
  });
  const byId = idTable(Object.fromEntries(nodes.map(n => [n.id, n])));
  const links = secEdgeList(model, view, I).filter(e => SEC_OBJ(e) && typeof e.id === 'string' && byId[e.from] && byId[e.to] && e.from !== e.to).map((e, i) => {
    const s = byId[e.from], t = byId[e.to], xR = Math.max(s.x + s.w, t.x + t.w) + 14 + (i % 4) * 6;
    const lw = secLineWord('Rack Link', e);
    const lbl = [SEC_HAS(e.label) ? e.label : '', SEC_P(e).speed].filter(SEC_HAS).join(' ') || undefined;
    return {
      id: e.id, _id: e.id, type: e.type || 'rack.Link', from: e.from, to: e.to, s, t, fs: 'R', ts: 'R',
      p1: [s.x + s.w, s.y + s.h / 2], p2: [t.x + t.w, t.y + t.h / 2],
      pts: [[s.x + s.w, s.y + s.h / 2], [xR, s.y + s.h / 2], [xR, t.y + t.h / 2], [t.x + t.w, t.y + t.h / 2]],
      label: lbl,
      end: { from: 'none', to: 'none' }, aria: `${lw}${lbl ? ' ' + lbl : ''} from ${elName(s)} to ${elName(t)}`,
    };
  });
  const bounds = { x: 0, y: 0, w: r2((down ? cabW + 2 * padX + 48 : cursor) + 32), h: r2((down ? cursor : Math.max(240, ...rails.map(r => r.y + r.h + 24)))) };
  const legend = Object.entries(SEC_RACK_TOK).slice(0, 5).map(([k, tok]) => secLeg(`<rect x="3" y="3" width="22" height="10" rx="2" fill="color-mix(in srgb, var(${tok}) 18%, var(--um-panel))" stroke="var(${tok})" stroke-width="1.4"/>`, k[0].toUpperCase() + k.slice(1), `Rack hardware: ${k}`));
  const slots = nodes.map(n => ({ after: n.id, parent: null, x: r2(n.x + n.w / 2), y: r2(n.y + n.h / 2) }));
  return secSnapGeo({ nodes, edges: links, groups: [], families, lanes: [], byId, bounds, map: false, slots, legend, order: [...order, ...links.map(l => l.id)], rack: { rails } }, secGridVal(model, view));
}

registerDiagramType('infra.rack', {
  title: 'datacenter rack elevation',
  pack: 'sec',
  untyped: 'Device',
  untypedLine: 'Rack Link',
  elements: [{ type: 'rack.Cabinet', label: 'Rack Cabinet' }, { type: 'rack.Device', label: 'Rack Device' }],
  lines: [{ type: 'rack.Link', label: 'Physical Link' }],
  props: {
    'rack.Cabinet': [{ key: 'totalU', label: 'Total U', kind: 'number' }, { key: 'location', label: 'Location', kind: 'text' }],
    'rack.Device': [
      { key: 'deviceType', label: 'Hardware Kind', kind: 'enum', options: ['server', 'switch', 'router', 'storage', 'firewall', 'ups', 'pdu'] },
      { key: 'uStart', label: 'Start U', kind: 'number' },
      { key: 'uHeight', label: 'Height (U)', kind: 'number' },
      { key: 'powerW', label: 'Power (W)', kind: 'number' },
    ],
    'rack.Link': [{ key: 'speed', label: 'Speed', kind: 'text' }, { key: 'media', label: 'Media', kind: 'enum', options: ['fiber', 'copper', 'power'] }],
  },
  boxes: (model, view) => secBuildBoxes(model, view, new Set(['rack.Cabinet'])).boxes,
  layout: secRackGeo,
  draw(g) {
    if (!g.rack) return { under: '', over: '' };
    const lines = g.rack.rails.map(r => {
      const ticks = [];
      for (let u = 0; u <= r.uCount; u++) {
        const yy = r2(r.y + u * r.unitH);
        ticks.push(`<path d="M${r2(r.x)} ${yy}H${r2(r.x + r.w)}" stroke="var(--um-border)" stroke-width="0.6" stroke-dasharray="2 3"/>`);
        if (u < r.uCount && (r.uCount - u) % 2 === 0) {
          ticks.push(`<text x="${r2(r.x - 4)}" y="${r2(yy + r.unitH * 0.72)}" text-anchor="end" fill="var(--um-dim)" style="font:500 8px var(--um-mono, monospace)">${r.uCount - u}</text>`);
        }
      }
      return `<rect x="${r2(r.x)}" y="${r2(r.y)}" width="${r2(r.w)}" height="${r2(r.h)}" fill="var(--um-stage-bg)" stroke="var(--um-border-2)" stroke-width="1"/>${ticks.join('')}`;
    }).join('');
    return { under: `<g class="rack-rails">${lines}</g>`, over: '' };
  },
  validate(model, view) {
    const out = [], I = secIdx(model), shown = new Set(SEC_ARR(view && view.nodeIds));
    const slotsByCab = new Map();
    SEC_ARR(model && model.nodes).forEach((n, i) => {
      if (!SEC_OBJ(n) || isGone(n) || !shown.has(n.id) || n.type !== 'rack.Device') return;
      const p = SEC_P(n), u0 = p.uStart, uh = Number.isFinite(p.uHeight) ? p.uHeight : 1;
      if (u0 == null) return;
      const cab = I.at.get(n.parent), maxU = cab && Number.isFinite(SEC_P(cab).totalU) ? SEC_P(cab).totalU : 42;
      if (!Number.isFinite(u0) || u0 < 1 || u0 + uh - 1 > maxU) {
        out.push({ level: 'error', rule: 'rack-u-bounds', path: `nodes[${i}].props.uStart`, ids: [n.id], message: `rack-u-bounds: "${elName(n)}" U${u0}..U${u0 + uh - 1} exceeds 1..${maxU}` });
        return;
      }
      const key = n.parent || '__root';
      let used = slotsByCab.get(key); if (!used) slotsByCab.set(key, used = new Map());
      for (let u = u0; u < u0 + uh; u++) {
        if (used.has(u)) {
          out.push({ level: 'error', rule: 'rack-u-overlap', path: `nodes[${i}].props.uStart`, ids: [n.id, used.get(u)], message: `rack-u-overlap: "${elName(n)}" collides at U${u} with "${elName(I.at.get(used.get(u)))}"` });
          break;
        }
        used.set(u, n.id);
      }
    });
    return out;
  },
  rules: SEC_RACK_RULES,
  word: secWordHook('Device'),
  rows: secRowsHook(['deviceType', 'uStart', 'uHeight', 'powerW', 'totalU', 'location']),
  text: secTextHook(),
  describe(model, viewId) {
    const v = SEC_ARR(model && model.views).find(x => SEC_OBJ(x) && x.id === viewId);
    if (!v) throw new Error(`umlimator: no view ${jsonText(viewId)}`);
    const I = secIdx(model), ids = SEC_ARR(v.nodeIds).filter(id => I.at.has(id));
    return [`${labelOr(v.title, v.id)}: a rack topology of ${secPlural(ids.length, 'component')}.`,
      ...ids.map(id => { const n = I.at.get(id), p = SEC_P(n); return `${secWord('Device', n)} ${elName(n)}${p.uStart ? ` at U${p.uStart}` : ''}.`; })].join('\n');
  },
  edits: secEdits('rack.Device', 'rack.Link'),
});

export { SEC_STRIDE, SEC_SEV_TOK, SEC_K8S_TOK, SEC_RACK_TOK };
