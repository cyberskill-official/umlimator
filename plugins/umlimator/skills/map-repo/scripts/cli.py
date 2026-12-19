#!/usr/bin/env python3
"""The umlimator CLI launcher of a umlimator skill (local installation only). The map-repo and enterprise-diagramming
skills each carry this file as scripts/cli.py, so either folder works when it is copied on its own.

Resolves a local `umlimator` installation without downloading code at runtime:
  1. UMLIMATOR_HOME (folder containing `umlimator.py`, or direct path to `umlimator.py`)
  2. UMLIMATOR_CLI_CACHE (+ optional UMLIMATOR_REF) holding `umlimator.py`
  3. The umlimator checkout this launcher is a file of: only when this script is at its own place in one,
     <root>/plugins/umlimator/skills/<skill>/scripts/cli.py, with `umlimator.py` and a package.json named
     @cyberskill/umlimator at <root>, and only when that checkout is apart from the working directory (not it, not
     inside it, not a folder that holds it, and with no folder in common below your home folder)
  4. `umlimator` or `umlimator.py` on PATH, unless it resolves inside the current working directory

UMLIMATOR_HOME, UMLIMATOR_CLI_CACHE, UMLIMATOR_REF and PATH are the user's own environment and are trusted: whoever
sets them chooses the code that runs. Nothing else is: the skill runs inside the repository it works on, which may be
hostile, so no file of that repository is ever run.

The current working directory is never searched, and a `umlimator.py` planted in it must not be executed. On Windows,
shutil.which() looks in the current directory before PATH, and a relative PATH entry does the same anywhere, so a
PATH hit under the working directory is dropped.

No folder above this script is searched either. A skill copied into a project (<repo>/.agents/skills/<skill>/, or
.claude/skills/) has that project's root among its parents, and a package.json with the umlimator name is two lines
anyone can write: a walk up would run the repository's own `umlimator.py`. Step 3 therefore looks at one folder only,
the fixed number of levels up that a real checkout puts this script at.

That place can be forged too: a repository that ships `.agents` as a symlink to its own `plugins/umlimator` makes a
skill copied into `.agents/skills/` a file at exactly that place, whatever path it is then called by, and the forged
checkout may be any subfolder of it. So step 3 takes a checkout only when it is apart from the work: not the working
directory, not a folder that holds it or lies inside it, and sharing no folder with it below your home folder. An
installed plugin or a checkout elsewhere under your home folder (~/umlimator, with the work in ~/work/app) still runs
its own umlimator.py. Working inside a umlimator checkout, or with it beside the project (~/src/umlimator and
~/src/app), set UMLIMATOR_HOME to it (`UMLIMATOR_HOME=.` at its root), as for a skill copied on its own.

What is left: a repository that looks like a checkout and is itself apart from the working directory, when an agent
runs a skill copied into it from somewhere else. With UMLIMATOR_HOME set, step 3 is never reached.

  python3 cli.py render map.json --out map.html     the page, then its layout check
  python3 cli.py check map.html                     the layout check again
  python3 cli.py stills map.html --out stills/      every view as SVG and PNG

Needs Python 3.9+, and Google Chrome or Chromium for render, check and stills.
"""
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path


def resolve_local_cli():
    home_env = os.environ.get("UMLIMATOR_HOME", "").strip()
    if home_env:
        p = Path(home_env).expanduser()
        cand = p if p.is_file() else p / "umlimator.py"
        if cand.is_file():
            return [sys.executable, str(cand)]
        return None

    cache_env = os.environ.get("UMLIMATOR_CLI_CACHE", "").strip()
    if cache_env:
        cache_dir = Path(cache_env).expanduser()
        ref = os.environ.get("UMLIMATOR_REF", "").strip()
        candidates = ([cache_dir / ref / "umlimator.py"] if ref else []) + [cache_dir / "umlimator.py"]
        for cand in candidates:
            if cand.is_file():
                return [sys.executable, str(cand)]

    root = own_checkout()
    if root:
        return [sys.executable, str(root / "umlimator.py")]

    cwd = Path.cwd().resolve()
    for exe in ("umlimator", "umlimator.py"):
        found = shutil.which(exe)
        if found and not is_within(Path(found).resolve(), cwd):
            return [sys.executable, found] if found.endswith(".py") else [found]

    return None


def own_checkout():
    """The root of the umlimator checkout this script is a file of, or None. A checkout keeps it at exactly
    <root>/plugins/umlimator/skills/<skill>/scripts/cli.py: that one folder is looked at, never the folders above.

    And only a checkout that is apart from the work. The working directory is in the repository being worked on, and no
    path tells a real checkout from a repository that looks like one: it can ship `.agents` as a symlink to its own
    `plugins/umlimator`, so that a skill copied into `.agents/skills/` is a file at the checkout's place, and it can keep
    that forged checkout in a subfolder. Where the repository is cannot be forged by it, so the checkout is refused when
    it is the working directory, holds it or lies inside it, and when the two share any folder below your home folder
    (the repository's top may be any folder above the working directory, short of that)."""
    here = Path(__file__).resolve()
    scripts, skill = here.parent, here.parent.parent
    if here.name != "cli.py" or scripts.name != "scripts" or [p.name for p in list(skill.parents)[:3]] != ["skills", "umlimator", "plugins"]:
        return None
    root = skill.parents[3]
    if not (root / "umlimator.py").is_file() or not is_umlimator_checkout(root):
        return None
    work = working_folders()
    if not work:
        return None
    cwd, through = work
    if is_within(cwd, root) or is_within(root, cwd) or any(is_within(p, root) for p in through):
        return None
    if any(share_a_project(root, folder) for folder in (cwd, *through)):
        return None
    return root


def share_a_project(a, b):
    """True when two folders have a folder in common that may be a project's: any but the top of the file system, your
    home folder and the folders above it."""
    try:
        common = Path(os.path.commonpath([str(a), str(b)]))
    except ValueError:  # two drives
        return False
    if common == Path(common.anchor):
        return False
    try:
        return not is_within(Path.home().resolve(), common)
    except (OSError, RuntimeError):  # no home folder to tell by
        return True


def working_folders():
    """(the working directory with every symlink followed, the folders the shell reached it through), or None when it
    cannot be read. The shell's own name for it (PWD) keeps the symlinks a `cd` went through: each folder of that path
    is followed on its own, so a working directory entered through a link inside a repository counts as inside it."""
    try:
        cwd = Path.cwd().resolve()
        pwd = os.environ.get("PWD", "")
        if not (os.path.isabs(pwd) and os.path.samefile(pwd, cwd)):
            return cwd, []
        shell = Path(os.path.normpath(pwd))
        return cwd, [p.resolve() for p in (shell, *shell.parents)]
    except (OSError, ValueError, RuntimeError):
        return None


def is_umlimator_checkout(folder):
    """True when folder holds the umlimator package.json (the marker of a real checkout or install)."""
    try:
        with open(folder / "package.json", encoding="utf-8") as fh:
            return json.load(fh).get("name") == "@cyberskill/umlimator"
    except (OSError, ValueError, AttributeError):
        return False


def is_within(path, folder):
    try:
        path.relative_to(folder)
        return True
    except ValueError:
        return False


def main():
    cmd = resolve_local_cli()
    if not cmd:
        sys.exit(
            "umlimator CLI is not installed locally. Install umlimator (https://umlimator.cyberskill.world/) "
            "and put `umlimator` on PATH or set UMLIMATOR_HOME to a folder containing umlimator.py. "
            "A umlimator checkout that holds the working directory, lies inside it or shares a project folder "
            "with it is never run on its own: set UMLIMATOR_HOME to it."
        )
    sys.exit(subprocess.run([*cmd, *sys.argv[1:]]).returncode)


if __name__ == "__main__":
    main()
