import { _um } from './umlimator-core.min.js';
const { migrate, canon, canonDeep, jsonText, labelOr, elName, oneNamed, isGone, labelProblem, markedCopy, propTextProblems, versionProblem, typedProblems, lineNames, namesOf, listOf, unreadable, copyOf, tooBigList, hasBadList, textOf, nameTable, usedIds, isTypedModel, normalizeGrid, registerDiagramType, loadDiagramPack, loadSubsystem, diagramOf, kindWord, untypedKind, untypedLine, aWord, aKind, countOf, drawnKind, propRefs, idTable, TYPED, ownNodes, everyOwn, heldBy, ownGuard, validatePass, withValidatePass, passCtx, CONTROLS_FOR_TYPE, warn, held, history, references, apply, trimDash, measureText, measured, esc, XML_BAD, inline, md, firstSentence, unstop, mdPlain, spanCounts, textW, widest, brLines, linesW, sansW, hostMeasure, graphemeEnds, firstGrapheme, joinWords, wrapLines, wrap2, clauseFit, fit, lastOk, glyph, EDGE_BREAK, EDGE_LH, markShape, num, r2, accentRing, boxOut, portsOn, sidePorts, SHAPE, SHAPE_NAMES, shapeOf, cardLook, tabAfter, boxTabAt, tabLine, drawnPts, trimLine, roundPath, svgOf, BARY_SWEEPS, ROW_SWEEPS, FLOW_MIN, FLOW_CAP, FLOW_WAYS, FAN_IN, FAN_TRIES, CROSS_CAP, OUTSIDE_TRIES, SCORE_WEIGHTS, LABEL_PASSES, BRANCH_BALANCE, STABLE_SLACK, STABLE_WEIGHTS, SNAKE_AT, SNAKE_SLACK, SHUT_BOXES, boxPassType, throughBoxes, onBorder, detour, behind, boxClash, boxThroughIssues, routeAudit, overlapIssues, throughIssues, leaveIssues, setDefaultLayoutRunner, registerLayoutEngine, getLayoutEngine, listLayoutEngines, runLayeredLod, KIND, MAPK, ALIAS, hasKey, kindOf, SIGIL, NOTED, plainViews, WIRES, badgesOf, toneOf, tabW, boxTitleW, mapTabs, mapNodeW, layout, check, edgeRefIds, lodGeo, layoutAsync } = _um;
import { normalizeObserved } from './umlimator-analysis.min.js';
const { extractTerraform } = (() => {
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
return { extractTerraform };
})();
const { extractK8sHelm } = (() => {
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
return { extractK8sHelm };
})();
const { extractOpenApi } = (() => {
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
return { extractOpenApi };
})();
const { extractAsyncApi } = (() => {
const AA_OBJ = x => x !== null && typeof x === 'object' && !Array.isArray(x);

function aaCleanId(s) {
  return String(s || '').replace(/->+/g, '-').replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '') || 'async';
}

function aaUnquote(s) {
  const t = s.trim();
  if (!t || t === '~' || t === 'null') return null;
  if (t === 'true') return true;
  if (t === 'false') return false;
  if (/^-?\d+(?:\.\d+)?$/.test(t)) return Number(t);
  if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) return t.slice(1, -1);
  return t;
}

// Where a mapping key ends: after a quoted key the colon must follow the closing quote (spaces or tabs between
// allowed), so "a:b": x keys on a:b and "/pets" : on /pets.
function aaKeyColon(t) {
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

function aaParseYaml(text) {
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
        else if ((rest.includes(':') && /^[^"':]+:\s*/.test(rest)) || (/^["']/.test(rest) && aaKeyColon(rest) > 0)) {
          const saved = lines[idx];
          lines[idx] = ' '.repeat(ind + 2) + rest;
          const [obj, nx] = parseNode(idx, ind + 2);
          lines[idx] = saved;
          arr.push(obj);
          idx = nx;
        } else { arr.push(aaUnquote(rest)); idx++; }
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
      const c = aaKeyColon(t0);
      if (c < 0) { idx++; continue; }
      const key = String(aaUnquote(t0.slice(0, c)));
      const rest = t0.slice(c + 1).trim();
      if (!rest) {
        const nl = lines[idx + 1], ni = nl ? nl.search(/\S/) : -1;
        if (ni > ind || (ni === ind && nl.slice(ni).startsWith('- '))) {
          const [v, nx] = parseNode(idx + 1, ni);
          obj[key] = v;
          idx = nx;
        } else { obj[key] = {}; idx++; }
      } else { obj[key] = aaUnquote(rest); idx++; }
    }
    return [obj, idx];
  };
  return parseNode(0, 0)[0] || {};
}

function aaRefName(ref) {
  if (typeof ref !== 'string') return null;
  const parts = ref.split('/');
  return parts[parts.length - 1] || null;
}

function extractAsyncApi(spec, options = {}) {
  let doc = spec;
  if (typeof spec === 'string') {
    const s = spec.trim();
    if (s.startsWith('{')) { try { doc = JSON.parse(s); } catch { doc = {}; } }
    else doc = aaParseYaml(s);
  }
  if (!AA_OBJ(doc)) doc = {};
  const info = AA_OBJ(doc.info) ? doc.info : {};
  const title = options.title || info.title || 'AsyncAPI Event Model';
  const diagram = options.diagram || 'data.event-modeling';

  const nodes = [], edges = [], byId = new Map();
  const addNode = (n) => {
    if (!byId.has(n.id)) {
      byId.set(n.id, n);
      nodes.push(n);
    }
    return byId.get(n.id);
  };
  // Two channels can carry one message: its svc->ev and ev->svc flows are the same edge (same ends, same label), so keep
  // the first. A distinct edge whose id another holds (ids may hold "-" themselves: a + b-c vs a-b + c) is numbered ~2, ~3...
  const edgeKeys = new Set(), edgeIds = new Set();
  const addEdge = e => {
    const key = `${e.from}\u0000${e.to}\u0000${e.label}`;
    if (edgeKeys.has(key)) return;
    edgeKeys.add(key);
    let id = e.id;
    for (let k = 2; edgeIds.has(id); k++) id = `${e.id}~${k}`;
    edgeIds.add(id);
    edges.push(id === e.id ? e : { ...e, id });
  };

  const svcId = aaCleanId(`svc-${info.title || 'service'}`);
  addNode({ id: svcId, type: 'em.Actor', label: title, meta: { sourceKey: `asyncapi:service:${svcId}` } });

  const channels = AA_OBJ(doc.channels) ? doc.channels : {};
  const channelNodes = new Map();
  for (const [chKey, chDef] of Object.entries(channels)) {
    const chAddr = (AA_OBJ(chDef) && chDef.address) || chKey;
    const cid = aaCleanId(`ch-${chKey}`);
    const chNode = addNode({ id: cid, type: 'em.Channel', label: chAddr, meta: { sourceKey: `asyncapi:channel:${chKey}` } });
    channelNodes.set(chKey, chNode);

    // AsyncAPI 2.x: publish / subscribe directly on channel
    if (AA_OBJ(chDef)) {
      for (const act of ['publish', 'subscribe']) {
        if (!AA_OBJ(chDef[act])) continue;
        const op = chDef[act];
        const msgName = (op.message && (op.message.name || aaRefName(op.message.$ref))) || op.operationId || `${chKey}-${act}`;
        const evId = aaCleanId(`ev-${msgName}`);
        const evType = act === 'publish' ? 'em.Event' : 'em.Command';
        addNode({ id: evId, type: evType, label: msgName, meta: { sourceKey: `asyncapi:msg:${msgName}` } });
        if (act === 'publish') {
          addEdge({ id: aaCleanId(`${svcId}-${evId}`), type: 'em.Flow', from: svcId, to: evId, label: 'emits', meta: { sourceKey: `asyncapi:e:${svcId}->${evId}` } });
          addEdge({ id: aaCleanId(`${evId}-${cid}`), type: 'em.Flow', from: evId, to: cid, label: 'publishes', meta: { sourceKey: `asyncapi:e:${evId}->${cid}` } });
        } else {
          addEdge({ id: aaCleanId(`${cid}-${evId}`), type: 'em.Flow', from: cid, to: evId, label: 'delivers', meta: { sourceKey: `asyncapi:e:${cid}->${evId}` } });
          addEdge({ id: aaCleanId(`${evId}-${svcId}`), type: 'em.Flow', from: evId, to: svcId, label: 'consumes', meta: { sourceKey: `asyncapi:e:${evId}->${svcId}` } });
        }
      }
      // AsyncAPI 3.0 inline channel messages
      if (AA_OBJ(chDef.messages)) {
        for (const [mKey, mDef] of Object.entries(chDef.messages)) {
          const mName = (AA_OBJ(mDef) && (mDef.name || aaRefName(mDef.$ref))) || mKey;
          const evId = aaCleanId(`ev-${mName}`);
          addNode({ id: evId, type: 'em.Event', label: mName, meta: { sourceKey: `asyncapi:msg:${mName}` } });
        }
      }
    }
  }

  // AsyncAPI 3.0 operations: { send / receive, channel: { $ref }, messages: [...] }
  const operations = AA_OBJ(doc.operations) ? doc.operations : {};
  for (const [opKey, opDef] of Object.entries(operations)) {
    if (!AA_OBJ(opDef)) continue;
    const action = opDef.action || 'send';
    const chRef = opDef.channel && aaRefName(opDef.channel.$ref);
    const chNode = chRef && channelNodes.get(chRef);
    const msgRefs = Array.isArray(opDef.messages) ? opDef.messages.map(m => aaRefName(m && m.$ref)).filter(Boolean) : [];
    const opId = aaCleanId(`op-${opKey}`);
    const opType = action === 'send' ? 'em.Command' : 'em.ReadModel';
    addNode({ id: opId, type: opType, label: opDef.title || opKey, meta: { sourceKey: `asyncapi:op:${opKey}` } });
    if (action === 'send') {
      addEdge({ id: aaCleanId(`${svcId}-${opId}`), type: 'em.Flow', from: svcId, to: opId, label: 'send', meta: { sourceKey: `asyncapi:e:${svcId}->${opId}` } });
      if (chNode) addEdge({ id: aaCleanId(`${opId}-${chNode.id}`), type: 'em.Flow', from: opId, to: chNode.id, label: msgRefs.join(', ') || 'to', meta: { sourceKey: `asyncapi:e:${opId}->${chNode.id}` } });
    } else {
      if (chNode) addEdge({ id: aaCleanId(`${chNode.id}-${opId}`), type: 'em.Flow', from: chNode.id, to: opId, label: msgRefs.join(', ') || 'from', meta: { sourceKey: `asyncapi:e:${chNode.id}->${opId}` } });
      addEdge({ id: aaCleanId(`${opId}-${svcId}`), type: 'em.Flow', from: opId, to: svcId, label: 'receive', meta: { sourceKey: `asyncapi:e:${opId}->${svcId}` } });
    }
  }

  const vid = options.viewId || 'event-model';
  return {
    schemaVersion: 2,
    title,
    root: vid,
    nodes,
    edges,
    views: [{ id: vid, diagram, title, nodeIds: nodes.map(n => n.id) }],
  };
}
return { extractAsyncApi };
})();
const { extractGraphql } = (() => {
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
return { extractGraphql };
})();
const { extractProto } = (() => {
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
return { extractProto };
})();
const { extractSql, INTROSPECTION_QUERIES } = (() => {
const INTROSPECTION_QUERIES = {
  postgres: `SELECT c.table_schema, c.table_name, c.column_name, c.data_type, c.is_nullable,
  CASE WHEN tc.constraint_type = 'PRIMARY KEY' THEN 'PRI' WHEN tc.constraint_type = 'UNIQUE' THEN 'UNI' ELSE '' END AS column_key,
  ccu.table_name AS referenced_table_name, ccu.column_name AS referenced_column_name
FROM information_schema.columns c
LEFT JOIN information_schema.key_column_usage kcu ON c.table_schema = kcu.table_schema AND c.table_name = kcu.table_name AND c.column_name = kcu.column_name
LEFT JOIN information_schema.table_constraints tc ON kcu.constraint_name = tc.constraint_name AND kcu.table_schema = tc.table_schema
LEFT JOIN information_schema.constraint_column_usage ccu ON tc.constraint_name = ccu.constraint_name AND tc.constraint_type = 'FOREIGN KEY'
WHERE c.table_schema NOT IN ('pg_catalog', 'information_schema')
ORDER BY c.table_schema, c.table_name, c.ordinal_position;`,
  mysql: `SELECT c.TABLE_SCHEMA AS table_schema, c.TABLE_NAME AS table_name, c.COLUMN_NAME AS column_name, c.DATA_TYPE AS data_type,
  c.IS_NULLABLE AS is_nullable, c.COLUMN_KEY AS column_key,
  kcu.REFERENCED_TABLE_NAME AS referenced_table_name, kcu.REFERENCED_COLUMN_NAME AS referenced_column_name
FROM information_schema.columns c
LEFT JOIN information_schema.key_column_usage kcu ON c.TABLE_SCHEMA = kcu.TABLE_SCHEMA AND c.TABLE_NAME = kcu.TABLE_NAME AND c.COLUMN_NAME = kcu.COLUMN_NAME
WHERE c.TABLE_SCHEMA = DATABASE()
ORDER BY c.TABLE_NAME, c.ORDINAL_POSITION;`,
  sqlserver: `SELECT c.TABLE_SCHEMA AS table_schema, c.TABLE_NAME AS table_name, c.COLUMN_NAME AS column_name, c.DATA_TYPE AS data_type,
  c.IS_NULLABLE AS is_nullable,
  CASE WHEN tc.CONSTRAINT_TYPE = 'PRIMARY KEY' THEN 'PRI' WHEN tc.CONSTRAINT_TYPE = 'UNIQUE' THEN 'UNI' ELSE '' END AS column_key,
  OBJECT_NAME(fkc.referenced_object_id) AS referenced_table_name, COL_NAME(fkc.referenced_object_id, fkc.referenced_column_id) AS referenced_column_name
FROM INFORMATION_SCHEMA.COLUMNS c
LEFT JOIN INFORMATION_SCHEMA.KEY_COLUMN_USAGE kcu ON c.TABLE_SCHEMA = kcu.TABLE_SCHEMA AND c.TABLE_NAME = kcu.TABLE_NAME AND c.COLUMN_NAME = kcu.COLUMN_NAME
LEFT JOIN INFORMATION_SCHEMA.TABLE_CONSTRAINTS tc ON kcu.CONSTRAINT_NAME = tc.CONSTRAINT_NAME
LEFT JOIN sys.foreign_key_columns fkc ON OBJECT_NAME(fkc.parent_object_id) = c.TABLE_NAME AND COL_NAME(fkc.parent_object_id, fkc.parent_column_id) = c.COLUMN_NAME
ORDER BY c.TABLE_SCHEMA, c.TABLE_NAME, c.ORDINAL_POSITION;`,
  oracle: `SELECT c.OWNER AS table_schema, c.TABLE_NAME AS table_name, c.COLUMN_NAME AS column_name, c.DATA_TYPE AS data_type,
  c.NULLABLE AS is_nullable,
  CASE WHEN con.CONSTRAINT_TYPE = 'P' THEN 'PRI' WHEN con.CONSTRAINT_TYPE = 'U' THEN 'UNI' ELSE '' END AS column_key,
  rcon.TABLE_NAME AS referenced_table_name, rcol.COLUMN_NAME AS referenced_column_name
FROM ALL_TAB_COLUMNS c
LEFT JOIN ALL_CONS_COLUMNS col ON c.OWNER = col.OWNER AND c.TABLE_NAME = col.TABLE_NAME AND c.COLUMN_NAME = col.COLUMN_NAME
LEFT JOIN ALL_CONSTRAINTS con ON col.OWNER = con.OWNER AND col.CONSTRAINT_NAME = con.CONSTRAINT_NAME
LEFT JOIN ALL_CONSTRAINTS rcon ON con.R_OWNER = rcon.OWNER AND con.R_CONSTRAINT_NAME = rcon.CONSTRAINT_NAME
LEFT JOIN ALL_CONS_COLUMNS rcol ON rcon.OWNER = rcol.OWNER AND rcon.CONSTRAINT_NAME = rcol.CONSTRAINT_NAME AND col.POSITION = rcol.POSITION
ORDER BY c.OWNER, c.TABLE_NAME, c.COLUMN_ID;`,
  snowflake: `SELECT c.TABLE_SCHEMA AS table_schema, c.TABLE_NAME AS table_name, c.COLUMN_NAME AS column_name, c.DATA_TYPE AS data_type,
  c.IS_NULLABLE AS is_nullable,
  CASE WHEN tc.CONSTRAINT_TYPE = 'PRIMARY KEY' THEN 'PRI' WHEN tc.CONSTRAINT_TYPE = 'UNIQUE' THEN 'UNI' ELSE '' END AS column_key
FROM INFORMATION_SCHEMA.COLUMNS c
LEFT JOIN INFORMATION_SCHEMA.TABLE_CONSTRAINTS tc ON c.TABLE_SCHEMA = tc.TABLE_SCHEMA AND c.TABLE_NAME = tc.TABLE_NAME
ORDER BY c.TABLE_SCHEMA, c.TABLE_NAME, c.ORDINAL_POSITION;`,
  bigquery: `SELECT c.table_schema, c.table_name, c.column_name, c.data_type, c.is_nullable,
  CASE WHEN kcu.constraint_name IS NOT NULL THEN 'PRI' ELSE '' END AS column_key
FROM INFORMATION_SCHEMA.COLUMNS c
LEFT JOIN INFORMATION_SCHEMA.KEY_COLUMN_USAGE kcu ON c.table_schema = kcu.table_schema AND c.table_name = kcu.table_name AND c.column_name = kcu.column_name
ORDER BY c.table_schema, c.table_name, c.ordinal_position;`,
};

const SQR_UNQ = s => String(s || '').trim().replace(/^["`[]|["`\]]$/g, '');
const SQR_TBL = s => {
  const parts = String(s || '').trim().split('.').map(SQR_UNQ).filter(Boolean);
  return parts.length ? parts[parts.length - 1] : '';
};

function sqrSplitTop(body) {
  const out = [];
  let cur = '', depth = 0, q = '';
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (q) { cur += c; if (c === q && body[i - 1] !== '\\') q = ''; continue; }
    if (c === "'" || c === '"' || c === '`') { q = c; cur += c; continue; }
    if (c === '(') depth++;
    else if (c === ')') depth = Math.max(0, depth - 1);
    else if (c === ',' && depth === 0) { if (cur.trim()) out.push(cur.trim()); cur = ''; continue; }
    cur += c;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

function sqrField(obj, ...names) {
  if (!obj || typeof obj !== 'object') return undefined;
  for (const n of names) {
    if (obj[n] !== undefined) return obj[n];
    const up = n.toUpperCase(), lo = n.toLowerCase();
    if (obj[up] !== undefined) return obj[up];
    if (obj[lo] !== undefined) return obj[lo];
  }
  return undefined;
}

function sqrFromInfoSchema(dump, diagram, title) {
  const tables = new Map(), fkLinks = [], byName = new Map();
  const rows = Array.isArray(dump) ? dump : Array.isArray(dump.columns) ? dump.columns : Array.isArray(dump.rows) ? dump.rows : [];
  // Tables are keyed by schema + name; the schema shows in ids and labels only when the dump spans more than one.
  const schemas = new Set();
  for (const r of rows) { const sc = sqrField(r, 'table_schema', 'TABLE_SCHEMA'); if (sc) schemas.add(String(sc)); }
  const multi = schemas.size > 1;
  const keyOf = (name, schema) => {
    const tName = SQR_TBL(name);
    return multi && schema ? `${schema}.${tName}` : tName;
  };
  const ensureTable = (name, schema) => {
    const tName = SQR_TBL(name), key = keyOf(name, schema);
    if (!tables.has(key)) {
      tables.set(key, {
        id: key,
        type: 'er.Entity',
        label: key,
        members: [],
        cols: new Map(),
        meta: { sourceKey: `sql:table:${key}` },
      });
      if (!byName.has(tName)) byName.set(tName, []);
      byName.get(tName).push(key);
    }
    return tables.get(key);
  };
  // A reference names a table, maybe without its schema: prefer the given schema, then the referrer's, then any.
  const resolveRef = (name, schema, ownSchema) => {
    const tName = SQR_TBL(name);
    if (!multi) return tName;
    for (const sc of [schema, ownSchema]) if (sc && tables.has(`${sc}.${tName}`)) return `${sc}.${tName}`;
    return (byName.get(tName) || [])[0] || tName;
  };

  const pending = [];
  for (const r of rows) {
    const tName = sqrField(r, 'table_name', 'TABLE_NAME');
    const cName = sqrField(r, 'column_name', 'COLUMN_NAME');
    if (!tName || !cName) continue;
    const schema = sqrField(r, 'table_schema', 'TABLE_SCHEMA');
    const t = ensureTable(tName, schema ? String(schema) : '');
    const colKey = String(sqrField(r, 'column_key', 'COLUMN_KEY') || '').toUpperCase();
    const isNull = String(sqrField(r, 'is_nullable', 'IS_NULLABLE') || '').toUpperCase();
    const dtype = String(sqrField(r, 'data_type', 'DATA_TYPE') || 'varchar');
    const props = { dataType: dtype };
    if (colKey === 'PRI' || sqrField(r, 'primaryKey', 'primary_key') === true) props.primaryKey = true;
    if (colKey === 'UNI' || sqrField(r, 'unique') === true) props.unique = true;
    if (colKey === 'MUL' || colKey === 'FK' || sqrField(r, 'foreignKey', 'foreign_key') === true) props.foreignKey = true;
    if ((isNull === 'YES' || isNull === 'Y' || isNull === 'TRUE') && !props.primaryKey) props.nullable = true;
    const prev = t.cols.get(cName);
    if (prev) {
      // The same column shows once per constraint it takes part in (a PK that is also an FK): merge, never repeat.
      Object.assign(prev.props, props);
      if (prev.props.primaryKey) delete prev.props.nullable;
    } else {
      const cid = `${t.id}.${cName}`;
      const col = { id: cid, type: 'er.Column', label: cName, props, meta: { sourceKey: `sql:col:${t.id}.${cName}` } };
      t.cols.set(cName, col);
      t.members.push(col);
    }

    const refTable = sqrField(r, 'referenced_table_name', 'REFERENCED_TABLE_NAME');
    const refCol = sqrField(r, 'referenced_column_name', 'REFERENCED_COLUMN_NAME');
    if (refTable && refCol) {
      pending.push({ refTable, refSchema: sqrField(r, 'referenced_table_schema', 'REFERENCED_TABLE_SCHEMA'), ownSchema: schema, fromCol: SQR_UNQ(refCol), toTable: t.id, toCol: cName });
    }
  }
  for (const p of pending) fkLinks.push({ fromTable: resolveRef(p.refTable, p.refSchema, p.ownSchema), fromCol: p.fromCol, toTable: p.toTable, toCol: p.toCol });

  for (const k of Array.isArray(dump.key_column_usage) ? dump.key_column_usage : []) {
    const tName = sqrField(k, 'table_name', 'TABLE_NAME');
    const cName = sqrField(k, 'column_name', 'COLUMN_NAME');
    const refT = sqrField(k, 'referenced_table_name', 'REFERENCED_TABLE_NAME');
    const refC = sqrField(k, 'referenced_column_name', 'REFERENCED_COLUMN_NAME');
    if (tName && cName && refT && refC) {
      const ownSchema = sqrField(k, 'table_schema', 'TABLE_SCHEMA');
      fkLinks.push({ fromTable: resolveRef(refT, sqrField(k, 'referenced_table_schema', 'REFERENCED_TABLE_SCHEMA'), ownSchema), fromCol: SQR_UNQ(refC), toTable: resolveRef(tName, ownSchema, ownSchema), toCol: SQR_UNQ(cName) });
    }
  }

  if (Array.isArray(dump.tables)) {
    for (const tb of dump.tables) {
      const t = ensureTable(tb.name || tb.id, tb.schema || '');
      for (const c of Array.isArray(tb.columns) ? tb.columns : []) {
        const cName = c.name || c.label;
        const cid = `${t.id}.${cName}`;
        const props = { dataType: c.type || c.dataType || 'varchar', ...(c.primaryKey ? { primaryKey: true } : {}), ...(c.unique ? { unique: true } : {}), ...(c.nullable ? { nullable: true } : {}) };
        const col = { id: cid, type: 'er.Column', label: cName, props, meta: { sourceKey: `sql:col:${cid}` } };
        t.cols.set(cName, col);
        t.members.push(col);
        if (c.references) {
          const [rt, rc] = String(c.references).split('.');
          if (rt && rc) fkLinks.push({ fromTable: SQR_TBL(rt), fromCol: SQR_UNQ(rc), toTable: t.id, toCol: cName });
        }
      }
    }
  }

  return sqrFinalize(tables, fkLinks, diagram, title);
}

function sqrFromDdl(sql, diagram, title) {
  const cleaned = sql.replace(/--[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
  const tables = new Map(), fkLinks = [];
  const ensureTable = name => {
    const tName = SQR_TBL(name);
    if (!tables.has(tName)) {
      tables.set(tName, { id: tName, type: 'er.Entity', label: tName, members: [], cols: new Map(), meta: { sourceKey: `sql:table:${tName}` } });
    }
    return tables.get(tName);
  };

  // Match CREATE TABLE [IF NOT EXISTS] name ( ... )
  const ctRe = /CREATE\s+(?:OR\s+REPLACE\s+)?(?:TEMP(?:ORARY)?\s+)?TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?((?:(?:"[^"]+"|`[^`]+`|\[[^\]]+\]|[^\s(."`[]+)\.)*(?:"[^"]+"|`[^`]+`|\[[^\]]+\]|[^\s(."`[]+))\s*\(/gi;
  let m;
  while ((m = ctRe.exec(cleaned))) {
    const t = ensureTable(m[1]);
    let i = ctRe.lastIndex, depth = 1, q = '';
    while (i < cleaned.length && depth > 0) {
      const c = cleaned[i];
      if (q) { if (c === q && cleaned[i - 1] !== '\\') q = ''; }
      else if (c === "'" || c === '"' || c === '`') q = c;
      else if (c === '(') depth++;
      else if (c === ')') depth--;
      i++;
    }
    const body = cleaned.slice(ctRe.lastIndex, i - 1);
    ctRe.lastIndex = i;
    for (const part of sqrSplitTop(body)) {
      const p = part.trim();
      if (!p) continue;
      const pkM = /^(?:CONSTRAINT\s+\S+\s+)?PRIMARY\s+KEY\s*\(([^)]+)\)/i.exec(p);
      if (pkM) {
        for (const cName of pkM[1].split(',').map(SQR_UNQ)) {
          const col = t.cols.get(cName);
          if (col) { col.props.primaryKey = true; delete col.props.nullable; }
        }
        continue;
      }
      const ukM = /^(?:CONSTRAINT\s+\S+\s+)?UNIQUE\s*(?:KEY\s+\S+\s*)?\(([^)]+)\)/i.exec(p);
      if (ukM) {
        for (const cName of ukM[1].split(',').map(SQR_UNQ)) {
          const col = t.cols.get(cName);
          if (col) col.props.unique = true;
        }
        continue;
      }
      const fkM = /^(?:CONSTRAINT\s+\S+\s+)?FOREIGN\s+KEY\s*\(([^)]+)\)\s*REFERENCES\s+([^\s(]+)\s*\(([^)]+)\)/i.exec(p);
      if (fkM) {
        const toCols = fkM[1].split(',').map(SQR_UNQ), refT = SQR_TBL(fkM[2]), refCols = fkM[3].split(',').map(SQR_UNQ);
        toCols.forEach((tc, idx) => {
          fkLinks.push({ fromTable: refT, fromCol: refCols[idx] || refCols[0], toTable: t.id, toCol: tc });
        });
        continue;
      }
      if (/^(?:CONSTRAINT|INDEX|KEY|CHECK)\b/i.test(p)) continue;
      // Column definition: name type [constraints...]
      const cm = /^((?:"[^"]+"|`[^`]+`|\[[^\]]+\]|[^\s(]+))\s+([A-Za-z_][\w]*(?:\s*\([^)]*\))?(?:\s+precision|\s+with\s+time\s+zone)?)(.*)$/i.exec(p);
      if (!cm) continue;
      const cName = SQR_UNQ(cm[1]), dtype = cm[2].trim(), rest = cm[3] || '';
      const props = { dataType: dtype };
      if (/PRIMARY\s+KEY/i.test(rest)) props.primaryKey = true;
      if (/\bUNIQUE\b/i.test(rest)) props.unique = true;
      if (!/\bNOT\s+NULL\b/i.test(rest) && !props.primaryKey) props.nullable = true;
      const refM = /REFERENCES\s+([^\s(]+)\s*\(([^)]+)\)/i.exec(rest);
      if (refM) fkLinks.push({ fromTable: SQR_TBL(refM[1]), fromCol: SQR_UNQ(refM[2]), toTable: t.id, toCol: cName });
      const cid = `${t.id}.${cName}`;
      const col = { id: cid, type: 'er.Column', label: cName, props, meta: { sourceKey: `sql:col:${cid}` } };
      t.cols.set(cName, col);
      t.members.push(col);
    }
  }

  // ALTER TABLE ... ADD [CONSTRAINT ...] FOREIGN KEY (...) REFERENCES ...
  const altRe = /ALTER\s+TABLE\s+([^\s]+)\s+ADD\s+(?:CONSTRAINT\s+\S+\s+)?FOREIGN\s+KEY\s*\(([^)]+)\)\s*REFERENCES\s+([^\s(]+)\s*\(([^)]+)\)/gi;
  while ((m = altRe.exec(cleaned))) {
    const toT = SQR_TBL(m[1]), toCols = m[2].split(',').map(SQR_UNQ), refT = SQR_TBL(m[3]), refCols = m[4].split(',').map(SQR_UNQ);
    toCols.forEach((tc, idx) => fkLinks.push({ fromTable: refT, fromCol: refCols[idx] || refCols[0], toTable: toT, toCol: tc }));
  }

  return sqrFinalize(tables, fkLinks, diagram, title);
}

function sqrFinalize(tables, fkLinks, diagram, title) {
  const edges = [], seenEdges = new Set(), usedEdgeIds = new Set();
  for (const fk of fkLinks) {
    const fromT = tables.get(fk.fromTable), toT = tables.get(fk.toTable);
    if (!fromT || !toT) continue;
    const toCol = toT.cols.get(fk.toCol), fromCol = fromT.cols.get(fk.fromCol);
    if (toCol && fromCol) {
      toCol.props.foreignKey = true;
      toCol.props.references = fromCol.id;
    }
    const pair = `${fromT.id}\0${toT.id}`;
    if (seenEdges.has(pair)) continue;
    seenEdges.add(pair);
    // from-to reads well, but ids holding "-" can collide (a + b-c vs a-b + c): number the later ones.
    let eid = `${fromT.id}-${toT.id}`;
    for (let n = 2; usedEdgeIds.has(eid); n++) eid = `${fromT.id}-${toT.id}~${n}`;
    usedEdgeIds.add(eid);
    edges.push({
      id: eid,
      type: 'er.Relationship',
      from: fromT.id,
      to: toT.id,
      meta: { sourceKey: `sql:fk:${fromT.id}->${toT.id}` },
      props: {
        identifying: !!(toCol && toCol.props.primaryKey),
        ends: { from: { multiplicity: toCol && toCol.props.nullable ? '0..1' : '1' }, to: { multiplicity: '0..*' } },
      },
    });
  }

  const nodes = [...tables.values()].map(({ cols, ...n }) => n);
  const vid = diagram === 'er' ? 'er-schema' : 'db-schema';
  return {
    schemaVersion: 2,
    ...(title ? { title } : {}),
    root: vid,
    nodes,
    edges,
    views: [{ id: vid, diagram, ...(title ? { title } : {}), nodeIds: nodes.map(n => n.id) }],
  };
}

function extractSql(input, options = {}) {
  const diagram = options.diagram || 'data.db-schema';
  const title = options.title;
  if (input && typeof input === 'object') return sqrFromInfoSchema(input, diagram, title);
  const s = String(input ?? '').trim();
  if (!s) return sqrFinalize(new Map(), [], diagram, title);
  if (s[0] === '{' || s[0] === '[') {
    try { return sqrFromInfoSchema(JSON.parse(s), diagram, title); } catch { /* fall through to DDL */ }
  }
  return sqrFromDdl(s, diagram, title);
}
return { extractSql, INTROSPECTION_QUERIES };
})();
const { syncModel } = (() => {
const SY_OBJ = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const SY_ARR = x => (Array.isArray(x) ? x : []);

function sySourceKey(x) {
  if (!SY_OBJ(x)) return null;
  if (SY_OBJ(x.meta) && typeof x.meta.sourceKey === 'string' && x.meta.sourceKey) return x.meta.sourceKey;
  if (SY_OBJ(x.ext) && typeof x.ext.sourceKey === 'string' && x.ext.sourceKey) return x.ext.sourceKey;
  return null;
}

function syIsSynced(x) {
  if (!SY_OBJ(x)) return false;
  if (sySourceKey(x)) return true;
  return !!(SY_OBJ(x.meta) && x.meta.synced === true);
}

function syMergeMembers(oldList, newList) {
  const oldArr = SY_ARR(oldList).filter(SY_OBJ), newArr = SY_ARR(newList).filter(SY_OBJ);
  if (!newArr.length) return oldArr.length ? copyOf(oldArr) : undefined;
  const byKey = new Map(), byId = new Map(), byLabel = new Map();
  for (const m of oldArr) {
    const sk = sySourceKey(m);
    if (sk) byKey.set(sk, m);
    if (m.id != null) byId.set(m.id, m);
    if (m.label != null) byLabel.set(String(m.label), m);
  }
  return newArr.map(nm => {
    const sk = sySourceKey(nm);
    const om = (sk && byKey.get(sk)) || (nm.id != null && byId.get(nm.id)) || (nm.label != null && byLabel.get(String(nm.label))) || null;
    if (!om) return copyOf(nm);
    const merged = { ...copyOf(om), ...copyOf(nm), id: om.id };
    if (SY_OBJ(om.props) || SY_OBJ(nm.props)) merged.props = { ...(om.props || {}), ...(nm.props || {}) };
    if (SY_OBJ(om.meta) || SY_OBJ(nm.meta)) merged.meta = { ...(om.meta || {}), ...(nm.meta || {}) };
    if (SY_OBJ(om.ext) && !nm.ext) merged.ext = copyOf(om.ext);
    return merged;
  });
}

function syMergeNode(oldNode, newNode, idRemap) {
  const merged = copyOf(oldNode);
  const preserveKeys = ['badge', 'badges', 'note', 'notes', 'tags', 'w', 'h', 'opensView', 'zone', 'author', 'icon'];
  const preserved = {};
  for (const k of preserveKeys) if (oldNode[k] !== undefined) preserved[k] = copyOf(oldNode[k]);
  const oldExt = SY_OBJ(oldNode.ext) ? copyOf(oldNode.ext) : null;
  const oldMeta = SY_OBJ(oldNode.meta) ? copyOf(oldNode.meta) : null;

  for (const [k, v] of Object.entries(newNode)) {
    if (k === 'id' || k === 'members' || k === 'props' || k === 'meta' || k === 'ext') continue;
    merged[k] = copyOf(v);
  }
  merged.id = oldNode.id;
  if (merged.parent != null && idRemap.has(merged.parent)) merged.parent = idRemap.get(merged.parent);

  if (SY_OBJ(oldNode.props) || SY_OBJ(newNode.props)) {
    merged.props = { ...(SY_OBJ(oldNode.props) ? copyOf(oldNode.props) : {}), ...(SY_OBJ(newNode.props) ? copyOf(newNode.props) : {}) };
  }
  const mems = syMergeMembers(oldNode.members, newNode.members);
  if (mems && mems.length) merged.members = mems;
  else if (!newNode.members && !oldNode.members) delete merged.members;

  if (oldMeta || SY_OBJ(newNode.meta)) {
    merged.meta = { ...(oldMeta || {}), ...(SY_OBJ(newNode.meta) ? copyOf(newNode.meta) : {}) };
  }
  if (oldExt || SY_OBJ(newNode.ext)) {
    merged.ext = { ...(oldExt || {}), ...(SY_OBJ(newNode.ext) ? copyOf(newNode.ext) : {}) };
  }
  for (const [k, v] of Object.entries(preserved)) {
    if (merged[k] === undefined || k === 'w' || k === 'h' || k === 'badge' || k === 'badges' || k === 'note' || k === 'notes' || k === 'tags' || k === 'opensView' || k === 'zone') {
      merged[k] = v;
    }
  }
  return merged;
}

function syncModel(existingModel, extractedModel, options = {}) {
  const opts = SY_OBJ(options) ? options : {};
  const prune = opts.prune ?? 'synced'; // 'synced' | 'all' | false
  const stable = opts.stable !== false;

  const ext = SY_OBJ(extractedModel) ? copyOf(extractedModel) : { schemaVersion: 2, nodes: [], edges: [], views: [] };
  if (!SY_OBJ(existingModel)) {
    const out = {
      schemaVersion: ext.schemaVersion || 2,
      ...(ext.title ? { title: ext.title } : {}),
      ...(ext.root ? { root: ext.root } : {}),
      nodes: SY_ARR(ext.nodes),
      edges: SY_ARR(ext.edges),
      views: SY_ARR(ext.views),
    };
    return {
      model: out,
      stats: { added: out.nodes.length, updated: 0, removed: 0, preservedPins: 0, matchedBy: {} },
      ...(stable ? { stableFrom: null } : {}),
    };
  }

  const base = copyOf(existingModel);
  const stableFrom = stable ? copyOf(existingModel) : null;
  const oldNodes = SY_ARR(base.nodes).filter(SY_OBJ);
  const newNodes = SY_ARR(ext.nodes).filter(SY_OBJ);

  const oldByKey = new Map(), oldById = new Map();
  for (const n of oldNodes) {
    const sk = sySourceKey(n);
    if (sk) oldByKey.set(sk, n);
    if (n.id != null) oldById.set(n.id, n);
  }

  const idRemap = new Map(), matchedOldIds = new Set(), matchedBy = {};
  let added = 0, updated = 0, removed = 0;

  // First pass: resolve ID mapping so parent/edge references resolve accurately
  const matchPairs = newNodes.map(nn => {
    const sk = sySourceKey(nn);
    let old = null, how = null;
    if (sk && oldByKey.has(sk)) { old = oldByKey.get(sk); how = 'sourceKey'; }
    else if (nn.id != null && oldById.has(nn.id)) { old = oldById.get(nn.id); how = 'id'; }
    if (old) {
      matchedOldIds.add(old.id);
      if (nn.id != null) idRemap.set(nn.id, old.id);
      matchedBy[old.id] = how;
    } else if (nn.id != null) {
      idRemap.set(nn.id, nn.id);
    }
    return { old, nn };
  });

  const mergedNodes = [];
  for (const { old, nn } of matchPairs) {
    if (old) {
      mergedNodes.push(syMergeNode(old, nn, idRemap));
      updated++;
    } else {
      const addedNode = copyOf(nn);
      if (addedNode.parent != null && idRemap.has(addedNode.parent)) addedNode.parent = idRemap.get(addedNode.parent);
      mergedNodes.push(addedNode);
      added++;
    }
  }

  for (const on of oldNodes) {
    if (matchedOldIds.has(on.id)) continue;
    const drop = prune === true || prune === 'all' || (prune === 'synced' && syIsSynced(on));
    if (drop) removed++;
    else mergedNodes.push(copyOf(on));
  }

  const liveNodeIds = new Set(mergedNodes.map(n => n.id));

  // Edges
  const oldEdges = SY_ARR(base.edges).filter(SY_OBJ);
  const newEdges = SY_ARR(ext.edges).filter(SY_OBJ);
  const oldEdgeByKey = new Map(), oldEdgeById = new Map(), oldEdgeBySig = new Map();
  for (const e of oldEdges) {
    const sk = sySourceKey(e);
    if (sk) oldEdgeByKey.set(sk, e);
    if (e.id != null) oldEdgeById.set(e.id, e);
    const sigKey = `${e.from}\0${e.to}\0${e.type || ''}`;
    if (!oldEdgeBySig.has(sigKey)) oldEdgeBySig.set(sigKey, []);
    oldEdgeBySig.get(sigKey).push(e);
  }

  // Each old edge is claimed at most once, so two incoming edges never inherit the same id.
  const matchedOldEdges = new Set(), mergedEdges = [], edgeIdRemap = new Map();
  const freeEdge = e => (e && !matchedOldEdges.has(e) ? e : null);
  for (const ne of newEdges) {
    const from = idRemap.get(ne.from) ?? ne.from;
    const to = idRemap.get(ne.to) ?? ne.to;
    const sk = sySourceKey(ne);
    const sig = `${from}\0${to}\0${ne.type || ''}`;
    const oe = (sk && freeEdge(oldEdgeByKey.get(sk))) || (ne.id != null && freeEdge(oldEdgeById.get(ne.id))) || (oldEdgeBySig.get(sig) || []).find(e => !matchedOldEdges.has(e)) || null;
    if (oe) {
      matchedOldEdges.add(oe);
      if (ne.id != null) edgeIdRemap.set(ne.id, oe.id);
      const me = { ...copyOf(oe), ...copyOf(ne), id: oe.id, from, to };
      for (const k of ['style', 'flow', 'weight', 'fromSide', 'toSide']) if (oe[k] !== undefined) me[k] = oe[k];
      if (SY_OBJ(oe.props) || SY_OBJ(ne.props)) me.props = { ...(oe.props || {}), ...(ne.props || {}) };
      if (SY_OBJ(oe.meta) || SY_OBJ(ne.meta)) me.meta = { ...(oe.meta || {}), ...(ne.meta || {}) };
      if (SY_OBJ(oe.ext) && !ne.ext) me.ext = copyOf(oe.ext);
      mergedEdges.push(me);
    } else {
      const ae = { ...copyOf(ne), from, to };
      if (ae.id != null) edgeIdRemap.set(ae.id, ae.id);
      mergedEdges.push(ae);
    }
  }
  for (const oe of oldEdges) {
    if (matchedOldEdges.has(oe)) continue;
    const drop = prune === true || prune === 'all' || (prune === 'synced' && syIsSynced(oe));
    if (!drop && liveNodeIds.has(oe.from) && liveNodeIds.has(oe.to)) mergedEdges.push(copyOf(oe));
  }

  // Views & 100% Pin Preservation
  const oldViews = SY_ARR(base.views).filter(SY_OBJ);
  const newViews = SY_ARR(ext.views).filter(SY_OBJ);
  const newViewById = new Map(), newViewByDiag = new Map();
  for (const nv of newViews) {
    if (nv.id != null) newViewById.set(nv.id, nv);
    if (nv.diagram != null && !newViewByDiag.has(nv.diagram)) newViewByDiag.set(nv.diagram, nv);
  }

  let preservedPins = 0;
  const usedNewViews = new Set();
  const mergedViews = oldViews.map(ov => {
    const nv = (ov.id != null && newViewById.get(ov.id)) || (ov.diagram != null && newViewByDiag.get(ov.diagram)) || null;
    if (!nv) {
      // Unmatched existing view: keep all its pins & filter nodeIds to live nodes
      const keptIds = SY_ARR(ov.nodeIds).filter(id => liveNodeIds.has(id));
      if (SY_OBJ(ov.layout)) preservedPins += Object.keys(ov.layout).length;
      return { ...copyOf(ov), nodeIds: keptIds };
    }
    usedNewViews.add(nv);
    const outV = copyOf(ov);
    // Preserve layout pins (100% of pins for existing/kept nodes)
    if (SY_OBJ(ov.layout)) {
      const nextLayout = {};
      for (const [k, pin] of Object.entries(ov.layout)) {
        if (liveNodeIds.has(k) || opts.keepOrphanPins) {
          nextLayout[k] = copyOf(pin);
          preservedPins++;
        }
      }
      outV.layout = nextLayout;
    }
    // Preserve nodeOverrides
    if (SY_OBJ(ov.nodeOverrides)) {
      const nextOv = {};
      for (const [k, val] of Object.entries(ov.nodeOverrides)) {
        if (liveNodeIds.has(k)) nextOv[k] = copyOf(val);
      }
      if (Object.keys(nextOv).length) outV.nodeOverrides = nextOv;
      else delete outV.nodeOverrides;
    }
    // Merge nodeIds: keep existing order for retained nodes, append newly added extracted nodes
    const oldSet = new Set(SY_ARR(ov.nodeIds).filter(id => liveNodeIds.has(id)));
    const remappedNewIds = SY_ARR(nv.nodeIds).map(id => idRemap.get(id) ?? id).filter(id => liveNodeIds.has(id));
    const remappedSet = new Set(remappedNewIds);
    const keptExisting = SY_ARR(ov.nodeIds).filter(id => {
      if (!liveNodeIds.has(id)) return false;
      const node = mergedNodes.find(n => n.id === id);
      if (remappedSet.has(id)) return true;
      return !(node && syIsSynced(node) && (prune === true || prune === 'all' || prune === 'synced'));
    });
    const combined = [...keptExisting];
    for (const id of remappedNewIds) if (!oldSet.has(id)) combined.push(id);
    outV.nodeIds = [...new Set(combined)];

    // Merge containers if extracted view supplies them, preserving old container titles/tones/badges
    if (Array.isArray(nv.containers) || Array.isArray(ov.containers)) {
      const oldCMap = new Map(SY_ARR(ov.containers).filter(SY_OBJ).map(c => [c.id, c]));
      const mergedCs = [], seenC = new Set();
      for (const nc of SY_ARR(nv.containers).filter(SY_OBJ)) {
        const oc = oldCMap.get(nc.id);
        const mappedNodeIds = SY_ARR(nc.nodeIds).map(id => idRemap.get(id) ?? id).filter(id => liveNodeIds.has(id));
        if (oc) {
          mergedCs.push({ ...copyOf(oc), ...copyOf(nc), nodeIds: mappedNodeIds, ...(oc.tone ? { tone: oc.tone } : {}), ...(oc.badges ? { badges: copyOf(oc.badges) } : {}), ...(oc.label ? { label: oc.label } : {}) });
        } else {
          mergedCs.push({ ...copyOf(nc), nodeIds: mappedNodeIds });
        }
        seenC.add(nc.id);
      }
      for (const oc of SY_ARR(ov.containers).filter(SY_OBJ)) {
        if (seenC.has(oc.id)) continue;
        const keptC = SY_ARR(oc.nodeIds).filter(id => liveNodeIds.has(id));
        if (keptC.length) mergedCs.push({ ...copyOf(oc), nodeIds: keptC });
      }
      if (mergedCs.length) outV.containers = mergedCs;
    }

    if (Array.isArray(nv.edges)) {
      outV.edges = nv.edges.map(e => (typeof e === 'string' ? (edgeIdRemap.get(e) ?? e) : { ...copyOf(e), from: idRemap.get(e.from) ?? e.from, to: idRemap.get(e.to) ?? e.to }));
    }
    return outV;
  });

  for (const nv of newViews) {
    if (usedNewViews.has(nv)) continue;
    const addV = copyOf(nv);
    if (Array.isArray(addV.nodeIds)) addV.nodeIds = [...new Set(addV.nodeIds.map(id => idRemap.get(id) ?? id).filter(id => liveNodeIds.has(id)))];
    if (Array.isArray(addV.edges)) addV.edges = addV.edges.map(e => (typeof e === 'string' ? (edgeIdRemap.get(e) ?? e) : { ...e, from: idRemap.get(e.from) ?? e.from, to: idRemap.get(e.to) ?? e.to }));
    mergedViews.push(addV);
  }

  const schemaVersion = Math.max(Number(base.schemaVersion) || 2, Number(ext.schemaVersion) || 2);
  const outModel = {
    ...base,
    schemaVersion,
    ...(base.title || ext.title ? { title: base.title || ext.title } : {}),
    ...(base.root || (mergedViews[0] && mergedViews[0].id) ? { root: base.root || mergedViews[0].id } : {}),
    nodes: mergedNodes,
    edges: mergedEdges,
    views: mergedViews,
  };

  return {
    model: outModel,
    stats: { added, updated, removed, preservedPins, matchedBy },
    ...(stable ? { stableFrom } : {}),
  };
}
return { syncModel };
})();
export { syncModel, extractTerraform, extractK8sHelm, extractOpenApi, extractAsyncApi, extractGraphql, extractProto, extractSql, INTROSPECTION_QUERIES, normalizeObserved };
