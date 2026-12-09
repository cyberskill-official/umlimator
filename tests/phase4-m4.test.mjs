import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import '../src/packs/sec.js';
import { MOTION_ARCHETYPES, diagramOf } from '../src/core/registry.js';
import { apply } from '../src/core/apply.js';
import { layout, check } from '../src/map/api.js';
import { validate } from '../src/map/validate.js';
import { diff } from '../src/map/diff.js';
import { describe } from '../src/map/insight.js';
import { svgOf } from '../src/draw/svg.js';
import { overlapIssues } from '../src/layout/audit.js';
import { mapContext } from '../src/map/context.js';
import { tablesOf } from '../src/page/print.js';
import { autoStoriesFor } from '../src/map/stories.js';

const COLOR_RE = /#[0-9a-fA-F]{3,8}\b(?![\w-])|\brgba?\(|\bhsla?\(/g;

const EXISTING_SEC_TYPES = ['sec.threat-model', 'infra.k8s', 'infra.network', 'infra.rack'];
const PHASE4_SEC_TYPES = [
  'sec.attack-tree',
  'sec.attack-matrix',
  'rel.fault-tree',
  'sec.bowtie',
  'sec.auth-flow',
  'rel.event-tree',
  'sec.privacy-flow',
  'sec.compliance-map',
];

const INLINE_FIXTURES = {
  'sec.attack-tree': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'goal', type: 'sec.ThreatGoal', label: 'Steal Tokens', props: { likelihood: 'high' } },
      { id: 'or1', type: 'sec.OrGate', label: 'Entry Gate' },
      { id: 'and1', type: 'sec.AndGate', label: 'Pivot Gate' },
      { id: 's1', type: 'sec.AttackStep', label: 'SQLi Probe', props: { likelihood: 'medium', cost: '2k', feasible: true } },
      { id: 's2', type: 'sec.AttackStep', label: 'Phish Admin', props: { likelihood: 'high', cost: '1k', feasible: true } },
      { id: 's3', type: 'sec.AttackStep', label: 'Bypass MFA', props: { likelihood: 'low', cost: '15k', feasible: false } },
      { id: 'c1', type: 'sec.Countermeasure', label: 'WAF Rule' },
    ],
    edges: [
      { id: 'e1', type: 'sec.Decomposes', from: 'goal', to: 'or1' },
      { id: 'e2', type: 'sec.Decomposes', from: 'or1', to: 's1' },
      { id: 'e3', type: 'sec.Decomposes', from: 'or1', to: 'and1' },
      { id: 'e4', type: 'sec.Requires', from: 'and1', to: 's2' },
      { id: 'e5', type: 'sec.Requires', from: 'and1', to: 's3' },
      { id: 'e6', type: 'sec.Mitigates', from: 'c1', to: 's1', label: 'blocks' },
    ],
    views: [{ id: 'v', title: 'Attack Tree Fixture', diagram: 'sec.attack-tree', nodeIds: ['goal', 'or1', 'and1', 's1', 's2', 's3', 'c1'] }],
  }),
  'sec.attack-matrix': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'ta1', type: 'sec.Tactic', label: 'Initial Access', props: { tacticId: 'TA0001', order: 1 } },
      { id: 'ta2', type: 'sec.Tactic', label: 'Execution', props: { tacticId: 'TA0002', order: 2 } },
      { id: 't1', type: 'sec.Technique', label: 'Exploit App', parent: 'ta1', props: { techniqueId: 'T1190', coverage: 'covered', detections: 4 } },
      { id: 't2', type: 'sec.SubTechnique', label: 'Unix Shell', parent: 'ta2', props: { techniqueId: 'T1059.004', coverage: 'gap', detections: 0 } },
    ],
    edges: [{ id: 'k1', type: 'sec.KillChain', from: 't1', to: 't2', label: 'exec' }],
    views: [{ id: 'v', title: 'ATT&CK Matrix Fixture', diagram: 'sec.attack-matrix', nodeIds: ['ta1', 'ta2', 't1', 't2'] }],
  }),
  'rel.fault-tree': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'top', type: 'rel.TopEvent', label: 'Power Loss', props: { p: 0.001 } },
      { id: 'g1', type: 'rel.Gate', label: 'Dual Bus', props: { gate: 'AND' } },
      { id: 'g2', type: 'rel.Gate', label: 'Feed Logic', props: { gate: 'INHIBIT' } },
      { id: 'b1', type: 'rel.BasicEvent', label: 'Relay Fail', props: { p: 0.02 } },
      { id: 'u1', type: 'rel.UndevelopedEvent', label: 'Grid Trip', props: { p: 0.05 } },
      { id: 'h1', type: 'rel.HouseEvent', label: 'Peak Load', props: { state: 'TRUE' } },
    ],
    edges: [
      { id: 'f1', type: 'rel.FaultInput', from: 'top', to: 'g1' },
      { id: 'f2', type: 'rel.FaultInput', from: 'g1', to: 'b1' },
      { id: 'f3', type: 'rel.FaultInput', from: 'g1', to: 'g2' },
      { id: 'f4', type: 'rel.FaultInput', from: 'g2', to: 'u1' },
      { id: 'f5', type: 'rel.Conditioning', from: 'g2', to: 'h1', label: 'cond' },
    ],
    views: [{ id: 'v', title: 'Fault Tree Fixture', diagram: 'rel.fault-tree', nodeIds: ['top', 'g1', 'g2', 'b1', 'u1', 'h1'] }],
  }),
  'sec.bowtie': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'th1', type: 'sec.ThreatSource', label: 'Brute Force', props: { likelihood: 'high' } },
      { id: 'pb1', type: 'sec.PreventiveBarrier', label: 'Rate Limiter', props: { effectiveness: 0.9 } },
      { id: 'knot', type: 'sec.HazardKnot', label: 'Account Takeover', props: { rate: '1e-3/yr' } },
      { id: 'rb1', type: 'sec.RecoveryBarrier', label: 'Session Revoke', props: { effectiveness: 0.85 } },
      { id: 'co1', type: 'sec.Consequence', label: 'Data Leak', props: { severity: 'critical' } },
    ],
    edges: [
      { id: 'e1', type: 'sec.EscalationPath', from: 'th1', to: 'pb1' },
      { id: 'e2', type: 'sec.EscalationPath', from: 'pb1', to: 'knot' },
      { id: 'e3', type: 'sec.ConsequencePath', from: 'knot', to: 'rb1' },
      { id: 'e4', type: 'sec.ConsequencePath', from: 'rb1', to: 'co1' },
    ],
    views: [{ id: 'v', title: 'Bow-Tie Fixture', diagram: 'sec.bowtie', nodeIds: ['th1', 'pb1', 'knot', 'rb1', 'co1'] }],
  }),
  'sec.auth-flow': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'ua', type: 'sec.UserAgent', label: 'Browser' },
      { id: 'app', type: 'sec.ClientApp', label: 'SPA Client', props: { clientType: 'public', pkce: true, grant: 'PKCE' } },
      { id: 'idp', type: 'sec.AuthServer', label: 'IdP', props: { protocol: 'OIDC' } },
      { id: 'api', type: 'sec.ResourceAPI', label: 'Orders API' },
    ],
    edges: [
      { id: 'm1', type: 'sec.AuthMessage', from: 'ua', to: 'app', label: 'Sign In' },
      { id: 'm2', type: 'sec.Redirect', from: 'app', to: 'idp', label: '/authorize', props: { tls: true } },
      { id: 'm3', type: 'sec.TokenExchange', from: 'app', to: 'idp', label: 'POST /token', props: { tls: true, scope: 'read' } },
      { id: 'm4', type: 'sec.AuthMessage', from: 'app', to: 'api', label: 'Bearer JWT' },
    ],
    views: [{ id: 'v', title: 'Auth Flow Fixture', diagram: 'sec.auth-flow', nodeIds: ['ua', 'app', 'idp', 'api'] }],
  }),
  'rel.event-tree': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'init', type: 'rel.InitiatingEvent', label: 'Valve Leak', props: { freq: '1e-2/yr' } },
      { id: 'b1', type: 'rel.BarrierBranch', label: 'Sensor Trip', props: { prob: 0.99 } },
      { id: 'o1', type: 'rel.Outcome', label: 'Safe Stop', props: { severity: 'safe', prob: 0.0099 } },
      { id: 'o2', type: 'rel.Outcome', label: 'Major Spill', props: { severity: 'catastrophic', prob: 0.0001 } },
    ],
    edges: [
      { id: 'p1', type: 'rel.BranchPath', from: 'init', to: 'b1', label: 'Detected', props: { branch: 'success', prob: 0.99 } },
      { id: 'p2', type: 'rel.BranchPath', from: 'init', to: 'o2', label: 'Missed', props: { branch: 'failure', prob: 0.01 } },
      { id: 'p3', type: 'rel.BranchPath', from: 'b1', to: 'o1', label: 'Closed', props: { branch: 'success', prob: 1.0 } },
    ],
    views: [{ id: 'v', title: 'Event Tree Fixture', diagram: 'rel.event-tree', nodeIds: ['init', 'b1', 'o1', 'o2'] }],
  }),
  'sec.privacy-flow': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'eu', type: 'sec.ResidencyZone', label: 'EU Region', props: { region: 'EU-West', retention: '90d' } },
      { id: 'subj', type: 'sec.DataSubject', label: 'User' },
      { id: 'cons', type: 'sec.ConsentGate', label: 'Consent Gate', parent: 'eu', props: { basis: 'Consent' } },
      { id: 'proc', type: 'sec.Processor', label: 'Billing App', parent: 'eu', props: { piiClass: 'pii', purpose: 'Billing' } },
      { id: 'anon', type: 'sec.Anonymizer', label: 'Scrubber', parent: 'eu', props: { technique: 'k-Anon' } },
      { id: 'vault', type: 'sec.PIIVault', label: 'PII Vault', parent: 'eu', props: { retention: '90d' } },
    ],
    edges: [
      { id: 'e1', type: 'sec.PIIFlow', from: 'subj', to: 'cons', label: 'Profile', props: { piiClass: 'pii', lawfulBasis: 'Consent' } },
      { id: 'e2', type: 'sec.PIIFlow', from: 'cons', to: 'proc', label: 'Invoice', props: { piiClass: 'pii', lawfulBasis: 'Contract' } },
      { id: 'e3', type: 'sec.PIIFlow', from: 'proc', to: 'vault', label: 'Persist', props: { piiClass: 'pii', lawfulBasis: 'Contract' } },
      { id: 'e4', type: 'sec.AnonymizedFlow', from: 'proc', to: 'anon', label: 'Metrics' },
    ],
    views: [{ id: 'v', title: 'Privacy Flow Fixture', diagram: 'sec.privacy-flow', nodeIds: ['eu', 'subj', 'cons', 'proc', 'anon', 'vault'] }],
  }),
  'sec.compliance-map': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'soc2', type: 'sec.Framework', label: 'SOC 2', props: { version: '2017' } },
      { id: 'cc6', type: 'sec.FrameworkControl', label: 'Logical Access', parent: 'soc2', props: { controlId: 'CC6.1' } },
      { id: 'nc1', type: 'sec.NormalizedControl', label: 'Enforce MFA', props: { status: 'verified', owner: 'SecOps' } },
      { id: 'ev1', type: 'sec.Evidence', label: 'MFA Report', props: { artifactType: 'CSV', collectedAt: '2026-Q4' } },
    ],
    edges: [
      { id: 'm1', type: 'sec.MapsTo', from: 'cc6', to: 'nc1', label: 'maps' },
      { id: 'e1', type: 'sec.Evidences', from: 'ev1', to: 'nc1', label: 'proves' },
    ],
    views: [{ id: 'v', title: 'Compliance Map Fixture', diagram: 'sec.compliance-map', nodeIds: ['soc2', 'cc6', 'nc1', 'ev1'] }],
  }),
};

const VOID_TAGS = new Set(['path', 'rect', 'line', 'circle', 'ellipse', 'polygon', 'polyline', 'image', 'use']);
class MiniSvgNode {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.attrs = new Map();
    this.children = [];
    this.parentNode = null;
    this.dataset = {};
    this._classes = new Set();
    const st = new Map();
    this.style = {
      setProperty(k, v) { if (v === '' || v == null) st.delete(k); else st.set(k, String(v)); },
      getPropertyValue(k) { return st.get(k) || ''; },
      get opacity() { return st.get('opacity') || ''; },
      set opacity(v) { if (v === '' || v == null) st.delete('opacity'); else st.set('opacity', String(v)); },
    };
    const self = this;
    this.classList = {
      add: (...xs) => xs.forEach(x => self._classes.add(x)),
      remove: (...xs) => xs.forEach(x => self._classes.delete(x)),
      toggle: (x, f) => {
        const on = f !== undefined ? !!f : !self._classes.has(x);
        if (on) self._classes.add(x); else self._classes.delete(x);
        return on;
      },
      contains: x => self._classes.has(x),
    };
  }
  setAttribute(k, v) {
    this.attrs.set(k, String(v));
    if (k === 'class') this._classes = new Set(String(v).split(/\s+/).filter(Boolean));
    if (k.startsWith('data-')) this.dataset[k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = String(v);
  }
  getAttribute(k) { return k === 'class' ? [...this._classes].join(' ') : (this.attrs.get(k) ?? null); }
  hasAttribute(k) { return k === 'class' ? this._classes.size > 0 : this.attrs.has(k); }
  removeAttribute(k) { this.attrs.delete(k); if (k === 'class') this._classes.clear(); }
  appendChild(c) { c.parentNode = this; this.children.push(c); return c; }
  animate() { return { pause() {}, cancel() {}, play() {}, currentTime: 0 }; }
  matches(sel) {
    return sel.split(',').some(raw => {
      const s = raw.trim();
      if (!s) return false;
      const parts = s.split(/\s+/);
      const one = (el, tok) => {
        if (!el) return false;
        const cls = [...tok.matchAll(/\.([A-Za-z0-9_-]+)/g)].map(m => m[1]);
        const attrs = [...tok.matchAll(/\[([^=\]]+)(?:="([^"]*)")?\]/g)];
        const tag = tok.match(/^[A-Za-z][A-Za-z0-9-]*/)?.[0];
        return (!tag || el.tagName === tag.toUpperCase())
          && cls.every(c => el._classes.has(c))
          && attrs.every(([, k, v]) => (v !== undefined ? el.getAttribute(k) === v : el.hasAttribute(k)));
      };
      if (!one(this, parts.at(-1))) return false;
      let cur = this.parentNode;
      for (let i = parts.length - 2; i >= 0; i--) {
        while (cur && !one(cur, parts[i])) cur = cur.parentNode;
        if (!cur) return false;
        cur = cur.parentNode;
      }
      return true;
    });
  }
  querySelectorAll(sel) {
    const out = [];
    const walk = el => { for (const c of el.children) { if (c.matches(sel)) out.push(c); walk(c); } };
    walk(this);
    return out;
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}
function parseMiniSvg(html) {
  const root = new MiniSvgNode('root');
  const st = [root];
  for (const m of String(html).matchAll(/<\/?([A-Za-z][A-Za-z0-9:-]*)([^>]*?)(\/?)>/g)) {
    if (m[0].startsWith('</')) { if (st.length > 1) st.pop(); continue; }
    const el = new MiniSvgNode(m[1]);
    for (const a of m[2].matchAll(/([A-Za-z0-9:-]+)\s*=\s*"([^"]*)"/g)) el.setAttribute(a[1], a[2]);
    st.at(-1).appendChild(el);
    if (!m[3] && !VOID_TAGS.has(m[1].toLowerCase())) st.push(el);
  }
  return root.children[0];
}

test('M4 hygiene: src/packs/sec.js has zero color literals, zero nondeterministic/network calls, and preserves existing exports', () => {
  const src = readFileSync(new URL('../src/packs/sec.js', import.meta.url), 'utf8');
  assert.deepEqual(src.match(COLOR_RE) || [], [], 'sec.js must have zero literal colors');
  assert.doesNotMatch(src, /\bDate\.now\s*\(|\bMath\.random\s*\(|\bfetch\s*\(|\bXMLHttpRequest\b/, 'sec.js must be deterministic and offline');
  const lines = src.trimEnd().split('\n');
  let seenBody = false;
  lines.forEach((l, idx) => {
    if (l.startsWith('import ')) assert.equal(seenBody, false, `sec.js:${idx + 1} import after body`);
    else if (l !== '') seenBody = true;
  });
  assert.equal(lines.at(-1), 'export { SEC_STRIDE, SEC_SEV_TOK, SEC_K8S_TOK, SEC_RACK_TOK };');
  for (const id of [...EXISTING_SEC_TYPES, ...PHASE4_SEC_TYPES]) {
    const T = diagramOf({ diagram: id });
    assert.ok(T, `missing diagram type ${id}`);
    assert.equal(T.pack, 'sec', `${id} pack mismatch`);
  }
});

test('M4 contract: all 8 Phase 4 sec/rel types pass validate, deterministic layout, 3-tier SVG, grid/direction/pins, describe, edits, and motion', () => {
  for (const id of PHASE4_SEC_TYPES) {
    const T = diagramOf({ diagram: id });
    assert.ok(typeof T.title === 'string' && T.title.length > 0, `${id} title`);
    assert.ok(Array.isArray(T.elements) && T.elements.length > 0, `${id} elements`);
    assert.ok(Array.isArray(T.lines) && T.lines.length > 0, `${id} lines`);
    assert.ok(T.rules && typeof T.rules === 'object', `${id} rules`);
    assert.equal(typeof T.word, 'function', `${id} word`);
    assert.equal(typeof T.rows, 'function', `${id} rows`);
    assert.equal(typeof T.text, 'function', `${id} text`);
    assert.ok(T.edits && typeof T.edits.add === 'function' && typeof T.edits.connect === 'function' && typeof T.edits.rename === 'function' && typeof T.edits.remove === 'function' && typeof T.edits.moveTo === 'function', `${id} edits`);
    assert.ok(T.motion && MOTION_ARCHETYPES.includes(T.motion.archetype), `${id} archetype`);

    const m = INLINE_FIXTURES[id]();
    assert.deepEqual(validate(m).filter(p => p.level === 'error'), [], `${id} validate errors`);

    const g1 = layout(m, 'v');
    const g2 = layout(m, 'v');
    const sig = g => JSON.stringify({ nodes: g.nodes.map(n => [n.id, n.x, n.y, n.w, n.h]), edges: g.edges.map(e => [e.id, e.pts, e.lbl]), bounds: g.bounds });
    assert.equal(sig(g1), sig(g2), `${id} layout deterministic`);
    assert.deepEqual(overlapIssues(g1, id), [], `${id} overlapIssues`);
    assert.deepEqual(check(m, 'v'), [], `${id} check() clean`);

    const layers = typeof T.draw === 'function' ? T.draw(g1) : { under: '', over: '' };
    const svgText = svgOf(g1, { title: m.views[0].title, under: layers.under, over: layers.over });
    assert.ok(svgText.startsWith('<svg ') && svgText.endsWith('</svg>'), `${id} valid SVG`);
    assert.deepEqual(svgText.match(COLOR_RE) || [], [], `${id} SVG literal colors`);
    assert.ok(svgText.includes('n-mask') && svgText.includes('n-body') && svgText.includes('n-accent'), `${id} 3-tier SVG classes`);
    for (const n of g1.nodes) assert.ok(svgText.includes(`data-id="${n.id}"`), `${id} missing node ${n.id}`);

    // direction: 'down' & grid: 8
    const mGrid = { ...m, grid: 8, views: [{ ...m.views[0], direction: 'down', grid: 8 }] };
    const gd = layout(mGrid, 'v');
    for (const n of gd.nodes) {
      assert.equal(n.x % 8, 0, `${id} ${n.id}.x grid 8`);
      assert.equal(n.y % 8, 0, `${id} ${n.id}.y grid 8`);
      assert.equal(n.w % 8, 0, `${id} ${n.id}.w grid 8`);
      assert.equal(n.h % 8, 0, `${id} ${n.id}.h grid 8`);
    }

    // view.layout pin & stableFrom
    const pinTarget = g1.nodes.find(n => !T.boxes || !T.boxes(m, m.views[0]).some(b => b.id === n.id)) || g1.nodes[0];
    const mPin = { ...m, views: [{ ...m.views[0], layout: { [pinTarget.id]: [pinTarget.col, pinTarget.row + 1] } }] };
    const gp = layout(mPin, 'v');
    assert.equal(gp.byId[pinTarget.id].row, pinTarget.row + 1, `${id} view.layout pin`);

    // edits: add, rename, connect, moveTo, remove + diff/stableFrom
    const entry = T.elements[T.elements.length - 1];
    const mAdd = apply(m, T.edits.add(m, m.views[0], entry, 'Added Node', {}));
    assert.equal(mAdd.nodes.length, m.nodes.length + 1, `${id} edits.add`);
    const d = diff(m, mAdd);
    assert.ok(layout(d.model, 'v', { stableFrom: d.stableFrom }).nodes.length >= g1.nodes.length, `${id} stableFrom`);

    const mRen = apply(m, T.edits.rename(m, m.views[0], pinTarget.id, 'Renamed'));
    assert.equal(mRen.nodes.find(n => n.id === pinTarget.id).label, 'Renamed', `${id} edits.rename`);

    const other = g1.nodes.find(n => n.id !== pinTarget.id);
    if (other) {
      const mConn = apply(m, T.edits.connect(m, m.views[0], pinTarget.id, other.id, {}, T.lines[0]));
      assert.equal(mConn.edges.length, m.edges.length + 1, `${id} edits.connect`);
    }

    const mvCmds = T.edits.moveTo(m, m.views[0], pinTarget.id, { by: [1, 0] });
    const mMv = apply(m, mvCmds);
    assert.deepEqual(mMv.views[0].layout[pinTarget.id], [1, 0], `${id} edits.moveTo`);

    const addedId = mAdd.nodes.at(-1).id;
    const mRem = apply(mAdd, T.edits.remove(mAdd, mAdd.views[0], [addedId], true));
    assert.equal(mRem.nodes.length, m.nodes.length, `${id} edits.remove`);

    // describe
    const desc = describe(m, 'v');
    assert.ok(typeof desc === 'string' && desc.includes(m.views[0].title), `${id} describe`);

    // motion SPI: enter, interact, simulate (both boolean and { mode, active }), scrub(0..1), story
    const svgDom = parseMiniSvg(svgText);
    assert.doesNotThrow(() => {
      T.motion.enter(svgDom, g1, { still: true });
      T.motion.interact(svgDom, g1, pinTarget.id, true);
      T.motion.interact(svgDom, g1, pinTarget.id, false);
      if (typeof T.motion.simulate === 'function') {
        const h1 = T.motion.simulate(svgDom, g1, true, { still: true });
        if (h1 && h1.cancel) h1.cancel();
        T.motion.simulate(svgDom, g1, false);
        const h2 = T.motion.simulate(svgDom, g1, { mode: T.motion.controls?.[0] || 'trace', active: true }, { still: true });
        if (h2 && h2.cancel) h2.cancel();
        T.motion.simulate(svgDom, g1, { mode: T.motion.controls?.[0] || 'trace', active: false });
      }
      T.motion.scrub(svgDom, g1, 0);
      T.motion.scrub(svgDom, g1, 0.5);
      T.motion.scrub(svgDom, g1, 1);
    }, `${id} motion hooks`);
    assert.equal(svgDom.querySelectorAll('.um-wave, .um-trace-hot, .um-attack-edge, .um-rc-hot, .um-cell-hot').length, 0, `${id} scrub(1) clean`);
    for (const el of svgDom.querySelectorAll('.node, .edge-g, .family')) {
      const op = el.style.getPropertyValue('opacity');
      assert.ok(op === '' || Number(op) >= 0.999, `${id} scrub(1) resting opacity ${op}`);
    }
    const stories = autoStoriesFor(mapContext(m), 'v');
    assert.ok(Array.isArray(stories) && stories.length >= 1 && stories[0].steps.length >= 1, `${id} autoStoriesFor`);
  }
});

test('M4 domain validation rules fire accurately across all 8 new types', () => {
  // 1. sec.attack-tree cycle & invalid likelihood
  const atBad = INLINE_FIXTURES['sec.attack-tree']();
  atBad.edges.push({ id: 'cyc', type: 'sec.Decomposes', from: 's1', to: 'goal' });
  atBad.nodes[0].props.likelihood = 'impossible';
  const atProbs = validate(atBad);
  assert.ok(atProbs.some(p => p.rule === 'attack-tree-cycle' && p.level === 'error'));
  assert.ok(atProbs.some(p => p.rule === 'attack-tree-likelihood' && p.level === 'error'));

  // 2. sec.attack-matrix invalid coverage
  const mxBad = INLINE_FIXTURES['sec.attack-matrix']();
  mxBad.nodes[2].props.coverage = 'unknown';
  assert.ok(validate(mxBad).some(p => p.rule === 'mitre-coverage' && p.level === 'error'));

  // 3. rel.fault-tree out-of-range p & invalid gate
  const ftaBad = INLINE_FIXTURES['rel.fault-tree']();
  ftaBad.nodes[3].props.p = 1.5;
  ftaBad.nodes[1].props.gate = 'BOGUS';
  const ftaProbs = validate(ftaBad);
  assert.ok(ftaProbs.some(p => p.rule === 'fta-probability' && p.level === 'error'));
  assert.ok(ftaProbs.some(p => p.rule === 'fta-gate-kind' && p.level === 'error'));

  // 4. sec.bowtie invalid effectiveness
  const btBad = INLINE_FIXTURES['sec.bowtie']();
  btBad.nodes[1].props.effectiveness = 150;
  assert.ok(validate(btBad).some(p => p.rule === 'bowtie-effectiveness' && p.level === 'error'));

  // 5. sec.auth-flow tls: false error
  const auBad = INLINE_FIXTURES['sec.auth-flow']();
  auBad.edges[2].props.tls = false;
  assert.ok(validate(auBad).some(p => p.rule === 'auth-tls' && p.level === 'error'));

  // 6. rel.event-tree prob > 1 error
  const etaBad = INLINE_FIXTURES['rel.event-tree']();
  etaBad.edges[0].props.prob = 1.2;
  assert.ok(validate(etaBad).some(p => p.rule === 'eta-prob-range' && p.level === 'error'));

  // 7. sec.privacy-flow cross-border transfer without safeguard
  const prBad = INLINE_FIXTURES['sec.privacy-flow']();
  prBad.edges.push({ id: 'xb', type: 'sec.CrossBorderTransfer', from: 'proc', to: 'vault', props: { encrypted: false } });
  assert.ok(validate(prBad).some(p => p.rule === 'privacy-cross-border' && p.level === 'error'));

  // 8. sec.compliance-map invalid status
  const cmBad = INLINE_FIXTURES['sec.compliance-map']();
  cmBad.nodes[2].props.status = 'invalid-status';
  assert.ok(validate(cmBad).some(p => p.rule === 'compliance-status' && p.level === 'error'));
});

test('M4 audit 30 & audit 35 compliance for all 8 new types', () => {
  const cells = tr => [...tr.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map(m => m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
  const an = w => (/^[aeiou]/i.test(w) ? 'an ' : 'a ') + w;
  const drawnAs = w => (w === 'Line' ? 'a plain line' : an(w.toLowerCase()));
  const warn = console.warn; console.warn = () => {};
  try {
    for (const d of PHASE4_SEC_TYPES) {
      const seen = {};
      for (const type of [undefined, '', 'fooBar']) {
        const has = type === undefined ? {} : { type }, q = JSON.stringify(type);
        const not = eg => (type === undefined ? `has no <notation>.<Name> type (${eg})` : `type ${q} is not <notation>.<Name> (${eg})`);
        const m = {
          schemaVersion: 2,
          nodes: [{ id: 'x', label: 'Thing', ...has, members: [{ id: 'mm', label: 'zork', ...has }] }, { id: 'a', label: 'A' }, { id: 'b', label: 'B' }],
          edges: [],
          views: [{ id: 'v', diagram: d, title: 'V', nodeIds: ['x', 'a', 'b'], edges: [{ id: 'e', from: 'a', to: 'b', label: 'qux', ...has }] }],
        };
        const g = layout(m, 'v'), n = g.nodes.find(y => y.id === 'x'), e = g.edges.find(y => y.id === 'e' || (y.ids || []).includes('e'));
        const ps = validate(m), at = p => (ps.find(y => y.path === p) || {}).message, ctx = mapContext(m), [els, lines] = tablesOf(ctx, ctx.V.v, ctx.buildGeo('v'));
        const row = els.rows.find(r => r.includes('<b>Thing</b>')), k = row && cells(row)[1], desc = describe(m, 'v'), lr = lines.rows[0], lk = lr && cells(lr).at(-1);
        const word = n && typeof n.aria === 'string' && n.aria.includes(' Thing') ? n.aria.slice(0, n.aria.indexOf(' Thing')) : null;
        if (type !== 'fooBar') seen.node ??= n && n.aria; else assert.equal(word, k, `${d} fooBar node word mismatch`);
        if (type === '') assert.equal(n && n.aria, seen.node, `${d} "" node aria differs from undefined`);
        if (type !== 'fooBar') {
          assert.ok(word && k === word, `${d} ${q} node Kind mismatch: ${n?.aria} vs ${k}`);
          assert.ok(new RegExp(`\\b${word}`, 'i').test(desc) && /Thing/.test(desc), `${d} ${q} describe missing ${word} Thing`);
          if (type === '') assert.equal(at('nodes[0].type'), `type "" is not <notation>.<Name> (uml.Class): drawn as ${an(String(word).toLowerCase())}`);
          assert.equal(at('nodes[0].members[0].type'), `${not('uml.Property')}: not drawn`);
        }
        const lw = e && typeof e.aria === 'string' ? e.aria.slice(0, Math.min(...[' qux', ' from'].map(w => e.aria.indexOf(w)).filter(i => i > 0))) : null;
        if (type !== 'fooBar') seen.line ??= e && e.aria;
        if (type === '') assert.equal(e && e.aria, seen.line, `${d} "" line aria differs from undefined`);
        assert.ok(lk === lw || (type === 'fooBar' && lw === 'Line' && lk === 'fooBar'), `${d} ${q} line Kind mismatch: ${e?.aria} vs ${lk}`);
        assert.equal(at('views[0].edges[0].type'), `${not('uml.Dependency')}: drawn as ${drawnAs(type === 'fooBar' && lw === 'fooBar' ? 'Line' : lw)}`);
      }

      const relabel = (m, val) => {
        const go = x => { if (x && typeof x === 'object' && x.id != null) { if (val === undefined) delete x.label; else x.label = val; } };
        (m.nodes || []).forEach(go);
        (m.edges || []).forEach(go);
        return m;
      };
      const said = m => {
        const ctx = mapContext(m);
        return { validate: validate(m).map(p => p.message), svg: ctx.buildView('v').markup.replace(/\bg\d+-/g, 'g-'), describe: describe(m, 'v'), pdf: tablesOf(ctx, ctx.V.v, layout(m, 'v')) };
      };
      const m0 = INLINE_FIXTURES[d]();
      const none = said(relabel(structuredClone(m0), undefined));
      const blank = said(relabel(structuredClone(m0), ''));
      assert.deepEqual(blank.validate, none.validate, `${d} audit 35 validate mismatch`);
      assert.deepEqual(blank.describe, none.describe, `${d} audit 35 describe mismatch`);
      assert.deepEqual(blank.pdf, none.pdf, `${d} audit 35 pdf mismatch`);
      assert.deepEqual(blank.svg, none.svg, `${d} audit 35 svg mismatch`);
      [...blank.svg.matchAll(/aria-label="([^"]*)"/g)].map(x => x[1]).forEach(a => {
        assert.ok(a.trim() && !/ {2}| ,| (of|in|to|from)$/.test(a), `${d} bad aria-label: ${JSON.stringify(a)}`);
      });
    }
  } finally { console.warn = warn; }
});

test('M4 regression: string-view edits.add, sec.auth-flow long-label spacing, and SEC_P4_pinOf own-property guard', () => {
  for (const id of [...EXISTING_SEC_TYPES, ...PHASE4_SEC_TYPES]) {
    const T = diagramOf({ diagram: id });
    const e0 = typeof T.elements[0] === 'string' ? T.elements[0] : T.elements[0].type;
    const m = {
      schemaVersion: 2,
      root: 'v',
      nodes: [{ id: 'n1', type: e0, label: 'Existing' }],
      edges: [],
      views: [{ id: 'v', title: 'Test', diagram: id, nodeIds: ['n1'] }],
    };
    const cmds = T.edits.add(m, 'v', T.elements[0], 'Added By String View', {});
    assert.ok(Array.isArray(cmds) && cmds.length > 0 && cmds[0].view === 'v', `${id} edits.add with string view must emit view: "v"`);
    const next = apply(m, cmds);
    assert.equal(next.nodes.length, 2, `${id} apply(edits.add) adds node`);
    assert.equal(next.views[0].nodeIds.length, 2, `${id} apply(edits.add) adds nodeId to view`);
  }

  const authLong = {
    schemaVersion: 2,
    root: 'v',
    nodes: [
      { id: 'ua', type: 'sec.UserAgent', label: 'Enterprise Corporate Managed Browser Session Agent' },
      { id: 'app', type: 'sec.ClientApp', label: 'Enterprise Confidential OAuth2 Relying Party Client' },
      { id: 'idp', type: 'sec.AuthServer', label: 'Enterprise Federated OIDC Identity Provider Server' },
      { id: 'api', type: 'sec.ResourceAPI', label: 'Enterprise Protected Financial Ledger Resource API' },
    ],
    edges: [
      { id: 'e1', type: 'sec.AuthMessage', from: 'ua', to: 'app', label: 'open' },
      { id: 'e2', type: 'sec.Redirect', from: 'app', to: 'idp', label: 'authorize' },
    ],
    views: [{ id: 'v', title: 'Long Auth Flow', diagram: 'sec.auth-flow', nodeIds: ['ua', 'app', 'idp', 'api'] }],
  };
  const gAuth = layout(authLong, 'v');
  assert.deepEqual(overlapIssues(gAuth, 'sec.auth-flow'), [], 'sec.auth-flow long labels must not overlap');
  assert.deepEqual(check(authLong, 'v').filter(x => x.message.includes('overlap')), [], 'sec.auth-flow check() overlaps');

  // SEC_P4_pinOf ignores inherited prototype properties when node id matches Object.prototype keys
  const mProto = {
    schemaVersion: 2,
    root: 'v',
    nodes: [
      { id: 'toString', type: 'sec.ClientApp', label: 'Client' },
      { id: 'valueOf', type: 'sec.AuthServer', label: 'IdP' },
    ],
    edges: [],
    views: [{ id: 'v', title: 'Proto Pin', diagram: 'sec.auth-flow', nodeIds: ['toString', 'valueOf'], layout: {} }],
  };
  assert.doesNotThrow(() => layout(mProto, 'v'));
  const gp = layout(mProto, 'v');
  assert.equal(gp.byId.toString.col, 0);
});
