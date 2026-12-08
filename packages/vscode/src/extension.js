import { randomBytes } from 'node:crypto';

let cachedVscode = null;
async function getVscode(override) {
  if (override) return override;
  if (cachedVscode) return cachedVscode;
  try {
    cachedVscode = await import('vscode');
    return cachedVscode;
  } catch {
    return null;
  }
}

export function createNonce() {
  return randomBytes(16).toString('base64');
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeJsonEmbed(value) {
  const raw = typeof value === 'string' ? value : JSON.stringify(value ?? {});
  return raw.replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

export function buildWebviewHtml({
  cspSource = "'self'",
  nonce = createNonce(),
  model = null,
  modelJson = null,
  skin = 'editorial-light',
  grid = 4,
  title = 'Umlimator Diagram',
} = {}) {
  const payload = modelJson ?? JSON.stringify(model ?? { nodes: [], views: [] });
  const csp = [
    "default-src 'none'",
    `img-src ${cspSource} data:`,
    `style-src ${cspSource} 'nonce-${nonce}'`,
    `script-src 'nonce-${nonce}'`,
    `font-src ${cspSource} data:`,
    "connect-src 'none'",
  ].join('; ');

  const safeCspAttr = csp.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

  return `<!DOCTYPE html>
<html lang="en" data-skin="${escapeHtml(skin)}">
<head>
  <meta charset="UTF-8" />
  <meta http-equiv="Content-Security-Policy" content="${safeCspAttr}" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <style nonce="${nonce}">
    :root { --um-bg: #f8fafc; --um-fg: #0f172a; --um-card: #ffffff; --um-border: #cbd5e1; --um-accent: #2563eb; }
    [data-skin="editorial-dark"] { --um-bg: #0f172a; --um-fg: #e2e8f0; --um-card: #1e293b; --um-border: #334155; --um-accent: #38bdf8; }
    [data-skin="terminal-cli"] { --um-bg: #0b0f0c; --um-fg: #b7f7c4; --um-card: #111914; --um-border: #2a4d34; --um-accent: #4ade80; }
    [data-skin="blueprint-cad"] { --um-bg: #0a2463; --um-fg: #e0f2fe; --um-card: #13317a; --um-border: #60a5fa; --um-accent: #93c5fd; }
    html, body { margin: 0; padding: 0; width: 100%; height: 100%; background: var(--um-bg); color: var(--um-fg); font-family: system-ui, -apple-system, sans-serif; overflow: hidden; }
    .toolbar { display: flex; align-items: center; gap: 8px; padding: 8px 12px; border-bottom: 1px solid var(--um-border); background: var(--um-card); font-size: 12px; }
    .toolbar button, .toolbar select { background: transparent; color: var(--um-fg); border: 1px solid var(--um-border); border-radius: 6px; padding: 4px 8px; cursor: pointer; }
    .stage { width: 100%; height: calc(100% - 42px); overflow: auto; display: flex; align-items: center; justify-content: center; }
    svg { max-width: 100%; max-height: 100%; }
    .node { cursor: pointer; }
    .node rect { fill: var(--um-card); stroke: var(--um-border); stroke-width: 1.5; }
    .node:hover rect { stroke: var(--um-accent); stroke-width: 2; }
    .node text { fill: var(--um-fg); font-size: 12px; }
    .edge { stroke: var(--um-border); stroke-width: 1.5; fill: none; }
  </style>
</head>
<body>
  <div class="toolbar">
    <strong id="title">${escapeHtml(title)}</strong>
    <select id="view-select" aria-label="Select view"></select>
    <button id="fit-btn" type="button">Fit</button>
    <button id="diag-btn" type="button">Diagnose</button>
    <button id="src-btn" type="button">Source</button>
  </div>
  <div id="stage" class="stage" data-grid="${escapeHtml(String(grid))}"></div>
  <script nonce="${nonce}">
    const vscode = typeof acquireVsCodeApi === 'function' ? acquireVsCodeApi() : { postMessage() {} };
    let model = ${safeJsonEmbed(payload)};
    let currentViewId = model?.root || model?.views?.[0]?.id || null;

    const SVG_NS = 'http://www.w3.org/2000/svg';

    function renderOfflineSvg(m, vid) {
      const stage = document.getElementById('stage');
      const sel = document.getElementById('view-select');
      const views = Array.isArray(m?.views) ? m.views : [];
      const opts = views.map((v) => {
        const opt = document.createElement('option');
        opt.value = String(v.id ?? '');
        opt.selected = v.id === vid;
        opt.textContent = String(v.title || v.id || '');
        return opt;
      });
      sel.replaceChildren(...opts);

      const v = views.find((x) => x.id === vid) || views[0];
      if (!v) {
        const p = document.createElement('p');
        p.textContent = 'No views in model';
        stage.replaceChildren(p);
        return;
      }
      currentViewId = v.id;
      const byId = Object.create(null);
      for (const n of (Array.isArray(m.nodes) ? m.nodes : [])) {
        if (n && typeof n.id === 'string') byId[n.id] = n;
      }
      const ids = (Array.isArray(v.nodeIds) ? v.nodeIds : []).filter((id) => Object.prototype.hasOwnProperty.call(byId, id));
      const cols = Math.max(1, Math.ceil(Math.sqrt(ids.length)));
      const pos = Object.create(null);
      const w = Math.max(400, cols * 190 + 80);
      const h = Math.max(240, Math.ceil(ids.length / cols) * 100 + 80);

      const svgEl = document.createElementNS(SVG_NS, 'svg');
      svgEl.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
      svgEl.setAttribute('width', String(w));
      svgEl.setAttribute('height', String(h));

      const nodeGroups = ids.map((id, i) => {
        const x = 40 + (i % cols) * 190;
        const y = 40 + Math.floor(i / cols) * 100;
        pos[id] = { x: x + 75, y: y + 28 };

        const g = document.createElementNS(SVG_NS, 'g');
        g.setAttribute('class', 'node');
        g.setAttribute('data-id', id);

        const rect = document.createElementNS(SVG_NS, 'rect');
        rect.setAttribute('x', String(x));
        rect.setAttribute('y', String(y));
        rect.setAttribute('width', '150');
        rect.setAttribute('height', '56');
        rect.setAttribute('rx', '8');

        const text = document.createElementNS(SVG_NS, 'text');
        text.setAttribute('x', String(x + 75));
        text.setAttribute('y', String(y + 32));
        text.setAttribute('text-anchor', 'middle');
        text.textContent = String(byId[id].label || id);

        g.appendChild(rect);
        g.appendChild(text);
        g.addEventListener('click', () => {
          const ref = { type: 'node', id, view: currentViewId };
          vscode.postMessage({ type: 'select', target: ref });
          vscode.postMessage({ type: 'clickToSource', ref });
        });
        return g;
      });

      for (const e of (Array.isArray(m.edges) ? m.edges : [])) {
        if (!e || !pos[e.from] || !pos[e.to]) continue;
        const line = document.createElementNS(SVG_NS, 'line');
        line.setAttribute('class', 'edge');
        line.setAttribute('x1', String(pos[e.from].x));
        line.setAttribute('y1', String(pos[e.from].y));
        line.setAttribute('x2', String(pos[e.to].x));
        line.setAttribute('y2', String(pos[e.to].y));
        svgEl.appendChild(line);
      }

      for (const g of nodeGroups) svgEl.appendChild(g);
      stage.replaceChildren(svgEl);
      vscode.postMessage({ type: 'state', state: { view: currentViewId, nodes: ids.length } });
    }

    document.getElementById('view-select').addEventListener('change', (e) => {
      const from = currentViewId;
      currentViewId = e.target.value;
      renderOfflineSvg(model, currentViewId);
      vscode.postMessage({ type: 'viewchange', view: currentViewId, from });
    });
    document.getElementById('fit-btn').addEventListener('click', () => renderOfflineSvg(model, currentViewId));
    document.getElementById('diag-btn').addEventListener('click', () => vscode.postMessage({ type: 'runDiagnosis', view: currentViewId }));
    document.getElementById('src-btn').addEventListener('click', () => vscode.postMessage({ type: 'openSource', view: currentViewId }));

    window.addEventListener('message', (event) => {
      const msg = event.data;
      if (!msg) return;
      if (msg.type === 'modelUpdate') {
        model = msg.model || model;
        renderOfflineSvg(model, currentViewId);
      } else if (msg.type === 'setSkin' && msg.skin) {
        document.documentElement.setAttribute('data-skin', msg.skin);
      }
    });

    renderOfflineSvg(model, currentViewId);
  </script>
</body>
</html>`;
}

function lineColumnAt(text, offset) {
  const safeOffset = Math.max(0, Math.min(text.length, offset));
  const before = text.slice(0, safeOffset);
  const lines = before.split('\n');
  return {
    line: lines.length - 1,
    character: lines[lines.length - 1].length,
  };
}

export function resolveSourceLocation(text, ref) {
  if (typeof text !== 'string' || !ref) return { line: 0, character: 0 };
  const targetId = ref.type === 'edge' && Array.isArray(ref.ids)
    ? ref.ids[0]
    : ref.id ?? ref.node ?? ref.container ?? ref.view;
  if (!targetId) return { line: 0, character: 0 };

  const escaped = String(targetId).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const idMatch = new RegExp(`"id"\\s*:\\s*"${escaped}"`).exec(text);
  if (idMatch) return lineColumnAt(text, idMatch.index);

  const strMatch = new RegExp(`"${escaped}"`).exec(text);
  if (strMatch) return lineColumnAt(text, strMatch.index);

  return { line: 0, character: 0 };
}

export function collectDiagnostics(text, parsedModel = null) {
  const issues = [];
  let model = parsedModel;
  if (!model && typeof text === 'string') {
    try {
      model = JSON.parse(text);
    } catch (err) {
      issues.push({
        severity: 'error',
        code: 'umlimator-json-syntax',
        message: `Invalid JSON: ${err.message}`,
        line: 0,
        character: 0,
      });
      return issues;
    }
  }
  if (!model || typeof model !== 'object' || Array.isArray(model)) {
    issues.push({
      severity: 'error',
      code: 'umlimator-root-object',
      message: 'Umlimator model must be a JSON object.',
      line: 0,
      character: 0,
    });
    return issues;
  }
  if (typeof model.schemaVersion === 'number' && model.schemaVersion > 3) {
    const loc = resolveSourceLocation(text || '', { id: String(model.schemaVersion) });
    issues.push({
      severity: 'error',
      code: 'umlimator-schema-version',
      message: `Unsupported schemaVersion ${model.schemaVersion} (max supported: 3).`,
      ...loc,
    });
  }

  const nodeIds = new Set();
  for (const n of Array.isArray(model.nodes) ? model.nodes : []) {
    if (!n || typeof n.id !== 'string') continue;
    if (nodeIds.has(n.id)) {
      const loc = resolveSourceLocation(text || '', { type: 'node', id: n.id });
      issues.push({
        severity: 'error',
        code: 'umlimator-duplicate-node',
        message: `Duplicate node id "${n.id}".`,
        ...loc,
      });
    }
    nodeIds.add(n.id);
  }

  for (const e of Array.isArray(model.edges) ? model.edges : []) {
    if (!e) continue;
    if (e.from && !nodeIds.has(e.from)) {
      const loc = resolveSourceLocation(text || '', { id: e.from });
      issues.push({
        severity: 'warning',
        code: 'umlimator-dangling-edge-from',
        message: `Edge references unknown source "${e.from}".`,
        ...loc,
      });
    }
    if (e.to && !nodeIds.has(e.to)) {
      const loc = resolveSourceLocation(text || '', { id: e.to });
      issues.push({
        severity: 'warning',
        code: 'umlimator-dangling-edge-to',
        message: `Edge references unknown target "${e.to}".`,
        ...loc,
      });
    }
  }

  for (const v of Array.isArray(model.views) ? model.views : []) {
    if (!v) continue;
    for (const nid of Array.isArray(v.nodeIds) ? v.nodeIds : []) {
      if (!nodeIds.has(nid)) {
        const loc = resolveSourceLocation(text || '', { id: nid });
        issues.push({
          severity: 'warning',
          code: 'umlimator-dangling-view-node',
          message: `View "${v.id}" references unknown node "${nid}".`,
          ...loc,
        });
      }
    }
  }

  return issues;
}

export class McpBridgeClient {
  constructor({ transport = 'stdio', port = 8765 } = {}) {
    this.transport = transport;
    this.port = port;
    this.nextId = 1;
  }

  buildRequest(method, params = {}) {
    return {
      jsonrpc: '2.0',
      id: this.nextId++,
      method,
      params,
    };
  }

  buildInitializeRequest() {
    return this.buildRequest('initialize', {
      protocolVersion: '2025-11-25',
      clientInfo: { name: 'umlimator-vscode', version: '2026.12.1' },
      capabilities: {},
    });
  }

  buildToolCall(name, args = {}) {
    return this.buildRequest('tools/call', { name, arguments: args });
  }

  parseResponse(raw) {
    const msg = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (msg.error) {
      const err = new Error(msg.error.message || 'MCP error');
      err.code = msg.error.code;
      throw err;
    }
    return msg.result ?? null;
  }
}

export class UmlimatorEditorProvider {
  static viewType = 'umlimator.diagramEditor';

  constructor(vscodeApi, { diagnosticCollection = null, mcpBridge = null } = {}) {
    this.vscode = vscodeApi;
    this.diagnostics = diagnosticCollection;
    this.mcp = mcpBridge || new McpBridgeClient();
  }

  syncDiagnostics(document) {
    if (!this.diagnostics || !this.vscode) return [];
    const text = document.getText();
    const list = collectDiagnostics(text);
    const sevMap = {
      error: this.vscode.DiagnosticSeverity?.Error ?? 0,
      warning: this.vscode.DiagnosticSeverity?.Warning ?? 1,
      info: this.vscode.DiagnosticSeverity?.Information ?? 2,
    };
    const diags = list.map((d) => {
      const pos = new this.vscode.Position(d.line, d.character);
      const range = new this.vscode.Range(pos, pos);
      const diag = new this.vscode.Diagnostic(range, d.message, sevMap[d.severity] ?? 1);
      diag.code = d.code;
      diag.source = 'umlimator';
      return diag;
    });
    this.diagnostics.set(document.uri, diags);
    return list;
  }

  async resolveCustomTextEditor(document, webviewPanel) {
    const vscode = this.vscode;
    const cfg = vscode?.workspace?.getConfiguration?.('umlimator');
    const skin = cfg?.get?.('skin', 'editorial-light') ?? 'editorial-light';
    const grid = cfg?.get?.('grid', 4) ?? 4;

    webviewPanel.webview.options = { enableScripts: true };
    const text = document.getText();
    let parsed = null;
    try { parsed = JSON.parse(text); } catch {}

    webviewPanel.webview.html = buildWebviewHtml({
      cspSource: webviewPanel.webview.cspSource || "'self'",
      model: parsed,
      skin,
      grid,
      title: parsed?.title || 'Umlimator Diagram',
    });

    this.syncDiagnostics(document);

    const changeSub = vscode?.workspace?.onDidChangeTextDocument?.((e) => {
      if (e.document.uri.toString() === document.uri.toString()) {
        const updatedText = e.document.getText();
        let nextModel = null;
        try { nextModel = JSON.parse(updatedText); } catch {}
        this.syncDiagnostics(e.document);
        if (nextModel) {
          webviewPanel.webview.postMessage({ type: 'modelUpdate', model: nextModel });
        }
      }
    });

    const msgSub = webviewPanel.webview.onDidReceiveMessage?.(async (msg) => {
      if (!msg) return;
      if (msg.type === 'clickToSource' || msg.type === 'openSource') {
        const loc = resolveSourceLocation(document.getText(), msg.ref || { view: msg.view });
        if (vscode?.window?.showTextDocument) {
          const editor = await vscode.window.showTextDocument(document, { preserveFocus: false });
          if (vscode.Position && vscode.Selection && editor) {
            const pos = new vscode.Position(loc.line, loc.character);
            editor.selection = new vscode.Selection(pos, pos);
            editor.revealRange?.(new vscode.Range(pos, pos));
          }
        }
      } else if (msg.type === 'runDiagnosis') {
        const list = this.syncDiagnostics(document);
        vscode?.window?.showInformationMessage?.(`Umlimator: ${list.length} diagnostic(s) found.`);
      }
    });

    webviewPanel.onDidDispose?.(() => {
      changeSub?.dispose?.();
      msgSub?.dispose?.();
    });
  }
}

export async function activate(context, vscodeOverride = null) {
  const vscode = await getVscode(vscodeOverride);
  if (!vscode) return null;

  const diagnosticCollection = vscode.languages?.createDiagnosticCollection?.('umlimator') ?? null;
  const cfg = vscode.workspace?.getConfiguration?.('umlimator');
  const mcp = new McpBridgeClient({
    transport: cfg?.get?.('mcp.transport', 'stdio') ?? 'stdio',
    port: cfg?.get?.('mcp.port', 8765) ?? 8765,
  });

  const provider = new UmlimatorEditorProvider(vscode, { diagnosticCollection, mcpBridge: mcp });
  const disposables = [];

  if (diagnosticCollection) disposables.push(diagnosticCollection);
  if (vscode.window?.registerCustomEditorProvider) {
    disposables.push(
      vscode.window.registerCustomEditorProvider(UmlimatorEditorProvider.viewType, provider, {
        webviewOptions: { retainContextWhenHidden: true },
      }),
    );
  }

  const register = vscode.commands?.registerCommand;
  if (register) {
    disposables.push(
      register('umlimator.openPreview', async () => {
        const doc = vscode.window?.activeTextEditor?.document;
        if (doc) {
          await vscode.commands.executeCommand('vscode.openWith', doc.uri, UmlimatorEditorProvider.viewType);
        }
      }),
      register('umlimator.openSource', async () => {
        const doc = vscode.window?.activeTextEditor?.document;
        if (doc) await vscode.window?.showTextDocument?.(doc);
      }),
      register('umlimator.runDiagnosis', () => {
        const doc = vscode.window?.activeTextEditor?.document;
        if (!doc) return [];
        return provider.syncDiagnostics(doc);
      }),
      register('umlimator.startMcpBridge', () => mcp.buildInitializeRequest()),
    );
  }

  context?.subscriptions?.push?.(...disposables);
  return { provider, mcp, diagnosticCollection };
}

export function deactivate() {}
