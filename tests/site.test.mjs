// The documentation site (docs/, VitePress): one connected Docs with one sidebar (the maintainer's decision, 20 Nov 2026).
// Each of the 28 types has one page, its conformance note its last part, and every page the sidebar names is there, every
// site page is in the sidebar, and the top nav is Docs, Atlas and the version menu. On the built site every link, frame and
// anchor resolves. The build itself, with its dead-link check, is CI's docs job (npm --prefix docs run build).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { promisify } from 'node:util';
import { posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MOVED } from '../docs/diagrams/examples/check.mjs';
import { typeIds } from '../tools/types.mjs';
import { types as galleryTypes } from '../tools/gallery.mjs';

const root = new URL('../', import.meta.url), read = p => readFileSync(new URL(p, root), 'utf8');
const notes = readdirSync(new URL('docs/diagrams/conformance/', root)).filter(f => f.endsWith('.md')).map(f => f.slice(0, -3)).sort();

test('all 181 explicit type pages (covering 187 registered types + alias) have conformance notes, and the 28 MOVED examples match theirs', () => {
  const allTypes = galleryTypes().map(t => t.id).sort();
  assert.equal(allTypes.length, 181);
  assert.equal(notes.length, 182);
  assert.deepEqual([...allTypes, 'strat-loop-venn-pyramid'].sort(), notes, 'a conformance note for each of the 181 explicit type pages plus the compatibility alias');
  const legacy = [...typeIds()].sort();
  assert.equal(legacy.length, 28);
  const want = {}; // conformance slug -> its example
  for (const to of Object.values(MOVED)) {
    const n = to.match(/examples\/([\w-]+)\.json$/)[1], m = JSON.parse(read(`examples/${n}.json`));
    const d = m.views.find(v => v.id === m.root).diagram;
    want[d.startsWith('c4.') ? 'c4' : d.replace('.', '-')] = n;
  }
  assert.deepEqual(Object.keys(want).sort(), legacy, 'MOVED holds one example per legacy conformance note');
  for (const t of notes) {
    const page = read(`docs/types/${t}.md`);
    assert.match(page, new RegExp(`<!-- the conformance note, as written: docs/diagrams/conformance/${t}\\.md -->`), t);
    if (want[t]) assert.ok(page.includes(`examples/${want[t]}.json`), `${t}: its page names its example, ${want[t]}.json`);
    else assert.ok(page.includes(`examples/types/${t}.json`), `${t}: its page names its example, examples/types/${t}.json`);
  }
});

const SITE = p => p.endsWith('.md') && !/^(diagrams\/|editing\.md$|module-api\.md$|node_modules\/|\.vitepress\/)/.test(p);
const walk = (dir = '') => readdirSync(new URL(`docs/${dir}`, root), { withFileTypes: true }).flatMap(e =>
  e.isDirectory() ? (e.name === 'node_modules' || e.name.startsWith('.') ? [] : walk(`${dir}${e.name}/`)) : [`${dir}${e.name}`]);

test('the top nav is Docs, Diagrams, Motion, Playground, Atlas and the version menu; the one sidebar names every site page once, and each exists', () => {
  const config = read('docs/.vitepress/config.mts'), nav = config.slice(config.indexOf('nav: ['), config.indexOf('\n    sidebar,'));
  assert.deepEqual([...nav.matchAll(/^      \{ text: ([^,]+),/gm)].map(m => m[1]), [`'Docs'`, `'Diagrams'`, `'Motion'`, `'Playground'`, `'Atlas'`, '`v${version}`']);
  assert.match(nav, /\{ text: 'Docs', link: '\/start\/install', activeMatch: /);
  assert.match(nav, /\{ text: 'Diagrams', link: '\/types\/', activeMatch: '\^\/types\/' \}/);
  assert.match(nav, /\{ text: 'Motion', link: '\/maps\/motion-and-animation', activeMatch: '\^\/maps\/motion-and-animation' \}/);
  assert.match(nav, /\{ text: 'Playground', link: '\/examples\/playground\.html', target: '_self' \}/);
  assert.match(nav, /\{ text: 'Atlas', link: '\/atlas\/', activeMatch: '\^\/atlas\/' \}/);
  for (const t of ['Changelog', 'npm', 'Releases']) assert.match(nav, new RegExp(`text: '${t}'`));
  const flat = items => items.flatMap(i => i.items ? flat(i.items) : [i.link]);
  const links = flat(JSON.parse(read('docs/.vitepress/sidebar.json')));
  const file = l => l.endsWith('/') ? `${l.slice(1)}index.md` : `${l.slice(1)}.md`;
  assert.equal(new Set(links).size, links.length, 'each page once');
  for (const l of links) assert.ok(existsSync(new URL(`docs/${file(l)}`, root)), `docs/${file(l)}`);
  assert.deepEqual(walk().filter(SITE).sort(), links.map(file).sort(), 'the sidebar lists every page of the site');
  assert.ok(existsSync(new URL('docs/types/strat-loop-venn-pyramid.md', root)), 'compatibility alias page exists');
  assert.ok(links.includes('/changelog') && existsSync(new URL('RELEASE_NOTES.md', root)));
});

test('the built changelog starts at the latest release and names no host application', { skip: !existsSync(new URL('docs/.vitepress/dist/changelog.html', root)) && 'the site is not built (npm --prefix docs run build)' }, () => {
  const page = read('docs/.vitepress/dist/changelog.html');
  assert.doesNotMatch(page, /(?<!SQL)Alchemy/);
  assert.doesNotMatch(page, /step 3 design note/);
  assert.match(page, /v2026\.12\.1/);
  // module-api.md's links to its own headings are GitHub's ids: each goes to a heading here (audit 15)
  const ids = new Set([...page.matchAll(/ id="([^"]+)"/g)].map(m => m[1]));
  const dead = [...page.matchAll(/ href="#([^"]+)"/g)].map(m => m[1]).filter(h => !ids.has(decodeURIComponent(h)));
  assert.deepEqual(dead, []);
});

// WCAG's contrast ratio between two #rrggbb colours
const lum = h => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
// The site's colours are the design system's tokens (@cyberskill/design, a dependency of docs/package.json; custom.css
// points VitePress's variables at them). The tokens' values are read from the installed package, light and dark, so
// the contrast below is measured on what a reader sees. Where the docs dependencies are not installed at all (no
// docs/node_modules: npm ci --prefix docs) these tests skip; where they are and the tokens file is not among them the
// tests fail, since the site then has no colours to build with either.
const TOKENS = new URL('docs/node_modules/@cyberskill/design/dist/tokens.css', root);
const designTokens = () => {
  assert.ok(existsSync(TOKENS), 'docs/node_modules is installed without @cyberskill/design/dist/tokens.css, the file the site takes its colours from (docs/package.json names the package): npm ci --prefix docs');
  const css = readFileSync(TOKENS, 'utf8');
  const block = re => Object.fromEntries([...css.match(re)[1].matchAll(/--([a-z0-9-]+):\s*(#[0-9a-f]{6})\b/gi)].map(m => [m[1], m[2].toLowerCase()]));
  const light = block(/:root, \[data-theme="light"\], \[data-theme="system"\] \{([^}]*)\}/);
  return { ':root': light, '.dark': { ...light, ...block(/\[data-theme="dark"\] \{([^}]*)\}/) } };
};
const noTokens = !existsSync(new URL('docs/node_modules/', root)) && 'the docs dependencies are not installed (npm ci --prefix docs)';
// the token a VitePress variable is set to in custom.css's one block for both themes, followed through var(--vp-...)
const siteVar = (css, name) => {
  const block = css.match(/^:root, :root\.dark \{([^}]*)\}/m)[1];
  let v = name;
  for (let i = 0; i < 4 && v.startsWith('--vp-'); i++) { const m = block.match(new RegExp(`${v}:\\s*var\\((--[a-z0-9-]+)\\)`)); assert.ok(m, `custom.css sets ${v} to a token`); v = m[1]; }
  return v.slice(2);
};

test('inline code on the site reads at WCAG AA (4.5:1) on its chip and on a table row, linked or not, in both themes (audit 16, audit 17)', { skip: noTokens }, () => {
  const css = read('docs/.vitepress/theme/custom.css'), ds = designTokens();
  assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g, ''), /#[0-9a-f]{3,8}\b|rgba?\(/i, 'custom.css names tokens, never a colour literal');
  // VitePress colours inline code with --vp-code-color, and code in a link with --vp-code-link-color; it sits on its own
  // chip (--vp-code-bg), and a row of a table under it is --vp-c-bg-soft or, in a header, the raised surface
  for (const scope of [':root', '.dark']) {
    const t = ds[scope];
    for (const v of ['--vp-code-color', '--vp-code-link-color', '--vp-code-link-hover-color']) {
      const c = t[siteVar(css, v)];
      for (const bg of [t[siteVar(css, '--vp-code-bg')], t[siteVar(css, '--vp-c-bg-soft')], t.raised]) {
        assert.ok(ratio(c, bg) >= 4.5, `${scope} ${v}: ${c} on ${bg} is ${ratio(c, bg).toFixed(2)}:1`);
      }
    }
    // a code block's language label: VitePress's text-3 is under 4.5:1 on the block, so the label is text-2
    assert.match(css, /--vp-code-lang-color:\s*var\(--vp-c-text-2\)/, 'the code block\'s label is text-2');
    assert.ok(ratio(t[siteVar(css, '--vp-c-text-2')], t[siteVar(css, '--vp-code-block-bg')]) >= 4.5);
    // running text and secondary text on the page and on a panel
    for (const fg of ['--vp-c-text-1', '--vp-c-text-2', '--vp-c-brand-1']) for (const bg of ['--vp-c-bg', '--vp-c-bg-soft']) {
      assert.ok(ratio(t[siteVar(css, fg)], t[siteVar(css, bg)]) >= 4.5, `${scope} ${fg} on ${bg}`);
    }
  }
});

test('the site takes the design system from docs/package.json only, at one exact version, and the page theme follows the site\'s switch', () => {
  const docs = JSON.parse(read('docs/package.json')), pkg = JSON.parse(read('package.json'));
  assert.match(docs.dependencies['@cyberskill/design'], /^\d+\.\d+\.\d+$/, 'an exact version, so a build is repeatable');
  assert.equal(JSON.parse(read('docs/package-lock.json')).packages['node_modules/@cyberskill/design'].version, docs.dependencies['@cyberskill/design']);
  for (const k of ['dependencies', 'peerDependencies', 'optionalDependencies']) assert.equal(Object.keys(pkg[k] || {}).length, 0, `the library has no ${k}`);
  const index = read('docs/.vitepress/theme/index.js');
  assert.ok(index.indexOf("import '@cyberskill/design/tokens.css';") < index.indexOf("import './custom.css';"), 'tokens load before the site\'s sheet');
  assert.match(index, /import '@cyberskill\/design\/fonts\.css';/);
  // the tokens switch on <html data-theme>, VitePress on html.dark: a head script keeps the two equal
  const config = read('docs/.vitepress/config.mts');
  assert.match(config, /\['script', \{ id: 'um-theme-sync' \}/);
  assert.match(config, /attributeFilter: \['class', 'data-theme'\]/);
});

test('the notices name the design package at the version the site takes, and as many font files as its fonts.css names', t => {
  const notice = read('THIRD_PARTY_NOTICES.md'), version = JSON.parse(read('docs/package.json')).dependencies['@cyberskill/design'];
  const said = notice.match(/`@cyberskill\/design` (\d+\.\d+\.\d+), a dependency named in `docs\/package\.json`/);
  assert.ok(said, 'the notices name the package and its version');
  assert.equal(said[1], version);
  // the sheet the package's exports give for '@cyberskill/design/fonts.css'
  const pkg = new URL('docs/node_modules/@cyberskill/design/', root);
  if (!existsSync(new URL('package.json', pkg))) return t.skip('docs dependencies are not installed');
  const css = new URL(JSON.parse(readFileSync(new URL('package.json', pkg), 'utf8')).exports['./fonts.css'], pkg);
  const files = new Set([...readFileSync(css, 'utf8').matchAll(/url\(["']?([^"')]+\.woff2)["']?\)/g)].map(m => m[1]));
  assert.equal(+notice.match(/the build copies the (\d+) font files `fonts\.css` names/)[1], files.size);
});

test('README and docs/index list all 187 registered diagram types (12 domains); examples/README keeps the 28-type showcase list (audit 17)', () => {
  for (const p of ['README.md', 'docs/index.md'])
    assert.match(read(p).replace(/\s+/g, ' '), /187 registered diagram types\W[^.]*information flow/, p);
  assert.match(read('examples/README.md').replace(/\s+/g, ' '), /28 diagram types\W[^.]*information flow/);
});

// Each bundle size the README and the site state, with the package entry it is the size of. tools/size.mjs measures lib/,
// and CI holds each entry within 5% of its budget (tools/size.json); the text is held to the same 5% of what the tool
// measures, or to the rounding of the number as it is written where that is wider (the element's own "3 kB").
const SIZE = String.raw`(\d[\d.]*) (kB|MB)`;
const sizeRows = [
  [/`@cyberskill\/umlimator\/core` \|[^\n]*\| SIZE \|$/m, './core'],
  [/`@cyberskill\/umlimator\/canvas` \|[^\n]*\| SIZE in all \|$/m, './canvas'],
  [/`@cyberskill\/umlimator` \|[^\n]*\| SIZE \|$/m, '.'],
  [/`@cyberskill\/umlimator\/all` \|[^\n]*\| SIZE \|$/m, './all'],
  [/`@cyberskill\/umlimator\/element` \|[^\n]*\| SIZE or more \|$/m, './element'],
  [/`@cyberskill\/umlimator\/element` \| `<umlimator-map>`:? \(?SIZE\)?[, ]/, 'element alone'],
  [/`@cyberskill\/umlimator\/theme\.css` \|[^\n]*\| SIZE \|$/m, './theme.css'],
];
const STATED_SIZES = {
  'README.md': [...sizeRows, [/plus `@cyberskill\/umlimator` \(SIZE\)/, '.']],
  'docs/start/install.md': sizeRows,
  'docs/start/known-limits.md': [[/`@cyberskill\/umlimator\/all`, is SIZE gzip/, './all']],
  'docs/start/first-diagram.md': [[/`umlimator\.js` draws maps \(SIZE gzip\)/, '.'], [/`umlimator-all\.js` instead \(SIZE gzip\)/, './all']],
  'docs/api/typed-diagrams.md': [[/loads only the core engine \(SIZE gzip/, './core']],
  'docs/api/index.md': [[/Zero-dependency ESM core \(SIZE gzip\)/, './core']],
  'docs/index.md': [[/maps from SIZE gzip/, './canvas'], [/every type SIZE gzip/, './all']],
};

test('each bundle size the README and the site state is within 5% of what tools/size.mjs measures in lib/', async () => {
  // the tool exits 1 when an entry is over its budget; its table is on stdout either way
  const out = await promisify(execFile)(process.execPath, [fileURLToPath(new URL('tools/size.mjs', root))]).catch(e => e);
  const measured = Object.fromEntries([...String(out.stdout).matchAll(/^(\.\S*) +[\d.]+ +([\d.]+) /gm)].map(m => [m[1], Math.round(Number(m[2]) * 1000)]));
  for (const k of ['.', './all', './core', './canvas', './element', './theme.css']) assert.ok(measured[k] > 0, `tools/size.mjs prints the gzip size of ${k}: ${String(out.stdout || out).slice(0, 200)}`);
  measured['element alone'] = measured['./element'] - measured['.'];
  const wrong = [];
  let checked = 0;
  for (const [file, rows] of Object.entries(STATED_SIZES)) {
    const text = read(file);
    for (const [re, entry] of rows) {
      const m = text.match(new RegExp(re.source.replace('SIZE', SIZE), re.flags));
      assert.ok(m, `${file} states the size of ${entry} (${re})`);
      const unit = m[2] === 'MB' ? 1e6 : 1000, stated = Number(m[1]) * unit;
      const rounding = unit / 2 / 10 ** (m[1].split('.')[1] || '').length;
      if (Math.abs(stated - measured[entry]) > Math.max(0.05 * measured[entry], rounding)) wrong.push(`${file}: ${m[1]} ${m[2]} for ${entry}, which tools/size.mjs measures at ${(measured[entry] / 1000).toFixed(1)} kB`);
      checked++;
    }
    // a size written into one of these files with no row above is one nothing holds (the unit's own definition is no size)
    assert.equal((text.replace(/1 kB being 1000 bytes/g, '').match(/\d (?:kB|KB|kb|MB|Mb)\b/g) || []).length, rows.length, `${file}: every size it states is in STATED_SIZES`);
  }
  assert.equal(checked, 22);
  assert.deepEqual(wrong, [], 'a stated size is more than 5% from lib/: write what node tools/size.mjs prints (1 kB is 1000 bytes)');
});

test('the API docs send the field list to a page that exists, not the README\'s gone Model section (audit 17)', () => {
  const api = read('docs/api/model-and-schema.md');
  assert.doesNotMatch(api, /README's Model section/); // the README has no Model section since the guide split
  assert.match(api, /\]\(\.\.\/maps\/model\.md\)/);
});

test('the guide says timelapse keeps the latest 30 versions, and names --limit (audit 17)', () => {
  const action = read('docs/use/github-action.md').replace(/\s+/g, ' ');
  assert.doesNotMatch(action, /every version of the model/);
  assert.match(action, /latest 30 versions[^.]*--limit N/);
  assert.match(read('docs/use/cli.md'), /timelapse model\.json[^\n]*latest 30[^\n]*--limit N/);
});

test('umlimator.py\'s usage names the timelapse --limit default the option has (audit 21)', async () => {
  const run = (...a) => promisify(execFile)('python3', [new URL('umlimator.py', root).pathname, ...a]).then(r => r.stdout);
  const usage = /timelapse MODEL\.json --out PAGE\.html \[--limit (\d+)\]/.exec(await run('-h')), own = /\(default (\d+)\)/.exec((await run('timelapse', '-h')).replace(/\s+/g, ' '));
  assert.ok(usage && own, 'both name a default');
  assert.equal(usage[1], own[1]);
  assert.equal(own[1], '30'); // as the CLI and Action guides say
});

test('examples/README.md sends each docs-site setup to a heading that exists, not the README\'s old Embed section (audit 21)', () => {
  const ex = read('examples/README.md'), readme = read('README.md'), slug = h => h.toLowerCase().replace(/[^a-z0-9 -]/g, '').trim().replace(/ /g, '-');
  for (const [, name] of ex.matchAll(/the README's (\w[\w ]*?) section/g)) assert.match(readme, new RegExp(`^## ${name}$`, 'm'), `README.md has no ${name} section`);
  const row = ex.split('\n').find(l => l.includes('`<umlimator-map>` element'));
  const [, file, anchor] = /\]\(\.\.\/(docs\/[\w/.-]+\.md)#([\w-]+)\) has each docs setup/.exec(row) ?? [];
  assert.ok(file, row);
  assert.ok(read(file).split('\n').some(l => /^#+ /.test(l) && slug(l.replace(/^#+ /, '')) === anchor), `${file} has #${anchor}`);
});

// audit 57: Install and Command line said Node 18+ for diff, drift, trace and mcp only, so a reader with Python and Chrome
// hit umlimator.py's "install Node" exit on importing a Mermaid classDiagram or on export. Each page's requirements name
// every format umlimator.py import hands to a reader in Node (its readers table, and BPMN's adapter) and export
test('Install and Command line name every command and import format that needs Node, as umlimator.py runs them (audit 57)', () => {
  const cli = read('umlimator.py'), table = cli.slice(cli.indexOf('name, fn = {"classDiagram"'), cli.indexOf('}[kind or fmt]'));
  const formats = [...table.matchAll(/"([\w-]+)": \("[\w-]+\.js"/g)].map(m => m[1]).concat('bpmn');
  assert.ok(formats.length >= 10, formats.join());
  assert.match(cli, /if fmt == "bpmn":[^\n]*\n\s+r = bpmn\(/, 'BPMN import runs the adapter in Node');
  // how the pages name each: a format added to the readers table needs a name here and on both pages
  const said = { classDiagram: 'class', sequenceDiagram: 'sequence', stateDiagram: 'state', erDiagram: 'ER', requirementDiagram: 'requirement',
    mindmap: 'mindmap', flowchart: 'a flowchart with `--typed`', 'structurizr-json': 'Structurizr JSON', dbml: 'DBML', bpmn: 'BPMN XML' };
  for (const [page, line] of [['docs/use/cli.md', /^\*\*Requirements\.\*\*.*$/m], ['docs/start/install.md', /^The CLI is `umlimator\.py`.*$/m]]) {
    const req = read(page).match(line)?.[0] ?? '', at = req.indexOf('Node 18+'), node = req.slice(at);
    assert.ok(at >= 0, `${page}'s requirements paragraph, one line, names Node 18+`);
    for (const c of ['diff', 'drift', 'trace', 'mcp', 'export', 'import']) assert.ok(node.includes(`\`${c}\``), `${page}: Node for ${c}`);
    for (const f of formats) { assert.ok(said[f], `umlimator.py reads ${f} in Node: name it here and on the pages`); assert.ok(node.includes(said[f]), `${page}: Node for ${f} (${said[f]})`); }
  }
});

test('risks.md M25 is closed: AWS accepted, the aws type and its pack row are on (audit 17)', () => {
  const m25 = read('docs/diagrams/risks.md').split('\n').find(l => l.startsWith('| M25 |'));
  assert.doesNotMatch(m25, /CLOUD_AWS = false|no pack row/);
  assert.match(m25, /conformance\/aws\.md/);
});

const built = existsSync(new URL('docs/.vitepress/dist/index.html', root));
const pages = (dir = new URL('docs/.vitepress/dist/', root)) => readdirSync(dir, { withFileTypes: true }).flatMap(e =>
  e.isDirectory() ? (e.name === 'assets' ? [] : pages(new URL(`${e.name}/`, dir))) : e.name.endsWith('.html') ? [new URL(e.name, dir)] : []);

test('the built site\'s code blocks read at WCAG AA (4.5:1) on their background, every token in both themes (audit 17)', { skip: (!built && 'the site is not built (npm --prefix docs run build)') || noTokens }, () => {
  const low = new Set();
  let n = 0;
  // a code block's background is --vp-code-block-bg: the design system's token it is set to, in each theme
  const ds = designTokens(), bg = siteVar(read('docs/.vitepress/theme/custom.css'), '--vp-code-block-bg');
  const BLOCK = { ':root': ds[':root'][bg], '.dark': ds['.dark'][bg] };
  for (const p of pages()) {
    const page = readFileSync(p, 'utf8');
    for (const [, light, dark] of page.matchAll(/--shiki-light:(#[0-9a-f]{6})[0-9a-f]{0,2};--shiki-dark:(#[0-9a-f]{6})/gi)) {
      n++;
      if (ratio(light, BLOCK[':root']) < 4.5) low.add(`light ${light} ${ratio(light, BLOCK[':root']).toFixed(2)}`);
      if (ratio(dark, BLOCK['.dark']) < 4.5) low.add(`dark ${dark} ${ratio(dark, BLOCK['.dark']).toFixed(2)}`);
    }
  }
  assert.ok(n > 1000, `${n} tokens`);
  assert.deepEqual([...low], []);
});

test('the built site\'s pages each have one main landmark and one contentinfo (axe landmark-one-main, landmark-no-duplicate-contentinfo, audit 17)', { skip: !built && 'the site is not built (npm --prefix docs run build)' }, () => {
  const bad = [];
  for (const p of pages()) {
    const page = readFileSync(p, 'utf8'), name = p.pathname.split('/dist/')[1];
    if (name === '404.html') continue;   // written with an empty #app: the test below reads it drawn, in the browser
    if ((page.match(/<main[ >]/g) || []).length !== 1) bad.push(`${name}: ${(page.match(/<main[ >]/g) || []).length} main`);
    // the site footer shows unless VitePress hides it beside a sidebar (has-sidebar: display none)
    const footers = (page.match(/<footer class="VPFooter"/g) || []).length + (page.match(/<footer class="VPDocFooter"/g) || []).length;
    if (footers > 1) bad.push(`${name}: ${footers} footers`);
  }
  assert.deepEqual(bad, []);
});

test('the built site\'s table header cells each hold text (axe empty-table-header, audit 18)', { skip: !built && 'the site is not built (npm --prefix docs run build)' }, () => {
  const bad = [];
  for (const p of pages()) {
    const page = readFileSync(p, 'utf8'), name = p.pathname.split('/dist/')[1];
    for (const [, th] of page.matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/g)) if (!th.replace(/<[^>]*>/g, '').trim()) bad.push(name);
  }
  assert.deepEqual([...new Set(bad)], []);
});

// audit 57: each collapsible family group (UML structure, UML behaviour, ...) was VitePress's role=button holding a second
// role=button caret, two Tab stops for one action, and neither said whether the group was open (axe nested-interactive,
// WCAG 4.1.2). theme/VPSidebarItem.vue makes the group's row the one button, with aria-expanded, and its caret a picture
test('the built site\'s sidebar groups are each one button saying whether it is open, none in another (axe nested-interactive, audit 57)', { skip: !built && 'the site is not built (npm --prefix docs run build)' }, () => {
  const groups = JSON.parse(read('docs/.vitepress/sidebar.json')).flatMap(g => g.items).filter(i => i.collapsed != null).map(i => i.text);
  assert.ok(groups.length >= 5, groups.join());
  const bad = [];
  for (const p of pages()) {
    const page = readFileSync(p, 'utf8'), name = p.pathname.split('/dist/')[1], at = page.indexOf('<aside class="VPSidebar');
    if (at < 0) continue;
    const side = page.slice(at, page.indexOf('</aside>', at));
    // a sidebar row is a div.item: a button row holds no other control (a link, a button, a tab stop)
    for (const [, attrs, inner] of side.matchAll(/<div class="item"([^>]*)>([\s\S]*?)<div class="items"/g)) {
      const text = inner.replace(/<[^>]+>/g, '').trim();
      if (/role="button"/.test(attrs)) {
        if (!groups.includes(text)) bad.push(`${name}: ${text} is a button but cannot collapse`);
        if (!/aria-expanded="(true|false)"/.test(attrs)) bad.push(`${name}: ${text} has no aria-expanded`);
        if (/role="button"|tabindex=|<a\b|<button\b/.test(inner)) bad.push(`${name}: ${text} holds another control`);
      } else if (groups.includes(text)) bad.push(`${name}: ${text} is no button`);
    }
    if ((side.match(/aria-expanded=/g) || []).length !== groups.length) bad.push(`${name}: ${(side.match(/aria-expanded=/g) || []).length} aria-expanded for ${groups.length} groups`);
  }
  assert.deepEqual(bad, []);
});

// audit 57: "Edit this page on GitHub" opened the pages tools/gallery.mjs writes (its next run overwrites the edit, and
// tests/gallery.test.mjs fails until then) and the changelog's one-line placeholder. A written page has no edit link,
// the changelog's opens docs/module-api.md, which holds its releases, and every other page's opens its own file
test('the built site\'s edit links open the file to edit: none on a page tools/gallery.mjs writes, docs/module-api.md for the changelog (audit 57)', { skip: !built && 'the site is not built (npm --prefix docs run build)' }, () => {
  const bad = [];
  let generated = 0;
  for (const p of pages()) {
    const name = p.pathname.split('/dist/')[1];
    if (name === '404.html') continue;
    const src = `docs/${name.replace(/\.html$/, '.md')}`, edit = [...readFileSync(p, 'utf8').matchAll(/href="([^"]*\/edit\/main\/[^"]*)"/g)].map(m => m[1]);
    if (!existsSync(new URL(src, root))) continue;
    const want = read(src).includes('<!-- Written by tools/gallery.mjs ') ? [] : [`https://github.com/cyberskill-official/umlimator/edit/main/${name === 'changelog.html' ? 'RELEASE_NOTES.md' : src}`];
    if (!want.length) generated++;
    if (name === 'index.html') continue;   // the home page has no doc footer
    if (JSON.stringify(edit) !== JSON.stringify(want)) bad.push(`${name}: ${edit.join(' ') || 'none'}, not ${want.join(' ') || 'none'}`);
  }
  assert.ok(generated >= 30, `${generated} written pages`);
  assert.deepEqual(bad, []);
});

// VitePress writes 404.html with an empty #app: the page is drawn in the browser, so it is read in headless Chrome, as
// GitHub Pages serves it for a dead link (any path under the base)
test('the built site\'s 404 page, drawn in the browser, has one main landmark (axe landmark-one-main and region, audit 18)', { skip: !built && 'the site is not built (npm --prefix docs run build)', timeout: 120000 }, async t => {
  const py = 'import sys; sys.path.insert(0, "engine/scripts"); import visual; print(visual.find_chrome() or "")';
  const chrome = (await promisify(execFile)('python3', ['-c', py], { cwd: root })).stdout.trim();
  if (!chrome) return t.skip('no Chrome or Chromium');
  const dist = new URL('docs/.vitepress/dist/', root), types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' };
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\//, '');
    const file = new URL(path || 'index.html', dist), ok = !path.includes('..') && existsSync(file) && !file.pathname.endsWith('/');
    res.writeHead(ok ? 200 : 404, { 'content-type': types[(ok ? file.pathname : '.html').match(/\.\w+$/)?.[0]] || 'application/octet-stream' });
    res.end(readFileSync(ok ? file : new URL('404.html', dist)));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  try {
    const url = `http://127.0.0.1:${server.address().port}/no-such-page`;
    const run = `import sys; sys.path.insert(0, "engine/scripts"); import visual; print(visual.chrome(sys.argv[1], "--virtual-time-budget=15000", "--dump-dom", sys.argv[2], done=lambda s: "</html>" in s, timeout=90))`;
    const dom = (await promisify(execFile)('python3', ['-c', run, chrome, url], { cwd: root, maxBuffer: 1 << 26 })).stdout;
    assert.match(dom, /class="NotFound/, 'the 404 page is drawn');
    assert.equal((dom.match(/<main[ >]/g) || []).length, 1, 'one main landmark');
    assert.match(dom, /<main[^>]*>\s*<div[^>]*class="NotFound"/, 'the 404 content is inside it');
  } finally { server.close(); }
});

// every link, frame and picture of the built site names a page or file it has, and an anchor that page has: the pages the
// maintainer's one-sidebar revamp (20 Nov 2026) moved left no link behind. The rendered examples (/examples/) are
// built beside the site by CI's site job: tests/gallery.test.mjs checks those
test('the built site\'s links, frames and pictures each name a page or file it has, and an anchor on it', { skip: !built && 'the site is not built (npm --prefix docs run build)' }, () => {
  const dist = new URL('docs/.vitepress/dist/', root), names = pages().map(p => p.pathname.split('/dist/')[1]);
  const ids = Object.fromEntries(names.map(n => [n, new Set([...readFileSync(new URL(n, dist), 'utf8').matchAll(/ id="([^"]+)"/g)].map(m => m[1]))]));
  const bad = [];
  let n = 0;
  for (const p of names.filter(n => n !== '404.html')) {
    for (const [, raw] of readFileSync(new URL(p, dist), 'utf8').matchAll(/<(?:a|iframe|img)\b[^>]*? (?:href|src)="([^"]*)"/g)) {
      const href = raw.replace(/&amp;/g, '&'), [path, hash = ''] = href.split('#');
      if (/^(https?|mailto|data):/.test(path) || path.startsWith('/examples/')) continue;
      n++;
      let file = !path ? p : path.startsWith('/') ? path.slice(1) : posix.normalize(posix.join(posix.dirname(p), path));
      if (file === '' || file.endsWith('/')) file += 'index.html';
      if (!file.endsWith('.html')) { if (!existsSync(new URL(file, dist))) bad.push(`${p}: ${href} (no file)`); continue; }
      if (!ids[file]) { bad.push(`${p}: ${href} (no page)`); continue; }
      if (hash && !ids[file].has(decodeURIComponent(hash))) bad.push(`${p}: ${href} (no #${hash})`);
    }
  }
  assert.ok(n > 2000, `${n} links`);
  assert.deepEqual(bad, []);
});

test('the live diagram frames follow the site\'s light/dark switch, on load and on every switch (audit 58)', async () => {
  const { followSiteTheme } = await import('../docs/.vitepress/theme/frames.js');
  assert.match(read('docs/.vitepress/theme/index.js'), /followSiteTheme\(document\)/, 'the theme starts it on the client');
  const cls = new Set(), listeners = [], obs = [];
  const inner = () => ({ documentElement: { dataset: {} } });
  const frame = (inEx, cross) => { const d = inner(); return { tagName: 'IFRAME', d, closest: s => (s === '.ex-frame' && inEx ? {} : null), get contentDocument() { if (cross) throw new Error('cross-origin'); return d; } }; };
  const a = frame(true), b = frame(true), other = frame(false), far = frame(true, true);
  const doc = { documentElement: { classList: { contains: c => cls.has(c) } }, querySelectorAll: s => (s === '.ex-frame iframe' ? [a, b, far] : []),
    addEventListener: (t, f, cap) => listeners.push([t, f, cap]), removeEventListener: (t, f) => { const i = listeners.findIndex(l => l[0] === t && l[1] === f); if (i >= 0) listeners.splice(i, 1); } };
  class Obs { constructor(f) { this.f = f; obs.push(this); } observe(el, o) { this.el = el; this.o = o; } disconnect() { this.off = true; } }
  const stop = followSiteTheme(doc, Obs);
  assert.equal(a.d.documentElement.dataset.theme, 'light'); assert.equal(b.d.documentElement.dataset.theme, 'light');
  cls.add('dark'); obs[0].f(); // the site's switch: html.dark
  assert.deepEqual([a, b].map(f => f.d.documentElement.dataset.theme), ['dark', 'dark']);
  assert.deepEqual(obs[0].o, { attributes: true, attributeFilter: ['class'] }); assert.equal(obs[0].el, doc.documentElement);
  // a frame that loads later (another page, a lazy frame) takes the theme as it loads; a frame outside .ex-frame is left alone
  const late = frame(true); late.d.documentElement.dataset.theme = 'light';
  const [, onLoad, cap] = listeners.find(l => l[0] === 'load'); assert.equal(cap, true);
  onLoad({ target: late }); onLoad({ target: other });
  assert.equal(late.d.documentElement.dataset.theme, 'dark'); assert.equal(other.d.documentElement.dataset.theme, undefined);
  cls.delete('dark'); obs[0].f(); assert.equal(a.d.documentElement.dataset.theme, 'light');
  stop(); assert.ok(obs[0].off); assert.equal(listeners.length, 0);
});

// audit 2026-12-15: public claims that did not hold. Wrapper packages that do not exist, an "under 80 KB" size that is
// true only of a core that cannot draw, "187 diagram types" read as 187 standard notations in full, UML's 14 kinds
// counted as 15, and compliance pages that read as certifications. The README, the site's pages, its theme and the
// plugin's text keep none of these phrases; each compliance page says it is a mapping, not a certification
test('the README, the site and the plugin text make no claim the code does not back (audit 2026-12-15)', () => {
  const FORBIDDEN = [
    [/\b(?:React|Vue|Svelte)\b[^.\n<`]{0,30}\bwrappers\b/i, 'React, Vue or Svelte wrappers: none exist; say <umlimator-map> or the recipes'],
    [/(?:under|<)\s*`?\s*80\s*KB/i, 'an "under 80 KB" size: give the size of each entry (install.md\'s table)'],
    [/\b187 diagram types\b/, '"187 diagram types": say 187 registered diagram types'],
    [/\bAll 15 UML\b/, 'UML 2.5.1 has 14 diagram kinds, plus the information flow diagram'],
  ];
  const site = walk().filter(p => /\.(md|vue|mts)$/.test(p) && !/^(diagrams\/|module-api\.md$|node_modules\/|\.vitepress\/dist\/)/.test(p)).map(p => `docs/${p}`);
  const plugin = d => readdirSync(new URL(d, root), { recursive: true }).filter(f => /\.(md|json)$/.test(f)).map(f => `${d}${f}`);
  const files = ['README.md', 'docs/.vitepress/config.mts', ...readdirSync(new URL('docs/.vitepress/theme/', root)).map(f => `docs/.vitepress/theme/${f}`), ...site, ...plugin('plugins/umlimator/')];
  assert.ok(files.length > 200, `${files.length} files`);
  const bad = [];
  for (const f of files) {
    const text = read(f).replace(/\s+/g, ' ');
    for (const [re, why] of FORBIDDEN) { const m = re.exec(text); if (m) bad.push(`${f}: "${m[0]}": ${why}`); }
  }
  assert.deepEqual(bad, []);
  for (const f of ['README.md', 'SOC2_TYPE_II.md', 'ISO_27001_2022.md', 'ISO_42001.md'])
    assert.match(read(`docs/compliance/${f}`), /A control mapping, not a certification\./, `docs/compliance/${f} says it is no certification`);
});

// audit 2026-12-15: every page named the home page as its canonical URL and og:url, there was no sitemap.xml and no
// llms.txt, and Cloudflare's email obfuscation turned "umlimator@<version>" in the install snippets into "[email protected]"
test('the built site\'s pages each name their own canonical URL and og:url, keep their text from email obfuscation, and are all in sitemap.xml (audit 2026-12-15)', { skip: !built && 'the site is not built (npm --prefix docs run build)' }, () => {
  const SITE = 'https://umlimator.cyberskill.world/', dist = new URL('docs/.vitepress/dist/', root);
  const sitemap = read('docs/.vitepress/dist/sitemap.xml'), listed = new Set([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]));
  const bad = [];
  for (const p of pages()) {
    const name = p.pathname.split('/dist/')[1], page = readFileSync(p, 'utf8');
    if (!/<body><!--email_off-->[\s\S]*<!--\/email_off--><\/body>/.test(page)) bad.push(`${name}: not inside email_off`);
    if (name === '404.html') { if (/rel="canonical"/.test(page)) bad.push('404.html names a canonical URL'); continue; }
    const url = SITE + name.replace(/(^|\/)index\.html$/, '$1'), canon = [...page.matchAll(/<link rel="canonical" href="([^"]+)"/g)].map(m => m[1]);
    const og = [...page.matchAll(/<meta property="og:url" content="([^"]+)"/g)].map(m => m[1]);
    if (canon.join() !== url) bad.push(`${name}: canonical ${canon.join(' ') || 'none'}, not ${url}`);
    if (og.join() !== url) bad.push(`${name}: og:url ${og.join(' ') || 'none'}, not ${url}`);
    if ((page.match(/property="og:title"/g) || []).length !== 1) bad.push(`${name}: not one og:title`);
    if (!listed.has(url)) bad.push(`${name}: not in sitemap.xml`);
  }
  assert.ok(pages().length > 200, `${pages().length} pages`);
  assert.deepEqual(bad, []);
  for (const u of listed) if (!u.includes('/examples/')) {
    const file = u.slice(SITE.length) || 'index.html';
    assert.ok(existsSync(new URL(file.endsWith('/') ? `${file}index.html` : file, dist)), `sitemap.xml lists ${u}, which the site does not have`);
  }
  assert.ok(listed.has(`${SITE}examples/playground.html`), 'the playground is in the sitemap');
});

test('robots.txt lets every crawler read the site and names the sitemap; llms.txt describes the package and links pages that exist (audit 2026-12-15)', () => {
  const robots = read('docs/public/robots.txt');
  assert.match(robots, /^User-agent: \*\nAllow: \/$/m);
  assert.doesNotMatch(robots, /Disallow: \/\s*$/m, 'nothing is shut out');
  assert.match(robots, /^Sitemap: https:\/\/umlimator\.cyberskill\.world\/sitemap\.xml$/m);
  const llms = read('docs/public/llms.txt');
  assert.match(llms, /^# umlimator\n\n> /, 'a title and a one-paragraph summary, as llms.txt has them');
  assert.match(llms, /npm install @cyberskill\/umlimator/);
  const links = [...llms.matchAll(/\]\(https:\/\/umlimator\.cyberskill\.world\/([^)]*)\)/g)].map(m => m[1]);
  assert.ok(links.length >= 10, `${links.length} links`);
  for (const l of links) {
    const src = l === '' ? 'index.md' : l.endsWith('/') ? `${l}index.md` : l.replace(/\.html$/, '.md');
    assert.ok(existsSync(new URL(`docs/${src}`, root)), `llms.txt links ${l}, which has no page`);
  }
});

// audit 2026-12-15: every page loaded <umlimator-map>'s module (218 KB gzip) and the home page the all-types bundle (1.1 MB)
// on first paint. theme/lazy.js loads the element's module once an element nears the screen, keeps each element's height
// until then, and watches for elements a later page adds
test('the site loads <umlimator-map> only when one nears the screen, keeping its height till then (audit 2026-12-15)', async () => {
  const { lazyElements } = await import('../docs/.vitepress/theme/lazy.js');
  assert.match(read('docs/.vitepress/theme/index.js'), /lazyElements\(document, \(\) => import\('\.\.\/\.\.\/\.\.\/lib\/umlimator-element\.js'\)\)/);
  assert.doesNotMatch(read('docs/.vitepress/theme/index.js'), /^\s*import\('\.\.\/\.\.\/\.\.\/lib\/umlimator-element\.js'\);/m, 'no eager load');
  const els = [], ios = [], mos = [];
  const el = h => ({ attrs: { height: h }, style: {}, getAttribute(a) { return this.attrs[a] ?? null; }, setAttribute(a, v) { this.attrs[a] = v; } });
  const doc = { body: {}, querySelectorAll: () => els.filter(e => !('data-um-watched' in e.attrs)) };
  class IO { constructor(f) { this.f = f; this.seen = []; ios.push(this); } observe(e) { this.seen.push(e); } disconnect() { this.off = true; } }
  class MO { constructor(f) { this.f = f; mos.push(this); } observe() {} disconnect() { this.off = true; } }
  let loads = 0;
  lazyElements(doc, () => loads++, IO, MO);
  assert.equal(loads, 0, 'a page with no element loads nothing');
  els.push(el('500')); mos[0].f();   // a later page adds one
  assert.deepEqual([ios[0].seen.length, els[0].style.minHeight, loads], [1, '500px', 0], 'watched, its height kept, not loaded yet');
  ios[0].f([{ isIntersecting: false }]); assert.equal(loads, 0);
  ios[0].f([{ isIntersecting: true }]); ios[0].f([{ isIntersecting: true }]);
  assert.equal(loads, 1, 'loaded once, as it nears the screen');
  assert.ok(ios[0].off && mos[0].off, 'and it stops watching');
});

// audit 2026-12-15: the home page's first screen had no diagram, its live diagrams opened with 6-7 px labels, its showcase's
// "Open in Playground" opened the default model, and axe found label-content-name-mismatch (3) and
// scrollable-region-focusable (4); the playground had no link to the docs, lost edits on reload, kept a stale link and
// failed silently on a broken one
test('the home page draws a diagram in its hero, defers the rest, and passes its axe fixes; the playground keeps drafts and links to the docs (audit 2026-12-15)', () => {
  const theme = read('docs/.vitepress/theme/index.js'), hero = read('docs/.vitepress/theme/HeroDiagram.vue'), stage = read('docs/.vitepress/theme/HomeHeroStage.vue');
  assert.match(theme, /'home-hero-image': \(\) => h\(HeroDiagram\)/, 'a live diagram in the hero\'s picture slot');
  assert.match(hero, /import\('\.\.\/\.\.\/\.\.\/lib\/umlimator-canvas\.min\.js'\)/, 'drawn by the smallest entry that draws');
  assert.match(hero, /layout: \{ web: \[0, 0\], api: \[0, 1\], db: \[0, 2\] \}/, 'one column, so a phone shows it at full size');
  assert.match(stage, /:href="playgroundHref"/);
  assert.match(stage, /playgroundHref = computed\(\(\) => `\/examples\/playground\.html#ex=\/examples\/types\/\$\{activeTab\.value\.id\}\.json`\)/, 'the tab\'s own model');
  assert.match(stage, /new IntersectionObserver\(entries => \{ if \(entries\.some\(e => e\.isIntersecting\)\) \{ near\?\.disconnect\(\); near = null; start\(\); \} \}/, 'drawn when near the screen');
  for (const f of ['HomeHeroStage.vue', 'MotionShowcase.vue'])
    assert.doesNotMatch(read(`docs/.vitepress/theme/${f}`), /:aria-label="[^"]*(Play|Pause)/, `${f}: a button named by its own text`);
  const search = read('docs/.vitepress/theme/VPNavBarSearchButton.vue');
  assert.match(read('docs/.vitepress/config.mts'), /VPNavBarSearchButton\\\.vue\$\/, replacement: fileURLToPath\(new URL\('\.\/theme\/VPNavBarSearchButton\.vue'/, 'the site\'s own search button');
  assert.doesNotMatch(search.slice(search.indexOf('<template>')), /aria-label/, 'named by its text'); assert.match(search, /class="DocSearch-Button-Keys" aria-hidden="true"/);
  const home = read('docs/index.md');
  assert.doesNotMatch(home, /<pre>/, 'every <pre> on the home page can take focus to scroll');
  for (const [skip, to] of [[home, 'after-atlas'], [stage, 'um-after-stage']]) { assert.match(skip, new RegExp(`class="um-skip" href="#${to}"`)); assert.match(skip, new RegExp(`id="${to}"`)); }
  const pg = read('examples/playground.html');
  for (const p of ['start/first-diagram.html', 'maps/model.html', 'types/']) assert.ok(pg.includes(`href="https://umlimator.cyberskill.world/${p}"`), `the playground links ${p}`);
  assert.match(pg, /localStorage\.setItem\(DRAFT/, 'the draft is kept');
  assert.match(pg, /hash\.has\('ex'\)/, 'a link may name a model file');
  assert.match(pg, /could not be read/, 'a broken link says so');
  assert.match(pg, /history\.replaceState\(null, '', location\.pathname\); keep\(/, 'an edit takes the stale link out');
  assert.match(read('.github/workflows/pages.yml'), /node tools\/minify\.mjs _site\/lib\/umlimator-all\.js --out _site\/lib\/umlimator-all\.js/, 'the site serves the playground a minified bundle');
});

// Round 1 of the 2026-12 audit put `umlimator-diff-${{ matrix.os }}` in a table on docs/use/github-action.md: VitePress
// compiles a page's prose and inline code as a Vue template, so the page threw in SSR while the build still exited 0.
// A site page says "{{" only where Vue does not read it: a fenced block, a v-pre element, the changelog, or a type page's
// conformance note (config.mts wraps those two in v-pre). An escape (&#123;&#123;) or <span v-pre> writes it elsewhere.
const mustaches = (text, { asIs = false, note = false } = {}) => {
  if (asIs) return [];
  const out = [], lines = text.split('\n'); let fence = null, vpre = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (note && line.startsWith('<!-- the conformance note, as written:')) break;
    const f = line.match(/^\s*(`{3,}|~{3,})/);
    if (fence) { if (f && f[1][0] === fence[0] && f[1].length >= fence.length && !line.trim().slice(f[1].length).trim()) fence = null; continue; }
    if (f) { fence = f[1]; continue; }
    if (vpre) { if (line.includes(`</${vpre}>`)) vpre = null; continue; }
    const open = line.match(/<(\w+)[^>]*\sv-pre\b/);
    if (open) { if (!line.includes(`</${open[1]}>`)) vpre = open[1]; continue; }
    if (line.includes('{{')) out.push(`${i + 1}: ${line.trim().slice(0, 120)}`);
  }
  return out;
};

test('no site page has "{{" where VitePress would read it as a Vue template (prose or inline code)', () => {
  const found = walk().filter(SITE).flatMap(p => mustaches(read(`docs/${p}`), { asIs: p === 'changelog.md', note: /^types\/(?!index\.md$)[\w-]+\.md$/.test(p) }).map(m => `docs/${p}:${m}`));
  assert.deepEqual(found, []);
  // the round-1 table row is found; the same text in a fence, a v-pre div or a conformance note is not
  const row = '| `artifact-name` | `umlimator-diff` | for example `umlimator-diff-${{ matrix.os }}` |';
  assert.equal(mustaches(row).length, 1);
  assert.equal(mustaches('Prose with {{ x }} in it.').length, 1);
  assert.deepEqual(mustaches('```yaml\ngroup: "maps-${{ github.event.pull_request.number }}"\n```'), []);
  assert.deepEqual(mustaches('<div v-pre>\n`{{ }}`\n</div>'), []);
  assert.deepEqual(mustaches('Text.\n<!-- the conformance note, as written: x.md -->\n`{{ }}`', { note: true }), []);
});

test('the canvas chunk the home page draws with binds every name its sources import from outside the chunk', () => {
  // lib/umlimator-canvas.min.js is src/canvas/* with the imports replaced by bindings tools/build.mjs writes by hand: a name
  // imported in the source and missing from those bindings is a ReferenceError only in the browser (lodGeo was: the home
  // page's hero showed "The live diagram did not load")
  const chunk = read('lib/umlimator-canvas.min.js');
  const missing = [];
  for (const f of readdirSync(new URL('src/canvas/', root)).filter(n => n.endsWith('.js'))) {
    for (const [, names, from] of read(`src/canvas/${f}`).matchAll(/^import\s*\{([^}]+)\}\s*from\s*'([^']+)'/gm)) {
      if (from.startsWith('./')) continue; // the chunk's own modules
      for (const n of names.split(',').map(s => s.trim().split(/\s+as\s+/).pop()).filter(Boolean)) {
        const bound = new RegExp(`[{,]\\s*${n}\\s*[,}]|function\\*?\\s+${n}\\b|(?:const|let|var|,)\\s*${n}\\s*=`).test(chunk);
        if (!bound) missing.push(`${f}: ${n} (${from})`);
      }
    }
  }
  assert.deepEqual(missing, []);
});

// A static floor under the design audit's score (DSAF, run on the built site: audit-pipeline.mjs --scope docs/.vitepress
// and audit-runtime.mjs --live --extended-viewports --reflow-400 on the home page, /types/, /404.html and one docs page,
// in both themes). The audit needs a browser, so it is not run here; these are the rules its findings came from, read
// from the sheet itself, so a change that would lower the score fails without one.
test('the site\'s sheet keeps to the design system: tokens for colour, type and space, one focus ring, motion only when it is wanted', () => {
  const css = read('docs/.vitepress/theme/custom.css').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(css, /!important/, 'no rule needs !important');
  const bad = [];
  for (const [, prop, value] of css.matchAll(/[;{\s]((?:min-|max-)?(?:font-size|font-family|line-height|padding|margin|gap|border-radius)(?:-[a-z-]+)?)\s*:\s*([^;}]+)/g)) {
    const v = value.replace(/var\(--[a-z0-9-]+\)/g, 'T').trim();
    // type is a token; space and radius are a token, 0, auto, or a sum of them (calc); a hairline (1px, 2px) is a hairline
    if (/font/.test(prop) ? !/^(T|inherit|0)$/.test(v) : /\d(?:\.\d+)?(?:rem|em|pt)|(?<![\d.])(?:[3-9]|\d{2,})(?:\.\d+)?px/.test(v)) bad.push(`${prop}: ${value.trim()}`);
  }
  assert.deepEqual(bad, [], 'a length that is not a token of the 4 px scale or the type scale');
  // text is never under the caption step, and a form field is at the body step (16 px: a phone does not zoom on focus)
  assert.doesNotMatch(css, /font-size:\s*(?:0?\.\d+r?em|\d+(?:\.\d+)?px)/);
  for (const m of css.matchAll(/([^{}]*\b(?:select|input|textarea)\b[^{}]*)\{([^}]*font-size[^}]*)\}/g)) assert.match(m[2], /font-size:\s*var\(--text-body-size\)/, m[1].trim());
  // keyboard focus: one ring, from the system's token, and never removed
  assert.match(css, /:focus-visible\s*\{[^}]*outline:\s*2px solid var\(--ring\)/);
  assert.doesNotMatch(css, /outline:\s*(?:none|0)\b/);
  // movement is drawn only for a reader who has not asked for less
  let still = css;
  for (let i; (i = still.indexOf('@media (prefers-reduced-motion: no-preference)')) >= 0;) { // cut each guarded block out, to its closing brace
    let j = still.indexOf('{', i) + 1;
    for (let depth = 1; depth && j < still.length; j++) depth += still[j] === '{' ? 1 : still[j] === '}' ? -1 : 0;
    still = still.slice(0, i) + still.slice(j);
  }
  assert.ok(still.length < css.length, 'the sheet guards its movement');
  assert.doesNotMatch(still, /\banimation(?:-name)?\s*:(?!\s*none)/, 'an animation outside the reduced-motion guard');
  assert.doesNotMatch(css, /transition:\s*all\b/);
  // on a phone a link or a button that stands alone (catalogue actions, the type index, the home page's example links and
  // control chips, the drawer's rows) is a 44 px target: the system's --control-touch, not a length of the sheet's own
  const phone = css.match(/@media \(max-width: 767px\) \{\s*(\.ex-links a,[^{]*)\{([^}]*)\}/);
  assert.ok(phone, 'the phone block for stand-alone links');
  assert.match(phone[2], /min-width:\s*var\(--control-touch\)/);
  assert.match(phone[2], /min-height:\s*var\(--control-touch\)/);
  for (const sel of ['.ex-links a', '.ex-jump li a', '.ex-shows-short li > a:only-child', '.um-stage-links a', '.um-arch-links a', '.um-ctl-chip']) assert.ok(phone[1].includes(sel), sel);
  assert.match(css, /@media \(max-width: 959px\) \{\s*\.VPSidebar \.VPSidebarItem \.item \{ min-height: var\(--control-touch\); \}/);
  // the focus ring outranks VitePress's own rules (button:focus-visible, and outline: none on a field): :is(), not
  // :where(), whose weight is nothing, so a field, a select and the search button show the system's 2 px ring
  assert.match(css, /\n:is\(a, button, input, select, textarea, summary, \[tabindex\]\):focus-visible \{\s*outline: 2px solid var\(--ring\);/);
  assert.doesNotMatch(css, /\n:where\([^)]*\):focus-visible/);
  // with a filter on, the catalogue's index of every type steps aside: the matches follow the filter panel
  const filter = read('docs/.vitepress/theme/CatalogFilter.vue');
  assert.match(filter, /querySelectorAll\('\.vp-doc nav\.ex-jump'\)\) \(nav as HTMLElement\)\.style\.display = filtered \? 'none' : ''/);
  // Reset disables itself and "Clear all filters" leaves the page with the last filter: both hand focus to the search
  // box, or on a touch screen, where that would open the keyboard, to the status line
  assert.match(filter, /function resetFilters\(\) \{[^}]*matchMedia\('\(pointer: coarse\)'\)\.matches;\n\s*nextTick\(\(\) => \(touch \? statusLine\.value : searchInput\.value\)\?\.focus\(\)\);\n\}/);
  assert.match(filter, /<input\s+id="um-cat-q"\s+ref="searchInput"/);
  assert.match(filter, /<p ref="statusLine" class="um-filter-status" role="status" aria-live="polite" tabindex="-1">/);
  assert.equal(filter.match(/@click="resetFilters"/g).length, 2);
  // a section with no cards (the catalogue's closing notes) is no domain, and the filter does not hide it
  assert.match(filter, /if \(!nodes\.some\(el => el\.classList\.contains\('ex-grid'\)\)\) continue;/);
  // closing the search box in place (Escape) returns focus to the button that opened it, not to the page's body
  const sb = read('docs/.vitepress/theme/VPNavBarSearchButton.vue');
  assert.match(sb, /<button ref="button" type="button" class="DocSearch DocSearch-Button">/);
  assert.match(sb, /watcher\.observe\(document\.body, \{ childList: true \}\)/);
  assert.match(sb, /document\.activeElement === document\.body\)\) button\.value\.focus\(\{ preventScroll: true \}\)/);
  // Escape closes the phone's navigation screen; in forced colours its button keeps its bars, and the selected tab
  // and search result keep a mark; on a phone the tab row's end fades where more tabs wait
  assert.match(read('docs/.vitepress/theme/index.js'), /querySelector\('\.VPNavBarHamburger\[aria-expanded="true"\]'\);\s*if \(open\) \{ open\.click\(\); open\.focus\(\); \}/);
  assert.match(css, /:root \.VPNavBarHamburger \.container > span\[class\] \{ forced-color-adjust: none; background-color: ButtonText; \}/);
  assert.match(css, /\.um-tab\.is-active::after \{ forced-color-adjust: none; height: 3px; background: Highlight; \}/);
  assert.match(css, /\.VPLocalSearchBox \.result\.selected \{ outline: 2px solid Highlight;/);
  assert.match(css, /\.um-tablist \{ padding-inline-end: var\(--space-8\); mask-image: linear-gradient\(to right, var\(--foreground\) calc\(100% - var\(--space-8\)\), transparent\); \}/);
  // forced colours: the icons VitePress draws as masks keep a colour (the mode had turned each into the page's own)
  assert.match(css, /@media \(forced-colors: active\) \{\s*:root :is\(\[class\^='vpi-'\], \[class\*=' vpi-'\], \.vp-icon\)\[class\] \{ forced-color-adjust: none; background-color: CanvasText; \}/);
  // the theme switch's edge is at 3:1 in each theme and never between the two: it eases only under the pointer, so a
  // theme change (VitePress's own rule animated it for a quarter of a second, with !important) repaints it at once
  const sw = read('docs/.vitepress/theme/VPSwitch.vue').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.match(read('docs/.vitepress/config.mts'), /find: \/\^\\\.\\\/VPSwitch\\\.vue\$\/, replacement: fileURLToPath\(new URL\('\.\/theme\/VPSwitch\.vue'/);
  assert.doesNotMatch(sw.match(/\.VPSwitch \{[^}]*\}/)[0], /transition/);
  // the sheet has no rule of its own for the switch's edge or icon: the switch's scoped rules outweigh one, so it would say what the page does not show
  assert.doesNotMatch(css, /\.VPSwitch(:hover)? \{|\.VPSwitchAppearance \.icon \{/);
  assert.match(sw, /\.VPSwitch:hover \{\s*border-color: var\(--vp-c-brand-1\);\s*transition: border-color var\(--motion-state\);/);
});
