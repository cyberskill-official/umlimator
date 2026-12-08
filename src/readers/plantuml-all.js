const PUR_LIMIT = 2 << 20;

function purCleanId(raw) {
  return String(raw ?? '').trim().replace(/->+/g, '-') || 'el';
}

function purMakeIdGen() {
  const used = new Set(), next = new Map();
  return base => {
    const b = purCleanId(base);
    if (!used.has(b)) { used.add(b); return b; }
    let k = next.get(b) || 2;
    while (used.has(`${b}-${k}`)) k++;
    next.set(b, k + 1);
    const id = `${b}-${k}`;
    used.add(id);
    return id;
  };
}

function purSplitArgs(s) {
  const out = [];
  let cur = '', q = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '\\' && i + 1 < s.length) { cur += s[++i]; continue; }
      if (c === q) { q = ''; continue; }
      cur += c;
    } else if (c === '"' || c === "'") {
      q = c;
    } else if (c === ',') {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += c;
    }
  }
  if (cur.trim() || out.length) out.push(cur.trim());
  return out;
}

function purStripComments(lines) {
  const out = [];
  let block = false;
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i], t = raw.trim();
    if (block) {
      if (t.includes("'/")) block = false;
      continue;
    }
    if (t.startsWith("/'")) {
      if (!t.includes("'/")) block = true;
      continue;
    }
    if (t.startsWith("'") || t.startsWith('skinparam') || t.startsWith('!theme') || t.startsWith('hide ') || t.startsWith('show ') || t === 'SHOW_LEGEND()') {
      continue;
    }
    out.push({ no: i + 1, raw, t });
  }
  return out;
}

function purDetectKind(items) {
  let hasC4 = false, hasSeq = false, hasState = false, hasAct = false, hasClass = false, hasComp = false;
  for (const { t } of items) {
    if (/^!include\b.*C4_/i.test(t) || /^(?:Person|System|Container|Component|Deployment_Node|System_Boundary|Container_Boundary|Enterprise_Boundary|Rel|BiRel)(?:_Ext|_Db|_Queue|_U|_D|_L|_R|_Back)?\s*\(/i.test(t)) {
      hasC4 = true;
    }
    if (/^(?:participant|actor|boundary|control|entity|database|collections|queue|autonumber|activate|deactivate)\b/i.test(t) && !/\{$/.test(t)) {
      hasSeq = true;
    }
    if (/^(?:state\b|\[\*\]\s*-+>|.*-->\s*\[\*\])/.test(t)) {
      hasState = true;
    }
    if (/^(?:start|stop|if\s*\(.*\)\s*then\b|endif\b|while\s*\(|endwhile\b|fork\b|end\s+fork\b|partition\b|:[^;]+;)/.test(t)) {
      hasAct = true;
    }
    if (/^(?:abstract\s+class|class|interface|enum)\s+/i.test(t)) {
      hasClass = true;
    }
    if (/^(?:component|node|cloud|folder|frame)\s+/i.test(t) || /^\[[^\]]+\]/.test(t) || /^\(\)\s+/.test(t)) {
      hasComp = true;
    }
    if (/->>|-->>|<<-|<<--/.test(t)) hasSeq = true;
  }
  if (hasC4) return 'c4';
  if (hasState) return 'state';
  if (hasAct) return 'activity';
  if (hasSeq) return 'sequence';
  if (hasClass) return 'class';
  if (hasComp) return 'component';
  // Fallback check on arrows
  for (const { t } of items) {
    if (/--\|>|<\|--|\.\.\|>|<\|\.\.|\*--|o--/.test(t)) return 'class';
    if (/:/.test(t) && /->|-->/.test(t)) return 'sequence';
  }
  return 'class';
}

function purReadC4(items, title, viewId, report) {
  const uniq = purMakeIdGen();
  const nodes = [], edges = [], byAlias = new Map(), stack = [];
  let hasComponent = false, hasContainer = false, hasDeploy = false;

  for (const { no, t } of items) {
    if (t.startsWith('!include') || /^Lay_/.test(t)) continue;
    if (t.startsWith('note ')) continue;
    if (t === '}') { if (stack.length) stack.pop(); continue; }

    const bm = /^(System_Boundary|Container_Boundary|Enterprise_Boundary|Boundary)\s*\(([^)]*)\)\s*\{?$/.exec(t);
    if (bm) {
      const args = purSplitArgs(bm[2]);
      const alias = args[0] || uniq('boundary'), label = args[1] || alias;
      const id = purCleanId(alias);
      const isCont = bm[1] === 'Container_Boundary';
      const type = isCont ? 'c4.Container' : 'c4.SoftwareSystem';
      if (isCont) hasContainer = true;
      const parent = stack.length ? stack[stack.length - 1] : undefined;
      const n = { id, type, label, ...(parent ? { parent } : {}) };
      nodes.push(n);
      byAlias.set(alias, n);
      if (t.endsWith('{')) stack.push(id);
      continue;
    }

    const dm = /^(Deployment_Node|Node)\s*\(([^)]*)\)\s*\{?$/.exec(t);
    if (dm) {
      hasDeploy = true;
      const args = purSplitArgs(dm[2]);
      const alias = args[0] || uniq('node'), label = args[1] || alias, tech = args[2], desc = args[3];
      const id = purCleanId(alias);
      const parent = stack.length ? stack[stack.length - 1] : undefined;
      const props = { ...(tech ? { technology: tech } : {}), ...(desc ? { description: desc } : {}) };
      const n = { id, type: 'c4.DeploymentNode', label, ...(parent ? { parent } : {}), ...(Object.keys(props).length ? { props } : {}) };
      nodes.push(n);
      byAlias.set(alias, n);
      if (t.endsWith('{')) stack.push(id);
      continue;
    }

    const em = /^(Person|System|Container|Component)(Db|Queue)?(_Ext)?\s*\(([^)]*)\)$/.exec(t);
    if (em) {
      const [, base, sub, ext, rawArgs] = em;
      const args = purSplitArgs(rawArgs);
      const alias = args[0] || uniq(base.toLowerCase()), label = args[1] || alias;
      let tech = '', desc = '';
      if (base === 'Person') { desc = args[2] || ''; }
      else if (base === 'System') { desc = args[2] || ''; }
      else { tech = args[2] || ''; desc = args[3] || ''; }

      const typeMap = { Person: 'c4.Person', System: 'c4.SoftwareSystem', Container: 'c4.Container', Component: 'c4.Component' };
      const type = typeMap[base];
      if (base === 'Component') hasComponent = true;
      else if (base === 'Container') hasContainer = true;

      const props = {};
      if (tech) props.technology = tech;
      if (desc) props.description = desc;
      if (ext) props.external = true;
      if (sub === 'Db') props.shape = 'cylinder';
      else if (sub === 'Queue') props.shape = 'pipe';

      const parent = stack.length ? stack[stack.length - 1] : undefined;
      const n = { id: purCleanId(alias), type, label, ...(parent ? { parent } : {}), ...(Object.keys(props).length ? { props } : {}) };
      nodes.push(n);
      byAlias.set(alias, n);
      continue;
    }

    const rm = /^(BiRel|Rel(?:_[UDLR]|_Back)?)\s*\(([^)]*)\)$/.exec(t);
    if (rm) {
      const [, kind, rawArgs] = rm;
      const args = purSplitArgs(rawArgs);
      let fromAlias = args[0], toAlias = args[1];
      if (kind === 'Rel_Back') [fromAlias, toAlias] = [toAlias, fromAlias];
      const label = args[2] || '', tech = args[3] || '';
      const fromNode = byAlias.get(fromAlias), toNode = byAlias.get(toAlias);
      if (fromNode && toNode) {
        const props = tech ? { technology: tech } : undefined;
        edges.push({ id: uniq(`${fromNode.id}-${toNode.id}`), type: 'c4.Relationship', from: fromNode.id, to: toNode.id, ...(label ? { label } : {}), ...(props ? { props } : {}) });
        if (kind === 'BiRel') {
          edges.push({ id: uniq(`${toNode.id}-${fromNode.id}`), type: 'c4.Relationship', from: toNode.id, to: fromNode.id, ...(label ? { label } : {}), ...(props ? { props } : {}) });
        }
      } else {
        report.push({ line: no, status: 'skipped', message: `Rel(${fromAlias}, ${toAlias}): unknown endpoint` });
      }
    }
  }

  const diagram = hasDeploy ? 'c4.deployment' : hasComponent ? 'c4.component' : hasContainer ? 'c4.container' : 'c4.context';
  const vid = purCleanId(viewId || 'c4-view');
  // Show leaf/non-container nodes plus top-level nodes unless subject
  const parentIds = new Set(nodes.map(n => n.parent).filter(Boolean));
  const nodeIds = nodes.filter(n => !parentIds.has(n.id)).map(n => n.id);
  const view = { id: vid, diagram, ...(title ? { title } : {}), nodeIds };
  return { model: { schemaVersion: 2, ...(title ? { title } : {}), root: vid, nodes, edges, views: [view] }, report };
}

function purReadClass(items, title, viewId) {
  const uniq = purMakeIdGen();
  const classes = new Map(), packages = new Map(), edges = [], pkgStack = [];
  let curCls = null;

  const ensureCls = (rawName, type = 'uml.Class', label) => {
    const id = purCleanId(rawName);
    if (!classes.has(id)) {
      const parent = pkgStack.length ? pkgStack[pkgStack.length - 1] : undefined;
      classes.set(id, { id, type, label: label || rawName, ...(parent ? { parent } : {}), members: [] });
    } else if (type !== 'uml.Class' && classes.get(id).type === 'uml.Class') {
      classes.get(id).type = type;
      if (label) classes.get(id).label = label;
    }
    return classes.get(id);
  };

  for (const { t } of items) {
    if (t === '}') {
      if (curCls) curCls = null;
      else if (pkgStack.length) pkgStack.pop();
      continue;
    }

    if (curCls) {
      if (!t || t === '--' || t === '..' || t === '==') continue;
      if (curCls.type === 'uml.Enumeration' && !t.includes('(') && !t.includes(':')) {
        curCls.members.push({ id: uniq(`${curCls.id}.${t}`), type: 'uml.EnumerationLiteral', label: t });
        continue;
      }
      let s = t, vis;
      const vm = /^([+\-#~])\s*(.*)$/.exec(s);
      if (vm) { vis = { '+': 'public', '-': 'private', '#': 'protected', '~': 'package' }[vm[1]]; s = vm[2].trim(); }
      const om = /^([\w$]+)\s*\(([^)]*)\)\s*(?::\s*(.+))?$/.exec(s);
      if (om) {
        const params = om[2].trim() ? om[2].split(',').map(p => {
          const pm = /^([^:]+):\s*(.+)$/.exec(p.trim());
          return pm ? { name: pm[1].trim(), valueType: pm[2].trim() } : { name: p.trim() };
        }) : [];
        const props = { ...(vis ? { visibility: vis } : {}), ...(params.length ? { parameters: params } : {}), ...(om[3] ? { returnType: om[3].trim() } : {}) };
        curCls.members.push({ id: uniq(`${curCls.id}.${om[1]}`), type: 'uml.Operation', label: om[1], ...(Object.keys(props).length ? { props } : {}) });
      } else {
        const am = /^([^:]+):\s*(.+)$/.exec(s);
        const label = am ? am[1].trim() : s;
        const valueType = am ? am[2].trim() : undefined;
        const props = { ...(vis ? { visibility: vis } : {}), ...(valueType ? { valueType } : {}) };
        curCls.members.push({ id: uniq(`${curCls.id}.${label}`), type: 'uml.Property', label, ...(Object.keys(props).length ? { props } : {}) });
      }
      continue;
    }

    const pm = /^(?:package|namespace)\s+(?:"([^"]+)"\s+as\s+([^\s{]+)|([^\s{]+))(?:\s*\{)?$/i.exec(t);
    if (pm) {
      const id = purCleanId(pm[2] || pm[3]), label = pm[1] || pm[3] || id;
      const parent = pkgStack.length ? pkgStack[pkgStack.length - 1] : undefined;
      if (!packages.has(id)) packages.set(id, { id, type: 'uml.Package', label, ...(parent ? { parent } : {}) });
      if (t.endsWith('{')) pkgStack.push(id);
      continue;
    }

    const cm = /^(abstract\s+)?(class|interface|enum|entity)\s+(?:"([^"]+)"\s+as\s+([^\s<{]+)|([^\s<{]+))(?:\s*<<([^>]+)>>)?(?:\s*\{)?$/i.exec(t);
    if (cm) {
      const isAbs = !!cm[1], kw = cm[2].toLowerCase(), label = cm[3] || cm[5], rawId = cm[4] || cm[5], st = cm[6];
      const type = kw === 'interface' ? 'uml.Interface' : kw === 'enum' ? 'uml.Enumeration' : 'uml.Class';
      const node = ensureCls(rawId, type, label);
      const props = { ...(node.props || {}) };
      if (isAbs) props.isAbstract = true;
      if (st) props.stereotypes = [st.trim()];
      if (Object.keys(props).length) node.props = props;
      if (t.endsWith('{')) curCls = node;
      continue;
    }

    const rm = /^([^\s"]+)(?:\s+"([^"]*)")?\s+(<\|--|--\|>|<\|\.\.|\.\.\|>|\*--|--\*|o--|--o|-->|<--|\.\.>|\.\.>|<\.\.|--|\.\.)\s+(?:"([^"]*)"\s+)?([^\s:]+)(?:\s*:\s*(.+))?$/.exec(t);
    if (rm) {
      const [, a, c1, arrow, c2, b, lbl] = rm;
      const na = ensureCls(a), nb = ensureCls(b);
      let from = na.id, to = nb.id, type = 'uml.Association';
      const ends = {};
      if (arrow === '--|>') { type = 'uml.Generalization'; }
      else if (arrow === '<|--') { type = 'uml.Generalization'; [from, to] = [to, from]; }
      else if (arrow === '..|>') { type = 'uml.InterfaceRealization'; if (nb.type === 'uml.Class') nb.type = 'uml.Interface'; }
      else if (arrow === '<|..') { type = 'uml.InterfaceRealization'; [from, to] = [to, from]; if (na.type === 'uml.Class') na.type = 'uml.Interface'; }
      else if (arrow === '..>' || arrow === '..>') { type = 'uml.Dependency'; }
      else if (arrow === '<..') { type = 'uml.Dependency'; [from, to] = [to, from]; }
      else {
        if (c1) ends.from = { multiplicity: c1 };
        if (c2) ends.to = { multiplicity: c2 };
        if (arrow.startsWith('*')) ends.from = { ...(ends.from || {}), aggregation: 'composite' };
        else if (arrow.endsWith('*')) ends.to = { ...(ends.to || {}), aggregation: 'composite' };
        else if (arrow.startsWith('o')) ends.from = { ...(ends.from || {}), aggregation: 'shared' };
        else if (arrow.endsWith('o')) ends.to = { ...(ends.to || {}), aggregation: 'shared' };
        else if (arrow === '-->') ends.to = { ...(ends.to || {}), navigable: true };
        else if (arrow === '<--') ends.from = { ...(ends.from || {}), navigable: true };
      }
      const props = Object.keys(ends).length ? { ends } : undefined;
      edges.push({ id: uniq(`${from}-${to}`), type, from, to, ...(lbl ? { label: lbl.trim() } : {}), ...(props ? { props } : {}) });
    }
  }

  const nodes = [...packages.values(), ...classes.values()].map(n => {
    if (n.members && !n.members.length) { const { members, ...rest } = n; return rest; }
    return n;
  });
  const vid = purCleanId(viewId || 'class-diagram');
  return { model: { schemaVersion: 2, ...(title ? { title } : {}), root: vid, nodes, edges, views: [{ id: vid, diagram: 'uml.class', ...(title ? { title } : {}), nodeIds: nodes.map(n => n.id) }] }, report: [] };
}

function purReadSequence(items, title, viewId) {
  const uniq = purMakeIdGen();
  const lifelines = new Map(), edges = [], fragments = [], stack = [];
  const ensureLife = (name, label, stereo) => {
    const id = purCleanId(name);
    if (!lifelines.has(id)) {
      lifelines.set(id, { id, type: 'uml.Lifeline', label: label || name, ...(stereo ? { props: { stereotypes: [stereo] } } : {}) });
    }
    return lifelines.get(id);
  };
  const curParent = () => (stack.length ? stack[stack.length - 1].curOpId : undefined);
  let creating = null;

  for (const { t } of items) {
    if (/^(?:autonumber|activate|deactivate|note)\b/i.test(t)) continue;
    const pm = /^(participant|actor|boundary|control|entity|database|collections|queue)\s+(?:"([^"]+)"\s+as\s+(\S+)|(\S+)(?:\s+as\s+"?([^"]+)"?)?)/i.exec(t);
    if (pm) {
      const kw = pm[1].toLowerCase();
      const id = pm[3] || pm[4], label = pm[2] || pm[5] || id;
      ensureLife(id, label, kw !== 'participant' ? kw : undefined);
      continue;
    }
    if (/^create\s+/i.test(t)) { creating = t.replace(/^create\s+(?:participant|actor)?\s*/i, '').trim(); continue; }
    const fm = /^(alt|opt|loop|par|break)\b(.*)$/i.exec(t);
    if (fm) {
      const op = fm[1].toLowerCase(), fid = uniq(op), oid = uniq(`${fid}.1`), guard = fm[2].trim();
      const frag = { id: fid, type: 'uml.CombinedFragment', ...(curParent() ? { parent: curParent() } : {}), props: { operator: op }, members: [{ id: oid, type: 'uml.InteractionOperand', ...(guard ? { label: guard } : {}) }] };
      fragments.push(frag);
      stack.push({ frag, curOpId: oid });
      continue;
    }
    if (/^(else|and)\b/i.test(t) && stack.length) {
      const top = stack[stack.length - 1], guard = t.replace(/^(?:else|and)\s*/i, '').trim();
      const oid = uniq(`${top.frag.id}.${top.frag.members.length + 1}`);
      top.frag.members.push({ id: oid, type: 'uml.InteractionOperand', ...(guard ? { label: guard } : {}) });
      top.curOpId = oid;
      continue;
    }
    if (t === 'end' && stack.length) { stack.pop(); continue; }

    const mm = /^([^\s<-]+)\s*(<<?--|<<?-|->>|-->>|->|-->|<-|<--)\s*([^\s:]+)(?:\s*:\s*(.*))?$/.exec(t);
    if (mm) {
      let [, a, arrow, b, lbl] = mm;
      if (arrow.startsWith('<')) [a, b] = [b, a];
      const la = ensureLife(a), lb = ensureLife(b);
      let sort = arrow.includes('--') ? 'reply' : arrow.includes('->>') ? 'call' : 'call';
      if (creating && (creating === b || creating === lb.id)) { sort = 'create'; creating = null; }
      const parent = curParent();
      edges.push({ id: uniq(`${la.id}-${lb.id}`), type: 'uml.Message', from: la.id, to: lb.id, ...(lbl ? { label: lbl.trim() } : {}), ...(parent ? { parent } : {}), props: { sort } });
    }
  }

  const nodes = [...lifelines.values()], vid = purCleanId(viewId || 'sequence-diagram');
  const view = { id: vid, diagram: 'uml.sequence', ...(title ? { title } : {}), nodeIds: nodes.map(n => n.id), edges, ...(fragments.length ? { fragments } : {}) };
  return { model: { schemaVersion: 2, ...(title ? { title } : {}), root: vid, nodes, edges: [], views: [view] }, report: [] };
}

function purReadComponent(items, title, viewId) {
  const uniq = purMakeIdGen();
  const nodes = new Map(), edges = [], stack = [];
  const ensure = (raw, type = 'uml.Component', label) => {
    const id = purCleanId(raw);
    if (!nodes.has(id)) {
      const parent = stack.length ? stack[stack.length - 1] : undefined;
      nodes.set(id, { id, type, label: label || raw, ...(parent ? { parent } : {}) });
    }
    return nodes.get(id);
  };

  for (const { t } of items) {
    if (t === '}') { if (stack.length) stack.pop(); continue; }
    const gm = /^(package|node|cloud|folder|frame)\s+(?:"([^"]+)"\s+as\s+([^\s{]+)|([^\s{]+))(?:\s*\{)?$/i.exec(t);
    if (gm) {
      const kw = gm[1].toLowerCase(), id = purCleanId(gm[3] || gm[4]), label = gm[2] || gm[4] || id;
      const type = kw === 'package' || kw === 'folder' || kw === 'frame' ? 'uml.Package' : 'uml.Node';
      ensure(id, type, label);
      if (t.endsWith('{')) stack.push(id);
      continue;
    }
    const cm = /^(component|interface|database)\s+(?:"([^"]+)"|\[([^\]]+)\]|(\S+))(?:\s+as\s+(\S+))?/i.exec(t);
    if (cm && !t.includes('->') && !t.includes('..')) {
      const kw = cm[1].toLowerCase(), label = cm[2] || cm[3] || cm[4], id = cm[5] || label;
      const type = kw === 'interface' ? 'uml.Interface' : 'uml.Component';
      ensure(id, type, label);
      continue;
    }
    const bm = /^\[([^\]]+)\](?:\s+as\s+(\S+))?$/.exec(t);
    if (bm) { ensure(bm[2] || bm[1], 'uml.Component', bm[1]); continue; }
    const im = /^\(\)\s+"?([^"]+)"?(?:\s+as\s+(\S+))?$/.exec(t);
    if (im) { ensure(im[2] || im[1], 'uml.Interface', im[1]); continue; }

    const rm = /^(?:\[([^\]]+)\]|([^\s-]+))\s*(-->|\.\.>|->|--|\.\.)\s*(?:\[([^\]]+)\]|([^\s:]+))(?:\s*:\s*(.+))?$/.exec(t);
    if (rm) {
      const a = rm[1] || rm[2], arrow = rm[3], b = rm[4] || rm[5], lbl = rm[6];
      const na = ensure(a), nb = ensure(b);
      const type = arrow.includes('..') ? 'uml.Dependency' : 'uml.Dependency';
      edges.push({ id: uniq(`${na.id}-${nb.id}`), type, from: na.id, to: nb.id, ...(lbl ? { label: lbl.trim() } : {}) });
    }
  }

  const list = [...nodes.values()], vid = purCleanId(viewId || 'component-diagram');
  return { model: { schemaVersion: 2, ...(title ? { title } : {}), root: vid, nodes: list, edges, views: [{ id: vid, diagram: 'uml.component', ...(title ? { title } : {}), nodeIds: list.map(n => n.id) }] }, report: [] };
}

function purReadActivity(items, title, viewId) {
  const uniq = purMakeIdGen();
  const nodes = [], edges = [], partStack = [];
  let prevId = null;
  const ifStack = [];

  const addNode = (type, label, idHint) => {
    const id = uniq(idHint || type.split('.').pop().toLowerCase());
    const parent = partStack.length ? partStack[partStack.length - 1] : undefined;
    const n = { id, type, ...(label ? { label } : {}), ...(parent ? { parent } : {}) };
    nodes.push(n);
    return n;
  };
  const link = (from, to, label) => {
    if (from && to) edges.push({ id: uniq(`${from}-${to}`), type: 'uml.ControlFlow', from, to, ...(label ? { label } : {}) });
  };

  for (const { t } of items) {
    if (t === '}') { if (partStack.length) partStack.pop(); continue; }
    const pm = /^partition\s+"?([^"{]+)"?\s*\{?$/i.exec(t);
    if (pm) {
      const p = addNode('uml.ActivityPartition', pm[1].trim(), pm[1].trim());
      if (t.endsWith('{')) partStack.push(p.id);
      continue;
    }
    if (t === 'start') { prevId = addNode('uml.InitialNode', undefined, 'start').id; continue; }
    if (t === 'stop' || t === 'end') {
      const f = addNode(t === 'stop' ? 'uml.ActivityFinalNode' : 'uml.FlowFinalNode', undefined, t);
      link(prevId, f.id);
      prevId = null;
      continue;
    }
    const am = /^:([^;]+);$/.exec(t);
    if (am) {
      const act = addNode('uml.Action', am[1].trim(), am[1].trim().toLowerCase().replace(/[^a-z0-9]+/g, '-'));
      const topIf = ifStack[ifStack.length - 1];
      const guard = topIf && topIf.pendingGuard ? topIf.pendingGuard : undefined;
      if (topIf) topIf.pendingGuard = null;
      link(prevId, act.id, guard);
      prevId = act.id;
      continue;
    }
    const im = /^if\s*\(([^)]*)\)\s*then(?:\s*\(([^)]*)\))?/i.exec(t);
    if (im) {
      const dec = addNode('uml.DecisionNode', im[1].trim(), 'decision');
      link(prevId, dec.id);
      ifStack.push({ decId: dec.id, branchEnds: [], pendingGuard: im[2] ? im[2].trim() : null });
      prevId = dec.id;
      continue;
    }
    const em = /^else(?:\s*\(([^)]*)\))?/i.exec(t);
    if (em && ifStack.length) {
      const top = ifStack[ifStack.length - 1];
      if (prevId) top.branchEnds.push(prevId);
      top.pendingGuard = em[1] ? em[1].trim() : 'else';
      prevId = top.decId;
      continue;
    }
    if (t === 'endif' && ifStack.length) {
      const top = ifStack.pop();
      if (prevId) top.branchEnds.push(prevId);
      const merge = addNode('uml.MergeNode', undefined, 'merge');
      for (const b of top.branchEnds) link(b, merge.id);
      prevId = merge.id;
      continue;
    }
  }

  const vid = purCleanId(viewId || 'activity-diagram');
  return { model: { schemaVersion: 2, ...(title ? { title } : {}), root: vid, nodes, edges, views: [{ id: vid, diagram: 'uml.activity', ...(title ? { title } : {}), nodeIds: nodes.map(n => n.id) }] }, report: [] };
}

function purReadState(items, title, viewId) {
  const uniq = purMakeIdGen();
  const states = new Map(), edges = [], stack = [];
  const scopeKey = () => (stack.length ? stack[stack.length - 1].scopeId : '');
  const ensureState = (raw, label) => {
    const id = purCleanId(raw);
    if (!states.has(id)) {
      const parent = scopeKey() || undefined;
      states.set(id, { id, type: 'uml.State', label: label || raw, ...(parent ? { parent } : {}) });
    } else if (label) {
      states.get(id).label = label;
    }
    return states.get(id);
  };
  const starNodes = new Map();
  const getStar = isStart => {
    const k = `${scopeKey()}\0${isStart ? 'start' : 'end'}`;
    if (!starNodes.has(k)) {
      const parent = scopeKey() || undefined;
      const id = uniq(parent ? `${parent}.${isStart ? 'start' : 'end'}` : (isStart ? 'start' : 'end'));
      const n = isStart ? { id, type: 'uml.Pseudostate', ...(parent ? { parent } : {}), props: { kind: 'initial' } }
        : { id, type: 'uml.FinalState', ...(parent ? { parent } : {}) };
      starNodes.set(k, n);
      states.set(id, n);
    }
    return starNodes.get(k);
  };

  for (const { t } of items) {
    if (t === '}') { if (stack.length) stack.pop(); continue; }
    if (t === '--' && stack.length) {
      const top = stack[stack.length - 1];
      if (!top.regions) {
        const r1 = uniq(`${top.state.id}.r1`);
        top.state.members = [...(top.state.members || []), { id: r1, type: 'uml.Region' }];
        top.regions = [r1];
        for (const s of states.values()) if (s.parent === top.state.id) s.parent = r1;
      }
      const rk = uniq(`${top.state.id}.r${top.regions.length + 1}`);
      top.state.members.push({ id: rk, type: 'uml.Region' });
      top.regions.push(rk);
      top.scopeId = rk;
      continue;
    }
    const sm = /^state\s+(?:"([^"]+)"\s+as\s+(\S+)|(\S+))(?:\s*<<(fork|join|choice)>>)?(\s*\{)?$/i.exec(t);
    if (sm) {
      const id = sm[2] || sm[3], label = sm[1] || id, pseudo = sm[4];
      const st = ensureState(id, label);
      if (pseudo) { st.type = 'uml.Pseudostate'; st.props = { kind: pseudo.toLowerCase() }; delete st.label; }
      if (sm[5]) stack.push({ state: st, scopeId: st.id, regions: null });
      continue;
    }
    const tm = /^(\[\*\]|\S+)\s*-+>\s*(\[\*\]|[^\s:]+)(?:\s*:\s*(.+))?$/.exec(t);
    if (tm) {
      const [, a, b, lbl] = tm;
      const na = a === '[*]' ? getStar(true) : ensureState(a);
      const nb = b === '[*]' ? getStar(false) : ensureState(b);
      edges.push({ id: uniq(`${na.id}-${nb.id}`), type: 'uml.Transition', from: na.id, to: nb.id, ...(lbl ? { label: lbl.trim() } : {}) });
      continue;
    }
    const am = /^([^\s:]+)\s*:\s*(entry|do|exit)\s*\/\s*(.+)$/i.exec(t);
    if (am) {
      const st = ensureState(am[1]);
      st.props = { ...(st.props || {}), [am[2].toLowerCase()]: am[3].trim() };
    }
  }

  const nodes = [...states.values()], vid = purCleanId(viewId || 'state-diagram');
  return { model: { schemaVersion: 2, ...(title ? { title } : {}), root: vid, nodes, edges, views: [{ id: vid, diagram: 'uml.state-machine', ...(title ? { title } : {}), nodeIds: nodes.map(n => n.id) }] }, report: [] };
}

function readPlantUml(text) {
  const report = [];
  const empty = () => ({ model: { schemaVersion: 2, root: 'plantuml-1', nodes: [], edges: [], views: [{ id: 'plantuml-1', nodeIds: [] }] }, report });
  if (typeof text !== 'string' || !text.trim()) {
    report.push({ line: 1, status: 'skipped', message: 'not PlantUML text: nothing read' });
    return empty();
  }
  if (text.length > PUR_LIMIT) {
    report.push({ line: 1, status: 'skipped', message: `over ${PUR_LIMIT} characters: nothing read` });
    return empty();
  }
  try {
    const lines = text.split(/\r\n?|\n/);
    let viewId, title;
    const body = [];
    for (const item of purStripComments(lines)) {
      const { t } = item;
      const sm = /^@startuml(?:\s+(\S+))?/i.exec(t);
      if (sm) { if (sm[1]) viewId = sm[1]; continue; }
      if (/^@enduml\b/i.test(t)) break;
      const tm = /^title\s*:?\s*(.+)$/i.exec(t);
      if (tm) { title = tm[1].trim().replace(/^"|"$/g, ''); continue; }
      body.push(item);
    }
    const kind = purDetectKind(body);
    if (kind === 'c4') return purReadC4(body, title, viewId, report);
    if (kind === 'sequence') return purReadSequence(body, title, viewId);
    if (kind === 'state') return purReadState(body, title, viewId);
    if (kind === 'activity') return purReadActivity(body, title, viewId);
    if (kind === 'component') return purReadComponent(body, title, viewId);
    return purReadClass(body, title, viewId);
  } catch (e) {
    report.push({ line: 1, status: 'skipped', message: `PlantUML parse error (${e && e.message || e})` });
    return empty();
  }
}

export { readPlantUml };
