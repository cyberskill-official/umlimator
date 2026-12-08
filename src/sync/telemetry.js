import { TYPED } from '../core/registry.js';

const TM_OBJ = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const TM_ARR = x => (Array.isArray(x) ? x : []);
const TM_END = x => (typeof x === 'string' || typeof x === 'number' ? String(x) : null);
const TM_ARM_NAME = id => {
  if (typeof id !== 'string' || !id) return null;
  const parts = id.split('/').filter(Boolean);
  return parts.length ? parts[parts.length - 1] : id;
};

function tmPush(out, from, to, count) {
  const f = TM_END(from), t = TM_END(to);
  if ((f == null || f === '') && (t == null || t === '')) return;
  const item = { from: f === '' ? null : f, to: t === '' ? null : t };
  const num = typeof count === 'number' ? count : typeof count === 'string' && count.trim() ? +count : NaN;
  if (Number.isFinite(num)) item.count = num;
  out.push(item);
}

function tmParse(input) {
  if (typeof input !== 'string') return input;
  const s = input.trim();
  if (!s) return [];
  try { return JSON.parse(s); } catch { return []; }
}

function normalizeObserved(observed) {
  const src = tmParse(observed);
  if (!src) return [];
  const out = [];

  if (Array.isArray(src)) {
    const isCai = src.some(x => TM_OBJ(x) && typeof x.assetType === 'string' && typeof x.name === 'string');
    const isAwsCfg = src.some(x => TM_OBJ(x) && (typeof x.resourceType === 'string' || (Array.isArray(x.relationships) && (x.resourceId != null || x.resourceName != null))));
    if (isCai) return tmCai(src);
    if (isAwsCfg) return tmAwsConfig(src);
    for (const o of src) {
      if (!TM_OBJ(o)) continue;
      if ('from' in o || 'to' in o || 'parent' in o || 'child' in o) {
        out.push(o);
      } else if ('source' in o || 'target' in o) {
        tmPush(out, o.source, o.target, o.count ?? o.hits ?? o.requests ?? o.callCount);
      }
    }
    return out;
  }

  if (!TM_OBJ(src)) return [];

  // 1. AWS X-Ray ServiceMap: { Services: [{ ReferenceId, Name, Edges: [{ ReferenceId, SummaryStatistics }] }] }
  if (Array.isArray(src.Services)) {
    const byRef = new Map();
    for (const s of src.Services) if (TM_OBJ(s) && s.ReferenceId != null) byRef.set(s.ReferenceId, s.Name || String(s.ReferenceId));
    for (const s of src.Services) {
      if (!TM_OBJ(s)) continue;
      const from = s.Name || (s.ReferenceId != null ? String(s.ReferenceId) : null);
      for (const e of TM_ARR(s.Edges)) {
        if (!TM_OBJ(e)) continue;
        const to = byRef.get(e.ReferenceId) || (e.ReferenceId != null ? String(e.ReferenceId) : null);
        const st = TM_OBJ(e.SummaryStatistics) ? e.SummaryStatistics : {};
        tmPush(out, from, to, st.TotalCount ?? st.OkCount);
      }
    }
    return out;
  }

  // 2. AWS Config: { configurationItems: [...] } or { results: [...] }
  if (Array.isArray(src.configurationItems) || (Array.isArray(src.results) && src.results.some(r => typeof r === 'string' || (TM_OBJ(r) && (r.resourceId || r.resourceType))))) {
    const items = Array.isArray(src.configurationItems) ? src.configurationItems : src.results.map(r => (typeof r === 'string' ? tmParse(r) : r));
    return tmAwsConfig(items);
  }

  // 3. GCP Cloud Asset Inventory: { assets: [...] }
  if (Array.isArray(src.assets)) return tmCai(src.assets);

  // 4. New Relic NerdGraph: { data: { actor: ... } } or { serviceMap: { nodes, edges } }
  if (TM_OBJ(src.data) && TM_OBJ(src.data.actor)) {
    const actor = src.data.actor;
    const entities = actor.entitySearch?.results?.entities;
    if (Array.isArray(entities)) {
      for (const ent of entities) {
        if (!TM_OBJ(ent)) continue;
        const ename = ent.name || ent.guid;
        for (const rel of TM_ARR(ent.relationships)) {
          if (!TM_OBJ(rel)) continue;
          const s = rel.source?.entity?.name || rel.source?.entityGuid || ename;
          const t = rel.target?.entity?.name || rel.target?.entityGuid;
          tmPush(out, s, t, rel.callCount ?? rel.count);
        }
      }
      return out;
    }
    const nrql = actor.account?.nrql?.results;
    if (Array.isArray(nrql)) {
      for (const row of nrql) {
        if (!TM_OBJ(row)) continue;
        tmPush(out, row.from ?? row.source ?? row.client ?? row.caller ?? row['appName'],
          row.to ?? row.target ?? row.server ?? row.callee ?? row['externalHost'],
          row.count ?? row.calls ?? row['count(*)']);
      }
      return out;
    }
  }
  if (TM_OBJ(src.serviceMap)) return tmGraph(src.serviceMap);

  // 5. Prometheus / Grafana Tempo traces_service_graph_request_total: { status: 'success', data: { resultType, result: [...] } }
  if (TM_OBJ(src.data) && Array.isArray(src.data.result)) {
    for (const r of src.data.result) {
      if (!TM_OBJ(r) || !TM_OBJ(r.metric)) continue;
      const m = r.metric;
      const from = m.client ?? m.source ?? m.caller ?? m.from;
      const to = m.server ?? m.target ?? m.callee ?? m.to;
      let val = null;
      if (Array.isArray(r.value) && r.value.length >= 2) val = Number(r.value[1]);
      else if (Array.isArray(r.values) && r.values.length) {
        const last = r.values[r.values.length - 1];
        if (Array.isArray(last) && last.length >= 2) val = Number(last[1]);
      }
      tmPush(out, from, to, val);
    }
    return out;
  }

  // 6. Grafana Tempo / generic service graph: { nodes, edges }
  if (Array.isArray(src.edges) && (Array.isArray(src.nodes) || src.edges.some(e => TM_OBJ(e) && (e.source != null || e.from != null)))) {
    return tmGraph(src);
  }

  // 7. Datadog APM dependencies: { dependencies: [...] } or { services: { [svc]: { calls: [...] } } } or { [svc]: { calls: [...] } }
  if (Array.isArray(src.dependencies)) {
    for (const d of src.dependencies) {
      if (!TM_OBJ(d)) continue;
      tmPush(out, d.from ?? d.source ?? d.service, d.to ?? d.target ?? d.calls, d.call_count ?? d.hits ?? d.count);
    }
    return out;
  }
  if (TM_OBJ(src.services)) return tmDatadogMap(src.services);

  // 8. Azure Resource Graph: { data: [{ id, name, type, properties }] } or { rows, columns }
  if (Array.isArray(src.rows) && Array.isArray(src.columns)) {
    const cols = src.columns.map(c => (TM_OBJ(c) ? c.name : String(c)));
    const items = src.rows.map(row => {
      const o = {};
      if (Array.isArray(row)) cols.forEach((c, i) => { o[c] = row[i]; });
      return o;
    });
    return tmAzureGraph(items);
  }
  if (Array.isArray(src.data)) {
    const isAzure = src.data.some(x => TM_OBJ(x) && typeof x.id === 'string' && x.id.startsWith('/subscriptions/'));
    if (isAzure) return tmAzureGraph(src.data);
    for (const o of src.data) {
      if (!TM_OBJ(o)) continue;
      if (TM_OBJ(o.attributes)) {
        tmPush(out, o.attributes.from ?? o.attributes.source, o.attributes.to ?? o.attributes.target, o.attributes.count ?? o.attributes.hits);
      } else if ('from' in o || 'to' in o || 'parent' in o || 'child' in o) {
        out.push(o);
      } else {
        tmPush(out, o.source, o.target, o.count ?? o.callCount ?? o.hits);
      }
    }
    return out;
  }

  // Datadog flat service dependency map: { "web-store": { "calls": ["orders-db", "auth"] } }
  const keys = Object.keys(src);
  if (keys.length && keys.every(k => TM_OBJ(src[k]) && Array.isArray(src[k].calls))) {
    return tmDatadogMap(src);
  }

  return out;
}

function tmDatadogMap(map) {
  const out = [];
  for (const [svc, info] of Object.entries(map)) {
    if (!TM_OBJ(info)) continue;
    for (const c of TM_ARR(info.calls)) {
      if (typeof c === 'string') tmPush(out, svc, c);
      else if (TM_OBJ(c)) tmPush(out, svc, c.name ?? c.service ?? c.to ?? c.target, c.count ?? c.hits ?? c.requests);
    }
  }
  return out;
}

function tmGraph(g) {
  const out = [], names = new Map();
  for (const n of TM_ARR(g.nodes)) {
    if (!TM_OBJ(n) || n.id == null) continue;
    names.set(String(n.id), n.title ?? n.name ?? n.label ?? String(n.id));
  }
  for (const e of TM_ARR(g.edges)) {
    if (!TM_OBJ(e)) continue;
    const from = names.get(String(e.source ?? e.from)) ?? (e.source ?? e.from);
    const to = names.get(String(e.target ?? e.to)) ?? (e.target ?? e.to);
    const count = e.count ?? e.hits ?? e.mainStat ?? e.metrics?.requests ?? e.metrics?.calls;
    tmPush(out, from, to, count);
  }
  return out;
}

function tmAwsConfig(items) {
  const out = [], names = new Map();
  for (const it of items) {
    if (!TM_OBJ(it)) continue;
    if (it.resourceId) names.set(it.resourceId, it.resourceName || it.resourceId);
  }
  for (const it of items) {
    if (!TM_OBJ(it)) continue;
    const from = it.resourceName || it.resourceId;
    for (const r of TM_ARR(it.relationships)) {
      if (!TM_OBJ(r)) continue;
      const to = r.resourceName || names.get(r.resourceId) || r.resourceId;
      tmPush(out, from, to);
    }
  }
  return out;
}

function tmCai(assets) {
  const out = [], refKeys = ['network', 'subnetwork', 'serviceAccount', 'target', 'backendService', 'topic', 'instance'];
  for (const a of assets) {
    if (!TM_OBJ(a)) continue;
    const from = TM_ARM_NAME(a.name) || a.name;
    const data = TM_OBJ(a.resource?.data) ? a.resource.data : {};
    for (const k of refKeys) {
      const v = data[k];
      if (typeof v === 'string' && v) tmPush(out, from, TM_ARM_NAME(v));
      else if (Array.isArray(v)) for (const x of v) if (typeof x === 'string') tmPush(out, from, TM_ARM_NAME(x));
    }
    if (Array.isArray(data.networkInterfaces)) {
      for (const nic of data.networkInterfaces) {
        if (!TM_OBJ(nic)) continue;
        if (typeof nic.network === 'string') tmPush(out, from, TM_ARM_NAME(nic.network));
        if (typeof nic.subnetwork === 'string') tmPush(out, from, TM_ARM_NAME(nic.subnetwork));
      }
    }
  }
  return out;
}

function tmAzureGraph(items) {
  const out = [], byId = new Map();
  for (const it of items) {
    if (!TM_OBJ(it) || typeof it.id !== 'string') continue;
    byId.set(it.id.toLowerCase(), it.name || TM_ARM_NAME(it.id));
  }
  const refKeys = ['serverFarmId', 'virtualNetwork', 'subnet', 'storageAccount', 'targetResourceId', 'privateEndpoint'];
  const visitRefs = (val, outRefs) => {
    if (typeof val === 'string' && val.startsWith('/subscriptions/')) outRefs.push(val);
    else if (Array.isArray(val)) for (const x of val) visitRefs(x, outRefs);
    else if (TM_OBJ(val)) {
      if (typeof val.id === 'string' && val.id.startsWith('/subscriptions/')) outRefs.push(val.id);
      for (const k of refKeys) if (val[k] !== undefined) visitRefs(val[k], outRefs);
    }
  };
  for (const it of items) {
    if (!TM_OBJ(it)) continue;
    const from = it.name || TM_ARM_NAME(it.id);
    const refs = [];
    if (TM_OBJ(it.properties)) {
      for (const [k, v] of Object.entries(it.properties)) {
        if (refKeys.includes(k) || k === 'networkProfile' || k === 'ipConfigurations' || k === 'subnet' || k === 'dependsOn') visitRefs(v, refs);
      }
    }
    for (const r of refs) tmPush(out, from, byId.get(r.toLowerCase()) || TM_ARM_NAME(r));
  }
  return out;
}

if (TYPED && typeof TYPED === 'object') TYPED.normalizeObserved = normalizeObserved;

export { normalizeObserved };
