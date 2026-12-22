// A cloud card with no icon to draw (no pack fetched: the default) shows a plain glyph of its service's kind, drawn by this
// library, where it showed an empty square; a card whose icon the host's table gives is drawn as before, the icon only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../src/map/typed.js';
import '../src/cloud/cloud.js';
import { layout } from '../src/map/api.js';
import { svgOf } from '../src/draw/svg.js';
import { SHAPE } from '../src/draw/shapes.js';

const C = SHAPE['cloud-card'];
const card = (iconId, more = {}) => { const n = { id: 'a', label: 'Shop', name: iconId.replace(/[-_]+/g, ' '), iconId, x: 0, y: 0, ...more }; return C.draw({ ...n, ...C.size(n) }); };
const kind = s => (/class="cl-glyph"[^>]*data-kind="([^"]*)"/.exec(s) || [])[1];

test('no icon: a glyph of the service\'s kind, read from the words of its id', () => {
  const want = { 'Amazon-RDS': 'database', 'Cloud-SQL': 'database', 'SQL-Database': 'database', 'Amazon-Simple-Storage-Service': 'storage', 'Cloud-Storage': 'storage', 'Storage-Accounts': 'storage',
    'Amazon-Elastic-Container-Service': 'compute', 'Cloud-Run': 'compute', 'App-Services': 'compute', 'Amazon-CloudFront': 'network', 'Amazon-Route-53': 'network', 'Elastic-Load-Balancing': 'network',
    'Amazon-VPC_NAT-Gateway': 'network', 'Cloud-DNS': 'network', 'Cloud-CDN': 'network', 'Cloud-Load-Balancing': 'network', 'Front-Door-and-CDN-Profiles': 'network',
    'Amazon-Simple-Queue-Service': 'messaging', 'Amazon-Simple-Email-Service': 'messaging', 'Pub-Sub': 'messaging', 'Service-Bus': 'messaging', 'Key-Vaults': 'security',
    'Amazon-CloudWatch': 'monitoring', 'Monitor': 'monitoring', 'Users': 'people', 'Something-Else': 'service' };
  for (const [id, k] of Object.entries(want)) assert.equal(kind(card(id)), k, id);
  assert.equal(kind(C.draw({ id: 'a', label: 'Orders database', x: 0, y: 0, w: 180, h: 56 })), 'database', 'no id: from its label');
});

test('no icon: the glyph is lines in the line colour inside the 24 px the empty square took; no empty square, no image', () => {
  const seen = new Set();
  for (const id of ['Amazon-RDS', 'Cloud-Storage', 'Cloud-Run', 'Cloud-DNS', 'Pub-Sub', 'Key-Vaults', 'Monitor', 'Users', 'Something-Else']) {
    const s = card(id), m = /<g class="cl-glyph" fill="none" stroke="var\(--um-muted\)" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" data-kind="[a-z]+" transform="translate\(([\d.]+) ([\d.]+)\)"><path d="([^"]+)"\/><\/g>/.exec(s);
    assert.ok(m, `${id}: ${s.slice(0, 400)}`);
    assert.ok(!/<rect[^>]*class="cl-glyph"/.test(s) && !s.includes('<image') && !s.includes('n-logo'), `${id}: no empty square, no image, no tile`);
    // every coordinate of the path stays in 0..24: absolute commands only at its starts, so check the numbers after M and the path's reach by its absolute points
    const abs = [...m[3].matchAll(/[MLC]\s*(-?[\d.]+)[ ,](-?[\d.]+)/g)].flatMap(x => [+x[1], +x[2]]);
    assert.ok(abs.length >= 2 && abs.every(v => v >= 2 && v <= 22), `${id}: inside its 24 px box (${abs.join(' ')})`);
    assert.ok(!/url\(|<text|href/.test(m[0]), 'lines only');
    seen.add(m[3]);
  }
  assert.equal(seen.size, 9, 'nine different glyphs');
});

test('an icon from the host\'s table: the card is drawn as before, the icon on its tile and no glyph', () => {
  const src = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciLz4=';
  const s = card('Cloud-SQL', { img: { src, dark: false } }), d = card('Cloud-SQL', { img: { src, dark: true } });
  assert.ok(s.includes(`<rect x="12" y="8.57" width="38.86" height="38.86" rx="8" class="n-logo"/><image class="cl-icon" href="${src}" x="15.43" y="12" width="32" height="32" preserveAspectRatio="xMidYMid meet"/>`), s);
  assert.ok(d.includes('class="n-logo dark"/><image class="cl-icon"'));
  assert.ok(!s.includes('cl-glyph') && !s.includes('data-kind') && !d.includes('cl-glyph'), 'no glyph beside an icon');
});

test('a view with no pack: one glyph for each service card, none an empty square', () => {
  const svc = (id, icon, label) => ({ id, type: 'gcp.Product', label, props: { icon } });
  const m = { schemaVersion: 2, title: 'Shop', nodes: [svc('api', 'Cloud-Run', 'Shop API'), svc('db', 'Cloud-SQL', 'Orders'), svc('files', 'Cloud-Storage', 'Invoices')],
    edges: [{ id: 'e1', type: 'gcp.Path', from: 'api', to: 'db' }, { id: 'e2', type: 'gcp.Path', from: 'api', to: 'files' }],
    views: [{ id: 'v', diagram: 'gcp', title: 'Shop', nodeIds: ['api', 'db', 'files'] }] };
  const g = layout(m, 'v'), s = svgOf(g, { title: 't' });
  assert.equal(g.edges.length, 2, 'both paths are drawn (their type is gcp.Path: a line of a type the view does not read is not drawn)');
  assert.deepEqual([...s.matchAll(/class="cl-glyph"[^>]*data-kind="([^"]*)"/g)].map(x => x[1]).sort(), ['compute', 'database', 'storage']);
  assert.ok(!/<rect[^>]*class="cl-glyph"/.test(s));
});
