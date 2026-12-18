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

export { extractAsyncApi };
