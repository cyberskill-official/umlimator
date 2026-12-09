import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

import { AI_PACK } from '../src/packs/ai.js';
import { FIN_PACK } from '../src/packs/fin.js';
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

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const COLOR_RE = /#[0-9a-fA-F]{3,8}\b(?![\w-])|\brgba?\(|\bhsla?\(/g;

const M1_TYPES = [
  ['ai.agent-graph', 'ai', 'packet-flow'],
  ['ai.rag-pipeline', 'ai', 'packet-flow'],
  ['ai.nn-arch', 'ai', 'sequence-cascade'],
  ['ai.mlops', 'ai', 'timeline-sweep'],
  ['ai.context-budget', 'ai', 'data-morph'],
  ['ai.eval-chart', 'ai', 'data-morph'],
  ['fin.entity-tree', 'fin', 'hierarchy-unfold'],
  ['fin.fund-flow', 'fin', 'packet-flow'],
];

const FIXTURES = {
  'ai.agent-graph': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'sup', type: 'ai.Supervisor', label: 'Planner', props: { role: 'planner', model: 'opus' } },
      { id: 'ag1', type: 'ai.Agent', label: 'Researcher', props: { role: 'research', model: 'sonnet' } },
      { id: 'tl1', type: 'ai.Tool', label: 'Search API', props: { role: 'tool' } },
      { id: 'mem', type: 'ai.Memory', label: 'Episodic Store' },
      { id: 'grd', type: 'ai.Guardrail', label: 'Policy Filter' },
    ],
    edges: [
      { id: 'e1', type: 'ai.GuardCheck', from: 'grd', to: 'sup', label: 'screens' },
      { id: 'e2', type: 'ai.Delegate', from: 'sup', to: 'ag1', label: 'task' },
      { id: 'e3', type: 'ai.ToolCall', from: 'ag1', to: 'tl1', label: 'query' },
      { id: 'e4', type: 'ai.MemoryRead', from: 'ag1', to: 'mem', label: 'recall' },
    ],
    views: [{ id: 'v', title: 'Agent Orchestration', diagram: 'ai.agent-graph', nodeIds: ['sup', 'ag1', 'tl1', 'mem', 'grd'] }],
  }),
  'ai.rag-pipeline': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'src', type: 'ai.Source', label: 'Docs Corpus', props: { format: 'PDF' } },
      { id: 'chk', type: 'ai.Chunker', label: 'Chunker', props: { chunkSize: 512 } },
      { id: 'emb', type: 'ai.Embedder', label: 'Embedder', props: { dim: 1536 } },
      { id: 'vdb', type: 'ai.VectorDB', label: 'Vector DB', props: { topK: 10, metric: 'cosine' } },
      { id: 'llm', type: 'ai.LLM', label: 'Generator', props: { model: 'sonnet' } },
    ],
    edges: [
      { id: 'e1', type: 'ai.Ingest', from: 'src', to: 'chk', label: 'parse' },
      { id: 'e2', type: 'ai.Embed', from: 'chk', to: 'emb', label: 'vectors' },
      { id: 'e3', type: 'ai.Ingest', from: 'emb', to: 'vdb', label: 'upsert' },
      { id: 'e4', type: 'ai.Retrieve', from: 'vdb', to: 'llm', label: 'top-10' },
    ],
    views: [{ id: 'v', title: 'RAG Pipeline', diagram: 'ai.rag-pipeline', nodeIds: ['src', 'chk', 'emb', 'vdb', 'llm'] }],
  }),
  'ai.nn-arch': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'inp', type: 'ai.InputTensor', label: 'Tokens', props: { shape: '[B, 1024]' } },
      { id: 'emb', type: 'ai.Embedding', label: 'Embed', props: { shape: '[B, 1024, 768]' } },
      { id: 'attn', type: 'ai.Attention', label: 'Self-Attention', props: { shape: '[B, 1024, 768]', heads: 12 } },
      { id: 'mlp', type: 'ai.MLP', label: 'FFN Block', props: { shape: '[B, 1024, 3072]' } },
      { id: 'out', type: 'ai.OutputHead', label: 'Logits', props: { shape: '[B, 1024, 32000]' } },
    ],
    edges: [
      { id: 'e1', type: 'ai.TensorFlow', from: 'inp', to: 'emb' },
      { id: 'e2', type: 'ai.TensorFlow', from: 'emb', to: 'attn' },
      { id: 'e3', type: 'ai.TensorFlow', from: 'attn', to: 'mlp' },
      { id: 'e4', type: 'ai.TensorFlow', from: 'mlp', to: 'out' },
    ],
    views: [{ id: 'v', title: 'Transformer Block', diagram: 'ai.nn-arch', nodeIds: ['inp', 'emb', 'attn', 'mlp', 'out'] }],
  }),
  'ai.mlops': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'fs', type: 'ai.FeatureStore', label: 'Feature Store', props: { cadence: 'hourly' } },
      { id: 'tr', type: 'ai.TrainStage', label: 'Fine-Tune', props: { metric: 'loss 0.38' } },
      { id: 'ev', type: 'ai.EvalStage', label: 'Benchmark', props: { metric: 'AUC 0.93', threshold: 0.9 } },
      { id: 'gt', type: 'ai.ModelGate', label: 'Release Gate', props: { threshold: 0.9 } },
      { id: 'srv', type: 'ai.ServingEndpoint', label: 'Serving API', props: { slo: '50ms' } },
    ],
    edges: [
      { id: 'e1', type: 'ai.PipelineEdge', from: 'fs', to: 'tr' },
      { id: 'e2', type: 'ai.PipelineEdge', from: 'tr', to: 'ev' },
      { id: 'e3', type: 'ai.PipelineEdge', from: 'ev', to: 'gt' },
      { id: 'e4', type: 'ai.Promote', from: 'gt', to: 'srv' },
    ],
    views: [{ id: 'v', title: 'MLOps Pipeline', diagram: 'ai.mlops', nodeIds: ['fs', 'tr', 'ev', 'gt', 'srv'] }],
  }),
  'ai.context-budget': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'sys', type: 'ai.BudgetSegment', label: 'System', props: { category: 'system', tokens: 4000, beforeTokens: 3000 } },
      { id: 'rag', type: 'ai.BudgetSegment', label: 'RAG Context', props: { category: 'rag', tokens: 16000, beforeTokens: 8000 } },
      { id: 'hist', type: 'ai.BudgetSegment', label: 'History', props: { category: 'history', tokens: 8000, beforeTokens: 12000 } },
      { id: 'out', type: 'ai.BudgetSegment', label: 'Output', props: { category: 'output', tokens: 4000, beforeTokens: 4000 } },
    ],
    edges: [],
    views: [{ id: 'v', title: 'Context Budget', diagram: 'ai.context-budget', nodeIds: ['sys', 'rag', 'hist', 'out'], props: { limit: 32000 } }],
  }),
  'ai.eval-chart': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'a1', type: 'ai.EvalScore', label: 'MMLU', props: { model: 'Alpha', benchmark: 'MMLU', score: 86.5, ciLow: 84.0, ciHigh: 89.0, passAtK: 'pass@1' } },
      { id: 'a2', type: 'ai.EvalScore', label: 'HumanEval', props: { model: 'Alpha', benchmark: 'HumanEval', score: 91.2, ciLow: 88.5, ciHigh: 93.8, passAtK: 'pass@1' } },
      { id: 'b1', type: 'ai.EvalScore', label: 'MMLU', props: { model: 'Beta', benchmark: 'MMLU', score: 82.1, ciLow: 79.8, ciHigh: 84.4, passAtK: 'pass@1' } },
      { id: 'b2', type: 'ai.EvalScore', label: 'HumanEval', props: { model: 'Beta', benchmark: 'HumanEval', score: 93.4, ciLow: 91.0, ciHigh: 95.8, passAtK: 'pass@1' } },
    ],
    edges: [],
    views: [{ id: 'v', title: 'LLM Eval Matrix', diagram: 'ai.eval-chart', nodeIds: ['a1', 'a2', 'b1', 'b2'] }],
  }),
  'fin.entity-tree': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'hc', type: 'fin.HoldCo', label: 'Global HoldCo', props: { jurisdiction: 'US-DE', entityForm: 'Corp' } },
      { id: 'op', type: 'fin.OpCo', label: 'US OpCo', props: { jurisdiction: 'US-NY', entityForm: 'Inc' } },
      { id: 'sub', type: 'fin.Subsidiary', label: 'EU Subsidiary', props: { jurisdiction: 'LU', entityForm: 'Sarl' } },
      { id: 'spv', type: 'fin.SPV', label: 'Safeguard SPV', props: { jurisdiction: 'IE', entityForm: 'Trust' } },
    ],
    edges: [
      { id: 'e1', type: 'fin.Owns', from: 'hc', to: 'op', props: { pct: 100 } },
      { id: 'e2', type: 'fin.Owns', from: 'hc', to: 'sub', props: { pct: 80 } },
      { id: 'e3', type: 'fin.Fiduciary', from: 'sub', to: 'spv', label: 'trustee' },
    ],
    views: [{ id: 'v', title: 'Entity Ownership Tree', diagram: 'fin.entity-tree', nodeIds: ['hc', 'op', 'sub', 'spv'] }],
  }),
  'fin.fund-flow': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'pay', type: 'fin.Payer', label: 'Customer', props: { currency: 'USD' } },
      { id: 'psp', type: 'fin.PSP', label: 'Gateway PSP', props: { rail: 'Card' } },
      { id: 'esc', type: 'fin.Escrow', label: 'Escrow Account', props: { rail: 'FBO' } },
      { id: 'clr', type: 'fin.ClearingHouse', label: 'FedNow', props: { rail: 'FedNow' } },
      { id: 'mer', type: 'fin.Merchant', label: 'Merchant', props: { currency: 'USD' } },
    ],
    edges: [
      { id: 'e1', type: 'fin.Payment', from: 'pay', to: 'psp', props: { amount: 100, currency: 'USD' } },
      { id: 'e2', type: 'fin.Settlement', from: 'psp', to: 'esc', label: 'capture' },
      { id: 'e3', type: 'fin.Settlement', from: 'esc', to: 'clr', label: 'clear' },
      { id: 'e4', type: 'fin.Settlement', from: 'clr', to: 'mer', props: { amount: 97, currency: 'USD' } },
    ],
    views: [{ id: 'v', title: 'Fund Flow', diagram: 'fin.fund-flow', nodeIds: ['pay', 'psp', 'esc', 'clr', 'mer'] }],
  }),
};

class MiniSvgEl {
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
      toggle: (x, f) => { const on = f !== undefined ? !!f : !self._classes.has(x); if (on) self._classes.add(x); else self._classes.delete(x); return on; },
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
      get transformOrigin() { return st.get('transformOrigin') || ''; },
      set transformOrigin(v) { if (v === '' || v == null) st.delete('transformOrigin'); else st.set('transformOrigin', String(v)); },
    };
  }
  get ownerDocument() { return { createElementNS: (_ns, t) => new MiniSvgEl(t), createElement: t => new MiniSvgEl(t) }; }
  setAttribute(k, v) {
    this.attrs.set(k, String(v));
    if (k === 'class') this._classes = new Set(String(v).split(/\s+/).filter(Boolean));
    if (k.startsWith('data-')) this.dataset[k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = String(v);
  }
  getAttribute(k) { return k === 'class' ? [...this._classes].join(' ') : (this.attrs.get(k) ?? null); }
  hasAttribute(k) { return k === 'class' ? this._classes.size > 0 : this.attrs.has(k); }
  appendChild(c) { if (c.parentNode) c.remove(); c.parentNode = this; this.children.push(c); return c; }
  removeChild(c) { if (c && c.parentNode === this) c.remove(); return c; }
  remove() { if (this.parentNode) { this.parentNode.children = this.parentNode.children.filter(c => c !== this); this.parentNode = null; } }
  get lastChild() { return this.children[this.children.length - 1] || null; }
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
  const VOID_TAGS = new Set(['path', 'rect', 'line', 'circle', 'ellipse', 'polygon', 'polyline', 'image', 'use']);
  const root = new MiniSvgEl('root');
  const st = [root];
  for (const m of String(html).matchAll(/<\/?([A-Za-z][A-Za-z0-9:-]*)([^>]*?)(\/?)>/g)) {
    if (m[0].startsWith('</')) { if (st.length > 1) st.pop(); continue; }
    const el = new MiniSvgEl(m[1]);
    for (const a of m[2].matchAll(/([A-Za-z0-9:-]+)\s*=\s*"([^"]*)"/g)) el.setAttribute(a[1], a[2]);
    st.at(-1).appendChild(el);
    if (!m[3] && !VOID_TAGS.has(m[1].toLowerCase())) st.push(el);
  }
  return root.children[0];
}

test('M1 pack exports, zero literal colors, zero nondeterminism, and build.mjs import/export rules', () => {
  assert.equal(AI_PACK, 'ai');
  assert.equal(FIN_PACK, 'fin');
  for (const rel of ['src/packs/ai.js', 'src/packs/fin.js', 'tests/phase4-m1.test.mjs']) {
    const txt = readFileSync(join(ROOT, rel), 'utf8');
    assert.deepEqual(txt.match(COLOR_RE) || [], [], `${rel} contains literal color`);
    if (rel.startsWith('src/packs/')) {
      assert.doesNotMatch(txt, /\bDate\.now\s*\(|\bMath\.random\s*\(|\bfetch\s*\(|\bXMLHttpRequest\b/, `${rel} nondeterminism/network`);
      const lines = txt.trimEnd().split('\n');
      let seenBody = false;
      lines.forEach((l, idx) => {
        if (l.startsWith('import ')) assert.equal(seenBody, false, `${rel}:${idx + 1} import after body`);
        else if (l !== '') seenBody = true;
      });
      assert.ok(lines[lines.length - 1].startsWith('export {'), `${rel} must end with single-line export { ... };`);
    }
  }
});

test('all 8 M1 diagram types implement complete registry, layout, 3-tier SVG, edits, motion, and audit 30/35 contracts', () => {
  const warn = console.warn;
  console.warn = () => {};
  try {
    for (const [id, pack, archetype] of M1_TYPES) {
      const T = diagramOf({ diagram: id });
      assert.ok(T, `missing ${id}`);
      assert.equal(T.pack, pack);
      assert.ok(typeof T.title === 'string' && T.title.length > 0);
      assert.ok(Array.isArray(T.elements) && T.elements.length > 0);
      assert.ok(Array.isArray(T.lines));
      assert.ok(T.rules && typeof T.rules === 'object');
      assert.equal(typeof T.validate, 'function');
      assert.equal(typeof T.describe, 'function');
      assert.equal(typeof T.word, 'function');
      assert.equal(typeof T.rows, 'function');
      assert.equal(typeof T.text, 'function');
      assert.ok(T.edits && typeof T.edits.add === 'function' && typeof T.edits.connect === 'function' && typeof T.edits.rename === 'function' && typeof T.edits.remove === 'function' && typeof T.edits.moveTo === 'function');
      assert.equal(T.motion?.archetype, archetype);
      assert.equal(typeof T.motion?.scrub, 'function');
      assert.equal(typeof T.motion?.story, 'function');
      assert.ok(MOTION_ARCHETYPES.includes(T.motion.archetype));

      const m = FIXTURES[id]();
      assert.deepEqual(validate(m).filter(p => p.level === 'error'), [], `${id} validate errors`);

      // Deterministic layout
      const g1 = layout(m, 'v');
      const g2 = layout(m, 'v');
      const sig = g => JSON.stringify({ nodes: g.nodes.map(n => [n.id, n.x, n.y, n.w, n.h]), bounds: g.bounds });
      assert.equal(sig(g1), sig(g2), `${id} layout deterministic`);
      assert.deepEqual(overlapIssues(g1, id), [], `${id} no overlaps`);
      assert.deepEqual(check(m, 'v'), [], `${id} check() clean`);

      // Grid=8 & direction
      const mGrid = { ...m, grid: 8, views: [{ ...m.views[0], grid: 8, direction: id === 'fin.entity-tree' ? 'right' : 'down' }] };
      const gg = layout(mGrid, 'v');
      for (const n of gg.nodes) {
        assert.equal(n.x % 8, 0, `${id} ${n.id}.x (${n.x}) grid=8`);
        assert.equal(n.y % 8, 0, `${id} ${n.id}.y (${n.y}) grid=8`);
      }

      // View.layout pins
      const firstId = m.views[0].nodeIds[0];
      const mPin = { ...m, views: [{ ...m.views[0], layout: { [firstId]: [3, 2] } }] };
      const gp = layout(mPin, 'v');
      assert.ok(gp.byId[firstId], `${id} pinned node exists`);
      assert.notDeepEqual([gp.byId[firstId].x, gp.byId[firstId].y], [g1.byId[firstId].x, g1.byId[firstId].y], `${id} view.layout pin honored`);

      // 3-tier SVG fidelity & zero literal colors
      const { markup } = mapContext(m).buildView('v');
      assert.ok(markup.startsWith('<svg ') && markup.endsWith('</svg>'));
      assert.deepEqual(markup.match(COLOR_RE) || [], [], `${id} SVG literal colors`);
      assert.ok(markup.includes('n-mask') && markup.includes('n-body') && markup.includes('n-accent'), `${id} 3-tier .n-mask/.n-body/.n-accent`);

      // Describe + story
      assert.ok(describe(m, 'v').includes(m.views[0].title));
      const stories = autoStoriesFor(m, 'v');
      assert.ok(Array.isArray(stories) && stories.length >= 1 && stories[0].steps.length >= 1, `${id} story`);
      const validIds = new Set([...m.nodes.map(n => n.id), ...m.edges.map(e => e.id)]);
      for (const st of stories[0].steps) {
        const hl = Array.isArray(st.highlight) ? st.highlight : [];
        assert.ok(st.select != null || hl.length > 0, `${id} story step must set select or non-empty highlight`);
        if (st.select != null) assert.ok(validIds.has(st.select), `${id} story step select "${st.select}" must be valid`);
        for (const h of hl) assert.ok(validIds.has(h), `${id} story step highlight "${h}" must be valid`);
      }

      // Motion scrub 0 / 0.5 / 1 clean resting state
      const svgEl = parseMiniSvg(markup);
      T.motion.scrub(svgEl, g1, 0);
      T.motion.scrub(svgEl, g1, 0.5);
      T.motion.scrub(svgEl, g1, 1);
      assert.equal(svgEl.querySelectorAll('.um-wave, .um-trace-hot, .tour-dot, .ai-flow-packets, .fin-flow-packets').length, 0, `${id} scrub(1) clean`);
      for (const el of svgEl.querySelectorAll('.node, .edge-g, .family')) {
        const op = el.style.getPropertyValue('opacity');
        assert.ok(op === '' || Number(op) >= 0.999, `${id} scrub(1) resting opacity: ${op}`);
      }
      if (typeof T.motion.simulate === 'function') {
        T.motion.simulate(svgEl, g1, { mode: 'trace', active: true });
        T.motion.simulate(svgEl, g1, { mode: 'trace', active: false });
      }

      // All 5 edits + diff + stableFrom
      const mAdded = apply(m, T.edits.add(m, m.views[0], T.elements[0], 'Added Node', {}));
      const addedId = mAdded.nodes[mAdded.nodes.length - 1].id;
      const mConn = T.lines.length
        ? apply(mAdded, T.edits.connect(mAdded, mAdded.views[0], firstId, addedId, {}, T.lines[0]))
        : mAdded;
      const mRen = apply(mConn, T.edits.rename(mConn, mConn.views[0], addedId, 'Renamed Node'));
      assert.equal(mRen.nodes.find(n => n.id === addedId).label, 'Renamed Node');
      const mMov = apply(mRen, T.edits.moveTo(mRen, mRen.views[0], addedId, { by: [1, 1] }));
      assert.ok(Array.isArray(mMov.views[0].layout[addedId]));
      const df = diff(m, mMov);
      assert.ok(df.model && df.stableFrom);
      assert.doesNotThrow(() => layout(df.model, 'v', { stableFrom: df.stableFrom }));
      const mRem = apply(mMov, T.edits.remove(mMov, mMov.views[0], [addedId], true));
      assert.equal(mRem.nodes.some(n => n.id === addedId), false);

      // Audit 35: omitted label vs label: ''
      const relabel = (src, val) => {
        const go = x => { if (x && typeof x === 'object' && x.id != null) { if (val === undefined) delete x.label; else x.label = val; } };
        (src.nodes || []).forEach(go);
        (src.edges || []).forEach(go);
        return src;
      };
      const said = src => {
        const ctx = mapContext(src);
        return {
          validate: validate(src).map(p => p.message),
          describe: describe(src, 'v'),
          pdf: tablesOf(ctx, ctx.V.v, layout(src, 'v')),
          svg: ctx.buildView('v').markup.replace(/\bg\d+-/g, 'g-'),
        };
      };
      assert.deepEqual(said(relabel(FIXTURES[id](), '')), said(relabel(FIXTURES[id](), undefined)), `${id} audit 35 mismatch`);
      [...markup.matchAll(/aria-label="([^"]*)"/g)].map(x => x[1]).forEach(a => {
        assert.ok(a.trim() && !/ {2}| ,| (of|in|to|from)$/.test(a), `${id} bad aria-label: ${JSON.stringify(a)}`);
      });

      // Audit 30: undefined, "", and "fooBar" types
      const cells = tr => [...tr.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map(x => x[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
      const seenA30 = {};
      for (const tp of [undefined, '', 'fooBar']) {
        const has = tp === undefined ? {} : { type: tp };
        const ma30 = {
          schemaVersion: 2,
          nodes: [{ id: 'x', label: 'Thing', ...has, members: [{ id: 'mm', label: 'zork', ...has }] }, { id: 'a', label: 'Alpha' }, { id: 'b', label: 'Beta' }],
          edges: [],
          views: [{ id: 'v', diagram: id, title: 'V', nodeIds: ['x', 'a', 'b'], edges: [{ id: 'e', from: 'a', to: 'b', label: 'qux', ...has }] }],
        };
        const g30 = layout(ma30, 'v');
        const n30 = g30.nodes.find(y => y.id === 'x');
        const ctx30 = mapContext(ma30);
        const [els30] = tablesOf(ctx30, ctx30.V.v, ctx30.buildGeo('v'));
        const row30 = els30.rows.find(r => r.includes('<b>Thing</b>'));
        const k30 = row30 && cells(row30)[1];
        const word30 = n30 && typeof n30.aria === 'string' && n30.aria.includes(' Thing') ? n30.aria.slice(0, n30.aria.indexOf(' Thing')) : null;
        if (tp !== 'fooBar') seenA30.node ??= n30 && n30.aria;
        if (tp === '') assert.equal(n30 && n30.aria, seenA30.node, `${id} "" node aria differs from undefined`);
        if (tp !== 'fooBar') assert.ok(word30 && k30 === word30, `${id} ${JSON.stringify(tp)} node Kind mismatch: ${n30?.aria} vs ${k30}`);
        else assert.equal(word30, k30, `${id} fooBar node word mismatch`);
      }
    }
  } finally {
    console.warn = warn;
  }
});

test('M1 domain validation rules catch invalid inputs', () => {
  const ag = FIXTURES['ai.agent-graph']();
  ag.edges.push({ id: 'self', type: 'ai.Delegate', from: 'sup', to: 'sup' });
  assert.ok(validate(ag).some(p => p.rule === 'agent-self-loop' && p.level === 'error'));

  const rag = FIXTURES['ai.rag-pipeline']();
  rag.nodes[2].props.dim = -16;
  assert.ok(validate(rag).some(p => p.rule === 'rag-dim' && p.level === 'error'));

  const nn = FIXTURES['ai.nn-arch']();
  nn.nodes[2].props.heads = 0;
  assert.ok(validate(nn).some(p => p.rule === 'nn-heads' && p.level === 'error'));

  const ml = FIXTURES['ai.mlops']();
  ml.nodes[2].props.threshold = 'bad';
  assert.ok(validate(ml).some(p => p.rule === 'mlops-metric' && p.level === 'error'));

  const cb = FIXTURES['ai.context-budget']();
  cb.nodes[0].props.tokens = -5;
  assert.ok(validate(cb).some(p => p.rule === 'budget-tokens' && p.level === 'error'));

  const ev = FIXTURES['ai.eval-chart']();
  ev.nodes[0].props.ciLow = 99;
  assert.ok(validate(ev).some(p => p.rule === 'eval-score-range' && p.level === 'error'));

  const ent = FIXTURES['fin.entity-tree']();
  ent.edges[0].props.pct = 120;
  assert.ok(validate(ent).some(p => p.rule === 'entity-ownership-pct' && p.level === 'error'));

  const ff = FIXTURES['fin.fund-flow']();
  ff.edges[0].props.amount = -50;
  assert.ok(validate(ff).some(p => p.rule === 'fund-amount' && p.level === 'error'));
});

test('prototype-key resilience and fin.fund-flow packet layer trim on shrink', () => {
  assert.equal(diagramOf.archetypeFor('toString'), 'packet-flow');
  assert.equal(diagramOf.archetypeFor('constructor'), 'packet-flow');
  assert.deepEqual([...diagramOf.defaultMotionFor('toString').controls], []);
  assert.equal(diagramOf({ diagram: 'toString' }), null);

  const mBudget = {
    schemaVersion: 2,
    nodes: [
      { id: 'toString', type: 'ai.BudgetSegment', label: 'Proto Key', props: { category: 'constructor', tokens: 1000 } },
      { id: 'constructor', type: 'toString', label: 'Ctor Key', props: { category: 'toString', tokens: 1000 } },
    ],
    edges: [],
    views: [{ id: 'v', title: 'Proto Budget', diagram: 'ai.context-budget', nodeIds: ['toString', 'constructor'], layout: { toString: [1, 0] } }],
  };
  const { markup: bm } = mapContext(mBudget).buildView('v');
  assert.doesNotMatch(bm, /function\s+/, 'ai.context-budget must not leak Object.prototype functions into SVG');

  const mAgent = {
    schemaVersion: 2,
    nodes: [
      { id: 'toString', type: 'constructor', label: 'Agent A' },
      { id: 'constructor', type: 'toString', label: 'Agent B' },
    ],
    edges: [{ id: 'e1', type: 'toString', from: 'toString', to: 'constructor' }],
    views: [{ id: 'v', title: 'Proto Agent', diagram: 'ai.agent-graph', nodeIds: ['toString', 'constructor'] }],
  };
  assert.doesNotThrow(() => mapContext(mAgent).buildView('v'));

  // fin.fund-flow scrub trims .fin-flow-packets children when usable.length shrinks mid-scrub
  const ff = FIXTURES['fin.fund-flow']();
  const { g, markup } = mapContext(ff).buildView('v');
  const svgEl = parseMiniSvg(markup);
  const fT = diagramOf({ diagram: 'fin.fund-flow' });
  fT.motion.scrub(svgEl, g, 0.4);
  assert.equal(svgEl.querySelectorAll('.fin-flow-packets circle').length, 4);
  const shrunkGeo = { ...g, edges: g.edges.slice(0, 1) };
  fT.motion.scrub(svgEl, shrunkGeo, 0.5);
  assert.equal(svgEl.querySelectorAll('.fin-flow-packets circle').length, 1);
  fT.motion.scrub(svgEl, shrunkGeo, 1);
  assert.equal(svgEl.querySelectorAll('.fin-flow-packets').length, 0);
});
