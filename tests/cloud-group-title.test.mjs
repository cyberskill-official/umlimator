// aws, gcp and azure: a group's title, "name [Kind]", is drawn whole. An open group no wider than the layout made it for
// its title cut it ("Database security group [Security gro..."): the layout measures a box's title at 11 px and the group
// drew it at 12. A closed group's card is 280 px at most and cut a longer title to it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../src/map/typed.js';
import '../src/cloud/cloud.js';
import { layout } from '../src/map/api.js';
import { mapContext } from '../src/map/context.js';
import { SHAPE } from '../src/draw/shapes.js';
import { textW } from '../src/core/text.js';

const G = (id, label, groupType, parent) => ({ id, type: 'aws.Group', label, ...(parent ? { parent } : {}), props: { groupType } });
const S = (id, label, parent) => ({ id, type: 'aws.Service', label, ...(parent ? { parent } : {}), props: { icon: 'Amazon-RDS' } });
const model = { schemaVersion: 2, nodes: [G('vpc', 'Shop', 'vpc'), G('sg', 'Database security group', 'security-group', 'vpc'), S('db', 'Orders', 'sg'), S('api', 'Shop API', 'vpc'),
  G('spare', 'Disaster recovery and long term archive', 'account')], edges: [{ id: 'e', type: 'aws.Connection', from: 'api', to: 'db' }],
  views: [{ id: 'v', diagram: 'aws', direction: 'down', nodeIds: ['vpc', 'sg', 'db', 'api', 'spare'] }] };
const titleOf = s => { const m = /<text class="family-title"[^>]*style="font:600 (\d+)px[^>]*>([^<]*)<\/text>/.exec(s); return { px: +m[1], text: m[2] }; };

test('an open group\'s title is whole in a box the layout made no wider than its title', () => {
  const g = layout(model, 'v'), sg = g.families.find(f => f.id === 'sg'), vpc = g.families.find(f => f.id === 'vpc');
  assert.equal(sg.title, 'Database security group [Security group]');
  // the premise: at 12 px the title is wider than the room the box has for it, and at 11 px it is not
  assert.ok(textW(sg.title, 12) > sg.w - 24, `at 12 px it needs ${Math.ceil(textW(sg.title, 12))} px of ${sg.w - 24}`);
  assert.ok(textW(sg.title, 11) <= sg.w - 24);
  assert.deepEqual(titleOf(SHAPE['cloud-group'].frame(sg)), { px: 11, text: sg.title });
  // a group with room for its title at 12 px draws it at 12 px
  assert.ok(textW(vpc.title, 12) <= vpc.w - 24);
  assert.deepEqual(titleOf(SHAPE['cloud-group'].frame(vpc)), { px: 12, text: 'Shop [VPC]' });
  // and no title of the view is cut
  assert.doesNotMatch(mapContext(model).buildView('v').markup, /class="family-title"[^>]*>[^<]*\u2026/);
});

test('a closed group\'s title wider than its card is on two rows, or as many as it takes, each whole', () => {
  const g = layout(model, 'v'), n = g.byId.spare, s = SHAPE['cloud-group'].draw(n);
  assert.equal(n.title, 'Disaster recovery and long term archive [Account]');
  assert.ok(textW(n.title, 12) + 24 > 280, 'the premise: one row is wider than a card may be');
  const rows = [...s.matchAll(/<text[^>]*class="c-name"[^>]*>([^<]*)<\/text>/g)].map(m => m[1]);
  assert.equal(rows.length, 2);
  assert.equal(rows.join(' '), n.title);
  assert.ok(n.w <= 280 && n.h === 60, `${n.w} x ${n.h}: a row taller`);
  for (const r of rows) assert.ok(textW(r, 12) <= n.w - 24, `"${r}" is inside the card`);
  // a title two rows do not hold is on as many as it takes, each whole and inside the card
  const long = 'Disaster recovery, long term archive and the quarterly restore rehearsal for every region [Account]';
  assert.ok(textW(long, 12) > 2 * (280 - 24), 'the premise: wider than two rows of a card');
  const big = { id: 'x', title: long, x: 0, y: 0, ...SHAPE['cloud-group'].size({ title: long }) };
  const many = [...SHAPE['cloud-group'].draw(big).matchAll(/<text[^>]*class="c-name"[^>]*>([^<]*)<\/text>/g)].map(m => m[1]);
  assert.ok(many.length > 2 && big.h === 44 + (many.length - 1) * 16, `${many.length} rows on a card ${big.h} px tall`);
  assert.equal(many.join(' '), long, 'no word lost, none cut');
  for (const r of many) assert.ok(textW(r, 12) <= big.w - 24, `"${r}" is inside the card`);
  // a short title is one row on a card of the usual height
  const one = SHAPE['cloud-group'].size({ title: 'Archive [Account]' });
  assert.equal(one.h, 44);
});
