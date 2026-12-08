#!/usr/bin/env python3
"""Offline model self-check for Umlimator (Python 3.9+ standard library only, with optional Node validate/diagnose).

Usage:
  python3 verify_model.py MODEL.json [--strict] [--json]
"""
import argparse
import json
import shutil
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


def verify_offline(model, strict=False):
    findings = []
    if not isinstance(model, dict):
        return [{"level": "error", "path": "(root)", "message": "model must be a JSON object"}]

    sv = model.get("schemaVersion")
    if sv is not None:
        if isinstance(sv, bool) or not isinstance(sv, int) or sv > 3:
            findings.append({"level": "error", "path": "schemaVersion", "message": "unsupported schemaVersion {!r} (supported: 1, 2, 3)".format(sv)})
        elif sv not in VALID_SCHEMA_VERSIONS:
            findings.append({"level": "warning", "path": "schemaVersion", "message": "unexpected schemaVersion {!r}".format(sv)})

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
            findings.append({"level": "error", "path": "nodes[{}].id".format(i), "message": "id {!r} must not contain '->'".format(nid)})
        elif nid in node_ids:
            findings.append({"level": "error", "path": "nodes[{}].id".format(i), "message": "duplicate node id {!r}".format(nid)})
        else:
            node_ids.add(nid)
        stack = list(n.get("members") or []) if isinstance(n.get("members"), list) else []
        while stack:
            m = stack.pop()
            if isinstance(m, dict):
                mid = m.get("id")
                if isinstance(mid, str) and mid:
                    if mid in node_ids or mid in member_ids:
                        findings.append({"level": "error", "path": "nodes[{}].members".format(i), "message": "duplicate member id {!r}".format(mid)})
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
            findings.append({"level": "error", "path": "views[{}].id".format(i), "message": "duplicate view id {!r}".format(vid)})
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
        for j, c in enumerate(v.get("containers") or []):
            if isinstance(c, dict) and isinstance(c.get("id"), str) and c["id"]:
                box_ids.add(c["id"])
        nids = v.get("nodeIds")
        if isinstance(nids, list):
            for j, nid in enumerate(nids):
                if not isinstance(nid, str) or nid not in (all_ids | box_ids):
                    findings.append({"level": "error", "path": "views[{}].nodeIds[{}]".format(i, j), "message": "unknown node id {!r}".format(nid)})
        budget = model.get("budget") if isinstance(model.get("budget"), dict) else {}
        max_n = budget.get("maxNodes", 35)
        if isinstance(nids, list) and isinstance(max_n, int) and len(nids) > max_n:
            findings.append({
                "level": "error" if (strict or budget.get("strict")) else "warning",
                "path": "views[{}].nodeIds".format(i),
                "message": "view {!r} has {} nodes (budget {})".format(v.get("id"), len(nids), max_n),
            })

    if model.get("root") is not None and model["root"] not in view_ids:
        findings.append({"level": "error", "path": "root", "message": "unknown root view {!r}".format(model["root"])})

    for i, e in enumerate(edges or []):
        if not isinstance(e, dict):
            findings.append({"level": "error", "path": "edges[{}]".format(i), "message": "edge must be an object"})
            continue
        for end_k in ("from", "to"):
            ev = e.get(end_k)
            if not isinstance(ev, str) or ev not in (all_ids | box_ids):
                findings.append({"level": "error", "path": "edges[{}].{}".format(i, end_k), "message": "unknown {} target {!r}".format(end_k, ev)})

    return findings


def verify_with_node(model, repo_root):
    lib = repo_root / "lib" / "umlimator-all.js"
    node_bin = shutil.which("node")
    if not (node_bin and lib.is_file()):
        return None
    code = (
        "import * as u from " + json.dumps(lib.as_uri()) + ";"
        "let s = ''; process.stdin.setEncoding('utf8'); for await (const c of process.stdin) s += c;"
        "const m = JSON.parse(s);"
        "const problems = u.validate(m);"
        "const diag = m.views && m.views[0] ? u.diagnose(m, m.views[0].id) : null;"
        "process.stdout.write(JSON.stringify({ problems, score: diag ? diag.score : null }));"
    )
    r = subprocess.run([node_bin, "--input-type=module", "-e", code], input=json.dumps(model), capture_output=True, text=True)
    if r.returncode != 0:
        return None
    try:
        return json.loads(r.stdout)
    except ValueError:
        return None


def main():
    p = argparse.ArgumentParser(description="Verify an Umlimator model JSON offline.")
    p.add_argument("model", help="Path to model JSON")
    p.add_argument("--strict", action="store_true", help="Treat warnings/budget exceedances as errors")
    p.add_argument("--json", action="store_true", help="Output JSON report")
    a = p.parse_args()

    mp = Path(a.model)
    if not mp.is_file():
        print("verify_model: no file at {}".format(a.model), file=sys.stderr)
        return 1
    try:
        model = json.loads(mp.read_text(encoding="utf-8-sig"))
    except (OSError, ValueError) as e:
        print("verify_model: invalid JSON ({})".format(e), file=sys.stderr)
        return 1

    findings = verify_offline(model, strict=a.strict)
    here = Path(__file__).resolve()
    repo_root = next((p for p in here.parents if (p / "lib" / "umlimator-all.js").is_file()), here.parents[min(5, len(here.parents) - 1)])
    node_res = verify_with_node(model, repo_root)
    if node_res is not None:
        seen = {(f.get("level"), f.get("path"), f.get("message")) for f in findings}
        for prob in node_res.get("problems") or []:
            key = (prob.get("level"), prob.get("path"), prob.get("message"))
            if key not in seen:
                findings.append(prob)
                seen.add(key)

    errors = [f for f in findings if f.get("level") == "error"]
    warnings = [f for f in findings if f.get("level") != "error"]
    ok = len(errors) == 0 and (not a.strict or len(warnings) == 0)

    report = {
        "ok": ok,
        "model": str(mp),
        "schemaVersion": model.get("schemaVersion") if isinstance(model, dict) else None,
        "errors": len(errors),
        "warnings": len(warnings),
        "diagnosisScore": node_res.get("score") if node_res else None,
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
        for f in findings:
            print("  [{}] {}: {}".format(f.get("level"), f.get("path"), f.get("message")))
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
