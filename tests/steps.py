#!/usr/bin/env python3
"""The shell CI and the diff Action run, and map-repo's CLI, each run as it runs, against stand-ins for GitHub, git and npm:
the Action's comment step (action.yml), the release/pages/CI workflow contracts (.github/workflows/publish.yml, pages.yml, ci.yml) and
plugins/umlimator/skills/map-repo/scripts/cli.py. A step's `run:` block is read from the file by its id and run as GitHub
runs it (bash --noprofile --norc -eo pipefail), with gh, git ls-remote and npm answering from a folder of state.

  python3 tests/steps.py

Standard library only, and nothing is fetched. Needs git 2.31 or later, and Node (the npm step reads package.json with it).
"""
import json, os, re, shutil, subprocess, sys, tempfile, threading
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
failed = False


def ok(name, cond, info=""):
    global failed
    print(("ok  " if cond else "FAIL"), name, "" if cond else info)
    failed |= not cond


def step(path, sid):
    """The step with this id: its `if:` (or "") and its `run:` block, as YAML hands the block to bash."""
    lines = (ROOT / path).read_text(encoding="utf-8").splitlines()
    i = next(k for k, l in enumerate(lines) if l.strip() in (f"- id: {sid}", f"id: {sid}"))
    start = next(k for k in range(i, -1, -1) if lines[k].lstrip().startswith("- "))  # the step's first line
    dash = len(lines[start]) - len(lines[start].lstrip())
    end = next((k for k in range(start + 1, len(lines)) if lines[k].strip() and len(lines[k]) - len(lines[k].lstrip()) <= dash), len(lines))
    head = lines[start:end]
    cond = next((l.split("if:", 1)[1].split(" #")[0].strip() for l in head if l.strip().removeprefix("- ").startswith("if:")), "")
    j = next(k for k, l in enumerate(head) if l.strip() == "run: |")
    ind = len(head[j + 1]) - len(head[j + 1].lstrip())
    return cond, "\n".join(l[ind:] for l in head[j + 1:]) + "\n"


# gh, git (ls-remote; anything else goes to the real git) and npm, answering from $STATE: tags/<name> (a commit, or "tag-object
# commit" for an annotated tag), releases/<tag>.json, npm/<version> (the commit it was published from), dist-tags/<tag> (a
# version), npmrc (the token npm config set wrote), comments/<id>.json, head (the pull request's head commit). GH_FAIL names
# what fails (list, head, write); NPM_FAIL fails npm publish.
STUB = r'''#!/usr/bin/env python3
import json, os, sys, time
from pathlib import Path
S, me, a = Path(os.environ["STATE"]), Path(sys.argv[0]).name, sys.argv[1:]
def fail(msg):
    print(msg, file=sys.stderr); sys.exit(1)
def opt(name):
    return a[a.index(name) + 1] if name in a else None
time.sleep(float(os.environ.get("STUB_DELAY") or 0))  # an API's latency
F = os.environ.get("GH_FAIL", "")
if me == "git":
    if a[:1] != ["ls-remote"]:
        os.execv(os.environ["REAL_GIT"], ["git", *a])
    names = [n for n in dict.fromkeys(x.removeprefix("refs/tags/").removesuffix("^{}") for x in a if x.startswith("refs/tags/")) if (S / "tags" / n).is_file()]
    for name in names:
        at = (S / "tags" / name).read_text().split()
        print(f"{at[0]}\trefs/tags/{name}" + (f"\n{at[1]}\trefs/tags/{name}^{{}}" if len(at) > 1 else ""))
    sys.exit(2 if "--exit-code" in a and not names else 0)
elif me == "npm":
    if a[:3] == ["view", "umlimator", "dist-tags.latest"]:
        f = S / "dist-tags" / "latest"
        print(f.read_text()) if f.is_file() else fail("npm ERR! code E404")
    elif a[0] == "view":
        v = a[1].split("@", 1)[1]
        print(v) if (S / "npm" / v).is_file() else fail("npm ERR! code E404")
    elif a[:2] == ["config", "set"]:
        (S / "npmrc").write_text(a[3])
    elif a[:2] == ["dist-tag", "add"]:
        if not (S / "npmrc").is_file():
            fail("npm ERR! code ENEEDAUTH")
        v = a[2].split("@", 1)[1]
        (S / "dist-tags" / a[3]).write_text(v) if (S / "npm" / v).is_file() else fail("npm ERR! code E404")
    elif os.environ.get("NPM_FAIL"):
        fail("npm ERR! code E503 (the registry is down)")
    else:
        v = json.loads(Path("package.json").read_text())["version"]
        (S / "npm" / v).write_text(os.environ["GITHUB_SHA"])
        (S / "dist-tags" / (opt("--tag") or "latest")).write_text(v)
elif a[:2] == ["release", "view"]:
    f = S / "releases" / f"{a[2]}.json"
    if not f.is_file():
        fail("release not found")
    print(str(json.loads(f.read_text())["draft"]).lower() if "--json" in a else f.read_text())
elif a[:2] == ["release", "create"]:
    f, tag = S / "releases" / f"{a[2]}.json", S / "tags" / a[2]
    if f.is_file():
        fail("a release with the same tag name already exists")
    if not tag.is_file():
        if "--verify-tag" in a or not opt("--target"):
            fail(f"tag {a[2]} doesn't exist")
        tag.write_text(opt("--target"))
    f.write_text(json.dumps({"draft": "--draft" in a, "latest": "--latest" in a, "title": opt("--title")}))
elif a[:2] == ["release", "edit"]:
    f = S / "releases" / f"{a[2]}.json"
    r = json.loads(f.read_text())
    f.write_text(json.dumps({**r, "draft": "--draft=true" in a if any(x.startswith("--draft") for x in a) else r["draft"], "latest": r["latest"] or "--latest" in a}))
elif a[0] == "api" and a[1].endswith("/git/refs"):
    name = a[a.index("-f") + 1].split("=", 1)[1].removeprefix("refs/tags/")
    sha = next(x.split("=", 1)[1] for x in a if x.startswith("sha="))
    if (S / "tags" / name).is_file():
        fail("gh: Reference already exists (HTTP 422)")
    (S / "tags" / name).write_text(sha)
elif a[0] == "api" and "/pulls/" in a[1]:
    print((S / "head").read_text()) if F != "head" else fail("gh: Bad Gateway (HTTP 502)")
elif a[0] == "api" and "--paginate" in a:
    if F == "list":
        fail("gh: API rate limit exceeded (HTTP 403)")
    for f in sorted((S / "comments").glob("*.json"), key=lambda f: int(f.stem)):
        c = json.loads(f.read_text())
        if c["user"] == "Bot" and c["body"].startswith("<!-- umlimator-diff -->"):
            print(f.stem)
elif a[0] == "api":
    if F == "write":
        fail("gh: Resource not accessible by integration (HTTP 403)")
    if F == "long":
        fail("gh: Validation Failed (HTTP 422)\nbody is too long (maximum is 65536 characters)")
    body = Path(opt("-F").removeprefix("body=@")).read_text()
    if a[1:3] == ["-X", "PATCH"]:
        f = S / "comments" / f"{a[3].rsplit('/', 1)[1]}.json"
        f.write_text(json.dumps({**json.loads(f.read_text()), "body": body}))
    else:
        n = max([int(f.stem) for f in (S / "comments").glob("*.json")] + [0]) + 1
        while True:  # an id of its own, even when two runs post at once
            try:
                with open(S / "comments" / f"{n}.json", "x") as f:
                    f.write(json.dumps({"user": "Bot", "body": body}))
                break
            except FileExistsError:
                n += 1
'''

tmp = Path(tempfile.mkdtemp(prefix="umlimator-steps-"))
real_git = shutil.which("git")
bin_ = tmp / "bin"
bin_.mkdir()
(bin_ / "stub").write_text(STUB)
(bin_ / "stub").chmod(0o755)
for name in ("gh", "git", "npm"):
    (bin_ / name).symlink_to(bin_ / "stub")


def fresh():
    state = Path(tempfile.mkdtemp(dir=tmp, prefix="state-"))
    for d in ("tags", "releases", "npm", "dist-tags", "comments"):
        (state / d).mkdir()
    return state


def bash(script, env, cwd):
    f = Path(tempfile.mkstemp(dir=tmp, suffix=".sh")[1])
    f.write_text(script)
    r = subprocess.run(["bash", "--noprofile", "--norc", "-eo", "pipefail", str(f)], cwd=cwd, capture_output=True, text=True,
                       env={"PATH": f"{bin_}:{os.environ['PATH']}", "HOME": str(tmp), "REAL_GIT": real_git, **env}, timeout=120)
    return r.returncode, r.stdout + r.stderr


# ---------- workflow contracts (publish.yml, pages.yml, ci.yml) & bump-version parity ----------
def jobs(path):
    """Each job of a workflow: its name and its lines (the YAML read as text: two-space job names under jobs:)."""
    lines = (ROOT / path).read_text(encoding="utf-8").splitlines()
    i = lines.index("jobs:")
    heads = [k for k in range(i + 1, len(lines)) if lines[k].startswith("  ") and not lines[k].startswith("   ") and lines[k].rstrip().endswith(":")
             and not lines[k].lstrip().startswith("#")]
    return {lines[k].strip()[:-1]: lines[k:(heads + [len(lines)])[n + 1]] for n, k in enumerate(heads)}


def field(job, name):
    return next((l.split(":", 1)[1].split(" #")[0].strip() for l in job if l.startswith(f"    {name}:")), "")


PUB_WF = (ROOT / ".github/workflows/publish.yml").read_text(encoding="utf-8")
PUB_HEADER = PUB_WF.split("\npermissions:", 1)[0]
JP = jobs(".github/workflows/publish.yml")
publish_txt = "\n".join(JP.get("publish", []))
plan_txt = "\n".join(JP.get("plan", []))
prepare_txt = "\n".join(JP.get("prepare", []))
finalize_txt = "\n".join(JP.get("finalize", []))
summary_txt = "\n".join(JP.get("summary", []))
ok("release · publish.yml is manual workflow_dispatch-only (no push triggers) and wires plan, prepare, and ci.yml cleanly",
   "workflow_dispatch:" in PUB_HEADER
   and "\n  push:" not in PUB_HEADER
   and "uses: cyberskill-official/.github/.github/workflows/release-plan.yml@main" in plan_txt
   and "uses: cyberskill-official/.github/.github/workflows/release-prepare.yml@main" in prepare_txt
   and field(JP["prepare"], "needs") == "plan"
   and "uses: ./.github/workflows/ci.yml" in "\n".join(JP.get("ci", []))
   and field(JP["ci"], "needs") == "plan", JP.keys())
ok("release · publish gates npm-release + OIDC id-token: write on [plan, ci], runs integrity + tarball smoke checks, and calls release-npm-publish@main",
   field(JP["publish"], "needs") == "[plan, ci]"
   and field(JP["publish"], "environment") == "npm-release"
   and "id-token: write" in publish_txt
   and "node tools/bump-version.mjs --check" in publish_txt
   and "node tools/generate-schema.mjs --check" in publish_txt
   and 'node tools/smoke.mjs "$RUNNER_TEMP/$TGZ" --repo .' in publish_txt
   and "uses: cyberskill-official/.github/actions/release-npm-publish@main" in publish_txt
   and "FORBIDDEN_TARBALL_REGEX:" in publish_txt
   and "PROMOTE_LATEST:" in publish_txt, publish_txt)
ok("release · finalize, deploy-pages, and summary wire cleanly after publish via centralized release workflows",
   field(JP["finalize"], "needs") == "[plan, publish]"
   and "uses: cyberskill-official/.github/.github/workflows/release-finalize.yml@main" in finalize_txt
   and "plugin-dir: plugins/umlimator" in finalize_txt
   and "plugin-slug: umlimator" in finalize_txt
   and "notify-plugins-enabled: true" in finalize_txt
   and field(JP["deploy-pages"], "needs") == "[plan, finalize]"
   and "uses: ./.github/workflows/pages.yml" in "\n".join(JP.get("deploy-pages", []))
   and field(JP["summary"], "needs") == "[plan, prepare, ci, publish, finalize, deploy-pages]"
   and "uses: cyberskill-official/.github/actions/release-summary@main" in summary_txt, JP.keys())

PAGES_WF = (ROOT / ".github/workflows/pages.yml").read_text(encoding="utf-8")
PAGES_HEADER = PAGES_WF.split("\npermissions:", 1)[0]
J_PAGES = jobs(".github/workflows/pages.yml")
ok("site · pages.yml triggers only via workflow_call / workflow_dispatch and checks links after deploy",
   "workflow_call:" in PAGES_HEADER
   and "workflow_dispatch:" in PAGES_HEADER
   and "\n  push:" not in PAGES_HEADER
   and field(J_PAGES["site-links"], "needs") == "site"
   and any("node tools/linkcheck.mjs" in l for l in J_PAGES["site-links"])
   and any("steps.deploy.outputs.page_url" in l for l in J_PAGES["site"]), J_PAGES.keys())

CI_WF = (ROOT / ".github/workflows/ci.yml").read_text(encoding="utf-8")
J_CI = jobs(".github/workflows/ci.yml")
ok("ci · ci.yml enables workflow_call and requires all check jobs in check",
   "workflow_call:" in CI_WF
   and field(J_CI["check"], "needs") == "[gate, build, node, timed, shards, examples, cli, embed, browser, outcomes, bench, docs, compat, a11y]", field(J_CI.get("check", []), "needs"))

bv = subprocess.run(["node", "tools/bump-version.mjs", "--check"], cwd=ROOT, capture_output=True, text=True)
ok("version · node tools/bump-version.mjs --check exits 0", bv.returncode == 0, bv.stdout + bv.stderr)

# ---------- the diff Action's comment step (action.yml) ----------
A, B, M = "a" * 40, "b" * 40, "c" * 40
cond, COMMENT = step("action.yml", "comment")
ok("action · the comment step runs after a failed diff too (only a cancelled run skips it)", cond == "${{ !cancelled() }}", cond)
MARK = "<!-- umlimator-diff -->"


def comment(state, head, changed="1", diff="success", fork="false", summary="### Map changes\n\n- adds Payments queue\n", fail="", delay=0):
    d = Path(tempfile.mkdtemp(dir=tmp))
    if summary is not None:
        (d / "summary.md").write_text(f"{MARK}\n{summary}")
    env = {"STATE": str(state), "GH_TOKEN": "t", "COMMENT": "true", "CHANGED": changed, "DIFF": diff, "SUMMARY": str(d / "summary.md"),
           "PICTURES": "", "PR": "7", "HEAD": head, "FORK": fork, "RUN": "https://github.com/o/r/actions/runs/9", "GITHUB_REPOSITORY": "o/r",
           "GITHUB_SHA": "f" * 40, "GITHUB_STEP_SUMMARY": str(d / "job.md"), "GH_FAIL": fail, "STUB_DELAY": str(delay)}
    return bash(COMMENT, env, d)


def bodies(state):
    return [json.loads(f.read_text())["body"] for f in sorted((state / "comments").glob("*.json"), key=lambda f: int(f.stem))]


s = fresh()
(s / "head").write_text(A)
r = comment(s, A)
b = bodies(s)
ok("action · the comment starts with its marker and names its commit, in words and for a script (action-comment#4)",
   r[0] == 0 and len(b) == 1 and b[0].startswith(MARK + "\n") and "aaaaaaa" in b[0] and f"<!-- umlimator-diff-sha: {A} -->" in b[0], (r, b))

s = fresh()
(s / "head").write_text(B)  # two quick pushes: both runs start once B is the pull request's head
runs = [threading.Thread(target=comment, args=(s, h), kwargs={"delay": 0.5}) for h in (A, B)]
[t.start() for t in runs]
[t.join() for t in runs]
b = bodies(s)
ok("action · two runs at once: only the run for the pull request's head comments, so there is one comment, about that head (action-comment#1)",
   len(b) == 1 and f"umlimator-diff-sha: {B}" in b[0], b)

s = fresh()
(s / "head").write_text(B)
for i, body in enumerate([f"{MARK}\nold", f"{MARK}\nolder"], 1):  # two the bot posted at once, before this fix
    (s / "comments" / f"{i}.json").write_text(json.dumps({"user": "Bot", "body": body}))
(s / "comments" / "3.json").write_text(json.dumps({"user": "User", "body": f"{MARK}\na person's"}))
comment(s, B)
b = bodies(s)
ok("action · every comment the bot left is updated, so a second one is never left stale; a person's is never touched",
   len(b) == 3 and all(f"umlimator-diff-sha: {B}" in x for x in b[:2]) and b[2] == f"{MARK}\na person's", b)

s = fresh()
(s / "head").write_text(B)
r = comment(s, A)
ok("action · a run for an older commit writes nothing: the pull request's head is newer", r[0] == 0 and bodies(s) == [] and B in r[1], r)

s = fresh()
(s / "head").write_text(A)
(s / "comments" / "1.json").write_text(json.dumps({"user": "Bot", "body": f"{MARK}\nold"}))
r = comment(s, A, fail="list")
ok("action · the comments can't be read: no second comment is posted, and the run says so (action-comment#2)",
   r[0] == 0 and len(bodies(s)) == 1 and "::warning::" in r[1], r)
r = comment(s, A, fail="head")
ok("action · the pull request's head can't be read: nothing is written, and the run says so",
   r[0] == 0 and bodies(s) == [f"{MARK}\nold"] and "::warning::" in r[1], r)

s = fresh()
(s / "head").write_text(A)
r = comment(s, A, fail="write")
ok("action · a write refused on the repository's own pull request names the cause and the permission it needs, not a fork (action-comment#3)",
   r[0] == 0 and "::warning::" in r[1] and "HTTP 403" in r[1] and "pull-requests: write" in r[1] and "fork" not in r[1], r)
r = comment(s, A, fail="long")
ok("action · a write refused for another reason (a body too long) says that reason, not the permission (audit 2)",
   r[0] == 0 and "::warning::" in r[1] and "too long" in r[1] and "pull-requests: write" not in r[1], r)
r = comment(s, A, fail="write", fork="true")
ok("action · on a fork's pull request it is the read-only token, and a notice says so", r[0] == 0 and "::notice::" in r[1] and "fork" in r[1], r)

s = fresh()
(s / "head").write_text(A)
(s / "comments" / "1.json").write_text(json.dumps({"user": "Bot", "body": f"{MARK}\nfor the last push"}))
r = comment(s, A, changed="", diff="failure", summary=None)
b = bodies(s)
ok("action · the diff fails: the comment says so for this commit, with the run's link, instead of showing the last push's map (action-comment#4)",
   r[0] == 0 and len(b) == 1 and b[0].startswith(MARK) and "aaaaaaa" in b[0] and "failed" in b[0] and "actions/runs/9" in b[0], (r, b))

s = fresh()
(s / "head").write_text(A)
r = comment(s, A, changed="0")
ok("action · no map changed and nothing said before: nothing is posted", r[0] == 0 and bodies(s) == [], r)

# ---------- the diff Action's diff step (action.yml): stable by default (layout-flow.md section 12 step 14) ----------
_, DIFF = step("action.yml", "diff")
act = tmp / "action"
act.mkdir()
(act / "umlimator.py").write_text("import json, os, sys\nopen(os.environ['ARGS'], 'w').write(json.dumps(sys.argv[1:]))\nprint('[]')\n")
repo = tmp / "pr"
repo.mkdir()
for k in (1, 2):  # a merge commit's checkout: HEAD^1 is there, so nothing is fetched
    subprocess.run([real_git, "-C", str(repo), "-c", "user.name=t", "-c", "user.email=t@example.invalid", *(["init", "-q"] if k == 1 else []),
                    *([] if k == 1 else ["commit", "-q", "--allow-empty", "-m", "c2"])], check=True, capture_output=True)
    if k == 1:
        subprocess.run([real_git, "-C", str(repo), "-c", "user.name=t", "-c", "user.email=t@example.invalid", "commit", "-q", "--allow-empty", "-m", "c1"],
                       check=True, capture_output=True)


def diff_step(stable):
    d = Path(tempfile.mkdtemp(dir=tmp))
    env = {"STATE": str(fresh()), "MODELS": "*.json", "STABLE": stable, "OUT": str(d / "out"), "GITHUB_ACTION_PATH": str(act), "GITHUB_OUTPUT": str(d / "gho"),
           "GITHUB_SHA": "f" * 40, "ARGS": str(d / "args.json")}
    r = bash(DIFF, env, repo)
    return r, json.loads((d / "args.json").read_text()) if (d / "args.json").is_file() else None


r_on, a_on = diff_step("true")
r_off, a_off = diff_step("false")
ok("action · stable is on by default: the input's default is \"true\", and the diff step passes --stable; \"false\" passes --no-stable",
   re.search(r'^  stable:\n(?:    .*\n)*?    default: "true"$', (ROOT / "action.yml").read_text(encoding="utf-8"), re.M) is not None
   and r_on[0] == 0 and a_on and "--stable" in a_on and "--no-stable" not in a_on
   and r_off[0] == 0 and a_off and "--no-stable" in a_off and "--stable" not in a_off, (r_on, a_on, r_off, a_off))

ok("action · the comment step's FORK compares the head repository with this one (a fork's own pull request is no fork here)",
   "        FORK: ${{ github.event.pull_request.head.repo.full_name != github.repository }}\n" in (ROOT / "action.yml").read_text(encoding="utf-8"))

# ---------- the diff Action's evidence step (action.yml): each map model's source citations against the checkout ----------
econd, EVIDENCE = step("action.yml", "evidence")
ev_repo = tmp / "evidence-repo"
(ev_repo / "src").mkdir(parents=True)
(ev_repo / "src" / "api.js").write_text("one\ntwo\n")
(ev_repo / "package.json").write_text('{"name": "not a model"}')
(ev_repo / "map.json").write_text(json.dumps({"nodes": [{"id": "a", "source": [{"path": "src/api.js", "lines": 2, "anchor": "two"}, "src/gone.js"]}],
                                              "views": [{"id": "v", "nodeIds": ["a"]}]}))
subprocess.run([real_git, "-C", str(ev_repo), "init", "-q"], check=True, capture_output=True)
subprocess.run([real_git, "-C", str(ev_repo), "add", "-A"], check=True, capture_output=True)


def evidence_step(mode, repo=ev_repo, workspace=None, report=False):
    d = Path(tempfile.mkdtemp(dir=tmp))
    env = {"STATE": str(fresh()), "MODELS": "*.json", "MODE": mode, "OUT": str(d / "ev"), "GITHUB_ACTION_PATH": str(ROOT), "GITHUB_OUTPUT": str(d / "gho"), "GITHUB_ACTIONS": "true",
           "GITHUB_WORKSPACE": str(workspace or repo)}
    r = bash(EVIDENCE, env, repo)
    md = (d / "ev.md").read_text() if (d / "ev.md").is_file() else None
    if report:
        return r, json.loads((d / "ev.json").read_text()) if (d / "ev.json").is_file() else None
    return r, (d / "gho").read_text() if (d / "gho").is_file() else "", md


r_rep, out_rep, md_rep = evidence_step("report")
r_str, out_str, _ = evidence_step("strict")
r_bad, _, _ = evidence_step("loud")
ok("action · the evidence step runs after a failed diff too, unless evidence is \"false\"; its default is \"report\"",
   econd == "${{ !cancelled() && inputs.evidence != 'false' }}"
   and re.search(r'^  evidence:\n(?:    .*\n)*?    default: report$', (ROOT / "action.yml").read_text(encoding="utf-8"), re.M) is not None, econd)
ok("action · evidence \"report\" checks every tracked map model the pathspecs match (no other JSON), annotates and writes the comment's section, and passes",
   r_rep[0] == 0 and "failed=1" in out_rep and "::warning file=map.json" in r_rep[1] and md_rep and "### Code evidence" in md_rep
   and "`src/gone.js` - missing" in md_rep and "package.json" not in r_rep[1], (r_rep, out_rep, md_rep))
ok("action · evidence \"strict\" fails the step on a citation that no longer holds, with an error annotation; another value is refused",
   r_str[0] == 1 and "failed=1" in out_str and "::error file=map.json" in r_str[1] and r_bad[0] == 1 and "evidence is report, strict or false" in r_bad[1], (r_str, r_bad))
# The root of every citation is the workspace, handed to the step in its environment. A pull request chooses the files of
# the checkout, and git answers from files: a folder holding HEAD, config, objects and refs is a repository to git, whose
# core.worktree names any folder of the runner as its top. Asked for the top from a model in that folder, git gave the
# folder above the workspace, and the step said which lines of a file there hold which words
ev_empty = tmp / "evidence-elsewhere"
ev_empty.mkdir()
r_else, rep_else = evidence_step("report", workspace=ev_empty, report=True)
ok("action · the evidence step reads from $GITHUB_WORKSPACE and nowhere else: --root, from the environment, never written into the script",
   '--root "$GITHUB_WORKSPACE"' in EVIDENCE and "${{" not in EVIDENCE and r_else[0] == 0 and rep_else is not None
   and [c["status"] for c in rep_else["citations"]] == ["missing", "missing"], (r_else, rep_else))
ev_top = tmp / "evidence-runner"
ev_hostile = ev_top / "workspace"
evil = ev_hostile / "vendor" / "evil"
for f, text in ((ev_top / "leak.txt", "one\nthe runner's secret words\n"), (ev_hostile / "src" / "api.js", "one\ntwo\n"), (evil / "HEAD", "ref: refs/heads/main\n"),
                (evil / "config", f"[core]\n\trepositoryformatversion = 0\n\tbare = false\n\tworktree = {ev_top}\n"), (evil / "objects" / ".keep", ""), (evil / "refs" / ".keep", ""),
                (evil / "map.json", json.dumps({"nodes": [{"id": "a", "source": [{"path": "leak.txt", "anchor": "secret words"}, {"path": "leak.txt", "lines": 9}, "src/api.js:2"]}],
                                                "views": [{"id": "v", "nodeIds": ["a"]}]}))):
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text(text)
subprocess.run([real_git, "-C", str(ev_hostile), "init", "-q"], check=True, capture_output=True)
subprocess.run([real_git, "-C", str(ev_hostile), "add", "-A"], check=True, capture_output=True)
r_evil, rep_evil = evidence_step("report", repo=ev_hostile, report=True)
ok("action · a pull request that ships a repository of its own (HEAD, config, objects, refs: core.worktree names the runner's folder) learns nothing of a file outside the workspace",
   r_evil[0] == 0 and rep_evil is not None and [(c["model"], c["status"]) for c in rep_evil["citations"]] == [("vendor/evil/map.json", "missing"), ("vendor/evil/map.json", "missing"), ("vendor/evil/map.json", "ok")]
   and not re.search(r"is at line|lines hold|file is there|cites past the end|leak\.txt has", r_evil[1] + json.dumps(rep_evil["citations"][:2])), (r_evil, rep_evil))
s = fresh()
(s / "head").write_text(A)
ev_md = tmp / "evidence.md"
ev_md.write_text("\n### Code evidence\n\n1 of 2 citations no longer holds against this commit:\n\n- `map.json` nodes[0].source[1] (a): `src/gone.js` - missing\n")
d = Path(tempfile.mkdtemp(dir=tmp))
(d / "summary.md").write_text(f"{MARK}\n### Map changes\n\nNo map model changed.\n")
r = bash(COMMENT, {"STATE": str(s), "GH_TOKEN": "t", "COMMENT": "true", "CHANGED": "0", "DIFF": "success", "SUMMARY": str(d / "summary.md"), "EVIDENCE": str(ev_md),
                   "PICTURES": "", "PR": "7", "HEAD": A, "FORK": "false", "RUN": "https://github.com/o/r/actions/runs/9", "GITHUB_REPOSITORY": "o/r",
                   "GITHUB_SHA": "f" * 40, "GITHUB_STEP_SUMMARY": str(d / "job.md"), "GH_FAIL": "", "STUB_DELAY": "0"}, d)
b = bodies(s)
ok("action · a citation that no longer holds is commented even when no map model changed: the code moved under the map",
   r[0] == 0 and len(b) == 1 and "### Code evidence" in b[0] and "src/gone.js" in b[0], (r, b))


# a check that ended before it wrote its section is said in the comment a changed map gets; one that failed under strict
# wrote its section, and says it
def checked_comment(evidence, changed="1", checked="failure"):
    s, d = fresh(), Path(tempfile.mkdtemp(dir=tmp))
    (s / "head").write_text(A)
    if changed != "0":  # (with no map changed the diff step wrote no summary: the comment step starts one)
        (d / "summary.md").write_text(f"{MARK}\n### Map changes\n\n1 map model changed.\n")
    r = bash(COMMENT, {"STATE": str(s), "GH_TOKEN": "t", "COMMENT": "true", "CHANGED": changed, "DIFF": "success", "CHECKED": checked, "SUMMARY": str(d / "summary.md"),
                       "EVIDENCE": str(evidence), "PICTURES": "", "PR": "7", "HEAD": A, "FORK": "false", "RUN": "https://github.com/o/r/actions/runs/9",
                       "GITHUB_REPOSITORY": "o/r", "GITHUB_SHA": "f" * 40, "GITHUB_STEP_SUMMARY": str(d / "job.md"), "GH_FAIL": "", "STUB_DELAY": "0"}, d)
    return r, bodies(s)


r, b = checked_comment(tmp / "no-section.md")
ok("action · an evidence check that ended before it wrote its section is said in the comment, with its run: no section never reads as every citation holding",
   r[0] == 0 and len(b) == 1 and f"The code evidence check failed for {A[:7]}: [its run](https://github.com/o/r/actions/runs/9) says why." in b[0], (r, b))
r, b = checked_comment(tmp / "no-section.md", changed="0")
ok("action · an evidence check that ended before it wrote its section is said in a comment when no map changed and nothing was said before as well",
   r[0] == 0 and len(b) == 1 and b[0].startswith(MARK) and f"The code evidence check failed for {A[:7]}: [its run](https://github.com/o/r/actions/runs/9) says why." in b[0], (r, b))
r, b = checked_comment(tmp / "no-section.md", changed="0", checked="success")
ok("action · no map changed, the evidence check ran and found nothing, and nothing was said before: no comment", r[0] == 0 and b == [], (r, b))
r, b = checked_comment(tmp / "no-section.md", changed="0", checked="skipped")
ok("action · no map changed and the evidence check was not asked for: no comment", r[0] == 0 and b == [], (r, b))
r, b = checked_comment(ev_md)
ok("action · a strict check that failed on a citation wrote its section: the comment shows it, and does not call the check itself failed",
   r[0] == 0 and len(b) == 1 and "### Code evidence" in b[0] and "evidence check failed" not in b[0], (r, b))
long_repo = tmp / "evidence-long"
long_repo.mkdir()
(long_repo / "map.json").write_text(json.dumps({"nodes": [{"id": "a", "source": ["src/" + "x" * 300 + "/a.js:1"]}], "views": [{"id": "v", "nodeIds": ["a"]}]}))
subprocess.run([real_git, "-C", str(long_repo), "init", "-q"], check=True, capture_output=True)
subprocess.run([real_git, "-C", str(long_repo), "add", "-A"], check=True, capture_output=True)
r_long, out_long, md_long = evidence_step("report", repo=long_repo)
ok("action · a citation with a name no file system holds is one missing citation in the report and the comment: the step does not end in a traceback",
   r_long[0] == 0 and "failed=1" in out_long and md_long and "### Code evidence" in md_long and "Traceback" not in r_long[1], (r_long, out_long))

# ---------- map-repo's cli.py: local-only resolution (zero git fetch / network download) ----------
src = tmp / "src"
src.mkdir()
(src / "umlimator.py").write_text("import sys\nprint('cli ran', *sys.argv[1:])\n")
CLI = ROOT / "plugins" / "umlimator" / "skills" / "map-repo" / "scripts" / "cli.py"
cli_src = CLI.read_text(encoding="utf-8")
ok("cli.py · contains no git fetch or network download-and-run code",
   "git fetch" not in cli_src and '"fetch"' not in cli_src and "'fetch'" not in cli_src and "git clone" not in cli_src, cli_src[:400])

p_home = subprocess.run([sys.executable, str(CLI), "render"], capture_output=True, text=True,
                        env={**os.environ, "UMLIMATOR_HOME": str(src)})
ok("cli.py · UMLIMATOR_HOME resolves local umlimator.py cleanly",
   p_home.returncode == 0 and p_home.stdout == "cli ran render\n", (p_home.returncode, p_home.stdout, p_home.stderr))

cache = tmp / "cache"
(cache / "vtest").mkdir(parents=True)
(cache / "vtest" / "umlimator.py").write_text("import sys\nprint('cli cache ran', *sys.argv[1:])\n")
env_cache = {k: v for k, v in os.environ.items() if k != "UMLIMATOR_HOME"}
p_cache = subprocess.run([sys.executable, str(CLI), "check"], capture_output=True, text=True,
                         env={**env_cache, "UMLIMATOR_CLI_CACHE": str(cache), "UMLIMATOR_REF": "vtest"})
ok("cli.py · UMLIMATOR_CLI_CACHE + UMLIMATOR_REF resolves local cached umlimator.py without git",
   p_cache.returncode == 0 and p_cache.stdout == "cli cache ran check\n", (p_cache.returncode, p_cache.stdout, p_cache.stderr))

p_missing = subprocess.run([sys.executable, str(CLI), "render"], capture_output=True, text=True,
                           env={**os.environ, "UMLIMATOR_HOME": str(tmp / "missing"), "PATH": "/usr/bin:/bin"})
ok("cli.py · missing local install prints a plain message naming UMLIMATOR_HOME, PATH, and docs URL (no traceback)",
   p_missing.returncode == 1 and "Traceback" not in p_missing.stderr and "UMLIMATOR_HOME" in p_missing.stderr
   and "PATH" in p_missing.stderr and "umlimator.cyberskill.world" in p_missing.stderr, p_missing.stderr)

shutil.rmtree(tmp, ignore_errors=True)
sys.exit(1 if failed else 0)
