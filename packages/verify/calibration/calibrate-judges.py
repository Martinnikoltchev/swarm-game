#!/usr/bin/env python3
"""Reproducible Blind-Judge Calibration Generator (Sensitivity + Placebo pairs).

Generates clean, un-annotated captures via `capture-reel.py` and stages opaque
randomized alpha/beta pairs via `stage-blind.py` outside the repository:
  - `sensitivity`: real build vs. deliberately degraded dull/flat twin (mean pixel delta >= 5.0)
  - `placebo`: real build vs. invisible-metadata-only twin (mean pixel delta <= 0.1)

Usage:
  python3 packages/verify/calibration/calibrate-judges.py <web_dist_dir> [--mode both|sensitivity|placebo]
"""
from __future__ import annotations

import argparse
import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageChops, ImageStat

CALIBRATION_DIR = Path(__file__).resolve().parent
VERIFY_DIR = CALIBRATION_DIR.parent
CAPTURE_REEL = VERIFY_DIR / "capture-reel.py"
STAGE_BLIND = VERIFY_DIR / "stage-blind.py"

DEGRADED_STYLE_TAG = (
    "<style id='cal-degrade'>"
    "html, body, #game-canvas, .overlay { "
    "filter: saturate(0.20) contrast(0.68) brightness(0.84) blur(1.1px) !important; "
    "}"
    "</style>"
)


def run_capture(dist_dir: Path, out_dir: Path) -> None:
    res = subprocess.run(
        [sys.executable, str(CAPTURE_REEL), str(dist_dir), str(out_dir)],
        capture_output=True,
        text=True,
    )
    if res.returncode != 0:
        raise RuntimeError(
            f"capture-reel.py failed for {dist_dir} (exit={res.returncode}):\n{res.stderr}\n{res.stdout}"
        )


def stage_pair(dir_a: Path, dir_b: Path, label_a: str, label_b: str) -> dict[str, object]:
    res = subprocess.run(
        [
            sys.executable,
            str(STAGE_BLIND),
            "--a",
            str(dir_a),
            "--b",
            str(dir_b),
            "--label-a",
            label_a,
            "--label-b",
            label_b,
        ],
        capture_output=True,
        text=True,
        check=True,
    )
    return json.loads(res.stdout.strip())


def inject_into_head(index_html: Path, snippet: str) -> None:
    raw = index_html.read_text(encoding="utf-8")
    if "</head>" in raw:
        updated = raw.replace("</head>", f"{snippet}\n</head>", 1)
    else:
        updated = snippet + "\n" + raw
    index_html.write_text(updated, encoding="utf-8")


def mean_abs_pixel_diffs(dir_a: Path, dir_b: Path) -> dict[str, float]:
    out: dict[str, float] = {}
    for pa in sorted(dir_a.glob("*.png")):
        pb = dir_b / pa.name
        if not pb.is_file():
            continue
        with Image.open(pa) as ia, Image.open(pb) as ib:
            diff = ImageChops.difference(ia.convert("RGB"), ib.convert("RGB"))
            means = ImageStat.Stat(diff).mean
            out[pa.name] = round(sum(means) / len(means), 4)
    return out


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate & blind-stage Sensitivity and Placebo calibration pairs.")
    parser.add_argument("web_dist_dir", type=Path, help="Path to built apps/web/dist directory.")
    parser.add_argument(
        "--mode",
        choices=("both", "sensitivity", "placebo"),
        default="both",
        help="Which calibration pair(s) to generate and stage.",
    )
    args = parser.parse_args()

    dist_dir = args.web_dist_dir.resolve()
    if not (dist_dir / "index.html").is_file():
        print(f"[calibrate] ERROR: missing {dist_dir / 'index.html'}", file=sys.stderr)
        return 2

    work_root = Path(tempfile.mkdtemp(prefix="sg-calibration-"))
    results: dict[str, object] = {"mode": args.mode, "pairs": {}}

    try:
        # Snapshot dist_dir once so concurrent rebuilds cannot perturb calibration pairs
        base_dist = work_root / "dist_real"
        shutil.copytree(dist_dir, base_dist)
        real_cap = work_root / "cap_real"
        run_capture(base_dist, real_cap)

        if args.mode in ("both", "sensitivity"):
            degraded_dist = work_root / "dist_degraded"
            shutil.copytree(base_dist, degraded_dist)
            inject_into_head(degraded_dist / "index.html", DEGRADED_STYLE_TAG)
            degraded_cap = work_root / "cap_degraded"
            run_capture(degraded_dist, degraded_cap)

            diffs = mean_abs_pixel_diffs(real_cap, degraded_cap)
            avg_delta = round(sum(diffs.values()) / max(1, len(diffs)), 2)
            if not diffs or avg_delta < 5.0:
                raise RuntimeError(
                    f"Sensitivity pair failed: degraded twin too close to real build (avg_delta={avg_delta}, diffs={diffs})"
                )

            staged = stage_pair(real_cap, degraded_cap, "real_build", "degraded_dull_twin")
            results["pairs"]["sensitivity"] = {
                **staged,
                "avg_pixel_delta": avg_delta,
                "expected_verdict": "prefer_real_build",
            }

        if args.mode in ("both", "placebo"):
            placebo_dist = work_root / "dist_placebo"
            shutil.copytree(base_dist, placebo_dist)
            inject_into_head(placebo_dist / "index.html", "<!-- calibration-noop-metadata: 0x51a7 -->")
            placebo_cap = work_root / "cap_placebo"
            run_capture(placebo_dist, placebo_cap)

            diffs = mean_abs_pixel_diffs(real_cap, placebo_cap)
            max_delta = max(diffs.values()) if diffs else 999.0
            if not diffs or max_delta > 0.1:
                raise RuntimeError(
                    f"Placebo pair failed: invisible metadata twin drifted visually (max_delta={max_delta}, diffs={diffs})"
                )

            staged = stage_pair(real_cap, placebo_cap, "placebo_real", "placebo_noop_metadata")
            results["pairs"]["placebo"] = {
                **staged,
                "max_pixel_delta": max_delta,
                "expected_verdict": "no_clear_difference",
            }

        print(json.dumps(results, indent=2))
        return 0
    except Exception as exc:
        print(f"[calibrate] FAIL: {exc}", file=sys.stderr)
        return 1
    finally:
        shutil.rmtree(work_root, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
