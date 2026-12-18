const KH_OBJ = x => x !== null && typeof x === 'object' && !Array.isArray(x);

// an id from a resource's words: "->" and any run of other characters but word ones, "." and "-" as one "-" (a "--" the
// name holds is kept, so a--b and a-b stay two ids); two resources whose words still give one id are numbered ~2, ~3...
function khCleanId(s) {
  return String(s || '').replace(/->+/g, '-').replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '') || 'k8s';
}

function khUnquoteScalar(s) {
  const t = s.trim();
  if (!t || t === '~' || t === 'null') return null;
  if (t === 'true') return true;
  if (t === 'false') return false;
  if (/^-?\d+(?:\.\d+)?$/.test(t)) return Number(t);
  if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) return t.slice(1, -1);
  if (t.startsWith('[') && t.endsWith(']')) {
    return t.slice(1, -1).split(',').map(x => khUnquoteScalar(x)).filter(x => x !== null && x !== '');
  }
  return t;
}

function khStripComment(line) {
  let q = '';
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '\\') i++; else if (c === q) q = ''; }
    else if (c === '"' || c === "'") q = c;
    else if (c === '#' && (i === 0 || /\s/.test(line[i - 1]))) return line.slice(0, i);
  }
  return line;
}

// Where a mapping key ends: after a quoted key the colon must follow the closing quote (spaces or tabs between
// allowed), so "a:b": x keys on a:b and "/pets" : on /pets.
function khKeyColon(t) {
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

function khParseYamlDocs(text) {
  const docs = String(text || '').split(/^\s*---\s*$/m);
  const out = [];
  for (const docText of docs) {
    const lines = docText.split(/\r\n?|\n/).map(khStripComment).filter(l => l.trim() !== '');
    if (!lines.length) continue;
    const parseNode = (idx, minIndent) => {
      if (idx >= lines.length) return [null, idx];
      const line = lines[idx], indent = line.search(/\S/);
      if (indent < minIndent) return [null, idx];
      const trimmed = line.slice(indent);
      if (trimmed.startsWith('- ') || trimmed === '-') {
        const arr = [];
        while (idx < lines.length) {
          const l = lines[idx], ind = l.search(/\S/);
          if (ind !== indent) break;
          const tr = l.slice(ind);
          if (!tr.startsWith('- ') && tr !== '-') break;
          const rest = tr.slice(1).trim();
          if (!rest) {
            const [val, next] = parseNode(idx + 1, indent + 1);
            arr.push(val);
            idx = next;
          } else if ((/^[^"':]+:\s*(?:$|[^/])/.test(rest) && rest.includes(':')) || (/^["']/.test(rest) && khKeyColon(rest) > 0)) {
            // Inline mapping item starting on `- key: val`
            const synth = ' '.repeat(indent + 2) + rest;
            const saved = lines[idx];
            lines[idx] = synth;
            const [obj, next] = parseNode(idx, indent + 2);
            lines[idx] = saved;
            arr.push(obj);
            idx = next;
          } else {
            arr.push(khUnquoteScalar(rest));
            idx++;
          }
        }
        return [arr, idx];
      }
      const obj = {};
      while (idx < lines.length) {
        const l = lines[idx], ind = l.search(/\S/);
        if (ind < indent) break;
        if (ind > indent) { idx++; continue; }
        const tr = l.slice(ind);
        if (tr.startsWith('- ')) break;
        const c = khKeyColon(tr);
        if (c < 0) { idx++; continue; }
        const key = khUnquoteScalar(tr.slice(0, c));
        const rest = tr.slice(c + 1).trim();
        if (rest === '|' || rest === '>') {
          const parts = [];
          idx++;
          while (idx < lines.length && lines[idx].search(/\S/) > indent) {
            parts.push(lines[idx].trim());
            idx++;
          }
          obj[String(key)] = parts.join(rest === '|' ? '\n' : ' ');
        } else if (!rest) {
          const nextLine = lines[idx + 1];
          const nextInd = nextLine ? nextLine.search(/\S/) : -1;
          if (nextInd > indent || (nextInd === indent && nextLine.slice(nextInd).startsWith('- '))) {
            const [val, next] = parseNode(idx + 1, nextInd);
            obj[String(key)] = val;
            idx = next;
          } else {
            obj[String(key)] = null;
            idx++;
          }
        } else {
          obj[String(key)] = khUnquoteScalar(rest);
          idx++;
        }
      }
      return [obj, idx];
    };
    const [parsed] = parseNode(0, 0);
    if (parsed != null) out.push(parsed);
  }
  return out;
}

function khRenderHelmTemplate(tpl, ctx) {
  return String(tpl || '').replace(/\{\{-?\s*([^}]+?)\s*-?\}\}/g, (_, expr) => {
    const clean = expr.split('|')[0].trim();
    if (clean === '.Release.Name') return ctx.release || 'release';
    if (clean === '.Release.Namespace') return ctx.namespace || 'default';
    if (clean === '.Chart.Name') return ctx.chartName || 'chart';
    if (clean.startsWith('.Values.')) {
      const path = clean.slice(8).split('.');
      let cur = ctx.values;
      for (const k of path) cur = KH_OBJ(cur) ? cur[k] : undefined;
      return cur != null ? String(cur) : path.at(-1);
    }
    // a named template, as charts name theirs: *.fullname is the release, *.name the chart, any other its last segment
    const named = /^(?:include|template)\s+"([^"]*)"/.exec(clean);
    if (named) {
      const seg = named[1].split('.').filter(Boolean).at(-1) || '';
      if (seg === 'fullname') return ctx.release || 'release';
      if (seg === 'name') return ctx.chartName || 'chart';
      return seg;
    }
    return '';
  });
}

function khMatchSelector(sel, labels) {
  if (!KH_OBJ(sel) || !KH_OBJ(labels)) return false;
  const entries = Object.entries(sel);
  return entries.length > 0 && entries.every(([k, v]) => String(labels[k]) === String(v));
}

function extractK8sHelm(input, options = {}) {
  const resources = [];
  let chartName = '', defaultNs = '';

  const addParsed = obj => {
    if (!obj) return;
    if (Array.isArray(obj)) { for (const x of obj) addParsed(x); return; }
    if (!KH_OBJ(obj)) return;
    if (Array.isArray(obj.items)) { for (const x of obj.items) addParsed(x); return; }
    if (obj.kind && obj.metadata) resources.push(obj);
  };

  if (typeof input === 'string') {
    const t = input.trim();
    if (t.startsWith('{') || t.startsWith('[')) {
      try { addParsed(JSON.parse(t)); } catch { for (const d of khParseYamlDocs(t)) addParsed(d); }
    } else {
      for (const d of khParseYamlDocs(t)) addParsed(d);
    }
  } else if (KH_OBJ(input)) {
    if (input.kind || Array.isArray(input.items)) {
      addParsed(input);
    } else {
      const files = KH_OBJ(input.files) ? input.files : input;
      let values = KH_OBJ(input.values) ? input.values : {};
      if (typeof files['values.yaml'] === 'string') values = khParseYamlDocs(files['values.yaml'])[0] || values;
      if (typeof files['Chart.yaml'] === 'string') {
        const ch = khParseYamlDocs(files['Chart.yaml'])[0];
        if (ch && ch.name) chartName = String(ch.name);
      }
      if (typeof files['kustomization.yaml'] === 'string') {
        const kz = khParseYamlDocs(files['kustomization.yaml'])[0];
        if (kz && kz.namespace) defaultNs = String(kz.namespace);
      }
      const ctx = { release: options.release || chartName || 'app', namespace: defaultNs || 'default', chartName: chartName || 'app', values };
      for (const [fname, content] of Object.entries(files)) {
        if (fname === 'Chart.yaml' || fname === 'values.yaml' || fname === 'kustomization.yaml') continue;
        if (typeof content === 'string') {
          const rendered = content.includes('{{') ? khRenderHelmTemplate(content, ctx) : content;
          if (rendered.trim().startsWith('{')) { try { addParsed(JSON.parse(rendered)); continue; } catch {} }
          for (const d of khParseYamlDocs(rendered)) addParsed(d);
        } else {
          addParsed(content);
        }
      }
    }
  }

  const nodes = [], edges = [], byId = new Map(), nsMap = new Map(), byRes = new Map();
  const workloads = [], services = [], ingresses = [];
  // a node's id: its words' id, or that id ~2, ~3... when another node holds it
  const freeId = base => { let id = base; for (let k = 2; byId.has(id); k++) id = `${base}~${k}`; return id; };

  const ensureNs = nsName => {
    const ns = nsName || defaultNs || 'default';
    if (!nsMap.has(ns)) {
      const n = { id: freeId(khCleanId(`ns-${ns}`)), type: 'k8s.Namespace', label: ns, meta: { sourceKey: `k8s:Namespace:${ns}` } };
      nsMap.set(ns, n);
      nodes.push(n);
      byId.set(n.id, n);
    }
    return nsMap.get(ns);
  };

  for (const r of resources) {
    const kind = String(r.kind), meta = r.metadata || {}, name = String(meta.name || kind.toLowerCase());
    if (kind === 'Namespace') { ensureNs(name); continue; }
    const ns = meta.namespace || defaultNs || 'default';
    const nsNode = ensureNs(ns);
    // the same resource twice is one node; two resources whose words give one id are two nodes, the later numbered
    const resKey = `${ns}\u0000${kind.toLowerCase()}\u0000${name}`;
    const known = byRes.get(resKey);
    const id = known ? known.id : freeId(khCleanId(`${ns}-${kind.toLowerCase()}-${name}`));
    const sourceKey = `k8s:${kind}:${ns}/${name}`;
    const spec = KH_OBJ(r.spec) ? r.spec : {};
    const node = {
      id,
      type: `k8s.${kind}`,
      label: name,
      parent: nsNode.id,
      props: {
        namespace: ns,
        kind,
        ...(spec.replicas != null ? { replicas: spec.replicas } : {}),
        ...(spec.type ? { serviceType: spec.type } : {}),
      },
      meta: { sourceKey },
    };
    if (!known) {
      byId.set(id, node);
      byRes.set(resKey, node);
      nodes.push(node);
    }
    if (['Deployment', 'StatefulSet', 'DaemonSet', 'Job', 'CronJob', 'Pod'].includes(kind)) {
      // A CronJob's pod template sits one level deeper, under its job template.
      const jobSpec = kind === 'CronJob' && KH_OBJ(spec.jobTemplate) && KH_OBJ(spec.jobTemplate.spec) ? spec.jobTemplate.spec : spec;
      const tpl = kind === 'Pod' ? r : (jobSpec.template || {});
      const labels = (tpl.metadata && tpl.metadata.labels) || meta.labels || {};
      const podSpec = (tpl.spec || spec || {});
      workloads.push({ node, ns, labels, podSpec });
    } else if (kind === 'Service') {
      services.push({ node, ns, name, selector: spec.selector || {} });
    } else if (kind === 'Ingress') {
      ingresses.push({ node, ns, spec });
    }
  }

  const seenE = new Set(), usedEdgeIds = new Set();
  const addEdge = (from, to, label) => {
    if (!from || !to || from === to) return;
    const key = `${from}->${to}`;
    if (seenE.has(key)) return;
    seenE.add(key);
    // Ids may hold "-" themselves (a + b-c vs a-b + c): number a colliding id.
    let eid = `${from}-${to}`;
    for (let k = 2; usedEdgeIds.has(eid); k++) eid = `${from}-${to}~${k}`;
    usedEdgeIds.add(eid);
    edges.push({
      id: eid,
      type: 'k8s.Route',
      from,
      to,
      ...(label ? { label } : {}),
      meta: { sourceKey: `k8s:edge:${key}` },
    });
  };

  // Service -> Workload
  for (const svc of services) {
    for (const wl of workloads) {
      if (svc.ns === wl.ns && khMatchSelector(svc.selector, wl.labels)) {
        addEdge(svc.node.id, wl.node.id, 'selects');
      }
    }
  }

  // Ingress -> Service
  for (const ing of ingresses) {
    const rules = Array.isArray(ing.spec.rules) ? ing.spec.rules : [];
    for (const rule of rules) {
      const paths = Array.isArray(rule && rule.http && rule.http.paths) ? rule.http.paths : [];
      for (const p of paths) {
        const svcName = (p.backend && p.backend.service && p.backend.service.name) || (p.backend && p.backend.serviceName);
        if (!svcName) continue;
        const target = services.find(s => s.ns === ing.ns && s.name === svcName);
        if (target) addEdge(ing.node.id, target.node.id, p.path || 'routes');
      }
    }
  }

  // Workload -> ConfigMap / Secret / PVC / ServiceAccount
  const findRes = (ns, kind, name) => byRes.get(`${ns}\u0000${kind.toLowerCase()}\u0000${name}`);
  for (const wl of workloads) {
    const ps = wl.podSpec;
    if (ps.serviceAccountName) {
      const sa = findRes(wl.ns, 'ServiceAccount', ps.serviceAccountName);
      if (sa) addEdge(wl.node.id, sa.id, 'uses');
    }
    for (const v of Array.isArray(ps.volumes) ? ps.volumes : []) {
      if (v.configMap && v.configMap.name) {
        const cm = findRes(wl.ns, 'ConfigMap', v.configMap.name);
        if (cm) addEdge(wl.node.id, cm.id, 'mounts');
      }
      if (v.secret && v.secret.secretName) {
        const sec = findRes(wl.ns, 'Secret', v.secret.secretName);
        if (sec) addEdge(wl.node.id, sec.id, 'mounts');
      }
      if (v.persistentVolumeClaim && v.persistentVolumeClaim.claimName) {
        const pvc = findRes(wl.ns, 'PersistentVolumeClaim', v.persistentVolumeClaim.claimName);
        if (pvc) addEdge(wl.node.id, pvc.id, 'claims');
      }
    }
    for (const c of Array.isArray(ps.containers) ? ps.containers : []) {
      for (const ef of Array.isArray(c.envFrom) ? c.envFrom : []) {
        if (ef.configMapRef && ef.configMapRef.name) {
          const cm = findRes(wl.ns, 'ConfigMap', ef.configMapRef.name);
          if (cm) addEdge(wl.node.id, cm.id, 'env');
        }
        if (ef.secretRef && ef.secretRef.name) {
          const sec = findRes(wl.ns, 'Secret', ef.secretRef.name);
          if (sec) addEdge(wl.node.id, sec.id, 'env');
        }
      }
    }
  }

  const title = options.title || chartName || 'Kubernetes Workload';
  const vid = options.viewId || 'k8s-infra';
  return {
    schemaVersion: 2,
    title,
    root: vid,
    nodes,
    edges,
    views: [{ id: vid, diagram: 'infra.k8s', title, nodeIds: nodes.map(n => n.id) }],
  };
}

export { extractK8sHelm };
