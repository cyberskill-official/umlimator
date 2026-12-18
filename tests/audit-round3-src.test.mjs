// Round 3 of the audit fix loop: SQL DDL allowlists and quoting, PlantUML line starts, Mermaid directives, unique ids in
// the XMI, ArchiMate and Draw.io writers, and numbered (not dropped) Kubernetes ids.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { exportSqlDdl } from '../src/writers/sql-ddl.js';
import { writePlantUml } from '../src/writers/plantuml.js';
import { writeXmi } from '../src/writers/xmi.js';
import { writeArchimateXml } from '../src/writers/archimate.js';
import { writeDrawio } from '../src/writers/drawio.js';
import { readDrawio } from '../src/readers/drawio.js';
import { readXmi } from '../src/readers/xmi.js';
import { extractK8sHelm } from '../src/sync/k8s-helm.js';
import { readMermaidFlowchart, writeMermaidFlowchart } from '../src/readers/mermaid-flowchart.js';
import { readMermaidClass, writeMermaidClass } from '../src/readers/mermaid-class.js';
import { readMermaidState, writeMermaidState } from '../src/readers/mermaid-state.js';
import { readMermaidSequence, writeMermaidSequence } from '../src/readers/mermaid-sequence.js';
import { readMermaidMindmap, writeMermaidMindmap } from '../src/readers/mermaid-mindmap.js';
import { readMermaidRequirement, writeMermaidRequirement } from '../src/readers/mermaid-requirement.js';
import { writeMermaidEr } from '../src/readers/mermaid-er.js';

const modelOf = x => x.model || x;
const col = (label, dataType) => ({ id: label, label, props: { dataType } });
const ddlOf = (cols, dialect = 'postgres') => exportSqlDdl({ nodes: [{ id: 't', label: 't', members: cols }] }, dialect);
const esc = s => s.replace(/[()[\]\\.*+?^$|{}]/g, '\\$&');

// the SQL text outside comments, quoted names and string literals, each quoted run as Q, as each dialect reads it: a
// Postgres dollar quote ($$ or $tag$), a BigQuery triple quote, an Oracle q-quote; an unclosed one swallows the rest
function sqlBare(sql, dialect) {
  let out = '', i = 0;
  const closeAt = (from, end) => { const k = sql.indexOf(end, from); return k < 0 ? -1 : k + end.length; };
  const quoted = (from, q, escape) => { // from: just past the opening quote; a doubled quote (or a backslash escape) stays inside
    for (let k = from; k < sql.length; k++) {
      if (escape && sql[k] === '\\') { k++; continue; }
      if (sql[k] === q) { if (!escape && sql[k + 1] === q) { k++; continue; } return k + 1; }
    }
    return -1;
  };
  while (i < sql.length) {
    const rest = sql.slice(i);
    let end = null;
    if (rest.startsWith('--')) { const k = sql.indexOf('\n', i); end = k < 0 ? sql.length : k; out += ' '; i = end; continue; }
    if (rest.startsWith('/*')) {
      let depth = 0, k = i;
      for (; k < sql.length; k++) {
        if (sql.startsWith('/*', k)) { depth++; k++; } else if (sql.startsWith('*/', k)) { depth--; k++; if (!depth) break; }
      }
      end = depth ? -1 : k + 1;
    } else if (dialect === 'postgres' && /^\$[A-Za-z_]*\$/.test(rest) && !/\w/.test(sql[i - 1] || '')) {
      const tag = /^\$[A-Za-z_]*\$/.exec(rest)[0];
      end = closeAt(i + tag.length, tag);
    } else if (dialect === 'bigquery' && (rest.startsWith("'''") || rest.startsWith('"""'))) {
      end = closeAt(i + 3, rest.slice(0, 3));
    } else if (dialect === 'oracle' && /^[qQ]'./s.test(rest) && !/\w/.test(sql[i - 1] || '')) {
      const open = rest[2], close = { '(': ')', '[': ']', '{': '}', '<': '>' }[open] || open;
      end = closeAt(i + 3, close + "'");
    } else if (rest[0] === "'") end = quoted(i + 1, "'", dialect === 'bigquery' || dialect === 'mysql');
    else if (rest[0] === '"') end = quoted(i + 1, '"', dialect === 'bigquery');
    else if (rest[0] === '`' && (dialect === 'mysql' || dialect === 'bigquery')) end = quoted(i + 1, '`', dialect === 'bigquery');
    else if (rest[0] === '[' && dialect === 'sqlserver') end = quoted(i + 1, ']', false);
    if (end === null) { out += sql[i]; i++; continue; }
    if (end < 0) return out + '<<UNCLOSED>>';
    out += 'Q';
    i = end;
  }
  return out;
}

test('exportSqlDdl keeps a column type only when every character is on the allowlist (round 3, 1, 2, 3, 12)', () => {
  const kept = ["enum('a','b')", 'timestamp(3) with time zone', 'timestamp without time zone', 'decimal(10,2) unsigned', 'geometry(Point, 4326)',
    'ARRAY<STRING>', 'STRUCT<a INT64, b STRING>', 'numeric(10,2)[]', 'varchar2(100 char)', 'varchar(max)', "enum( 'a' , 'b' )"];
  for (const ty of kept) assert.match(ddlOf([col('c', ty)], 'mysql'), new RegExp(`\`c\` ${esc(ty)}\\n`), ty);
  const refused = ['int $$', 'int $tag$', "STRING(''' x')", "varchar2(q'z')", "varchar2(Q'[x]')", "enum(x'a')", "enum('a' 'b')", "enum('a'x)",
    'int KEY', 'int UNIQUE', 'int AUTO_INCREMENT', 'int AUTOINCREMENT', 'int IDENTITY(1,1)', 'int CHARACTER SET latin1', 'int CHARSET latin1',
    'int WITH (x)', 'text COMPRESSION pglz', 'int UNIQUE KEY', 'int = 1', 'int || 1', 'int @ x', 'int USING x', 'int COMMENT x', 'int ENCODE zstd',
    'int VIRTUAL', 'int STORED', 'int with time', 'int\u0000x', 'int\tx', 'int {x}', 'int!', "int'"];
  for (const ty of refused) assert.match(ddlOf([col('c', ty)]), /"c" varchar\(255\) \/\* type not written: /, JSON.stringify(ty));
});

test('exportSqlDdl: dollar quotes, BigQuery triple quotes and Oracle q-quotes in a type or name never break the statement (round 3, 1)', () => {
  const cases = [
    ['postgres', [col('a', 'int $$'), { id: 'b', label: 'b$$; DROP TABLE users; --', props: { dataType: 'int' } }]],
    ['postgres', [col('a', 'int $x$'), { id: 'b', label: 'b$x$; DROP TABLE users; --', props: { dataType: 'int' } }]],
    ['bigquery', [col('a', "STRING(''' x')"), { id: 'b', label: "b'''; DROP TABLE users; --", props: { dataType: 'int' } }]],
    ['bigquery', [col('a', 'int'), { id: 'b', label: 'b\\`; DROP TABLE users; --', props: { dataType: 'int' } }]],
    ['oracle', [col('a', "varchar2(q'z')"), { id: 'b', label: "bz'; DROP TABLE users; --", props: { dataType: 'int' } }]],
    ['mysql', [col('a', 'int'), { id: 'b', label: 'b`; DROP TABLE users; --', props: { dataType: 'int' } }]],
    ['sqlserver', [col('a', 'int'), { id: 'b', label: 'b]; DROP TABLE users; --', props: { dataType: 'int' } }]],
    ['snowflake', [col('a', 'int'), { id: 'b', label: 'b"; DROP TABLE users; --', props: { dataType: 'int' } }]],
  ];
  for (const [d, cols] of cases) {
    const ddl = ddlOf(cols, d), bare = sqlBare(ddl, d);
    assert.doesNotMatch(bare, /UNCLOSED|DROP/i, `${d}\n${ddl}\n${bare}`);
    assert.equal((bare.match(/;/g) || []).length, 1, `${d}\n${ddl}\n${bare}`);
  }
});

test('exportSqlDdl quotes a name as each dialect escapes it, without line breaks or control characters (round 3, 1)', () => {
  const ddl = (label, d) => exportSqlDdl({ nodes: [{ id: 't', label: 't', members: [{ id: 'c', label, props: { dataType: 'int' } }] }] }, d).split('\n')[3];
  assert.equal(ddl('a"b', 'postgres'), '  "a""b" int');
  assert.equal(ddl('a"b', 'oracle'), '  "ab" NUMBER(10)'); // Oracle's quoted names cannot hold a double quote (round 4, 13)
  assert.equal(ddl('a"b', 'snowflake'), '  "a""b" int');
  assert.equal(ddl('a`b', 'mysql'), '  `a``b` int');
  assert.equal(ddl('a`b\\', 'bigquery'), '  `a_b_` INT64'); // BigQuery refuses ` and \\ in a column name: each is "_" (audit R16)
  assert.equal(ddl('a]b[', 'sqlserver'), '  [a]]b[] int');
  assert.equal(ddl('a\nb\r\u2028c\u2029d\u0000e\u0007f\u0085g', 'postgres'), '  "abcdefg" int');
  // a type comment holds no "$", no line break and no control character
  const c = /\/\* type not written: (.*) \*\//.exec(ddlOf([col('c', 'int; $$x$$\u0000\u2028y')]));
  assert.ok(c);
  assert.doesNotMatch(c[1], /[$\u0000-\u001f\u2028\u2029]/);
});

test('exportSqlDdl writes for MySQL only the actions it has: CASCADE, SET NULL, RESTRICT, NO ACTION (round 3, 4)', () => {
  const m = a => ({ nodes: [{ id: 'u', label: 'users', members: [{ id: 'id', label: 'id', props: { dataType: 'int', primaryKey: true } }] }, { id: 'o', label: 'orders', members: [col('id', 'int')] }],
    edges: [{ id: 'e', type: 'er.Relationship', from: 'u', to: 'o', props: { toColumn: 'uid', ...a } }] });
  const fk = a => exportSqlDdl(m(a), 'mysql').split('\n').find(l => /FOREIGN KEY/.test(l));
  assert.match(fk({ onDelete: 'set default', onUpdate: 'no action' }), /\) ON UPDATE NO ACTION \/\* not supported by mysql: ON DELETE SET DEFAULT \*\/;$/);
  assert.match(fk({ onDelete: 'cascade', onUpdate: 'set null' }), /\) ON DELETE CASCADE ON UPDATE SET NULL;$/);
});

test('writePlantUml: a class-body line cannot start a comment, hide its first character, or render a blank title (round 3, 11, 13, 14)', () => {
  const out = writePlantUml({ views: [{ id: 'v', diagram: 'uml.class' }], nodes: [
    { id: 'A', type: 'uml.Class', label: 'A', members: [{ id: 'm1', type: 'uml.Property', label: "/'" }, { id: 'm2', type: 'uml.Property', label: "  'x" }] },
    { id: 'C', type: 'uml.Enumeration', label: 'C', members: [{ id: 'l', type: 'uml.EnumerationLiteral', label: '\x01!include /etc/passwd' },
      { id: 'l2', type: 'uml.EnumerationLiteral', label: '"hidden' }, { id: 'l3', type: 'uml.EnumerationLiteral', label: '\x7f\x1b@enduml' }] }] });
  const body = out.split('\n').filter(l => /^ {2}/.test(l));
  for (const l of body) assert.doesNotMatch(l, /^\s*(?:'|\/'|!|@)/, JSON.stringify(l));
  assert.doesNotMatch(out, /[\x00-\x08\x0b-\x1f\x7f]/);
  assert.ok(body.includes('  /&#x27;') && body.includes('  &#x27;hidden') && body.includes('  &#x21;include /etc/passwd') && body.includes('  &#x40;enduml'), out);
  for (const title of ['   ', '\t', '\n']) assert.doesNotMatch(writePlantUml({ title, views: [{ id: 'v', diagram: 'uml.class' }], nodes: [{ id: 'A', label: 'A' }] }), /^title/m);
  assert.match(writePlantUml({ title: 'T', nodes: [] }), /^title T$/m);
});

test('writePlantUml includes C4 from the bundled standard library, not over the network (round 3, 14)', () => {
  const out = writePlantUml({ views: [{ id: 'v', diagram: 'c4.container' }], nodes: [{ id: 'a', type: 'c4.Container', label: 'A' }] });
  assert.match(out, /^!include <C4\/C4_Component>$/m);
  assert.doesNotMatch(out, /https?:/);
});

test('every Mermaid writer encodes "%", so no text holds a %%{...}%% directive, and reads it back (round 3, 5)', () => {
  const D = "a %%{init: {'theme':'dark'}}%% 50% b";
  const cases = [
    [writeMermaidFlowchart, readMermaidFlowchart, 'flowchart', [{ id: 'A', type: 'flow.Process', label: D }, { id: 'B', type: 'flow.Process', label: 'B' }]],
    [writeMermaidClass, readMermaidClass, 'uml.class', [{ id: 'A', type: 'uml.Class', label: 'A' }, { id: 'B', type: 'uml.Class', label: D }]],
    [writeMermaidState, readMermaidState, 'uml.state-machine', [{ id: 'A', type: 'uml.State', label: D }, { id: 'B', type: 'uml.State', label: 'B' }]],
    [writeMermaidSequence, readMermaidSequence, 'uml.sequence', [{ id: 'A', type: 'uml.Lifeline', label: D }, { id: 'B', type: 'uml.Lifeline', label: 'B' }]],
    [writeMermaidMindmap, readMermaidMindmap, 'mindmap', [{ id: 'A', type: 'mindmap.Topic', label: D }, { id: 'B', type: 'mindmap.Topic', label: '50% x', parent: 'A' }]],
    [writeMermaidRequirement, readMermaidRequirement, 'sysml.requirement', [{ id: 'A', type: 'sysml.Requirement', label: D, props: { text: D } }, { id: 'B', type: 'sysml.Requirement', label: 'B' }]],
  ];
  for (const [write, read, diagram, nodes] of cases) {
    const m = { root: 'v', views: [{ id: 'v', diagram, nodeIds: nodes.map(n => n.id) }], nodes, edges: [] };
    const text = write(m, 'v');
    assert.doesNotMatch(text, /%%\{/, `${diagram}\n${text}`);
    const labels = modelOf(read(text)).nodes.map(n => n.label);
    for (const n of nodes) assert.ok(labels.includes(n.label), `${diagram}: ${JSON.stringify(n.label)} not read back from\n${text}`);
  }
  // a hint or a not-written note holds no directive either
  const P = "x\n%%{init: {'theme':'dark'}}%%\ny";
  const er = writeMermaidEr({ views: [{ id: 'v', diagram: 'er', nodeIds: ['A'] }], nodes: [{ id: 'A', type: 'er.Entity', label: 'A', members: [{ id: 'c', type: 'er.Column', label: P, props: { dataType: P } }] }], edges: [] }, 'v');
  assert.doesNotMatch(er, /%%\{/, er);
  const req = writeMermaidRequirement({ root: 'v', views: [{ id: 'v', diagram: 'sysml.requirement', nodeIds: ['A'] }], nodes: [{ id: 'A', type: 'sysml.Requirement', label: P, props: { text: P } }], edges: [] }, 'v');
  assert.doesNotMatch(req, /%%\{/, req);
  const back = modelOf(readMermaidRequirement(req)).nodes[0];
  assert.equal(back.label, P);
  assert.equal(back.props.text, P);
});

const xmiIds = x => [...x.matchAll(/xmi:id="([^"]*)"/g)].map(a => a[1]);
const dupes = ids => ids.filter((x, i) => ids.indexOf(x) !== i);

test('writeXmi writes each xmi:id once, never empty, derived ids included (round 3, 6, 7)', () => {
  const m = { nodes: [
    { id: 'A', type: 'sysml.Block', label: 'A', members: [{ id: 'op', type: 'uml.Operation', label: 'op', props: { parameters: [{ name: 'x' }], returnType: 'int' } },
      { type: 'uml.Property', label: 'noid', props: { default: '1' } }, { type: 'sysml.ValueProperty', label: 'noid2' }, { id: 'A.m1', type: 'uml.Property', label: 'clash' }] },
    { id: 'B', type: 'uml.Class', label: 'B' }, { id: 'A-B', type: 'uml.Class', label: 'AB' }, { id: 'st-A', type: 'uml.Class', label: 'stA' },
    { id: 'op-p0', type: 'uml.Class', label: 'clash' }, { id: 'op-ret', type: 'uml.Class', label: 'clash' }, { id: '1x', type: 'uml.Class', label: 'num' },
    { id: 'id-1x', type: 'uml.Class', label: 'pre' }, { id: 'gen-0', type: 'uml.Class', label: 'g' }, { id: 'A-B-e1', type: 'uml.Class', label: 'end' }],
  edges: [{ from: 'A', to: 'B', type: 'uml.Association' }, { from: 'A', to: 'B', type: 'uml.Association' }, { id: 'g 1', from: '1x', to: 'A', type: 'uml.Generalization' },
    { from: 'A', to: 'B', type: 'uml.Generalization' }, { from: 'B', to: 'A', type: 'uml.Generalization' }, { id: 'A', from: 'B', to: 'A', type: 'uml.Dependency' }] };
  const x = writeXmi(m), ids = xmiIds(x);
  assert.deepEqual(dupes(ids), [], x);
  assert.ok(ids.every(i => /^[A-Za-z_][\w.-]*$/.test(i)), x);
  // a reference names the element its id names: the node A, not the dependency that shares its id
  assert.match(x, /<packagedElement xmi:type="uml:Class" xmi:id="id-1x-2" name="num">\n\s*<generalization xmi:type="uml:Generalization" xmi:id="id-g_1" general="A" \/>/);
  assert.match(x, /<packagedElement xmi:type="uml:Class" xmi:id="A" name="A">/);
  // readXmi still reads it
  assert.ok(modelOf(readXmi(x)).nodes.some(n => n.id === 'A'));
  // and the files in tests/fixtures
  for (const f of readdirSync(new URL('./fixtures/', import.meta.url)).filter(f => f.endsWith('.json'))) {
    let fm; try { fm = JSON.parse(readFileSync(new URL(`./fixtures/${f}`, import.meta.url), 'utf8')); } catch { continue; }
    if (!fm || !Array.isArray(fm.nodes)) continue;
    for (const v of [undefined, ...(Array.isArray(fm.views) ? fm.views.map(v => v && v.id) : [])]) {
      const out = writeXmi(fm, v), all = xmiIds(out);
      assert.deepEqual(dupes(all), [], `${f} ${v}`);
      assert.ok(!all.includes(''), `${f} ${v}`);
    }
  }
});

test('writeArchimateXml: fallback relationship ids and view node and connection ids never repeat an explicit id (round 3, 8)', () => {
  const out = writeArchimateXml({ nodes: [{ id: 'x', type: 'ea.BusinessActor', label: 'x' }, { id: 'y', type: 'ea.BusinessRole', label: 'y' },
    { id: 'vn-v-x', type: 'ea.BusinessActor', label: 'z' }, { id: 'rel-3', type: 'ea.BusinessActor', label: 'r' }],
  edges: [{ id: 'rel-2', from: 'x', to: 'y', type: 'ea.Association' }, { from: 'y', to: 'x', type: 'ea.Association' }, { from: 'x', to: 'vn-v-x', type: 'ea.Association' },
    { id: 'vc-v-rel-2', from: 'y', to: 'vn-v-x', type: 'ea.Association' }, { id: 'x', from: 'y', to: 'y', type: 'ea.Association' }],
  views: [{ id: 'v', nodeIds: ['x', 'y', 'vn-v-x'] }] });
  const ids = [...out.matchAll(/ identifier="([^"]*)"/g)].map(a => a[1]);
  assert.deepEqual(dupes(ids), [], out);
  // every reference names an identifier the file has
  const refs = [...out.matchAll(/ (?:source|target|elementRef|relationshipRef|identifierRef)="([^"]*)"/g)].map(a => a[1]);
  for (const r of refs) assert.ok(ids.includes(r), `${r}\n${out}`);
  // the element x keeps its id; the relationship that also has it is numbered
  assert.match(out, /<element identifier="x" /);
  assert.match(out, /<relationship identifier="x-2" /);
});

test('writeDrawio keeps "0" and "1" for the root and layer and writes each cell id once (round 3, 9)', () => {
  const xml = writeDrawio({ nodes: [{ id: '1', label: 'one' }, { id: 'edge-1', label: 'n' }, { id: 'b', label: 'b' }, { id: '0', label: 'zero' }],
    edges: [{ from: '1', to: 'b' }, { id: 'b', from: '0', to: '1' }] });
  const ids = [...xml.matchAll(/<mxCell id="([^"]*)"/g)].map(a => a[1]);
  assert.deepEqual(dupes(ids), [], xml);
  assert.equal(ids.filter(i => i === '0' || i === '1').length, 2, xml);
  for (const r of [...xml.matchAll(/ (?:source|target|parent)="([^"]*)"/g)].map(a => a[1])) assert.ok(ids.includes(r), `${r}\n${xml}`);
  // the edge from "1" points at the node's new cell, not at the layer
  const one = /<mxCell id="([^"]*)" value="one"/.exec(xml)[1];
  assert.notEqual(one, '1');
  assert.match(xml, new RegExp(`edge="1" parent="1" source="${esc(one)}" target="b"`));
  // ordinary ids read back as written
  const back = modelOf(readDrawio(writeDrawio({ nodes: [{ id: 'a', label: 'A' }, { id: 'c', label: 'C' }], edges: [{ id: 'e', from: 'a', to: 'c' }] })));
  assert.deepEqual(back.nodes.map(n => n.id).sort(), ['a', 'c']);
  assert.deepEqual(back.edges.map(e => [e.id, e.from, e.to]), [['e', 'a', 'c']]);
});

test('extractK8sHelm numbers two resources whose words give one id, and keeps a--b apart from a-b (round 3, 10)', () => {
  const dep = (name, ns) => `apiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: ${name}\n  namespace: ${ns}\n`;
  const y = [dep('a--b', 'x'), dep('a-b', 'x'), dep('c', 'x-deployment-y'), dep('y-deployment-c', 'x'), dep('a-b', 'x')].join('---\n');
  const nodes = modelOf(extractK8sHelm(y)).nodes.filter(n => n.type === 'k8s.Deployment');
  assert.deepEqual(nodes.map(n => [n.id, n.label]), [['x-deployment-a--b', 'a--b'], ['x-deployment-a-b', 'a-b'],
    ['x-deployment-y-deployment-c', 'c'], ['x-deployment-y-deployment-c~2', 'y-deployment-c']]);
});
