import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  activate,
  buildWebviewHtml,
  collectDiagnostics,
  resolveSourceLocation,
  McpBridgeClient,
  UmlimatorEditorProvider,
} from '../src/extension.js';

const here = dirname(fileURLToPath(import.meta.url));

test('packages/vscode manifest declares customEditors, commands, and languages', () => {
  const pkg = JSON.parse(readFileSync(join(here, '..', 'package.json'), 'utf8'));
  assert.equal(pkg.contributes.customEditors[0].viewType, 'umlimator.diagramEditor');
  assert.ok(pkg.contributes.languages.some((l) => l.id === 'umlimator'));
  const cmds = pkg.contributes.commands.map((c) => c.command);
  assert.ok(cmds.includes('umlimator.openPreview'));
  assert.ok(cmds.includes('umlimator.runDiagnosis'));
  // contributed but never implemented, so removed rather than shown as dead commands
  assert.ok(!cmds.includes('umlimator.exportSvg'));
  assert.ok(!cmds.includes('umlimator.startMcpBridge'));
  // the extension is an ES module: VS Code loads ESM extensions from 1.100
  assert.equal(pkg.type, 'module');
  assert.equal(pkg.engines.vscode, '^1.100.0');
});

test('buildWebviewHtml enforces offline strict CSP and escapes embedded JSON', () => {
  const html = buildWebviewHtml({
    cspSource: 'vscode-webview://test',
    nonce: 'nonce123',
    model: { nodes: [{ id: 'a', label: '</script><script>alert(1)</script>' }], views: [{ id: 'v1', nodeIds: ['a'] }] },
    skin: 'editorial-dark',
  });
  assert.match(html, /Content-Security-Policy/);
  assert.match(html, /default-src 'none'/);
  assert.match(html, /connect-src 'none'/);
  assert.match(html, /script-src 'nonce-nonce123'/);
  assert.match(html, /data-skin="editorial-dark"/);
  assert.equal(html.includes('</script><script>alert(1)'), false);
  assert.equal(html.includes('.innerHTML'), false);
});

test('JetBrains UmlimatorToolWindowFactory uses nonce CSP and DOM APIs without unsafe-inline or innerHTML', () => {
  const kt = readFileSync(join(here, '..', '..', 'jetbrains', 'src', 'main', 'kotlin', 'com', 'umlimator', 'UmlimatorToolWindowFactory.kt'), 'utf8');
  assert.equal(kt.includes("'unsafe-inline'"), false);
  assert.equal(kt.includes('innerHTML'), false);
  assert.match(kt, /SecureRandom/);
  assert.match(kt, /script-src 'nonce-\$nonce'/);
  assert.match(kt, /createElementNS/);
  assert.match(kt, /textContent\s*=/);
});

test('resolveSourceLocation and collectDiagnostics locate JSON lines and model errors', () => {
  const jsonText = JSON.stringify({
    schemaVersion: 2,
    nodes: [
      { id: 'api', label: 'API' },
      { id: 'api', label: 'Duplicate' },
    ],
    edges: [{ from: 'api', to: 'missing_db' }],
    views: [{ id: 'sys', nodeIds: ['api', 'ghost'] }],
  }, null, 2);

  const loc = resolveSourceLocation(jsonText, { type: 'node', id: 'api' });
  assert.ok(loc.line > 0);
  const diags = collectDiagnostics(jsonText);
  const codes = diags.map((d) => d.code);
  assert.ok(codes.includes('umlimator-duplicate-node'));
  assert.ok(codes.includes('umlimator-dangling-edge-to'));
  assert.ok(codes.includes('umlimator-dangling-view-node'));
});

test('UmlimatorEditorProvider, activate, and McpBridgeClient work with mocked VS Code API', async () => {
  const registered = { editors: [], commands: {}, diags: null };
  let receivedMsgHandler = null;
  let shownRange = null;

  class MockPos { constructor(l, c) { this.line = l; this.character = c; } }
  class MockRange { constructor(a, b) { this.start = a; this.end = b; } }
  class MockSel { constructor(a, b) { this.anchor = a; this.active = b; } }
  class MockDiag { constructor(r, m, s) { this.range = r; this.message = m; this.severity = s; } }

  const mockVscode = {
    Position: MockPos,
    Range: MockRange,
    Selection: MockSel,
    Diagnostic: MockDiag,
    DiagnosticSeverity: { Error: 0, Warning: 1, Information: 2 },
    languages: {
      createDiagnosticCollection: () => ({
        set(uri, items) { registered.diags = { uri, items }; },
        dispose() {},
      }),
    },
    workspace: {
      getConfiguration: () => ({ get: (_, def) => def }),
      onDidChangeTextDocument: () => ({ dispose() {} }),
    },
    window: {
      registerCustomEditorProvider: (id, p) => { registered.editors.push({ id, p }); return { dispose() {} }; },
      showTextDocument: async () => ({
        revealRange: (r) => { shownRange = r; },
      }),
      showInformationMessage: () => {},
    },
    commands: {
      registerCommand: (id, fn) => { registered.commands[id] = fn; return { dispose() {} }; },
      executeCommand: async () => {},
    },
  };

  const context = { subscriptions: [] };
  const res = await activate(context, mockVscode);
  assert.ok(res.provider instanceof UmlimatorEditorProvider);
  // every command the manifest contributes is registered, and nothing else
  const contributed = JSON.parse(readFileSync(join(here, '..', 'package.json'), 'utf8')).contributes.commands.map((c) => c.command).sort();
  assert.deepEqual(Object.keys(registered.commands).sort(), contributed);
  assert.equal(registered.editors[0].id, 'umlimator.diagramEditor');

  const modelText = JSON.stringify({ nodes: [{ id: 'svc' }], views: [{ id: 'v1', nodeIds: ['svc'] }] }, null, 2);
  const doc = { uri: { toString: () => 'file:///model.umlimator.json' }, getText: () => modelText };
  const panel = {
    webview: {
      options: null,
      html: '',
      cspSource: 'vscode-webview://1',
      postMessage() {},
      onDidReceiveMessage: (fn) => { receivedMsgHandler = fn; return { dispose() {} }; },
    },
    onDidDispose() {},
  };

  await res.provider.resolveCustomTextEditor(doc, panel);
  assert.match(panel.webview.html, /svc/);
  assert.equal(registered.diags.items.length, 0);

  await receivedMsgHandler({ type: 'clickToSource', ref: { type: 'node', id: 'svc' } });
  assert.ok(shownRange && shownRange.start.line > 0);

  const mcp = new McpBridgeClient({ transport: 'http', port: 9000 });
  const req = mcp.buildToolCall('describe_view', { view: 'v1' });
  assert.equal(req.jsonrpc, '2.0');
  assert.equal(req.method, 'tools/call');
  assert.deepEqual(mcp.parseResponse({ jsonrpc: '2.0', id: req.id, result: { ok: true } }), { ok: true });
});
