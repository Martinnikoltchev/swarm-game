#!/usr/bin/env python3
"""Opaque blind-evaluation, unbiased ratchet-review, and Bradley-Terry ranking harness (protected path).

Capabilities:
1. Blind media staging (--single, --placebo, --a/--b, --both-orders):
   - Stages images (.png/.jpg/.jpeg/.webp), video (.mp4 with 'ftyp' magic check), and audio
     (.wav with 'RIFF'/'WAVE' magic check) into neutral, randomized directories under
     /tmp/studio-blind-eval/<hex>/ with zero round, version, build, manifest, or 'placebo'
     strings in paths or filenames.
   - Fails closed when Pillow (PIL) is unavailable for image staging so PNG/EXIF metadata
     stripping can never silently degrade.
   - Fails closed when --a and --b contain unshared filenames unless --allow-unshared is set.
   - Saves the unblinding key outside at /tmp/studio-blind-keys/<key_hex>.json (0700/0600).
   - Optional --dispatch writes an immutable neutral lens prompt template and appends a
     receipt record to /tmp/studio-eval-receipts/receipts.jsonl.
2. Unbiased ratchet packet staging (--ratchet):
   - Validates tripped check IDs (^[a-z0-9_.-]+$) and commit SHA (^[0-9a-f]{7,40}$).
   - Strips git commit headers and builder-rationale sections from briefs and writes ONLY
     metadata.json, brief.md, origin_main_output.txt, and candidate_output.txt into
     /tmp/studio-ratchet-review/<hex>/.
3. Anchored Bradley-Terry ranking (--bt-rank <matches.jsonl>):
   - Pure-Python iterative MM estimation with 200-sample deterministic bootstrap 95% CIs.
"""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
import json
import math
import os
from pathlib import Path
import random
import re
import secrets
import shutil
import sys

try:
    from PIL import Image
except ImportError:
    Image = None  # type: ignore[assignment]

IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp"}
VIDEO_EXTS = {".mp4"}
AUDIO_EXTS = {".wav"}
MEDIA_EXTS = IMAGE_EXTS | VIDEO_EXTS | AUDIO_EXTS

RATCHET_ID_RE = re.compile(r"^[a-z0-9_.-]+$")
SHA_LOWER_RE = re.compile(r"^[0-9a-f]{7,40}$")
SHA_ANY_RE = re.compile(r"^[0-9a-fA-F]{7,40}$")

STRIP_HEADING_RE = re.compile(
    r"^\s*#{1,6}\s+(?:builder|agent|author|implementation)?\s*(?:rationale|notes?|comments?|discussion|justification|commit\s+messages?)\b",
    re.IGNORECASE,
)
GIT_HEADER_RE = re.compile(
    r"^(?:commit\s+[0-9a-fA-F]{7,40}\b|Author:|AuthorDate:|Commit:|CommitDate:|Date:|Merge:|Signed-off-by:|Co-authored-by:|Change-Id:)",
    re.IGNORECASE,
)


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def ensure_regular_file(path: Path, label: str) -> Path:
    if path.is_symlink():
        raise ValueError(f"refusing symlink for {label}: {path}")
    if not path.is_file():
        raise ValueError(f"{label} is not a regular file: {path}")
    return path


def list_media(directory: Path) -> dict[str, Path]:
    if directory.is_symlink():
        raise ValueError(f"refusing symlink directory in evaluation input: {directory}")
    if not directory.is_dir():
        raise ValueError(f"not a directory: {directory}")
    found: dict[str, Path] = {}
    for entry in sorted(directory.iterdir()):
        if entry.is_symlink():
            raise ValueError(f"refusing symlink in evaluation input: {entry}")
        if entry.is_file() and entry.suffix.lower() in MEDIA_EXTS:
            found[entry.name] = entry
    if not found:
        raise ValueError(f"no supported media files found in: {directory}")
    return found


def validate_mp4_magic(src: Path) -> None:
    with src.open("rb") as fh:
        header = fh.read(12)
    if len(header) < 8 or header[4:8] != b"ftyp":
        raise ValueError(f"invalid MP4 magic bytes (expected 'ftyp' at offset 4): {src.name}")


def validate_wav_magic(src: Path) -> None:
    with src.open("rb") as fh:
        header = fh.read(12)
    if len(header) < 12 or header[0:4] != b"RIFF" or header[8:12] != b"WAVE":
        raise ValueError(f"invalid WAV magic bytes (expected 'RIFF'..'WAVE'): {src.name}")


def copy_clean_image(src: Path, dst: Path) -> None:
    """Copies pixel bytes cleanly, stripping PNG text chunks / EXIF metadata via Pillow (fail-closed)."""
    if Image is None:
        raise RuntimeError(
            "Pillow (PIL) is required to strip image metadata safely; refusing unstripped image copy."
        )
    ext = src.suffix.lower()
    with Image.open(src) as im:
        clean = im.copy()
        clean.info = {}
        fmt = "PNG" if ext == ".png" else ("JPEG" if ext in {".jpg", ".jpeg"} else "WEBP")
        if fmt == "JPEG" and clean.mode not in ("RGB", "L"):
            clean = clean.convert("RGB")
        clean.save(dst, format=fmt)


def copy_clean_media(src: Path, dst: Path) -> None:
    """Copies verified non-image media bytes to a fresh file without source mtime/mode/xattrs."""
    ext = src.suffix.lower()
    if ext in VIDEO_EXTS:
        validate_mp4_magic(src)
    elif ext in AUDIO_EXTS:
        validate_wav_magic(src)
    else:
        raise ValueError(f"unsupported media extension: {ext}")
    shutil.copyfile(src, dst)


def copy_staged_media(files: dict[str, Path], names: list[str], dst: Path) -> tuple[dict[str, str], dict[str, int]]:
    dst.mkdir(parents=True, exist_ok=True)
    mapping: dict[str, str] = {}
    counts = {"images": 0, "videos": 0, "audios": 0}
    for orig_name in names:
        src = files[orig_name]
        ext = src.suffix.lower()
        if ext in IMAGE_EXTS:
            counts["images"] += 1
            opaque_name = f"frame_{counts['images']:02d}{ext}"
            copy_clean_image(src, dst / opaque_name)
        elif ext in VIDEO_EXTS:
            counts["videos"] += 1
            opaque_name = f"clip_{counts['videos']:02d}{ext}"
            copy_clean_media(src, dst / opaque_name)
        elif ext in AUDIO_EXTS:
            counts["audios"] += 1
            opaque_name = f"audio_{counts['audios']:02d}{ext}"
            copy_clean_media(src, dst / opaque_name)
        else:
            raise ValueError(f"unsupported file type: {src.name}")
        mapping[opaque_name] = orig_name
    return mapping, counts


def ensure_pil_for_media(files: dict[str, Path], names: list[str]) -> None:
    has_images = any(files[name].suffix.lower() in IMAGE_EXTS for name in names)
    if has_images and Image is None:
        raise RuntimeError(
            "Pillow (PIL) is required for image modes so PNG/EXIF metadata stripping cannot silently degrade."
        )


def write_secure_key(key_root: Path, key_path: Path, payload: dict) -> None:
    key_root.mkdir(parents=True, exist_ok=True, mode=0o700)
    if key_root.stat().st_uid == os.getuid():
        os.chmod(key_root, 0o700)
    fd = os.open(key_path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as fh:
        json.dump(payload, fh, indent=2)
        fh.write("\n")


def write_dispatch_artifacts(
    receipt_root: Path,
    eval_token: str,
    eval_dir: Path,
    is_pair: bool,
    staged_names: list[str],
    receipt_mode: str,
    head_sha: str | None,
    seed_set: str | None,
) -> tuple[Path, Path]:
    receipt_root.mkdir(parents=True, exist_ok=True)
    prompt_path = receipt_root / f"prompt_{eval_token}.txt"
    receipt_path = receipt_root / "receipts.jsonl"

    lines = [
        "# Blind Evaluation Lens (Immutable Dispatch Template)",
        f"Evidence root: {eval_dir}",
        "",
        "Rules:",
        "- Inspect ONLY the staged files listed below under the evidence root.",
        "- Do NOT inspect repository internals, git history, specs, or logs.",
        "- Step 1 (Observation-First): list raw visual/motion/audio facts observed in each file.",
    ]
    if is_pair:
        lines.extend(
            [
                "- Step 2 (Pass 1 — Q-Floor & Differential Regression Check): compare alpha/ vs beta/.",
                "  Classify issues strictly as BLOCKER_REGRESSION, COHESION_SEAM, or POLISH_NOTE.",
                "- Step 3 (Pass 2 — N-Spike & Winner): identify the strongest 5-second hook (or NONE)",
                "  and declare an explicit winner: alpha | beta | tie.",
                "",
                "Staged pairs (identical filenames under alpha/ and beta/):",
            ]
        )
        for name in staged_names:
            lines.append(f"- alpha/{name} vs beta/{name}")
    else:
        lines.extend(
            [
                "- Step 2 (Pass 1 — Q-Floor Audit): classify defects strictly as BLOCKER_REGRESSION,",
                "  COHESION_SEAM, or POLISH_NOTE.",
                "- Step 3 (Pass 2 — N-Spike): evaluate the 5-second hook (or NONE) and distinctness.",
                "",
                "Staged files:",
            ]
        )
        for name in staged_names:
            lines.append(f"- {name}")

    prompt_text = "\n".join(lines) + "\n"
    fd = os.open(prompt_path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o444)
    with os.fdopen(fd, "w", encoding="utf-8") as fh:
        fh.write(prompt_text)

    receipt = {
        "eval_token": eval_token,
        "mode": receipt_mode,
        "head_sha": head_sha,
        "seed_set": seed_set,
        "timestamp_utc": utc_now_iso(),
    }
    with receipt_path.open("a", encoding="utf-8") as fh:
        fh.write(json.dumps(receipt, separators=(",", ":")) + "\n")

    return prompt_path, receipt_path


def stage_one_pair(
    eval_root: Path,
    key_root: Path,
    media_a: dict[str, Path],
    dir_a: Path,
    label_a: str,
    media_b: dict[str, Path],
    dir_b: Path,
    label_b: str,
    common: list[str],
    dropped_unshared: list[str],
    kind: str,
    swap: bool,
    dispatch: bool,
    receipt_root: Path,
    head_sha: str | None,
    seed_set: str | None,
    extra_key_fields: dict | None = None,
) -> tuple[dict, list[Path]]:
    eval_token = secrets.token_hex(6)
    key_token = secrets.token_hex(6)
    eval_dir = eval_root / eval_token
    key_path = key_root / f"{key_token}.json"
    created: list[Path] = []

    if swap:
        alpha_src = (media_b, dir_b, label_b)
        beta_src = (media_a, dir_a, label_a)
    else:
        alpha_src = (media_a, dir_a, label_a)
        beta_src = (media_b, dir_b, label_b)

    eval_root.mkdir(parents=True, exist_ok=True)
    eval_dir.mkdir(parents=True, exist_ok=False)
    created.append(eval_dir)

    frame_map, counts = copy_staged_media(alpha_src[0], common, eval_dir / "alpha")
    copy_staged_media(beta_src[0], common, eval_dir / "beta")

    key: dict = {
        "eval_token": eval_token,
        "mode": kind,
        "alpha": {"label": alpha_src[2], "source": str(alpha_src[1].resolve())},
        "beta": {"label": beta_src[2], "source": str(beta_src[1].resolve())},
        "dropped_unshared": dropped_unshared,
        "counts": counts,
        "frames": frame_map,
    }
    if extra_key_fields:
        key.update(extra_key_fields)

    write_secure_key(key_root, key_path, key)
    created.append(key_path)

    result: dict = {
        "eval_dir": str(eval_dir),
        "frame_count": len(frame_map),
        "counts": counts,
        "dropped_unshared_count": len(dropped_unshared),
        "key_path": str(key_path),
    }

    if dispatch:
        prompt_path, receipt_path = write_dispatch_artifacts(
            receipt_root=receipt_root,
            eval_token=eval_token,
            eval_dir=eval_dir,
            is_pair=True,
            staged_names=list(frame_map.keys()),
            receipt_mode=kind,
            head_sha=head_sha,
            seed_set=seed_set,
        )
        created.append(prompt_path)
        result["prompt_path"] = str(prompt_path)
        result["receipt_path"] = str(receipt_path)

    return result, created


def sanitize_ratchet_brief(raw_text: str) -> str:
    """Strips HTML comments, git commit message headers, and builder rationale sections."""
    no_html_comments = re.sub(r"<!--.*?-->", "", raw_text, flags=re.DOTALL)
    out_lines: list[str] = []
    skipping_section = False
    skip_level = 0
    for line in no_html_comments.splitlines():
        heading_match = re.match(r"^\s*(#{1,6})\s+", line)
        if heading_match:
            level = len(heading_match.group(1))
            if STRIP_HEADING_RE.match(line):
                skipping_section = True
                skip_level = level
                continue
            if skipping_section and level <= skip_level:
                skipping_section = False
        if skipping_section:
            continue
        if GIT_HEADER_RE.match(line):
            continue
        out_lines.append(line)
    cleaned = "\n".join(out_lines).strip()
    return (cleaned + "\n") if cleaned else "(empty brief after sanitization)\n"


def run_ratchet_mode(args: argparse.Namespace) -> int:
    if not args.tripped:
        raise ValueError("--ratchet requires --tripped <id1,id2>")
    if not args.sha:
        raise ValueError("--ratchet requires --sha <hex>")
    if args.main_out is None or args.cand_out is None:
        raise ValueError("--ratchet requires both --main-out and --cand-out")

    raw_ids = args.tripped.split(",")
    tripped_ids: list[str] = []
    for raw_id in raw_ids:
        if not raw_id or not RATCHET_ID_RE.match(raw_id):
            raise ValueError(
                f"invalid tripped check ID '{raw_id}': each ID must match ^[a-z0-9_.-]+$"
            )
        tripped_ids.append(raw_id)

    if not SHA_LOWER_RE.match(args.sha):
        raise ValueError(f"invalid commit SHA '{args.sha}': must match ^[0-9a-f]{{7,40}}$")

    main_out_path = ensure_regular_file(args.main_out, "--main-out")
    cand_out_path = ensure_regular_file(args.cand_out, "--cand-out")
    feat_path = ensure_regular_file(args.feat, "--feat") if args.feat is not None else None

    packet_token = secrets.token_hex(6)
    args.ratchet_root.mkdir(parents=True, exist_ok=True)
    packet_dir = args.ratchet_root / packet_token
    packet_dir.mkdir(parents=True, exist_ok=False)

    try:
        metadata = {
            "tripped_check_ids": tripped_ids,
            "commit_sha": args.sha,
        }
        (packet_dir / "metadata.json").write_text(
            json.dumps(metadata, indent=2) + "\n", encoding="utf-8"
        )
        if feat_path is not None:
            raw_brief = feat_path.read_text(encoding="utf-8", errors="replace")
            brief_text = sanitize_ratchet_brief(raw_brief)
        else:
            brief_text = "(no brief provided)\n"
        (packet_dir / "brief.md").write_text(brief_text, encoding="utf-8")
        shutil.copyfile(main_out_path, packet_dir / "origin_main_output.txt")
        shutil.copyfile(cand_out_path, packet_dir / "candidate_output.txt")
    except Exception:
        if packet_dir.exists():
            shutil.rmtree(packet_dir)
        raise

    print(
        json.dumps(
            {
                "packet_dir": str(packet_dir),
                "tripped_check_ids": tripped_ids,
                "commit_sha": args.sha,
            }
        )
    )
    return 0


def fit_bradley_terry_mm(
    players: list[str],
    matches: list[tuple[int, int, str]],
    prior_weight: float = 0.5,
    max_iter: int = 200,
    tol: float = 1e-9,
) -> list[float]:
    """Iterative MM Bradley-Terry MAP solver with weak symmetric anchor at strength 1.0."""
    n = len(players)
    wins = [prior_weight * 0.5] * n
    pair_counts: list[dict[int, int]] = [{} for _ in range(n)]
    for ia, ib, winner in matches:
        pair_counts[ia][ib] = pair_counts[ia].get(ib, 0) + 1
        pair_counts[ib][ia] = pair_counts[ib].get(ia, 0) + 1
        if winner == "a":
            wins[ia] += 1.0
        elif winner == "b":
            wins[ib] += 1.0
        else:
            wins[ia] += 0.5
            wins[ib] += 0.5

    p = [1.0] * n
    for _ in range(max_iter):
        max_delta = 0.0
        new_p = [0.0] * n
        for i in range(n):
            denom = prior_weight / (p[i] + 1.0)
            for j, nij in pair_counts[i].items():
                denom += nij / (p[i] + p[j])
            val = wins[i] / denom
            new_p[i] = val
            delta = abs(math.log(val) - math.log(p[i]))
            if delta > max_delta:
                max_delta = delta
        p = new_p
        if max_delta < tol:
            break

    log_p = [math.log(v) for v in p]
    mean_log = sum(log_p) / n
    return [v - mean_log for v in log_p]


def percentile(sorted_vals: list[float], q: float) -> float:
    if not sorted_vals:
        return 0.0
    pos = q * (len(sorted_vals) - 1)
    lo = int(math.floor(pos))
    hi = min(lo + 1, len(sorted_vals) - 1)
    frac = pos - lo
    return sorted_vals[lo] * (1.0 - frac) + sorted_vals[hi] * frac


def run_bt_rank_mode(matches_path: Path) -> int:
    ensure_regular_file(matches_path, "--bt-rank")
    raw_matches: list[tuple[str, str, str]] = []
    player_set: set[str] = set()
    for line_no, raw_line in enumerate(matches_path.read_text(encoding="utf-8").splitlines(), start=1):
        line = raw_line.strip()
        if not line:
            continue
        try:
            obj = json.loads(line)
        except json.JSONDecodeError as exc:
            raise ValueError(f"{matches_path}:{line_no}: invalid JSON ({exc})") from exc
        if not isinstance(obj, dict):
            raise ValueError(f"{matches_path}:{line_no}: expected JSON object")
        a = obj.get("a")
        b = obj.get("b")
        winner = obj.get("winner")
        if not isinstance(a, str) or not a.strip() or not isinstance(b, str) or not b.strip():
            raise ValueError(f"{matches_path}:{line_no}: 'a' and 'b' must be non-empty strings")
        if a == b:
            raise ValueError(f"{matches_path}:{line_no}: self-match '{a}' vs '{b}' is invalid")
        if not isinstance(winner, str) or winner.lower() not in {"a", "b", "tie"}:
            raise ValueError(f"{matches_path}:{line_no}: 'winner' must be 'a', 'b', or 'tie'")
        raw_matches.append((a, b, winner.lower()))
        player_set.add(a)
        player_set.add(b)

    if not raw_matches:
        raise ValueError(f"no matches found in: {matches_path}")

    players = sorted(player_set)
    idx_by_id = {pid: idx for idx, pid in enumerate(players)}
    indexed = [(idx_by_id[a], idx_by_id[b], w) for a, b, w in raw_matches]
    match_counts = [0] * len(players)
    for ia, ib, _ in indexed:
        match_counts[ia] += 1
        match_counts[ib] += 1

    point_scores = fit_bradley_terry_mm(players, indexed)

    rng = random.Random(20270102)
    boot_samples = 200
    n_matches = len(indexed)
    boot_per_player: list[list[float]] = [[] for _ in players]
    for _ in range(boot_samples):
        sample = [indexed[rng.randrange(n_matches)] for _ in range(n_matches)]
        scores = fit_bradley_terry_mm(players, sample)
        for idx, sc in enumerate(scores):
            boot_per_player[idx].append(sc)

    rankings = []
    for idx, pid in enumerate(players):
        dist = sorted(boot_per_player[idx])
        rankings.append(
            {
                "id": pid,
                "score": round(point_scores[idx], 4),
                "ci_low": round(percentile(dist, 0.025), 4),
                "ci_high": round(percentile(dist, 0.975), 4),
                "matches": match_counts[idx],
            }
        )
    rankings.sort(key=lambda item: (-item["score"], item["id"]))
    print(json.dumps(rankings, indent=2))
    return 0


def cleanup_paths(paths: list[Path]) -> None:
    for p in reversed(paths):
        try:
            if p.is_dir():
                shutil.rmtree(p, ignore_errors=True)
            elif p.exists():
                os.chmod(p, 0o600)
                p.unlink(missing_ok=True)
        except OSError:
            pass


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Stage opaque blind evaluation sets, unbiased ratchet packets, or Bradley-Terry rankings."
    )
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--single", type=Path, help="Stage one directory for single-build / Reverse-Intent review.")
    mode.add_argument("--placebo", type=Path, help="Stage a byte-identical alpha/beta placebo pair.")
    mode.add_argument("--a", type=Path, help="First directory for unlabelled A/B comparison (requires --b).")
    mode.add_argument("--ratchet", action="store_true", help="Stage an unbiased, builder-prose-stripped ratchet packet.")
    mode.add_argument("--bt-rank", type=Path, help="Compute Bradley-Terry rankings + 95% CIs from matches JSONL.")

    parser.add_argument("--b", type=Path, help="Second directory for unlabelled A/B comparison.")
    parser.add_argument("--label-a", default="candidate_a", help="Key label for --a (never shown to judge).")
    parser.add_argument("--label-b", default="candidate_b", help="Key label for --b (never shown to judge).")
    parser.add_argument(
        "--both-orders",
        action="store_true",
        help="With --a/--b, stage two separate randomized opposite-order eval dirs (order_1 and order_2).",
    )
    parser.add_argument(
        "--allow-unshared",
        action="store_true",
        help="Explicitly allow dropping unshared filenames between --a and --b (default: fail closed).",
    )
    parser.add_argument(
        "--dispatch",
        action="store_true",
        help="Also write an immutable neutral lens prompt template and append a receipt record.",
    )
    parser.add_argument("--head-sha", default=None, help="Optional commit SHA recorded in dispatch receipt.")
    parser.add_argument(
        "--seed-set",
        choices=["dev", "holdout"],
        default=None,
        help="Optional seed set recorded in dispatch receipt.",
    )
    parser.add_argument("--eval-root", type=Path, default=Path("/tmp/studio-blind-eval"))
    parser.add_argument("--key-root", type=Path, default=Path("/tmp/studio-blind-keys"))
    parser.add_argument("--receipt-root", type=Path, default=Path("/tmp/studio-eval-receipts"))

    # --ratchet flags
    parser.add_argument("--tripped", default=None, help="Comma-separated tripped check IDs (for --ratchet).")
    parser.add_argument("--sha", default=None, help="Commit SHA hex (for --ratchet).")
    parser.add_argument("--feat", type=Path, default=None, help="Optional brief / issue body path (for --ratchet).")
    parser.add_argument("--main-out", type=Path, default=None, help="origin/main raw check output path (for --ratchet).")
    parser.add_argument("--cand-out", type=Path, default=None, help="Candidate raw check output path (for --ratchet).")
    parser.add_argument("--ratchet-root", type=Path, default=Path("/tmp/studio-ratchet-review"))

    args = parser.parse_args()

    if args.a is not None and args.b is None:
        parser.error("--a requires --b")
    if args.a is None and args.b is not None:
        parser.error("--b requires --a")
    if args.both_orders and args.a is None:
        parser.error("--both-orders requires --a and --b")
    if args.head_sha is not None:
        if not SHA_ANY_RE.match(args.head_sha):
            parser.error("--head-sha must be a 7-40 character hex string")
        args.head_sha = args.head_sha.lower()

    created: list[Path] = []
    try:
        if args.ratchet:
            return run_ratchet_mode(args)
        if args.bt_rank is not None:
            return run_bt_rank_mode(args.bt_rank)

        if args.single is not None:
            media = list_media(args.single)
            names = sorted(media.keys())
            ensure_pil_for_media(media, names)

            eval_token = secrets.token_hex(6)
            key_token = secrets.token_hex(6)
            eval_dir = args.eval_root / eval_token
            key_path = args.key_root / f"{key_token}.json"
            args.eval_root.mkdir(parents=True, exist_ok=True)
            eval_dir.mkdir(parents=True, exist_ok=False)
            created.append(eval_dir)

            frame_map, counts = copy_staged_media(media, names, eval_dir)
            key = {
                "eval_token": eval_token,
                "mode": "single",
                "source": str(args.single.resolve()),
                "counts": counts,
                "frames": frame_map,
            }
            write_secure_key(args.key_root, key_path, key)
            created.append(key_path)

            out: dict = {
                "eval_dir": str(eval_dir),
                "frame_count": len(frame_map),
                "counts": counts,
                "dropped_unshared_count": 0,
                "key_path": str(key_path),
            }
            if args.dispatch:
                prompt_path, receipt_path = write_dispatch_artifacts(
                    receipt_root=args.receipt_root,
                    eval_token=eval_token,
                    eval_dir=eval_dir,
                    is_pair=False,
                    staged_names=list(frame_map.keys()),
                    receipt_mode="single",
                    head_sha=args.head_sha,
                    seed_set=args.seed_set,
                )
                created.append(prompt_path)
                out["prompt_path"] = str(prompt_path)
                out["receipt_path"] = str(receipt_path)

            print(json.dumps(out))
            return 0

        # Pair modes: --placebo or --a/--b (optionally --both-orders)
        if args.placebo is not None:
            dir_a = dir_b = args.placebo
            label_a = label_b = "placebo"
            kind = "placebo"
        else:
            dir_a, dir_b = args.a, args.b
            label_a, label_b = args.label_a, args.label_b
            kind = "ab_both_orders" if args.both_orders else "ab"

        media_a = list_media(dir_a)
        media_b = list_media(dir_b)
        common = sorted(set(media_a.keys()) & set(media_b.keys()))
        if not common:
            raise ValueError(f"zero common media filenames between {dir_a} and {dir_b}")
        dropped_unshared = sorted(set(media_a.keys()) ^ set(media_b.keys()))
        if dropped_unshared and not args.allow_unshared:
            raise ValueError(
                f"unshared filenames between {dir_a} and {dir_b} ({len(dropped_unshared)} file(s) differ); "
                "pass --allow-unshared to drop them explicitly"
            )

        ensure_pil_for_media(media_a, common)
        ensure_pil_for_media(media_b, common)

        first_swap = bool(secrets.randbelow(2))
        if args.both_orders:
            res1, created1 = stage_one_pair(
                eval_root=args.eval_root,
                key_root=args.key_root,
                media_a=media_a,
                dir_a=dir_a,
                label_a=label_a,
                media_b=media_b,
                dir_b=dir_b,
                label_b=label_b,
                common=common,
                dropped_unshared=dropped_unshared,
                kind=kind,
                swap=first_swap,
                dispatch=args.dispatch,
                receipt_root=args.receipt_root,
                head_sha=args.head_sha,
                seed_set=args.seed_set,
                extra_key_fields={"order_slot": "order_1"},
            )
            created.extend(created1)
            res2, created2 = stage_one_pair(
                eval_root=args.eval_root,
                key_root=args.key_root,
                media_a=media_a,
                dir_a=dir_a,
                label_a=label_a,
                media_b=media_b,
                dir_b=dir_b,
                label_b=label_b,
                common=common,
                dropped_unshared=dropped_unshared,
                kind=kind,
                swap=not first_swap,
                dispatch=args.dispatch,
                receipt_root=args.receipt_root,
                head_sha=args.head_sha,
                seed_set=args.seed_set,
                extra_key_fields={"order_slot": "order_2"},
            )
            created.extend(created2)
            if dropped_unshared:
                print(
                    f"[stage-blind] WARNING: {len(dropped_unshared)} unshared filename(s) omitted (details in key files).",
                    file=sys.stderr,
                )
            print(json.dumps({"order_1": res1, "order_2": res2}))
            return 0

        res, created1 = stage_one_pair(
            eval_root=args.eval_root,
            key_root=args.key_root,
            media_a=media_a,
            dir_a=dir_a,
            label_a=label_a,
            media_b=media_b,
            dir_b=dir_b,
            label_b=label_b,
            common=common,
            dropped_unshared=dropped_unshared,
            kind=kind,
            swap=first_swap,
            dispatch=args.dispatch,
            receipt_root=args.receipt_root,
            head_sha=args.head_sha,
            seed_set=args.seed_set,
        )
        created.extend(created1)
        if dropped_unshared:
            print(
                f"[stage-blind] WARNING: {len(dropped_unshared)} unshared filename(s) omitted (details in key file).",
                file=sys.stderr,
            )
        print(json.dumps(res))
        return 0
    except Exception as exc:
        cleanup_paths(created)
        print(f"[stage-blind] ERROR: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
