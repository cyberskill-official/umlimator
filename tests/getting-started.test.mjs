// The getting-started pages' code, run as a reader would run it (audit 2026-12-15: the script form of
// docs/start/first-diagram.md imported a bare specifier and a CSS file, had no container height, and drew nothing; its
// "diagram" sentence left out the schemaVersion it needs). The model is read and laid out in Node; the page samples are
// written beside a node_modules/@cyberskill/umlimator that is this repository, served over HTTP and drawn in headless Chrome.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, extname } from 'node:path';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url)), read = p => readFileSync(join(root, p), 'utf8');
// each fenced block of a page: { lang, title, code }
const blocks = p => [...read(p).matchAll(/^```(\w+)(?: \[([^\]]+)\])?\n([\s\S]*?)^```$/gm)].map(([, lang, title, code]) => ({ lang, title, code }));
const first = blocks('docs/start/first-diagram.md'), install = blocks('docs/start/install.md');
const model = () => JSON.parse(first.find(b => b.lang === 'json').code);

test('first-diagram.md\'s model validates clean, names a schema file the package has, and lays out its three cards', async () => {
  const { validate, layout } = await import('../lib/umlimator.js');
  const m = model();
  assert.deepEqual(validate(m), []);
  assert.ok(existsSync(join(root, m.$schema.replace('./node_modules/@cyberskill/umlimator/', ''))), m.$schema);
  assert.deepEqual(layout(m, m.views[0].id).nodes.map(n => n.id).sort(), ['api', 'db', 'web']);
});

test('first-diagram.md says what "diagram" needs: without schemaVersion 2 it is ignored, with it the view is typed', async () => {
  const { validate, layout } = await import('../lib/umlimator-all.js');
  assert.match(read('docs/start/first-diagram.md').replace(/\s+/g, ' '), /needs `"schemaVersion": 2`[^.]*`"diagram": "<type>"`[^.]*\. Without a `schemaVersion` of 2 \(or 3\), `diagram` is ignored/);
  const typed = v => { const m = model(); m.views[0].diagram = 'uml.class'; if (v) m.schemaVersion = v; return m; };
  const types = m => layout(m, 'overview').nodes.map(n => n.type ?? null);
  assert.deepEqual(validate(typed()).map(p => p.code), ['diagram-needs-schema-version'], 'validate() says so, as the page says');
  assert.deepEqual(types(typed()), [null, null, null], 'no schemaVersion: drawn as a map');
  assert.deepEqual(types(typed(2)), ['uml.Class', 'uml.Class', 'uml.Class'], 'schemaVersion 2: drawn as a class diagram');
});

test('the getting-started pages import the package by its name, @cyberskill/umlimator, never the old unscoped one', () => {
  for (const p of ['docs/start/first-diagram.md', 'docs/start/install.md', 'docs/use/editing.md', 'docs/use/embedding.md', 'docs/api/render.md', 'docs/api/apply-and-commands.md', 'docs/api/typed-diagrams.md', 'docs/api/element-and-plugins.md', 'docs/api/model-and-schema.md', 'docs/api/events-and-state.md'])
    assert.doesNotMatch(read(p), /(?:from|import)\s*\(?\s*['"]umlimator(?:\/[\w.-]+)?['"]/, p);
});

// the page samples, drawn: each is written as a reader saves it, a probe added after it counts the cards drawn (in
// the maps' shadow roots) and the height of what holds them, and Chrome dumps the DOM
test('first-diagram.md\'s two page samples and install.md\'s Web Component sample draw the model in Chrome, as written', { timeout: 180000 }, async t => {
  const py = 'import sys; sys.path.insert(0, "engine/scripts"); import visual; print(visual.find_chrome() or "")';
  const chrome = (await promisify(execFile)('python3', ['-c', py], { cwd: root })).stdout.trim();
  if (!chrome) return t.skip('no Chrome or Chromium');
  const html = first.filter(b => b.lang === 'html'), element = install.find(b => b.title === 'Web Component');
  assert.equal(html.length, 2, 'first-diagram.md has a page with a script and a page with none');
  assert.match(html[0].code, /<div id="map" style="height: \d+px">/, 'the script page gives the container a height');
  const dir = mkdtempSync(join(tmpdir(), 'umlimator-start-'));
  mkdirSync(join(dir, 'node_modules/@cyberskill'), { recursive: true });
  symlinkSync(root, join(dir, 'node_modules/@cyberskill/umlimator'), 'dir');
  writeFileSync(join(dir, 'model.json'), first.find(b => b.lang === 'json').code);
  const probe = `<script type="module">
let n = 0; const tick = setInterval(() => {
  const cards = []; const walk = r => { for (const e of r.querySelectorAll('*')) if (e.shadowRoot) { cards.push(...e.shadowRoot.querySelectorAll('.node')); walk(e.shadowRoot); } }; walk(document);
  const box = document.querySelector('#map, umlimator-map');
  if (cards.length || ++n > 100) { clearInterval(tick); document.body.dataset.probe = cards.length + ' ' + Math.round(box ? box.getBoundingClientRect().height : 0); }
}, 100);
</script>`;
  const pages = { 'script.html': html[0].code, 'element.html': html[1].code, 'install-element.html': element.code };
  for (const [name, code] of Object.entries(pages)) writeFileSync(join(dir, name), code.replace(/<\/body>|$/, m => probe + m));
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname), file = join(dir, path);
    if (path.includes('..') || !existsSync(file)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' });
    res.end(readFileSync(file));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  try {
    const run = `import sys; sys.path.insert(0, "engine/scripts"); import visual; print(visual.chrome(sys.argv[1], "--virtual-time-budget=5000", "--dump-dom", sys.argv[2], done=lambda s: "</html>" in s, timeout=90))`;
    const doms = await Promise.all(Object.keys(pages).map(name =>
      promisify(execFile)('python3', ['-c', run, chrome, `http://127.0.0.1:${server.address().port}/${name}`], { cwd: root, maxBuffer: 1 << 26 }).then(r => [name, r.stdout])));
    for (const [name, dom] of doms) {
      const [cards, height] = (/data-probe="(\d+) (\d+)"/.exec(dom) ?? [, -1, -1]).slice(1).map(Number);
      assert.equal(cards, 3, `${name}: the three cards drawn`);
      assert.ok(height >= 300, `${name}: drawn in a box ${height}px high`);
    }
  } finally { server.close(); rmSync(dir, { recursive: true, force: true }); }
});
