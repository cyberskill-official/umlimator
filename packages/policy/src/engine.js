const DB_REGEX = /\b(db|database|datastore|postgres|postgresql|mysql|mariadb|mongodb|mongo|redis|dynamodb|cockroachdb|snowflake|bigquery|oracle|sqlserver|sqlite|s3|bucket|warehouse)\b/i;
const EXTERNAL_TIER_REGEX = /^(public|internet|external|untrusted)$/i;
const PUBLIC_TIER_REGEX = /^(public|dmz|internet|external|edge|untrusted)$/i;
const RESTRICTED_TIER_REGEX = /^(data|database|restricted|pci|pci-dss|private-data|vault)$/i;

const isObj = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const arr = x => (Array.isArray(x) ? x : []);

function inferContainerZones(model) {
  const nodeZones = new Map();
  const nodeTiers = new Map();
  for (const v of arr(model.views)) {
    if (!isObj(v)) continue;
    for (const c of arr(v.containers)) {
      if (!isObj(c)) continue;
      const cZone = c.zone ?? c.props?.zone ?? null;
      const cTier = c.tier ?? c.props?.tier ?? null;
      const hint = `${c.id || ''} ${c.label || ''}`.toLowerCase();
      const inferredTier = cTier || (PUBLIC_TIER_REGEX.test(hint) ? hint.match(PUBLIC_TIER_REGEX)[1].toLowerCase() : RESTRICTED_TIER_REGEX.test(hint) ? hint.match(RESTRICTED_TIER_REGEX)[1].toLowerCase() : null);
      for (const nid of arr(c.nodeIds)) {
        if (typeof nid !== 'string') continue;
        if (cZone && !nodeZones.has(nid)) nodeZones.set(nid, String(cZone));
        if (inferredTier && !nodeTiers.has(nid)) nodeTiers.set(nid, String(inferredTier));
      }
    }
  }
  return { nodeZones, nodeTiers };
}

function collectNodesAndEdges(model) {
  const m = isObj(model) ? model : {};
  const { nodeZones, nodeTiers } = inferContainerZones(m);
  const rawNodes = new Map();

  for (const n of arr(m.nodes)) {
    if (isObj(n) && typeof n.id === 'string' && n.id) rawNodes.set(n.id, n);
  }
  for (const v of arr(m.views)) {
    if (!isObj(v)) continue;
    for (const n of arr(v.nodes)) {
      if (isObj(n) && typeof n.id === 'string' && n.id && !rawNodes.has(n.id)) rawNodes.set(n.id, n);
    }
  }

  const nodes = [];
  const nodeById = new Map();
  for (const [id, n] of rawNodes.entries()) {
    const props = isObj(n.props) ? n.props : {};
    const ownerRaw = n.owner ?? props.owner ?? null;
    const owner = typeof ownerRaw === 'string' && ownerRaw.trim() ? ownerRaw.trim() : null;
    const rawTier = n.tier ?? props.tier ?? nodeTiers.get(id) ?? null;
    const rawZone = n.zone ?? props.zone ?? nodeZones.get(id) ?? null;
    const classification = n.classification ?? props.classification ?? props.securityClassification ?? null;
    const isDatabase = Boolean(
      n.kind === 'db' ||
      n.kind === 'database' ||
      n.shape === 'cylinder' ||
      DB_REGEX.test(`${n.type || ''} ${n.label || ''} ${props.technology || ''} ${props.role || ''} ${props.service || ''}`)
    );
    const external = Boolean(
      n.external ||
      props.external ||
      n.kind === 'person' ||
      n.kind === 'browser' ||
      n.kind === 'mobile' ||
      n.type === 'c4.Person' ||
      (rawTier && EXTERNAL_TIER_REGEX.test(String(rawTier))) ||
      (rawZone && EXTERNAL_TIER_REGEX.test(String(rawZone)))
    );
    const tier = rawTier
      ? String(rawTier).toLowerCase()
      : external
        ? 'public'
        : isDatabase
          ? 'data'
          : 'app';
    const zone = rawZone ? String(rawZone).toLowerCase() : tier;
    const hasAuth = Boolean(
      n.auth ||
      props.auth ||
      props.authenticated ||
      props.authMethod ||
      props.iam ||
      (isObj(props.security) && (props.security.auth || props.security.authenticated))
    );
    const service = props.service ?? props.cloudService ?? props.technology ?? n.type ?? n.kind ?? null;
    const norm = {
      id,
      label: n.label != null ? String(n.label) : id,
      kind: n.kind ?? null,
      type: n.type ?? null,
      owner,
      tier,
      zone,
      classification: classification ? String(classification).toLowerCase() : (tier === 'pci-dss' || tier === 'pci' ? 'restricted' : 'internal'),
      external,
      isDatabase,
      hasAuth,
      service: service != null ? String(service) : null,
      props
    };
    nodes.push(norm);
    nodeById.set(id, norm);
  }

  const edges = [];
  const rawEdges = [...arr(m.edges)];
  for (const v of arr(m.views)) {
    if (!isObj(v)) continue;
    for (const ve of arr(v.edges)) {
      if (isObj(ve)) rawEdges.push(ve);
    }
  }

  rawEdges.forEach((e, idx) => {
    if (!isObj(e) || typeof e.from !== 'string' || typeof e.to !== 'string') return;
    const props = isObj(e.props) ? e.props : {};
    const fromNode = nodeById.get(e.from);
    const toNode = nodeById.get(e.to);
    const edgeId = typeof e.id === 'string' && e.id ? e.id : `${e.from}->${e.to}#${idx}`;
    const protoText = `${e.label || ''} ${props.protocol || ''} ${props.transport || ''}`;
    const authenticated = Boolean(
      e.authenticated ||
      e.auth ||
      props.authenticated ||
      props.auth ||
      props.mtls ||
      /\b(oauth|oidc|jwt|saml|mtls|api[-_ ]?key|iam|bearer)\b/i.test(protoText)
    );
    const encrypted = Boolean(
      e.encrypted ||
      props.encrypted ||
      props.tls ||
      /\b(https|tls|mtls|ssl|ssh|grpc|wss)\b/i.test(protoText)
    );
    edges.push({
      id: edgeId,
      from: e.from,
      to: e.to,
      kind: e.kind ?? null,
      type: e.type ?? null,
      label: e.label != null ? String(e.label) : null,
      protocol: props.protocol ?? null,
      authenticated,
      encrypted,
      fromTier: fromNode ? fromNode.tier : null,
      toTier: toNode ? toNode.tier : null,
      fromExternal: fromNode ? fromNode.external : false,
      toExternal: toNode ? toNode.external : false,
      toIsDatabase: toNode ? toNode.isDatabase : false,
      toHasAuth: toNode ? toNode.hasAuth : false,
      fromClassification: fromNode ? fromNode.classification : null,
      toClassification: toNode ? toNode.classification : null
    });
  });

  return { nodes, nodeById, edges };
}

function computeTarjanSccs(nodeIds, edges) {
  const adj = new Map(nodeIds.map(id => [id, []]));
  const selfLoops = new Set();
  for (const e of edges) {
    if (e.from === e.to) {
      selfLoops.add(e.from);
      continue;
    }
    if (adj.has(e.from) && adj.has(e.to)) adj.get(e.from).push(e.to);
  }

  let index = 0;
  const indices = new Map();
  const lowlink = new Map();
  const onStack = new Set();
  const stack = [];
  const sccs = [];

  for (const start of nodeIds) {
    if (indices.has(start)) continue;
    const callStack = [{ v: start, i: 0 }];
    indices.set(start, index);
    lowlink.set(start, index);
    index += 1;
    stack.push(start);
    onStack.add(start);

    while (callStack.length) {
      const frame = callStack[callStack.length - 1];
      const neighbors = adj.get(frame.v) || [];
      if (frame.i < neighbors.length) {
        const w = neighbors[frame.i++];
        if (!indices.has(w)) {
          indices.set(w, index);
          lowlink.set(w, index);
          index += 1;
          stack.push(w);
          onStack.add(w);
          callStack.push({ v: w, i: 0 });
        } else if (onStack.has(w)) {
          lowlink.set(frame.v, Math.min(lowlink.get(frame.v), indices.get(w)));
        }
      } else {
        callStack.pop();
        if (callStack.length) {
          const parent = callStack[callStack.length - 1].v;
          lowlink.set(parent, Math.min(lowlink.get(parent), lowlink.get(frame.v)));
        }
        if (lowlink.get(frame.v) === indices.get(frame.v)) {
          const comp = [];
          for (;;) {
            const w = stack.pop();
            onStack.delete(w);
            comp.push(w);
            if (w === frame.v) break;
          }
          if (comp.length > 1 || selfLoops.has(comp[0])) {
            comp.reverse();
            const compSet = new Set(comp);
            const cycleEdges = edges
              .filter(e => compSet.has(e.from) && compSet.has(e.to))
              .map(e => e.id);
            sccs.push({ nodeIds: comp, edgeIds: cycleEdges });
          }
        }
      }
    }
  }
  return sccs;
}

function computeArticulationPoints(nodeIds, edges) {
  const adj = new Map(nodeIds.map(id => [id, new Set()]));
  for (const e of edges) {
    if (e.from === e.to) continue;
    if (adj.has(e.from) && adj.has(e.to)) {
      adj.get(e.from).add(e.to);
      adj.get(e.to).add(e.from);
    }
  }
  const visited = new Set();
  const disc = new Map();
  const low = new Map();
  const parent = new Map();
  const ap = new Set();
  let time = 0;

  for (const root of nodeIds) {
    if (visited.has(root)) continue;
    const callStack = [{ u: root, neighbors: [...adj.get(root)], i: 0, rootChildren: 0 }];
    visited.add(root);
    disc.set(root, time);
    low.set(root, time);
    time += 1;

    while (callStack.length) {
      const frame = callStack[callStack.length - 1];
      const u = frame.u;
      if (frame.i < frame.neighbors.length) {
        const v = frame.neighbors[frame.i++];
        if (!visited.has(v)) {
          parent.set(v, u);
          if (u === root) frame.rootChildren += 1;
          visited.add(v);
          disc.set(v, time);
          low.set(v, time);
          time += 1;
          callStack.push({ u: v, neighbors: [...adj.get(v)], i: 0, rootChildren: 0 });
        } else if (v !== parent.get(u)) {
          low.set(u, Math.min(low.get(u), disc.get(v)));
        }
      } else {
        callStack.pop();
        if (u === root && frame.rootChildren > 1) ap.add(u);
        if (callStack.length) {
          const p = callStack[callStack.length - 1].u;
          low.set(p, Math.min(low.get(p), low.get(u)));
          if (p !== root && low.get(u) >= disc.get(p)) ap.add(p);
        }
      }
    }
  }
  return [...ap];
}

function computeBlastRadius(nodeIds, edges) {
  const fwd = new Map(nodeIds.map(id => [id, []]));
  const rev = new Map(nodeIds.map(id => [id, []]));
  for (const e of edges) {
    if (e.from === e.to) continue;
    if (fwd.has(e.from) && fwd.has(e.to)) {
      fwd.get(e.from).push(e.to);
      rev.get(e.to).push(e.from);
    }
  }

  const bfs = (start, graph) => {
    const seen = new Set([start]);
    const queue = [start];
    for (let qi = 0; qi < queue.length; qi++) {
      for (const next of graph.get(queue[qi]) || []) {
        if (!seen.has(next)) {
          seen.add(next);
          queue.push(next);
        }
      }
    }
    seen.delete(start);
    return [...seen];
  };

  const out = {};
  const denom = Math.max(1, nodeIds.length - 1);
  for (const id of nodeIds) {
    const downstreamIds = bfs(id, fwd);
    const upstreamIds = bfs(id, rev);
    // Downstream + upstream impact: in architecture graphs, if a node fails,
    // upstream callers that depend on it AND downstream dependencies can be impacted.
    const combined = new Set([...downstreamIds, ...upstreamIds]);
    out[id] = {
      downstreamCount: downstreamIds.length,
      downstreamIds,
      upstreamCount: upstreamIds.length,
      upstreamIds,
      impactCount: combined.size,
      ratio: Number((downstreamIds.length / denom).toFixed(4))
    };
  }
  return out;
}

export function extractPolicyFacts(model, options = {}) {
  const { nodes, edges } = collectNodesAndEdges(model);
  const nodeIds = nodes.map(n => n.id);
  const cycles = computeTarjanSccs(nodeIds, edges);
  const spofs = computeArticulationPoints(nodeIds, edges);
  const blastRadius = computeBlastRadius(nodeIds, edges);

  const views = arr(model?.views)
    .filter(isObj)
    .map(v => ({
      id: String(v.id || ''),
      title: v.title != null ? String(v.title) : null,
      diagram: v.diagram ?? 'map',
      nodeIds: arr(v.nodeIds).filter(id => typeof id === 'string'),
      containers: arr(v.containers)
        .filter(isObj)
        .map(c => ({
          id: String(c.id || ''),
          label: c.label != null ? String(c.label) : null,
          nodeIds: arr(c.nodeIds).filter(id => typeof id === 'string')
        }))
    }));

  const zones = [...new Set(nodes.map(n => n.zone).filter(Boolean))].sort();
  const tiers = [...new Set(nodes.map(n => n.tier).filter(Boolean))].sort();
  const securityClassifications = [...new Set(nodes.map(n => n.classification).filter(Boolean))].sort();

  const config = {
    maxBlastRadius: options.maxBlastRadius ?? model?.policy?.maxBlastRadius ?? 10,
    approvedServices: Array.isArray(options.approvedServices)
      ? [...options.approvedServices]
      : Array.isArray(model?.policy?.approvedServices)
        ? [...model.policy.approvedServices]
        : []
  };

  return {
    schemaVersion: model?.schemaVersion ?? 1,
    title: model?.title ?? null,
    nodes,
    edges,
    views,
    zones,
    tiers,
    securityClassifications,
    metrics: {
      nodeCount: nodes.length,
      edgeCount: edges.length,
      viewCount: views.length,
      cycles,
      spofs,
      blastRadius
    },
    config
  };
}

export const BUILTIN_RULE_IDS = Object.freeze([
  'no-circular-dependencies',
  'no-public-db-access',
  'require-auth-on-external',
  'max-blast-radius',
  'owner-required',
  'tier-isolation',
  'approved-services-only'
]);

const DEFAULT_FORBIDDEN_TIERS = [
  ['public', 'data'],
  ['public', 'restricted'],
  ['public', 'pci'],
  ['public', 'pci-dss'],
  ['dmz', 'data'],
  ['dmz', 'restricted'],
  ['dmz', 'pci'],
  ['dmz', 'pci-dss'],
  ['external', 'data'],
  ['external', 'restricted'],
  ['external', 'pci'],
  ['external', 'pci-dss']
];

export function evaluatePolicy(model, config = {}) {
  const facts = extractPolicyFacts(model, config);
  const rulesCfg = isObj(config.rules) ? config.rules : {};
  const ruleEnabled = id => rulesCfg[id]?.enabled !== false;
  const severityOf = (id, fallback) => rulesCfg[id]?.severity || fallback;

  const violations = [];
  const evaluatedRules = [];

  if (ruleEnabled('no-circular-dependencies')) {
    evaluatedRules.push('no-circular-dependencies');
    const sev = severityOf('no-circular-dependencies', 'error');
    for (const cycle of facts.metrics.cycles) {
      violations.push({
        rule: 'no-circular-dependencies',
        severity: sev,
        message: `Circular dependency detected across nodes: ${cycle.nodeIds.join(' -> ')}`,
        targets: [
          ...cycle.nodeIds.map(id => ({ type: 'node', id })),
          ...(cycle.edgeIds.length ? [{ type: 'edge', ids: cycle.edgeIds }] : [])
        ]
      });
    }
  }

  if (ruleEnabled('no-public-db-access')) {
    evaluatedRules.push('no-public-db-access');
    const sev = severityOf('no-public-db-access', 'error');
    for (const e of facts.edges) {
      if ((e.fromExternal || e.fromTier === 'public' || e.fromTier === 'dmz') && e.toIsDatabase) {
        violations.push({
          rule: 'no-public-db-access',
          severity: sev,
          message: `Public/external node "${e.from}" directly accesses database "${e.to}"`,
          targets: [
            { type: 'node', id: e.from },
            { type: 'node', id: e.to },
            { type: 'edge', ids: [e.id] }
          ]
        });
      }
    }
  }

  if (ruleEnabled('require-auth-on-external')) {
    evaluatedRules.push('require-auth-on-external');
    const sev = severityOf('require-auth-on-external', 'error');
    for (const e of facts.edges) {
      if (e.fromExternal && !e.toExternal && !e.authenticated && !e.toHasAuth) {
        violations.push({
          rule: 'require-auth-on-external',
          severity: sev,
          message: `External edge "${e.from}" -> "${e.to}" lacks authentication controls`,
          targets: [
            { type: 'node', id: e.to },
            { type: 'edge', ids: [e.id] }
          ]
        });
      }
    }
  }

  if (ruleEnabled('max-blast-radius')) {
    evaluatedRules.push('max-blast-radius');
    const sev = severityOf('max-blast-radius', 'warning');
    const maxCount = rulesCfg['max-blast-radius']?.maxCount ?? config.maxBlastRadius ?? facts.config.maxBlastRadius ?? 10;
    const maxRatio = rulesCfg['max-blast-radius']?.maxRatio ?? config.maxBlastRatio ?? 1.0;
    const mode = rulesCfg['max-blast-radius']?.mode ?? config.blastRadiusMode ?? 'downstream';
    for (const n of facts.nodes) {
      const br = facts.metrics.blastRadius[n.id];
      if (!br) continue;
      const count = mode === 'upstream' ? br.upstreamCount : mode === 'impact' ? br.impactCount : br.downstreamCount;
      if (count > maxCount || (facts.metrics.nodeCount >= 5 && br.ratio > maxRatio)) {
        violations.push({
          rule: 'max-blast-radius',
          severity: sev,
          message: `Node "${n.id}" ${mode} blast radius (${count}, ratio=${br.ratio}) exceeds limit (maxCount=${maxCount}, maxRatio=${maxRatio})`,
          targets: [{ type: 'node', id: n.id }]
        });
      }
    }
  }

  if (ruleEnabled('owner-required')) {
    evaluatedRules.push('owner-required');
    const sev = severityOf('owner-required', 'warning');
    const includeExternal = Boolean(rulesCfg['owner-required']?.includeExternal);
    for (const n of facts.nodes) {
      if (!includeExternal && n.external) continue;
      if (!n.owner) {
        violations.push({
          rule: 'owner-required',
          severity: sev,
          message: `Node "${n.id}" is missing an owner assignment`,
          targets: [{ type: 'node', id: n.id }]
        });
      }
    }
  }

  if (ruleEnabled('tier-isolation')) {
    evaluatedRules.push('tier-isolation');
    const sev = severityOf('tier-isolation', 'error');
    const customForbidden = arr(rulesCfg['tier-isolation']?.forbiddenTransitions ?? config.forbiddenTransitions);
    const pairs = new Set(
      [...DEFAULT_FORBIDDEN_TIERS, ...customForbidden]
        .filter(p => Array.isArray(p) && p.length >= 2)
        .map(([a, b]) => `${String(a).toLowerCase()}->${String(b).toLowerCase()}`)
    );
    for (const e of facts.edges) {
      if (!e.fromTier || !e.toTier) continue;
      if (pairs.has(`${e.fromTier}->${e.toTier}`)) {
        violations.push({
          rule: 'tier-isolation',
          severity: sev,
          message: `Tier isolation violated: "${e.from}" (tier=${e.fromTier}) connects directly to "${e.to}" (tier=${e.toTier})`,
          targets: [
            { type: 'node', id: e.from },
            { type: 'node', id: e.to },
            { type: 'edge', ids: [e.id] }
          ]
        });
      }
    }
  }

  if (ruleEnabled('approved-services-only')) {
    evaluatedRules.push('approved-services-only');
    const sev = severityOf('approved-services-only', 'error');
    const allowlist = rulesCfg['approved-services-only']?.approvedServices ?? config.approvedServices ?? facts.config.approvedServices;
    const denylist = new Set(arr(rulesCfg['approved-services-only']?.deniedServices ?? config.deniedServices).map(s => String(s).toLowerCase()));
    const allowed = Array.isArray(allowlist) && allowlist.length > 0 ? new Set(allowlist.map(s => String(s).toLowerCase())) : null;
    const includeExternal = Boolean(rulesCfg['approved-services-only']?.includeExternal);

    for (const n of facts.nodes) {
      if (!includeExternal && n.external) continue;
      if (!n.service) continue;
      const svcLow = n.service.toLowerCase();
      if (denylist.has(svcLow) || (allowed && !allowed.has(svcLow))) {
        violations.push({
          rule: 'approved-services-only',
          severity: sev,
          message: `Node "${n.id}" uses unapproved service/technology "${n.service}"`,
          targets: [{ type: 'node', id: n.id }]
        });
      }
    }
  }

  // Custom JS/TS fitness functions
  for (const cr of arr(config.customRules)) {
    if (!cr || typeof cr.evaluate !== 'function' || typeof cr.id !== 'string') continue;
    evaluatedRules.push(cr.id);
    const rawHits = arr(cr.evaluate(facts, model));
    for (const h of rawHits) {
      if (!h) continue;
      violations.push({
        rule: h.rule || cr.id,
        severity: h.severity || cr.severity || 'error',
        message: String(h.message || `Custom fitness rule "${cr.id}" failed`),
        targets: arr(h.targets)
      });
    }
  }

  const errors = violations.filter(v => v.severity === 'error').length;
  const warnings = violations.filter(v => v.severity === 'warning').length;
  const info = violations.filter(v => v.severity === 'info').length;
  const passed = config.strict ? errors === 0 && warnings === 0 : errors === 0;

  return {
    passed,
    engine: 'builtin-js',
    summary: {
      total: violations.length,
      errors,
      warnings,
      info,
      evaluatedRules
    },
    violations,
    facts
  };
}
