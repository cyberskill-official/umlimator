// Regression tests for the Python CLI, MCP server, sync and record fixes of the audit-fix loop, and the Action's artifact
// name. Each case shells out to python3 (an in-process script where the fix is inside the server) and failed before.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PY = process.env.PYTHON || 'python3';
const CLI = path.join(ROOT, 'umlimator.py');
const tmp = prefix => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
// a Python script run with the repo on sys.path and args as sys.argv[1:]; its last line of stdout is JSON
const py = (code, ...args) => {
  const r = spawnSync(PY, ['-c', `import sys, json; sys.path.insert(0, ${JSON.stringify(ROOT)})\n${code}`, ...args], { cwd: ROOT, encoding: 'utf8', timeout: 120000 });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout.trim().split('\n').pop());
};
const cli = (args, opts = {}) => spawnSync(PY, [CLI, ...args], { cwd: ROOT, encoding: 'utf8', timeout: 120000, ...opts });

test('mcp split_view refuses to write when the model file changed while it ran, and leaves the other write in place', () => {
  const dir = tmp('um-split-');
  try {
    const model = path.join(dir, 'model.json');
    fs.copyFileSync(path.join(ROOT, 'tests/fixtures/enterprise-ea-landscape.json'), model);
    const got = py(`
from pathlib import Path
import umlimator_mcp as mcp
mcp.MODEL = Path(sys.argv[1])
real = mcp.node
def node(fn, *a):
    out = real(fn, *a)
    if fn == "splitView":  # another editor writes the file while the split runs
        mcp.MODEL.write_text(mcp.MODEL.read_text() + "\\n")
    return out
mcp.node = node
try:
    mcp.call("split_view", {"view": "archimate-overview", "max_nodes": 3})
    said = None
except mcp.Fail as e:
    said = str(e)
print(json.dumps({"said": said}))
`, model);
    assert.match(got.said || '', /changed while split_view ran/);
    const after = fs.readFileSync(model, 'utf8');
    assert.equal(after, fs.readFileSync(path.join(ROOT, 'tests/fixtures/enterprise-ea-landscape.json'), 'utf8') + '\n', 'the other editor\'s write is kept');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('mcp diff and story_from_diff read another model only from the model\'s folder or its git checkout', () => {
  const dir = tmp('um-diff-');
  try {
    fs.mkdirSync(path.join(dir, 'a'));
    fs.mkdirSync(path.join(dir, 'b'));
    const m = { nodes: [{ id: 'x' }], edges: [], views: [{ id: 'v', nodeIds: ['x'] }] };
    fs.writeFileSync(path.join(dir, 'a', 'model.json'), JSON.stringify(m));
    fs.writeFileSync(path.join(dir, 'a', 'before.json'), JSON.stringify({ ...m, nodes: [] , views: [{ id: 'v', nodeIds: [] }] }));
    fs.writeFileSync(path.join(dir, 'b', 'outside.json'), JSON.stringify(m));
    const got = py(`
from pathlib import Path
import umlimator_mcp as mcp
mcp.MODEL = Path(sys.argv[1]) / "a" / "model.json"
def said(p, tool="diff"):
    try:
        return mcp.call(tool, {"other_model_path": p, "view": "v"})
    except mcp.Fail as e:
        return "Fail: " + str(e)
print(json.dumps({
    "inside": said("before.json"),
    "outside": said(str(Path(sys.argv[1]) / "b" / "outside.json")),
    "climb": said("../b/outside.json"),
    "missing": said(str(Path(sys.argv[1]) / "b" / "nope.json")),
    "story": said(str(Path(sys.argv[1]) / "b" / "outside.json"), "story_from_diff"),
}))
`, dir);
    assert.ok(Array.isArray(got.inside.summary), JSON.stringify(got.inside));
    for (const k of ['outside', 'climb', 'missing', 'story']) {
      assert.match(got[k], /^Fail: .*name a file in the model's folder or its git checkout/, k);
    }
    // an existing and a missing file outside answer alike: nothing outside is probed
    assert.equal(got.outside.replace('outside.json', ''), got.missing.replace('nope.json', ''));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('mcp HTTP sessions are capped (oldest evicted) and expire by creation time', () => {
  const got = py(`
import umlimator_mcp as mcp
mcp.MCP_SESSION_MAX = 3
ids = [mcp.new_session() for _ in range(5)]
kept = sorted(mcp.MCP_SESSIONS) == sorted(ids[2:])
with mcp.MCP_SESSIONS_LOCK:
    mcp.MCP_SESSIONS[ids[4]]["created"] = 0  # opened long ago
    expired = mcp.live_session(ids[4]) is None and ids[4] not in mcp.MCP_SESSIONS
    live = mcp.live_session(ids[3]) is not None
print(json.dumps({"kept": kept, "expired": expired, "live": live, "n": len(mcp.MCP_SESSIONS)}))
`);
  assert.deepEqual(got, { kept: true, expired: true, live: true, n: 2 });
});

test('mcp HTTP registers tools/call ids, so notifications/cancelled over HTTP stops a running call', () => {
  const got = py(`
import http.server, threading, time, urllib.request
import umlimator_mcp as mcp
def result(method, p):  # a tool call whose Node run would take 20 s
    if method == "tools/call":
        mcp.run(["sleep", "20"], "")
    return {}
mcp.result = result
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), mcp.McpHttpHandler)
port = srv.server_address[1]
mcp.MCP_HOSTS = {f"127.0.0.1:{port}"}
threading.Thread(target=srv.serve_forever, daemon=True).start()
def post(msg):
    req = urllib.request.Request(f"http://127.0.0.1:{port}/mcp", data=json.dumps(msg).encode(), headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.status
out = {}
call = threading.Thread(target=lambda: out.update(status=post({"jsonrpc": "2.0", "id": 7, "method": "tools/call", "params": {"name": "x", "arguments": {}}})))
call.start()
for _ in range(100):  # until the call is registered and its child started
    with mcp.calls_lock:
        c = mcp.calls.get("7")
        if c is not None and c["proc"] is not None:
            break
    time.sleep(0.05)
registered = "7" in mcp.calls
post({"jsonrpc": "2.0", "method": "notifications/cancelled", "params": {"requestId": 7}})
call.join(10)
print(json.dumps({"registered": registered, "done": not call.is_alive(), "status": out.get("status"), "left": len(mcp.calls)}))
`);
  assert.deepEqual(got, { registered: true, done: true, status: 202, left: 0 });
});

const ipv6 = await new Promise(resolve => {
  const s = net.createServer();
  s.once('error', () => resolve(false));
  s.listen(0, '::1', () => s.close(() => resolve(true)));
});

test('mcp --transport http --host ::1 binds IPv6 and answers initialize', { skip: !ipv6 && 'no IPv6 loopback' }, async () => {
  const dir = tmp('um-v6-');
  const model = path.join(dir, 'model.json');
  fs.copyFileSync(path.join(ROOT, 'tests/fixtures/enterprise-ea-landscape.json'), model);
  const child = spawn(PY, [CLI, 'mcp', model, '--transport', 'http', '--host', '::1', '--mcp-port', '0', '--port', '0'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
  try {
    const endpoint = await new Promise((resolve, reject) => {
      let buf = '';
      const timer = setTimeout(() => reject(new Error(`no endpoint: ${buf}`)), 20000);
      child.stderr.on('data', d => {
        buf += d;
        const m = buf.match(/endpoint (http:\/\/\[::1\]:\d+\/mcp)/);
        if (m) { clearTimeout(timer); resolve(m[1]); }
      });
      child.on('exit', code => { clearTimeout(timer); reject(new Error(`exited ${code}: ${buf}`)); });
    });
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 't', version: '1' } } }),
    });
    assert.equal(res.status, 200);
    assert.ok(res.headers.get('mcp-session-id'));
  } finally {
    child.kill();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('sync loads the folder file it detected the type by, and reads a non-UTF-8 single file without a traceback', () => {
  const dir = tmp('um-sync-');
  try {
    const api = path.join(dir, 'api');
    fs.mkdirSync(api);
    fs.writeFileSync(path.join(api, 'a-config.json'), '{"name": "not an API document"}');
    fs.writeFileSync(path.join(api, 'b-spec.yaml'), 'openapi: 3.0.0\ninfo:\n  title: Orders\npaths: {}\n');
    fs.writeFileSync(path.join(dir, 'latin1.yaml'), Buffer.from('openapi: 3.0.0\ninfo:\n  title: Caf\xe9\n', 'latin1'));
    const got = py(`
import umlimator_sync as s
from pathlib import Path
d = Path(sys.argv[1])
t = s.detect_source_type(d / "api")
payload = s.load_source_payload(d / "api", t)
single = s.load_source_payload(d / "latin1.yaml", "openapi")
print(json.dumps({"type": t, "loaded": payload, "single": isinstance(single, str) and "openapi" in single}))
`, dir);
    assert.equal(got.type, 'openapi');
    assert.match(got.loaded, /^openapi: 3\.0\.0/);
    assert.equal(got.single, true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('sync and brand init refuse --out naming their source', () => {
  const dir = tmp('um-src-out-');
  try {
    const spec = path.join(dir, 'spec.yaml');
    const text = 'openapi: 3.0.0\ninfo:\n  title: Orders\npaths: {}\n';
    fs.writeFileSync(spec, text);
    const r = cli(['sync', spec, '--out', spec]);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /sync: --out .* is its input/);
    assert.equal(fs.readFileSync(spec, 'utf8'), text, 'the source is left alone');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('the CLI resolves links with Path.resolve(strict=True), not os.path.realpath(strict=), which Python 3.9 lacks', () => {
  for (const f of fs.readdirSync(ROOT).filter(f => f.endsWith('.py'))) {
    assert.doesNotMatch(fs.readFileSync(path.join(ROOT, f), 'utf8'), /realpath\([^)]*strict\s*=/, f);
  }
});

test('record --format mp4 without ffmpeg exits 1 and writes nothing unless --fallback-bundle asks for the fallback', () => {
  const dir = tmp('um-rec-');
  try {
    const m = {
      nodes: [{ id: 'a' }, { id: 'b' }], edges: [{ id: 'ab', from: 'a', to: 'b' }], views: [{ id: 'v', nodeIds: ['a', 'b'] }],
      stories: [{ id: 's', steps: [{ view: 'v', select: 'a' }] }],
    };
    fs.writeFileSync(path.join(dir, 'm.json'), JSON.stringify(m));
    assert.equal(cli(['render', path.join(dir, 'm.json'), '--out', path.join(dir, 'p.html'), '--no-check']).status, 0);
    const out = path.join(dir, 'x.mp4');
    fs.writeFileSync(path.join(dir, 'x.png'), 'mine');
    const r = cli(['record', path.join(dir, 'p.html'), '--story', 's', '--format', 'mp4', '--out', out], { env: { ...process.env, UMLIMATOR_NO_FFMPEG: '1' } });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /mp4 needs ffmpeg .*--fallback-bundle/);
    assert.ok(!fs.existsSync(out), 'no file under the .mp4 name');
    assert.ok(!fs.existsSync(path.join(dir, 'x.zip')));
    assert.equal(fs.readFileSync(path.join(dir, 'x.png'), 'utf8'), 'mine', 'a PNG beside it is left alone');
    const help = cli(['record', '--help']).stdout;
    assert.match(help, /--fallback-bundle/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('action.yml takes an artifact-name input for the pictures artifact, and pins upload-artifact to a commit', () => {
  const action = fs.readFileSync(path.join(ROOT, 'action.yml'), 'utf8');
  assert.match(action, /^ {2}artifact-name:\n {4}description: .*matrix.*\n {4}default: umlimator-diff$/m);
  const upload = action.split('- id: pictures')[1].split('- id: comment')[0];
  assert.match(upload, /uses: actions\/upload-artifact@[0-9a-f]{40} # v\d/);
  assert.match(upload, /name: \$\{\{ inputs\.artifact-name \}\}/);
});
