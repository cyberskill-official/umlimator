import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PY = process.env.PYTHON || 'python3';
const CLI = path.join(ROOT, 'umlimator.py');

function runCli(args, opts = {}) {
  const env = { ...process.env, ...(opts.env || {}) };
  return execFileSync(PY, [CLI, ...args], {
    cwd: ROOT,
    encoding: 'utf8',
    env,
    timeout: opts.timeout || 30000,
    stdio: ['pipe', 'pipe', 'pipe'],
  });
}

function runCliStatus(args, opts = {}) {
  try {
    const stdout = runCli(args, opts);
    return { status: 0, stdout, stderr: '' };
  } catch (e) {
    return {
      status: e.status ?? 1,
      stdout: (e.stdout || '').toString(),
      stderr: (e.stderr || '').toString(),
    };
  }
}

function pngDimensions(buf) {
  assert.equal(buf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', 'valid PNG signature');
  assert.equal(buf.subarray(12, 16).toString('ascii'), 'IHDR', 'IHDR first chunk');
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

let TMP = '';
before(() => {
  TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'umlimator-ent-cli-'));
});

after(() => {
  if (TMP && fs.existsSync(TMP)) {
    fs.rmSync(TMP, { recursive: true, force: true });
  }
});

describe('Enterprise Brand Onboarding (umlimator_brand.py)', () => {
  it('parses W3C DTCG, Style Dictionary, Tailwind, and CSS vars offline with WCAG AA guarantees', () => {
    const dtcgPath = path.join(TMP, 'dtcg.tokens.json');
    fs.writeFileSync(dtcgPath, JSON.stringify({
      $schema: 'https://tr.designtokens.org/format/',
      color: {
        brand: { primary: { $type: 'color', $value: '#0a66c2' } },
        surface: { canvas: { $type: 'color', $value: '#f8fafc' } },
        text: { primary: { $type: 'color', $value: '#94a3b8' } }, // intentionally low contrast -> auto-adjusted
      },
      typography: {
        fontFamily: { $type: 'fontFamily', $value: 'Inter, system-ui, sans-serif' },
      },
    }));
    const outDtcg = path.join(TMP, 'brand-dtcg.json');
    runCli(['brand', 'init', dtcgPath, '--offline', '--out', outDtcg]);
    const profDtcg = JSON.parse(fs.readFileSync(outDtcg, 'utf8'));
    assert.ok(profDtcg.wcag.textRatio >= 4.5, `expected textRatio >= 4.5, got ${profDtcg.wcag.textRatio}`);
    assert.ok(profDtcg.wcag.uiRatio >= 3.0, `expected uiRatio >= 3.0, got ${profDtcg.wcag.uiRatio}`);
    assert.ok(profDtcg.cssVariables['--um-accent']);
    assert.ok(profDtcg.cssVariables['--um-text']);
    assert.ok(profDtcg.cssVariables['--um-bg']);

    const sdPath = path.join(TMP, 'sd.json');
    fs.writeFileSync(sdPath, JSON.stringify({
      color: {
        background: { value: '#0f172a' },
        ink: { value: '#e2e8f0' },
        accent: { value: '#38bdf8' },
      },
    }));
    const outSd = path.join(TMP, 'brand-sd.json');
    runCli(['brand', 'init', sdPath, '--offline', '--out', outSd]);
    const profSd = JSON.parse(fs.readFileSync(outSd, 'utf8'));
    assert.ok(profSd.wcag.textRatio >= 4.5);
    assert.equal(profSd.skin, 'editorial-dark');

    const twPath = path.join(TMP, 'tailwind.config.js');
    fs.writeFileSync(twPath, `module.exports = { theme: { extend: { colors: { primary: '#1d4ed8', background: '#ffffff', ink: '#111827' } } } };`);
    const outTw = path.join(TMP, 'brand-tw.json');
    runCli(['brand', 'init', twPath, '--offline', '--out', outTw]);
    const profTw = JSON.parse(fs.readFileSync(outTw, 'utf8'));
    assert.ok(profTw.wcag.textRatio >= 4.5);

    const cssPath = path.join(TMP, 'tokens.css');
    fs.writeFileSync(cssPath, `:root { --bg: #fafaf9; --fg: #1c1917; --accent: #b45309; --font-sans: "IBM Plex Sans", sans-serif; }`);
    const outCss = path.join(TMP, 'brand-css.json');
    runCli(['brand', 'init', cssPath, '--offline', '--out', outCss]);
    const profCss = JSON.parse(fs.readFileSync(outCss, 'utf8'));
    assert.ok(profCss.wcag.textRatio >= 4.5);
    assert.ok(profCss.wcag.uiRatio >= 3.0);
  });

  it('refuses remote URL fetch under --offline or UMLIMATOR_OFFLINE=1', () => {
    const out = path.join(TMP, 'offline-refuse.json');
    const r1 = runCliStatus(['brand', 'init', 'https://example.com/tokens.json', '--offline', '--out', out]);
    assert.notEqual(r1.status, 0);
    assert.match(r1.stderr, /offline/i);

    const r2 = runCliStatus(['brand', 'init', 'https://example.com/tokens.json', '--out', out], {
      env: { UMLIMATOR_OFFLINE: '1' },
    });
    assert.notEqual(r2.status, 0);
    assert.match(r2.stderr, /offline/i);
  });
});

describe('Modular Offline file:// Render + Skins, Grid & Brand Injection', () => {
  it('inlines only needed packs by default and supports --skin, --grid, --brand, and --all-packs', () => {
    const mapModel = path.join(TMP, 'map-only.json');
    fs.writeFileSync(mapModel, JSON.stringify({
      schemaVersion: 3,
      title: 'Offline Map Only',
      root: 'main',
      nodes: [
        { id: 'gw', kind: 'service', label: 'Gateway' },
        { id: 'db', kind: 'store', label: 'Postgres' },
      ],
      edges: [{ id: 'e1', from: 'gw', to: 'db', label: 'SQL' }],
      views: [{ id: 'main', title: 'Main', diagram: 'map', nodeIds: ['gw', 'db'], edges: ['e1'] }],
    }));

    const brandOut = path.join(TMP, 'render-brand.json');
    const tokens = path.join(TMP, 'render-tokens.css');
    fs.writeFileSync(tokens, `:root { --accent: #7c3aed; --bg: #fdfcff; --text: #1f1235; }`);
    runCli(['brand', 'init', tokens, '--offline', '--out', brandOut]);

    const htmlMin = path.join(TMP, 'map-min.html');
    const htmlAll = path.join(TMP, 'map-all.html');
    runCli(['render', mapModel, '--skin', 'blueprint-cad', '--grid', '4', '--brand', brandOut, '--out', htmlMin]);
    runCli(['render', mapModel, '--all-packs', '--out', htmlAll]);

    const sMin = fs.readFileSync(htmlMin, 'utf8');
    const sAll = fs.readFileSync(htmlAll, 'utf8');
    assert.ok(sMin.length < sAll.length, `expected selective inlining (${sMin.length}) < --all-packs (${sAll.length})`);
    assert.ok(sMin.includes('data-skin="blueprint-cad"'), 'HTML root carries data-skin attribute');
    assert.ok(sMin.includes('--um-accent:'), 'HTML injects brand CSS vars');
    assert.ok(sMin.includes('export function render('), 'preserves module render export for offline page/CLI check');
    assert.ok(!/from\s+['"]\.\.?\/[^'"]+['"]/.test(sMin), 'no relative ESM imports remain in standalone HTML');

    // Also run `umlimator.py check` on the rendered HTML
    const chk = JSON.parse(runCli(['check', htmlMin]));
    assert.deepEqual(chk.errors, []);
  });
});

describe('Architecture Diagnosis CLI (`diagnose`)', () => {
  it('outputs Well-Architected score JSON and Markdown reports', () => {
    const model = path.join(ROOT, 'tests/fixtures/enterprise-platform-k8s-threat.json');
    const outJson = JSON.parse(runCli(['diagnose', model, '--format', 'json']));
    assert.equal(typeof outJson.score, 'number');
    assert.ok(outJson.pillars && typeof outJson.pillars.reliability === 'number');
    assert.ok(Array.isArray(outJson.findings));

    const outMd = runCli(['diagnose', model, '--format', 'markdown']);
    assert.match(outMd, /Architecture Diagnosis/);
    assert.match(outMd, /Well-Architected Score/);

    const bad = runCliStatus(['diagnose', model, '--view', 'does-not-exist']);
    assert.notEqual(bad.status, 0);
  });
});

describe('Incremental IaC / API / Schema Sync CLI (`sync`)', () => {
  it('extracts Terraform, OpenAPI, GraphQL, Protobuf, SQL, and Helm/Kustomize while preserving manual pins', () => {
    const tfDir = path.join(TMP, 'tf');
    fs.mkdirSync(tfDir, { recursive: true });
    fs.writeFileSync(path.join(tfDir, 'main.tf'), `
resource "aws_vpc" "main" { cidr_block = "10.0.0.0/16" }
resource "aws_ecs_service" "api" { name = "api" }
resource "aws_db_instance" "pg" { engine = "postgres" }
`);
    const modelPath = path.join(TMP, 'synced-tf.json');
    runCli(['sync', tfDir, '--source-type', 'terraform', '--out', modelPath]);
    const m1 = JSON.parse(fs.readFileSync(modelPath, 'utf8'));
    assert.ok(m1.nodes.length >= 2, 'terraform sync created nodes');

    // Add manual pin & story, then re-sync and verify preservation
    const pinTarget = m1.nodes[0].id;
    m1.views[0].nodeOverrides = { [pinTarget]: { pin: { x: 420, y: 180 } } };
    m1.views[0].story = [{ focus: [pinTarget], caption: 'Manual architectural note' }];
    fs.writeFileSync(modelPath, JSON.stringify(m1, null, 2));

    const modelPathV2 = path.join(TMP, 'synced-tf-v2.json');
    runCli(['sync', tfDir, '--model', modelPath, '--out', modelPathV2]);
    const m2 = JSON.parse(fs.readFileSync(modelPathV2, 'utf8'));
    assert.deepEqual(m2.views[0].nodeOverrides[pinTarget], { pin: { x: 420, y: 180 } });
    assert.equal(m2.views[0].story[0].caption, 'Manual architectural note');

    // OpenAPI auto-detection
    const oapiPath = path.join(TMP, 'openapi.json');
    fs.writeFileSync(oapiPath, JSON.stringify({
      openapi: '3.1.0',
      info: { title: 'Orders API', version: '1.0.0' },
      paths: {
        '/orders': { get: { tags: ['orders'], summary: 'List orders' }, post: { tags: ['orders'], summary: 'Create order' } },
      },
    }));
    const oapiOut = path.join(TMP, 'oapi-model.json');
    runCli(['sync', oapiPath, '--out', oapiOut]);
    const oapiModel = JSON.parse(fs.readFileSync(oapiOut, 'utf8'));
    assert.ok(oapiModel.nodes.length >= 1);

    // SQL auto-detection
    const sqlPath = path.join(TMP, 'schema.sql');
    fs.writeFileSync(sqlPath, `
CREATE TABLE accounts (id INT PRIMARY KEY, email VARCHAR(255));
CREATE TABLE invoices (id INT PRIMARY KEY, account_id INT REFERENCES accounts(id));
`);
    const sqlOut = path.join(TMP, 'sql-model.json');
    runCli(['sync', sqlPath, '--out', sqlOut]);
    const sqlModel = JSON.parse(fs.readFileSync(sqlOut, 'utf8'));
    assert.ok(sqlModel.nodes.some((n) => /accounts/i.test(n.label || n.id)));

    // AsyncAPI, GraphQL, Protobuf, Helm, Kustomize
    const asyncPath = path.join(TMP, 'events.yaml');
    fs.writeFileSync(asyncPath, `asyncapi: '2.6.0'\ninfo:\n  title: Billing Events\n  version: '1.0.0'\nchannels:\n  orders.paid:\n    publish:\n      message:\n        name: OrderPaid\n`);
    const asyncOut = path.join(TMP, 'async-model.json');
    runCli(['sync', asyncPath, '--out', asyncOut]);
    assert.ok(JSON.parse(fs.readFileSync(asyncOut, 'utf8')).nodes.length >= 1);

    const gqlPath = path.join(TMP, 'schema.graphql');
    fs.writeFileSync(gqlPath, `type User { id: ID! email: String! }\ntype Order { id: ID! buyer: User! }\n`);
    const gqlOut = path.join(TMP, 'gql-model.json');
    runCli(['sync', gqlPath, '--out', gqlOut]);
    assert.ok(JSON.parse(fs.readFileSync(gqlOut, 'utf8')).nodes.some((n) => /User/.test(n.label || n.id)));

    const protoPath = path.join(TMP, 'service.proto');
    fs.writeFileSync(protoPath, `syntax = "proto3";\nservice Ledger { rpc Post (Entry) returns (Ack); }\nmessage Entry { string id = 1; }\nmessage Ack { bool ok = 1; }\n`);
    const protoOut = path.join(TMP, 'proto-model.json');
    runCli(['sync', protoPath, '--out', protoOut]);
    assert.ok(JSON.parse(fs.readFileSync(protoOut, 'utf8')).nodes.some((n) => /Ledger|Entry/.test(n.label || n.id)));

    const helmDir = path.join(TMP, 'helm-chart');
    fs.mkdirSync(path.join(helmDir, 'templates'), { recursive: true });
    fs.writeFileSync(path.join(helmDir, 'Chart.yaml'), `apiVersion: v2\nname: checkout\nversion: 0.1.0\n`);
    fs.writeFileSync(path.join(helmDir, 'templates', 'deploy.yaml'), `apiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: checkout-api\n`);
    const helmOut = path.join(TMP, 'helm-model.json');
    runCli(['sync', helmDir, '--out', helmOut]);
    assert.ok(JSON.parse(fs.readFileSync(helmOut, 'utf8')).nodes.some((n) => /checkout/.test(n.label || n.id)));

    const kustDir = path.join(TMP, 'kust');
    fs.mkdirSync(kustDir, { recursive: true });
    fs.writeFileSync(path.join(kustDir, 'kustomization.yaml'), `resources:\n  - svc.yaml\n`);
    fs.writeFileSync(path.join(kustDir, 'svc.yaml'), `apiVersion: v1\nkind: Service\nmetadata:\n  name: gateway-svc\n`);
    const kustOut = path.join(TMP, 'kust-model.json');
    runCli(['sync', kustDir, '--out', kustOut]);
    assert.ok(JSON.parse(fs.readFileSync(kustOut, 'utf8')).nodes.some((n) => /gateway/.test(n.label || n.id)));
  });
});

describe('Bidirectional I/O CLI (`import` / `export` Mermaid, Draw.io, Excalidraw, PlantUML, ArchiMate, XMI, SQL)', () => {
  it('exports Mermaid diagrams and round-trips Draw.io, Excalidraw, PlantUML, ArchiMate, XMI, and 6 SQL dialects', () => {
    const erModel = path.join(TMP, 'er.json');
    fs.writeFileSync(erModel, JSON.stringify({
      schemaVersion: 3,
      title: 'Billing Schema',
      root: 'er-view',
      nodes: [
        { id: 't-cust', type: 'er.Entity', label: 'customers', attributes: ['+id: bigint [PK]', 'email: varchar(255)'] },
        { id: 't-inv', type: 'er.Entity', label: 'invoices', attributes: ['+id: bigint [PK]', 'customer_id: bigint [FK]', 'total_cents: int'] },
      ],
      edges: [{ id: 'e1', type: 'er.Relationship', from: 't-cust', to: 't-inv', cardinality: '1..*' }],
      views: [{ id: 'er-view', title: 'Billing ER', diagram: 'er', nodeIds: ['t-cust', 't-inv'], edges: ['e1'] }],
    }));

    const mmdOut = path.join(TMP, 'er.mmd');
    runCli(['export', erModel, '--format', 'mermaid', '--out', mmdOut]);
    assert.match(fs.readFileSync(mmdOut, 'utf8'), /erDiagram/);

    for (const dialect of ['postgres', 'mysql', 'sqlserver', 'oracle', 'snowflake', 'bigquery']) {
      const sqlOut = path.join(TMP, `ddl-${dialect}.sql`);
      runCli(['export', erModel, '--format', 'sql', '--dialect', dialect, '--out', sqlOut]);
      const sql = fs.readFileSync(sqlOut, 'utf8');
      assert.match(sql, /CREATE TABLE/i, `expected CREATE TABLE for ${dialect}`);
    }

    const eaModel = path.join(ROOT, 'tests/fixtures/enterprise-ea-landscape.json');
    for (const [expFmt, impFmt, ext] of [
      ['drawio', 'drawio', 'drawio'],
      ['excalidraw', 'excalidraw', 'excalidraw'],
      ['plantuml', 'plantuml-uml', 'puml'],
      ['archimate', 'archimate', 'archimate'],
      ['xmi', 'xmi', 'xmi'],
    ]) {
      const exported = path.join(TMP, `round.${ext}`);
      const reimported = path.join(TMP, `re-${expFmt}.json`);
      runCli(['export', eaModel, '--format', expFmt, '--out', exported]);
      assert.ok(fs.statSync(exported).size > 20, `${expFmt} export non-empty`);
      runCli(['import', exported, '--format', impFmt, '--out', reimported]);
      const imported = JSON.parse(fs.readFileSync(reimported, 'utf8'));
      assert.ok(Array.isArray(imported.nodes) && imported.nodes.length >= 2, `${impFmt} import recovered nodes`);
    }
  });
});

describe('Media Export (`record`: PPTX, OG Card, MP4/WebM Graceful Fallback)', () => {
  it('produces valid 16:9 PPTX with describe() speaker notes, 1200x630 OG PNG, and graceful MP4 fallback without ffmpeg', () => {
    const eaModel = path.join(ROOT, 'tests/fixtures/enterprise-ea-landscape.json');
    const htmlPage = path.join(TMP, 'record-page.html');
    runCli(['render', eaModel, '--out', htmlPage]);

    // 1. OG 1200x630 social card
    const ogOut = path.join(TMP, 'og.png');
    runCli(['record', htmlPage, '--format', 'og', '--out', ogOut]);
    const dims = pngDimensions(fs.readFileSync(ogOut));
    assert.deepEqual(dims, { width: 1200, height: 630 });

    // 2. Pure-Python 16:9 OOXML PPTX
    const pptxOut = path.join(TMP, 'deck.pptx');
    runCli(['record', htmlPage, '--format', 'pptx', '--out', pptxOut]);
    const pptxInspect = execFileSync(PY, [
      '-c',
      `import zipfile, json
with zipfile.ZipFile(${JSON.stringify(pptxOut)}) as z:
    names = z.namelist()
    pres = z.read('ppt/presentation.xml').decode()
    notes = [z.read(n).decode() for n in names if n.startswith('ppt/notesSlides/notesSlide') and n.endswith('.xml')]
    print(json.dumps({'names': names, 'pres': pres, 'notesCount': len(notes), 'note0': notes[0] if notes else ''}))`,
    ], { encoding: 'utf8' });
    const pptxInfo = JSON.parse(pptxInspect);
    assert.ok(pptxInfo.names.includes('[Content_Types].xml'));
    assert.ok(pptxInfo.pres.includes('12192000') && pptxInfo.pres.includes('6858000'), '16:9 slide dimensions');
    assert.ok(pptxInfo.notesCount >= 1, 'speaker notes generated');
    assert.ok(pptxInfo.note0.length > 50, 'speaker notes populated from describe()');

    // 3. MP4 with UMLIMATOR_NO_FFMPEG=1 and --fallback-bundle -> fallback (exits 0, writes APNG + ZIP bundle beside --out)
    const modelWithStory = path.join(TMP, 'story-model.json');
    const m = JSON.parse(fs.readFileSync(eaModel, 'utf8'));
    m.stories = [{
      id: 'walkthrough',
      title: 'Landscape Tour',
      steps: [
        { view: 'archimate-overview', focus: ['cap-orders'], caption: 'Order capability' },
        { view: 'archimate-overview', focus: ['app-orders'], caption: 'Orders service' },
      ],
    }];
    fs.writeFileSync(modelWithStory, JSON.stringify(m));
    const storyHtml = path.join(TMP, 'story-page.html');
    runCli(['render', modelWithStory, '--out', storyHtml]);

    const mp4Out = path.join(TMP, 'tour.mp4');
    const recRes = JSON.parse(runCli(['record', storyHtml, '--story', 'walkthrough', '--format', 'mp4', '--out', mp4Out, '--fallback-bundle'], {
      env: { UMLIMATOR_NO_FFMPEG: '1' },
    }));
    assert.equal(recRes.fallback, 'apng+frames');
    assert.ok(fs.existsSync(recRes.fallbackOut), 'APNG fallback PNG written');
    assert.ok(recRes.out.endsWith('.zip') && fs.existsSync(recRes.out), 'frame bundle ZIP written with a .zip name');
    assert.ok(!fs.existsSync(mp4Out), 'nothing written under the .mp4 name');
    const realMp4 = path.join(TMP, 'tour-real.mp4');
    const realRes = JSON.parse(runCli(['record', storyHtml, '--story', 'walkthrough', '--format', 'mp4', '--out', realMp4, '--fallback-bundle']));
    assert.ok(fs.existsSync(realRes.out) && fs.statSync(realRes.out).size > 1000, 'MP4 or fallback output written cleanly');
    assert.ok(realRes.encoder || realRes.fallback);
  });
});

describe('MCP Stdio Compatibility & Streamable HTTP/SSE Server', () => {
  it('keeps default stdio tools/list at exactly 27 core tools and exposes 31 enterprise tools when opted in', () => {
    const srcModel = path.join(ROOT, 'tests/fixtures/enterprise-ea-landscape.json');
    const model = path.join(TMP, 'mcp-stdio-ea.json');
    fs.copyFileSync(srcModel, model);
    const reqs = [
      JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 't', version: '1' } } }),
      JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }),
    ].join('\n') + '\n';

    const defaultOut = execFileSync(PY, [CLI, 'mcp', model], { cwd: ROOT, input: reqs, encoding: 'utf8' });
    const defaultList = defaultOut.trim().split('\n').map((l) => JSON.parse(l)).find((m) => m.id === 2);
    const defaultNames = defaultList.result.tools.map((t) => t.name);
    assert.equal(defaultNames.length, 27, `default stdio must expose 27 core tools, got ${defaultNames.length}`);
    for (const ent of ['diagnose', 'blast_radius', 'split_view', 'export_diagram']) {
      assert.ok(!defaultNames.includes(ent), `default stdio must NOT expose ${ent}`);
    }

    const entOut = execFileSync(PY, [CLI, 'mcp', model, '--enterprise-tools'], { cwd: ROOT, input: reqs, encoding: 'utf8' });
    const entList = entOut.trim().split('\n').map((l) => JSON.parse(l)).find((m) => m.id === 2);
    const entNames = entList.result.tools.map((t) => t.name);
    assert.equal(entNames.length, 31, `enterprise stdio must expose 31 tools, got ${entNames.length}`);
    for (const ent of ['diagnose', 'blast_radius', 'split_view', 'export_diagram']) {
      assert.ok(entNames.includes(ent), `enterprise mode must expose ${ent}`);
    }
  });

  it('serves Streamable HTTP/SSE on localhost with Mcp-Session-Id, strict Host/Origin guard, and enterprise tools', async () => {
    const srcModel = path.join(ROOT, 'tests/fixtures/enterprise-ea-landscape.json');
    const model = path.join(TMP, 'mcp-http-ea.json');
    fs.copyFileSync(srcModel, model);
    const child = spawn(PY, [CLI, 'mcp', model, '--transport', 'http', '--host', '127.0.0.1', '--mcp-port', '0'], {
      cwd: ROOT,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    try {
      const endpoint = await new Promise((resolve, reject) => {
        let buf = '';
        const timer = setTimeout(() => reject(new Error(`HTTP MCP failed to start; stderr=${buf}`)), 10000);
        child.stderr.on('data', (chunk) => {
          buf += chunk.toString();
          const m = buf.match(/endpoint (http:\/\/127\.0\.0\.1:\d+\/mcp)/);
          if (m) {
            clearTimeout(timer);
            resolve(m[1]);
          }
        });
        child.on('exit', (code) => {
          clearTimeout(timer);
          reject(new Error(`HTTP MCP exited early with ${code}: ${buf}`));
        });
      });

      const u = new URL(endpoint);

      // 1. Initialize -> Mcp-Session-Id
      const initRes = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'test', version: '1' } } }),
      });
      assert.equal(initRes.status, 200);
      const sid = initRes.headers.get('mcp-session-id');
      assert.ok(sid && sid.length > 8, 'Mcp-Session-Id issued');

      // 2. Enterprise tools/list + tools/call
      const listRes = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Mcp-Session-Id': sid },
        body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }),
      });
      const listJson = await listRes.json();
      assert.equal(listJson.result.tools.length, 31);

      for (const [id, name, args] of [
        [3, 'diagnose', { view: 'archimate-overview' }],
        [4, 'blast_radius', { card: 'app-orders', view: 'archimate-overview' }],
        [5, 'split_view', { view: 'archimate-overview', max_nodes: 3 }],
        [6, 'export_diagram', { format: 'archimate' }],
      ]) {
        const callRes = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Mcp-Session-Id': sid },
          body: JSON.stringify({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } }),
        });
        assert.equal(callRes.status, 200);
        const callJson = await callRes.json();
        assert.ok(!callJson.result.isError, `${name} should succeed cleanly: ${JSON.stringify(callJson)}`);
      }

      // 3. GET /mcp SSE stream
      const ac = new AbortController();
      const sseRes = await fetch(endpoint, {
        method: 'GET',
        headers: { Accept: 'text/event-stream', 'Mcp-Session-Id': sid },
        signal: ac.signal,
      });
      assert.equal(sseRes.status, 200);
      assert.match(sseRes.headers.get('content-type') || '', /text\/event-stream/);
      ac.abort();

      // 4. Non-localhost Origin and Host rejected with 403
      const badOriginRes = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example', 'Mcp-Session-Id': sid },
        body: JSON.stringify({ jsonrpc: '2.0', id: 7, method: 'ping' }),
      });
      assert.equal(badOriginRes.status, 403);

      const badHostStatus = await new Promise((resolve, reject) => {
        const req = http.request({
          hostname: '127.0.0.1',
          port: Number(u.port),
          path: '/mcp',
          method: 'POST',
          headers: { Host: 'evil.example:9999', 'Content-Type': 'application/json', 'Content-Length': 2 },
        }, (res) => {
          res.resume();
          resolve(res.statusCode);
        });
        req.on('error', reject);
        req.write('{}');
        req.end();
      });
      assert.equal(badHostStatus, 403);

      // 5. DELETE /mcp terminates session -> subsequent call returns 404
      const delRes = await fetch(endpoint, { method: 'DELETE', headers: { 'Mcp-Session-Id': sid } });
      assert.equal(delRes.status, 204);
      const afterDel = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Mcp-Session-Id': sid },
        body: JSON.stringify({ jsonrpc: '2.0', id: 8, method: 'ping' }),
      });
      assert.equal(afterDel.status, 404);
    } finally {
      child.kill('SIGTERM');
    }
  });
});

describe('Enterprise Skill Pack Self-Check (`verify_model.py` & frontmatter)', () => {
  it('validates all 3 example models strictly and rejects broken models', () => {
    const script = path.join(ROOT, 'plugins/umlimator/skills/enterprise-diagramming/scripts/verify_model.py');
    for (const ex of ['ea-landscape.json', 'platform-k8s-threat.json', 'data-lakehouse.json']) {
      const p = path.join(ROOT, 'plugins/umlimator/skills/enterprise-diagramming/examples', ex);
      const out = execFileSync(PY, [script, p, '--strict'], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, UMLIMATOR_HOME: ROOT } });
      assert.match(out, /^PASS /);
    }

    const broken = path.join(TMP, 'broken.json');
    fs.writeFileSync(broken, JSON.stringify({
      schemaVersion: 3,
      nodes: [{ id: 'a', label: 'A' }],
      edges: [{ id: 'e1', from: 'a', to: 'missing-node' }],
      views: [{ id: 'v1', nodeIds: ['a'] }],
    }));
    let exitCode = 0;
    try {
      execFileSync(PY, [script, broken], { cwd: ROOT, encoding: 'utf8', stdio: 'pipe', env: { ...process.env, UMLIMATOR_HOME: ROOT } });
    } catch (e) {
      exitCode = e.status ?? 1;
    }
    assert.notEqual(exitCode, 0);
  });

  it('looks for Node.js in the absolute entries of PATH only: a file named node in the working folder is not started', { skip: process.platform === 'win32' }, () => {
    const script = path.join(ROOT, 'plugins/umlimator/skills/enterprise-diagramming/scripts/verify_model.py');
    const work = fs.mkdtempSync(path.join(TMP, 'planted-')), marker = path.join(work, 'ran');
    fs.writeFileSync(path.join(work, 'node'), `#!/bin/sh\necho ran > "${marker}"\nexit 0\n`, { mode: 0o755 });
    // the working folder first, as a PATH entry of . and as an empty one; then the PATH this test runs with
    const PATH = ['.', '', process.env.PATH].join(path.delimiter);
    const out = execFileSync(PY, [script, path.join(ROOT, 'plugins/umlimator/skills/enterprise-diagramming/examples', 'ea-landscape.json'), '--strict'],
      { cwd: work, encoding: 'utf8', env: { ...process.env, UMLIMATOR_HOME: ROOT, PATH } });
    assert.match(out, /^PASS .*score=\d+\)/, 'the module\'s own check ran in the Node.js of an absolute entry: ' + out);
    assert.ok(!fs.existsSync(marker), 'the file named node in the working folder was started');
  });
});
