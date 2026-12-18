function gqCleanId(s) {
  return String(s || '').replace(/->+/g, '-').replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '') || 'gql';
}

function gqStripCommentsAndDocs(sdl) {
  let out = '', i = 0;
  const n = sdl.length;
  while (i < n) {
    if (sdl.startsWith('"""', i)) {
      const end = sdl.indexOf('"""', i + 3);
      i = end < 0 ? n : end + 3;
      out += ' ';
      continue;
    }
    if (sdl[i] === '"') {
      i++;
      while (i < n && sdl[i] !== '"') { if (sdl[i] === '\\') i++; i++; }
      i++;
      out += ' ';
      continue;
    }
    if (sdl[i] === '#') {
      const nl = sdl.indexOf('\n', i);
      i = nl < 0 ? n : nl;
      continue;
    }
    out += sdl[i++];
  }
  return out;
}

function gqParseTypeExpr(raw) {
  const s = String(raw || '').trim();
  const isList = s.includes('[');
  const nonNullOuter = s.endsWith('!');
  const inner = s.replace(/[[\]!]/g, '').trim();
  // A list, even [T!]!, may be empty: its multiplicity is 0..*. The ! marks only say the list and items are not null.
  const mult = isList ? '0..*' : (nonNullOuter ? '1' : '0..1');
  return { baseType: inner, valueType: s, multiplicity: mult, nullable: !nonNullOuter };
}

function gqParseFields(body) {
  const fields = [];
  let i = 0;
  const n = body.length;
  while (i < n) {
    while (i < n && /[\s,]/.test(body[i])) i++;
    if (i >= n) break;
    const nm = /^([A-Za-z_]\w*)/.exec(body.slice(i));
    if (!nm) { i++; continue; }
    const name = nm[1];
    i += name.length;
    while (i < n && /\s/.test(body[i])) i++;
    let argsStr = '';
    if (body[i] === '(') {
      let depth = 1, start = ++i;
      while (i < n && depth > 0) {
        if (body[i] === '(') depth++;
        else if (body[i] === ')') depth--;
        i++;
      }
      argsStr = body.slice(start, i - 1);
      while (i < n && /\s/.test(body[i])) i++;
    }
    if (body[i] !== ':') continue;
    i++;
    while (i < n && /\s/.test(body[i])) i++;
    let typeStart = i;
    // A type ends at a newline, a directive or a comma (one-line bodies: { a: Int, b: String }).
    while (i < n && !/[\n\r@,}]/.test(body[i])) {
      if (/[A-Za-z_]\w*\s*(?:\(|:)/.test(body.slice(i))) {
        if (i > typeStart && /\s/.test(body[i - 1])) break;
      }
      i++;
    }
    const typeExpr = body.slice(typeStart, i).trim();
    // Skip trailing directives like @deprecated(...)
    while (i < n && body[i] !== '\n' && body[i] !== '\r') {
      if (body[i] === '@') {
        i++;
        while (i < n && /[A-Za-z0-9_]/.test(body[i])) i++;
        while (i < n && /\s/.test(body[i])) i++;
        if (body[i] === '(') {
          let d = 1; i++;
          while (i < n && d > 0) { if (body[i] === '(') d++; else if (body[i] === ')') d--; i++; }
        }
      } else break;
    }
    const params = argsStr.trim()
      ? argsStr.split(',').map(p => {
        const c = p.indexOf(':');
        if (c < 0) return { name: p.trim() };
        return { name: p.slice(0, c).trim(), valueType: p.slice(c + 1).trim() };
      })
      : [];
    fields.push({ name, params, ...gqParseTypeExpr(typeExpr) });
  }
  return fields;
}

function extractGraphql(sdl, options = {}) {
  const s = gqStripCommentsAndDocs(String(sdl || ''));
  const diagram = options.diagram || 'uml.class';
  const title = options.title || 'GraphQL Schema';

  const typeMap = new Map();
  const ensureType = (name, kind) => {
    if (!typeMap.has(name)) {
      typeMap.set(name, { name, kind, implements: [], fields: [], literals: [], unionMembers: [] });
    } else if (kind && typeMap.get(name).kind === 'type') {
      typeMap.get(name).kind = kind;
    }
    return typeMap.get(name);
  };

  // Block definitions: type, interface, input, enum
  const blockRe = /(?:^|\s)(extend\s+)?(type|interface|input|enum)\s+([A-Za-z_]\w*)([^{]*)\{/g;
  let m;
  while ((m = blockRe.exec(s))) {
    const kw = m[2], name = m[3], header = m[4] || '';
    let i = blockRe.lastIndex, depth = 1;
    while (i < s.length && depth > 0) {
      if (s[i] === '{') depth++;
      else if (s[i] === '}') depth--;
      i++;
    }
    const body = s.slice(blockRe.lastIndex, i - 1);
    blockRe.lastIndex = i;
    const rec = ensureType(name, kw);
    const implM = /\bimplements\s+([A-Za-z0-9_&\s]+)/.exec(header);
    if (implM) {
      for (const iface of implM[1].split('&').map(x => x.trim()).filter(Boolean)) {
        if (!rec.implements.includes(iface)) rec.implements.push(iface);
      }
    }
    if (kw === 'enum') {
      for (const tok of body.split(/[\s,]+/).map(x => x.trim()).filter(Boolean)) {
        if (!tok.startsWith('@') && !rec.literals.includes(tok)) rec.literals.push(tok);
      }
    } else {
      rec.fields.push(...gqParseFields(body));
    }
  }

  // Union & scalar definitions
  // Members may run over several lines, each led by "|".
  const unionRe = /(?:^|\s)union\s+([A-Za-z_]\w*)(?:\s*@[^{=\n]+)?\s*=\s*(\|?\s*[A-Za-z_]\w*(?:\s*\|\s*[A-Za-z_]\w*)*)/g;
  while ((m = unionRe.exec(s))) {
    const rec = ensureType(m[1], 'union');
    rec.unionMembers = m[2].split('|').map(x => x.trim()).filter(x => /^[A-Za-z_]\w*$/.test(x));
  }
  const scalarRe = /(?:^|\s)scalar\s+([A-Za-z_]\w*)/g;
  while ((m = scalarRe.exec(s))) ensureType(m[1], 'scalar');

  if (diagram === 'data.db-schema' || diagram === 'er') {
    const nodes = [], edges = [];
    for (const rec of typeMap.values()) {
      if (rec.kind === 'scalar' || rec.name === 'Query' || rec.name === 'Mutation' || rec.name === 'Subscription') continue;
      const id = gqCleanId(rec.name);
      const members = rec.fields.map(f => ({
        id: `${id}.${gqCleanId(f.name)}`,
        type: 'er.Column',
        label: f.name,
        props: {
          dataType: f.valueType,
          ...(f.name === 'id' ? { primaryKey: true } : {}),
          ...(f.nullable ? { nullable: true } : {}),
        },
        meta: { sourceKey: `gql:field:${rec.name}.${f.name}` },
      }));
      nodes.push({ id, type: 'er.Entity', label: rec.name, ...(members.length ? { members } : {}), meta: { sourceKey: `gql:type:${rec.name}` } });
    }
    for (const rec of typeMap.values()) {
      const from = gqCleanId(rec.name);
      if (!nodes.some(n => n.id === from)) continue;
      for (const f of rec.fields) {
        const tgt = typeMap.get(f.baseType);
        if (tgt && nodes.some(n => n.id === gqCleanId(tgt.name))) {
          edges.push({
            id: gqCleanId(`${from}-${tgt.name}-${f.name}`),
            type: 'er.Relationship',
            from,
            to: gqCleanId(tgt.name),
            label: f.name,
            props: { identifying: false, ends: { from: { multiplicity: '1' }, to: { multiplicity: f.multiplicity } } },
            meta: { sourceKey: `gql:rel:${rec.name}.${f.name}->${tgt.name}` },
          });
        }
      }
    }
    const vid = options.viewId || 'graphql-schema';
    return { schemaVersion: 2, title, root: vid, nodes, edges, views: [{ id: vid, diagram, title, nodeIds: nodes.map(n => n.id) }] };
  }

  const nodes = [], edges = [];
  for (const rec of typeMap.values()) {
    const id = gqCleanId(rec.name);
    const umlType = rec.kind === 'interface' ? 'uml.Interface' : rec.kind === 'enum' ? 'uml.Enumeration' : rec.kind === 'scalar' ? 'uml.DataType' : 'uml.Class';
    const members = [];
    if (rec.kind === 'enum') {
      for (const lit of rec.literals) members.push({ id: `${id}.${lit}`, type: 'uml.EnumerationLiteral', label: lit });
    } else {
      for (const f of rec.fields) {
        if (f.params.length) {
          members.push({
            id: `${id}.${gqCleanId(f.name)}`,
            type: 'uml.Operation',
            label: f.name,
            props: { parameters: f.params, returnType: f.valueType },
            meta: { sourceKey: `gql:field:${rec.name}.${f.name}` },
          });
        } else {
          members.push({
            id: `${id}.${gqCleanId(f.name)}`,
            type: 'uml.Property',
            label: f.name,
            props: { valueType: f.valueType, multiplicity: f.multiplicity },
            meta: { sourceKey: `gql:field:${rec.name}.${f.name}` },
          });
        }
      }
    }
    const props = rec.kind === 'input' ? { stereotypes: ['input'] } : rec.kind === 'union' ? { stereotypes: ['union'] } : undefined;
    nodes.push({
      id,
      type: umlType,
      label: rec.name,
      ...(props ? { props } : {}),
      ...(members.length ? { members } : {}),
      meta: { sourceKey: `gql:type:${rec.name}` },
    });
  }

  const seenEdges = new Set();
  for (const rec of typeMap.values()) {
    const from = gqCleanId(rec.name);
    for (const iface of rec.implements) {
      if (typeMap.has(iface)) {
        const eid = `${from}-impl-${gqCleanId(iface)}`;
        edges.push({ id: eid, type: 'uml.InterfaceRealization', from, to: gqCleanId(iface), meta: { sourceKey: `gql:impl:${rec.name}->${iface}` } });
      }
    }
    for (const u of rec.unionMembers) {
      if (typeMap.has(u)) {
        edges.push({ id: `${from}-union-${gqCleanId(u)}`, type: 'uml.Dependency', from, to: gqCleanId(u), label: 'union', meta: { sourceKey: `gql:union:${rec.name}->${u}` } });
      }
    }
    for (const f of rec.fields) {
      const tgt = typeMap.get(f.baseType);
      if (tgt && tgt.kind !== 'scalar') {
        const to = gqCleanId(tgt.name);
        const key = `${from}->${to}:${f.name}`;
        if (seenEdges.has(key)) continue;
        seenEdges.add(key);
        edges.push({
          id: gqCleanId(`${from}-${to}-${f.name}`),
          type: 'uml.Association',
          from,
          to,
          label: f.name,
          props: { ends: { to: { multiplicity: f.multiplicity, navigable: true } } },
          meta: { sourceKey: `gql:assoc:${rec.name}.${f.name}->${tgt.name}` },
        });
      }
    }
  }

  const vid = options.viewId || 'graphql-schema';
  return {
    schemaVersion: 2,
    title,
    root: vid,
    nodes,
    edges,
    views: [{ id: vid, diagram, title, nodeIds: nodes.map(n => n.id) }],
  };
}

export { extractGraphql };
