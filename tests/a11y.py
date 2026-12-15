#!/usr/bin/env python3
"""axe-core over a rendered page and the documentation site's landing page, in headless Chrome: fails on a serious or
critical violation that ALLOWED does not name.

  UMLIMATOR_AXE=/path/to/axe.min.js python3 tests/a11y.py [--docs docs/.vitepress/dist]

axe-core is no dependency of the module: CI installs a pinned version in a scratch folder and names its axe.min.js in
UMLIMATOR_AXE. The rendered page is the integration fixture's standalone page (umlimator.py render), in the light theme,
the dark one and the dark skins; --docs adds the built site's landing page (npm --prefix docs run build first).
"""
import functools, http.server, importlib.util, json, os, shutil, subprocess, sys, tempfile, threading, time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("visual", ROOT / "engine" / "scripts" / "visual.py")
visual = importlib.util.module_from_spec(spec); spec.loader.exec_module(visual)
binary = visual.find_chrome() or sys.exit("tests/a11y.py needs Google Chrome or Chromium")
axe_path = os.environ.get("UMLIMATOR_AXE") or sys.exit("tests/a11y.py: set UMLIMATOR_AXE to axe-core's axe.min.js")
AXE = Path(axe_path).read_text()
FAIL_ON = ("serious", "critical")

# Known violations, each a page and the rule ids it may break there, with why: "sample #skin=editorial-dark": {"color-contrast"}.
# Remove an entry once it is fixed (the run says when one no longer fires). The docs landing page's code samples
# (.um-surface-card > pre) scroll sideways but take no keyboard focus, so a keyboard user cannot scroll them (found by
# this job's first run, 2026-12-15): a fix in docs/, which the site owns.
ALLOWED = {
    "docs landing": {"scrollable-region-focusable"},
}


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def serve(directory):
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(directory)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server, f"http://127.0.0.1:{server.server_address[1]}/"


class PipeChrome:
    """Headless Chrome over --remote-debugging-pipe (stdlib only), as tests/embed.py drives it."""

    def __init__(self):
        self.prof = tempfile.mkdtemp()
        r_in, w_in = os.pipe()
        r_out, w_out = os.pipe()

        def fds():
            os.dup2(r_in, 3); os.dup2(w_out, 4)
        self.p = subprocess.Popen([binary, "--headless", "--disable-gpu", "--hide-scrollbars", "--no-first-run",
                                   "--no-default-browser-check", "--mute-audio", "--remote-debugging-pipe",
                                   f"--user-data-dir={self.prof}", "--window-size=1280,900", "about:blank"],
                                  pass_fds=(3, 4, r_in, w_out), preexec_fn=fds, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        os.close(r_in); os.close(w_out)
        self.w, self.r, self.buf, self.n = os.fdopen(w_in, "wb", buffering=0), os.fdopen(r_out, "rb", buffering=0), b"", 0

    def call(self, method, params=None, sid=None):
        self.n += 1
        self.w.write(json.dumps({"id": self.n, "method": method, "params": params or {}, **({"sessionId": sid} if sid else {})}).encode() + b"\0")
        while True:
            while b"\0" not in self.buf:
                chunk = self.r.read(1 << 16)
                if not chunk:
                    raise RuntimeError("Chrome closed its pipe")
                self.buf += chunk
            raw, self.buf = self.buf.split(b"\0", 1)
            m = json.loads(raw)
            if m.get("id") == self.n:
                if "error" in m:
                    raise RuntimeError(m["error"])
                return m.get("result", {})

    def eval(self, sid, expr):
        r = self.call("Runtime.evaluate", {"expression": expr, "returnByValue": True, "awaitPromise": True}, sid)
        if "exceptionDetails" in r:
            raise RuntimeError(r["exceptionDetails"])
        return r.get("result", {}).get("value")

    def axe(self, url, ready, dark=False, seconds=60):
        tid = self.call("Target.createTarget", {"url": "about:blank"})["targetId"]
        sid = self.call("Target.attachToTarget", {"targetId": tid, "flatten": True})["sessionId"]
        self.call("Runtime.enable", {}, sid)
        self.call("Emulation.setEmulatedMedia", {"features": [{"name": "prefers-reduced-motion", "value": "reduce"},
                                                              {"name": "prefers-color-scheme", "value": "dark" if dark else "light"}]}, sid)
        self.call("Page.navigate", {"url": url}, sid)
        end = time.monotonic() + seconds
        while not self.eval(sid, ready):
            if time.monotonic() > end:
                raise TimeoutError(f"{url}: not ready after {seconds} s ({ready})")
            time.sleep(0.1)
        time.sleep(0.5)  # the page's first animation frame settles
        self.eval(sid, AXE)
        out = self.eval(sid, "axe.run(document, { resultTypes: ['violations'] }).then(r => r.violations.map(v => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, 3).map(n => n.target.join(' ')) })))")
        self.call("Target.closeTarget", {"targetId": tid})
        return out

    def quit(self):
        self.p.kill(); self.p.wait()
        self.w.close(); self.r.close()
        shutil.rmtree(self.prof, ignore_errors=True)


def main():
    docs = sys.argv[sys.argv.index("--docs") + 1] if "--docs" in sys.argv else None
    tmp = Path(tempfile.mkdtemp())
    servers = []
    try:
        subprocess.run([sys.executable, str(ROOT / "umlimator.py"), "render", str(ROOT / "tests" / "fixtures" / "integration.json"),
                        "--out", str(tmp / "sample.html"), "--no-check"], check=True, capture_output=True)
        server, base = serve(tmp)
        servers.append(server)
        # the page draws the map into a shadow root: ready once a card is in it
        drawn = "[document, ...[...document.querySelectorAll('*')].map(e => e.shadowRoot).filter(Boolean)].some(r => r.querySelector('svg [data-id]'))"
        pages = [("sample", base + "sample.html", drawn, False), ("sample dark", base + "sample.html", drawn, True)]
        pages += [(f"sample #skin={s}", base + f"sample.html#skin={s}", drawn, True) for s in ("editorial-dark", "terminal-cli", "blueprint-cad")]
        if docs:
            dserver, dbase = serve(Path(docs).resolve())
            servers.append(dserver)
            pages.append(("docs landing", dbase + "index.html", "!!document.querySelector('.VPHome, #app main')", False))
        chrome, failed = PipeChrome(), False
        try:
            for name, url, ready, dark in pages:
                found = chrome.axe(url, ready, dark)
                allowed = ALLOWED.get(name, set())
                bad = [v for v in found if v["impact"] in FAIL_ON and v["id"] not in allowed]
                waived = [v for v in found if v["impact"] in FAIL_ON and v["id"] in allowed]
                stale = sorted(allowed - {v["id"] for v in found})
                print(("FAIL" if bad else "ok  "), name, f"· {len(found)} violation(s), {len(bad)} serious or critical",
                      *(f"\n      {v['impact']} {v['id']}: {v['help']} {v['nodes']}" for v in bad))
                for v in waived:
                    print(f"      allowed (ALLOWED): {v['impact']} {v['id']}: {v['help']} {v['nodes']}")
                for rule in stale:
                    print(f"      note: ALLOWED names {rule} for {name}, which no longer fires: remove it")
                for v in found:
                    if v["impact"] not in FAIL_ON:
                        print(f"      {v['impact']} {v['id']}: {v['help']}")
                failed |= bool(bad)
        finally:
            chrome.quit()
        return 1 if failed else 0
    finally:
        for s in servers:
            s.shutdown()
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
