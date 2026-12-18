// node bench/competitive/gen.mjs [outDir]   writes data/*.json (deterministic: fixed seeds, no clock, no Math.random)
// Needs the repository (bench/models/b26.json) and the Archify clone setup.sh makes (deps/.archify) for the two home
// fixtures. `node gen.mjs /tmp/x && (cd /tmp/x/.. && shasum -a 256 -c ...)`: see README.md, "Datasets".
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
const OUT = process.argv[2] ? resolve(process.argv[2]) + '/' : fileURLToPath(new URL('./data/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const SAMPLE = fileURLToPath(new URL('./data/sample.json', import.meta.url));
const UM = fileURLToPath(new URL('../../', import.meta.url)), AR = fileURLToPath(new URL('./deps/.archify/', import.meta.url));
const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const save = g => { writeFileSync(`${OUT}${g.id}.json`, JSON.stringify(g, null, 1) + '\n'); console.log(g.id.padEnd(16), `${g.nodes.length} nodes`.padEnd(10), `${g.edges.length} edges`.padEnd(10), `${g.groups.length} groups`); };

// A layered service architecture: `tiers` groups in order; most edges go one or two tiers forward, some back, some within.
const AREAS = ['Orders', 'Billing', 'Catalog', 'Stock', 'Search', 'Pricing', 'Returns', 'Shipping', 'Reviews', 'Accounts', 'Offers', 'Reports', 'Alerts', 'Ledger', 'Routing', 'Imports', 'Exports', 'Audit', 'Quotas', 'Sessions'];
const ROLES = ['API', 'service', 'worker', 'store', 'queue', 'cache', 'gateway', 'index', 'scheduler', 'adapter'];
const VERBS = ['calls', 'reads', 'writes', 'publishes to', 'subscribes to', 'checks', 'syncs with', 'reports to', 'fills', 'routes to'];
const TIERS = ['Clients', 'Edge', 'Experience', 'Core services', 'Domain services', 'Async', 'Data', 'Analytics', 'Operations', 'Partners'];
function layered(id, title, nNodes, nEdges, nGroups, seed) {
  const r = rng(seed), pick = a => a[Math.floor(r() * a.length)];
  const tiers = Math.min(nGroups, 10), perTier = Math.ceil(nGroups / tiers);   // groups: tiers x lanes
  const groups = [], tierOf = [];
  for (let i = 0; i < nGroups; i++) { const t = Math.floor(i / perTier); groups.push({ id: `g${String(i).padStart(2, '0')}`, label: perTier > 1 ? `${TIERS[t]} ${String.fromCharCode(65 + i % perTier)}` : TIERS[t], parent: null }); tierOf.push(t); }
  const nodes = [], seen = new Set();
  for (let i = 0; i < nNodes; i++) {
    const ungrouped = r() < 0.08, gi = Math.min(nGroups - 1, Math.floor(i * nGroups / nNodes));
    let label; do { label = `${pick(AREAS)} ${pick(ROLES)}`; if (seen.has(label)) label += ` ${Math.floor(r() * 90 + 10)}`; } while (seen.has(label)); seen.add(label);
    nodes.push({ id: `n${String(i).padStart(3, '0')}`, label, group: ungrouped ? null : groups[gi].id, _t: tierOf[gi] });
  }
  const edges = [], pairs = new Set(), byTier = t => nodes.filter(n => n._t === t);
  const add = (a, b) => { if (a.id === b.id || pairs.has(a.id + b.id) || pairs.has(b.id + a.id)) return false; pairs.add(a.id + b.id); edges.push({ id: `e${String(edges.length + 1).padStart(3, '0')}`, from: a.id, to: b.id, label: r() < 0.6 ? pick(VERBS) : null }); return true; };
  for (let i = 1; i < nNodes; i++) { const b = nodes[i], cand = nodes.slice(0, i).filter(a => a._t <= b._t && a._t >= b._t - 2); add(pick(cand.length ? cand : nodes.slice(0, i)), b); }   // connected spine
  let guard = 0;
  while (edges.length < nEdges && guard++ < nEdges * 50) {
    const a = pick(nodes), k = r(), t = k < 0.62 ? a._t + 1 : k < 0.80 ? a._t + 2 : k < 0.92 ? a._t : a._t - 1, pool = byTier(Math.max(0, Math.min(tiers - 1, t)));
    if (pool.length) add(a, pick(pool));
  }
  return { id, title, direction: 'LR', groups, nodes: nodes.map(({ _t, ...n }) => n), edges };
}

const sample = JSON.parse(readFileSync(SAMPLE, 'utf8'));
save({ ...sample, id: 's8' });
save(layered('s16', 'Shop platform (16)', 16, 24, 4, 16));
const m30 = layered('m30', 'Shop platform (30)', 30, 48, 5, 30); save(m30);
save(layered('l60', 'Shop platform (60)', 60, 110, 8, 60));
save(layered('l120', 'Shop platform (120)', 120, 220, 12, 120));
save(layered('xl300', 'Shop platform (300)', 300, 520, 20, 300));

// Home fixtures, converted to the neutral graph: ids, labels, groups, edges, edge labels only.
{ const m = JSON.parse(readFileSync(`${UM}bench/models/b26.json`, 'utf8')), v = m.views[0], gOf = {};
  for (const c of v.containers || []) for (const n of c.nodeIds) gOf[n] = `g_${c.id}`;
  save({ id: 'home_umlimator', title: 'umlimator bench b26', direction: 'LR', groups: (v.containers || []).map(c => ({ id: `g_${c.id}`, label: c.label, parent: null })),
    nodes: m.nodes.filter(n => v.nodeIds.includes(n.id)).map(n => ({ id: n.id, label: n.label, group: gOf[n.id] ?? null })),
    edges: m.edges.map((e, i) => ({ id: `e${i + 1}`, from: e.from, to: e.to, label: e.label ?? null })) }); }
if (!existsSync(`${AR}archify/examples/production-deployment.architecture.json`)) console.log('home_archify'.padEnd(16), 'skipped: run setup.sh first (it clones Archify into deps/.archify)');
else { const m = JSON.parse(readFileSync(`${AR}archify/examples/production-deployment.architecture.json`, 'utf8'));
  const id = s => 'n_' + s.replace(/[^a-z0-9]+/gi, '_').toLowerCase(), bs = m.boundaries.map((b, i) => ({ id: `g${i}`, label: b.label, wraps: new Set(b.wraps) }));
  const inside = (a, b) => a !== b && a.wraps.size < b.wraps.size && [...a.wraps].every(x => b.wraps.has(x));
  const smallest = list => list.sort((a, b) => a.wraps.size - b.wraps.size)[0];
  save({ id: 'home_archify', title: m.meta.title, direction: 'LR',
    groups: bs.map(b => ({ id: b.id, label: b.label, parent: smallest(bs.filter(o => inside(b, o)))?.id ?? null })),
    nodes: m.components.map(c => ({ id: id(c.id), label: c.label, group: smallest(bs.filter(b => b.wraps.has(c.id)))?.id ?? null })),
    edges: m.connections.map((e, i) => ({ id: `e${i + 1}`, from: id(e.from), to: id(e.to), label: e.label ?? null })) }); }

// Edge cases (hand-written)
const N = (id, label, group = null) => ({ id, label, group }), E = (i, from, to, label = null) => ({ id: `e${i}`, from, to, label });
save({ id: 'e_cycles', title: 'Cycles, loops and pairs', direction: 'LR', groups: [{ id: 'g_a', label: 'Intake', parent: null }, { id: 'g_b', label: 'Review', parent: null }],
  nodes: [N('n_form', 'Request form', 'g_a'), N('n_check', 'Checker', 'g_a'), N('n_queue', 'Work queue', 'g_a'), N('n_review', 'Reviewer', 'g_b'), N('n_fix', 'Fix-up', 'g_b'), N('n_sign', 'Sign-off', 'g_b'),
    N('n_ledger', 'Ledger'), N('n_notify', 'Notifier'), N('n_retry', 'Retry timer'), N('n_arch', 'Archive'), N('n_audit', 'Audit log'), N('n_report', 'Report')],
  edges: [E(1, 'n_form', 'n_check', 'submits'), E(2, 'n_check', 'n_queue', 'accepts'), E(3, 'n_check', 'n_form', 'rejects'), E(4, 'n_queue', 'n_review', 'assigns'), E(5, 'n_review', 'n_fix', 'asks for changes'),
    E(6, 'n_fix', 'n_review', 'resubmits'), E(7, 'n_review', 'n_sign', 'approves'), E(8, 'n_sign', 'n_ledger', 'posts'), E(9, 'n_ledger', 'n_notify', 'tells'), E(10, 'n_notify', 'n_form', 'reopens'),
    E(11, 'n_retry', 'n_retry', 'waits'), E(12, 'n_queue', 'n_retry', 'defers'), E(13, 'n_retry', 'n_queue', 'requeues'), E(14, 'n_review', 'n_review', 'escalates'),
    E(15, 'n_sign', 'n_arch', 'files copy'), E(16, 'n_sign', 'n_arch', 'files receipt'), E(17, 'n_ledger', 'n_audit', 'records'), E(18, 'n_ledger', 'n_audit', 'records totals'),
    E(19, 'n_audit', 'n_report', null), E(20, 'n_report', 'n_ledger', 'reconciles')] });
save({ id: 'e_labels', title: 'Labels that stress text handling', direction: 'LR', groups: [{ id: 'g_vn', label: 'Dịch vụ nội bộ (Việt Nam)', parent: null }, { id: 'g_x', label: 'Edge & "quoted" <zone>', parent: null }],
  nodes: [N('n_vi', 'Dịch vụ đặt hàng', 'g_vn'), N('n_vi2', 'Kho dữ liệu khách hàng đã xác thực', 'g_vn'), N('n_cjk', '注文サービス 订单服务', 'g_vn'), N('n_emoji', 'Alerts 🚨 pager', 'g_x'), N('n_rtl', 'خدمة الطلبات', 'g_x'),
    N('n_long', 'Customer order reconciliation and settlement batch processor for the nightly finance close', 'g_x'), N('n_html', 'Parser <b>bold</b> & "quotes"'), N('n_pipe', 'Filter | map {x} \\ path'),
    N('n_num', '3rd-party tax engine (v2.1) #7'), N('n_short', 'A')],
  edges: [E(1, 'n_vi', 'n_vi2', 'ghi dữ liệu'), E(2, 'n_vi', 'n_cjk', '同期する'), E(3, 'n_cjk', 'n_emoji', 'raises 🚨'), E(4, 'n_emoji', 'n_rtl', 'يرسل'), E(5, 'n_rtl', 'n_long', 'hands over the full nightly settlement file for reconciliation'),
    E(6, 'n_long', 'n_html', 'emits <xml> & "json"'), E(7, 'n_html', 'n_pipe', 'a | b {c}'), E(8, 'n_pipe', 'n_num', 'rate = 7.5%; cap > 100'), E(9, 'n_num', 'n_short', null), E(10, 'n_short', 'n_vi', 'x'), E(11, 'n_vi2', 'n_long', 'đối soát'), E(12, 'n_html', 'n_num', "it's \\n fine")] });
save({ id: 'e_disconnected', title: 'Three islands and strays', direction: 'LR', groups: [],
  nodes: [N('n_a1', 'Intake API'), N('n_a2', 'Intake queue'), N('n_a3', 'Intake worker'), N('n_a4', 'Intake store'), N('n_b1', 'Mail in'), N('n_b2', 'Mail parser'), N('n_b3', 'Mail store'),
    N('n_c1', 'Night job'), N('n_c2', 'Report maker'), N('n_c3', 'Report store'), N('n_c4', 'Report mailer'), N('n_x1', 'Unused cache'), N('n_x2', 'Old importer'), N('n_x3', 'Sandbox')],
  edges: [E(1, 'n_a1', 'n_a2', 'queues'), E(2, 'n_a2', 'n_a3', 'feeds'), E(3, 'n_a3', 'n_a4', 'writes'), E(4, 'n_a1', 'n_a4', 'reads'), E(5, 'n_b1', 'n_b2', 'passes'), E(6, 'n_b2', 'n_b3', 'stores'),
    E(7, 'n_c1', 'n_c2', 'starts'), E(8, 'n_c2', 'n_c3', 'writes'), E(9, 'n_c2', 'n_c4', 'hands over'), E(10, 'n_c4', 'n_c3', 'reads')] });
{ const spokes = Array.from({ length: 24 }, (_, i) => N(`n_s${String(i + 1).padStart(2, '0')}`, `${AREAS[i % AREAS.length]} ${i < 12 ? 'producer' : 'consumer'} ${i + 1}`));
  save({ id: 'e_hub', title: 'One hub, 24 neighbours', direction: 'LR', groups: [], nodes: [N('n_hub', 'Event bus'), ...spokes],
    edges: [...spokes.map((s, i) => i < 12 ? E(i + 1, s.id, 'n_hub', i % 3 ? null : 'publishes') : E(i + 1, 'n_hub', s.id, i % 3 ? null : 'delivers')),
      E(25, 'n_s01', 'n_s13', 'direct'), E(26, 'n_s02', 'n_s24', 'direct'), E(27, 'n_s12', 'n_s14', null), E(28, 'n_s06', 'n_s18', 'bypass')] }); }
save({ id: 'e_nested', title: 'Three levels of boxes', direction: 'LR',
  groups: [{ id: 'g_cloud', label: 'Cloud account', parent: null }, { id: 'g_net', label: 'Private network', parent: 'g_cloud' }, { id: 'g_app', label: 'App subnet', parent: 'g_net' }, { id: 'g_dat', label: 'Data subnet', parent: 'g_net' },
    { id: 'g_edge', label: 'Public edge', parent: 'g_cloud' }, { id: 'g_office', label: 'Office', parent: null }],
  nodes: [N('n_user', 'Staff laptop', 'g_office'), N('n_vpn', 'VPN client', 'g_office'), N('n_cdn', 'CDN', 'g_edge'), N('n_waf', 'Firewall', 'g_edge'), N('n_lb', 'Load balancer', 'g_net'), N('n_web', 'Web app', 'g_app'),
    N('n_api', 'Orders API', 'g_app'), N('n_job', 'Batch job', 'g_app'), N('n_db', 'Orders store', 'g_dat'), N('n_rep', 'Read replica', 'g_dat'), N('n_obj', 'File bucket', 'g_cloud'), N('n_mon', 'Monitoring')],
  edges: [E(1, 'n_user', 'n_cdn', 'browses'), E(2, 'n_cdn', 'n_waf', 'forwards'), E(3, 'n_waf', 'n_lb', 'allows'), E(4, 'n_lb', 'n_web', 'balances'), E(5, 'n_web', 'n_api', 'calls'), E(6, 'n_api', 'n_db', 'writes'),
    E(7, 'n_db', 'n_rep', 'replicates'), E(8, 'n_web', 'n_rep', 'reads'), E(9, 'n_job', 'n_db', 'cleans'), E(10, 'n_job', 'n_obj', 'exports'), E(11, 'n_vpn', 'n_lb', 'admin access'), E(12, 'n_api', 'n_mon', 'metrics'),
    E(13, 'n_db', 'n_mon', 'metrics'), E(14, 'n_user', 'n_vpn', 'connects')] });

// Robustness
save({ ...sample, id: 'r_dangling', title: 'Edge to a node that is not declared', edges: [...sample.edges, { id: 'e11', from: 'n_orders', to: 'n_ghost', label: 'calls' }] });
save({ id: 'r_single', title: 'One node', direction: 'LR', groups: [], nodes: [N('n_only', 'Only service')], edges: [] });

// Edit pairs on m30
{ const g = m30.groups[2].id, add = structuredClone(m30); add.id = 'm30_add';
  add.nodes.push({ id: 'n900', label: 'Refunds service', group: g });
  add.edges.push({ id: 'e900', from: m30.nodes[4].id, to: 'n900', label: 'calls' }, { id: 'e901', from: 'n900', to: m30.nodes[26].id, label: 'writes' }); save(add);
  const del = structuredClone(m30), gone = m30.nodes[13].id; del.id = 'm30_del';
  del.nodes = del.nodes.filter(n => n.id !== gone); del.edges = del.edges.filter(e => e.from !== gone && e.to !== gone); save(del); }

// ---- Additions, 2026-12-15, after the first scored run (DEVIATIONS.md 9 and 10). Reported separately; the 17 datasets
// above are unchanged (data.sha256).

// Three more edit pairs on m30, the kinds of edit bench/edits uses: a node renamed, an edge added between two nodes that
// were not joined, a node moved into another group.
{ const ren = structuredClone(m30); ren.id = 'm30_ren'; ren.nodes[7].label = 'Settlement and reconciliation scheduler'; save(ren);
  const edge = structuredClone(m30); edge.id = 'm30_edge'; edge.edges.push({ id: 'e902', from: m30.nodes[2].id, to: m30.nodes[22].id, label: 'audits' }); save(edge);
  const move = structuredClone(m30); move.id = 'm30_move'; move.nodes[9].group = m30.groups[3].id; save(move); }

// Bigger layered graphs (400, 600, 1000 nodes): the generator first written as probe/gen-big.mjs, unchanged, so the
// files equal the ones the probe wrote. Written compact (no indent), as the probe did.
for (const [n, m, k] of [[400, 700, 20], [600, 1000, 24], [1000, 1700, 30]]) { const r = rng(n), groups = Array.from({ length: k }, (_, i) => ({ id: `g${i}`, label: `Zone ${i + 1}`, parent: null }));
  const nodes = Array.from({ length: n }, (_, i) => ({ id: `n${String(i).padStart(4, '0')}`, label: `Service ${i + 1}`, group: groups[Math.floor(i * k / n)].id })), edges = [], seen = new Set();
  const add = (a, b) => { if (a === b || seen.has(a + '>' + b) || seen.has(b + '>' + a)) return; seen.add(a + '>' + b); edges.push({ id: `e${edges.length + 1}`, from: nodes[a].id, to: nodes[b].id, label: r() < 0.3 ? 'calls' : null }); };
  for (let i = 1; i < n; i++) add(Math.max(0, i - 1 - Math.floor(r() * Math.min(i, n / 8))), i);
  while (edges.length < m) { const a = Math.floor(r() * n), b = Math.min(n - 1, a + 1 + Math.floor(r() * n / 5)); add(a, b); }
  const g = { id: `big${n}`, title: `Big ${n}`, direction: 'LR', groups, nodes, edges }; writeFileSync(`${OUT}${g.id}.json`, JSON.stringify(g));
  console.log(g.id.padEnd(16), `${n} nodes`.padEnd(10), `${edges.length} edges`.padEnd(10), `${k} groups`); }
