import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import '../src/packs/sysml2.js';
import { MOTION_ARCHETYPES, diagramOf } from '../src/core/registry.js';
import { apply } from '../src/core/apply.js';
import { layout, check } from '../src/map/api.js';
import { validate } from '../src/map/validate.js';
import { diff } from '../src/map/diff.js';
import { describe } from '../src/map/insight.js';
import { mapContext } from '../src/map/context.js';
import { autoStoriesFor } from '../src/map/stories.js';
import { overlapIssues } from '../src/layout/audit.js';
import { tablesOf } from '../src/page/print.js';

const COLOR_RE = /#[0-9a-fA-F]{3,8}\b(?![\w-])|\brgba?\(|\bhsla?\(/g;

const PRESERVED_TYPES = ['ed.timeline', 'ed.fishbone', 'ed.freeform', 'sysml.v2'];

const NEW_M2_TYPES = [
  'sysml2.general',
  'sysml2.interconnection',
  'sys.stock-flow',
  'sysml2.action-flow',
  'sysml2.state-transition',
  'sysml2.sequence',
  'sysml2.grid',
  'sysml2.browser',
  'sys.queuing',
];

const FIXTURES = {
  'sysml2.general': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'pkg', type: 'sysml2.Package', label: 'Powertrain' },
      { id: 'vdef', type: 'sysml2.PartDef', label: 'MotorDef', parent: 'pkg', props: { attributes: ['power : Real'] } },
      { id: 'u1', type: 'sysml2.PartUsage', label: 'frontMotor', parent: 'pkg' },
      { id: 'p1', type: 'sysml2.Port', label: 'shaftPort', parent: 'pkg' },
      { id: 'r1', type: 'sysml2.Requirement', label: 'TorqueReq', parent: 'pkg', props: { reqId: 'REQ-10' } },
    ],
    edges: [
      { id: 'e1', type: 'sysml2.Specialize', from: 'u1', to: 'vdef', label: ':>' },
      { id: 'e2', type: 'sysml2.Composite', from: 'vdef', to: 'p1', label: 'shaft' },
      { id: 'e3', type: 'sysml2.Satisfy', from: 'vdef', to: 'r1', label: 'satisfy' },
    ],
    views: [{ id: 'v', title: 'General View', diagram: 'sysml2.general', nodeIds: ['pkg', 'vdef', 'u1', 'p1', 'r1'] }],
  }),
  'sysml2.interconnection': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'sys', type: 'sysml2.Package', label: 'BatterySys' },
      { id: 'bms', type: 'sysml2.Part', label: 'BMS', parent: 'sys', props: { type: 'Controller' } },
      { id: 'po', type: 'sysml2.Port', label: 'cmdOut', parent: 'sys', props: { dir: 'out', item: 'Signal' } },
      { id: 'pi', type: 'sysml2.Port', label: 'cmdIn', parent: 'sys', props: { dir: 'in', item: 'Signal' } },
      { id: 'pack', type: 'sysml2.Part', label: 'Cells', parent: 'sys', props: { type: 'Pack' } },
    ],
    edges: [
      { id: 'e1', type: 'sysml2.Binding', from: 'bms', to: 'po', label: '=' },
      { id: 'e2', type: 'sysml2.Flow', from: 'po', to: 'pi', label: 'GateCmd' },
      { id: 'e3', type: 'sysml2.Flow', from: 'pi', to: 'pack', label: '400V' },
    ],
    views: [{ id: 'v', title: 'Interconnection View', diagram: 'sysml2.interconnection', nodeIds: ['sys', 'bms', 'po', 'pi', 'pack'] }],
  }),
  'sys.stock-flow': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'src', type: 'sys.SourceSink', label: 'Supply' },
      { id: 'v1', type: 'sys.FlowValve', label: 'Inflow', props: { rate: '10/d' } },
      { id: 'stk', type: 'sys.Stock', label: 'Buffer', props: { initial: '100', unit: 'u', level: 0.6 } },
      { id: 'aux', type: 'sys.Auxiliary', label: 'Gap', props: { rate: 'T - B' } },
      { id: 'lp', type: 'sys.LoopMarker', label: 'B1', props: { polarity: 'B1' } },
    ],
    edges: [
      { id: 'f1', type: 'sys.MaterialFlow', from: 'src', to: 'v1' },
      { id: 'f2', type: 'sys.MaterialFlow', from: 'v1', to: 'stk' },
      { id: 'i1', type: 'sys.InfoLink', from: 'stk', to: 'aux', props: { polarity: '-' } },
      { id: 'i2', type: 'sys.InfoLink', from: 'aux', to: 'v1', props: { polarity: '+' } },
    ],
    views: [{ id: 'v', title: 'Stock & Flow', diagram: 'sys.stock-flow', nodeIds: ['src', 'v1', 'stk', 'aux', 'lp'] }],
  }),
  'sysml2.action-flow': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'lane', type: 'sysml2.Partition', label: 'Control' },
      { id: 's', type: 'sysml2.StartNode', label: 'Start', parent: 'lane' },
      { id: 'a1', type: 'sysml2.Action', label: 'Sense', parent: 'lane', props: { duration: '5ms' } },
      { id: 'd', type: 'sysml2.Decision', label: 'Safe?', parent: 'lane' },
      { id: 'f', type: 'sysml2.ForkJoin', label: 'Fork' },
      { id: 'a2', type: 'sysml2.Action', label: 'Brake', props: { duration: '15ms' } },
      { id: 'end', type: 'sysml2.DoneNode', label: 'Done' },
    ],
    edges: [
      { id: 'e1', type: 'sysml2.Succession', from: 's', to: 'a1' },
      { id: 'e2', type: 'sysml2.ItemFlow', from: 'a1', to: 'd', label: 'range' },
      { id: 'e3', type: 'sysml2.Succession', from: 'd', to: 'f', label: '[no]' },
      { id: 'e4', type: 'sysml2.Succession', from: 'f', to: 'a2' },
      { id: 'e5', type: 'sysml2.Succession', from: 'a2', to: 'end' },
    ],
    views: [{ id: 'v', title: 'Action Flow', diagram: 'sysml2.action-flow', nodeIds: ['lane', 's', 'a1', 'd', 'f', 'a2', 'end'] }],
  }),
  'sysml2.state-transition': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'init', type: 'sysml2.InitialState', label: 'Initial' },
      { id: 's1', type: 'sysml2.State', label: 'Idle', props: { entry: 'clear()', do: 'poll()' } },
      { id: 'comp', type: 'sysml2.CompositeState', label: 'Active' },
      { id: 's2', type: 'sysml2.State', label: 'Running', parent: 'comp', props: { do: 'run()', exit: 'stop()' } },
      { id: 'fin', type: 'sysml2.FinalState', label: 'Off' },
    ],
    edges: [
      { id: 't1', type: 'sysml2.Transition', from: 'init', to: 's1' },
      { id: 't2', type: 'sysml2.Transition', from: 's1', to: 's2', props: { trigger: 'start', guard: 'ready', effect: 'initHw' } },
      { id: 't3', type: 'sysml2.Transition', from: 's2', to: 'fin', props: { trigger: 'shutdown' } },
    ],
    views: [{ id: 'v', title: 'State Transition', diagram: 'sysml2.state-transition', nodeIds: ['init', 's1', 'comp', 's2', 'fin'] }],
  }),
  'sysml2.sequence': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'act', type: 'sysml2.ActorLifeline', label: 'Operator' },
      { id: 'ctrl', type: 'sysml2.PartLifeline', label: 'Controller' },
      { id: 'drv', type: 'sysml2.PartLifeline', label: 'MotorDrive' },
      { id: 'frag', type: 'sysml2.CombinedFragment', label: 'retry', props: { operator: 'loop', covers: ['ctrl', 'drv'], fromMsg: 1, toMsg: 1 } },
    ],
    edges: [
      { id: 'm1', type: 'sysml2.Message', from: 'act', to: 'ctrl', label: 'startCmd()', props: { sort: 'sync' } },
      { id: 'm2', type: 'sysml2.Message', from: 'ctrl', to: 'drv', label: 'setTorque(50)', props: { sort: 'async' } },
      { id: 'm3', type: 'sysml2.Message', from: 'drv', to: 'ctrl', label: 'ack', props: { sort: 'reply' } },
    ],
    views: [{ id: 'v', title: 'Sequence View', diagram: 'sysml2.sequence', nodeIds: ['act', 'ctrl', 'drv', 'frag'] }],
  }),
  'sysml2.grid': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'r1', type: 'sysml2.RowItem', label: 'StopDist', props: { kind: 'req', reqId: 'R-1' } },
      { id: 'r2', type: 'sysml2.RowItem', label: 'CoolCap', props: { kind: 'req', reqId: 'R-2' } },
      { id: 'c1', type: 'sysml2.ColItem', label: 'Brakes', props: { kind: 'part' } },
      { id: 'c2', type: 'sysml2.ColItem', label: 'HILTest', props: { kind: 'verif' } },
    ],
    edges: [
      { id: 'e1', type: 'sysml2.Satisfy', from: 'r1', to: 'c1' },
      { id: 'e2', type: 'sysml2.Verify', from: 'r1', to: 'c2' },
      { id: 'e3', type: 'sysml2.Allocate', from: 'r2', to: 'c1' },
    ],
    views: [{ id: 'v', title: 'Traceability Grid', diagram: 'sysml2.grid', nodeIds: ['r1', 'r2', 'c1', 'c2'] }],
  }),
  'sysml2.browser': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'pkg', type: 'sysml2.Package', label: 'Vehicle' },
      { id: 'pd', type: 'sysml2.PartDef', label: 'Chassis', parent: 'pkg' },
      { id: 'pu', type: 'sysml2.PartUsage', label: 'axle', parent: 'pd', props: { type: 'Axle', mult: '2' } },
      { id: 'pt', type: 'sysml2.Port', label: 'hub', parent: 'pu', props: { type: 'MechPort' } },
      { id: 'at', type: 'sysml2.Attribute', label: 'mass', parent: 'pd', props: { type: 'Real' } },
    ],
    edges: [],
    views: [{ id: 'v', title: 'Model Browser', diagram: 'sysml2.browser', nodeIds: ['pkg', 'pd', 'pu', 'pt', 'at'] }],
  }),
  'sys.queuing': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'arr', type: 'sys.Arrival', label: 'Ingress', props: { rate: 120 } },
      { id: 'q1', type: 'sys.Queue', label: 'WaitQueue', props: { rho: 0.82, discipline: 'FIFO' } },
      { id: 'srv', type: 'sys.Server', label: 'Workers', props: { mu: 50, servers: 3, rho: 0.8 } },
      { id: 'rtr', type: 'sys.Router', label: 'Route' },
      { id: 'snk', type: 'sys.Sink', label: 'Done' },
    ],
    edges: [
      { id: 'e1', type: 'sys.ArrivalFlow', from: 'arr', to: 'q1', label: '120/s' },
      { id: 'e2', type: 'sys.ServiceFlow', from: 'q1', to: 'srv' },
      { id: 'e3', type: 'sys.RouteFlow', from: 'srv', to: 'rtr' },
      { id: 'e4', type: 'sys.RouteFlow', from: 'rtr', to: 'snk', props: { prob: 0.9 } },
    ],
    views: [{ id: 'v', title: 'Queuing Network', diagram: 'sys.queuing', nodeIds: ['arr', 'q1', 'srv', 'rtr', 'snk'] }],
  }),
};

function makeMiniSvg(markup) {
  const VOID_TAGS = new Set(['path', 'rect', 'line', 'circle', 'ellipse', 'polygon', 'polyline', 'image', 'use']);
  class MiniEl {
    constructor(tag) {
      this.tagName = tag.toUpperCase();
      this.attrs = new Map();
      this.children = [];
      this.parentNode = null;
      this.dataset = {};
      this._classes = new Set();
      this._text = '';
      const self = this;
      this.classList = {
        add: (...xs) => xs.forEach(x => self._classes.add(x)),
        remove: (...xs) => xs.forEach(x => self._classes.delete(x)),
        toggle: (x, f) => {
          const on = f !== undefined ? !!f : !self._classes.has(x);
          if (on) self._classes.add(x);
          else self._classes.delete(x);
          return on;
        },
        contains: x => self._classes.has(x),
      };
      const st = new Map();
      this.style = {
        setProperty(k, v) { if (v === '' || v == null) st.delete(k); else st.set(k, String(v)); },
        getPropertyValue(k) { return st.get(k) || ''; },
        get opacity() { return st.get('opacity') || ''; },
        set opacity(v) { if (v === '' || v == null) st.delete('opacity'); else st.set('opacity', String(v)); },
        get transform() { return st.get('transform') || ''; },
        set transform(v) { if (v === '' || v == null) st.delete('transform'); else st.set('transform', String(v)); },
      };
    }
    get lastChild() { return this.children[this.children.length - 1] || null; }
    get ownerDocument() { return { createElementNS: (_ns, t) => new MiniEl(t), createElement: t => new MiniEl(t) }; }
    setAttribute(k, v) {
      this.attrs.set(k, String(v));
      if (k === 'class') this._classes = new Set(String(v).split(/\s+/).filter(Boolean));
      if (k.startsWith('data-')) this.dataset[k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = String(v);
    }
    getAttribute(k) { return k === 'class' ? [...this._classes].join(' ') : (this.attrs.get(k) ?? null); }
    hasAttribute(k) { return k === 'class' ? this._classes.size > 0 : this.attrs.has(k); }
    removeAttribute(k) { this.attrs.delete(k); if (k === 'class') this._classes.clear(); }
    appendChild(c) { if (c.parentNode) c.remove(); c.parentNode = this; this.children.push(c); return c; }
    removeChild(c) { if (c && c.parentNode === this) c.remove(); return c; }
    remove() {
      if (this.parentNode) {
        this.parentNode.children = this.parentNode.children.filter(c => c !== this);
        this.parentNode = null;
      }
    }
    animate() { return { pause() {}, cancel() {}, play() {}, currentTime: 0 }; }
    matches(sel) {
      return sel.split(',').some(raw => {
        const s = raw.replace(/:scope\s*>\s*/g, '').trim();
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
  const root = new MiniEl('root');
  const st = [root];
  for (const m of String(markup).matchAll(/<\/?([A-Za-z][A-Za-z0-9:-]*)([^>]*?)(\/?)>/g)) {
    if (m[0].startsWith('</')) { if (st.length > 1) st.pop(); continue; }
    const el = new MiniEl(m[1]);
    for (const a of m[2].matchAll(/([A-Za-z0-9:-]+)\s*=\s*"([^"]*)"/g)) el.setAttribute(a[1], a[2]);
    st.at(-1).appendChild(el);
    if (!m[3] && !VOID_TAGS.has(m[1].toLowerCase())) st.push(el);
  }
  return root.children[0];
}

test('src/packs/sysml2.js has zero color literals, zero RNG/clock, single-line imports/export, and preserves existing 4 types', () => {
  const src = readFileSync(new URL('../src/packs/sysml2.js', import.meta.url), 'utf8');
  assert.deepEqual(src.match(COLOR_RE) || [], [], 'sysml2.js must contain zero color literals');
  assert.doesNotMatch(src, /\bDate\.now\s*\(|\bMath\.random\s*\(|\bfetch\s*\(|\bXMLHttpRequest\b/);

  const lines = src.trimEnd().split('\n');
  let seenBody = false;
  lines.forEach((l, i) => {
    if (l.startsWith('import ')) assert.equal(seenBody, false, `import after body at line ${i + 1}`);
    else if (l !== '') seenBody = true;
  });
  assert.ok(lines[lines.length - 1].startsWith('export {'), 'sysml2.js must end with single-line export { ... };');

  for (const id of PRESERVED_TYPES) {
    const T = diagramOf({ diagram: id });
    assert.ok(T && T.pack === 'sysml2', `preserved type ${id} missing`);
  }
});

test('all 9 new M2 types register with full descriptors, 3-tier SVG geometry, grid/direction/pin support, and edits', () => {
  for (const id of NEW_M2_TYPES) {
    const T = diagramOf({ diagram: id });
    assert.ok(T, `missing diagram type ${id}`);
    assert.equal(T.pack, 'sysml2');
    assert.ok(typeof T.title === 'string' && T.title.length > 0);
    assert.ok(Array.isArray(T.elements) && T.elements.length > 0);
    assert.ok(Array.isArray(T.lines) && T.lines.length > 0);
    assert.ok(T.rules && typeof T.rules === 'object');
    assert.equal(typeof T.validate, 'function');
    assert.equal(typeof T.describe, 'function');
    assert.equal(typeof T.word, 'function');
    assert.equal(typeof T.rows, 'function');
    assert.equal(typeof T.text, 'function');
    for (const op of ['add', 'connect', 'rename', 'remove', 'moveTo']) {
      assert.equal(typeof T.edits?.[op], 'function', `${id} missing edits.${op}`);
    }

    const m = FIXTURES[id]();
    const errs = validate(m).filter(p => p.level === 'error');
    assert.deepEqual(errs, [], `${id} validate errors: ${JSON.stringify(errs)}`);

    const g1 = layout(m, 'v');
    const g2 = layout(m, 'v');
    assert.deepEqual(
      g1.nodes.map(n => [n.id, n.x, n.y, n.w, n.h]),
      g2.nodes.map(n => [n.id, n.x, n.y, n.w, n.h]),
      `${id} layout not deterministic`,
    );
    assert.deepEqual(overlapIssues(g1, id), [], `${id} node overlaps`);
    assert.deepEqual(check(m, 'v'), [], `${id} check() issues`);

    const { markup } = mapContext(m).buildView('v');
    assert.ok(markup.startsWith('<svg ') && markup.endsWith('</svg>'), `${id} invalid svg`);
    assert.deepEqual(markup.match(COLOR_RE) || [], [], `${id} SVG contains color literal`);
    assert.ok(markup.includes('n-mask') && markup.includes('n-body') && markup.includes('n-accent'), `${id} missing 3-tier .n-mask/.n-body/.n-accent`);
    for (const n of g1.nodes) {
      assert.ok(markup.includes(`data-id="${n.id}"`), `${id} SVG missing data-id ${n.id}`);
    }

    // direction: 'down' + grid: 4
    const mDownGrid = { ...m, grid: 4, views: [{ ...m.views[0], direction: 'down', grid: 4 }] };
    const gd = layout(mDownGrid, 'v');
    for (const n of gd.nodes) {
      assert.equal(n.x % 4, 0, `${id} node ${n.id}.x not snapped to 4`);
      assert.equal(n.y % 4, 0, `${id} node ${n.id}.y not snapped to 4`);
      assert.equal(n.w % 4, 0, `${id} node ${n.id}.w not snapped to 4`);
      assert.equal(n.h % 4, 0, `${id} node ${n.id}.h not snapped to 4`);
    }

    // view.layout pins
    const pinTarget = g1.nodes[0];
    const mPin = { ...m, views: [{ ...m.views[0], layout: { [pinTarget.id]: [pinTarget.col + 1, pinTarget.row + 1] } }] };
    const gp = layout(mPin, 'v');
    assert.ok(gp.byId[pinTarget.id], `${id} pinned node missing`);

    // describe
    const desc = describe(m, 'v');
    assert.ok(desc.includes(m.views[0].title), `${id} describe missing view title`);

    // edits: add, connect, rename, moveTo, remove + diff/stableFrom
    const entry = T.elements[T.elements.length - 1];
    const mAdded = apply(m, T.edits.add(m, m.views[0], entry, 'AddedNode', {}));
    assert.equal(mAdded.nodes.length, m.nodes.length + 1, `${id} edits.add failed`);

    const d = diff(m, mAdded);
    const gs = layout(d.model, 'v', { stableFrom: d.stableFrom });
    assert.ok(gs.nodes.length >= g1.nodes.length, `${id} stableFrom layout failed`);

    const n0 = g1.nodes[0], n1 = g1.nodes[g1.nodes.length - 1];
    const mRenamed = apply(m, T.edits.rename(m, m.views[0], n0.id, 'RenamedNode'));
    assert.equal(mRenamed.nodes.find(x => x.id === n0.id).label, 'RenamedNode', `${id} edits.rename failed`);

    const connCmds = T.edits.connect(m, m.views[0], n0.id, n1.id, {}, T.lines[0]);
    const mConn = apply(m, connCmds);
    assert.equal(mConn.edges.length, m.edges.length + 1, `${id} edits.connect failed`);

    const moveCmds = T.edits.moveTo(m, m.views[0], n0.id, { by: [1, 0] });
    const mMoved = apply(m, moveCmds);
    assert.deepEqual(mMoved.views[0].layout[n0.id], [1, 0], `${id} edits.moveTo failed`);

    const mRemoved = apply(mAdded, T.edits.remove(mAdded, mAdded.views[0], [mAdded.nodes[mAdded.nodes.length - 1].id], true));
    assert.equal(mRemoved.nodes.length, m.nodes.length, `${id} edits.remove failed`);
  }
});

test('all 9 new M2 types pass audit 30 & audit 35 checks (word/rows/text, untyped handling, label="" parity)', () => {
  const cells = tr => [...tr.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map(m => m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
  const an = w => (/^[aeiou]/i.test(w) ? 'an ' : 'a ') + w;
  const drawnAs = w => (w === 'Line' ? 'a plain line' : an(w.toLowerCase()));
  const warn = console.warn;
  console.warn = () => {};
  try {
    for (const d of NEW_M2_TYPES) {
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
          assert.ok(!JSON.stringify(g).includes('zork'), `${d} ${q} drew untyped member zork`);
          assert.equal(at('nodes[0].members[0].type'), `${not('uml.Property')}: not drawn`);
        }
        const lw = e && typeof e.aria === 'string' ? e.aria.slice(0, Math.min(...[' qux', ' from'].map(w => e.aria.indexOf(w)).filter(i => i > 0))) : null;
        if (type !== 'fooBar') seen.line ??= e && e.aria;
        if (type === '') assert.equal(e && e.aria, seen.line, `${d} "" line aria differs from undefined`);
        if (!e) assert.equal(at('views[0].edges[0].type'), `${not('uml.Dependency')}: not drawn`, `${d} ${q} undrawn line warning mismatch`);
        else {
          assert.ok(lk === lw || (type === 'fooBar' && lw === 'Line' && lk === 'fooBar'), `${d} ${q} line Kind mismatch: ${e.aria} vs ${lk}`);
          assert.equal(at('views[0].edges[0].type'), `${not('uml.Dependency')}: drawn as ${drawnAs(type === 'fooBar' && lw === 'fooBar' ? 'Line' : lw)}`);
        }
      }

      // audit 35: label: "" vs omitted label
      const relabel = (m, val) => {
        const go = x => { if (x && typeof x === 'object' && x.id != null) { if (val === undefined) delete x.label; else x.label = val; } };
        (m.nodes || []).forEach(n => { go(n); (n.members || []).forEach(go); });
        (m.edges || []).forEach(go);
        (m.views || []).forEach(v => (Array.isArray(v.edges) ? v.edges : []).forEach(go));
        return m;
      };
      const said = m => {
        const ctx = mapContext(m), out = { validate: validate(m).map(p => p.message) };
        (m.views || []).filter(v => v.diagram).forEach(v => {
          out[v.id] = { svg: ctx.buildView(v.id).markup.replace(/\bg\d+-/g, 'g-'), describe: describe(m, v.id), pdf: tablesOf(ctx, ctx.V[v.id], layout(m, v.id)) };
        });
        return out;
      };
      const m0 = FIXTURES[d]();
      const none = said(relabel(structuredClone(m0), undefined));
      const blank = said(relabel(structuredClone(m0), ''));
      assert.deepEqual(blank.validate, none.validate, `${d} audit 35 validate mismatch`);
      assert.deepEqual(blank.v.describe, none.v.describe, `${d} audit 35 describe mismatch`);
      assert.deepEqual(blank.v.pdf, none.v.pdf, `${d} audit 35 pdf mismatch`);
      assert.deepEqual(blank.v.svg, none.v.svg, `${d} audit 35 svg mismatch`);
      [...blank.v.svg.matchAll(/aria-label="([^"]*)"/g)].map(x => x[1]).forEach(a => {
        assert.ok(a.trim() && !/ {2}| ,| (of|in|to|from)$/.test(a), `${d} bad aria-label: ${JSON.stringify(a)}`);
      });
    }
  } finally {
    console.warn = warn;
  }
});

test('domain validation rules fire accurately across M2 types', () => {
  // sysml2.general cycle
  const gBad = FIXTURES['sysml2.general']();
  gBad.edges.push({ id: 'cyc', type: 'sysml2.Specialize', from: 'vdef', to: 'u1' });
  assert.ok(validate(gBad).some(p => p.rule === 'general-cycle' && p.level === 'error'));

  // sysml2.interconnection invalid port dir
  const icBad = FIXTURES['sysml2.interconnection']();
  icBad.nodes.find(n => n.id === 'po').props.dir = 'sideways';
  assert.ok(validate(icBad).some(p => p.rule === 'ic-port-dir' && p.level === 'error'));

  // sys.stock-flow invalid polarity
  const sdBad = FIXTURES['sys.stock-flow']();
  sdBad.edges.find(e => e.id === 'i1').props.polarity = 'invalid';
  assert.ok(validate(sdBad).some(p => p.rule === 'sd-polarity' && p.level === 'error'));

  // sysml2.action-flow self-loop on StartNode
  const actBad = FIXTURES['sysml2.action-flow']();
  actBad.edges.push({ id: 'bad', type: 'sysml2.Succession', from: 's', to: 's' });
  assert.ok(validate(actBad).some(p => p.rule === 'action-self-control' && p.level === 'error'));

  // sysml2.state-transition incoming edge to InitialState
  const stBad = FIXTURES['sysml2.state-transition']();
  stBad.edges.push({ id: 'bad', type: 'sysml2.Transition', from: 's1', to: 'init' });
  assert.ok(validate(stBad).some(p => p.rule === 'state-initial-in' && p.level === 'error'));

  // sys.queuing negative rate
  const qBad = FIXTURES['sys.queuing']();
  qBad.nodes.find(n => n.id === 'arr').props.rate = -5;
  assert.ok(validate(qBad).some(p => p.rule === 'queuing-rate' && p.level === 'error'));
});

test('motion SPI: valid archetypes, clean scrub(1) resting state, .um-still safety, sys.queuing fault simulation, and stories', () => {
  for (const id of NEW_M2_TYPES) {
    const T = diagramOf({ diagram: id });
    assert.ok(T.motion && MOTION_ARCHETYPES.includes(T.motion.archetype), `${id} invalid motion.archetype`);
    assert.equal(typeof T.motion.scrub, 'function', `${id} missing scrub`);
    assert.equal(typeof T.motion.story, 'function', `${id} missing story`);

    const m = FIXTURES[id]();
    const { g, markup } = mapContext(m).buildView('v');
    const svg = makeMiniSvg(markup);

    assert.deepEqual(T.motion.enter(svg, g, { still: true }), [], `${id} enter must honor still`);
    T.motion.scrub(svg, g, 0);
    T.motion.scrub(svg, g, 0.5);
    T.motion.scrub(svg, g, 1);

    assert.equal(svg.querySelectorAll('.um-trip').length, 0, `${id} scrub(1) left .um-trip overlay`);
    assert.equal(svg.querySelectorAll('.um-wave, .um-attack-edge').length, 0, `${id} scrub(1) left transient classes`);
    for (const el of svg.querySelectorAll('.node, .edge-g, .family')) {
      const op = el.style.getPropertyValue('opacity');
      assert.ok(op === '' || Number(op) >= 0.999, `${id} scrub(1) left low opacity ${op}`);
    }

    const s1 = autoStoriesFor(m, 'v');
    const s2 = autoStoriesFor(m, 'v');
    assert.ok(Array.isArray(s1) && s1.length >= 1 && s1[0].steps.length >= 1, `${id} autoStoriesFor empty`);
    assert.deepEqual(s1, s2, `${id} story not deterministic`);
    const validIds = new Set([...m.nodes.map(n => n.id), ...m.edges.map(e => e.id)]);
    for (const st of s1[0].steps) {
      const hl = Array.isArray(st.highlight) ? st.highlight : [];
      assert.ok(st.select != null || hl.length > 0, `${id} story step must set select or non-empty highlight`);
      if (st.select != null) assert.ok(validIds.has(st.select), `${id} story step select "${st.select}" must be valid`);
      for (const h of hl) assert.ok(validIds.has(h), `${id} story step highlight "${h}" must be valid`);
    }
  }

  // sys.queuing fault simulation
  const qT = diagramOf({ diagram: 'sys.queuing' });
  assert.deepEqual([...qT.motion.controls], ['fault']);
  const qM = FIXTURES['sys.queuing']();
  const { g, markup } = mapContext(qM).buildView('v');
  const qSvg = makeMiniSvg(markup);
  qT.motion.simulate(qSvg, g, { mode: 'fault', active: true });
  assert.ok(qSvg.querySelectorAll('.um-wave').length >= 1, 'sys.queuing fault active highlights bottleneck nodes');
  assert.ok(qSvg.querySelectorAll('.um-attack-edge').length >= 1, 'sys.queuing fault active highlights bottleneck edges');
  qT.motion.simulate(qSvg, g, { mode: 'fault', active: false });
  assert.equal(qSvg.querySelectorAll('.um-wave, .um-attack-edge').length, 0, 'sys.queuing fault clear removes classes');
});

test('H2 regression: sysml2-p4-act and sysml2-p4-queue labels without sub stay inside node bounds', () => {
  const actM = {
    schemaVersion: 2,
    nodes: [
      { id: 's', type: 'sysml2.StartNode', label: 'Start' },
      { id: 'a1', type: 'sysml2.Action', label: 'ValidateInput' },
      { id: 'a2', type: 'sysml2.Action', label: 'ComputePlan' },
      { id: 'a3', type: 'sysml2.Action', label: 'CommitState' },
    ],
    edges: [
      { id: 'e1', type: 'sysml2.Succession', from: 's', to: 'a1' },
      { id: 'e2', type: 'sysml2.Succession', from: 'a1', to: 'a2' },
      { id: 'e3', type: 'sysml2.Succession', from: 'a2', to: 'a3' },
    ],
    views: [{ id: 'v', title: 'Down Action', diagram: 'sysml2.action-flow', direction: 'down', nodeIds: ['s', 'a1', 'a2', 'a3'] }],
  };
  const actBuilt = mapContext(actM).buildView('v');
  const actSvg = makeMiniSvg(actBuilt.markup);
  for (const id of ['a1', 'a2', 'a3']) {
    const gn = actBuilt.g.byId[id];
    assert.ok(gn.y > gn.h, `expected ${id}.y (${gn.y}) > ${id}.h (${gn.h}) to catch doubled-y bug`);
    const txt = actSvg.querySelector(`.node[data-id="${id}"] text.c-name`);
    assert.ok(txt, `missing c-name text for ${id}`);
    const ty = Number(txt.getAttribute('y'));
    assert.ok(ty > gn.y && ty < gn.y + gn.h, `${id} label y=${ty} outside [${gn.y}, ${gn.y + gn.h}]`);
  }

  const qM = {
    schemaVersion: 2,
    nodes: [
      { id: 'arr', type: 'sys.Arrival', label: 'Ingress' },
      { id: 'q1', type: 'sys.Queue', label: 'Buffer' },
      { id: 'snk', type: 'sys.Sink', label: 'Egress' },
    ],
    edges: [
      { id: 'e1', type: 'sys.ArrivalFlow', from: 'arr', to: 'q1' },
      { id: 'e2', type: 'sys.ServiceFlow', from: 'q1', to: 'snk' },
    ],
    views: [{ id: 'v', title: 'Down Queue', diagram: 'sys.queuing', direction: 'down', nodeIds: ['arr', 'q1', 'snk'] }],
  };
  const qBuilt = mapContext(qM).buildView('v');
  const qSvg = makeMiniSvg(qBuilt.markup);
  for (const id of ['arr', 'snk']) {
    const gn = qBuilt.g.byId[id];
    const txt = qSvg.querySelector(`.node[data-id="${id}"] text.c-name`);
    assert.ok(txt, `missing c-name text for ${id}`);
    const ty = Number(txt.getAttribute('y'));
    assert.ok(ty > gn.y && ty < gn.y + gn.h, `${id} label y=${ty} outside [${gn.y}, ${gn.y + gn.h}]`);
  }
});

test('C2 M1 & L2 regression: sysml2.sequence long labels do not overlap and sysml2.grid declares pins: false', () => {
  const m = {
    schemaVersion: 2,
    nodes: [
      { id: 'p1', type: 'sysml2.PartLifeline', label: 'Enterprise Distributed Order Management Service Alpha' },
      { id: 'p2', type: 'sysml2.PartLifeline', label: 'Enterprise Distributed Payment Clearing Gateway Beta' },
      { id: 'p3', type: 'sysml2.ActorLifeline', label: 'Enterprise Compliance Auditor Console Operator Gamma' },
    ],
    edges: [
      { id: 'm1', type: 'sysml2.Message', from: 'p1', to: 'p2', label: 'authorize' },
      { id: 'm2', type: 'sysml2.Message', from: 'p2', to: 'p3', label: 'audit' },
    ],
    views: [{ id: 'v', title: 'Long Sequence', diagram: 'sysml2.sequence', nodeIds: ['p1', 'p2', 'p3'] }],
  };
  const g = layout(m, 'v');
  assert.deepEqual(overlapIssues(g, 'sysml2.sequence'), []);
  assert.deepEqual(check(m, 'v').filter(x => x.message.includes('overlap')), []);
  assert.equal(diagramOf({ diagram: 'sysml2.grid' }).layout.pins, false);
});

test('M3 regression: prototype-named IDs, types, and tones stay safe in sysml2 pack', () => {
  const mGen = {
    schemaVersion: 2,
    nodes: [
      { id: 'toString', type: 'constructor', label: 'Proto A' },
      { id: 'constructor', type: 'toString', label: 'Proto B' },
    ],
    edges: [{ id: 'e1', type: 'sysml2.Specialize', from: 'toString', to: 'constructor' }],
    views: [{ id: 'v', title: 'Proto Gen', diagram: 'sysml2.general', nodeIds: ['toString', 'constructor'] }],
  };
  assert.doesNotMatch(mapContext(mGen).buildView('v').markup, /function\s+/);

  const mFree = {
    schemaVersion: 2,
    nodes: [{ id: 'toString', type: 'ed.Sticky', label: 'Sticky Proto', props: { tone: 'constructor' } }],
    edges: [],
    views: [{ id: 'v', title: 'Proto Free', diagram: 'ed.freeform', nodeIds: ['toString'] }],
  };
  assert.doesNotThrow(() => mapContext(mFree).buildView('v'));
});
