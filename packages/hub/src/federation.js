/**
 * @fileoverview Federated Multi-Repo Architecture Atlas & Cross-Repo Blast Radius Engine.
 * Zero external dependencies — operates purely on Umlimator v1/v2/v3 model JSON documents.
 */

const DEFAULT_ORG = 'default';

/**
 * Parse a service or umlimator URN into normalized components.
 * Supports:
 *   - urn:service:<org>/<repo>/<id>
 *   - urn:service:<repo>/<id>
 *   - urn:service:<repo>:<id>
 *   - urn:umlimator:<org>/<repo>:<id>
 *   - urn:umlimator:<repo>:<id>
 *
 * @param {string} raw
 * @returns {{ valid: boolean, scheme?: string, org?: string, repo?: string, id?: string, raw: string }}
 */
export function parseUrn(raw) {
  if (typeof raw !== 'string' || !raw.startsWith('urn:')) {
    return { valid: false, raw: String(raw ?? '') };
  }
  const parts = raw.split(':');
  if (parts.length < 3) {
    return { valid: false, raw };
  }
  const scheme = parts[1];
  if (scheme !== 'service' && scheme !== 'umlimator') {
    return { valid: false, raw };
  }
  const rest = parts.slice(2);
  if (scheme === 'service') {
    if (rest.length === 1) {
      const segs = rest[0].split('/').filter(Boolean);
      if (segs.length === 3) {
        return { valid: true, scheme, org: segs[0], repo: segs[1], id: segs[2], raw };
      }
      if (segs.length === 2) {
        return { valid: true, scheme, org: DEFAULT_ORG, repo: segs[0], id: segs[1], raw };
      }
      return { valid: false, raw };
    }
    if (rest.length === 2) {
      const first = rest[0].split('/').filter(Boolean);
      if (first.length === 2) {
        return { valid: true, scheme, org: first[0], repo: first[1], id: rest[1], raw };
      }
      return { valid: true, scheme, org: DEFAULT_ORG, repo: rest[0], id: rest[1], raw };
    }
    if (rest.length >= 3) {
      return { valid: true, scheme, org: rest[0], repo: rest[1], id: rest.slice(2).join(':'), raw };
    }
  }
  // urn:umlimator:<repo>:<id> or urn:umlimator:<org>/<repo>:<id>
  if (rest.length === 2) {
    const first = rest[0].split('/').filter(Boolean);
    if (first.length === 2) {
      return { valid: true, scheme, org: first[0], repo: first[1], id: rest[1], raw };
    }
    return { valid: true, scheme, org: DEFAULT_ORG, repo: rest[0], id: rest[1], raw };
  }
  if (rest.length >= 3) {
    return { valid: true, scheme, org: rest[0], repo: rest[1], id: rest.slice(2).join(':'), raw };
  }
  return { valid: false, raw };
}

/**
 * Construct a canonical URN for a federated service/component node.
 * @param {{ scheme?: 'service'|'umlimator', org?: string, repo: string, id: string }} opts
 * @returns {string}
 */
export function buildUrn({ scheme = 'service', org = DEFAULT_ORG, repo, id }) {
  if (!repo || !id) {
    throw new Error('buildUrn requires repo and id');
  }
  if (scheme === 'umlimator') {
    return org && org !== DEFAULT_ORG
      ? `urn:umlimator:${org}/${repo}:${id}`
      : `urn:umlimator:${repo}:${id}`;
  }
  return `urn:service:${org || DEFAULT_ORG}/${repo}/${id}`;
}

function canonicalNodeKey(org, repo, id) {
  return `${org || DEFAULT_ORG}/${repo}#${id}`;
}

function normalizeNodes(model) {
  if (!model || typeof model !== 'object') return [];
  if (Array.isArray(model.nodes)) return model.nodes;
  if (model.nodes && typeof model.nodes === 'object') {
    return Object.entries(model.nodes).map(([id, val]) => ({ id, ...(val && typeof val === 'object' ? val : { label: String(val) }) }));
  }
  return [];
}

/** The fields of an ingest entry that decide where it lands and who may write it (shared by ingestModel and planIngest). */
function ingestBase(entry) {
  if (!entry || typeof entry !== 'object') {
    throw new Error('ingestModel requires an entry object');
  }
  const model = entry.model || entry;
  const meta = (model && model.meta) || {};
  const org = String(entry.org || meta.org || DEFAULT_ORG);
  const repo = String(entry.repo || meta.repo || model.title || '');
  if (!repo) {
    throw new Error('ingestModel requires repo name');
  }
  return {
    model,
    meta,
    org,
    repo,
    repoKey: `${org}/${repo}`,
    domain: entry.domain || meta.domain || 'platform',
    classification: entry.classification || meta.classification || 'internal'
  };
}

function nodeProps(node) {
  return (node.props && typeof node.props === 'object') ? node.props : {};
}

function nodeDomain(node, repoDomain) {
  return node.domain || nodeProps(node).domain || repoDomain;
}

function nodeClassification(node, repoClassification) {
  return node.classification || nodeProps(node).classification || repoClassification;
}

function normalizeEdges(model) {
  if (!model || typeof model !== 'object') return [];
  if (Array.isArray(model.edges)) return model.edges;
  return [];
}

/**
 * Federated Multi-Repo Architecture Atlas.
 * Aggregates 100+ repository model.json documents into a single Enterprise Architecture Graph,
 * resolves cross-repo URNs, calculates cross-repo blast radius, and provides searchable service catalog queries.
 */
export class FederatedAtlas {
  constructor() {
    /** @type {Map<string, object>} key: `${org}/${repo}` */
    this.repos = new Map();
    /** @type {Map<string, object>} key: canonicalNodeKey */
    this.nodes = new Map();
    /** @type {Map<string, string>} urn/alias -> canonicalNodeKey */
    this.urnIndex = new Map();
    /** @type {Array<object>} */
    this.rawEdges = [];
    /** @type {Array<object>} */
    this.resolvedEdges = [];
    /** @type {Array<object>} */
    this.unresolvedRefs = [];
    /** @type {Map<string, Set<string>>} canonicalKey -> Set<canonicalKey> (outgoing: from -> to) */
    this.outgoing = new Map();
    /** @type {Map<string, Set<string>>} canonicalKey -> Set<canonicalKey> (incoming: to <- from) */
    this.incoming = new Map();
    /** @type {Map<string, Array<object>>} */
    this.edgeLookup = new Map();
    this._dirty = false;
  }

  /**
   * What ingestModel(entry) would write, for an authorization check before it runs:
   * the repo key it replaces and every domain and classification its records would carry
   * (the repo's own, from the entry or model.meta, plus every per-node override).
   * Uses the same derivation as ingestModel, so the two cannot drift apart.
   * @param {object} entry
   * @returns {{ org: string, repo: string, repoKey: string, domains: string[], classifications: string[] }}
   */
  planIngest(entry) {
    const base = ingestBase(entry);
    const domains = new Set([base.domain]);
    const classifications = new Set([base.classification]);
    for (const node of normalizeNodes(base.model)) {
      if (!node || !node.id) continue;
      domains.add(nodeDomain(node, base.domain));
      classifications.add(nodeClassification(node, base.classification));
    }
    return { org: base.org, repo: base.repo, repoKey: base.repoKey, domains: [...domains].sort(), classifications: [...classifications].sort() };
  }

  /**
   * The domains and classifications an ingested repo holds today (its own and its nodes'),
   * or null when the repo is not in the atlas.
   * @param {string} repoKey `${org}/${repo}`
   */
  storedRepoScope(repoKey) {
    const info = this.repos.get(repoKey);
    if (!info) return null;
    const domains = new Set([info.domain]);
    const classifications = new Set([info.classification]);
    for (const key of info.nodeKeys) {
      const node = this.nodes.get(key);
      if (node) {
        domains.add(node.domain);
        classifications.add(node.classification);
      }
    }
    return { domains: [...domains].sort(), classifications: [...classifications].sort() };
  }

  /**
   * Ingest or replace a single repository's model.json into the federated atlas.
   * @param {object} entry
   */
  ingestModel(entry) {
    const { model, meta, org, repo, repoKey, domain, classification } = ingestBase(entry);
    const businessUnit = entry.businessUnit || meta.businessUnit || 'core';
    const owner = entry.owner || meta.owner || 'unassigned';
    const tier = entry.tier || meta.tier || 'tier-2';
    const branch = entry.branch || meta.branch || 'main';
    const commitSha = entry.commitSha || meta.commitSha || null;

    // Remove previous nodes/edges for this repo if re-ingesting
    if (this.repos.has(repoKey)) {
      this.removeRepo(org, repo);
    }

    const rawNodes = normalizeNodes(model);
    const rawEdges = normalizeEdges(model);
    const repoNodeKeys = [];

    for (const node of rawNodes) {
      if (!node || !node.id) continue;
      const key = canonicalNodeKey(org, repo, node.id);
      const props = (node.props && typeof node.props === 'object') ? node.props : {};
      const primaryUrn = node.urn || props.urn || buildUrn({ scheme: 'service', org, repo, id: node.id });
      const altUrn = buildUrn({ scheme: 'umlimator', org, repo, id: node.id });
      const shortServiceUrn = `urn:service:${repo}/${node.id}`;
      const shortUmlimatorUrn = `urn:umlimator:${repo}:${node.id}`;

      const record = {
        key,
        id: node.id,
        org,
        repo,
        repoKey,
        businessUnit: node.businessUnit || props.businessUnit || businessUnit,
        domain: nodeDomain(node, domain),
        owner: node.owner || props.owner || owner,
        tier: node.tier || props.tier || tier,
        classification: nodeClassification(node, classification),
        type: node.type || 'service',
        label: node.label || node.name || node.id,
        description: props.description || node.description || '',
        technology: props.technology || node.technology || '',
        urn: primaryUrn,
        aliases: [primaryUrn, altUrn, shortServiceUrn, shortUmlimatorUrn],
        external: Boolean(props.external),
        props: { ...props },
        rawNode: node
      };

      this.nodes.set(key, record);
      repoNodeKeys.push(key);

      for (const alias of record.aliases) {
        if (alias) this.urnIndex.set(alias, key);
      }
      if (Array.isArray(props.urnAliases)) {
        for (const a of props.urnAliases) {
          if (typeof a === 'string') this.urnIndex.set(a, key);
        }
      }
    }

    for (const edge of rawEdges) {
      if (!edge) continue;
      const props = (edge.props && typeof edge.props === 'object') ? edge.props : {};
      const fromRef = edge.sourceUrn || props.sourceUrn || edge.from;
      const toRef = edge.targetUrn || props.targetUrn || edge.to;
      if (!fromRef || !toRef) continue;
      this.rawEdges.push({
        id: edge.id || `${repoKey}:${fromRef}->${toRef}`,
        org,
        repo,
        repoKey,
        fromRef,
        toRef,
        type: edge.type || 'dependency',
        label: edge.label || '',
        technology: props.technology || '',
        props: { ...props }
      });
    }

    // Also inspect node-level cross-repo references (refersTo, dependsOn, externalRef)
    for (const node of rawNodes) {
      if (!node || !node.id) continue;
      const props = (node.props && typeof node.props === 'object') ? node.props : {};
      const refs = [];
      if (typeof node.refersTo === 'string' && node.refersTo.startsWith('urn:')) refs.push(node.refersTo);
      if (typeof props.externalRef === 'string' && props.externalRef.startsWith('urn:')) refs.push(props.externalRef);
      if (typeof props.serviceUrn === 'string' && props.serviceUrn.startsWith('urn:')) refs.push(props.serviceUrn);
      if (Array.isArray(props.dependsOn)) {
        for (const dep of props.dependsOn) {
          if (typeof dep === 'string') refs.push(dep);
        }
      }
      for (const ref of refs) {
        this.rawEdges.push({
          id: `${repoKey}:${node.id}->${ref}`,
          org,
          repo,
          repoKey,
          fromRef: node.id,
          toRef: ref,
          type: 'cross-repo-ref',
          label: 'depends on',
          technology: '',
          props: { inferred: true }
        });
      }
    }

    this.repos.set(repoKey, {
      org,
      repo,
      repoKey,
      businessUnit,
      domain,
      owner,
      tier,
      classification,
      branch,
      commitSha,
      nodeCount: repoNodeKeys.length,
      edgeCount: rawEdges.length,
      schemaVersion: model.schemaVersion || 1,
      nodeKeys: repoNodeKeys,
      ingestedAt: new Date().toISOString()
    });

    this._dirty = true;
    return this.repos.get(repoKey);
  }

  /**
   * Ingest multiple repository models at once and resolve the unified graph.
   * @param {Array<object>} entries
   */
  ingestBatch(entries) {
    const results = [];
    for (const entry of entries) {
      results.push(this.ingestModel(entry));
    }
    this.resolve();
    return results;
  }

  /**
   * Remove a repository from the atlas.
   * @param {string} org
   * @param {string} repo
   */
  removeRepo(org, repo) {
    const repoKey = `${org || DEFAULT_ORG}/${repo}`;
    const info = this.repos.get(repoKey);
    if (!info) return false;
    for (const key of info.nodeKeys) {
      const node = this.nodes.get(key);
      if (node) {
        for (const alias of node.aliases) {
          if (this.urnIndex.get(alias) === key) this.urnIndex.delete(alias);
        }
      }
      this.nodes.delete(key);
    }
    this.rawEdges = this.rawEdges.filter(e => e.repoKey !== repoKey);
    this.repos.delete(repoKey);
    this._dirty = true;
    return true;
  }

  /**
   * Resolve a node reference (local ID, canonical key, or URN) within an optional repo context.
   * @param {string} ref
   * @param {string} [org]
   * @param {string} [repo]
   * @returns {string|null} canonicalNodeKey or null
   */
  resolveRef(ref, org = DEFAULT_ORG, repo = '') {
    if (!ref || typeof ref !== 'string') return null;
    if (this.nodes.has(ref)) return ref;
    if (ref.startsWith('urn:')) {
      if (this.urnIndex.has(ref)) return this.urnIndex.get(ref);
      const parsed = parseUrn(ref);
      if (parsed.valid) {
        const candidate = canonicalNodeKey(parsed.org, parsed.repo, parsed.id);
        if (this.nodes.has(candidate)) return candidate;
        // Fallback: search matching repo+id if org differs from DEFAULT_ORG
        for (const [k, node] of this.nodes) {
          if (node.repo === parsed.repo && node.id === parsed.id && (parsed.org === DEFAULT_ORG || node.org === parsed.org)) {
            return k;
          }
        }
      }
      return null;
    }
    if (repo) {
      const localKey = canonicalNodeKey(org, repo, ref);
      if (this.nodes.has(localKey)) return localKey;
    }
    return null;
  }

  /**
   * Resolve all cross-repo edges and rebuild adjacency indices.
   */
  resolve() {
    this.resolvedEdges = [];
    this.unresolvedRefs = [];
    this.outgoing.clear();
    this.incoming.clear();
    this.edgeLookup.clear();

    const seenEdge = new Set();
    for (const edge of this.rawEdges) {
      const fromKey = this.resolveRef(edge.fromRef, edge.org, edge.repo);
      const toKey = this.resolveRef(edge.toRef, edge.org, edge.repo);
      if (!fromKey || !toKey) {
        this.unresolvedRefs.push({
          repoKey: edge.repoKey,
          edgeId: edge.id,
          fromRef: edge.fromRef,
          toRef: edge.toRef,
          missing: !fromKey && !toKey ? 'both' : !fromKey ? 'from' : 'to'
        });
        continue;
      }
      const fromNode = this.nodes.get(fromKey);
      const toNode = this.nodes.get(toKey);
      const dedupKey = `${fromKey}->${toKey}:${edge.type}`;
      if (seenEdge.has(dedupKey)) continue;
      seenEdge.add(dedupKey);

      const resolved = {
        id: edge.id,
        from: fromKey,
        to: toKey,
        fromRepo: fromNode.repoKey,
        toRepo: toNode.repoKey,
        crossRepo: fromNode.repoKey !== toNode.repoKey,
        crossBusinessUnit: fromNode.businessUnit !== toNode.businessUnit,
        type: edge.type,
        label: edge.label,
        technology: edge.technology
      };
      this.resolvedEdges.push(resolved);

      if (!this.outgoing.has(fromKey)) this.outgoing.set(fromKey, new Set());
      this.outgoing.get(fromKey).add(toKey);

      if (!this.incoming.has(toKey)) this.incoming.set(toKey, new Set());
      this.incoming.get(toKey).add(fromKey);

      const pairKey = `${fromKey}|${toKey}`;
      if (!this.edgeLookup.has(pairKey)) this.edgeLookup.set(pairKey, []);
      this.edgeLookup.get(pairKey).push(resolved);
    }
    this._dirty = false;
    return {
      nodes: this.nodes.size,
      edges: this.resolvedEdges.length,
      crossRepoEdges: this.resolvedEdges.filter(e => e.crossRepo).length,
      unresolvedRefs: this.unresolvedRefs.length
    };
  }

  _ensureResolved() {
    if (this._dirty) this.resolve();
  }

  /**
   * Return the unified Enterprise Architecture Graph.
   */
  /**
   * @param {{ visible?: (record: { domain: string, classification: string }) => boolean }} [options]
   *   visible: keep only the nodes and repos it accepts, and the edges and unresolved refs among them.
   */
  getEnterpriseGraph(options = {}) {
    this._ensureResolved();
    const visible = typeof options.visible === 'function' ? options.visible : null;
    const nodes = [...this.nodes.values()].filter(n => !visible || visible(n));
    const nodeKeys = new Set(nodes.map(n => n.key));
    const repos = [...this.repos.values()].filter(r => !visible || visible(r));
    const repoKeys = new Set(repos.map(r => r.repoKey));
    const edges = visible ? this.resolvedEdges.filter(e => nodeKeys.has(e.from) && nodeKeys.has(e.to)) : this.resolvedEdges;
    const unresolvedRefs = visible ? this.unresolvedRefs.filter(u => repoKeys.has(u.repoKey)) : this.unresolvedRefs;
    const crossRepoEdges = edges.filter(e => e.crossRepo);
    const businessUnits = new Set(nodes.map(n => n.businessUnit));
    const domains = new Set(nodes.map(n => n.domain));
    return {
      nodes,
      edges,
      repos,
      unresolvedRefs,
      stats: {
        repoCount: repos.length,
        nodeCount: nodes.length,
        edgeCount: edges.length,
        crossRepoEdgeCount: crossRepoEdges.length,
        unresolvedRefCount: unresolvedRefs.length,
        businessUnitCount: businessUnits.size,
        domainCount: domains.size
      }
    };
  }

  /**
   * Compute Cross-Repo Blast Radius for a given service/node or URN.
   * By default traverses `dependents` (incoming edges: services that depend on `target`),
   * and also supports `dependencies` (outgoing edges) or `both`.
   *
   * @param {string|{ org?: string, repo: string, nodeId: string }} target
   * @param {{ direction?: 'dependents'|'dependencies'|'both'|'upstream'|'downstream', maxDepth?: number,
   *   visible?: (node: object) => boolean }} [options]
   *   visible: the traversal still walks every node (the impact is real), but only nodes it accepts
   *   are reported, and hidden hops in a path read as "[redacted]". A hidden target reads as not found.
   */
  computeBlastRadius(target, options = {}) {
    const visible = typeof options.visible === 'function' ? options.visible : () => true;
    this._ensureResolved();
    let targetKey = null;
    if (typeof target === 'string') {
      targetKey = this.resolveRef(target);
    } else if (target && typeof target === 'object') {
      targetKey = this.resolveRef(target.nodeId || target.id, target.org || DEFAULT_ORG, target.repo || '');
    }
    if (!targetKey || !this.nodes.has(targetKey) || !visible(this.nodes.get(targetKey))) {
      throw new Error(`Target service not found in federated atlas: ${typeof target === 'string' ? target : JSON.stringify(target)}`);
    }

    const rawDir = options.direction || 'dependents';
    const direction = rawDir === 'upstream' ? 'dependents' : rawDir === 'downstream' ? 'dependencies' : rawDir;
    const maxDepth = Number.isInteger(options.maxDepth) && options.maxDepth > 0 ? options.maxDepth : 25;

    const rootNode = this.nodes.get(targetKey);
    const visited = new Map([[targetKey, { depth: 0, path: [targetKey] }]]);
    const queue = [targetKey];
    let idx = 0;

    while (idx < queue.length) {
      const current = queue[idx++];
      const currentInfo = visited.get(current);
      if (currentInfo.depth >= maxDepth) continue;

      const neighbors = new Set();
      if (direction === 'dependents' || direction === 'both') {
        for (const n of this.incoming.get(current) || []) neighbors.add(n);
      }
      if (direction === 'dependencies' || direction === 'both') {
        for (const n of this.outgoing.get(current) || []) neighbors.add(n);
      }

      for (const next of [...neighbors].sort()) {
        if (!visited.has(next)) {
          visited.set(next, {
            depth: currentInfo.depth + 1,
            path: [...currentInfo.path, next]
          });
          queue.push(next);
        }
      }
    }

    const directImpacted = [];
    const transitiveImpacted = [];
    const impactedRepoSet = new Set();
    const impactedBuSet = new Set();
    const impactedDomainSet = new Set();
    let maxHops = 0;

    const shownPath = path => path.map(k => (visible(this.nodes.get(k)) ? k : '[redacted]'));
    for (const [key, info] of visited) {
      if (key === targetKey) continue;
      const node = this.nodes.get(key);
      if (!visible(node)) continue;
      if (info.depth > maxHops) maxHops = info.depth;
      impactedRepoSet.add(node.repoKey);
      impactedBuSet.add(node.businessUnit);
      impactedDomainSet.add(node.domain);
      const item = {
        key: node.key,
        id: node.id,
        urn: node.urn,
        label: node.label,
        org: node.org,
        repo: node.repo,
        repoKey: node.repoKey,
        businessUnit: node.businessUnit,
        domain: node.domain,
        tier: node.tier,
        owner: node.owner,
        hop: info.depth,
        crossRepo: node.repoKey !== rootNode.repoKey,
        path: shownPath(info.path)
      };
      if (info.depth === 1) directImpacted.push(item);
      else transitiveImpacted.push(item);
    }

    const impactedServices = [...directImpacted, ...transitiveImpacted];
    const impactedRepos = [...impactedRepoSet].sort();
    const impactedBusinessUnits = [...impactedBuSet].sort();
    const impactedDomains = [...impactedDomainSet].sort();
    const tier1Count = impactedServices.filter(s => s.tier === 'tier-1' || s.tier === 'critical').length;
    const severityScore = Math.min(100,
      directImpacted.length * 6 +
      transitiveImpacted.length * 3 +
      impactedRepos.length * 4 +
      impactedBusinessUnits.length * 8 +
      tier1Count * 10
    );

    return {
      target: {
        key: rootNode.key,
        urn: rootNode.urn,
        label: rootNode.label,
        repoKey: rootNode.repoKey,
        businessUnit: rootNode.businessUnit,
        domain: rootNode.domain
      },
      direction,
      totalImpactedServices: impactedServices.length,
      directImpacted,
      transitiveImpacted,
      impactedServices,
      impactedRepos,
      impactedBusinessUnits,
      impactedDomains,
      crossRepoCount: impactedServices.filter(s => s.crossRepo).length,
      maxHops,
      severityScore
    };
  }

  /**
   * Search the federated Service Catalog.
   * @param {object} [filters]
   */
  searchCatalog(filters = {}) {
    this._ensureResolved();
    const q = typeof filters.query === 'string' ? filters.query.trim().toLowerCase() : '';
    const matches = [];

    const visible = typeof filters.visible === 'function' ? filters.visible : null;
    for (const node of this.nodes.values()) {
      if (visible && !visible(node)) continue;
      if (filters.org && node.org !== filters.org) continue;
      if (filters.repo && node.repo !== filters.repo) continue;
      if (filters.businessUnit && node.businessUnit !== filters.businessUnit) continue;
      if (filters.domain && node.domain !== filters.domain) continue;
      if (filters.tier && node.tier !== filters.tier) continue;
      if (filters.type && node.type !== filters.type) continue;
      if (filters.owner && node.owner !== filters.owner) continue;
      if (filters.classification && node.classification !== filters.classification) continue;
      if (q) {
        const haystack = [
          node.id,
          node.label,
          node.urn,
          node.repo,
          node.org,
          node.businessUnit,
          node.domain,
          node.owner,
          node.technology,
          node.description
        ].join(' ').toLowerCase();
        if (!haystack.includes(q)) continue;
      }
      matches.push({
        key: node.key,
        id: node.id,
        urn: node.urn,
        label: node.label,
        type: node.type,
        org: node.org,
        repo: node.repo,
        businessUnit: node.businessUnit,
        domain: node.domain,
        owner: node.owner,
        tier: node.tier,
        classification: node.classification,
        technology: node.technology,
        description: node.description,
        inDegree: (this.incoming.get(node.key) || new Set()).size,
        outDegree: (this.outgoing.get(node.key) || new Set()).size
      });
    }

    matches.sort((a, b) => a.key.localeCompare(b.key));
    const offset = Math.max(0, Number(filters.offset) || 0);
    const limit = Math.max(1, Math.min(1000, Number(filters.limit) || 100));
    const items = matches.slice(offset, offset + limit);

    return {
      total: matches.length,
      offset,
      limit,
      items,
      facets: {
        orgs: [...new Set(matches.map(m => m.org))].sort(),
        businessUnits: [...new Set(matches.map(m => m.businessUnit))].sort(),
        domains: [...new Set(matches.map(m => m.domain))].sort(),
        tiers: [...new Set(matches.map(m => m.tier))].sort(),
        repos: [...new Set(matches.map(m => m.repo))].sort()
      }
    };
  }

  /**
   * Export the full Service Catalog for APM/IDP consumers (e.g. Backstage, CMDB).
   */
  exportServiceCatalog() {
    this._ensureResolved();
    const catalog = this.searchCatalog({ limit: 1000 });
    return {
      apiVersion: 'umlimator.io/v1alpha1',
      kind: 'FederatedServiceCatalog',
      generatedAt: new Date().toISOString(),
      summary: {
        repositories: this.repos.size,
        services: this.nodes.size,
        dependencies: this.resolvedEdges.length,
        crossRepoDependencies: this.resolvedEdges.filter(e => e.crossRepo).length
      },
      services: catalog.items
    };
  }
}
