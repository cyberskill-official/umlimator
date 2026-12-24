#!/usr/bin/env python3
"""umlimator sync: extract architecture models from IaC, API schemas, Protobuf, and SQL DDL/dumps,
and incrementally merge them into an existing model while preserving 100% of manual pins, overrides,
stories, lenses, and rules via syncModel(). Standard library + Node (lib/umlimator-all.js).
Python 3.9+ compatible.
"""
import json
import sys
from pathlib import Path

SOURCE_TYPES = (
    "auto", "terraform", "helm", "kustomize", "openapi", "asyncapi", "graphql", "proto", "sql",
)

EXTRACTOR_FN = {
    "terraform": "extractTerraform",
    "helm": "extractK8sHelm",
    "kustomize": "extractK8sHelm",
    "openapi": "extractOpenApi",
    "asyncapi": "extractAsyncApi",
    "graphql": "extractGraphql",
    "proto": "extractProto",
    "sql": "extractSql",
}


def _schema_doc(folder, want=None):
    """The first YAML/JSON file under folder, in sorted order, that reads as an OpenAPI, AsyncAPI or Kubernetes document:
    (its type, the file); with want, the first of that type. (None, None) when there is none. Detection and loading
    both use it, so the file a folder is detected by is the file that is loaded."""
    for f in sorted(folder.rglob("*")):
        if not (f.is_file() and f.suffix.lower() in (".yaml", ".yml", ".json")):
            continue
        txt = f.read_text(encoding="utf-8", errors="replace")[:4096]
        if "openapi" in txt or "swagger" in txt:
            kind = "openapi"
        elif "asyncapi" in txt:
            kind = "asyncapi"
        elif "apiVersion" in txt and "kind" in txt:
            kind = "helm"
        else:
            continue
        if want is None or kind == want:
            return kind, f
    return None, None


def detect_source_type(source):
    p = Path(source)
    if p.is_dir():
        files = [f for f in p.rglob("*") if f.is_file()]
        names = {f.name.lower() for f in files}
        exts = {f.suffix.lower() for f in files}
        if "chart.yaml" in names:
            return "helm"
        if "kustomization.yaml" in names or "kustomization.yml" in names:
            return "kustomize"
        if ".tf" in exts or any(n.endswith(".tfstate") for n in names):
            return "terraform"
        if ".proto" in exts:
            return "proto"
        if ".graphql" in exts or ".gql" in exts:
            return "graphql"
        if ".sql" in exts:
            return "sql"
        return _schema_doc(p)[0]

    if not p.is_file():
        return None
    ext = p.suffix.lower()
    if ext in (".tf", ".tfstate", ".hcl"):
        return "terraform"
    if ext in (".graphql", ".gql"):
        return "graphql"
    if ext == ".proto":
        return "proto"
    if ext == ".sql":
        return "sql"
    txt = p.read_text(encoding="utf-8-sig", errors="replace")
    if ext == ".json" or txt.lstrip().startswith("{"):
        try:
            d = json.loads(txt)
            if isinstance(d, dict):
                if "openapi" in d or "swagger" in d:
                    return "openapi"
                if "asyncapi" in d:
                    return "asyncapi"
                if "resources" in d and ("terraform_version" in d or "format_version" in d or "version" in d):
                    return "terraform"
                if "columns" in d or "rows" in d:
                    return "sql"
                if "files" in d:
                    return "helm"
                if "kind" in d or "items" in d:
                    return "helm"
            elif isinstance(d, list) and d and isinstance(d[0], dict):
                if any(k in d[0] for k in ("TABLE_NAME", "table_name", "COLUMN_NAME", "column_name")):
                    return "sql"
                if "kind" in d[0]:
                    return "helm"
        except ValueError:
            pass
    head = txt[:4096]
    if "openapi:" in head or "swagger:" in head:
        return "openapi"
    if "asyncapi:" in head:
        return "asyncapi"
    if "apiVersion:" in head and "kind:" in head:
        return "helm"
    if "CREATE TABLE" in head.upper():
        return "sql"
    if "resource \"" in head or "provider \"" in head:
        return "terraform"
    if "syntax =" in head and "message " in head:
        return "proto"
    if "type Query" in head or "schema {" in head or "interface " in head:
        return "graphql"
    return None


def load_source_payload(source, stype):
    p = Path(source)
    if p.is_dir():
        if stype in ("helm", "kustomize"):
            files = {}
            for f in sorted(p.rglob("*")):
                if f.is_file() and f.suffix.lower() in (".yaml", ".yml", ".json", ".tpl"):
                    rel = f.relative_to(p).as_posix()
                    files[rel] = f.read_text(encoding="utf-8-sig", errors="replace")
            return {"files": files}
        if stype == "terraform":
            items = []
            for f in sorted(p.rglob("*")):
                if f.is_file() and (f.suffix.lower() in (".tf", ".tfstate") or f.name.endswith(".tfstate.json")):
                    items.append(f.read_text(encoding="utf-8-sig", errors="replace"))
            return items
        if stype in ("proto", "graphql", "sql"):
            exts = {"proto": (".proto",), "graphql": (".graphql", ".gql"), "sql": (".sql",)}[stype]
            chunks = []
            for f in sorted(p.rglob("*")):
                if f.is_file() and f.suffix.lower() in exts:
                    chunks.append(f.read_text(encoding="utf-8-sig", errors="replace"))
            return "\n\n".join(chunks)
        # Single-doc directory (openapi/asyncapi): the file detection names, else the first YAML/JSON file
        f = _schema_doc(p, stype)[1] or next(
            (f for f in sorted(p.rglob("*")) if f.is_file() and f.suffix.lower() in (".yaml", ".yml", ".json")), None)
        return f.read_text(encoding="utf-8-sig", errors="replace") if f else ""

    text = p.read_text(encoding="utf-8-sig", errors="replace")
    if p.suffix.lower() == ".json":
        try:
            return json.loads(text)
        except ValueError:
            return text
    return text


def run_sync(cli, a):
    src = Path(a.source)
    if not src.exists():
        sys.exit("sync: no source at {}".format(a.source))

    stype = a.source_type or "auto"
    if stype == "auto":
        stype = detect_source_type(src)
        if not stype:
            sys.exit("sync: cannot detect source type of {}; pass --source-type".format(a.source))

    existing = None
    if getattr(a, "model", None):
        if not Path(a.model).is_file():
            sys.exit("sync: no model at {}".format(a.model))
        existing = cli.read_model(a.model)

    payload = load_source_payload(src, stype)
    fn = EXTRACTOR_FN[stype]
    extract_opts = {}
    if getattr(a, "diagram", None):
        extract_opts["diagram"] = a.diagram

    extracted = cli.js(fn, payload, extract_opts)
    prune_val = getattr(a, "prune", "synced")
    if prune_val == "false":
        prune = False
    else:
        prune = prune_val
    sync_opts = {"prune": prune, "stable": bool(getattr(a, "stable", True))}
    res = cli.js("syncModel", existing, extracted, sync_opts)

    out_model = res["model"]
    cli.write(a.out, json.dumps(out_model, indent=2, ensure_ascii=False) + "\n")
    summary = {
        "out": a.out,
        "sourceType": stype,
        "stats": res.get("stats", {}),
        "views": [v.get("id") for v in (out_model.get("views") or []) if isinstance(v, dict)],
    }
    print(cli.as_json(summary, indent=1))
    return summary
