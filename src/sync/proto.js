function prCleanId(s) {
  return String(s || '').replace(/->+/g, '-').replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '') || 'proto';
}

function prStripComments(text) {
  let out = '', q = '', inLine = false, inBlock = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i], n = text[i + 1];
    if (inLine) { if (c === '\n') { inLine = false; out += c; } continue; }
    if (inBlock) { if (c === '*' && n === '/') { inBlock = false; i++; } continue; }
    if (q) {
      out += c;
      if (c === '\\' && i + 1 < text.length) { out += text[++i]; continue; }
      if (c === q) q = '';
      continue;
    }
    if (c === '"' || c === "'") { q = c; out += c; continue; }
    if (c === '/' && n === '/') { inLine = true; continue; }
    if (c === '/' && n === '*') { inBlock = true; i++; continue; }
    out += c;
  }
  return out;
}

function prFindBraceEnd(s, openIdx) {
  let i = openIdx + 1, depth = 1, q = '';
  while (i < s.length && depth > 0) {
    const c = s[i];
    if (q) { if (c === '\\') i++; else if (c === q) q = ''; }
    else if (c === '"' || c === "'") q = c;
    else if (c === '{') depth++;
    else if (c === '}') depth--;
    i++;
  }
  return i;
}

function extractProto(text, options = {}) {
  const src = prStripComments(String(text || ''));
  const pkgM = /\bpackage\s+([A-Za-z_][\w.]*)\s*;/.exec(src);
  const pkgName = pkgM ? pkgM[1] : '';
  const title = options.title || (pkgName ? `${pkgName} Protobuf` : 'Protobuf Schema');
  const diagram = options.diagram || 'uml.class';

  const nodes = [], edges = [], messages = new Map(), services = [];
  const pkgId = pkgName ? prCleanId(`pkg-${pkgName}`) : null;
  if (pkgId) {
    nodes.push({ id: pkgId, type: 'uml.Package', label: pkgName, meta: { sourceKey: `proto:pkg:${pkgName}` } });
  }

  const parseBody = (body, prefix, parentPkg) => {
    let i = 0;
    const fields = [], oneofFields = [];
    while (i < body.length) {
      while (i < body.length && /[\s;]/.test(body[i])) i++;
      if (i >= body.length) break;
      const rest = body.slice(i);

      const mm = /^(message|enum)\s+([A-Za-z_]\w*)\s*\{/.exec(rest);
      if (mm) {
        const kw = mm[1], name = mm[2], fullName = prefix ? `${prefix}.${name}` : name;
        const braceOpen = i + rest.indexOf('{'), braceEnd = prFindBraceEnd(body, braceOpen);
        const subBody = body.slice(braceOpen + 1, braceEnd - 1);
        i = braceEnd;
        if (kw === 'enum') {
          const id = prCleanId(fullName);
          const lits = [];
          for (const em of subBody.matchAll(/([A-Za-z_]\w*)\s*=\s*-?\d+/g)) {
            lits.push({ id: `${id}.${em[1]}`, type: 'uml.EnumerationLiteral', label: em[1] });
          }
          const eNode = {
            id,
            type: 'uml.Enumeration',
            label: name,
            ...(parentPkg ? { parent: parentPkg } : {}),
            ...(lits.length ? { members: lits } : {}),
            meta: { sourceKey: `proto:enum:${fullName}` },
          };
          messages.set(fullName, eNode);
          messages.set(name, eNode);
          nodes.push(eNode);
        } else {
          const id = prCleanId(fullName);
          const nested = parseBody(subBody, fullName, parentPkg);
          const mNode = {
            id,
            type: 'uml.Class',
            label: name,
            ...(parentPkg ? { parent: parentPkg } : {}),
            ...(nested.members.length ? { members: nested.members } : {}),
            meta: { sourceKey: `proto:msg:${fullName}`, fullName },
          };
          messages.set(fullName, mNode);
          if (!messages.has(name)) messages.set(name, mNode);
          nodes.push(mNode);
          nested.refs.forEach(r => edges.push({ fromNode: mNode, ...r }));
        }
        continue;
      }

      const om = /^oneof\s+([A-Za-z_]\w*)\s*\{/.exec(rest);
      if (om) {
        const braceOpen = i + rest.indexOf('{'), braceEnd = prFindBraceEnd(body, braceOpen);
        const subBody = body.slice(braceOpen + 1, braceEnd - 1);
        const subParsed = parseBody(subBody, prefix, parentPkg);
        oneofFields.push(...subParsed.members);
        i = braceEnd;
        continue;
      }

      const sm = /^service\s+([A-Za-z_]\w*)\s*\{/.exec(rest);
      if (sm) {
        const sName = sm[1], braceOpen = i + rest.indexOf('{'), braceEnd = prFindBraceEnd(body, braceOpen);
        const subBody = body.slice(braceOpen + 1, braceEnd - 1);
        const rpcs = [];
        for (const rm of subBody.matchAll(/\brpc\s+([A-Za-z_]\w*)\s*\(\s*(stream\s+)?([A-Za-z_][\w.]*)\s*\)\s*returns\s*\(\s*(stream\s+)?([A-Za-z_][\w.]*)\s*\)/g)) {
          rpcs.push({ name: rm[1], reqStream: !!rm[2], req: rm[3], resStream: !!rm[4], res: rm[5] });
        }
        services.push({ name: sName, rpcs });
        i = braceEnd;
        continue;
      }

      // Statement up to ';'
      const semi = body.indexOf(';', i);
      if (semi < 0) break;
      const stmt = body.slice(i, semi).trim();
      i = semi + 1;
      if (!stmt || /^(?:syntax|package|import|option|reserved|extensions|extend)\b/.test(stmt)) continue;

      const mapM = /^map\s*<\s*([^,>]+)\s*,\s*([^>]+)\s*>\s+([A-Za-z_]\w*)\s*=\s*\d+/.exec(stmt);
      if (mapM) {
        const fName = mapM[3], valType = mapM[2].trim();
        fields.push({ name: fName, valueType: `map<${mapM[1].trim()}, ${valType}>`, multiplicity: '0..*', refType: valType });
        continue;
      }
      const fm = /^(?:(repeated|optional|required)\s+)?([A-Za-z_][\w.]*)\s+([A-Za-z_]\w*)\s*=\s*\d+/.exec(stmt);
      if (fm) {
        const mod = fm[1], fType = fm[2], fName = fm[3];
        const mult = mod === 'repeated' ? '0..*' : mod === 'optional' ? '0..1' : '1';
        fields.push({ name: fName, valueType: fType, multiplicity: mult, refType: fType });
      }
    }

    const allFields = [...fields, ...oneofFields.map(m => ({ name: m.label, valueType: m.props.valueType, multiplicity: '0..1', refType: m.props.valueType }))];
    const idPrefix = prCleanId(prefix || 'msg');
    const members = allFields.map(f => ({
      id: `${idPrefix}.${f.name}`,
      type: 'uml.Property',
      label: f.name,
      props: { valueType: f.valueType, multiplicity: f.multiplicity },
      meta: { sourceKey: `proto:field:${prefix}.${f.name}` },
    }));
    const refs = allFields.map(f => ({ label: f.name, refType: f.refType, multiplicity: f.multiplicity }));
    return { members, refs };
  };

  const pendingRefs = [];
  const topParsed = parseBody(src, pkgName, pkgId);
  void topParsed;

  // Move raw edge specs into resolved edges
  const rawEdges = edges.splice(0, edges.length);
  const seenAssoc = new Set();
  // Protobuf scoping: look in the innermost scope first, then each enclosing one, so Order.Status and
  // Payment.Status stay apart. A leading "." names the type in full. The short-name map is the last resort.
  const resolve = (refType, scope) => {
    if (refType.startsWith('.')) return messages.get(refType.slice(1)) || null;
    const parts = scope ? scope.split('.') : [];
    for (let k = parts.length; k > 0; k--) {
      const hit = messages.get(`${parts.slice(0, k).join('.')}.${refType}`);
      if (hit) return hit;
    }
    return messages.get(refType) || messages.get(refType.split('.').pop()) || null;
  };
  for (const r of rawEdges) {
    const tgt = resolve(r.refType, r.fromNode.meta && r.fromNode.meta.fullName);
    if (!tgt || tgt === r.fromNode) continue;
    const key = `${r.fromNode.id}->${tgt.id}:${r.label}`;
    if (seenAssoc.has(key)) continue;
    seenAssoc.add(key);
    edges.push({
      id: prCleanId(`${r.fromNode.id}-${tgt.id}-${r.label}`),
      type: 'uml.Association',
      from: r.fromNode.id,
      to: tgt.id,
      label: r.label,
      props: { ends: { to: { multiplicity: r.multiplicity, navigable: true } } },
      meta: { sourceKey: `proto:assoc:${r.fromNode.id}.${r.label}->${tgt.id}` },
    });
  }
  void pendingRefs;

  for (const svc of services) {
    const sid = prCleanId(pkgName ? `${pkgName}.${svc.name}` : svc.name);
    const ops = svc.rpcs.map(r => ({
      id: `${sid}.${r.name}`,
      type: 'uml.Operation',
      label: r.name,
      props: {
        parameters: [{ name: 'request', valueType: `${r.reqStream ? 'stream ' : ''}${r.req}` }],
        returnType: `${r.resStream ? 'stream ' : ''}${r.res}`,
      },
      meta: { sourceKey: `proto:rpc:${svc.name}.${r.name}` },
    }));
    const sNode = {
      id: sid,
      type: 'uml.Interface',
      label: svc.name,
      ...(pkgId ? { parent: pkgId } : {}),
      ...(ops.length ? { members: ops } : {}),
      props: { stereotypes: ['gRPC'] },
      meta: { sourceKey: `proto:service:${svc.name}` },
    };
    nodes.push(sNode);
    for (const r of svc.rpcs) {
      for (const refName of [r.req, r.res]) {
        const tgt = resolve(refName, pkgName);
        if (tgt) {
          const key = `${sid}->${tgt.id}:${r.name}`;
          if (!seenAssoc.has(key)) {
            seenAssoc.add(key);
            edges.push({ id: prCleanId(`${sid}-${tgt.id}-${r.name}`), type: 'uml.Dependency', from: sid, to: tgt.id, label: r.name, meta: { sourceKey: `proto:rpc-use:${svc.name}.${r.name}->${tgt.id}` } });
          }
        }
      }
    }
  }

  const views = [];
  if (diagram === 'uml.sequence' && services.length) {
    const seqNodes = [{ id: 'client', type: 'uml.Lifeline', label: 'Client', meta: { sourceKey: 'proto:seq:client' } }];
    const seqEdges = [];
    for (const svc of services) {
      const lid = prCleanId(`life-${svc.name}`);
      seqNodes.push({ id: lid, type: 'uml.Lifeline', label: svc.name, meta: { sourceKey: `proto:seq:${svc.name}` } });
      for (const r of svc.rpcs) {
        seqEdges.push({ id: prCleanId(`call-${svc.name}-${r.name}`), type: 'uml.Message', from: 'client', to: lid, label: `${r.name}(${r.req})`, props: { sort: 'call' } });
        seqEdges.push({ id: prCleanId(`ret-${svc.name}-${r.name}`), type: 'uml.Message', from: lid, to: 'client', label: r.res, props: { sort: 'reply' } });
      }
    }
    nodes.push(...seqNodes);
    views.push({ id: options.viewId || 'proto-sequence', diagram: 'uml.sequence', title: `${title} — RPC Flow`, nodeIds: seqNodes.map(n => n.id), edges: seqEdges });
  } else {
    views.push({ id: options.viewId || 'proto-schema', diagram, title, nodeIds: nodes.map(n => n.id) });
  }

  return {
    schemaVersion: 2,
    title,
    root: views[0].id,
    nodes,
    edges,
    views,
  };
}

export { extractProto };
