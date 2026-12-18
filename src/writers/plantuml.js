const PUW_STR = s => (typeof s === 'string' ? s : typeof s === 'number' || typeof s === 'boolean' ? String(s) : '');
// a value on one line: every line break (CR, LF, U+2028, U+2029) a space, so no value starts a line of its own (a
// directive such as !include), every other control character but tab dropped (so none hides a line's real first
// character), and the invisible bidirectional controls, zero-width characters and byte order mark (U+202A-202E,
// U+2066-2069, U+200B-200F, U+FEFF) dropped too, so no text reads other than it runs (audit R4); no double quote to end
// the quoted string it sits in (each written "'"), and no "/'" anywhere, which opens a block comment mid-line: its quote
// is written as the character reference &#x27;, which PlantUML draws as "'" (audit R4); and no "%" that starts a call
// the preprocessor runs (%getenv(...)): that one is written as the character reference &#x25;, which PlantUML draws as "%"
const PUW_SAFE = s => PUW_STR(s).replace(/"/g, "'").replace(/\r\n?|[\n\u2028\u2029]/g, ' ')
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(/%(?=[\w$])/g, '&#x25;')
  .replace(/\/'/g, '/&#x27;');
// a line of a class body whose text starts (after spaces) with "!" (a directive), "@" (@enduml), "}" (the body's end),
// "'" (a comment) or "/'" (a block comment): that first character is written as its character reference, which
// PlantUML draws as the character itself
const PUW_LEAD = { '!': '&#x21;', '@': '&#x40;', '}': '&#x7D;', "'": '&#x27;', '/': '&#x2F;' };
const puwLead = s => s.replace(/^(\s*)([!@}']|\/(?='))/, (_, ws, c) => ws + PUW_LEAD[c]);

function puwId(id) {
  const s = PUW_STR(id);
  return /^[A-Za-z_][\w.-]*$/.test(s) ? s : `"${PUW_SAFE(s)}"`;
}

function writePlantUml(model, viewId) {
  const m = model && typeof model === 'object' ? model : {};
  const arr = x => (Array.isArray(x) ? x : []);
  const views = arr(m.views).filter(v => v && typeof v === 'object');
  const view = viewId != null ? views.find(v => v.id === viewId) : views[0];
  const diagram = (view && view.diagram) || '';
  const title = (view && view.title) || m.title;

  const nodeById = new Map();
  for (const n of arr(m.nodes)) if (n && n.id != null) nodeById.set(n.id, n);
  if (view) for (const n of arr(view.nodes)) if (n && n.id != null) nodeById.set(n.id, n);
  const shownIds = view && Array.isArray(view.nodeIds) ? view.nodeIds : [...nodeById.keys()];
  const shownSet = new Set(shownIds);
  const nodes = shownIds.map(id => nodeById.get(id)).filter(Boolean);
  const edgeById = new Map();
  for (const e of arr(m.edges)) if (e && e.id != null) edgeById.set(e.id, e);
  const edges = view && Array.isArray(view.edges)
    ? view.edges.map(e => (typeof e === 'string' ? edgeById.get(e) : e)).filter(Boolean)
    : arr(m.edges).filter(e => e && shownSet.has(e.from) && shownSet.has(e.to));

  const out = [`@startuml${view && PUW_SAFE(view.id) ? ' ' + PUW_SAFE(view.id) : ''}`];
  if (PUW_SAFE(title).trim()) out.push(`title ${PUW_SAFE(title)}`);

  if (diagram.startsWith('c4.')) {
    // PlantUML's bundled standard library, so rendering fetches nothing over the network
    out.push('!include <C4/C4_Component>');
    // a deployment node's macros (Deployment_Node) are C4_Deployment's, which C4_Component does not include (audit R4)
    if (nodes.some(n => n.type === 'c4.DeploymentNode')) out.push('!include <C4/C4_Deployment>');
    const c4Nodes = nodes.filter(n => n.type !== 'uml.Comment');
    const c4ShownSet = new Set(c4Nodes.map(n => n.id));
    const childrenOf = new Map();
    for (const n of c4Nodes) {
      if (n.parent && c4ShownSet.has(n.parent) && n.parent !== n.id) {
        if (!childrenOf.has(n.parent)) childrenOf.set(n.parent, []);
        childrenOf.get(n.parent).push(n);
      }
    }
    const emitC4 = (n, pad) => {
      const p = n.props || {}, ext = p.external ? '_Ext' : '';
      const sub = p.shape === 'cylinder' ? 'Db' : p.shape === 'pipe' ? 'Queue' : '';
      const kids = childrenOf.get(n.id) || [];
      if (kids.length) {
        const bMacro = n.type === 'c4.DeploymentNode' ? 'Deployment_Node' : n.type === 'c4.Container' ? 'Container_Boundary' : 'System_Boundary';
        out.push(`${pad}${bMacro}(${puwId(n.id)}, "${PUW_SAFE(n.label || n.id)}") {`);
        for (const k of kids) emitC4(k, pad + '  ');
        out.push(`${pad}}`);
        return;
      }
      if (n.type === 'c4.Person') {
        out.push(`${pad}Person${ext}(${puwId(n.id)}, "${PUW_SAFE(n.label || n.id)}", "${PUW_SAFE(p.description || '')}")`);
      } else if (n.type === 'c4.SoftwareSystem') {
        out.push(`${pad}System${sub}${ext}(${puwId(n.id)}, "${PUW_SAFE(n.label || n.id)}", "${PUW_SAFE(p.description || '')}")`);
      } else if (n.type === 'c4.Container' || n.type === 'c4.ContainerInstance') {
        out.push(`${pad}Container${sub}${ext}(${puwId(n.id)}, "${PUW_SAFE(n.label || n.id)}", "${PUW_SAFE(p.technology || '')}", "${PUW_SAFE(p.description || '')}")`);
      } else if (n.type === 'c4.DeploymentNode') {
        out.push(`${pad}Deployment_Node(${puwId(n.id)}, "${PUW_SAFE(n.label || n.id)}", "${PUW_SAFE(p.technology || '')}", "${PUW_SAFE(p.description || '')}")`);
      } else {
        out.push(`${pad}Component${sub}${ext}(${puwId(n.id)}, "${PUW_SAFE(n.label || n.id)}", "${PUW_SAFE(p.technology || '')}", "${PUW_SAFE(p.description || '')}")`);
      }
    };
    const roots = c4Nodes.filter(n => !n.parent || !c4ShownSet.has(n.parent));
    for (const r of roots) emitC4(r, '');
    for (const n of nodes.filter(x => x.type === 'uml.Comment')) {
      const link = edges.find(e => (e.from === n.id || e.to === n.id) && (e.from === n.id ? c4ShownSet.has(e.to) : c4ShownSet.has(e.from)));
      const target = link ? (link.from === n.id ? link.to : link.from) : '';
      if (target) out.push(`note right of ${puwId(target)} : ${PUW_SAFE(n.label || '')}`);
    }
    for (const e of edges) {
      if (e.type && e.type !== 'c4.Relationship') continue;
      if (!c4ShownSet.has(e.from) || !c4ShownSet.has(e.to)) continue;
      const p = e.props || {};
      out.push(`Rel(${puwId(e.from)}, ${puwId(e.to)}, "${PUW_SAFE(e.label || '')}"${p.technology ? `, "${PUW_SAFE(p.technology)}"` : ''})`);
    }
  } else if (diagram === 'uml.sequence') {
    for (const n of nodes) {
      const st = n.props && Array.isArray(n.props.stereotypes) && n.props.stereotypes[0];
      const kw = ['actor', 'boundary', 'control', 'entity', 'database', 'collections', 'queue'].includes(st) ? st : 'participant';
      out.push(`${kw} "${PUW_SAFE(PUW_STR(n.label) || n.id)}" as ${puwId(n.id)}`);
    }
    for (const e of edges) {
      if (e.type !== 'uml.Message') continue;
      const sort = e.props && e.props.sort;
      const arrow = sort === 'reply' ? '-->>' : sort === 'async' ? '->>' : '->';
      if (sort === 'create') out.push(`create ${puwId(e.to)}`);
      out.push(`${puwId(e.from)} ${arrow} ${puwId(e.to)}${PUW_STR(e.label) ? ' : ' + PUW_SAFE(e.label) : ''}`);
    }
  } else if (diagram === 'uml.state-machine') {
    const kidsOf = new Map();
    for (const n of nodes) {
      const p = n.parent || '';
      if (!kidsOf.has(p)) kidsOf.set(p, []);
      kidsOf.get(p).push(n);
    }
    const isStar = n => !!n && (n.type === 'uml.FinalState' || (n.type === 'uml.Pseudostate' && n.props && n.props.kind === 'initial'));
    const starName = id => (isStar(nodeById.get(id)) ? '[*]' : puwId(id));
    const line = e => `${starName(e.from)} --> ${starName(e.to)}${e.label ? ' : ' + PUW_SAFE(e.label) : ''}`;
    // a transition from a nested initial state or to a nested final one is written inside its composite state's block,
    // where [*] means that state's own start or end (at the top level it would mean the machine's)
    const ownerOf = new Map(); // a region's id -> the state that holds it
    for (const n of nodes) for (const r of arr(n.members)) if (r && r.type === 'uml.Region' && r.id != null) ownerOf.set(r.id, n.id);
    // whether a state sits (at any depth, through regions) inside the composite state holder
    const within = (id, holder) => {
      const seen = new Set();
      for (let n = nodeById.get(id); n && n.parent != null && n.parent !== '' && !seen.has(n);) {
        seen.add(n);
        const owner = ownerOf.get(n.parent) || n.parent;
        if (owner === holder) return true;
        n = nodeById.get(owner);
      }
      return false;
    };
    const inside = new Map(), written = new Set();
    for (const e of edges) {
      const star = isStar(nodeById.get(e.from)) ? nodeById.get(e.from) : isStar(nodeById.get(e.to)) ? nodeById.get(e.to) : null;
      const holder = star && star.parent ? (ownerOf.get(star.parent) || star.parent) : '';
      // only when the other end is inside the same composite state too; else the line is written at the top level
      if (!holder || !within(star.id === e.from ? e.to : e.from, holder)) continue;
      if (!inside.has(holder)) inside.set(holder, []);
      inside.get(holder).push(e);
    }
    const emitState = (n, pad) => {
      if (isStar(n)) return;
      if (n.type === 'uml.Pseudostate') {
        out.push(`${pad}state ${puwId(n.id)} <<${PUW_SAFE(n.props && n.props.kind || 'choice')}>>`);
        return;
      }
      const sub = kidsOf.get(n.id) || [];
      const regs = arr(n.members).filter(m => m && m.type === 'uml.Region');
      if (sub.length || regs.length) {
        out.push(`${pad}state "${PUW_SAFE(n.label || n.id)}" as ${puwId(n.id)} {`);
        for (const s of sub) emitState(s, pad + '  ');
        for (const r of regs) for (const s of kidsOf.get(r.id) || []) emitState(s, pad + '  ');
        for (const e of inside.get(n.id) || []) if (!written.has(e)) { written.add(e); out.push(`${pad}  ${line(e)}`); }
        out.push(`${pad}}`);
      } else {
        out.push(`${pad}state "${PUW_SAFE(n.label || n.id)}" as ${puwId(n.id)}`);
      }
      const p = n.props || {};
      for (const k of ['entry', 'do', 'exit']) if (p[k]) out.push(`${pad}${puwId(n.id)} : ${k} / ${PUW_SAFE(p[k])}`);
    };
    for (const n of kidsOf.get('') || []) emitState(n, '');
    for (const e of edges) if (!written.has(e)) out.push(line(e));
  } else if (diagram === 'uml.activity') {
    for (const n of nodes) {
      if (n.type === 'uml.InitialNode') out.push('start');
      else if (n.type === 'uml.ActivityFinalNode') out.push('stop');
      else if (n.type === 'uml.FlowFinalNode') out.push('end');
      else if (n.type === 'uml.Action') out.push(`:${PUW_SAFE(n.label || n.id)};`);
    }
  } else if (diagram === 'uml.component') {
    for (const n of nodes) {
      if (n.type === 'uml.Interface') out.push(`interface "${PUW_SAFE(n.label || n.id)}" as ${puwId(n.id)}`);
      else if (n.type === 'uml.Package') out.push(`package "${PUW_SAFE(n.label || n.id)}" as ${puwId(n.id)} { }`);
      else out.push(`component "${PUW_SAFE(n.label || n.id)}" as ${puwId(n.id)}`);
    }
    for (const e of edges) {
      out.push(`${puwId(e.from)} ..> ${puwId(e.to)}${e.label ? ' : ' + PUW_SAFE(e.label) : ''}`);
    }
  } else {
    // uml.class or generic map
    const visChar = { public: '+', private: '-', protected: '#', package: '~' };
    for (const n of nodes) {
      if (n.type === 'uml.Package') { out.push(`package "${PUW_SAFE(n.label || n.id)}" as ${puwId(n.id)}`); continue; }
      const kw = n.type === 'uml.Interface' ? 'interface' : n.type === 'uml.Enumeration' ? 'enum' : n.props && n.props.isAbstract ? 'abstract class' : 'class';
      const st = n.props && Array.isArray(n.props.stereotypes) && PUW_SAFE(n.props.stereotypes[0]) ? ` <<${PUW_SAFE(n.props.stereotypes[0])}>>` : '';
      const ms = arr(n.members);
      if (!ms.length) {
        out.push(`${kw} "${PUW_SAFE(n.label || n.id)}" as ${puwId(n.id)}${st}`);
      } else {
        out.push(`${kw} "${PUW_SAFE(n.label || n.id)}" as ${puwId(n.id)}${st} {`);
        for (const mem of ms) {
          const p = mem.props || {}, v = visChar[p.visibility] || '';
          if (mem.type === 'uml.EnumerationLiteral') out.push(`  ${puwLead(PUW_SAFE(mem.label))}`);
          else if (mem.type === 'uml.Operation') {
            const ps = arr(p.parameters).filter(a => a && typeof a === 'object').map(a => `${PUW_SAFE(a.name)}${PUW_SAFE(a.valueType) ? ': ' + PUW_SAFE(a.valueType) : ''}`).join(', ');
            out.push(`  ${puwLead(`${v}${PUW_SAFE(mem.label)}(${ps})${PUW_SAFE(p.returnType) ? ': ' + PUW_SAFE(p.returnType) : ''}`)}`);
          } else {
            out.push(`  ${puwLead(`${v}${PUW_SAFE(mem.label)}${PUW_SAFE(p.valueType) ? ': ' + PUW_SAFE(p.valueType) : ''}`)}`);
          }
        }
        out.push('}');
      }
    }
    for (const e of edges) {
      const arrow = e.type === 'uml.Generalization' ? '--|>' : e.type === 'uml.InterfaceRealization' ? '..|>' : e.type === 'uml.Dependency' ? '..>' : '-->';
      const ends = (e.props && e.props.ends) || {};
      const c1 = ends.from && PUW_SAFE(ends.from.multiplicity) ? ` "${PUW_SAFE(ends.from.multiplicity)}"` : '';
      const c2 = ends.to && PUW_SAFE(ends.to.multiplicity) ? `"${PUW_SAFE(ends.to.multiplicity)}" ` : '';
      out.push(`${puwId(e.from)}${c1} ${arrow} ${c2}${puwId(e.to)}${PUW_STR(e.label) ? ' : ' + PUW_SAFE(e.label) : ''}`);
    }
  }

  out.push('@enduml', '');
  return out.join('\n');
}

export { writePlantUml };
