#!/usr/bin/env python3
"""Opaque blind-evaluation staging helper (protected path).

Copies ONLY image pixel data (stripping source mtime/mode/xattrs and PNG/EXIF metadata
chunks when Pillow is available) into neutral, randomized directories under
/tmp/studio-blind-eval/<hex>/ with zero round, version, build, manifest, or 'placebo'
strings in paths or filenames, and saves the unblinding key outside at
/tmp/studio-blind-keys/<key_hex>.json.

Note: 0700/0600 key permissions protect against other OS users only; in a
single-UID sandbox, judge isolation relies on path separation + prompt scope.

Usage:
  stage-blind.py --single <dir>
  stage-blind.py --placebo <dir>
  stage-blind.py --a <dir_a> --b <dir_b> [--label-a NAME] [--label-b NAME]
"""
from __future__ import annotations

import argparse
import json
import os
import secrets
import shutil
import sys
from pathlib import Path

try:
    from PIL import Image
except ImportError:
    Image = None  # type: ignore[assignment]

IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp"}


def list_images(directory: Path) -> dict[str, Path]:
    if directory.is_symlink():
        raise ValueError(f"refusing symlink directory in evaluation input: {directory}")
    if not directory.is_dir():
        raise ValueError(f"not a directory: {directory}")
    found: dict[str, Path] = {}
    for entry in sorted(directory.iterdir()):
        if entry.is_symlink():
            raise ValueError(f"refusing symlink in evaluation input: {entry}")
        if entry.is_file() and entry.suffix.lower() in IMAGE_EXTS:
            found[entry.name] = entry
    if not found:
        raise ValueError(f"no image files found in: {directory}")
    return found


def copy_clean_image(src: Path, dst: Path) -> None:
    """Copies pixel bytes cleanly, stripping PNG text chunks / EXIF metadata when Pillow is present."""
    if Image is not None and src.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp"}:
        with Image.open(src) as im:
            clean = im.copy()
            clean.info = {}
            fmt = "PNG" if src.suffix.lower() == ".png" else ("JPEG" if src.suffix.lower() in {".jpg", ".jpeg"} else "WEBP")
            if fmt == "JPEG" and clean.mode not in ("RGB", "L"):
                clean = clean.convert("RGB")
            clean.save(dst, format=fmt)
    else:
        shutil.copyfile(src, dst)


def copy_frames(files: dict[str, Path], names: list[str], dst: Path) -> dict[str, str]:
    dst.mkdir(parents=True, exist_ok=True)
    mapping: dict[str, str] = {}
    for idx, orig_name in enumerate(names, start=1):
        src = files[orig_name]
        opaque_name = f"frame_{idx:02d}{src.suffix.lower()}"
        copy_clean_image(src, dst / opaque_name)
        mapping[opaque_name] = orig_name
    return mapping


def main() -> int:
    parser = argparse.ArgumentParser(description="Stage blind visual evaluation sets under opaque paths.")
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--single", type=Path, help="Stage one directory for single-build / Reverse-Intent review.")
    mode.add_argument("--placebo", type=Path, help="Stage a byte-identical alpha/beta placebo pair.")
    mode.add_argument("--a", type=Path, help="First directory for unlabelled A/B comparison (requires --b).")
    parser.add_argument("--b", type=Path, help="Second directory for unlabelled A/B comparison.")
    parser.add_argument("--label-a", default="candidate_a", help="Key label for --a (never shown to judge).")
    parser.add_argument("--label-b", default="candidate_b", help="Key label for --b (never shown to judge).")
    parser.add_argument("--eval-root", type=Path, default=Path("/tmp/studio-blind-eval"))
    parser.add_argument("--key-root", type=Path, default=Path("/tmp/studio-blind-keys"))
    args = parser.parse_args()

    if args.a is not None and args.b is None:
        parser.error("--a requires --b")
    if args.a is None and args.b is not None:
        parser.error("--b requires --a")

    eval_token = secrets.token_hex(6)
    key_token = secrets.token_hex(6)
    eval_dir = args.eval_root / eval_token
    key_path = args.key_root / f"{key_token}.json"
    args.eval_root.mkdir(parents=True, exist_ok=True)
    args.key_root.mkdir(parents=True, exist_ok=True, mode=0o700)
    if args.key_root.stat().st_uid == os.getuid():
        os.chmod(args.key_root, 0o700)

    created_eval_dir = False
    try:
        dropped_unshared: list[str] = []
        if args.single is not None:
            imgs = list_images(args.single)
            names = sorted(imgs.keys())
            eval_dir.mkdir(parents=True, exist_ok=False)
            created_eval_dir = True
            frame_map = copy_frames(imgs, names, eval_dir)
            key = {
                "eval_token": eval_token,
                "mode": "single",
                "source": str(args.single.resolve()),
                "frames": frame_map,
            }
        else:
            if args.placebo is not None:
                dir_a = dir_b = args.placebo
                label_a = label_b = "placebo"
                kind = "placebo"
            else:
                dir_a, dir_b = args.a, args.b
                label_a, label_b = args.label_a, args.label_b
                kind = "ab"
            imgs_a = list_images(dir_a)
            imgs_b = list_images(dir_b)
            common = sorted(set(imgs_a.keys()) & set(imgs_b.keys()))
            if not common:
                raise ValueError(f"zero common image filenames between {dir_a} and {dir_b}")
            dropped_unshared = sorted(set(imgs_a.keys()) ^ set(imgs_b.keys()))

            swap = bool(secrets.randbelow(2))
            if swap:
                alpha_src, beta_src = (imgs_b, dir_b, label_b), (imgs_a, dir_a, label_a)
            else:
                alpha_src, beta_src = (imgs_a, dir_a, label_a), (imgs_b, dir_b, label_b)

            eval_dir.mkdir(parents=True, exist_ok=False)
            created_eval_dir = True
            frame_map = copy_frames(alpha_src[0], common, eval_dir / "alpha")
            copy_frames(beta_src[0], common, eval_dir / "beta")
            key = {
                "eval_token": eval_token,
                "mode": kind,
                "alpha": {"label": alpha_src[2], "source": str(alpha_src[1].resolve())},
                "beta": {"label": beta_src[2], "source": str(beta_src[1].resolve())},
                "dropped_unshared": dropped_unshared,
                "frames": frame_map,
            }

        fd = os.open(key_path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            json.dump(key, fh, indent=2)
            fh.write("\n")
    except Exception as exc:
        if created_eval_dir and eval_dir.exists():
            shutil.rmtree(eval_dir)
        print(f"[stage-blind] ERROR: {exc}", file=sys.stderr)
        return 1

    if dropped_unshared:
        print(
            f"[stage-blind] WARNING: {len(dropped_unshared)} unshared filename(s) omitted (details in key file).",
            file=sys.stderr,
        )

    print(
        json.dumps(
            {
                "eval_dir": str(eval_dir),
                "frame_count": len(key["frames"]),
                "dropped_unshared_count": len(dropped_unshared),
                "key_path": str(key_path),
            }
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
