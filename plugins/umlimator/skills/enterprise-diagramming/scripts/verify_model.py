#!/usr/bin/env python3
"""Offline model self-check for Umlimator (Python 3.9+ standard library only, with optional Node validate/diagnose).

Usage:
  python3 verify_model.py MODEL.json [--strict] [--json]

Each finding is one line, and under it a `fix:` line with what to change, as `umlimator.py render` prints it.
umlimator's own check (validate(), which gives the fixes) runs in Node from a local umlimator installation, found as the
launcher next to this file finds it (scripts/cli.py: UMLIMATOR_HOME, UMLIMATOR_CLI_CACHE or PATH, and nothing else:
never the working directory, never the checkout this skill may be a file of; in a umlimator checkout, set
UMLIMATOR_HOME to it). Without Node or an installation only the checks written here run, and a
line on stderr says so.
"""
import argparse
import importlib.util
import json
import os
import subprocess
import sys
from pathlib import Path

VALID_SCHEMA_VERSIONS = (1, 2, 3)


def _walk_tostring(obj, path="", out=None):
    if out is None:
        out = []
    stack = [(path, obj)]
    while stack:
        at, cur = stack.pop()
        if isinstance(cur, dict):
            if "toString" in cur and not any(at.endswith(k) for k in ("layout", "nodeOverrides", "present", "authors", "icons", "tags")):
                out.append({"level": "error", "path": at or "(root)", "message": "object contains a 'toString' key"})
            for k, v in cur.items():
                if isinstance(v, (dict, list)):
                    nxt = "{}.{}".format(at, k) if at else str(k)
                    stack.append((nxt, v))
        elif isinstance(cur, list):
            for i, v in enumerate(cur):
                if isinstance(v, (dict, list)):
                    stack.append(("{}[{}]".format(at, i), v))
    return out


def _q(v):
    """A value of the model as a finding quotes it. A list or an object is named, not written out: one nested deeper than
    repr() goes ended the report in a traceback (Python 3.14 and later read a deeper nest than they write)."""
    return "a list" if isinstance(v, list) else "an object" if isinstance(v, dict) else repr(v)


def verify_offline(model, strict=False):
    findings = []
    if not isinstance(model, dict):
        return [{"level": "error", "path": "(root)", "message": "model must be a JSON object"}]

    sv = model.get("schemaVersion")
    # JSON has one kind of number: 2.0 is the 2 the library reads
    if isinstance(sv, float) and sv.is_integer():
        sv = int(sv)
    if sv is not None:
        if isinstance(sv, bool) or not isinstance(sv, int) or sv > 3:
            findings.append({"level": "error", "path": "schemaVersion", "message": "unsupported schemaVersion {} (supported: 1, 2, 3)".format(_q(sv))})
        elif sv not in VALID_SCHEMA_VERSIONS:
            findings.append({"level": "warning", "path": "schemaVersion", "message": "unexpected schemaVersion {}".format(_q(sv))})

    findings.extend(_walk_tostring(model))

    nodes = model.get("nodes")
    edges = model.get("edges")
    views = model.get("views")
    if not isinstance(nodes, list):
        findings.append({"level": "error", "path": "nodes", "message": "nodes must be a list"})
        nodes = []
    if edges is not None and not isinstance(edges, list):
        findings.append({"level": "error", "path": "edges", "message": "edges must be a list"})
        edges = []
    if not isinstance(views, list):
        findings.append({"level": "error", "path": "views", "message": "views must be a list"})
        views = []

    node_ids = set()
    member_ids = set()
    for i, n in enumerate(nodes):
        if not isinstance(n, dict):
            findings.append({"level": "error", "path": "nodes[{}]".format(i), "message": "node must be an object"})
            continue
        nid = n.get("id")
        if not isinstance(nid, str) or not nid:
            findings.append({"level": "error", "path": "nodes[{}].id".format(i), "message": "node id must be a non-empty string"})
        elif "->" in nid:
            findings.append({"level": "error", "path": "nodes[{}].id".format(i), "message": "id {} must not contain '->'".format(_q(nid))})
        elif nid in node_ids:
            findings.append({"level": "error", "path": "nodes[{}].id".format(i), "message": "duplicate node id {}".format(_q(nid))})
        else:
            node_ids.add(nid)
        stack = list(n.get("members") or []) if isinstance(n.get("members"), list) else []
        while stack:
            m = stack.pop()
            if isinstance(m, dict):
                mid = m.get("id")
                if isinstance(mid, str) and mid:
                    if mid in node_ids or mid in member_ids:
                        findings.append({"level": "error", "path": "nodes[{}].members".format(i), "message": "duplicate member id {}".format(_q(mid))})
                    member_ids.add(mid)
                if isinstance(m.get("members"), list):
                    stack.extend(m["members"])

    view_ids = set()
    view_local_nodes = set()
    for i, v in enumerate(views):
        if not isinstance(v, dict):
            findings.append({"level": "error", "path": "views[{}]".format(i), "message": "view must be an object"})
            continue
        vid = v.get("id")
        if not isinstance(vid, str) or not vid:
            findings.append({"level": "error", "path": "views[{}].id".format(i), "message": "view id must be a non-empty string"})
        elif vid in view_ids:
            findings.append({"level": "error", "path": "views[{}].id".format(i), "message": "duplicate view id {}".format(_q(vid))})
        else:
            view_ids.add(vid)
        for vn in (v.get("nodes") or []) if isinstance(v.get("nodes"), list) else []:
            if isinstance(vn, dict) and isinstance(vn.get("id"), str) and vn["id"]:
                view_local_nodes.add(vn["id"])

    all_ids = node_ids | member_ids | view_local_nodes
    box_ids = set()
    for i, v in enumerate(views):
        if not isinstance(v, dict):
            continue
        boxes = v.get("containers")
        if boxes is not None and not isinstance(boxes, list):  # in validate()'s words, which stand alone when it runs
            findings.append({"level": "warning", "path": "views[{}].containers".format(i), "message": "containers is a list: ignored"})
        for c in boxes if isinstance(boxes, list) else []:
            if isinstance(c, dict) and isinstance(c.get("id"), str) and c["id"]:
                box_ids.add(c["id"])
        nids = v.get("nodeIds")
        if isinstance(nids, list):
            for j, nid in enumerate(nids):
                if not isinstance(nid, str) or nid not in (all_ids | box_ids):
                    findings.append({"level": "error", "path": "views[{}].nodeIds[{}]".format(i, j), "message": "unknown node id {}".format(_q(nid))})
        budget = model.get("budget") if isinstance(model.get("budget"), dict) else {}
        max_n = budget.get("maxNodes", 35)
        if isinstance(nids, list) and isinstance(max_n, int) and len(nids) > max_n:
            findings.append({
                "level": "error" if (strict or budget.get("strict")) else "warning",
                "path": "views[{}].nodeIds".format(i),
                "message": "view {} has {} nodes (budget {})".format(_q(v.get("id")), len(nids), max_n),
            })

    if model.get("root") is not None and not (isinstance(model["root"], str) and model["root"] in view_ids):
        findings.append({"level": "error", "path": "root", "message": "unknown root view {}".format(_q(model["root"]))})

    for i, e in enumerate(edges or []):
        if not isinstance(e, dict):
            findings.append({"level": "error", "path": "edges[{}]".format(i), "message": "edge must be an object"})
            continue
        for end_k in ("from", "to"):
            ev = e.get(end_k)
            if not isinstance(ev, str) or ev not in (all_ids | box_ids):
                findings.append({"level": "error", "path": "edges[{}].{}".format(i, end_k), "message": "unknown {} target {}".format(end_k, _q(ev))})

    return findings


NO_LIB = None  # why local_lib() found a umlimator and no library beside it


def local_lib():
    """lib/umlimator-all.js of the local umlimator installation, as scripts/cli.py (the launcher beside this file) resolves
    it, or None. This script runs inside the repository being worked on, which may be hostile: the one file it imports is
    the launcher in its own folder, and the library is the one beside the umlimator.py the launcher resolves, which the
    user's own environment names (UMLIMATOR_HOME, UMLIMATOR_CLI_CACHE, PATH) and which is never found by where this
    script lies."""
    launcher = Path(__file__).resolve().parent / "cli.py"
    if not launcher.is_file():
        return None
    quiet = sys.dont_write_bytecode
    sys.dont_write_bytecode = True  # a check leaves no __pycache__ beside the skill, which a project may keep in its repository
    try:
        spec = importlib.util.spec_from_file_location("umlimator_skill_cli", launcher)
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        cmd = mod.resolve_local_cli()
    except Exception:  # a launcher that cannot be read is no installation
        return None
    finally:
        sys.dont_write_bytecode = quiet
    global NO_LIB
    NO_LIB = None
    if not cmd:
        return None
    lib = Path(cmd[-1]).resolve().parent / "lib" / "umlimator-all.js"
    if lib.is_file():
        return lib
    # a program named umlimator on PATH that is no checkout's umlimator.py, nor a link to one: the launcher runs it, and
    # the library is not beside it
    # the path as the launcher writes one: a name with a line break stays on this line
    NO_LIB = ("the umlimator the launcher runs ({!r}) has no lib/umlimator-all.js beside it (set UMLIMATOR_HOME to the "
              "umlimator checkout)").format(cmd[-1])
    return None


def verify_with_node(model, lib):
    """validate()'s problems and the first view's diagnosis score, or None with the reason it did not run."""
    # the absolute entries of PATH only: a node in the working folder (an entry of . or an empty one) is a file of the
    # repository being checked, not an installation. Each entry is looked in here, not by shutil.which: on Windows that
    # looks in the working folder first, whatever path it is given
    names = ["node" + e for e in os.environ.get("PATHEXT", ".COM;.EXE;.BAT;.CMD").split(os.pathsep) if e] if sys.platform == "win32" else ["node"]
    entries = [e for e in os.environ.get("PATH", os.defpath).split(os.pathsep) if os.path.isabs(e)]
    node_bin = next((f for entry in entries for f in (os.path.join(entry, n) for n in names) if os.path.isfile(f) and os.access(f, os.X_OK)), None)
    if not lib:
        return None, NO_LIB or "no local umlimator installation was found (set UMLIMATOR_HOME to a umlimator checkout)"
    if not node_bin:
        return None, "Node.js 18 or later is not on PATH"
    code = (
        "import * as u from " + json.dumps(lib.as_uri()) + ";"
        "let s = ''; process.stdin.setEncoding('utf8'); for await (const c of process.stdin) s += c;"
        "const m = JSON.parse(s);"
        "const problems = u.validate(m);"
        "const diag = m.views && m.views[0] ? u.diagnose(m, m.views[0].id) : null;"
        "process.stdout.write(JSON.stringify({ problems, score: diag ? diag.score : null }));"
    )
    try:
        text = json.dumps(model)
    except RecursionError:  # the encoder gives up at a shallower nest than the parser that read the model (a traceback)
        return None, "the model nests too deep for it"
    # UTF-8 both ways, as Node reads and writes it, whatever the locale (a label in another script ended in a traceback)
    r = subprocess.run([node_bin, "--input-type=module", "-e", code], input=text, capture_output=True, encoding="utf-8", errors="replace",
                       env={**os.environ, "PATH": os.pathsep.join(entries) or os.defpath})  # Node's own PATH: those entries too
    if r.returncode != 0:
        return None, "Node failed on it"
    try:
        return json.loads(r.stdout), None
    except ValueError:
        return None, "Node gave no report"


def main():
    p = argparse.ArgumentParser(description="Verify an Umlimator model JSON offline.")
    p.add_argument("model", help="Path to model JSON")
    p.add_argument("--strict", action="store_true", help="Treat warnings/budget exceedances as errors")
    p.add_argument("--json", action="store_true", help="Output JSON report")
    a = p.parse_args()
    # a finding may quote a lone surrogate (a kind written "\ud800" in the JSON), which no UTF-8 stream holds: it is
    # written as its escape (the report ended in a traceback there, and a model that passes left with status 1)
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(errors="backslashreplace")

    mp = Path(a.model)
    if not mp.is_file():
        print("verify_model: no file at {}".format(a.model), file=sys.stderr)
        return 1
    try:
        model = json.loads(mp.read_bytes())  # bytes: UTF-8 with or without a BOM, UTF-16 and UTF-32, as the CLI reads a model
    except (OSError, ValueError) as e:
        print("verify_model: invalid JSON ({})".format(e), file=sys.stderr)
        return 1
    except RecursionError:  # JSON nested deeper than Python's parser goes
        print("verify_model: invalid JSON (it nests too deep to read)", file=sys.stderr)
        return 1

    findings = verify_offline(model, strict=a.strict)
    node_res, why_not = verify_with_node(model, local_lib())
    if node_res is not None:
        # validate() says the same problems with a fix each: where it speaks of a place, its words stand alone
        # An error of this script's stays where validate() has none at that place: a schemaVersion that is no version
        # ("2" in quotes) is a warning there, and the verdict was a pass with the library and a fail without it
        problems = [p for p in node_res.get("problems") or [] if isinstance(p, dict)]
        told = {p.get("path") for p in problems}
        wrong = {p.get("path") for p in problems if p.get("level") == "error"}
        findings = [f for f in findings if f.get("path") not in (wrong if f.get("level") == "error" else told)] + problems
    else:
        print("verify_model: umlimator's own check (validate()) did not run: {}. Only this script's checks ran; "
              "`render` runs it too".format(why_not), file=sys.stderr)

    errors = [f for f in findings if f.get("level") == "error"]
    warnings = [f for f in findings if f.get("level") != "error"]
    ok = len(errors) == 0 and (not a.strict or len(warnings) == 0)

    report = {
        "ok": ok,
        "model": str(mp),
        # as the model has it, but for a list or an object (the report ended in a traceback on one nested deep)
        "schemaVersion": model.get("schemaVersion") if isinstance(model, dict) and not isinstance(model.get("schemaVersion"), (list, dict)) else None,
        "errors": len(errors),
        "warnings": len(warnings),
        "diagnosisScore": node_res.get("score") if node_res else None,
        "validate": "ran" if node_res is not None else "not run: {}".format(why_not),
        "findings": findings,
    }
    if a.json:
        print(json.dumps(report, indent=2))
    else:
        status = "PASS" if ok else "FAIL"
        print("{} {} (errors={}, warnings={}, score={})".format(
            status, mp.name, len(errors), len(warnings),
            report["diagnosisScore"] if report["diagnosisScore"] is not None else "n/a",
        ))
        said = set()  # a fix is printed once, under the first finding it answers, as `render` prints it
        for f in findings:
            print("  [{}] {}: {}".format(f.get("level"), f.get("path"), f.get("message")))
            fix = f["fix"].strip() if isinstance(f.get("fix"), str) else ""
            if fix and fix not in said:
                said.add(fix)
                print("    fix: {}".format(fix))
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
