/**
 * @fileoverview Federated Multi-Repo Architecture Atlas & Cross-Repo Blast Radius Engine.
 * Zero external dependencies — operates purely on Umlimator v1/v2/v3 model JSON documents.
 */

const DEFAULT_ORG = 'default';

/**
 * A URN with its "urn:<nid>:" prefix in lower case. RFC 8141 makes "urn" and the namespace
 * id case-insensitive, so urn:Service:a/b/c and URN:service:a/b/c are urn:service:a/b/c;
 * every URN is compared and indexed in this form. Anything else is returned unchanged.
 * @param {string} raw
 * @returns {string}
 */
export function normalizeUrn(raw) {
  if (typeof raw !== 'string') return raw;
  const m = /^urn:[^:]*(?=:|$)/i.exec(raw);
  return m ? m[0].toLowerCase() + raw.slice(m[0].length) : raw;
}

/** True when `ref` starts with "urn:" in any case. */
function isUrn(ref) {
  return typeof ref === 'string' && /^urn:/i.test(ref);
}

/** True when `urn` uses one of the namespaces parseUrn reads (service, umlimator), in any case. */
function isHubUrn(urn) {
  return typeof urn === 'string' && /^urn:(service|umlimator):/i.test(urn);
}

/**
 * Parse a service or umlimator URN into normalized components.
 * "urn" and the namespace (service, umlimator) are read in any case (RFC 8141).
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
  if (typeof raw !== 'string' || !isUrn(raw)) {
    return { valid: false, raw: String(raw ?? '') };
  }
  const parts = normalizeUrn(raw).split(':');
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
      if (segs.length >= 3) {
        // org/repo/id, where the id may itself hold "/" (a monorepo path such as apps/web).
        return { valid: true, scheme, org: segs[0], repo: segs[1], id: segs.slice(2).join('/'), raw };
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
  const named = entry.repo || meta.repo;
  // A repo named only by its model's title takes the title with "/", "#" and ":" made "-";
  // a repo named explicitly (entry.repo, meta.repo) is refused for them below.
  const repo = named ? String(named) : String(model.title || '').replace(/[/#:]/g, '-');
  if (!repo) {
    throw new Error('ingestModel requires repo name');
  }
  // Keys are `${org}/${repo}` and `${org}/${repo}#${id}`: a separator inside a part
  // would let one repo's keys spell another's (org "a", repo "b/c" vs org "a/b", repo "c").
  // ":" separates URN parts, so in an org or repo it would make urn:umlimator:x:y:id read
  // as repo "x:y" or as org "x", repo "y".
  if (/[/#:]/.test(org)) throw badRequest(`org "${org}" must not contain "/", "#" or ":"`);
  if (/[/#:]/.test(repo)) throw badRequest(`repo "${repo}" must not contain "/", "#" or ":"`);
  return {
    model,
    meta,
    org,
    repo,
    // The name the repo key was made from: the explicit repo name, or the model title as written.
    sourceName: named ? String(named) : String(model.title || ''),
    fromTitle: !named,
    repoKey: `${org}/${repo}`,
    domain: entry.domain || meta.domain || 'platform',
    classification: entry.classification || meta.classification || 'internal'
  };
}

function badRequest(message) {
  const err = new Error(message);
  err.status = 400;
  return err;
}

/**
 * A node id as used in keys and URNs; refuses ids that would make keys ambiguous.
 * Keys are org/repo#id and split at the first "#", so "/" is fine in an id (monorepo paths
 * such as apps/web); "#" is not.
 */
function nodeId(node) {
  const id = String(node.id);
  if (id.includes('#')) throw badRequest(`node id "${id}" must not contain "#"`);
  return id;
}

/**
 * Check every node id of a model before anything is written: no "#" (nodeId) and no id twice.
 * Two nodes with one id share one key, so the second would replace the first and orphan
 * the URNs the first indexed.
 */
function checkNodeIds(rawNodes) {
  const seen = new Set();
  for (const node of rawNodes) {
    if (!node || !node.id) continue;
    const id = nodeId(node);
    if (seen.has(id)) throw badRequest(`node id "${id}" appears more than once in the model`);
    seen.add(id);
  }
}

/**
 * Check the explicit URNs of a model (urn, props.urn, props.urnAliases, compared normalized)
 * before anything is written. No two nodes may name one explicit URN: the second would silently
 * take it from the first. A node naming the same URN twice is fine. No node may name another node
 * of the same model by that node's derived URNs, any URN that parses as it, or its canonical key
 * (org/repo#id): it would show the sibling's name as its own urn while the name still resolves
 * to the sibling.
 */
function checkExplicitUrns(rawNodes, org, repo) {
  const ids = new Set();
  const ownNames = new Map();
  for (const node of rawNodes) {
    if (!node || !node.id) continue;
    const id = String(node.id);
    ids.add(id);
    ownNames.set(canonicalNodeKey(org, repo, id), id);
    for (const urn of derivedUrns(org, repo, id)) ownNames.set(urn, id);
  }
  const siblingNamed = (urn, id) => {
    const owner = ownNames.get(urn);
    if (owner !== undefined) return owner !== id ? owner : null;
    const parsed = parseUrn(urn);
    if (parsed.valid && parsed.org === org && parsed.repo === repo && parsed.id !== id && ids.has(parsed.id)) return parsed.id;
    return null;
  };
  const named = new Map();
  for (const node of rawNodes) {
    if (!node || !node.id) continue;
    const id = String(node.id);
    for (const urn of new Set(explicitUrns(node))) {
      const sibling = siblingNamed(urn, id);
      if (sibling !== null) {
        throw badRequest(`URN "${urn}" of node "${id}" names node "${sibling}" of the same model`);
      }
      const first = named.get(urn);
      if (first !== undefined && first !== id) {
        throw badRequest(`URN "${urn}" is named by two nodes of the model: "${first}" and "${id}"`);
      }
      named.set(urn, id);
    }
  }
}

/** True when `urn` parses as exactly (org, repo, id). */
function parsesExactly(urn, org, repo, id) {
  const parsed = parseUrn(urn);
  return parsed.valid && parsed.org === org && parsed.repo === repo && parsed.id === id;
}

/**
 * The URNs derived from a node's org, repo and id: the canonical service URN, the umlimator
 * form, and for the default org only the org-less short forms. Each is kept only when it
 * parses back as exactly (org, repo, id): an id holding ":" or "/" can make a derived form
 * read as another repo's URN, and such a form is left out (the node still resolves by its
 * canonical key org/repo#id). These resolve by parseUrn and the canonical key, never through
 * urnIndex, so no other repo can claim them.
 */
function derivedUrns(org, repo, id) {
  const out = [buildUrn({ scheme: 'service', org, repo, id }), buildUrn({ scheme: 'umlimator', org, repo, id })];
  if (org === DEFAULT_ORG) out.push(`urn:service:${repo}/${id}`, `urn:umlimator:${repo}:${id}`);
  return [...new Set(out)].filter(urn => parsesExactly(urn, org, repo, id));
}

/**
 * The URNs a node names for itself (node.urn, props.urn, props.urnAliases): unlike the derived ones,
 * the author chose them. Each is returned normalized (normalizeUrn), the form the index holds.
 */
function explicitUrns(node) {
  const props = nodeProps(node);
  const out = [];
  const primary = node.urn || props.urn;
  if (typeof primary === 'string' && primary) out.push(normalizeUrn(primary));
  if (Array.isArray(props.urnAliases)) {
    for (const a of props.urnAliases) if (typeof a === 'string' && a) out.push(normalizeUrn(a));
  }
  return out;
}

/**
 * True when `urn` parses as a URN of a repo other than org/repo (a claim on someone else's name).
 * An org-less URN parses with the default org, so it names this repo only when org is the default org.
 */
function pointsIntoOtherRepo(urn, org, repo) {
  const parsed = parseUrn(urn);
  if (parsed.valid) return parsed.org !== org || parsed.repo !== repo;
  // A canonical node key (org/repo#id) resolves as that node before any alias does, and as
  // the alias once that node is gone: another repo's key is its name too.
  const key = /^([^/#]+)\/([^/#]+)#/.exec(String(urn));
  return Boolean(key) && (key[1] !== org || key[2] !== repo);
}

/**
 * Why an explicit URN may not be claimed by a node of org/repo, or null when it may: a
 * service or umlimator URN that does not parse (in any case: urn:Service:x is urn:service:x)
 * could be read as another repo's by a looser reader, and one that names another repo is
 * that repo's.
 */
function explicitUrnProblem(urn, org, repo) {
  if (isHubUrn(urn) && !parseUrn(urn).valid) return 'is not a valid service or umlimator URN';
  if (pointsIntoOtherRepo(urn, org, repo)) return 'names a node of another repo';
  return null;
}

/**
 * The URN a node shows as its own: the canonical service URN when it parses back as the node,
 * else the first derived URN that does, else the canonical key (an id holding ":" can leave no
 * URN form that reads back as the node). Whatever it is, resolveRef() of it returns the node.
 */
function displayUrn(org, repo, id, derived) {
  const canonical = buildUrn({ scheme: 'service', org, repo, id });
  if (parsesExactly(canonical, org, repo, id)) return canonical;
  return derived[0] || canonicalNodeKey(org, repo, id);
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
    /**
     * Raw edges per repo, key `${org}/${repo}`, so removing a repo touches only its own edges.
     * Map order is insertion order and a re-ingest re-inserts its repo at the end, which gives
     * the same global order as one array that drops a repo's edges and appends the new ones.
     * @type {Map<string, Array<object>>}
     */
    this._edgesByRepo = new Map();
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
    /** @type {Map<string, string[]>} canonicalKey -> the urnIndex entries it set (removed with it) */
    this._claims = new Map();
    /** @type {Array<{ edge: object, fromKey: string|null, toKey: string|null }>} every raw edge as resolve() resolved it */
    this._edgeResolution = [];
    this._dirty = false;
  }

  /**
   * What ingestModel(entry) would write, for an authorization check before it runs:
   * the repo key it replaces and every domain and classification its records would carry
   * (the repo's own, from the entry or model.meta, plus every per-node override).
   * Uses the same derivation as ingestModel, so the two cannot drift apart.
   * @param {object} entry
   * scopes lists the distinct (domain, classification) pairs that actually occur (the repo's own
   * pair plus one per node), so a caller checks O(nodes) pairs, never domains x classifications.
   * urnConflicts lists the URNs the entry names for its nodes (node.urn, props.urn,
   * props.urnAliases) that are indexed to a node of another repo, or that parse as a URN of
   * another repo: ingestModel would skip them, and the hub server refuses the entry (403).
   * A conflict with an indexed URN carries ownerKey, the key of the node holding it, so a caller
   * can tell whether the subject may see that node.
   * A service or umlimator URN that does not parse (urn:umlimator:a/b/c) is a conflict too.
   * URNs are compared normalized ("urn:<nid>:" in lower case, normalizeUrn).
   * The URNs derived from a node's own org, repo and id are never conflicts: they belong to it.
   * titleCollision is true when the repo is named by its model title and a stored repo with the
   * same key was made from another title or name: ingestModel would refuse it (status 409).
   * Throws (status 400) for an org or repo containing "/", "#" or ":", a node id containing "#",
   * a node id that appears twice, which would make keys ambiguous, an explicit URN named by two
   * nodes of the model, or an explicit URN that names another node of the model (its derived
   * URNs, a URN that parses as it, or its canonical key).
   * @returns {{ org: string, repo: string, repoKey: string, domains: string[], classifications: string[],
   *   scopes: Array<{ domain: string, classification: string }>,
   *   sourceName: string, fromTitle: boolean, titleCollision: boolean,
   *   claimedUrns: Array<{ urn: string, nodeId: string }>,
   *   urnConflicts: Array<{ urn: string, nodeId: string, reason: string, ownerKey?: string }> }}
   */
  planIngest(entry) {
    const base = ingestBase(entry);
    const domains = new Set([base.domain]);
    const classifications = new Set([base.classification]);
    const scopes = new Map([[`${base.domain}\u0000${base.classification}`, { domain: base.domain, classification: base.classification }]]);
    const claimedUrns = [];
    const urnConflicts = [];
    const rawNodes = normalizeNodes(base.model);
    checkNodeIds(rawNodes);
    checkExplicitUrns(rawNodes, base.org, base.repo);
    for (const node of rawNodes) {
      if (!node || !node.id) continue;
      const id = nodeId(node);
      const domain = nodeDomain(node, base.domain);
      const classification = nodeClassification(node, base.classification);
      domains.add(domain);
      classifications.add(classification);
      scopes.set(`${domain}\u0000${classification}`, { domain, classification });
      // The node's own derived URNs are never conflicts (ingestModel takes them back from any holder).
      const derived = new Set(derivedUrns(base.org, base.repo, id));
      for (const urn of new Set(explicitUrns(node))) {
        if (derived.has(urn)) continue;
        claimedUrns.push({ urn, nodeId: id });
        const owner = this._urnOwner(urn);
        const problem = explicitUrnProblem(urn, base.org, base.repo);
        if (owner && owner !== base.repoKey) {
          urnConflicts.push({ urn, nodeId: id, reason: 'mapped to a node of another repo', ownerKey: this.urnIndex.get(urn) });
        } else if (problem) {
          urnConflicts.push({ urn, nodeId: id, reason: problem });
        }
      }
    }
    return {
      org: base.org,
      repo: base.repo,
      repoKey: base.repoKey,
      sourceName: base.sourceName,
      fromTitle: base.fromTitle,
      titleCollision: this._titleCollision(base),
      domains: [...domains].sort(),
      classifications: [...classifications].sort(),
      scopes: [...scopes.values()],
      claimedUrns,
      urnConflicts
    };
  }

  /**
   * True when `base` names its repo by a model title that only shares its key with a stored repo:
   * titles "a/b" and "a:b" both become repo "a-b", and the second must not replace the first.
   * The stored repo's source name is its title as written, or its explicit repo name.
   */
  _titleCollision(base) {
    if (!base.fromTitle) return false;
    const stored = this.repos.get(base.repoKey);
    return Boolean(stored) && (stored.sourceName ?? stored.repo) !== base.sourceName;
  }

  /** The repoKey of the node `urn` is indexed to, or null when it is free (or points at a removed node). */
  _urnOwner(urn) {
    const key = this.urnIndex.get(urn);
    if (!key) return null;
    const node = this.nodes.get(key);
    return node ? node.repoKey : null;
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
    const scopes = new Map([[`${info.domain}\u0000${info.classification}`, { domain: info.domain, classification: info.classification }]]);
    for (const key of info.nodeKeys) {
      const node = this.nodes.get(key);
      if (node) {
        domains.add(node.domain);
        classifications.add(node.classification);
        scopes.set(`${node.domain}\u0000${node.classification}`, { domain: node.domain, classification: node.classification });
      }
    }
    return { domains: [...domains].sort(), classifications: [...classifications].sort(), scopes: [...scopes.values()] };
  }

  /**
   * Ingest or replace a single repository's model.json into the federated atlas.
   * A URN or alias already indexed to a node of another repo is never overwritten:
   * it is skipped and listed in the result's urnConflicts (the hub server refuses such
   * an entry with 403 before writing, from planIngest).
   * @param {object} entry
   */
  ingestModel(entry) {
    const base = ingestBase(entry);
    const { model, meta, org, repo, repoKey, domain, classification } = base;
    const businessUnit = entry.businessUnit || meta.businessUnit || 'core';
    const owner = entry.owner || meta.owner || 'unassigned';
    const tier = entry.tier || meta.tier || 'tier-2';
    const branch = entry.branch || meta.branch || 'main';
    const commitSha = entry.commitSha || meta.commitSha || null;

    const rawNodes = normalizeNodes(model);
    const rawEdges = normalizeEdges(model);
    // Validate every id before the first write, so a bad entry leaves the atlas as it was.
    checkNodeIds(rawNodes);
    checkExplicitUrns(rawNodes, org, repo);
    if (this._titleCollision(base)) {
      const err = new Error(`repo "${repoKey}" was made from another title or name; give this model an explicit repo name`);
      err.status = 409;
      throw err;
    }
    if (this.repos.has(repoKey)) {
      this.removeRepo(org, repo);
    }
    const repoEdges = [];
    const repoNodeKeys = [];
    const urnConflicts = [];
    const claim = (urn, key, nodeIdValue, explicit) => {
      const owner = this._urnOwner(urn);
      if (owner && owner !== repoKey) {
        if (explicit) urnConflicts.push({ urn, nodeId: nodeIdValue, reason: 'mapped to a node of another repo' });
        return;
      }
      const problem = explicit && explicitUrnProblem(urn, org, repo);
      if (problem) {
        urnConflicts.push({ urn, nodeId: nodeIdValue, reason: problem });
        return;
      }
      this.urnIndex.set(urn, key);
      this._claims.get(key).push(urn);
    };

    for (const node of rawNodes) {
      if (!node || !node.id) continue;
      const key = canonicalNodeKey(org, repo, node.id);
      const props = (node.props && typeof node.props === 'object') ? node.props : {};
      const derived = derivedUrns(org, repo, String(node.id));
      const rawChosen = node.urn || props.urn;
      const chosenUrn = typeof rawChosen === 'string' && rawChosen ? normalizeUrn(rawChosen) : null;
      const chosenFree = Boolean(chosenUrn)
        && !explicitUrnProblem(chosenUrn, org, repo)
        && [null, repoKey].includes(this._urnOwner(chosenUrn));
      // A refused claim (see claim()) must not become the node's displayed urn either.
      const primaryUrn = chosenFree ? chosenUrn : displayUrn(org, repo, String(node.id), derived);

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
        aliases: [...new Set([primaryUrn, ...derived])],
        external: Boolean(props.external),
        props: { ...props },
        rawNode: node
      };

      this.nodes.set(key, record);
      repoNodeKeys.push(key);
      this._claims.set(key, []);

      // The derived URNs resolve by parseUrn and the canonical key, so they are not indexed.
      // One indexed to a node of another repo (a squatter: no ingest can put it there today,
      // but a library caller can) is taken back, since the canonical owner wins, and reported.
      for (const urn of derived) {
        const held = this.urnIndex.get(urn);
        if (held && held !== key && this.nodes.has(held) && this.nodes.get(held).repoKey !== repoKey) {
          this.urnIndex.delete(urn);
          const claims = this._claims.get(held);
          if (claims) this._claims.set(held, claims.filter(u => u !== urn));
          urnConflicts.push({ urn, nodeId: node.id, reason: 'reclaimed from a node of another repo (the canonical owner wins)' });
        }
      }
      const derivedSet = new Set(derived);
      for (const a of new Set(explicitUrns(node))) {
        if (!derivedSet.has(a)) claim(a, key, node.id, true);
      }
    }

    for (const edge of rawEdges) {
      if (!edge) continue;
      const props = (edge.props && typeof edge.props === 'object') ? edge.props : {};
      const fromRef = edge.sourceUrn || props.sourceUrn || edge.from;
      const toRef = edge.targetUrn || props.targetUrn || edge.to;
      if (!fromRef || !toRef) continue;
      repoEdges.push({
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
      if (isUrn(node.refersTo)) refs.push(node.refersTo);
      if (isUrn(props.externalRef)) refs.push(props.externalRef);
      if (isUrn(props.serviceUrn)) refs.push(props.serviceUrn);
      if (Array.isArray(props.dependsOn)) {
        for (const dep of props.dependsOn) {
          if (typeof dep === 'string') refs.push(dep);
        }
      }
      for (const ref of refs) {
        repoEdges.push({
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

    // removeRepo() above dropped this repo's old edges, so repoEdges is exactly this ingest's.
    if (repoEdges.length) this._edgesByRepo.set(repoKey, repoEdges);
    const edgeCount = repoEdges.length;
    this.repos.set(repoKey, {
      org,
      repo,
      repoKey,
      sourceName: base.sourceName,
      businessUnit,
      domain,
      owner,
      tier,
      classification,
      branch,
      commitSha,
      nodeCount: repoNodeKeys.length,
      edgeCount,
      schemaVersion: model.schemaVersion || 1,
      nodeKeys: repoNodeKeys,
      ingestedAt: new Date().toISOString()
    });

    this._dirty = true;
    const info = this.repos.get(repoKey);
    return urnConflicts.length ? { ...info, urnConflicts } : info;
  }

  /**
   * A copy of the index structures planIngest() and ingestModel() read and write (repos, nodes,
   * urnIndex, claims), for planning a batch entry by entry: ingesting an entry into the copy
   * gives the next entry the state ingestBatch() would give it, and leaves this atlas as it was.
   * Edges are not copied (planning never reads them), so the copy is not for resolve() or queries.
   * Cost O(repos + nodes + URNs); the record objects are shared, as ingestModel() only replaces them.
   * @returns {FederatedAtlas}
   */
  _planningCopy() {
    const copy = new FederatedAtlas();
    copy.repos = new Map(this.repos);
    copy.nodes = new Map(this.nodes);
    copy.urnIndex = new Map(this.urnIndex);
    copy._claims = new Map(this._claims);
    return copy;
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
   * Every raw edge, repos in ingest order and each repo's edges in model order. A new array
   * on each read (O(edges)); mutating it does not change the atlas.
   * @returns {Array<object>}
   */
  get rawEdges() {
    return [...this._rawEdgeIter()];
  }

  /** rawEdges is a read-only copy: edges come only from ingested models. */
  set rawEdges(_value) {
    throw new TypeError('rawEdges is read-only; ingest a model instead');
  }

  /** Raw edges in rawEdges order, without building the flat array. */
  *_rawEdgeIter() {
    for (const edges of this._edgesByRepo.values()) yield* edges;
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
      for (const urn of this._claims.get(key) || []) {
        if (this.urnIndex.get(urn) === key) this.urnIndex.delete(urn);
      }
      this._claims.delete(key);
      this.nodes.delete(key);
    }
    this._edgesByRepo.delete(repoKey);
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
    if (isUrn(ref)) {
      // The node a URN parses as wins over any alias indexed for it, and an org-less URN
      // means the default org, never "any org". "urn:<nid>:" is read in any case.
      ref = normalizeUrn(ref);
      const parsed = parseUrn(ref);
      if (parsed.valid) {
        const candidate = canonicalNodeKey(parsed.org, parsed.repo, parsed.id);
        if (this.nodes.has(candidate)) return candidate;
      }
      const hit = this.urnIndex.get(ref);
      return hit && this.nodes.has(hit) ? hit : null;
    }
    if (repo) {
      const localKey = canonicalNodeKey(org, repo, ref);
      if (this.nodes.has(localKey)) return localKey;
    }
    return null;
  }

  /**
   * Resolve all cross-repo edges and rebuild adjacency indices.
   * An edge's source (from, sourceUrn) must be a node of the repo that ingested the edge; one
   * that resolves to a node of another repo is not drawn and is listed in unresolvedRefs with
   * missing "from" and a reason. Its target may be in any repo.
   */
  resolve() {
    this.resolvedEdges = [];
    this.unresolvedRefs = [];
    this.outgoing.clear();
    this.incoming.clear();
    this.edgeLookup.clear();
    this._edgeResolution = [];

    const seenEdge = new Set();
    for (const edge of this._rawEdgeIter()) {
      let fromKey = this.resolveRef(edge.fromRef, edge.org, edge.repo);
      const toKey = this.resolveRef(edge.toRef, edge.org, edge.repo);
      // A repo states only its own nodes' dependencies: an edge whose source resolves to a
      // node of another repo would put words in that repo's mouth (and, scoped, draw a hidden
      // node into a visible graph), so its source counts as unresolved.
      const foreignSource = Boolean(fromKey) && this.nodes.get(fromKey)?.repoKey !== edge.repoKey;
      if (foreignSource) fromKey = null;
      this._edgeResolution.push({ edge, fromKey, toKey });
      if (!fromKey || !toKey) {
        this.unresolvedRefs.push({
          repoKey: edge.repoKey,
          edgeId: edge.id,
          fromRef: edge.fromRef,
          toRef: edge.toRef,
          missing: !fromKey && !toKey ? 'both' : !fromKey ? 'from' : 'to',
          ...(foreignSource ? { reason: 'source is a node of another repo' } : {})
        });
        continue;
      }
      const fromNode = this.nodes.get(fromKey);
      const toNode = this.nodes.get(toKey);
      if (!fromNode || !toNode) {
        this.unresolvedRefs.push({
          repoKey: edge.repoKey,
          edgeId: edge.id,
          fromRef: edge.fromRef,
          toRef: edge.toRef,
          missing: !fromNode && !toNode ? 'both' : !fromNode ? 'from' : 'to'
        });
        continue;
      }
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
   * @param {{ visible?: (record: { domain: string, classification: string }) => boolean }} [options]
   *   visible: keep only the nodes and repos it accepts, and the edges among visible nodes.
   *   Each repo is a copy whose nodeKeys, nodeCount and edgeCount count only what the caller sees.
   *   edgeCount, scoped or not, counts the repo's own raw edges (from model edges and node refs);
   *   scoped, an edge whose source node is hidden is left out.
   *   unresolvedRefs keeps refs of visible repos whose from node is visible (or itself unresolved);
   *   an edge from a visible node to a hidden one is reported as unresolved ("to"), so the caller
   *   cannot tell a hidden target from a missing one.
   */
  getEnterpriseGraph(options = {}) {
    this._ensureResolved();
    const visible = typeof options.visible === 'function' ? options.visible : null;
    const nodes = [...this.nodes.values()].filter(n => !visible || visible(n));
    const nodeKeys = new Set(nodes.map(n => n.key));
    const edges = visible ? this.resolvedEdges.filter(e => nodeKeys.has(e.from) && nodeKeys.has(e.to)) : this.resolvedEdges;
    let repos = [...this.repos.values()];
    if (visible) {
      // A repo's edgeCount counts its own raw edges, as unscoped, less those whose source
      // node is hidden; an edge to a hidden node counts, as it does in unresolvedRefs.
      const edgesFrom = new Map();
      for (const { edge, fromKey } of this._edgeResolution) {
        if (fromKey && !nodeKeys.has(fromKey)) continue;
        edgesFrom.set(edge.repoKey, (edgesFrom.get(edge.repoKey) || 0) + 1);
      }
      repos = repos.filter(r => visible(r)).map(r => {
        const shownKeys = r.nodeKeys.filter(k => nodeKeys.has(k));
        return { ...r, nodeKeys: shownKeys, nodeCount: shownKeys.length, edgeCount: edgesFrom.get(r.repoKey) || 0 };
      });
    }
    const repoKeys = new Set(repos.map(r => r.repoKey));
    let unresolvedRefs = this.unresolvedRefs;
    if (visible) {
      unresolvedRefs = [];
      for (const { edge, fromKey, toKey } of this._edgeResolution) {
        if (!repoKeys.has(edge.repoKey)) continue;
        if (fromKey && !nodeKeys.has(fromKey)) continue;
        const toShown = Boolean(toKey) && nodeKeys.has(toKey);
        if (fromKey && toShown) continue;
        unresolvedRefs.push({
          repoKey: edge.repoKey,
          edgeId: edge.id,
          fromRef: edge.fromRef,
          toRef: edge.toRef,
          missing: !fromKey && !toShown ? 'both' : !fromKey ? 'from' : 'to'
        });
      }
    }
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
    // With visible set, a degree counts only neighbours the caller may see.
    const degree = set => {
      if (!set) return 0;
      if (!visible) return set.size;
      let n = 0;
      for (const k of set) if (visible(this.nodes.get(k))) n++;
      return n;
    };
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
        inDegree: degree(this.incoming.get(node.key)),
        outDegree: degree(this.outgoing.get(node.key))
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
