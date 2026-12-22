import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { CS_PACK } from '../src/packs/cs.js';
import { HW_PACK } from '../src/packs/hw.js';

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
const PACK_FILES = ['cs.js', 'hw.js'];

const EXPECTED_TYPES = {
  cs: ['cs.automata', 'cs.railroad', 'cs.memory', 'cs.data-struct', 'cs.ast', 'cs.kmap', 'cs.statechart'],
  hw: ['hw.logic-gates', 'hw.schematic', 'ind.pid', 'ind.ladder', 'ind.fluid'],
};

const FIXTURES = {
  'cs.automata': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'q0', type: 'cs.StartState', label: 'q0', props: { initial: true } },
      { id: 'q1', type: 'cs.AcceptState', label: 'q1', props: { accepting: true } },
    ],
    edges: [
      { id: 'e1', type: 'cs.Transition', from: 'q0', to: 'q1', label: '1' },
    ],
    views: [{ id: 'v', title: 'DFA', diagram: 'cs.automata', nodeIds: ['q0', 'q1'] }],
  }),
  'cs.railroad': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 's', type: 'cs.Start', label: 'Start' },
      { id: 't1', type: 'cs.Terminal', label: "'if'", props: { lane: 0 } },
      { id: 'nt1', type: 'cs.NonTerminal', label: 'expr', props: { lane: 0 } },
      { id: 'e', type: 'cs.End', label: 'End' },
    ],
    edges: [
      { id: 'r1', type: 'cs.Sequence', from: 's', to: 't1' },
      { id: 'r2', type: 'cs.Sequence', from: 't1', to: 'nt1' },
      { id: 'r3', type: 'cs.Sequence', from: 'nt1', to: 'e' },
    ],
    views: [{ id: 'v', title: 'If Syntax', diagram: 'cs.railroad', nodeIds: ['s', 't1', 'nt1', 'e'] }],
  }),
  'cs.memory': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'stk', type: 'cs.Region', label: 'Stack' },
      { id: 'f1', type: 'cs.Field', label: 'u8 tag', parent: 'stk', props: { offset: 0, size: 1, address: '0x00' } },
      { id: 'pad', type: 'cs.Padding', label: 'pad', parent: 'stk', props: { offset: 1, size: 7, address: '0x01' } },
      { id: 'hp', type: 'cs.HeapBlock', label: 'buf', props: { offset: 0, size: 32, address: '0x1000' } },
    ],
    edges: [{ id: 'p1', type: 'cs.Pointer', from: 'f1', to: 'hp' }],
    views: [{ id: 'v', title: 'Memory Layout', diagram: 'cs.memory', nodeIds: ['stk', 'f1', 'pad', 'hp'] }],
  }),
  'cs.data-struct': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'n1', type: 'cs.ListNode', label: '10' },
      { id: 'n2', type: 'cs.ListNode', label: '20', props: { nextNull: true } },
      { id: 'bt', type: 'cs.BTreeNode', label: 'root', props: { keys: [5, 10, 20] } },
    ],
    edges: [{ id: 'e1', type: 'cs.Pointer', from: 'n1', to: 'n2', label: 'next' }],
    views: [{ id: 'v', title: 'List & B-Tree', diagram: 'cs.data-struct', nodeIds: ['n1', 'n2', 'bt'] }],
  }),
  'cs.ast': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'add', type: 'cs.Operator', label: '+', props: { span: 'L1:1..5' } },
      { id: 'x', type: 'cs.Identifier', label: 'x', props: { span: 'L1:1' } },
      { id: 'y', type: 'cs.Literal', label: '1', props: { span: 'L1:5' } },
    ],
    edges: [
      { id: 'c1', type: 'cs.Left', from: 'add', to: 'x' },
      { id: 'c2', type: 'cs.Right', from: 'add', to: 'y' },
    ],
    views: [{ id: 'v', title: 'Add AST', diagram: 'cs.ast', nodeIds: ['add', 'x', 'y'] }],
  }),
  'cs.kmap': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'm0', type: 'cs.Cell', label: 'm0', props: { row: 0, col: 0, minterm: 0, value: '0' } },
      { id: 'm1', type: 'cs.Cell', label: 'm1', props: { row: 0, col: 1, minterm: 1, value: '1' } },
      { id: 'm2', type: 'cs.Cell', label: 'm2', props: { row: 1, col: 0, minterm: 2, value: '0' } },
      { id: 'm3', type: 'cs.Cell', label: 'm3', props: { row: 1, col: 1, minterm: 3, value: '1' } },
      { id: 'imp', type: 'cs.Implicant', label: 'F = B', props: { cells: ['m1', 'm3'] } },
    ],
    edges: [],
    views: [{ id: 'v', title: '2-Var K-Map', diagram: 'cs.kmap', nodeIds: ['m0', 'm1', 'm2', 'm3', 'imp'] }],
  }),
  'cs.statechart': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'sup', type: 'cs.Superstate', label: 'Run' },
      { id: 'reg1', type: 'cs.Region', label: 'Main', parent: 'sup' },
      { id: 's1', type: 'cs.State', label: 'Idle', parent: 'reg1', props: { entry: 'init()' } },
      { id: 's2', type: 'cs.State', label: 'Busy', parent: 'reg1', props: { do: 'work()' } },
      { id: 'h', type: 'cs.ShallowHistory', label: 'H', parent: 'reg1' },
    ],
    edges: [
      { id: 'e1', type: 'cs.Transition', from: 's1', to: 's2', label: 'go' },
      { id: 'e2', type: 'cs.Transition', from: 'h', to: 's1' },
    ],
    views: [{ id: 'v', title: 'Statechart', diagram: 'cs.statechart', nodeIds: ['sup', 'reg1', 's1', 's2', 'h'] }],
  }),
  'hw.logic-gates': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'a', type: 'hw.Input', label: 'A', props: { level: '1' } },
      { id: 'b', type: 'hw.Input', label: 'B', props: { level: '1' } },
      { id: 'g', type: 'hw.AndGate', label: 'AND', props: { level: '1' } },
      { id: 'q', type: 'hw.Output', label: 'Q', props: { level: '1' } },
    ],
    edges: [
      { id: 'w1', type: 'hw.Wire', from: 'a', to: 'g' },
      { id: 'w2', type: 'hw.Wire', from: 'b', to: 'g' },
      { id: 'w3', type: 'hw.Wire', from: 'g', to: 'q' },
    ],
    views: [{ id: 'v', title: 'AND Gate', diagram: 'hw.logic-gates', nodeIds: ['a', 'b', 'g', 'q'] }],
  }),
  'hw.schematic': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'vcc', type: 'hw.VCC', label: '5V' },
      { id: 'r1', type: 'hw.Resistor', label: 'R1', props: { value: '1k' } },
      { id: 'gnd', type: 'hw.GND', label: 'GND' },
    ],
    edges: [
      { id: 'n1', type: 'hw.PowerNet', from: 'vcc', to: 'r1' },
      { id: 'n2', type: 'hw.Net', from: 'r1', to: 'gnd' },
    ],
    views: [{ id: 'v', title: 'Pull-down', diagram: 'hw.schematic', nodeIds: ['vcc', 'r1', 'gnd'] }],
  }),
  'ind.pid': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'tk', type: 'ind.Vessel', label: 'Tank', props: { tag: 'TK-1' } },
      { id: 'p', type: 'ind.Pump', label: 'Pump', props: { tag: 'P-1' } },
      { id: 'v1', type: 'ind.Valve', label: 'Valve', props: { tag: 'FV-1' } },
    ],
    edges: [
      { id: 'l1', type: 'ind.ProcessPipe', from: 'tk', to: 'p' },
      { id: 'l2', type: 'ind.ProcessPipe', from: 'p', to: 'v1' },
    ],
    views: [{ id: 'v', title: 'P&ID Loop', diagram: 'ind.pid', nodeIds: ['tk', 'p', 'v1'] }],
  }),
  'ind.ladder': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'i0', type: 'ind.NOContact', label: 'START', props: { rung: 0, address: 'I0.0' } },
      { id: 'i1', type: 'ind.NCContact', label: 'STOP', props: { rung: 0, address: 'I0.1' } },
      { id: 'q0', type: 'ind.Coil', label: 'RUN', props: { rung: 0, address: 'Q0.0' } },
    ],
    edges: [
      { id: 'w1', type: 'ind.RungWire', from: 'i0', to: 'i1' },
      { id: 'w2', type: 'ind.RungWire', from: 'i1', to: 'q0' },
    ],
    views: [{ id: 'v', title: 'PLC Rung', diagram: 'ind.ladder', nodeIds: ['i0', 'i1', 'q0'] }],
  }),
  'ind.fluid': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'pmp', type: 'ind.PumpSource', label: 'Pump', props: { pressure: '150 bar' } },
      { id: 'sp', type: 'ind.SpoolValve', label: '4/2 Valve', props: { ports: '4/2' } },
      { id: 'cyl', type: 'ind.Cylinder', label: 'Cyl' },
    ],
    edges: [
      { id: 'f1', type: 'ind.SupplyLine', from: 'pmp', to: 'sp' },
      { id: 'f2', type: 'ind.SupplyLine', from: 'sp', to: 'cyl' },
    ],
    views: [{ id: 'v', title: 'Hydraulic Circuit', diagram: 'ind.fluid', nodeIds: ['pmp', 'sp', 'cyl'] }],
  }),
};

function makeMiniSvg(markup) {
  const VOID = new Set(['path', 'rect', 'line', 'circle', 'ellipse', 'polygon', 'polyline', 'image', 'use']);
  class El {
    constructor(tag) {
      this.tagName = tag.toUpperCase();
      this.attrs = new Map();
      this.children = [];
      this.parentNode = null;
      this.dataset = {};
      this._classes = new Set();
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
    setAttribute(k, v) {
      this.attrs.set(k, String(v));
      if (k === 'class') this._classes = new Set(String(v).split(/\s+/).filter(Boolean));
      if (k.startsWith('data-')) this.dataset[k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = String(v);
    }
    getAttribute(k) { return k === 'class' ? [...this._classes].join(' ') : (this.attrs.get(k) ?? null); }
    hasAttribute(k) { return k === 'class' ? this._classes.size > 0 : this.attrs.has(k); }
    appendChild(c) { c.parentNode = this; this.children.push(c); return c; }
    remove() { if (this.parentNode) this.parentNode.children = this.parentNode.children.filter(c => c !== this); }
    removeChild(c) { if (c.parentNode === this) c.remove(); return c; }
    animate() { return { cancel() {} }; }
    matches(sel) {
      return sel.split(',').some(raw => {
        const s = raw.trim(); if (!s) return false;
        const parts = s.split(/\s+/);
        const one = (el, tok) => {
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
  const root = new El('root'), st = [root];
  for (const m of String(markup).matchAll(/<\/?([A-Za-z][A-Za-z0-9:-]*)([^>]*?)(\/?)>/g)) {
    if (m[0].startsWith('</')) { if (st.length > 1) st.pop(); continue; }
    const el = new El(m[1]);
    for (const a of m[2].matchAll(/([A-Za-z0-9:-]+)\s*=\s*"([^"]*)"/g)) el.setAttribute(a[1], a[2]);
    st.at(-1).appendChild(el);
    if (!m[3] && !VOID.has(m[1].toLowerCase())) st.push(el);
  }
  return root.children[0];
}

test('M9a packs export CS_PACK/HW_PACK, have zero color literals, zero RNG/clock, and clean import/export lines', () => {
  assert.equal(CS_PACK, 'cs');
  assert.equal(HW_PACK, 'hw');
  for (const file of PACK_FILES) {
    const src = readFileSync(new URL(`../src/packs/${file}`, import.meta.url), 'utf8');
    assert.deepEqual(src.match(COLOR_RE) || [], [], `${file} has color literals`);
    assert.doesNotMatch(src, /\bDate\.now\s*\(|\bMath\.random\s*\(|\bfetch\s*\(|\bXMLHttpRequest\b/);
    const lines = src.trimEnd().split('\n');
    let seenBody = false;
    lines.forEach((l, idx) => {
      if (l.startsWith('import ')) assert.equal(seenBody, false, `${file}:${idx + 1} import after body`);
      else if (l !== '') seenBody = true;
    });
    assert.ok(lines[lines.length - 1].startsWith('export {'), `${file} must end with single-line export { ... };`);
  }
});

test('all 12 M9a diagram types register complete descriptors, motion SPI, and 3-tier SVG geometry', () => {
  const all = Object.values(EXPECTED_TYPES).flat();
  assert.equal(all.length, 12);
  for (const [pack, ids] of Object.entries(EXPECTED_TYPES)) {
    for (const id of ids) {
      const T = diagramOf({ diagram: id });
      assert.ok(T, `missing ${id}`);
      assert.equal(T.pack, pack);
      assert.ok(T.title && Array.isArray(T.elements) && T.elements.length > 0);
      assert.ok(Array.isArray(T.lines) && T.lines.length > 0);
      assert.equal(typeof T.validate, 'function');
      assert.equal(typeof T.describe, 'function');
      assert.equal(typeof T.word, 'function');
      assert.equal(typeof T.rows, 'function');
      assert.equal(typeof T.text, 'function');
      for (const op of ['add', 'connect', 'rename', 'remove', 'moveTo']) {
        assert.equal(typeof T.edits?.[op], 'function', `${id} missing edits.${op}`);
      }
      assert.ok(MOTION_ARCHETYPES.includes(T.motion?.archetype), `${id} invalid archetype`);
      assert.equal(typeof T.motion?.scrub, 'function', `${id} missing scrub`);
      assert.equal(typeof T.motion?.story, 'function', `${id} missing story`);

      const m = FIXTURES[id]();
      assert.deepEqual(validate(m).filter(p => p.level === 'error'), [], `${id} validate errors`);
      const g1 = layout(m, 'v');
      const g2 = layout(m, 'v');
      assert.equal(JSON.stringify(g1.nodes.map(n => [n.id, n.x, n.y, n.w, n.h])), JSON.stringify(g2.nodes.map(n => [n.id, n.x, n.y, n.w, n.h])), `${id} deterministic`);
      assert.deepEqual(overlapIssues(g1, id), [], `${id} overlaps`);
      assert.deepEqual(check(m, 'v'), [], `${id} check() clean`);

      const { markup, g } = mapContext(m).buildView('v');
      assert.ok(markup.startsWith('<svg ') && markup.endsWith('</svg>'));
      assert.deepEqual(markup.match(COLOR_RE) || [], [], `${id} SVG color literal`);
      const svg = makeMiniSvg(markup);
      const nodeEls = svg.querySelectorAll('.node[data-id]');
      assert.equal(nodeEls.length, g.nodes.length, `${id} node element count`);
      for (const el of nodeEls) {
        assert.ok(el.querySelector('.n-mask'), `${id} node ${el.getAttribute('data-id')} missing .n-mask`);
        assert.ok(el.querySelector('.n-body'), `${id} node ${el.getAttribute('data-id')} missing .n-body`);
        assert.ok(el.querySelector('.n-accent'), `${id} node ${el.getAttribute('data-id')} missing .n-accent`);
      }

      const stories = autoStoriesFor(m, 'v');
      assert.ok(Array.isArray(stories) && stories.length >= 1 && stories[0].steps.length >= 1, `${id} story`);

      // Motion scrub resting state & simulate/interact
      T.motion.scrub(svg, g, 0);
      T.motion.scrub(svg, g, 0.5);
      T.motion.scrub(svg, g, 1);
      assert.equal(svg.querySelectorAll('.um-wave').length, 0, `${id} scrub(1) .um-wave`);
      assert.equal(svg.querySelectorAll('.um-trace-hot').length, 0, `${id} scrub(1) .um-trace-hot`);
      assert.equal(svg.querySelectorAll('.um-attack-edge').length, 0, `${id} scrub(1) .um-attack-edge`);
      for (const el of svg.querySelectorAll('.node, .edge-g, .family')) {
        const op = el.style.getPropertyValue('opacity');
        assert.ok(op === '' || Number(op) >= 0.999, `${id} scrub(1) low opacity ${op}`);
      }
      if (typeof T.motion.simulate === 'function') {
        T.motion.simulate(svg, g, true);
        T.motion.simulate(svg, g, false);
        T.motion.simulate(svg, g, { mode: id.startsWith('ind.') ? 'fault' : 'trace', active: true });
        T.motion.simulate(svg, g, { mode: id.startsWith('ind.') ? 'fault' : 'trace', active: false });
      }
      if (typeof T.motion.interact === 'function' && g.nodes[0]) {
        T.motion.interact(svg, g, g.nodes[0].id, true);
        T.motion.interact(svg, g, g.nodes[0].id, false);
      }

      // direction: 'down' + grid: 8 snapping
      const gd = layout({ ...m, grid: 8, views: [{ ...m.views[0], direction: 'down', grid: 8 }] }, 'v');
      for (const n of gd.nodes) {
        assert.equal(n.x % 8, 0, `${id} x%8`);
        assert.equal(n.y % 8, 0, `${id} y%8`);
        assert.equal(n.w % 8, 0, `${id} w%8`);
        assert.equal(n.h % 8, 0, `${id} h%8`);
      }

      // edits: add, connect, rename, remove, moveTo + diff/stableFrom
      const added = apply(m, T.edits.add(m, m.views[0], T.elements[0], 'Added Node', {}));
      assert.equal(added.nodes.length, m.nodes.length + 1, `${id} edits.add`);
      const nonBox = m.nodes.filter(n => !T.boxes || !T.boxes(m, m.views[0]).some(b => b.id === n.id));
      if (nonBox.length >= 2) {
        const conn = apply(m, T.edits.connect(m, m.views[0], nonBox[0].id, nonBox[1].id, {}, T.lines[0]));
        assert.equal(conn.edges.length, m.edges.length + 1, `${id} edits.connect`);
      }
      const ren = apply(m, T.edits.rename(m, m.views[0], nonBox[0].id, 'Renamed'));
      assert.equal(ren.nodes.find(n => n.id === nonBox[0].id).label, 'Renamed', `${id} edits.rename`);
      const moved = apply(m, T.edits.moveTo(m, m.views[0], nonBox[0].id, { by: [1, 1] }));
      assert.deepEqual(moved.views[0].layout[nonBox[0].id], [1, 1], `${id} edits.moveTo`);
      const leaf = nonBox.find(n => !m.nodes.some(k => k.parent === n.id)) || nonBox[0];
      const rem = apply(m, T.edits.remove(m, m.views[0], [leaf.id], true));
      assert.equal(rem.nodes.length, m.nodes.length - 1, `${id} edits.remove`);
      const d = diff(m, added);
      assert.ok(layout(d.model, 'v', { stableFrom: d.stableFrom }).nodes.length >= g1.nodes.length, `${id} stableFrom`);

      // view.layout coordinate pin moves target node
      const target = g1.byId[leaf.id];
      const mPin = { ...m, views: [{ ...m.views[0], layout: { [leaf.id]: [(target.col || 0) + 2, (target.row || 0) + 2] } }] };
      const gp = layout(mPin, 'v');
      const movedNode = gp.byId[leaf.id];
      // cs.ast reads no pin (layout.pins false, tests/pack-pins.test.mjs): the node is where its depth and order put it
      if (diagramOf({ diagram: id }).layout.pins === false) assert.deepEqual([movedNode.x, movedNode.y], [target.x, target.y], `${id} reads no pin`);
      else assert.ok(movedNode.x !== target.x || movedNode.y !== target.y, `${id} view.layout pin did not move node`);
    }
  }
});

test('M9a domain rules and audit 30 / audit 35 checks pass for all 12 types', () => {
  // Domain rules
  const memBad = FIXTURES['cs.memory']();
  memBad.nodes[2].props.offset = 0; // overlaps f1 at 0..1
  assert.ok(validate(memBad).some(p => p.rule === 'memory-overlap' && p.level === 'error'));

  const dsBad = FIXTURES['cs.data-struct']();
  dsBad.nodes[2].props.keys = [20, 5, 10];
  assert.ok(validate(dsBad).some(p => p.rule === 'ds-btree-sorted' && p.level === 'error'));

  const astBad = FIXTURES['cs.ast']();
  astBad.edges.push({ id: 'cyc', type: 'cs.Child', from: 'x', to: 'add' });
  assert.ok(validate(astBad).some(p => p.rule === 'ast-cycle' && p.level === 'error'));

  const kBad = FIXTURES['cs.kmap']();
  kBad.nodes[0].props.value = '2';
  assert.ok(validate(kBad).some(p => p.rule === 'kmap-value' && p.level === 'error'));

  const lgBad = FIXTURES['hw.logic-gates']();
  lgBad.nodes[0].props.level = '9';
  assert.ok(validate(lgBad).some(p => p.rule === 'logic-level' && p.level === 'error'));

  const autoBad = FIXTURES['cs.automata']();
  autoBad.nodes = [
    { id: 'q0', type: 'cs.State', label: 'q0' },
    { id: 'q1', type: 'cs.State', label: 'q1' },
  ];
  autoBad.edges = [{ id: 'e1', type: 'cs.Transition', from: 'q0', to: 'q1' }];
  const autoProbs = validate(autoBad);
  assert.ok(autoProbs.some(p => p.rule === 'automata-start' && p.level === 'warning'));
  assert.ok(autoProbs.some(p => p.rule === 'automata-accept' && p.level === 'warning'));
  assert.ok(autoProbs.some(p => p.rule === 'automata-symbol' && p.level === 'warning'));

  const rrBad = FIXTURES['cs.railroad']();
  rrBad.nodes = [{ id: 's', type: 'cs.Start', label: 'Start' }, { id: 'e', type: 'cs.End', label: 'End' }];
  rrBad.edges = [{ id: 'r1', type: 'cs.Sequence', from: 's', to: 'e' }];
  rrBad.views[0].nodeIds = ['s', 'e'];
  assert.ok(validate(rrBad).some(p => p.rule === 'railroad-empty' && p.level === 'warning'));

  const scBad = FIXTURES['cs.statechart']();
  scBad.edges = scBad.edges.filter(e => e.from !== 'h' && e.to !== 'h');
  assert.ok(validate(scBad).some(p => p.rule === 'statechart-history' && p.level === 'warning'));

  const schBad = FIXTURES['hw.schematic']();
  delete schBad.nodes[1].props.value;
  assert.ok(validate(schBad).some(p => p.rule === 'schematic-value' && p.level === 'warning'));

  const pidBad = FIXTURES['ind.pid']();
  delete pidBad.nodes[2].props.tag;
  pidBad.nodes[2].label = '';
  assert.ok(validate(pidBad).some(p => p.rule === 'pid-tag' && p.level === 'warning'));

  const ladBad = FIXTURES['ind.ladder']();
  ladBad.nodes[2].type = 'ind.NOContact';
  assert.ok(validate(ladBad).some(p => p.rule === 'ladder-coil' && p.level === 'warning'));

  const fluidBad = FIXTURES['ind.fluid']();
  fluidBad.nodes[0].type = 'ind.SpoolValve';
  assert.ok(validate(fluidBad).some(p => p.rule === 'fluid-source' && p.level === 'warning'));

  // Audit 30 & Audit 35 across all 12 types
  const cells = tr => [...tr.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map(m => m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
  const an = w => (/^[aeiou]/i.test(w) ? 'an ' : 'a ') + w, drawnAs = w => (w === 'Line' ? 'a plain line' : an(w.toLowerCase()));
  const warn = console.warn; console.warn = () => {};
  try {
    for (const d of Object.values(EXPECTED_TYPES).flat()) {
      const T = diagramOf({ diagram: d });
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
        if (e) {
          assert.ok(lk === lw || (type === 'fooBar' && lw === 'Line' && lk === 'fooBar'), `${d} ${q} line Kind mismatch: ${e.aria} vs ${lk}`);
          assert.equal(at('views[0].edges[0].type'), `${not('uml.Dependency')}: drawn as ${drawnAs(type === 'fooBar' && lw === 'fooBar' ? 'Line' : lw)}`);
        }
      }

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
  } finally { console.warn = warn; }
});

test('M9a regressions: kmap scrub(1) & 16-cell auto-grid, XSS escaping, railroad turns, and ladder long labels + down rails', () => {
  // 1. cs.kmap scrub(1) clears .kmap-loops rect opacity
  const km = FIXTURES['cs.kmap']();
  const kmBuilt = mapContext(km).buildView('v');
  const kmSvg = makeMiniSvg(kmBuilt.markup);
  const Tkm = diagramOf({ diagram: 'cs.kmap' });
  Tkm.motion.scrub(kmSvg, kmBuilt.g, 0.5);
  assert.ok(kmSvg.querySelectorAll('.kmap-loops rect').length > 0);
  Tkm.motion.scrub(kmSvg, kmBuilt.g, 1);
  for (const r of kmSvg.querySelectorAll('.kmap-loops rect')) {
    assert.equal(r.style.getPropertyValue('opacity'), '', 'cs.kmap scrub(1) must clear .kmap-loops rect opacity');
  }

  // 2. XSS escaping for props.index (cs.data-struct) and props.minterm (cs.kmap)
  const dsXss = FIXTURES['cs.data-struct']();
  dsXss.nodes[0].props = { index: '<img src=x onerror=alert(1)>' };
  const dsSvg = mapContext(dsXss).buildView('v').markup;
  assert.ok(!dsSvg.includes('<img'), 'cs.data-struct props.index must escape HTML');
  assert.ok(dsSvg.includes('&lt;img'), 'cs.data-struct props.index must emit escaped &lt;img');

  const kmXss = FIXTURES['cs.kmap']();
  kmXss.nodes[0].props.minterm = '<svg onload=alert(1)>';
  const kmXssSvg = mapContext(kmXss).buildView('v').markup;
  assert.ok(!kmXssSvg.includes('<svg onload'), 'cs.kmap props.minterm must escape SVG');
  assert.ok(kmXssSvg.includes('&lt;svg'), 'cs.kmap props.minterm must emit escaped &lt;svg');

  // 3. cs.railroad rrTurns follow actual loop dropY rail and branch elbows
  const rrLoop = {
    schemaVersion: 2,
    nodes: [
      { id: 's', type: 'cs.Start', label: 'Start' },
      { id: 'a', type: 'cs.Terminal', label: 'alpha', props: { lane: 0 } },
      { id: 'b', type: 'cs.NonTerminal', label: 'beta', props: { lane: 0 } },
      { id: 'c', type: 'cs.Terminal', label: 'comma', props: { lane: 1 } },
      { id: 'e', type: 'cs.End', label: 'End' },
    ],
    edges: [
      { id: 'e1', type: 'cs.Sequence', from: 's', to: 'a' },
      { id: 'e2', type: 'cs.Sequence', from: 'a', to: 'b' },
      { id: 'e3', type: 'cs.Loop', from: 'b', to: 'c' },
      { id: 'e4', type: 'cs.Branch', from: 'a', to: 'c' },
      { id: 'e5', type: 'cs.Sequence', from: 'b', to: 'e' },
    ],
    views: [{ id: 'v', title: 'RR', diagram: 'cs.railroad', nodeIds: ['s', 'a', 'b', 'c', 'e'] }],
  };
  const rrGeo = layout(rrLoop, 'v');
  const loopEdge = rrGeo.edges.find(e => e.id === 'e3');
  assert.ok(loopEdge.pts[1][1] > Math.max(rrGeo.byId.b.y + rrGeo.byId.b.h, rrGeo.byId.c.y + rrGeo.byId.c.h));
  assert.ok(rrGeo.rrTurns.some(d => d.includes(String(loopEdge.pts[1][1]))), 'rrTurns loop path must route through dropY');

  // 4. cs.kmap 16-cell auto-grid (omitted row/col)
  const km16 = {
    schemaVersion: 2,
    nodes: Array.from({ length: 16 }, (_, i) => ({ id: `c${i}`, type: 'cs.Cell', label: String(i % 2), props: { value: String(i % 2) } })),
    edges: [],
    views: [{ id: 'v', title: '4-Var', diagram: 'cs.kmap', nodeIds: Array.from({ length: 16 }, (_, i) => `c${i}`) }],
  };
  const km16Geo = layout(km16, 'v');
  assert.equal(km16Geo.kmap.rows, 4);
  assert.equal(km16Geo.kmap.cols, 4);
  assert.deepEqual(overlapIssues(km16Geo, 'cs.kmap'), []);

  // 5. ind.ladder long labels (0 overlaps) + direction: 'down' horizontal L1/L2 rails
  const ladLong = {
    schemaVersion: 2,
    nodes: [
      { id: 'c1', type: 'ind.NOContact', label: 'Primary Safety Interlock Permissive Switch I0.0', props: { rung: 0 } },
      { id: 'c2', type: 'ind.NCContact', label: 'Emergency Thermal Overload Trip Relay Contact I0.1', props: { rung: 0 } },
      { id: 'c3', type: 'ind.Coil', label: 'Main Coolant Pump Contactor Output Coil Q0.0', props: { rung: 0 } },
    ],
    edges: [
      { id: 'w1', type: 'ind.RungWire', from: 'c1', to: 'c2' },
      { id: 'w2', type: 'ind.RungWire', from: 'c2', to: 'c3' },
    ],
    views: [{ id: 'v', title: 'Long Ladder', diagram: 'ind.ladder', nodeIds: ['c1', 'c2', 'c3'] }],
  };
  assert.deepEqual(overlapIssues(layout(ladLong, 'v'), 'ind.ladder'), []);
  const ladDown = FIXTURES['ind.ladder']();
  ladDown.views[0].direction = 'down';
  const ladDownSvg = mapContext(ladDown).buildView('v').markup;
  assert.ok(ladDownSvg.includes('class="ladder-rails"') && ladDownSvg.includes('>L1<') && ladDownSvg.includes('>L2<'));
});

test('concatenating uml/composite + cs + hw packs with core+typed has zero symbol collisions', () => {
  const root = new URL('../', import.meta.url);
  const strip = rel => {
    const src = readFileSync(new URL(rel, root), 'utf8').replace(/^import\b[^;\n]*;\s*(?:\/\/.*)?$/gm, '');
    const lines = src.trimEnd().split('\n');
    let j = lines.length;
    if (lines[j - 1].startsWith('export {')) j--;
    return lines.slice(0, j).join('\n').replace(/^\s*export\s+(?=(?:const|let|var|function|class)\b)/gm, '');
  };
  const files = [
    'src/core/model.js', 'src/core/registry.js', 'src/core/warn.js', 'src/core/text.js', 'src/core/history.js', 'src/core/apply.js',
    'src/draw/shapes.js', 'src/draw/lines.js', 'src/draw/svg.js',
    'src/layout/tune.js', 'src/layout/layered.js', 'src/layout/audit.js', 'src/layout/lanes.js',
    'src/map/kinds.js', 'src/map/typed.js', 'src/map/cards.js', 'src/map/context.js', 'src/map/api.js',
    'src/typed/layout.js', 'src/typed/draw.js', 'src/typed/edit.js',
    'src/uml/owners.js', 'src/uml/diff.js', 'src/uml/class.js', 'src/uml/package.js', 'src/uml/structure.js', 'src/uml/composite.js',
    'src/packs/cs.js', 'src/packs/hw.js',
  ];
  const tmp = mkdtempSync(join(tmpdir(), 'umlimator-m9a-'));
  try {
    const bundle = join(tmp, 'm9a-bundle.mjs');
    writeFileSync(bundle, files.map(strip).join('\n') + '\n');
    const res = spawnSync(process.execPath, ['--check', bundle], { encoding: 'utf8' });
    assert.equal(res.status, 0, `concatenated bundle failed --check:\n${res.stderr}`);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
