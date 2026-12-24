// Code evidence in the engine: what validate() says of a citation wherever `umlimator.py evidence` reads one (a model
// card, a model line, a view's own card, a view's own line and a view's nodeOverrides, in a map view and in a typed
// one), and the sources describe() lists for a typed view. The CLI's side is tests/evidence.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../src/map/typed.js';
import '../src/typed/draw.js';
import '../src/uml/class.js';
import '../src/uml/sequence.js';
import '../src/uml/component.js';
import '../src/uml/package.js';
import '../src/uml/state.js';
import { validate, citeOf } from '../src/map/validate.js';
import { describe } from '../src/map/insight.js';
import { mapContext } from '../src/map/context.js';
import { tablesOf } from '../src/page/print.js';

// one model with a source at one of the five places evidence reads (umlimator_evidence.py items_of), map or typed
const PLACES = { node: 'nodes[0]', edge: 'edges[0]', vnode: 'views[0].nodes[0]', vedge: 'views[0].edges[0]', ov: 'views[0].nodeOverrides.a' };
const mapModel = src => ({ nodes: [{ id: 'a', label: 'A', ...src.node }, { id: 'b', label: 'B' }], edges: [{ id: 'e', from: 'a', to: 'b', ...src.edge }],
  views: [{ id: 'v', nodeIds: ['a', 'b'], ...(src.vnode ? { nodes: [{ id: 'c', label: 'C', ...src.vnode }] } : {}),
    ...(src.vedge ? { edges: [{ id: 'e2', from: 'a', to: 'b', ...src.vedge }] } : {}), ...(src.ov ? { nodeOverrides: { a: src.ov } } : {}) }] });
const typedModel = src => ({ schemaVersion: 2, nodes: [{ id: 'a', type: 'uml.Class', label: 'A', ...src.node }, { id: 'b', type: 'uml.Class', label: 'B' }],
  edges: [{ id: 'e', type: 'uml.Association', from: 'a', to: 'b', ...src.edge }],
  views: [{ id: 'v', diagram: 'uml.class', nodeIds: ['a', 'b'], ...(src.vnode ? { nodes: [{ id: 'c', type: 'uml.Class', label: 'C', ...src.vnode }] } : {}),
    ...(src.vedge ? { edges: [{ id: 'e2', type: 'uml.Association', from: 'a', to: 'b', ...src.vedge }] } : {}), ...(src.ov ? { nodeOverrides: { a: src.ov } } : {}) }] });
const cited = p => /citation|source is a path/.test(p.message);
const said = (m, opt) => validate(m, opt).filter(cited).map(p => [p.level, p.code, p.path]);

// a range that ends before it starts, as an object and as text, alone and in a list; and a source that is no citation
const BAD = { path: 'src/a.js', lines: '3-2' }, BAD_TEXT = 'src/a.js:3-2';
const FORMS = [
  ['an object in a list', [BAD], at => [['warning', 'source-citation', `${at}.source[0].lines`]]],
  ['an object alone', BAD, at => [['warning', 'source-citation', `${at}.source.lines`]]],
  ['text in a list', [BAD_TEXT], at => [['warning', 'source-citation', `${at}.source[0]`]]],
  ['text alone', BAD_TEXT, at => [['warning', 'source-citation', `${at}.source`]]],
  ['a number', 5, at => [['warning', 'wrong-value-type', `${at}.source`]]],
  ['a list that holds a number', ['src/a.js', 5], at => [['warning', 'wrong-value-type', `${at}.source`]]],
];

test('validate() says a citation it cannot read at every place evidence reads one, in a map view and in a typed view, and names that place', () => {
  for (const [kind, make] of [['map', mapModel], ['typed', typedModel]]) for (const [place, at] of Object.entries(PLACES)) for (const [form, source, want] of FORMS) {
    const m = make({ [place]: { source } });
    assert.deepEqual(said(m), want(at), `${kind} model, ${place}, ${form}`);
    assert.deepEqual(said(m, { strict: true }).map(p => p[2]), want(at).map(p => p[2]), `${kind} model, ${place}, ${form}, strict`);
    assert.deepEqual(validate(make({ [place]: { source: { path: 'src/a.js', lines: '2-3', anchor: 'route' } } })).filter(cited), [], `${kind} model, ${place}: a citation that reads is not spoken of`);
  }
});

test('a sequence diagram\'s messages are the view\'s own lines: a citation on one that cannot be read is said, at the message', () => {
  const life = id => ({ id, type: 'uml.Lifeline', label: id, props: { represents: id } });
  const m = { schemaVersion: 2, nodes: [life('desk'), life('store')], edges: [],
    views: [{ id: 'find', diagram: 'uml.sequence', nodeIds: ['desk', 'store'], nodeOverrides: { store: { source: { path: '../store.js' } } }, edges: [
      { id: 'm1', type: 'uml.Message', from: 'desk', to: 'store', label: 'find(title)', props: { sort: 'call' }, source: 'src/desk.js:4' },
      { id: 'm2', type: 'uml.Message', from: 'store', to: 'desk', label: 'books', props: { sort: 'reply', replyTo: 'm1' }, source: [{ path: 'src/store.js', lines: '9-7' }, { path: 'src/store.js', line: 3 }] }] }] };
  assert.deepEqual(validate(m).filter(p => p.level === 'error'), []);
  assert.deepEqual(validate(m).filter(cited).map(p => [p.code, p.path, p.message]), [
    ['source-citation', 'views[0].edges[1].source[0].lines', 'citation lines "9-7" end before they start: line 9 is cited'],
    ['source-citation', 'views[0].edges[1].source[1].line', 'citation field "line" is not read: a citation holds path, lines, anchor and hash (did you mean "lines"?)'],
    ['source-citation', 'views[0].nodeOverrides.store.source.path', 'citation path "../store.js" is not inside the repository (write it from the repository root, with / and no ..): never read']]);
});

test('an anchor of more than 1000 characters is said and not checked: counted as evidence counts it, runs of white space as one space and the ends trimmed', () => {
  const of = anchor => validate({ nodes: [{ id: 'a', label: 'A', source: { path: 'src/a.js', lines: 3, anchor } }], edges: [], views: [{ id: 'v', nodeIds: ['a'] }] })
    .filter(p => /anchor/.test(p.message)).map(p => [p.level, p.code, p.path, p.message]);
  const LONG = [['warning', 'source-citation', 'nodes[0].source.anchor', 'citation anchor is longer than 1000 characters: not checked (cite a shorter piece of the cited lines)']];
  assert.deepEqual(of('x'.repeat(1000)), [], 'exactly 1000 is read');
  assert.deepEqual(of('x'.repeat(1001)), LONG, '1001 is not');
  assert.deepEqual(of(' \n\t' + 'x'.repeat(1000) + '  \r\n'), [], 'white space at the ends is not counted');
  assert.deepEqual(of('x'.repeat(500) + ' \n\t '.repeat(300) + 'x'.repeat(499)), [], 'a run of white space counts as one space: 500 + 1 + 499');
  assert.deepEqual(of('x'.repeat(500) + ' '.repeat(300) + 'x'.repeat(500)), LONG, '500 + 1 + 500 is 1001');
  assert.deepEqual(of('x'.repeat(334) + ' x'.repeat(333)), [], '334 + 2 * 333 is 1000, single spaces kept');
  // Python's str.split() takes U+001C to U+001F and U+0085 as white space and the byte order mark as a character; \s does neither
  assert.deepEqual(of('x'.repeat(500) + '\u001c\u0085\u001f' + 'x'.repeat(499)), [], 'the separators Python splits on are white space here too');
  assert.deepEqual(of('x'.repeat(998) + '\ufeff\ufeff\ufeff'), LONG, 'a byte order mark is a character, not white space');
  // a character outside the basic plane is one character to Python and two UTF-16 units here
  assert.deepEqual(of('\u{1F5FA}'.repeat(1000)), [], '1000 characters of two units each are 1000');
  assert.deepEqual(of('\u{1F5FA}'.repeat(1001)), LONG);
  assert.deepEqual(of(''), [['warning', 'source-citation', 'nodes[0].source.anchor', 'citation anchor is empty: ignored (leave it out, or write text the cited lines hold)']], 'the empty anchor keeps its own message');
});

// what the PDF's Sources table lists for a view, as text: its rows are what describe() names
const pdfSources = (m, id) => { const ctx = mapContext(m); return tablesOf(ctx, ctx.V[id], ctx.buildGeo(id)).find(t => t.cls === 'sources').rows.map(r => r.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()); };
const classModel = () => ({ schemaVersion: 2, nodes: [{ id: 'order', type: 'uml.Class', label: 'Order', source: 'src/order.js:3-9' }, { id: 'line', type: 'uml.Class', label: 'Line', source: [{ path: 'src/line.js', lines: 4 }] },
  { id: 'stock', type: 'uml.Class', label: 'Stock' }, { id: 'away', type: 'uml.Class', label: 'Away', source: 'src/away.js' }],
  edges: [{ id: 'has', type: 'uml.Association', from: 'order', to: 'line', source: 'src/order.js:12' }, { id: 'far', type: 'uml.Association', from: 'order', to: 'away', source: 'src/far.js' }],
  views: [{ id: 'v', diagram: 'uml.class', nodeIds: ['order', 'line', 'stock', 'basket'], nodes: [{ id: 'basket', type: 'uml.Class', label: 'Basket', source: 'src/basket.js' }], nodeOverrides: { stock: { source: 'src/stock.js:7' } },
    edges: ['has', { id: 'uses', type: 'uml.Dependency', from: 'basket', to: 'order', source: { path: 'src/basket.js', lines: '20-24' } }] }] });

test('describe() ends a class view\'s sentences with its sources: the cards and lines it draws, the model\'s and its own, an override\'s source for the card\'s', () => {
  const m = classModel(), text = describe(m, 'v').split('\n');
  assert.equal(text[0], 'v: a class diagram of 4 elements and 2 lines.', 'the type\'s own words come first');
  assert.equal(text.at(-1), 'Sources: Order at src/order.js:3-9; Line at src/line.js:4; Stock at src/stock.js:7; Basket at src/basket.js; Order to Line at src/order.js:12; Basket to Order at src/basket.js:20-24.');
  assert.equal(text.filter(l => l.startsWith('Sources:')).length, 1);
  assert.doesNotMatch(text.at(-1), /away|far/, 'a card the view does not hold and a line it does not draw are not its sources');
  assert.deepEqual(pdfSources(m, 'v'), ['Order src/order.js:3-9', 'Line src/line.js:4', 'Stock src/stock.js:7', 'Basket src/basket.js', 'Order → Line src/order.js:12', 'Basket → Order src/basket.js:20-24'], 'the PDF\'s table lists the same');
  // the same cards and line as a map: the same sentence
  const plain = { nodes: m.nodes.slice(0, 2).map(({ type, ...n }) => n), edges: [{ from: 'order', to: 'line', source: 'src/order.js:12' }], views: [{ id: 'v', nodeIds: ['order', 'line'] }] };
  const typed = { ...m, nodes: m.nodes.slice(0, 2), edges: m.edges.slice(0, 1), views: [{ id: 'v', diagram: 'uml.class', nodeIds: ['order', 'line'] }] };
  assert.equal(describe(typed, 'v').split('\n').at(-1), describe(plain, 'v').split('\n').at(-1));
  assert.equal(describe(plain, 'v').split('\n').at(-1), 'Sources: Order at src/order.js:3-9; Line at src/line.js:4; Order to Line at src/order.js:12.');
});

test('a typed view with no citation says nothing of sources, and one that was removed in a diff is not a source', () => {
  const bare = classModel(); bare.nodes.forEach(n => delete n.source); bare.edges.forEach(e => delete e.source); bare.views[0].nodes.forEach(n => delete n.source); delete bare.views[0].nodeOverrides; delete bare.views[0].edges[1].source;
  assert.doesNotMatch(describe(bare, 'v'), /Sources:/);
  const junk = classModel(); junk.nodes[0].source = 7; junk.nodes[1].source = [null, { lines: 3 }, '']; junk.edges[0].source = {}; junk.views[0].nodes[0].source = []; junk.views[0].nodeOverrides.stock.source = false; junk.views[0].edges[1].source = [[]];
  assert.doesNotMatch(describe(junk, 'v'), /Sources:/, 'a source that names no path is no citation');
  const diffed = classModel(); diffed.nodes[1].change = 'removed'; diffed.views[0].edges[1].change = 'removed';
  const last = describe(diffed, 'v').split('\n').at(-1);
  assert.equal(last, 'Sources: Order at src/order.js:3-9; Stock at src/stock.js:7; Basket at src/basket.js.', 'the removed class, its association and the removed dependency are left out, as in the sentences above');
});

test('describe() ends a sequence view\'s steps with its sources: a lifeline\'s, and each message\'s, which are the view\'s own lines', () => {
  const life = id => ({ id, type: 'uml.Lifeline', label: id, props: { represents: id } });
  const m = { schemaVersion: 2, nodes: [life('desk'), life('store')], edges: [], views: [{ id: 'find', diagram: 'uml.sequence', title: 'Find a book', nodeIds: ['desk', 'store'], nodeOverrides: { store: { source: 'src/store.js' } }, edges: [
    { id: 'm1', type: 'uml.Message', from: 'desk', to: 'store', label: 'find(title)', props: { sort: 'call' }, source: 'src/desk.js:4' },
    { id: 'm2', type: 'uml.Message', from: 'store', to: 'store', label: 'look up', props: { sort: 'call' }, source: { path: 'src/store.js', lines: 12 } },
    { id: 'm3', type: 'uml.Message', from: 'store', to: 'desk', label: 'books', props: { sort: 'reply', replyTo: 'm1' }, source: [{ path: 'src/store.js', lines: '7-9' }, 'src/store.js:30'] }] }] };
  const text = describe(m, 'find').split('\n');
  assert.match(text[0], /^Find a book: a sequence diagram of 2 lifelines, 3 messages/);
  assert.equal(text.at(-1), 'Sources: store at src/store.js; desk to store at src/desk.js:4; store to store at src/store.js:12; store to desk at src/store.js:7-9, src/store.js:30.');
  assert.equal(pdfSources(m, 'find').length, 4, 'the PDF\'s table has a row for each');
});

test('a citation object is told from the same citation written as text: its text is made of its path and lines, and no address', () => {
  const asText = citeOf('https://files.example/a.js:3'), asObject = citeOf({ path: 'https://files.example/a.js', lines: 3 });
  assert.deepEqual([asText.path, asText.start, asText.text], [asObject.path, asObject.start, asObject.text], 'the two read alike');
  assert.equal(asObject.structured, true, 'the details panel links a citation object\'s web address by its path (tests/pieces.html)');
  assert.equal(asText.structured, undefined, 'and an address written as text as it is written');
  assert.equal(citeOf({ path: 'src/a.js' }).structured, true);
});

test('a typed view\'s sources are of what its type draws: a line to a port between the cards, a package drawn as a frame, a title of two rows on one line, and no line the type leaves out', () => {
  const last = m => describe(m, 'v').split('\n').at(-1);
  // a component's port is no card: the line from it is drawn from the component, and named by it
  const parts = { schemaVersion: 2, nodes: [{ id: 'api', type: 'uml.Component', label: 'Shop API', members: [{ id: 'api.orders', type: 'uml.Port', label: 'orders' }] }, { id: 'orders', type: 'uml.Interface', label: 'Orders' }],
    edges: [{ id: 'gives', type: 'uml.InterfaceRealization', from: 'api.orders', to: 'orders', source: 'src/api.js:3' }], views: [{ id: 'v', diagram: 'uml.component', nodeIds: ['api', 'orders'] }] };
  assert.equal(last(parts), 'Sources: Shop API to Orders at src/api.js:3.');
  assert.deepEqual(pdfSources(parts, 'v'), ['Shop API → Orders src/api.js:3']);
  // a package that holds a class is a frame, not a card; a title's line break is a space in a sentence
  const framed = { schemaVersion: 2, nodes: [{ id: 'sales', type: 'uml.Package', label: 'Sales', source: 'src/sales/index.js' }, { id: 'order', type: 'uml.Class', label: 'Order\nline', parent: 'sales', source: 'src/sales/order.js:2' }, { id: 'stock', type: 'uml.Class', label: 'Stock' }],
    edges: [{ id: 'has', type: 'uml.Association', from: 'order', to: 'stock', source: 'src/sales/order.js:9' }], views: [{ id: 'v', diagram: 'uml.class', nodeIds: ['sales', 'order', 'stock'] }] };
  assert.equal(last(framed), 'Sources: Sales at src/sales/index.js; Order line at src/sales/order.js:2; Order line to Stock at src/sales/order.js:9.');
  // (a text that is an id keeps its line break in the sentences above, so a reference still names what it names: a class
  // drawn by its id is one line in the sources all the same)
  const byId = { schemaVersion: 2, nodes: [{ id: 'order\nline', type: 'uml.Class', source: 'src/order.js' }, { id: 'b', type: 'uml.Class', label: 'B' }], edges: [], views: [{ id: 'v', diagram: 'uml.class', nodeIds: ['order\nline', 'b'] }] };
  assert.equal(last(byId), 'Sources: order line at src/order.js.');
  // a line between two of the view's cards that a class view does not draw (a transition) is no source of it
  const foreign = { schemaVersion: 2, nodes: [{ id: 'a', type: 'uml.Class', label: 'A' }, { id: 'b', type: 'uml.Class', label: 'B' }], edges: [{ id: 'e', type: 'uml.Transition', from: 'a', to: 'b', source: 'src/e.js' }], views: [{ id: 'v', diagram: 'uml.class', nodeIds: ['a', 'b'] }] };
  assert.doesNotMatch(describe(foreign, 'v'), /Sources:/);
  assert.deepEqual(pdfSources(foreign, 'v'), []);
});

test('a cited element drawn with no name is named by its kind in the sources, as in the sentences above them, and never by its id', () => {
  const m = { schemaVersion: 2, nodes: [{ id: 'start', type: 'uml.Pseudostate', props: { kind: 'initial' } }, { id: 'placed', type: 'uml.State', label: 'Placed' }, { id: 'paid-or-not', type: 'uml.Pseudostate', props: { kind: 'choice' }, source: 'src/pay.js:4' }, { id: 'paid', type: 'uml.State', label: 'Paid' }],
    edges: [{ id: 't0', type: 'uml.Transition', from: 'start', to: 'placed' }, { id: 't1', type: 'uml.Transition', from: 'placed', to: 'paid-or-not', source: 'src/pay.js:2' }, { id: 't2', type: 'uml.Transition', from: 'paid-or-not', to: 'paid', props: { guard: 'paid' } }],
    views: [{ id: 'v', diagram: 'uml.state-machine', nodeIds: ['start', 'placed', 'paid-or-not', 'paid'] }] };
  const text = describe(m, 'v').split('\n');
  assert.ok(text.includes('Choice.') && text.includes('Transition from Placed to Choice.'), text.join(' | '));
  assert.equal(text.at(-1), 'Sources: Choice at src/pay.js:4; Placed to Choice at src/pay.js:2.');
  assert.doesNotMatch(text.join('\n'), /paid-or-not/);
  assert.deepEqual(pdfSources(m, 'v'), ['Choice src/pay.js:4', 'Placed → Choice src/pay.js:2'], 'the PDF\'s table names it the same');
});

test('describe() lays a typed view out for its sources only where the model or the view cites something', () => {
  // what is counted is the work past the guard, by a getter on the view's direction: describe() itself reads it twice, and
  // past the guard typedSources asks for the model's context, whose copy of the model reads it three times more, before it
  // lays the view out. So the count says that the guard stood before that work, not how often a layout ran
  const reads = change => { let n = 0; const v = { id: 'v', diagram: 'uml.class', nodeIds: ['a', 'b'] }; Object.defineProperty(v, 'direction', { enumerable: true, get() { n++; return 'right'; } });
    const m = { schemaVersion: 2, nodes: [{ id: 'a', type: 'uml.Class', label: 'A' }, { id: 'b', type: 'uml.Class', label: 'B' }, { id: 'c', type: 'uml.Class', label: 'C' }, { id: 'd', type: 'uml.Class', label: 'D', source: 'src/d.js' }],
      edges: [{ id: 'e', type: 'uml.Association', from: 'a', to: 'b' }, { id: 'far', type: 'uml.Association', from: 'c', to: 'd' }], views: [v] };
    change(m); const text = describe(m, 'v'); return [n, /\nSources:/.test(text)]; };
  const [bare, bareSaid] = reads(() => {}), [cited, citedSaid] = reads(m => { m.nodes[0].source = 'src/a.js'; });
  assert.deepEqual([bareSaid, citedSaid], [false, true]);
  assert.ok(bare < cited, `a view with no citation is not laid out again for its sources: ${bare} reads, ${cited} with one`);
  // (a card the view does not hold cites above, and asks for nothing. A cited line of the model does, wherever it is: which
  // lines a view draws is its type's to say)
  const [line, lineSaid] = reads(m => { m.edges[1].source = 'src/far.js'; });
  assert.deepEqual([line, lineSaid], [cited, false]);
});

test('the PDF lists a card\'s sources ten to a row, so a long list goes on over the page instead of losing its end', () => {
  const m = { schemaVersion: 2, nodes: [{ id: 'a', label: 'Orders', source: Array.from({ length: 25 }, (_, i) => `src/f${i}.js`) }, { id: 'b', label: 'Store', source: 'src/b.js' }], edges: [], views: [{ id: 'v', title: 'V', nodeIds: ['a', 'b'] }] };
  const ctx = mapContext(m), t = tablesOf(ctx, ctx.V.v, ctx.buildGeo('v')).find(t => t.cls === 'sources');
  assert.deepEqual(t.rows.map(r => (r.match(/<p>/g) || []).length), [10, 10, 5, 1]);
  assert.deepEqual(t.rows.map(r => /\(continued\)/.test(r)), [false, true, true, false]);
  assert.equal(t.title, 'Sources <span>2</span>', 'the heading counts the cards and lines, not the rows');
  assert.ok(t.rows.join('').includes('src/f24.js'));
  // long paths: a row ends at 1,200 characters too, and every path is in one row
  const long = Array.from({ length: 10 }, (_, i) => `src/${'deep/'.repeat(39)}f${i}.js`);
  const l = { ...m, nodes: [{ ...m.nodes[0], source: long }, m.nodes[1]] }, lc = mapContext(l), rows = tablesOf(lc, lc.V.v, lc.buildGeo('v')).find(t => t.cls === 'sources').rows;
  assert.deepEqual(rows.map(r => (r.match(/<p>/g) || []).length), [5, 5, 1]);
  assert.ok(long.every(p => rows.filter(r => r.includes(p)).length === 1));
});
