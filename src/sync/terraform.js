const TF_OBJ = x => x !== null && typeof x === 'object' && !Array.isArray(x);

function tfCleanId(s) {
  return String(s || '').replace(/->+/g, '-').replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '') || 'res';
}

function tfStripComments(hcl) {
  let out = '', q = '', inLine = false, inBlock = false;
  for (let i = 0; i < hcl.length; i++) {
    const c = hcl[i], n = hcl[i + 1];
    if (inLine) { if (c === '\n') { inLine = false; out += c; } continue; }
    if (inBlock) { if (c === '*' && n === '/') { inBlock = false; i++; } continue; }
    if (q) {
      out += c;
      if (c === '\\' && i + 1 < hcl.length) { out += hcl[++i]; continue; }
      if (c === q) q = '';
      continue;
    }
    // HCL strings use double quotes only; an apostrophe is plain text (echo we can't wait).
    if (c === '"') { q = c; out += c; continue; }
    // Heredoc (<<EOT or <<-EOT ... EOT): copy the body without quotes or braces, so it can neither open a
    // string nor close a block, while ${aws_x.y.id} references inside it still read as references.
    if (c === '<' && n === '<') {
      const hm = /^<<-?([A-Za-z_]\w*)[ \t]*\r?\n/.exec(hcl.slice(i, i + 200));
      if (hm) {
        const bodyStart = i + hm[0].length;
        const endRe = new RegExp(`^[ \\t]*${hm[1]}[ \\t]*$`, 'm');
        const em = endRe.exec(hcl.slice(bodyStart));
        const bodyEnd = em ? bodyStart + em.index : hcl.length;
        out += '""\n' + hcl.slice(bodyStart, bodyEnd).replace(/["'{}#]/g, ' ');
        i = em ? bodyEnd + em[0].length - 1 : hcl.length;
        continue;
      }
    }
    if (c === '#' || (c === '/' && n === '/')) { inLine = true; continue; }
    if (c === '/' && n === '*') { inBlock = true; i++; continue; }
    out += c;
  }
  return out;
}

function tfParseHcl(text) {
  const s = tfStripComments(text);
  const blocks = [];
  const headRe = /(?:^|\n)\s*(resource|data|module|provider)\s+(?:"([^"]+)"(?:\s+"([^"]+)")?)?\s*\{/g;
  let m;
  while ((m = headRe.exec(s))) {
    const kind = m[1], type = m[2] || '', name = m[3] || m[2] || '';
    let i = headRe.lastIndex, depth = 1, q = '';
    while (i < s.length && depth > 0) {
      const c = s[i];
      if (q) { if (c === '\\') i++; else if (c === q) q = ''; }
      else if (c === '"') q = c;
      else if (c === '{') depth++;
      else if (c === '}') depth--;
      i++;
    }
    const body = s.slice(headRe.lastIndex, i - 1);
    headRe.lastIndex = i;
    blocks.push({ kind, type, name, body });
  }
  return blocks;
}

function tfProviderOf(type) {
  if (type.startsWith('aws_')) return 'aws';
  if (type.startsWith('google_')) return 'gcp';
  if (type.startsWith('azurerm_')) return 'azure';
  if (type.startsWith('kubernetes_') || type.startsWith('helm_')) return 'infra.k8s';
  return null;
}

function tfGroupKind(provider, type) {
  if (provider === 'aws') {
    if (type === 'aws_vpc') return 'vpc';
    if (type === 'aws_subnet') return 'private-subnet';
    if (type === 'aws_security_group') return 'security-group';
    if (type === 'aws_availability_zone') return 'availability-zone';
    return null;
  }
  if (provider === 'gcp') {
    if (type === 'google_compute_network') return 'network';
    if (type === 'google_compute_subnetwork') return 'subnetwork';
    if (type === 'google_project') return 'project';
    return null;
  }
  if (provider === 'azure') {
    if (type === 'azurerm_resource_group') return 'resource-group';
    if (type === 'azurerm_virtual_network') return 'virtual-network';
    if (type === 'azurerm_subnet') return 'subnet';
    return null;
  }
  if (provider === 'infra.k8s' && type === 'kubernetes_namespace') return 'namespace';
  return null;
}

function tfIconOf(provider, type) {
  if (provider === 'aws') {
    if (/rds|db|dynamo|aurora|redshift/.test(type)) return 'Amazon-RDS';
    if (/s3_bucket/.test(type)) return 'Amazon-S3';
    if (/lambda/.test(type)) return 'AWS-Lambda';
    if (/sqs/.test(type)) return 'Amazon-SQS';
    if (/sns/.test(type)) return 'Amazon-SNS';
    if (/ecs|eks/.test(type)) return 'Amazon-ECS';
    if (/api_gateway|apigateway/.test(type)) return 'Amazon-API-Gateway';
    if (/lb|alb|elb/.test(type)) return 'Elastic-Load-Balancing';
    return 'Amazon-EC2';
  }
  if (provider === 'gcp') {
    if (/sql|spanner|firestore|bigtable/.test(type)) return 'Cloud-SQL';
    if (/pubsub/.test(type)) return 'Pub-Sub';
    if (/storage/.test(type)) return 'Cloud-Storage';
    if (/run/.test(type)) return 'Cloud-Run';
    if (/container_cluster|gke/.test(type)) return 'Google-Kubernetes-Engine';
    return 'Compute-Engine';
  }
  if (provider === 'azure') {
    if (/sql|cosmos|mysql|postgres/.test(type)) return 'SQL-Database';
    if (/storage/.test(type)) return 'Storage-Accounts';
    if (/kubernetes|aks/.test(type)) return 'Kubernetes-Services';
    if (/function/.test(type)) return 'Function-Apps';
    return 'App-Services';
  }
  return type;
}

function tfNodeSpec(provider, type, id, label, sourceKey) {
  const gk = tfGroupKind(provider, type);
  if (provider === 'aws') {
    if (gk) return { id, type: 'aws.Group', label, props: { groupType: gk }, meta: { sourceKey, tfType: type } };
    return { id, type: 'aws.Service', label, props: { icon: tfIconOf(provider, type) }, meta: { sourceKey, tfType: type } };
  }
  if (provider === 'gcp') {
    if (gk) return { id, type: 'gcp.Zone', label, props: { zoneType: gk }, meta: { sourceKey, tfType: type } };
    return { id, type: 'gcp.Product', label, props: { icon: tfIconOf(provider, type) }, meta: { sourceKey, tfType: type } };
  }
  if (provider === 'azure') {
    if (gk) return { id, type: 'azure.Group', label, props: { groupType: gk }, meta: { sourceKey, tfType: type } };
    return { id, type: 'azure.Service', label, props: { icon: tfIconOf(provider, type) }, meta: { sourceKey, tfType: type } };
  }
  return { id, type: 'k8s.Resource', label, props: { kind: type }, meta: { sourceKey, tfType: type } };
}

function extractTerraform(input, options = {}) {
  const hclTexts = [], stateObjs = [];
  const collect = item => {
    if (typeof item === 'string') {
      const t = item.trim();
      if (t.startsWith('{')) { try { stateObjs.push(JSON.parse(t)); return; } catch { /* not json */ } }
      hclTexts.push(item);
    } else if (TF_OBJ(item)) {
      if (Array.isArray(item.resources)) stateObjs.push(item);
      else if (typeof item.content === 'string') collect(item.content);
      else for (const v of Object.values(item)) collect(v);
    } else if (Array.isArray(item)) {
      for (const v of item) collect(v);
    }
  };
  collect(input);

  const rawItems = [], refs = [];
  const providerCounts = new Map();
  const bump = p => { if (p) providerCounts.set(p, (providerCounts.get(p) || 0) + 1); };

  // Parse HCL blocks
  for (const txt of hclTexts) {
    for (const b of tfParseHcl(txt)) {
      if (b.kind === 'provider') { bump(tfProviderOf(`${b.type}_x`)); continue; }
      if (b.kind !== 'resource' && b.kind !== 'data' && b.kind !== 'module') continue;
      const addr = b.kind === 'data' ? `data.${b.type}.${b.name}` : b.kind === 'module' ? `module.${b.name}` : `${b.type}.${b.name}`;
      const p = b.kind === 'module' ? null : tfProviderOf(b.type);
      bump(p);
      const nameM = /\bname\s*=\s*"([^"]+)"/.exec(b.body) || /\bidentifier\s*=\s*"([^"]+)"/.exec(b.body) || /\bfunction_name\s*=\s*"([^"]+)"/.exec(b.body);
      const label = nameM ? nameM[1] : b.name || b.type;
      const attrRefs = [];
      const refRe = /\b((?:data\.)?[a-z0-9_]+\.[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+)?)/g;
      let rm;
      while ((rm = refRe.exec(b.body))) {
        const ref = rm[1];
        if (ref.startsWith('var.') || ref.startsWith('local.') || ref.startsWith('each.') || ref.startsWith('count.') || ref.startsWith('path.')) continue;
        const parts = ref.split('.');
        const targetAddr = parts[0] === 'data' && parts.length >= 3 ? `data.${parts[1]}.${parts[2]}` : parts[0] === 'module' ? `module.${parts[1]}` : `${parts[0]}.${parts[1]}`;
        if (targetAddr !== addr) attrRefs.push({ targetAddr, line: b.body.slice(0, rm.index).split('\n').pop() });
      }
      rawItems.push({ addr, type: b.kind === 'module' ? 'module' : b.type, label, provider: p, attrRefs });
    }
  }

  // Parse tfstate v4 JSON
  for (const st of stateObjs) {
    for (const r of Array.isArray(st.resources) ? st.resources : []) {
      if (!TF_OBJ(r) || !r.type) continue;
      const prefix = r.mode === 'data' ? 'data.' : '';
      // Resources inside a module carry its path (module.a); their dependencies are written with it too.
      const modPrefix = typeof r.module === 'string' && r.module ? `${r.module}.` : '';
      const addr = `${modPrefix}${prefix}${r.type}.${r.name}`;
      const p = tfProviderOf(r.type);
      bump(p);
      const inst = Array.isArray(r.instances) && r.instances[0] ? r.instances[0] : {};
      const attrs = TF_OBJ(inst.attributes) ? inst.attributes : {};
      const label = attrs.name || attrs.id || r.name || r.type;
      const attrRefs = (Array.isArray(inst.dependencies) ? inst.dependencies : []).map(d => ({ targetAddr: d, line: '' }));
      if (!rawItems.some(x => x.addr === addr)) {
        rawItems.push({ addr, type: r.type, label, provider: p, attrRefs, attrs });
      }
    }
  }

  let diagram = options.diagram;
  if (!diagram) {
    let best = 'aws', bestN = -1;
    for (const [k, n] of providerCounts) if (n > bestN) { best = k; bestN = n; }
    diagram = best;
  }

  const byAddr = new Map(), nodes = [], edges = [], used = new Set();
  for (const it of rawItems) {
    let id = tfCleanId(it.addr);
    if (used.has(id)) { let k = 2; while (used.has(`${id}-${k}`)) k++; id = `${id}-${k}`; }
    used.add(id);
    const prov = it.provider || (diagram === 'gcp' || diagram === 'azure' || diagram === 'infra.k8s' ? diagram : 'aws');
    const node = tfNodeSpec(prov, it.type, id, it.label, `tf:${it.addr}`);
    byAddr.set(it.addr, node);
    nodes.push(node);
  }

  const lineType = diagram === 'gcp' ? 'gcp.Path' : diagram === 'azure' ? 'azure.Connector' : diagram === 'infra.k8s' ? 'k8s.Link' : 'aws.Connection';
  const groupTypes = new Set(['aws.Group', 'gcp.Zone', 'azure.Group']);
  const seenEdges = new Set(), usedEdgeIds = new Set();

  for (const it of rawItems) {
    const src = byAddr.get(it.addr);
    for (const ref of it.attrRefs) {
      const tgt = byAddr.get(ref.targetAddr);
      if (!tgt || tgt === src) continue;
      // If referencing a VPC/subnet/resource_group/network via parent-like attribute, attach parent
      if (groupTypes.has(tgt.type) && /\b(?:vpc_id|subnet_id|subnet_ids|security_groups|vpc_security_group_ids|resource_group_name|network|subnetwork|project|virtual_network_name)\b/.test(ref.line)) {
        if (!src.parent && src.id !== tgt.id) src.parent = tgt.id;
        continue;
      }
      if (groupTypes.has(src.type) && groupTypes.has(tgt.type)) {
        if (!src.parent && src.id !== tgt.id) src.parent = tgt.id;
        continue;
      }
      const key = `${src.id}->${tgt.id}`;
      if (seenEdges.has(key)) continue;
      seenEdges.add(key);
      // Ids may hold "-" themselves (a + b-c vs a-b + c): number a colliding id.
      let eid = `${src.id}-${tgt.id}`;
      for (let k = 2; usedEdgeIds.has(eid); k++) eid = `${src.id}-${tgt.id}~${k}`;
      usedEdgeIds.add(eid);
      edges.push({
        id: eid,
        type: lineType,
        from: src.id,
        to: tgt.id,
        meta: { sourceKey: `tf:edge:${it.addr}->${ref.targetAddr}` },
      });
    }
  }

  // Prevent any parent cycles
  const byId = new Map(nodes.map(n => [n.id, n]));
  for (const n of nodes) {
    const seen = new Set([n.id]);
    let cur = n.parent;
    while (cur && byId.has(cur)) {
      if (seen.has(cur)) { delete n.parent; break; }
      seen.add(cur);
      cur = byId.get(cur).parent;
    }
  }

  const title = options.title || 'Terraform Infrastructure';
  const vid = options.viewId || 'terraform';
  return {
    schemaVersion: 2,
    title,
    root: vid,
    nodes,
    edges,
    views: [{ id: vid, diagram, title, nodeIds: nodes.map(n => n.id) }],
  };
}

export { extractTerraform };
