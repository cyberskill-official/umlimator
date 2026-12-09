import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { CLX_PACK } from '../src/packs/cloudext.js';
import { DEVOPS_PACK } from '../src/packs/devops.js';

import { MOTION_ARCHETYPES, CONTROLS_FOR_TYPE, diagramOf } from '../src/core/registry.js';
import { apply } from '../src/core/apply.js';
import { layout, check } from '../src/map/api.js';
import { validate } from '../src/map/validate.js';
import { diff } from '../src/map/diff.js';
import { describe } from '../src/map/insight.js';
import { mapContext } from '../src/map/context.js';
import { autoStoriesFor } from '../src/map/stories.js';
import { svgOf } from '../src/draw/svg.js';
import { SHAPE } from '../src/draw/shapes.js';
import { overlapIssues } from '../src/layout/audit.js';
import { tablesOf } from '../src/page/print.js';

const COLOR_RE = /#[0-9a-fA-F]{3,8}\b(?![\w-])|\brgba?\(|\bhsla?\(/g;

const EXPECTED_M3 = {
  cloudext: ['cloud.oci', 'cloud.cloudflare', 'cloud.alibaba', 'cloud.cncf', 'cloud.hybrid', 'infra.floorplan'],
  devops: ['devops.cicd', 'devops.traffic-mesh', 'dist.consensus', 'dist.streaming', 'devops.telemetry', 'devops.blast-radius'],
};

const FIXTURES = {
  'cloud.oci': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'cmp', type: 'oci.Compartment', label: 'prod-cmp' },
      { id: 'vcn', type: 'oci.VCN', label: 'prod-vcn', parent: 'cmp', props: { cidr: '10.20.0.0/16', region: 'us-ashburn-1' } },
      { id: 'lb', type: 'oci.LoadBalancer', label: 'Public LB', parent: 'vcn', props: { tier: 'public' } },
      { id: 'oke', type: 'oci.OKE', label: 'OKE Nodes', parent: 'vcn', props: { shape: 'VM.Standard.E4', ad: 'AD-1' } },
      { id: 'adb', type: 'oci.AutonomousDB', label: 'Orders ADB', parent: 'vcn', props: { workload: 'OLTP' } },
    ],
    edges: [
      { id: 'e1', type: 'oci.RoutesTo', from: 'lb', to: 'oke', label: 'HTTPS' },
      { id: 'e2', type: 'oci.Stores', from: 'oke', to: 'adb', label: 'mTLS' },
    ],
    views: [{ id: 'v', title: 'OCI Stack', diagram: 'cloud.oci', nodeIds: ['cmp', 'vcn', 'lb', 'oke', 'adb'] }],
  }),
  'cloud.cloudflare': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'pop', type: 'cf.EdgePOP', label: 'Edge POP', props: { colo: 'SJC' } },
      { id: 'waf', type: 'cf.WAF', label: 'Edge WAF', parent: 'pop' },
      { id: 'wrk', type: 'cf.Worker', label: 'API Worker', parent: 'pop', props: { route: '/api/*', colo: 'SJC' } },
      { id: 'do', type: 'cf.DurableObject', label: 'Room DO', parent: 'pop', props: { binding: 'ROOMS' } },
      { id: 'tun', type: 'cf.Tunnel', label: 'Origin Tunnel', parent: 'pop' },
      { id: 'org', type: 'cf.Origin', label: 'Core Origin' },
    ],
    edges: [
      { id: 'e1', type: 'cf.Invokes', from: 'waf', to: 'wrk', label: 'allow' },
      { id: 'e2', type: 'cf.Writes', from: 'wrk', to: 'do', label: 'state' },
      { id: 'e3', type: 'cf.Invokes', from: 'wrk', to: 'tun', label: 'fallback' },
      { id: 'e4', type: 'cf.TunnelsTo', from: 'tun', to: 'org', label: 'QUIC' },
    ],
    views: [{ id: 'v', title: 'Cloudflare Edge', diagram: 'cloud.cloudflare', nodeIds: ['pop', 'waf', 'wrk', 'do', 'tun', 'org'] }],
  }),
  'cloud.alibaba': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'vpc', type: 'ali.VPC', label: 'prod-vpc', props: { cidr: '172.16.0.0/16', region: 'cn-hangzhou' } },
      { id: 'vsw', type: 'ali.VSwitch', label: 'vsw-a', parent: 'vpc', props: { cidr: '172.16.1.0/24', zone: 'hangzhou-h' } },
      { id: 'slb', type: 'ali.SLB', label: 'Edge SLB', parent: 'vsw' },
      { id: 'ecs', type: 'ali.ECS', label: 'App ECS', parent: 'vsw', props: { spec: 'ecs.g7.large' } },
      { id: 'pdb', type: 'ali.PolarDB', label: 'Core PolarDB', parent: 'vsw' },
    ],
    edges: [
      { id: 'e1', type: 'ali.RoutesTo', from: 'slb', to: 'ecs', label: 'HTTP/2' },
      { id: 'e2', type: 'ali.Stores', from: 'ecs', to: 'pdb', label: 'SQL' },
    ],
    views: [{ id: 'v', title: 'Alibaba VPC', diagram: 'cloud.alibaba', nodeIds: ['vpc', 'vsw', 'slb', 'ecs', 'pdb'] }],
  }),
  'cloud.cncf': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'l1', type: 'cncf.Layer', label: 'Mesh Layer', props: { layer: 'Ingress/Mesh' } },
      { id: 'ing', type: 'cncf.Ingress', label: 'Envoy', parent: 'l1', props: { maturity: 'graduated', project: 'Envoy' } },
      { id: 'run', type: 'cncf.Runtime', label: 'containerd', props: { maturity: 'graduated', project: 'containerd' } },
      { id: 'obs', type: 'cncf.Observability', label: 'Prometheus', props: { maturity: 'graduated', project: 'Prometheus' } },
      { id: 'sto', type: 'cncf.Storage', label: 'etcd', props: { maturity: 'graduated', project: 'etcd' } },
    ],
    edges: [
      { id: 'e1', type: 'cncf.Schedules', from: 'ing', to: 'run', label: 'routes' },
      { id: 'e2', type: 'cncf.Scrapes', from: 'obs', to: 'run', label: 'metrics' },
      { id: 'e3', type: 'cncf.Persists', from: 'run', to: 'sto', label: 'leases' },
    ],
    views: [{ id: 'v', title: 'CNCF Stack', diagram: 'cloud.cncf', nodeIds: ['l1', 'ing', 'run', 'obs', 'sto'] }],
  }),
  'cloud.hybrid': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'dc', type: 'hybrid.OnPremDC', label: 'HQ Datacenter', props: { provider: 'on-prem' } },
      { id: 'bgp', type: 'hybrid.BGPPeer', label: 'Core BGP', parent: 'dc', props: { asn: 65010 } },
      { id: 'ic', type: 'hybrid.Interconnect', label: 'Direct Interconnect', props: { bandwidth: '10Gbps', sla: '99.99%', redundant: true } },
      { id: 'cz', type: 'hybrid.CloudZone', label: 'Cloud Region', props: { provider: 'multi-cloud' } },
      { id: 'gw', type: 'hybrid.Gateway', label: 'Cloud Gateway', parent: 'cz' },
    ],
    edges: [
      { id: 'e1', type: 'hybrid.DirectLink', from: 'bgp', to: 'ic', label: '10G-A' },
      { id: 'e2', type: 'hybrid.DirectLink', from: 'ic', to: 'gw', label: '10G-B' },
    ],
    views: [{ id: 'v', title: 'Hybrid Interconnect', diagram: 'cloud.hybrid', nodeIds: ['dc', 'bgp', 'ic', 'cz', 'gw'] }],
  }),
  'infra.floorplan': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'rm', type: 'dc.Room', label: 'Hall 1', props: { widthM: 20, depthM: 14 } },
      { id: 'dr', type: 'dc.Door', label: 'Entry Door', parent: 'rm' },
      { id: 'crac', type: 'dc.CRAC', label: 'CRAC-1', parent: 'rm', props: { tons: 40 } },
      { id: 'ais', type: 'dc.Aisle', label: 'Cold Aisle', parent: 'rm', props: { aisle: 'cold' } },
      { id: 'row', type: 'dc.RackRow', label: 'Rack Row A', parent: 'rm', props: { racks: 10, kw: 90 } },
      { id: 'pdu', type: 'dc.PDU', label: 'PDU-1', parent: 'rm', props: { kw: 200 } },
    ],
    edges: [
      { id: 'e1', type: 'dc.Airflow', from: 'crac', to: 'ais', label: 'supply' },
      { id: 'e2', type: 'dc.Airflow', from: 'ais', to: 'row', label: 'intake' },
      { id: 'e3', type: 'dc.PowerFeed', from: 'pdu', to: 'row', label: '415V' },
    ],
    views: [{ id: 'v', title: 'DC Floorplan', diagram: 'infra.floorplan', nodeIds: ['rm', 'dr', 'crac', 'ais', 'row', 'pdu'] }],
  }),
  'devops.cicd': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'trg', type: 'cicd.Trigger', label: 'Git Push' },
      { id: 'bld', type: 'cicd.Build', label: 'Docker Build', props: { duration: '2m', status: 'pass' } },
      { id: 'gate', type: 'cicd.Gate', label: 'Canary Gate', props: { gateKind: 'canary', status: 'pass' } },
      { id: 'prd', type: 'cicd.Environment', label: 'Prod Cluster', props: { env: 'prod', version: 'v1.2' } },
    ],
    edges: [
      { id: 'e1', type: 'cicd.Next', from: 'trg', to: 'bld', label: 'commit' },
      { id: 'e2', type: 'cicd.Next', from: 'bld', to: 'gate', label: 'image' },
      { id: 'e3', type: 'cicd.Promotes', from: 'gate', to: 'prd', label: 'deploy' },
      { id: 'e4', type: 'cicd.Rollback', from: 'prd', to: 'gate', label: 'revert' },
    ],
    views: [{ id: 'v', title: 'CI/CD Pipeline', diagram: 'devops.cicd', nodeIds: ['trg', 'bld', 'gate', 'prd'] }],
  }),
  'devops.traffic-mesh': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'ing', type: 'mesh.Ingress', label: 'Mesh Ingress' },
      { id: 'spl', type: 'mesh.Splitter', label: 'Route Splitter' },
      { id: 'v1', type: 'mesh.Service', label: 'API v1', props: { version: 'v1', weight: 90, replicas: 9 } },
      { id: 'v2', type: 'mesh.Service', label: 'API Canary', props: { version: 'canary', weight: 10, replicas: 1 } },
      { id: 'shd', type: 'mesh.Shadow', label: 'Shadow Mirror' },
    ],
    edges: [
      { id: 'e1', type: 'mesh.Routes', from: 'ing', to: 'spl', label: 'HTTP/2' },
      { id: 'e2', type: 'mesh.Split', from: 'spl', to: 'v1', props: { weight: 90 } },
      { id: 'e3', type: 'mesh.Split', from: 'spl', to: 'v2', props: { weight: 10 } },
      { id: 'e4', type: 'mesh.Mirror', from: 'spl', to: 'shd', label: 'mirror' },
    ],
    views: [{ id: 'v', title: 'Canary Mesh', diagram: 'devops.traffic-mesh', nodeIds: ['ing', 'spl', 'v1', 'v2', 'shd'] }],
  }),
  'dist.consensus': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'cli', type: 'cons.Client', label: 'Client' },
      { id: 'cl', type: 'cons.Cluster', label: 'Raft Cluster', props: { term: 3 } },
      { id: 'n1', type: 'cons.Leader', label: 'Node 1', parent: 'cl', props: { term: 3, role: 'leader', commitIndex: 2, log: [{ term: 1 }, { term: 3 }] } },
      { id: 'n2', type: 'cons.Follower', label: 'Node 2', parent: 'cl', props: { term: 3, role: 'follower', commitIndex: 2, log: [{ term: 1 }, { term: 3 }] } },
    ],
    edges: [
      { id: 'e1', type: 'cons.ClientWrite', from: 'cli', to: 'n1', label: 'set' },
      { id: 'e2', type: 'cons.AppendEntries', from: 'n1', to: 'n2', label: 'idx=2' },
    ],
    views: [{ id: 'v', title: 'Raft Consensus', diagram: 'dist.consensus', nodeIds: ['cli', 'cl', 'n1', 'n2'] }],
  }),
  'dist.streaming': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'prd', type: 'stream.Producer', label: 'Producer' },
      { id: 'top', type: 'stream.Topic', label: 'events', props: { partitions: 2 } },
      { id: 'p0', type: 'stream.Partition', label: 'P0', parent: 'top', props: { offset: 100, lag: 0 } },
      { id: 'p1', type: 'stream.Partition', label: 'P1', parent: 'top', props: { offset: 200, lag: 3 } },
      { id: 'cg', type: 'stream.ConsumerGroup', label: 'workers' },
      { id: 'c0', type: 'stream.Consumer', label: 'Worker 0', parent: 'cg', props: { lag: 0 } },
      { id: 'c1', type: 'stream.Consumer', label: 'Worker 1', parent: 'cg', props: { lag: 3 } },
    ],
    edges: [
      { id: 'e1', type: 'stream.Produces', from: 'prd', to: 'p0', label: 'k0' },
      { id: 'e2', type: 'stream.Produces', from: 'prd', to: 'p1', label: 'k1' },
      { id: 'e3', type: 'stream.Consumes', from: 'p0', to: 'c0', label: 'read' },
      { id: 'e4', type: 'stream.Consumes', from: 'p1', to: 'c1', label: 'read' },
    ],
    views: [{ id: 'v', title: 'Streaming Partitions', diagram: 'dist.streaming', nodeIds: ['prd', 'top', 'p0', 'p1', 'cg', 'c0', 'c1'] }],
  }),
  'devops.telemetry': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'svc', type: 'tel.Service', label: 'Checkout', props: { slo: '99.9%', latencyMs: 120 } },
      { id: 'met', type: 'tel.Metrics', label: 'P99 Latency', props: { slo: '<200ms', series: [40, 55, 48, 72, 65, 90] } },
      { id: 'alr', type: 'tel.AlertRule', label: 'SLO Alert', props: { threshold: '>200ms', status: 'warn', series: [1, 2, 1, 3, 2, 4] } },
      { id: 'pag', type: 'tel.Pager', label: 'On-Call' },
    ],
    edges: [
      { id: 'e1', type: 'tel.Emits', from: 'svc', to: 'met', label: 'OTLP' },
      { id: 'e2', type: 'tel.Evaluates', from: 'met', to: 'alr', label: '1m' },
      { id: 'e3', type: 'tel.Triggers', from: 'alr', to: 'pag', label: 'page' },
    ],
    views: [{ id: 'v', title: 'Telemetry Pipeline', diagram: 'devops.telemetry', nodeIds: ['svc', 'met', 'alr', 'pag'] }],
  }),
  'devops.blast-radius': () => ({
    schemaVersion: 2,
    nodes: [
      { id: 'org', type: 'blast.Origin', label: 'DB Pool', props: { tier: 0, severity: 'sev1', impactPct: 100 } },
      { id: 'dep', type: 'blast.DirectDep', label: 'Orders API', props: { tier: 1, impactPct: 80 } },
      { id: 'cb', type: 'blast.CircuitBreaker', label: 'Catalog Breaker', props: { tripped: true } },
      { id: 'cas', type: 'blast.Cascading', label: 'Web Cart', props: { tier: 2, impactPct: 30 } },
      { id: 'fb', type: 'blast.Fallback', label: 'Read Cache' },
    ],
    edges: [
      { id: 'e1', type: 'blast.Propagates', from: 'org', to: 'dep', label: 'timeout' },
      { id: 'e2', type: 'blast.Propagates', from: 'org', to: 'cb', label: '503' },
      { id: 'e3', type: 'blast.Degrades', from: 'dep', to: 'cas', label: 'slow' },
      { id: 'e4', type: 'blast.Isolates', from: 'cb', to: 'cas', label: 'shed' },
      { id: 'e5', type: 'blast.FallbacksTo', from: 'cb', to: 'fb', label: 'cache' },
    ],
    views: [{ id: 'v', title: 'Blast Radius', diagram: 'devops.blast-radius', nodeIds: ['org', 'dep', 'cb', 'cas', 'fb'] }],
  }),
};

function makeMiniSvg(markup) {
  const VOID = new Set(['path', 'rect', 'line', 'circle', 'ellipse', 'polygon', 'polyline', 'image', 'use']);
  class MiniEl {
    constructor(tag) {
      this.tagName = tag.toUpperCase();
      this.attrs = new Map();
      this.children = [];
      this.parentNode = null;
      this.dataset = {};
      this._classes = new Set();
      const st = new Map();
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
      this.style = {
        setProperty(k, v) { if (v === '' || v == null) st.delete(k); else st.set(k, String(v)); },
        getPropertyValue(k) { return st.get(k) || ''; },
        get opacity() { return st.get('opacity') || ''; },
        set opacity(v) { if (v === '' || v == null) st.delete('opacity'); else st.set('opacity', String(v)); },
        get transform() { return st.get('transform') || ''; },
        set transform(v) { if (v === '' || v == null) st.delete('transform'); else st.set('transform', String(v)); },
        get strokeDashoffset() { return st.get('stroke-dashoffset') || ''; },
        set strokeDashoffset(v) { if (v === '' || v == null) st.delete('stroke-dashoffset'); else st.set('stroke-dashoffset', String(v)); },
      };
    }
    get ownerDocument() { return { createElementNS: (_ns, t) => new MiniEl(t) }; }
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
    remove() { if (this.parentNode) { this.parentNode.children = this.parentNode.children.filter(c => c !== this); this.parentNode = null; } }
    animate() { return { pause() {}, cancel() {}, play() {} }; }
    closest(sel) {
      let cur = this;
      while (cur) {
        if (typeof cur.matches === 'function' && cur.matches(sel)) return cur;
        cur = cur.parentNode;
      }
      return null;
    }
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
  const root = new MiniEl('root'), st = [root];
  for (const m of String(markup).matchAll(/<\/?([A-Za-z][A-Za-z0-9:-]*)([^>]*?)(\/?)>/g)) {
    if (m[0].startsWith('</')) { if (st.length > 1) st.pop(); continue; }
    const el = new MiniEl(m[1]);
    for (const a of m[2].matchAll(/([A-Za-z0-9:-]+)\s*=\s*"([^"]*)"/g)) el.setAttribute(a[1], a[2]);
    st.at(-1).appendChild(el);
    if (!m[3] && !VOID.has(m[1].toLowerCase())) st.push(el);
  }
  return root.children[0];
}

test('M3 pack hygiene: zero literal colors, zero RNG/clock/network, CLX_/DEVOPS_ prefixes, single-line exports', () => {
  assert.equal(CLX_PACK, 'cloudext');
  assert.equal(DEVOPS_PACK, 'devops');
  for (const [file, prefix] of [['cloudext.js', 'CLX_'], ['devops.js', 'DEVOPS_']]) {
    const src = readFileSync(new URL(`../src/packs/${file}`, import.meta.url), 'utf8');
    assert.deepEqual(src.match(COLOR_RE) || [], [], `${file} has color literals`);
    assert.doesNotMatch(src, /\bDate\.now\s*\(|\bMath\.random\s*\(/, `${file} uses nondeterministic API`);
    assert.doesNotMatch(src, /\bfetch\s*\(|\bXMLHttpRequest\b/, `${file} uses network API`);
    const lines = src.trimEnd().split('\n');
    let seenBody = false;
    lines.forEach((l, idx) => {
      if (l.startsWith('import ')) assert.equal(seenBody, false, `${file}:${idx + 1} import after body`);
      else if (l !== '') seenBody = true;
      const decl = /^(?:const|let|var|function)\s+([A-Za-z0-9_$]+)/.exec(l);
      if (decl) assert.ok(decl[1].startsWith(prefix), `${file}:${idx + 1} top-level ${decl[1]} must start with ${prefix}`);
    });
    assert.ok(lines[lines.length - 1].startsWith('export {'), `${file} must end with single-line export { ... };`);
  }
});

test('M3 all 12 types satisfy full registry contract, 3-tier SVG geometry, grid/direction/pins, edits, and motion SPI', () => {
  for (const [pack, ids] of Object.entries(EXPECTED_M3)) {
    for (const id of ids) {
      const T = diagramOf({ diagram: id });
      assert.ok(T, `missing diagram ${id}`);
      assert.equal(T.pack, pack);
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
        assert.equal(typeof T.edits[op], 'function', `${id} missing edits.${op}`);
      }

      const m = FIXTURES[id]();
      assert.equal(m.motion, undefined, `${id} fixture has no top-level motion`);
      const errs = validate(m).filter(p => p.level === 'error');
      assert.deepEqual(errs, [], `${id} validate errors: ${JSON.stringify(errs)}`);

      const g1 = layout(m, 'v');
      const g2 = layout(m, 'v');
      assert.deepEqual(
        g1.nodes.map(n => [n.id, n.x, n.y, n.w, n.h]),
        g2.nodes.map(n => [n.id, n.x, n.y, n.w, n.h]),
        `${id} layout deterministic`,
      );
      assert.deepEqual(overlapIssues(g1, id), [], `${id} has node overlaps`);
      assert.deepEqual(check(m, 'v'), [], `${id} check() not clean: ${JSON.stringify(check(m, 'v'))}`);

      const layers = typeof T.draw === 'function' ? T.draw(g1) : { under: '', over: '' };
      const svgText = svgOf(g1, { title: m.views[0].title, under: layers.under, over: layers.over });
      assert.deepEqual(svgText.match(COLOR_RE) || [], [], `${id} SVG has literal color`);
      assert.ok(svgText.includes('n-mask'), `${id} SVG missing .n-mask`);
      assert.ok(svgText.includes('n-body'), `${id} SVG missing .n-body`);
      assert.ok(svgText.includes('n-accent'), `${id} SVG missing .n-accent`);

      // direction: 'down' + grid: 8 snapping
      const gd = layout({ ...m, grid: 8, views: [{ ...m.views[0], direction: 'down', grid: 8 }] }, 'v');
      for (const n of gd.nodes) {
        assert.equal(n.x % 8, 0, `${id} ${n.id}.x not snapped to 8`);
        assert.equal(n.y % 8, 0, `${id} ${n.id}.y not snapped to 8`);
      }

      // layout pin override & stableFrom
      const first = g1.nodes[0];
      const gp = layout({ ...m, views: [{ ...m.views[0], layout: { [first.id]: [first.col, first.row + 1] } }] }, 'v');
      assert.equal(gp.byId[first.id].row, first.row + 1, `${id} pin not honored`);

      // edits: add, connect, rename, moveTo, remove (hide & delete)
      const mAdd = apply(m, T.edits.add(m, m.views[0], T.elements.at(-1), 'Added Item', {}));
      assert.equal(mAdd.nodes.length, m.nodes.length + 1, `${id} edits.add failed`);
      const d = diff(m, mAdd);
      assert.ok(layout(d.model, 'v', { stableFrom: d.stableFrom }).nodes.length >= g1.nodes.length);

      const n0 = g1.nodes[0], n1 = g1.nodes[1] || g1.nodes[0];
      const mRen = apply(m, T.edits.rename(m, m.views[0], n0.id, 'Renamed Node'));
      assert.equal(mRen.nodes.find(n => n.id === n0.id).label, 'Renamed Node');
      if (n0.id !== n1.id) {
        const mConn = apply(m, T.edits.connect(m, m.views[0], n0.id, n1.id, {}, T.lines[0]));
        assert.equal(mConn.edges.length, m.edges.length + 1);
        const mExplicit = { ...structuredClone(m), views: [{ ...m.views[0], edges: m.edges.map(e => e.id) }] };
        const mConnExp = apply(mExplicit, T.edits.connect(mExplicit, mExplicit.views[0], n0.id, n1.id, {}, T.lines[0]));
        assert.equal(mConnExp.edges.length, m.edges.length + 1);
        assert.equal(mConnExp.views[0].edges.length, m.edges.length + 1, `${id} edits.connect must append to explicit view.edges`);
        assert.ok(mConnExp.views[0].edges.includes(mConnExp.edges.at(-1).id));
      }
      const mMove = apply(m, T.edits.moveTo(m, m.views[0], n0.id, { by: [1, 0] }));
      assert.deepEqual(mMove.views[0].layout[n0.id], [1, 0]);
      const mHide = apply(m, T.edits.remove(m, m.views[0], [n0.id], false));
      assert.equal(mHide.views[0].nodeIds.includes(n0.id), false);
      const mDel = apply(m, T.edits.remove(m, m.views[0], [n0.id], true));
      assert.equal(mDel.nodes.some(n => n.id === n0.id), false);

      // describe & motion SPI
      assert.ok(describe(m, 'v').includes(m.views[0].title));
      assert.ok(MOTION_ARCHETYPES.includes(T.motion.archetype));
      assert.deepEqual(T.motion.controls || [], [...(CONTROLS_FOR_TYPE[id] || [])], `${id} controls match registry`);

      const svgDom = makeMiniSvg(svgText);
      assert.deepEqual(T.motion.enter(svgDom, g1, { still: true }), [], `${id} still enter must be empty`);
      T.motion.scrub(svgDom, g1, 0);
      T.motion.scrub(svgDom, g1, 0.5);
      T.motion.scrub(svgDom, g1, 1);
      const dirty = svgDom.querySelectorAll('.node,.edge-g,.family').filter(el => {
        const op = el.style.getPropertyValue('opacity');
        return op !== '' && Number(op) < 0.999;
      });
      assert.equal(dirty.length, 0, `${id} scrub(1) left dimmed elements`);
      assert.equal(svgDom.querySelectorAll('.um-wave,.um-trace-hot,.um-attack-edge,.um-playhead-layer').length, 0, `${id} scrub(1) left active overlays`);

      if (typeof T.motion.simulate === 'function') {
        for (const mode of T.motion.controls || ['fault']) {
          T.motion.simulate(svgDom, g1, { mode, active: true });
          T.motion.simulate(svgDom, g1, { mode, active: false });
        }
        T.motion.simulate(svgDom, g1, true);
        T.motion.simulate(svgDom, g1, false);
      }
      T.motion.interact(svgDom, g1, n0.id, true);
      T.motion.interact(svgDom, g1, n0.id, false);

      const stories = autoStoriesFor(mapContext(m), 'v');
      assert.ok(stories.length >= 1 && stories[0].steps.length >= 1, `${id} autoStoriesFor empty`);
      const validIds = new Set([...m.nodes.map(x => x.id), ...m.edges.map(x => x.id)]);
      for (const st of stories[0].steps) {
        assert.equal(st.view, 'v', `${id} story step missing view`);
        assert.ok(typeof st.caption === 'string' && st.caption.length > 0, `${id} story step missing caption`);
        const hi = Array.isArray(st.highlight) ? st.highlight : [];
        assert.ok(st.select != null || hi.length > 0, `${id} story step must have select or highlight`);
        if (st.select != null) assert.ok(validIds.has(st.select), `${id} story step select "${st.select}" not in diagram`);
        for (const refId of hi) assert.ok(validIds.has(refId), `${id} story step highlight "${refId}" not in diagram`);
      }
    }
  }
});

test('M3 authentic domain geometry and validation rules', () => {
  // infra.floorplan door arc & double wall
  const fp = FIXTURES['infra.floorplan']();
  const fpMarkup = mapContext(fp).buildView('v').markup;
  assert.match(fpMarkup, /A32 32 0 0 1/);
  assert.match(fpMarkup, /stroke-dasharray="5 3"/);
  const fpNoCrac = structuredClone(fp);
  fpNoCrac.nodes = fpNoCrac.nodes.filter(n => n.type !== 'dc.CRAC');
  fpNoCrac.views[0].nodeIds = fpNoCrac.views[0].nodeIds.filter(id => id !== 'crac');
  assert.ok(validate(fpNoCrac).some(p => p.rule === 'floorplan-cooling'));

  // devops.traffic-mesh split bar & split-sum rule
  const mesh = FIXTURES['devops.traffic-mesh']();
  const meshMarkup = mapContext(mesh).buildView('v').markup;
  assert.match(meshMarkup, /90%/);
  const badMesh = structuredClone(mesh);
  badMesh.edges[1].props.weight = 60;
  assert.ok(validate(badMesh).some(p => p.rule === 'mesh-split-sum'));

  // dist.consensus log strip, commit bar & single-leader error
  const cons = FIXTURES['dist.consensus']();
  const consMarkup = mapContext(cons).buildView('v').markup;
  assert.match(consMarkup, /dv-consensus-node/);
  const twoLeaders = structuredClone(cons);
  twoLeaders.nodes[3].type = 'cons.Leader';
  assert.ok(validate(twoLeaders).some(p => p.rule === 'consensus-single-leader' && p.level === 'error'));

  // dist.streaming partition offset lane & lag warn
  const str = FIXTURES['dist.streaming']();
  const strMarkup = mapContext(str).buildView('v').markup;
  assert.match(strMarkup, /dv-partition-lane/);
  const highLag = structuredClone(str);
  highLag.nodes[2].props.lag = 250;
  assert.ok(validate(highLag).some(p => p.rule === 'stream-lag-warn'));

  // devops.telemetry inline sparkPath & threshold rule
  const tel = FIXTURES['devops.telemetry']();
  const telMarkup = mapContext(tel).buildView('v').markup;
  assert.match(telMarkup, /dv-telemetry-card/);
  const noThresh = structuredClone(tel);
  noThresh.nodes[2].props = {};
  assert.ok(validate(noThresh).some(p => p.rule === 'tel-slo-threshold'));

  // devops.blast-radius concentric rings & origin rule
  const blast = FIXTURES['devops.blast-radius']();
  const blastMarkup = mapContext(blast).buildView('v').markup;
  assert.match(blastMarkup, /blast-rings/);
  const noOrigin = structuredClone(blast);
  noOrigin.nodes[0].type = 'blast.DirectDep';
  assert.ok(validate(noOrigin).some(p => p.rule === 'blast-origin'));

  // dv-partition-lane without badge still emits 3-tier .n-mask/.n-body/.n-accent
  const laneNoBadge = SHAPE['dv-partition-lane'].draw({ id: 'p-nobadge', label: 'Partition 0', x: 0, y: 0, w: 186, h: 58 });
  assert.match(laneNoBadge, /\bn-mask\b/);
  assert.match(laneNoBadge, /\bn-body\b/);
  assert.match(laneNoBadge, /\bn-accent\b/);
});

test('M3 motion simulation lifecycle: WAAPI cleanup, .um-still guard, independent blast-radius controls, and prototype safety', () => {
  // 1. devops.traffic-mesh WAAPI handle cleanup and still / .um-still guards
  const meshType = diagramOf({ diagram: 'devops.traffic-mesh' });
  const meshModel = FIXTURES['devops.traffic-mesh']();
  const meshGeo = layout(meshModel, 'v');
  const meshSvgMarkup = svgOf(meshGeo, { title: meshModel.views[0].title });
  const meshSvg = makeMiniSvg(meshSvgMarkup);
  let created = 0, cancelled = 0;
  meshSvg.querySelectorAll('.edge').forEach(p => {
    p.animate = () => {
      created++;
      return { pause() {}, play() {}, cancel() { cancelled++; } };
    };
  });

  meshType.motion.simulate(meshSvg, meshGeo, { mode: 'trace', active: true });
  assert.ok(created > 0, 'traffic-mesh trace should start WAAPI animations');
  assert.equal(cancelled, 0);
  meshType.motion.simulate(meshSvg, meshGeo, { mode: 'trace', active: false });
  assert.equal(cancelled, created, 'deactivating traffic-mesh trace must cancel all prior WAAPI animations');

  const prevCreated = created;
  const ctl = meshType.motion.simulate(meshSvg, meshGeo, { mode: 'trace', active: true });
  assert.ok(created > prevCreated);
  ctl.cancel();
  assert.equal(cancelled, created, 'cancel() handle must cancel WAAPI animations');

  const beforeStill = created;
  meshType.motion.simulate(meshSvg, meshGeo, { mode: 'trace', active: true }, { still: true });
  assert.equal(created, beforeStill, 'opts.still must prevent WAAPI animations');

  const stillHost = makeMiniSvg('<div class="um-still"></div>');
  stillHost.appendChild(meshSvg);
  meshType.motion.simulate(meshSvg, meshGeo, { mode: 'trace', active: true });
  assert.equal(created, beforeStill, '.um-still ancestor must prevent WAAPI animations');
  stillHost.removeChild(meshSvg);

  // 2. devops.blast-radius independent trace & fault toggling
  const blastType = diagramOf({ diagram: 'devops.blast-radius' });
  const blastModel = FIXTURES['devops.blast-radius']();
  const blastGeo = layout(blastModel, 'v');
  const blastLayers = blastType.draw(blastGeo);
  const blastSvg = makeMiniSvg(svgOf(blastGeo, { title: blastModel.views[0].title, under: blastLayers.under, over: blastLayers.over }));

  blastType.motion.simulate(blastSvg, blastGeo, { mode: 'trace', active: true });
  blastType.motion.simulate(blastSvg, blastGeo, { mode: 'fault', active: true });
  assert.ok(blastSvg.querySelectorAll('.um-trace-hot').length > 0);
  assert.ok(blastSvg.querySelectorAll('.um-attack-edge').length > 0);
  assert.ok(blastSvg.querySelectorAll('.um-wave').length > 0);

  blastType.motion.simulate(blastSvg, blastGeo, { mode: 'fault', active: false });
  assert.equal(blastSvg.querySelectorAll('.um-attack-edge').length, 0, 'fault off should clear .um-attack-edge');
  assert.ok(blastSvg.querySelectorAll('.um-trace-hot').length > 0, 'fault off must preserve active .um-trace-hot');
  assert.ok(blastSvg.querySelectorAll('.um-wave').length > 0, 'fault off must preserve .um-wave while trace is active');

  blastType.motion.simulate(blastSvg, blastGeo, { mode: 'trace', active: false });
  assert.equal(blastSvg.querySelectorAll('.um-trace-hot').length, 0, 'trace off should clear .um-trace-hot');
  assert.equal(blastSvg.querySelectorAll('.um-wave').length, 0, 'trace off when fault is also off must clear .um-wave');

  // 3. Prototype-key safety across cloudext & devops types
  for (const d of Object.values(EXPECTED_M3).flat()) {
    const pm = {
      schemaVersion: 2,
      nodes: [
        { id: 'toString', type: 'toString', label: 'Proto A' },
        { id: 'constructor', type: 'constructor', label: 'Proto B' },
      ],
      edges: [{ id: 'e1', from: 'toString', to: 'constructor' }],
      views: [{ id: 'v', diagram: d, title: 'Proto Test', nodeIds: ['toString', 'constructor'] }],
    };
    const pg = layout(pm, 'v');
    const pSvg = svgOf(pg, { title: 'Proto Test' });
    assert.ok(pSvg.includes('Proto A') && !pSvg.includes('function toString'), `${d} leaked Object.prototype`);
  }
});

test('M3 all 12 types satisfy audit 30 & audit 35', () => {
  const warn = console.warn;
  console.warn = () => {};
  try {
    for (const d of Object.values(EXPECTED_M3).flat()) {
      for (const type of [undefined, '', 'fooBar']) {
        const has = type === undefined ? {} : { type };
        const m = {
          schemaVersion: 2,
          nodes: [{ id: 'x', label: 'Thing', ...has, members: [{ id: 'mm', label: 'zork', ...has }] }, { id: 'a', label: 'A' }, { id: 'b', label: 'B' }],
          edges: [],
          views: [{ id: 'v', diagram: d, title: 'V', nodeIds: ['x', 'a', 'b'], edges: [{ id: 'e', from: 'a', to: 'b', label: 'qux', ...has }] }],
        };
        const g = layout(m, 'v');
        const n = g.nodes.find(y => y.id === 'x'), e = g.edges.find(y => y.id === 'e');
        assert.ok(n && typeof n.aria === 'string' && n.aria.includes('Thing'), `${d} ${type} node aria`);
        assert.ok(e && typeof e.aria === 'string' && e.aria.includes('qux'), `${d} ${type} edge aria`);
      }

      const relabel = (m, val) => {
        const go = x => { if (x && typeof x === 'object' && x.id != null) { if (val === undefined) delete x.label; else x.label = val; } };
        (m.nodes || []).forEach(n => { go(n); (n.members || []).forEach(go); });
        (m.edges || []).forEach(go);
        return m;
      };
      const said = m => {
        const ctx = mapContext(m);
        return {
          validate: validate(m).map(p => p.message),
          describe: describe(m, 'v'),
          pdf: tablesOf(ctx, ctx.V.v, layout(m, 'v')),
          svg: ctx.buildView('v').markup.replace(/\bg\d+-/g, 'g-'),
        };
      };
      const m0 = FIXTURES[d]();
      const none = said(relabel(structuredClone(m0), undefined));
      const blank = said(relabel(structuredClone(m0), ''));
      assert.deepEqual(blank, none, `${d} audit 35 mismatch`);
      [...blank.svg.matchAll(/aria-label="([^"]*)"/g)].map(x => x[1]).forEach(a => {
        assert.ok(a.trim() && !/ {2}| ,| (of|in|to|from)$/.test(a), `${d} bad aria-label: ${JSON.stringify(a)}`);
      });
    }
  } finally {
    console.warn = warn;
  }
});

test('M3 concatenating core+typed+cloudext+devops parses cleanly with zero symbol collisions', () => {
  const root = new URL('../', import.meta.url);
  const strip = rel => {
    const src = readFileSync(new URL(rel, root), 'utf8').replace(/^import[\s\S]*?from\s+['"][^'"]+['"];\s*$/gm, '');
    const lines = src.trimEnd().split('\n');
    let j = lines.length; if (lines[j - 1].startsWith('export {')) j--;
    return lines.slice(0, j).join('\n');
  };
  const files = [
    'src/core/model.js', 'src/core/registry.js', 'src/core/warn.js', 'src/core/text.js', 'src/core/history.js', 'src/core/apply.js',
    'src/draw/shapes.js', 'src/draw/lines.js', 'src/draw/svg.js',
    'src/layout/tune.js', 'src/layout/layered.js', 'src/layout/audit.js', 'src/layout/lanes.js',
    'src/map/kinds.js', 'src/map/typed.js', 'src/map/cards.js', 'src/map/context.js', 'src/map/api.js',
    'src/typed/layout.js', 'src/typed/draw.js', 'src/typed/edit.js',
    'src/packs/cloudext.js', 'src/packs/devops.js',
  ];
  const tmp = mkdtempSync(join(tmpdir(), 'umlimator-m3-'));
  try {
    const bundle = join(tmp, 'm3-bundle.mjs');
    writeFileSync(bundle, files.map(strip).join('\n') + '\n');
    const res = spawnSync(process.execPath, ['--check', bundle], { encoding: 'utf8' });
    assert.equal(res.status, 0, `concatenated bundle failed --check:\n${res.stderr}`);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
