#!/usr/bin/env node
// How deeply each registered diagram type is tested and drawn: for every type id in lib/umlimator.schema.json, the asserts
// of the tests that name it (a test naming more than three type ids is a generic loop and not counted), the hard layout
// issues (src/layout/score.js) of its example (examples/types/) and of its minimal and stress fixtures (tests/*-minimal.json,
// tests/*-stress.json, where the type has them), and the distinct shape kinds its example draws.
//   node tools/type-report.mjs            print the table and write tests/type-report.json
// tests/types-render.test.mjs uses renderView() and notation() for its check of every type.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { scan } from './protect.mjs';
import { isMain } from './main.mjs';
import { viewMetrics } from '../src/layout/score.js';
import { _um, layout, diagramOf, loadDiagramPack } from '../lib/umlimator-core.min.js';
import '../lib/umlimator-map.min.js';

const ROOT = new URL('../', import.meta.url);
const read = p => readFileSync(new URL(p, ROOT), 'utf8');

// every registered type id but the map, from the schema's diagram enum
export const typeIds = () => {
  const d = JSON.parse(read('lib/umlimator.schema.json')).$defs.view.properties.diagram;
  return [...new Set(d.anyOf.flatMap(x => x.enum || []))].filter(x => x !== 'map').sort();
};

// the example model of a type (examples/types/<id with . as ->.json; C4's views share c4.json) and its views of that type
export const exampleOf = id => {
  const file = id.startsWith('c4.') ? 'c4' : id.replace('.', '-');
  let model;
  try { model = JSON.parse(read(`examples/types/${file}.json`)); } catch { return null; }
  return { file: `examples/types/${file}.json`, model, views: model.views.filter(v => v.diagram === id) };
};

// a view laid out and drawn as svgOf draws it, with the type's own layers
export const renderView = async (model, view) => {
  await loadDiagramPack(view.diagram);
  const g = layout(model, view.id), T = diagramOf(view);
  const layers = T && typeof T.draw === 'function' ? T.draw(g, { esc: _um.esc, r2: _um.r2, textW: _um.textW }) || {} : {}; // as src/map/context.js calls it
  const svg = _um.svgOf(g, { title: view.title, under: layers.under || '', over: layers.over || '' });
  return { g, svg, layers };
};

const attr = (s, k) => { const m = new RegExp(`\\s${k}="([^"]*)"`).exec(s); return m ? m[1] : null; };
const NUM = /-?\d*\.?\d+(?:e-?\d+)?/gi;
// a path that outlines an axis-aligned rectangle, its corners maybe rounded: straight runs only along the axes, curves only
// at the corners (each smaller than half the box)
const rectPath = d => {
  const cmds = [...d.matchAll(/([MLHVAQCZ])([^MLHVAQCZ]*)/gi)];
  if (cmds.some(c => c[1] !== c[1].toUpperCase())) return false; // relative commands: not judged, not a plain box
  const pts = [], curves = [];
  let x = 0, y = 0, sx = 0, sy = 0, straight = true;
  for (const [, c, args] of cmds) {
    const n = (args.match(NUM) || []).map(Number);
    if (c === 'M') { [x, y] = n; sx = x; sy = y; pts.push([x, y]); continue; }
    let nx = x, ny = y;
    if (c === 'H') nx = n[n.length - 1]; else if (c === 'V') ny = n[n.length - 1]; else if (c === 'Z') { nx = sx; ny = sy; } else { nx = n[n.length - 2]; ny = n[n.length - 1]; }
    if (c === 'A' || c === 'Q' || c === 'C') curves.push([Math.abs(nx - x), Math.abs(ny - y)]);
    else if (Math.abs(nx - x) > 0.01 && Math.abs(ny - y) > 0.01) straight = false;
    x = nx; y = ny; pts.push([x, y]);
  }
  if (!straight || pts.length < 4) return false;
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
  return w > 0 && h > 0 && curves.every(([dx, dy]) => dx <= w / 2 && dy <= h / 2);
};
const SHAPES = new Set(['rect', 'circle', 'ellipse', 'path', 'polygon', 'polyline', 'line']);
// The shape kinds a drawn view holds. A kind is the element, its first class or else its nearest enclosing element's (a
// group's class, or the element's name: marker, symbol), and for a path whether it outlines a rectangle.
const kindsOf = svg => {
  const kinds = new Map(), stack = [];
  for (const m of svg.matchAll(/<(\/?)([a-zA-Z]+)\b([^>]*?)(\/?)>/g)) {
    const [, close, tag, rest, self] = m;
    if (close) { stack.pop(); continue; }
    const cls = (attr(rest, 'class') || '').split(/\s+/)[0];
    if (SHAPES.has(tag) && cls !== 'n-mask') { // a card's mask repeats its body
      const rect = tag === 'rect' || (tag === 'path' && rectPath(attr(rest, 'd') || ''));
      const owner = cls || [...stack].reverse().find(x => x)?.name || '';
      kinds.set(`${rect && tag === 'path' ? 'rect-path' : tag}.${owner}`, rect);
    }
    if (!self && !SHAPES.has(tag) || (SHAPES.has(tag) && !self)) stack.push({ name: cls || (tag === 'g' || tag === 'svg' ? '' : tag) });
  }
  return kinds;
};
// what any map draws, whatever its type: the kinds of a plain map of cards, lines with labels and arrowheads, and a box
let plain = null;
const plainKinds = () => plain ||= new Set(kindsOf(_um.svgOf(layout({
  nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B', parent: 'f' }, { id: 'c', label: 'C', parent: 'f' }, { id: 'f', label: 'Box' }],
  edges: [{ from: 'a', to: 'b', label: 'calls' }, { from: 'b', to: 'c' }],
  views: [{ id: 'v', title: 'V', nodeIds: ['a', 'b', 'c', 'f'] }],
}, 'v'), { title: 'V' })).keys());
// The shape kinds a drawn view of a type holds (kinds), and its notation (marks): the kinds a plain map never draws that
// are no axis-aligned rectangle (a rect, or a path outlining one).
export const notation = svg => {
  const k = kindsOf(svg), base = plainKinds();
  return { kinds: [...k.keys()].sort(), marks: [...k].filter(([kind, rect]) => !rect && !base.has(kind)).map(([kind]) => kind).sort() };
};

// minimal and stress fixtures by the type of each view they hold
const fixtures = () => {
  const out = {};
  for (const f of readdirSync(new URL('tests/', ROOT)).filter(f => /-(minimal|stress)\.json$/.test(f)).sort()) {
    const model = JSON.parse(read(`tests/${f}`)), which = /-(minimal|stress)\.json$/.exec(f)[1];
    for (const v of model.views || []) if (v.diagram && v.diagram !== 'map') (out[v.diagram] ||= { minimal: [], stress: [] })[which].push({ file: `tests/${f}`, model, view: v });
  }
  return out;
};

// the asserts of the tests that name the type, counting only tests that name at most three type ids
const assertsByType = ids => {
  const count = Object.fromEntries(ids.map(id => [id, 0])), quoted = id => new RegExp(`['"\`]${id.replace(/[.]/g, '\\.')}['"\`]`);
  const res = ids.map(id => [id, quoted(id)]);
  for (const f of readdirSync(new URL('tests/', ROOT)).filter(f => f.endsWith('.test.mjs') && f !== 'types-render.test.mjs')) {
    const s = scan(read(`tests/${f}`));
    for (const [, t] of s.tests) {
      const named = res.filter(([, re]) => re.test(t.body)).map(([id]) => id);
      if (named.length && named.length <= 3) named.forEach(id => { count[id] += t.asserts; });
    }
  }
  return count;
};

const hardOf = async ({ model, view }) => { try { const { g } = await renderView(model, view); return viewMetrics(g, { model, view }).hard; } catch { return null; } };
const sum = xs => (xs.some(x => x == null) ? null : xs.reduce((a, b) => a + b, 0));

export const report = async () => {
  const ids = typeIds(), asserts = assertsByType(ids), fx = fixtures(), rows = [];
  for (const id of ids) {
    const ex = exampleOf(id), row = { id, asserts: asserts[id], example: ex ? ex.file : null, exampleHard: null, minimalHard: null, stressHard: null, shapeKinds: 0, notation: [] };
    if (ex && ex.views.length) {
      const hard = [], kinds = new Set(), marks = new Set();
      for (const view of ex.views) {
        try {
          const { g, svg } = await renderView(ex.model, view), n = notation(svg);
          hard.push(viewMetrics(g, { model: ex.model, view }).hard); n.kinds.forEach(k => kinds.add(k)); n.marks.forEach(k => marks.add(k));
        } catch { hard.push(null); }
      }
      Object.assign(row, { exampleHard: sum(hard), shapeKinds: kinds.size, notation: [...marks].sort() });
    }
    if (fx[id]) {
      row.minimalHard = fx[id].minimal.length ? sum(await Promise.all(fx[id].minimal.map(hardOf))) : null;
      row.stressHard = fx[id].stress.length ? sum(await Promise.all(fx[id].stress.map(hardOf))) : null;
    }
    rows.push(row);
  }
  return rows;
};

if (isMain(import.meta.url)) {
  const rows = await report(), cell = v => (v == null ? '-' : String(v));
  console.log(`${'type'.padEnd(30)}${'asserts'.padStart(8)}${'ex hard'.padStart(8)}${'min hard'.padStart(9)}${'str hard'.padStart(9)}${'shapes'.padStart(7)}  notation`);
  for (const r of rows) console.log(`${r.id.padEnd(30)}${cell(r.asserts).padStart(8)}${cell(r.exampleHard).padStart(8)}${cell(r.minimalHard).padStart(9)}${cell(r.stressHard).padStart(9)}${cell(r.shapeKinds).padStart(7)}  ${r.notation.length ? r.notation.length + ' kinds' : 'none'}`);
  const none = rows.filter(r => !r.asserts).length, thin = rows.filter(r => r.asserts > 0 && r.asserts < 5).length, plain = rows.filter(r => !r.notation.length).length;
  console.log(`\n${rows.length} types: ${none} with no type-specific assert, ${thin} with 1 to 4, ${plain} drawing no notation beyond plain rectangles, ${rows.filter(r => r.exampleHard).length} whose example has hard layout issues`);
  writeFileSync(new URL('tests/type-report.json', ROOT), JSON.stringify({
    about: 'Written by node tools/type-report.mjs: per registered diagram type, the asserts of the tests that name it (tests naming more than three type ids not counted), the hard layout issues (src/layout/score.js) of its example and of its minimal and stress fixtures (null: none, or one failed to lay out), the distinct shape kinds its example draws, and those that are notation beyond plain rectangles. A snapshot for reading, not a gate.',
    types: rows,
  }, null, 1) + '\n');
  console.log('wrote tests/type-report.json');
}
