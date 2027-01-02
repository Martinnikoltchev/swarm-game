#!/usr/bin/env python3
"""Reproducible Blind-Judge Calibration Generator (Sensitivity + Placebo + VoirDire Jitter).

Generates clean, un-annotated captures and stages opaque randomized alpha/beta pairs via
`stage-blind.py` outside the repository across 4 modalities (`still`, `burst`, `mp4`, `audio`):
  - `sensitivity`: real build vs. moderately degraded twin (`expected_verdict: prefer_real_build`)
  - `placebo`: real build vs. invisible-metadata-only twin (`expected_verdict: no_clear_difference`)
  - `jitter`: real build vs. harmless 2-frame tick offset / 1.5% crop nuisance pair
              (`avg_pixel_delta > 0.2`, `expected_verdict: no_clear_difference`)

Usage:
  python3 game/checks/calibration/calibrate-judges.py <web_dist_dir>
      [--mode both|all|sensitivity|placebo|jitter]
      [--modality still|burst|mp4|audio]
"""
from __future__ import annotations

import argparse
import base64
import hashlib
import json
import math
import shutil
import struct
import subprocess
import sys
import tempfile
import wave
from pathlib import Path
from typing import Any

from PIL import Image, ImageChops, ImageStat

CHECKS_DIR = Path(__file__).resolve().parents[1]
if str(CHECKS_DIR) not in sys.path:
    sys.path.insert(0, str(CHECKS_DIR))

CAPTURE_REEL = CHECKS_DIR / "capture-reel.py"
STAGE_BLIND = Path(__file__).resolve().parents[3] / "studio-os" / "harness" / "stage-blind.py"

# Target ONLY #game-canvas and .overlay (NEVER html, body — avoids 3x nested filter compounding!)
DEGRADED_STYLE_TAG = (
    "<style id='cal-degrade'>"
    "#game-canvas, .overlay { "
    "filter: saturate(0.55) contrast(0.82) brightness(0.90) blur(0.6px) !important; "
    "}"
    "</style>"
)

# For MP4 modality, canvas.captureStream(0) reads raw backing pixels rather than CSS filters,
# so mirror requested frames through an offscreen 2D canvas with the exact same moderate filter.
DEGRADED_MP4_HOOK_TAG = """
<script id='cal-degrade-mp4'>
(() => {
  const origCapture = HTMLCanvasElement.prototype.captureStream;
  if (typeof origCapture !== 'function') return;
  HTMLCanvasElement.prototype.captureStream = function (...args) {
    if (this.id !== 'game-canvas') return origCapture.apply(this, args);
    const off = document.createElement('canvas');
    off.width = this.width || 1280;
    off.height = this.height || 800;
    const octx = off.getContext('2d');
    const stream = origCapture.apply(off, args);
    const track = stream.getVideoTracks()[0];
    if (track && typeof track.requestFrame === 'function' && octx) {
      const origReq = track.requestFrame.bind(track);
      const src = this;
      track.requestFrame = () => {
        if (off.width !== src.width || off.height !== src.height) {
          off.width = src.width || 1280;
          off.height = src.height || 800;
        }
        octx.save();
        octx.filter = 'saturate(0.55) contrast(0.82) brightness(0.90) blur(0.6px)';
        octx.drawImage(src, 0, 0, off.width, off.height);
        octx.restore();
        return origReq();
      };
    }
    return stream;
  };
})();
</script>
"""


def run_capture(dist_dir: Path, out_dir: Path, *, mp4: bool = False, tick_offset: int = 0) -> None:
    cmd = [sys.executable, str(CAPTURE_REEL), "--dist", str(dist_dir), "--out", str(out_dir)]
    if mp4:
        cmd.append("--mp4")
    if tick_offset > 0:
        cmd.extend(["--tick-offset", str(tick_offset)])
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError(
            f"capture-reel.py failed for {dist_dir} (exit={res.returncode}):\n{res.stderr}\n{res.stdout}"
        )


def stage_pair(dir_a: Path, dir_b: Path, label_a: str, label_b: str) -> dict[str, Any]:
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


def apply_slight_crop_jitter(src_dir: Path, dst_dir: Path, crop_fraction: float = 0.015) -> None:
    """Applies a harmless symmetric 1.5% viewport framing crop & rescale back to original dimensions."""
    dst_dir.mkdir(parents=True, exist_ok=True)
    for src_png in sorted(src_dir.glob("*.png")):
        with Image.open(src_png) as im:
            rgb = im.convert("RGB")
            w, h = rgb.size
            dx = max(2, int(round(w * (crop_fraction * 0.5))))
            dy = max(2, int(round(h * (crop_fraction * 0.5))))
            cropped = rgb.crop((dx, dy, w - dx, h - dy))
            resized = cropped.resize((w, h), Image.Resampling.LANCZOS)
            resized.save(dst_dir / src_png.name, format="PNG", compress_level=9, optimize=True)


def isolate_single_file(src_file: Path, dst_dir: Path) -> Path:
    dst_dir.mkdir(parents=True, exist_ok=True)
    if not src_file.is_file():
        raise RuntimeError(f"Expected capture file missing: {src_file}")
    dst_file = dst_dir / src_file.name
    shutil.copyfile(src_file, dst_file)
    return dst_file


def sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def capture_audio_calibration_wav(dist_dir: Path, wav_path: Path) -> dict[str, Any]:
    """Drives a deterministic combat timeline in headless Chrome and exports WAV + OfflineAudioContext metrics."""
    from playwright.sync_api import sync_playwright
    from _harness import ConfinedStaticServer, launch_chromium

    with ConfinedStaticServer(dist_dir) as srv:
        with sync_playwright() as p:
            browser = launch_chromium(p)
            try:
                page = browser.new_page(viewport={"width": 1280, "height": 800})
                page.goto(f"{srv.origin}/", wait_until="networkidle")
                page.wait_for_function("() => Boolean(window.__SUNGLAZE_RUNNER__)")
                page.evaluate("async () => { await window.__SUNGLAZE_RUNNER__?.whenReady?.(); }")

                payload = page.evaluate(
                    """async () => {
                      const a = window.__SUNGLAZE_RUNNER__;
                      a.freezeLoop(true);
                      a.setOptions({
                        bandId: 'vanguard', chorusMode: 'chorus', economyMode: 'surge_interest',
                        startingGuardians: 2, bossArrivalSec: 25, startAtTitle: false,
                      });
                      for (let i = 0; i < 300; i += 1) {
                        const s = a.getSnapshot();
                        if (s.phase === 'level_up') {
                          a.stepTicks(1, { draftCmd: { type: 'level_pick', cardIndex: 0, target: { kind: 'guardian', slotIndex: 0 } } });
                          continue;
                        }
                        if (s.phase === 'kiln') {
                          a.stepTicks(1, { draftCmd: { type: 'kiln_close' } });
                          continue;
                        }
                        if (s.phase === 'lost') break;
                        const mx = Math.cos(i * 0.045) * 0.8;
                        const my = Math.sin(i * 0.045) * 0.7;
                        const strike = Boolean(s.chorus && s.chorus.readyFull && i % 75 === 30);
                        a.stepTicks(1, { moveX: mx, moveY: my, strike });
                      }
                      const offlineMix = await a.renderOfflineAudioMix();
                      const wavB64 = a.renderWavBytesBase64(5.2);
                      return { offlineMix, wavB64, eventCount: a.getAudioTimeline().length };
                    }"""
                )
            finally:
                browser.close()

    wav_bytes = base64.b64decode(payload["wavB64"])
    if len(wav_bytes) < 44 or wav_bytes[:4] != b"RIFF" or wav_bytes[8:12] != b"WAVE":
        raise RuntimeError("Invalid WAV bytes returned from renderWavBytesBase64()")
    wav_path.parent.mkdir(parents=True, exist_ok=True)
    wav_path.write_bytes(wav_bytes)
    return {
        "offlineMix": payload["offlineMix"],
        "eventCount": int(payload["eventCount"]),
        "wavBytes": len(wav_bytes),
    }


def read_wav_pcm16(path: Path) -> tuple[int, list[float]]:
    with wave.open(str(path), "rb") as wf:
        sr = wf.getframerate()
        n = wf.getnframes()
        raw = wf.readframes(n)
    ints = struct.unpack(f"<{n}h", raw)
    return sr, [v / 32768.0 for v in ints]


def write_wav_pcm16(path: Path, sample_rate: int, samples: list[float]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    clamped = [max(-32767, min(32767, int(round(s * 32767.0)))) for s in samples]
    raw = struct.pack(f"<{len(clamped)}h", *clamped)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(raw)


def wav_rms_db(samples: list[float]) -> float:
    if not samples:
        return -120.0
    rms = math.sqrt(sum(s * s for s in samples) / len(samples))
    return round(20.0 * math.log10(rms), 2) if rms > 1e-9 else -120.0


def wav_mean_abs_delta(a: list[float], b: list[float]) -> float:
    n = min(len(a), len(b))
    if n == 0:
        return 0.0
    return round(sum(abs(a[i] - b[i]) for i in range(n)) / n, 6)


def run_audio_calibration(base_dist: Path, work_root: Path, active_modes: set[str]) -> dict[str, Any]:
    real_dir = work_root / "audio_real"
    real_wav = real_dir / "combat_mix.wav"
    meta = capture_audio_calibration_wav(base_dist, real_wav)
    sr, real_samples = read_wav_pcm16(real_wav)
    real_rms = wav_rms_db(real_samples)
    pairs: dict[str, Any] = {}

    if "sensitivity" in active_modes:
        # Moderate acoustic degradation: -12 dB attenuation + 1-pole muffled lowpass filter
        deg_samples: list[float] = []
        alpha = 0.14
        prev = 0.0
        gain = 0.25
        for s in real_samples:
            prev = prev + alpha * (s - prev)
            deg_samples.append(prev * gain)
        deg_dir = work_root / "audio_degraded"
        write_wav_pcm16(deg_dir / "combat_mix.wav", sr, deg_samples)
        deg_rms = wav_rms_db(deg_samples)
        rms_delta = round(abs(real_rms - deg_rms), 2)
        sample_delta = wav_mean_abs_delta(real_samples, deg_samples)
        if rms_delta < 6.0 or sample_delta < 0.002:
            raise RuntimeError(
                f"Audio sensitivity pair too close (rms_delta={rms_delta} dB, sample_delta={sample_delta})"
            )
        staged = stage_pair(real_dir, deg_dir, "real_audio_mix", "degraded_muffled_audio")
        pairs["sensitivity"] = {
            **staged,
            "real_rms_db": real_rms,
            "degraded_rms_db": deg_rms,
            "rms_db_delta": rms_delta,
            "mean_abs_sample_delta": sample_delta,
            "offline_audio_metrics": meta["offlineMix"],
            "expected_verdict": "prefer_real_build",
        }

    if "placebo" in active_modes:
        placebo_dir = work_root / "audio_placebo"
        placebo_dir.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(real_wav, placebo_dir / "combat_mix.wav")
        staged = stage_pair(real_dir, placebo_dir, "placebo_audio_real", "placebo_audio_noop")
        pairs["placebo"] = {
            **staged,
            "mean_abs_sample_delta": 0.0,
            "offline_audio_metrics": meta["offlineMix"],
            "expected_verdict": "no_clear_difference",
        }

    if "jitter" in active_modes:
        # Harmless 2-frame (~33ms) phase/time shift preserving loudness and timbre
        shift = max(1, int(round(sr * (2.0 / 60.0))))
        jit_samples = ([0.0] * shift + real_samples)[: len(real_samples)]
        jit_dir = work_root / "audio_jitter"
        write_wav_pcm16(jit_dir / "combat_mix.wav", sr, jit_samples)
        jit_rms = wav_rms_db(jit_samples)
        sample_delta = wav_mean_abs_delta(real_samples, jit_samples)
        if sample_delta <= 0.0005:
            raise RuntimeError(f"Audio jitter pair unexpectedly identical (sample_delta={sample_delta})")
        staged = stage_pair(real_dir, jit_dir, "jitter_audio_real", "jitter_audio_2frame_shift")
        pairs["jitter"] = {
            **staged,
            "shift_samples": shift,
            "rms_db_delta": round(abs(real_rms - jit_rms), 2),
            "mean_abs_sample_delta": sample_delta,
            "offline_audio_metrics": meta["offlineMix"],
            "nuisance": "2_frame_33ms_time_shift",
            "expected_verdict": "no_clear_difference",
        }

    return pairs


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Generate & blind-stage Sensitivity, Placebo, and VoirDire Jitter calibration pairs."
    )
    parser.add_argument("web_dist_dir", type=Path, help="Path to built game/apps/web/dist directory.")
    parser.add_argument(
        "--mode",
        choices=("both", "all", "sensitivity", "placebo", "jitter"),
        default="both",
        help="Calibration mode(s): both=sensitivity+placebo (default), all=sensitivity+placebo+jitter, or single mode.",
    )
    parser.add_argument(
        "--modality",
        choices=("still", "burst", "mp4", "audio"),
        default="still",
        help="Evidence modality to calibrate: still (default), burst (20 Hz strip), mp4 (flow clip), or audio (WAV/OfflineAudio).",
    )
    args = parser.parse_args()

    dist_dir = args.web_dist_dir.resolve()
    if not (dist_dir / "index.html").is_file():
        print(f"[calibrate] ERROR: missing {dist_dir / 'index.html'}", file=sys.stderr)
        return 2

    if args.mode == "both":
        active_modes = {"sensitivity", "placebo"}
    elif args.mode == "all":
        active_modes = {"sensitivity", "placebo", "jitter"}
    else:
        active_modes = {args.mode}

    work_root = Path(tempfile.mkdtemp(prefix="sg-calibration-"))
    results: dict[str, Any] = {"mode": args.mode, "modality": args.modality, "pairs": {}}

    try:
        # Snapshot dist_dir once so concurrent rebuilds cannot perturb calibration pairs
        base_dist = work_root / "dist_real"
        shutil.copytree(dist_dir, base_dist)

        if args.modality == "audio":
            results["pairs"] = run_audio_calibration(base_dist, work_root, active_modes)
            print(json.dumps(results, indent=2))
            return 0

        need_mp4 = args.modality == "mp4"
        real_cap = work_root / "cap_real"
        run_capture(base_dist, real_cap, mp4=need_mp4)

        def select_modality_dir(cap_dir: Path, tag: str) -> Path:
            if args.modality == "still":
                return cap_dir
            if args.modality == "burst":
                dst = work_root / f"burst_{tag}"
                isolate_single_file(cap_dir / "08_motion_strip.png", dst)
                return dst
            dst = work_root / f"mp4_{tag}"
            isolate_single_file(cap_dir / "flow_clip.mp4", dst)
            return dst

        real_stage_dir = select_modality_dir(real_cap, "real")

        if "sensitivity" in active_modes:
            degraded_dist = work_root / "dist_degraded"
            shutil.copytree(base_dist, degraded_dist)
            inject_into_head(
                degraded_dist / "index.html",
                DEGRADED_STYLE_TAG + (DEGRADED_MP4_HOOK_TAG if need_mp4 else ""),
            )
            degraded_cap = work_root / "cap_degraded"
            run_capture(degraded_dist, degraded_cap, mp4=need_mp4)
            deg_stage_dir = select_modality_dir(degraded_cap, "degraded")

            if need_mp4:
                real_sha = sha256_file(real_stage_dir / "flow_clip.mp4")
                deg_sha = sha256_file(deg_stage_dir / "flow_clip.mp4")
                if real_sha == deg_sha:
                    raise RuntimeError("MP4 sensitivity pair failed: degraded clip is byte-identical to real clip")
                staged = stage_pair(real_stage_dir, deg_stage_dir, "real_build_mp4", "degraded_dull_mp4")
                results["pairs"]["sensitivity"] = {
                    **staged,
                    "real_sha256": real_sha[:12],
                    "degraded_sha256": deg_sha[:12],
                    "expected_verdict": "prefer_real_build",
                }
            else:
                diffs = mean_abs_pixel_diffs(real_stage_dir, deg_stage_dir)
                avg_delta = round(sum(diffs.values()) / max(1, len(diffs)), 2)
                if not diffs or avg_delta < 5.0:
                    raise RuntimeError(
                        f"Sensitivity pair failed: degraded twin too close to real build (avg_delta={avg_delta}, diffs={diffs})"
                    )
                staged = stage_pair(real_stage_dir, deg_stage_dir, "real_build", "degraded_dull_twin")
                results["pairs"]["sensitivity"] = {
                    **staged,
                    "avg_pixel_delta": avg_delta,
                    "expected_verdict": "prefer_real_build",
                }

        if "placebo" in active_modes:
            if need_mp4:
                placebo_stage_dir = work_root / "mp4_placebo"
                isolate_single_file(real_stage_dir / "flow_clip.mp4", placebo_stage_dir)
                staged = stage_pair(real_stage_dir, placebo_stage_dir, "placebo_real_mp4", "placebo_noop_mp4")
                results["pairs"]["placebo"] = {
                    **staged,
                    "byte_delta": 0,
                    "expected_verdict": "no_clear_difference",
                }
            else:
                placebo_dist = work_root / "dist_placebo"
                shutil.copytree(base_dist, placebo_dist)
                inject_into_head(placebo_dist / "index.html", "<!-- calibration-noop-metadata: 0x51a7 -->")
                placebo_cap = work_root / "cap_placebo"
                run_capture(placebo_dist, placebo_cap)
                placebo_stage_dir = select_modality_dir(placebo_cap, "placebo")

                diffs = mean_abs_pixel_diffs(real_stage_dir, placebo_stage_dir)
                max_delta = max(diffs.values()) if diffs else 999.0
                if not diffs or max_delta > 0.1:
                    raise RuntimeError(
                        f"Placebo pair failed: invisible metadata twin drifted visually (max_delta={max_delta}, diffs={diffs})"
                    )
                staged = stage_pair(real_stage_dir, placebo_stage_dir, "placebo_real", "placebo_noop_metadata")
                results["pairs"]["placebo"] = {
                    **staged,
                    "max_pixel_delta": max_delta,
                    "expected_verdict": "no_clear_difference",
                }

        if "jitter" in active_modes:
            jitter_raw = work_root / "cap_jitter_raw"
            run_capture(base_dist, jitter_raw, mp4=need_mp4, tick_offset=2)
            if need_mp4:
                jitter_stage_dir = select_modality_dir(jitter_raw, "jitter")
                real_sha = sha256_file(real_stage_dir / "flow_clip.mp4")
                jit_sha = sha256_file(jitter_stage_dir / "flow_clip.mp4")
                if real_sha == jit_sha:
                    raise RuntimeError("MP4 jitter pair failed: 2-tick offset clip is byte-identical to real clip")
                staged = stage_pair(real_stage_dir, jitter_stage_dir, "jitter_real_mp4", "jitter_2tick_offset_mp4")
                results["pairs"]["jitter"] = {
                    **staged,
                    "real_sha256": real_sha[:12],
                    "jitter_sha256": jit_sha[:12],
                    "nuisance": "2_frame_tick_offset",
                    "expected_verdict": "no_clear_difference",
                }
            else:
                jitter_base = select_modality_dir(jitter_raw, "jitter_base")
                jitter_stage_dir = work_root / f"{args.modality}_jitter"
                apply_slight_crop_jitter(jitter_base, jitter_stage_dir, crop_fraction=0.015)

                diffs = mean_abs_pixel_diffs(real_stage_dir, jitter_stage_dir)
                avg_delta = round(sum(diffs.values()) / max(1, len(diffs)), 2)
                if not diffs or avg_delta <= 0.2:
                    raise RuntimeError(
                        f"Jitter pair failed: nuisance twin too close to real build (avg_delta={avg_delta} <= 0.2, diffs={diffs})"
                    )
                staged = stage_pair(real_stage_dir, jitter_stage_dir, "jitter_real", "jitter_2tick_crop1p5_nuisance")
                results["pairs"]["jitter"] = {
                    **staged,
                    "avg_pixel_delta": avg_delta,
                    "nuisance": "2_frame_tick_offset_plus_1.5pct_crop",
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
