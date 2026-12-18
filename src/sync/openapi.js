const OA_OBJ = x => x !== null && typeof x === 'object' && !Array.isArray(x);

function oaCleanId(s) {
  return String(s || '').replace(/->+/g, '-').replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '') || 'api';
}

function oaUnquote(s) {
  const t = s.trim();
  if (!t || t === '~' || t === 'null') return null;
  if (t === 'true') return true;
  if (t === 'false') return false;
  if (/^-?\d+(?:\.\d+)?$/.test(t)) return Number(t);
  if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) return t.slice(1, -1);
  if (t.startsWith('[') && t.endsWith(']')) return t.slice(1, -1).split(',').map(x => oaUnquote(x)).filter(x => x !== null && x !== '');
  return t;
}

// Where a mapping key ends: after a quoted key the colon must follow the closing quote (spaces or tabs between
// allowed), so "a:b": x keys on a:b and "/pets" : on /pets.
function oaKeyColon(t) {
  const q = t[0];
  if (q !== '"' && q !== "'") return t.indexOf(':');
  for (let i = 1; i < t.length; i++) {
    if (q === '"' && t[i] === '\\') { i++; continue; }
    if (t[i] !== q) continue;
    if (q === "'" && t[i + 1] === "'") { i++; continue; }
    let j = i + 1;
    while (t[j] === ' ' || t[j] === '\t') j++;
    return t[j] === ':' ? j : -1;
  }
  return -1;
}

function oaParseYaml(text) {
  const stripCmt = line => {
    let q = '';
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (q) { if (c === '\\') i++; else if (c === q) q = ''; }
      else if (c === '"' || c === "'") q = c;
      else if (c === '#' && (i === 0 || /\s/.test(line[i - 1]))) return line.slice(0, i);
    }
    return line;
  };
  const lines = String(text || '').split(/\r\n?|\n/).map(stripCmt).filter(l => l.trim() !== '' && l.trim() !== '---');
  if (!lines.length) return {};
  const parseNode = (idx, minInd) => {
    if (idx >= lines.length) return [null, idx];
    const line = lines[idx], ind = line.search(/\S/);
    if (ind < minInd) return [null, idx];
    const tr = line.slice(ind);
    if (tr.startsWith('- ') || tr === '-') {
      const arr = [];
      while (idx < lines.length) {
        const l = lines[idx], i0 = l.search(/\S/);
        if (i0 !== ind) break;
        const t0 = l.slice(i0);
        if (!t0.startsWith('- ') && t0 !== '-') break;
        const rest = t0.slice(1).trim();
        if (!rest) { const [v, nx] = parseNode(idx + 1, ind + 1); arr.push(v); idx = nx; }
        else if ((rest.includes(':') && /^[^"':]+:\s*/.test(rest)) || (/^["']/.test(rest) && oaKeyColon(rest) > 0)) {
          const saved = lines[idx];
          lines[idx] = ' '.repeat(ind + 2) + rest;
          const [obj, nx] = parseNode(idx, ind + 2);
          lines[idx] = saved;
          arr.push(obj);
          idx = nx;
        } else { arr.push(oaUnquote(rest)); idx++; }
      }
      return [arr, idx];
    }
    const obj = {};
    while (idx < lines.length) {
      const l = lines[idx], i0 = l.search(/\S/);
      if (i0 < ind) break;
      if (i0 > ind) { idx++; continue; }
      const t0 = l.slice(i0);
      if (t0.startsWith('- ')) break;
      const c = oaKeyColon(t0);
      if (c < 0) { idx++; continue; }
      const key = String(oaUnquote(t0.slice(0, c)));
      const rest = t0.slice(c + 1).trim();
      if (!rest) {
        const nl = lines[idx + 1], ni = nl ? nl.search(/\S/) : -1;
        if (ni > ind || (ni === ind && nl.slice(ni).startsWith('- '))) {
          const [v, nx] = parseNode(idx + 1, ni);
          obj[key] = v;
          idx = nx;
        } else { obj[key] = {}; idx++; }
      } else { obj[key] = oaUnquote(rest); idx++; }
    }
    return [obj, idx];
  };
  return parseNode(0, 0)[0] || {};
}

function oaRefName(ref) {
  if (typeof ref !== 'string') return null;
  const parts = ref.split('/');
  return parts[parts.length - 1] || null;
}

function oaPropType(prop) {
  if (!OA_OBJ(prop)) return 'any';
  if (prop.$ref) return oaRefName(prop.$ref) || 'object';
  if (prop.type === 'array') return `${oaPropType(prop.items)}[]`;
  if (Array.isArray(prop.type)) return prop.type.filter(t => t !== 'null').join(' | ') || 'any';
  return prop.format ? `${prop.type || 'string'}<${prop.format}>` : (prop.type || 'object');
}

function extractOpenApi(spec, options = {}) {
  let doc = spec;
  if (typeof spec === 'string') {
    const s = spec.trim();
    if (s.startsWith('{')) { try { doc = JSON.parse(s); } catch { doc = {}; } }
    else doc = oaParseYaml(s);
  }
  if (!OA_OBJ(doc)) doc = {};
  const info = OA_OBJ(doc.info) ? doc.info : {};
  const title = options.title || info.title || 'OpenAPI Service';
  const want = options.diagram || 'c4.component';

  const nodes = [], edges = [], views = [];
  const schemas = OA_OBJ(doc.components && doc.components.schemas) ? doc.components.schemas : OA_OBJ(doc.definitions) ? doc.definitions : {};
  const paths = OA_OBJ(doc.paths) ? doc.paths : {};
  const secSchemes = OA_OBJ(doc.components && doc.components.securitySchemes) ? doc.components.securitySchemes : {};

  // 1. C4 Component view (SoftwareSystem owner + API Container + tag Components + schema models)
  const c4Ids = [];
  const sysId = oaCleanId(`sys-${info.title || 'gateway'}`);
  nodes.push({ id: sysId, type: 'c4.SoftwareSystem', label: title, props: { description: info.description || `${title} system` }, meta: { sourceKey: 'openapi:system' } });
  const apiId = oaCleanId(`api-${info.title || 'gateway'}`);
  nodes.push({ id: apiId, type: 'c4.Container', label: title, parent: sysId, props: { technology: `OpenAPI ${doc.openapi || doc.swagger || '3.0'}`, description: info.description || `${title} API container` }, meta: { sourceKey: 'openapi:root' } });
  const tagNodes = new Map(), rbacResources = new Map(), schemaNodes = new Map();

  for (const [sName, sDef] of Object.entries(schemas)) {
    if (!OA_OBJ(sDef)) continue;
    const isEnum = Array.isArray(sDef.enum);
    const id = oaCleanId(`schema-${sName}`);
    const members = [];
    if (isEnum) {
      for (const lit of sDef.enum) members.push({ id: `${id}.${oaCleanId(lit)}`, type: 'uml.EnumerationLiteral', label: String(lit) });
    } else if (OA_OBJ(sDef.properties)) {
      const reqSet = new Set(Array.isArray(sDef.required) ? sDef.required : []);
      for (const [pName, pDef] of Object.entries(sDef.properties)) {
        const vt = oaPropType(pDef);
        const mult = reqSet.has(pName) ? '1' : '0..1';
        members.push({
          id: `${id}.${oaCleanId(pName)}`,
          type: 'uml.Property',
          label: pName,
          props: { valueType: vt, multiplicity: mult },
          meta: { sourceKey: `openapi:prop:${sName}.${pName}` },
        });
      }
    }
    const clsNode = {
      id,
      type: isEnum ? 'uml.Enumeration' : 'uml.Class',
      label: sName,
      ...(members.length ? { members } : {}),
      meta: { sourceKey: `openapi:schema:${sName}` },
    };
    schemaNodes.set(sName, clsNode);
    nodes.push(clsNode);
  }

  // Schema associations / allOf inheritance
  const seenAssoc = new Set();
  for (const [sName, sDef] of Object.entries(schemas)) {
    if (!OA_OBJ(sDef)) continue;
    const fromNode = schemaNodes.get(sName);
    if (!fromNode) continue;
    if (Array.isArray(sDef.allOf)) {
      for (const sub of sDef.allOf) {
        const ref = sub && oaRefName(sub.$ref);
        const tgt = ref && schemaNodes.get(ref);
        if (tgt) {
          edges.push({ id: `${fromNode.id}-ext-${tgt.id}`, type: 'uml.Generalization', from: fromNode.id, to: tgt.id, meta: { sourceKey: `openapi:gen:${sName}->${ref}` } });
        }
      }
    }
    if (OA_OBJ(sDef.properties)) {
      for (const [pName, pDef] of Object.entries(sDef.properties)) {
        const ref = (pDef && oaRefName(pDef.$ref)) || (pDef && pDef.items && oaRefName(pDef.items.$ref));
        const tgt = ref && schemaNodes.get(ref);
        if (tgt && !seenAssoc.has(`${fromNode.id}->${tgt.id}:${pName}`)) {
          seenAssoc.add(`${fromNode.id}->${tgt.id}:${pName}`);
          edges.push({
            id: oaCleanId(`${fromNode.id}-${tgt.id}-${pName}`),
            type: 'uml.Association',
            from: fromNode.id,
            to: tgt.id,
            label: pName,
            props: { ends: { to: { multiplicity: pDef.type === 'array' ? '0..*' : '0..1' } } },
            meta: { sourceKey: `openapi:assoc:${sName}.${pName}->${ref}` },
          });
        }
      }
    }
  }

  // Endpoints -> C4 components + RBAC permissions
  const rbacRoles = new Map(), rbacEdges = [], usedPermIds = new Set();
  const methods = ['get', 'post', 'put', 'patch', 'delete', 'options', 'head'];
  for (const [pathStr, pathItem] of Object.entries(paths)) {
    if (!OA_OBJ(pathItem)) continue;
    for (const m of methods) {
      const op = pathItem[m];
      if (!OA_OBJ(op)) continue;
      const tag = Array.isArray(op.tags) && op.tags[0] ? String(op.tags[0]) : pathStr.split('/').filter(Boolean)[0] || 'default';
      if (!tagNodes.has(tag)) {
        const cid = oaCleanId(`comp-${tag}`);
        const comp = {
          id: cid,
          type: 'c4.Component',
          label: tag,
          parent: apiId,
          props: { technology: 'REST Controller', description: op.summary || `${tag} endpoints` },
          meta: { sourceKey: `openapi:tag:${tag}` },
        };
        tagNodes.set(tag, comp);
        nodes.push(comp);
        c4Ids.push(cid);

        const resId = oaCleanId(`res-${tag}`);
        const resNode = {
          id: resId,
          type: 'ea.Resource',
          label: tag,
          props: { classification: 'API' },
          meta: { sourceKey: `openapi:resource:${tag}` },
        };
        rbacResources.set(tag, resNode);
        nodes.push(resNode);
      }
      const comp = tagNodes.get(tag);
      const resNode = rbacResources.get(tag);
      const opKey = `${m.toUpperCase()} ${pathStr}`;
      // Link component to referenced request/response schemas (cross-diagram trace uses uml.Dependency to avoid c4-relationship mismatch)
      const refs = new Set();
      const scanRefs = o => {
        if (!OA_OBJ(o)) { if (Array.isArray(o)) o.forEach(scanRefs); return; }
        if (o.$ref) { const r = oaRefName(o.$ref); if (r) refs.add(r); }
        for (const v of Object.values(o)) scanRefs(v);
      };
      scanRefs(op.requestBody);
      scanRefs(op.responses);
      for (const r of refs) {
        const sn = schemaNodes.get(r);
        if (sn && !seenAssoc.has(`${comp.id}->${sn.id}`)) {
          seenAssoc.add(`${comp.id}->${sn.id}`);
          edges.push({ id: oaCleanId(`${comp.id}-${sn.id}`), type: 'uml.Dependency', from: comp.id, to: sn.id, label: op.operationId || opKey, meta: { sourceKey: `openapi:use:${tag}->${r}` } });
        }
      }
      // RBAC scopes / roles -> ea.Subject -> ea.Resource
      const secList = Array.isArray(op.security) ? op.security : Array.isArray(doc.security) ? doc.security : [];
      const roles = new Set(Array.isArray(op['x-roles']) ? op['x-roles'] : []);
      for (const sObj of secList) {
        if (!OA_OBJ(sObj)) continue;
        for (const [schemeName, scopes] of Object.entries(sObj)) {
          if (Array.isArray(scopes) && scopes.length) scopes.forEach(sc => roles.add(String(sc)));
          else roles.add(schemeName);
        }
      }
      for (const role of roles) {
        if (!rbacRoles.has(role)) {
          const rid = oaCleanId(`role-${role}`);
          const rn = { id: rid, type: 'ea.Subject', label: role, props: { scope: 'api' }, meta: { sourceKey: `openapi:role:${role}` } };
          rbacRoles.set(role, rn);
          nodes.push(rn);
        }
        const rn = rbacRoles.get(role);
        // One permission per role and operation: the id carries the path, so two GETs on one resource stay apart.
        let pid = oaCleanId(`${rn.id}-${m}${pathStr}`);
        for (let n = 2; usedPermIds.has(pid); n++) pid = oaCleanId(`${rn.id}-${m}${pathStr}`) + `~${n}`;
        usedPermIds.add(pid);
        rbacEdges.push({
          id: pid,
          type: 'ea.Permission',
          from: rn.id,
          to: resNode.id,
          label: opKey,
          props: { effect: 'allow', actions: m.toUpperCase() },
          meta: { sourceKey: `openapi:perm:${role}->${opKey}` },
        });
      }
    }
  }
  for (const [sName] of Object.entries(secSchemes)) {
    if (!rbacRoles.has(sName)) {
      const rid = oaCleanId(`role-${sName}`);
      const rn = { id: rid, type: 'ea.Subject', label: sName, props: { scope: 'scheme' }, meta: { sourceKey: `openapi:scheme:${sName}` } };
      rbacRoles.set(sName, rn);
      nodes.push(rn);
    }
  }
  edges.push(...rbacEdges);

  const schemaIds = [...schemaNodes.values()].map(n => n.id);
  const compIds = [apiId, ...c4Ids];
  const rbacIds = [...[...rbacRoles.values()].map(n => n.id), ...[...rbacResources.values()].map(n => n.id)];

  if (want === 'all' || want === 'c4.component') {
    views.push({ id: 'api-components', diagram: 'c4.component', subject: apiId, title: `${title} — Components`, nodeIds: compIds });
  }
  if (want === 'all' || want === 'uml.class' || schemaIds.length) {
    views.push({ id: 'api-schemas', diagram: 'uml.class', title: `${title} — Schemas`, nodeIds: schemaIds });
  }
  if (want === 'all' || want === 'ea.rbac-matrix' || rbacRoles.size) {
    views.push({ id: 'api-rbac', diagram: 'ea.rbac-matrix', title: `${title} — RBAC Matrix`, nodeIds: rbacIds });
  }
  if (!views.length) views.push({ id: 'api-components', diagram: want, title, nodeIds: compIds });

  const primary = views.find(v => v.diagram === want) || views[0];
  return {
    schemaVersion: 2,
    title,
    root: primary.id,
    nodes,
    edges,
    views,
  };
}

export { extractOpenApi };
