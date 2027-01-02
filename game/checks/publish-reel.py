#!/usr/bin/env python3
"""Clean-worktree Window/Reel artifact publisher (protected path, stdlib only).

Publishes validated Reel PNG + manifest captures into `<tag>/` on an orphan archive
branch (default `archive/reels`), never touching the caller's working tree and never
calling `gh` or `gh release upload` (blocked in offline cloud VMs; see studio-os/PLATFORM.md).

Defaults to DRY RUN; pass `--apply` to create a local commit inside a temp worktree,
and `--push` to additionally push the archive branch to `origin`.

Usage:
  python3 game/checks/publish-reel.py <reel_dir> --tag <TAG> [--branch archive/reels] [--repo .] [--replace] [--apply] [--push]
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

BRANCH_RE = re.compile(r"^archive/[a-zA-Z0-9_-]+(?:/[a-zA-Z0-9_-]+)*$")
TAG_RE = re.compile(r"^[a-zA-Z0-9._-]+$")
ALLOWED_EXTS = {".png", ".json", ".md"}
FORBIDDEN_SEGMENTS = {
    "node_modules",
    ".git",
    "__pycache__",
    ".venv",
    ".motion_tmp",
    "dist",
    "tmp",
}
PNG_MAGIC = b"\x89PNG\r\n\x1a\n"
MAX_FILE_BYTES = 2 * 1024 * 1024
MAX_TOTAL_BYTES = 16 * 1024 * 1024


def fail(msg: str, code: int = 1) -> None:
    print(f"[publish-reel] REFUSED: {msg}", file=sys.stderr)
    raise SystemExit(code)


def validate_branch_and_tag(branch: str, tag: str) -> None:
    if (
        not BRANCH_RE.match(branch)
        or ".." in branch
        or any(seg.startswith(".") or seg.endswith(".lock") for seg in branch.split("/"))
    ):
        fail(f"refused branch '{branch}' (must match ^archive/[a-zA-Z0-9_-]+(?:/[a-zA-Z0-9_-]+)*$ with no '.' prefix or '.lock')")
    if not TAG_RE.match(tag) or tag in (".", "..") or ".." in tag:
        fail(f"refused tag '{tag}' (must match ^[a-zA-Z0-9._-]+$)")


def validate_and_collect_files(reel_dir: Path) -> list[tuple[Path, str, int, str]]:
    if reel_dir.is_symlink():
        fail(f"symlink refused at reel_dir '{reel_dir}'")
    reel_dir = reel_dir.resolve()
    if not reel_dir.is_dir():
        fail(f"reel_dir is not a directory: '{reel_dir}'")

    collected: list[tuple[Path, str, int, str]] = []
    total_bytes = 0
    seen_rel: set[str] = set()

    # Walk with followlinks=False so symlinks are always detected explicitly.
    for entry in sorted(reel_dir.rglob("*")):
        rel = entry.relative_to(reel_dir)
        parts = rel.parts
        for part in parts:
            if part in FORBIDDEN_SEGMENTS:
                fail(f"forbidden path segment '{part}' in '{rel.as_posix()}'")
            if part.startswith("."):
                fail(f"forbidden dotfile/hidden path '{part}' in '{rel.as_posix()}'")
        if entry.is_symlink():
            fail(f"symlink refused at '{rel.as_posix()}'")
        if entry.is_dir():
            continue
        if not entry.is_file():
            fail(f"non-regular file refused at '{rel.as_posix()}'")

        ext = entry.suffix.lower()
        if ext not in ALLOWED_EXTS:
            fail(f"forbidden extension '{ext or '<none>'}' on '{rel.as_posix()}' (allowed: {sorted(ALLOWED_EXTS)})")

        data = entry.read_bytes()
        size = len(data)
        if size > MAX_FILE_BYTES:
            fail(f"file '{rel.as_posix()}' ({size} bytes) exceeds 2 MiB limit ({MAX_FILE_BYTES} bytes)")
        if ext == ".png" and not data.startswith(PNG_MAGIC):
            fail(f"invalid PNG magic bytes on '{rel.as_posix()}'")

        total_bytes += size
        if total_bytes > MAX_TOTAL_BYTES:
            fail(f"total reel payload ({total_bytes} bytes) exceeds 16 MiB limit ({MAX_TOTAL_BYTES} bytes)")

        rel_posix = rel.as_posix()
        seen_rel.add(rel_posix)
        digest = hashlib.sha256(data).hexdigest()[:12]
        collected.append((entry, rel_posix, size, digest))

    if "manifest.json" not in seen_rel:
        fail("missing manifest.json in reel_dir")

    manifest_path = reel_dir / "manifest.json"
    try:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    except Exception as exc:
        fail(f"invalid manifest.json: {exc}")

    if not isinstance(manifest, dict):
        fail("manifest.json must be a JSON object")
    if manifest.get("burnedInHeaders") is not False:
        fail(f"manifest.json must declare burnedInHeaders: false (got {manifest.get('burnedInHeaders')!r})")

    captures = manifest.get("captures")
    if not isinstance(captures, list) or len(captures) == 0:
        fail("manifest.json must contain a non-empty 'captures' array")
    for idx, cap in enumerate(captures):
        if not isinstance(cap, dict) or not isinstance(cap.get("file"), str) or not cap["file"]:
            fail(f"manifest.json captures[{idx}] missing valid 'file'")
        cap_file = cap["file"]
        if cap_file not in seen_rel:
            fail(f"manifest.json references missing file '{cap_file}'")

    return collected


def git(cwd: Path, *args: str, check: bool = True) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        ["git", *args],
        cwd=str(cwd),
        capture_output=True,
        text=True,
        check=check,
    )


def publish_to_worktree(
    repo_dir: Path,
    branch: str,
    tag: str,
    files: list[tuple[Path, str, int, str]],
    replace: bool,
    push: bool,
) -> str:
    has_origin = git(repo_dir, "remote", "get-url", "origin", check=False).returncode == 0
    has_remote_branch = False
    if has_origin:
        remote_check = git(repo_dir, "ls-remote", "--heads", "origin", branch, check=False)
        if remote_check.returncode != 0:
            if push:
                fail(f"git ls-remote origin {branch} failed: {remote_check.stderr.strip()}")
            print(
                f"[publish-reel] WARNING: git ls-remote origin {branch} failed ({remote_check.stderr.strip()}); using local refs only.",
                file=sys.stderr,
            )
        else:
            has_remote_branch = bool(remote_check.stdout.strip())
            if has_remote_branch:
                git(repo_dir, "fetch", "-q", "origin", f"{branch}:refs/remotes/origin/{branch}")
    elif push:
        fail("cannot --push: repository has no 'origin' remote")

    local_ref = git(repo_dir, "show-ref", "--verify", f"refs/heads/{branch}", check=False)
    has_local_branch = local_ref.returncode == 0

    if has_local_branch and has_remote_branch:
        is_anc = git(
            repo_dir,
            "merge-base",
            "--is-ancestor",
            f"refs/heads/{branch}",
            f"refs/remotes/origin/{branch}",
            check=False,
        )
        if is_anc.returncode != 0:
            fail(
                f"local branch '{branch}' has unpushed commits not contained in 'origin/{branch}'; "
                "reconcile before publishing (refusing to reset local branch)"
            )

    with tempfile.TemporaryDirectory(prefix="sg-publish-reel-") as tmp:
        wt_dir = Path(tmp) / "wt"
        created_wt = False
        try:
            if has_remote_branch:
                git(repo_dir, "worktree", "add", "-q", "--detach", str(wt_dir), f"refs/remotes/origin/{branch}")
                created_wt = True
                git(wt_dir, "checkout", "-q", "-B", branch, f"refs/remotes/origin/{branch}")
            elif has_local_branch:
                git(repo_dir, "worktree", "add", "-q", str(wt_dir), branch)
                created_wt = True
            else:
                git(repo_dir, "worktree", "add", "-q", "--detach", str(wt_dir), "HEAD")
                created_wt = True
                git(wt_dir, "checkout", "-q", "--orphan", branch)
                git(wt_dir, "rm", "-rf", "--ignore-unmatch", "-q", ".")

            tag_dir = wt_dir / tag
            if tag_dir.exists():
                if not replace:
                    fail(f"archive path '{tag}/' already exists on '{branch}' (pass --replace to overwrite)")
                shutil.rmtree(tag_dir)

            for src, rel_posix, _size, _digest in files:
                dst = tag_dir / rel_posix
                dst.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(src, dst)

            git(wt_dir, "add", "--", tag)

            raw_status = git(wt_dir, "status", "--porcelain", "-uall", "-z").stdout
            tokens = [t for t in raw_status.split("\0") if t]
            idx = 0
            while idx < len(tokens):
                entry = tokens[idx]
                xy = entry[:2]
                path_part = entry[3:]
                idx += 1
                if ("R" in xy or "C" in xy) and idx < len(tokens):
                    path_part = tokens[idx]
                    idx += 1
                if "node_modules" in Path(path_part).parts:
                    fail(f"post-stage audit found node_modules in '{path_part}'")
                if not (path_part == tag or path_part.startswith(f"{tag}/")):
                    fail(f"post-stage audit found unexpected path outside '{tag}/': '{path_part}'")

            ls_files = git(wt_dir, "ls-files", "-s", "-z").stdout.split("\0")
            for entry in ls_files:
                if not entry:
                    continue
                meta, path_part = entry.split("\t", 1)
                mode = meta.split()[0]
                if mode == "120000":
                    fail(f"post-stage audit found symlink mode 120000 at '{path_part}'")
                if "node_modules" in Path(path_part).parts:
                    fail(f"post-stage audit found tracked node_modules at '{path_part}'")

            staged_diff = git(wt_dir, "diff", "--cached", "--quiet", check=False)
            if staged_diff.returncode == 0:
                print(f"[publish-reel] No changes for '{tag}/' on '{branch}'.")
                return git(wt_dir, "rev-parse", "HEAD").stdout.strip()

            git(wt_dir, "commit", "-q", "-m", f"archive(reel): publish {tag} ({len(files)} files)")
            commit_sha = git(wt_dir, "rev-parse", "HEAD").stdout.strip()
            print(f"[publish-reel] Committed {tag}/ to local branch '{branch}' ({commit_sha[:7]}).")

            if push:
                push_res = git(wt_dir, "push", "-u", "origin", f"HEAD:refs/heads/{branch}", check=False)
                if push_res.returncode != 0:
                    fail(
                        f"git push origin {branch} failed (proxy may restrict archive pushes; "
                        f"fallback to GitHub Actions artifact upload): {push_res.stderr.strip()}"
                    )
                print(f"[publish-reel] Pushed '{branch}' ({commit_sha[:7]}) to origin.")
            return commit_sha
        finally:
            if created_wt:
                git(repo_dir, "worktree", "remove", "--force", str(wt_dir), check=False)


def main() -> int:
    parser = argparse.ArgumentParser(description="Publish validated Reel captures to an orphan archive/* branch.")
    parser.add_argument("reel_dir", type=Path, help="Directory containing clean PNG captures and manifest.json.")
    parser.add_argument("--tag", required=True, help="Archive subdirectory name (e.g. v0.4.0-r016).")
    parser.add_argument("--branch", default="archive/reels", help="Target orphan archive branch (default: archive/reels).")
    parser.add_argument("--repo", type=Path, default=Path("."), help="Target git repository path (default: .).")
    parser.add_argument("--replace", action="store_true", help="Overwrite existing <tag>/ directory on the archive branch.")
    parser.add_argument("--apply", action="store_true", help="Create a local commit in an isolated temp worktree.")
    parser.add_argument("--push", action="store_true", help="Push the archive branch to origin (implies --apply).")
    args = parser.parse_args()

    validate_branch_and_tag(args.branch, args.tag)
    # Pass unresolved path so validate_and_collect_files detects symlinked reel_dir before resolving.
    repo_dir = args.repo.resolve()
    files = validate_and_collect_files(args.reel_dir)

    total_bytes = sum(item[2] for item in files)
    do_apply = bool(args.apply or args.push)
    mode_label = "PUSH" if args.push else ("APPLY" if do_apply else "DRY RUN")
    print(
        f"[publish-reel] {mode_label} — {len(files)} verified files ({total_bytes} bytes) "
        f"-> {args.branch}:{args.tag}/ (0 node_modules, 0 symlinks)"
    )
    for _src, rel_posix, size, digest in files:
        print(f"  - {args.tag}/{rel_posix} ({size} bytes, sha256:{digest})")

    if not do_apply:
        print("[publish-reel] Dry run complete (pass --apply to commit locally or --push to push origin).")
        return 0

    publish_to_worktree(repo_dir, args.branch, args.tag, files, args.replace, args.push)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
