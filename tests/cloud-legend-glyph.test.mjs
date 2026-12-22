// aws, gcp and azure: a card whose icon is not available draws the glyph of its service's kind (a cylinder for a database, a
// chip for compute). The legend showed one empty square for "Icon not available", a mark no card draws: it shows each glyph
// the view draws, once, and says its kind.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../src/map/typed.js';
import '../src/cloud/cloud.js';
import { layout } from '../src/map/api.js';
import { SHAPE } from '../src/draw/shapes.js';

const S = (id, label, icon) => ({ id, type: 'aws.Service', label, props: { icon } });
const model = { schemaVersion: 2, nodes: [S('db', 'Orders', 'Amazon-RDS'), S('copy', 'Orders copy', 'Amazon-RDS'), S('api', 'Shop API', 'AWS-Lambda'), S('odd', 'Ledger', 'No-Such-Thing')],
  edges: [{ id: 'e', type: 'aws.Connection', from: 'api', to: 'db' }], views: [{ id: 'v', diagram: 'aws', nodeIds: ['db', 'copy', 'api', 'odd'] }] };
const kindOf = s => /data-kind="([a-z]+)"/.exec(s)?.[1], pathOf = s => /<path d="([^"]+)"/.exec(/class="cl-glyph"[^]*$/.exec(s)?.[0] ?? s)?.[1];

test('the legend shows each glyph the cards draw, once, and says its kind', () => {
  const g = layout(model, 'v'), cards = ['db', 'copy', 'api', 'odd'].map(id => SHAPE['cloud-card'].draw(g.byId[id]));
  // the premise: no pack is loaded, so every card draws a glyph, and the three kinds differ
  assert.deepEqual(cards.map(kindOf), ['database', 'database', 'compute', 'service']);
  const items = g.legend.filter(l => /<b>Icon not available<\/b>/.test(l));
  assert.deepEqual(items.map(kindOf), ['database', 'compute', 'service'], 'one entry a kind, in the order drawn');
  items.forEach((l, i) => { const card = cards[[0, 2, 3][i]];
    assert.equal(/<path d="([^"]+)"/.exec(l)[1], pathOf(card), 'the entry draws the path the card draws');
    assert.doesNotMatch(l, /<rect /, 'no empty square'); });
  assert.match(items[0], /the glyph of its kind \(database\): the pack is not fetched, or has no such icon/);
  assert.match(items[1], /the glyph of its kind \(compute\)/);
});
