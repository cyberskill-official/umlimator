// org.chart: a "Reports to" line runs from the report to its manager. The rule that counts a person's managers and the rank
// of the chart both read it that way: the example validates clean and is drawn rooted at the top. (The rule counted a line's
// target, so a manager of two was said to have two managers, and the root was drawn at the bottom.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../src/map/typed.js';
import '../src/packs/org.js';
import { layout } from '../src/map/api.js';
import { validate } from '../src/map/validate.js';

// a copy of the type page's model
const EX = JSON.parse(readFileSync(new URL('./fixtures/org-chart.json', import.meta.url)));
const person = (id, label) => ({ id, type: 'org.Person', label });
const chart = (edges, direction) => ({ schemaVersion: 2, title: 'Shop', nodes: [person('head', 'Head of shop'), person('buyer', 'Buyer'), person('clerk', 'Clerk'), person('packer', 'Packer')],
  edges: edges.map(([from, to, type = 'org.ReportsTo'], i) => ({ id: 'l' + i, type, from, to })),
  views: [{ id: 'v', diagram: 'org.chart', title: 'Shop', nodeIds: ['head', 'buyer', 'clerk', 'packer'], ...(direction ? { direction } : {}) }] });
const multi = m => validate(m).filter(p => p.rule === 'org-multi-manager' || /^org-multi-manager/.test(String(p.message)));

test('org.chart: the example validates clean and is drawn rooted at the top, each manager above its reports', () => {
  assert.deepEqual(validate(EX), []);
  const g = layout(EX, EX.views[0].id), y = id => g.byId[id].y;
  for (const n of g.nodes) if (n.id !== 'ceo') assert.ok(y('ceo') < y(n.id), `the CEO is above ${n.id}`);
  for (const e of EX.edges.filter(e => e.type === 'org.ReportsTo' || e.type === 'org.DottedLine')) assert.ok(y(e.to) < y(e.from), `${e.to} is above ${e.from}, who reports to them`);
});

test('org.chart: a manager of two reports is not said to have two managers; a report with two managers is', () => {
  // buyer and clerk report to head; packer reports to clerk
  const m = chart([['buyer', 'head'], ['clerk', 'head'], ['packer', 'clerk']]);
  assert.deepEqual(multi(m), []);
  const g = layout(m, 'v');
  assert.ok(g.byId.head.y < g.byId.buyer.y && g.byId.head.y < g.byId.clerk.y && g.byId.clerk.y < g.byId.packer.y, 'head, then buyer and clerk, then packer');
  const right = layout(chart([['buyer', 'head'], ['clerk', 'head'], ['packer', 'clerk']], 'right'), 'v');
  assert.ok(right.byId.head.x < right.byId.clerk.x && right.byId.clerk.x < right.byId.packer.x, 'laid out right: the root on the left');
  // packer reports to clerk and to buyer: two solid lines from one person
  const two = multi(chart([['buyer', 'head'], ['clerk', 'head'], ['packer', 'clerk'], ['packer', 'buyer']]));
  assert.equal(two.length, 1);
  assert.deepEqual(two[0].ids, ['packer']);
  assert.match(two[0].message, /Packer has 2 solid-line managers/);
  // a dotted line is no second manager
  assert.deepEqual(multi(chart([['buyer', 'head'], ['clerk', 'head'], ['packer', 'clerk'], ['packer', 'buyer', 'org.DottedLine']])), []);
});

test('org.chart: a chart written manager to report warns, and the warning says which way the line runs', () => {
  const p = multi(chart([['head', 'buyer'], ['head', 'clerk'], ['clerk', 'packer']]));
  assert.equal(p.length, 1);
  assert.deepEqual(p[0].ids, ['head']);
  assert.match(p[0].message, /a "Reports to" line runs from the report to its manager/);
});
