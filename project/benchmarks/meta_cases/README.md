# Frozen Historical Studio Meta-Eval Bench

> **Protected Benchmark (`project/benchmarks/meta_cases/`):** Do not edit in game PRs. Append new ground-truth failure/pass cases strictly during standalone retros or instrument PRs when real history reveals a judge or sensor blind spot.

## Purpose
Before adopting a proposed change to `blind-game-judge.md`, `studio-judging/SKILL.md`, `stage-blind.py`, `land.sh`, or Layer 3 sensory checks, evaluate it against the **frozen historical ground-truth cases** indexed in [`cases.json`](cases.json):

- **Prevent False Positives:** Changes must NOT re-introduce false merge blocks like `PR #36` (pre-existing draw-order debt falsely blocking an unrelated gameplay PR) or invent defects on harmless `VoirDire` 2-frame jitter placebos.
- **Prevent False Negatives:** Changes must STILL catch local-optimum traps (`ROUND-009` 0/9 commercial scroll-stop despite 3–0 self-A/B wins), real `HF4` visual seams + escaped `tsc`/`NaN` CI breaks (`ROUND-012`), and realistically degraded sensitivity twins (`calibrate-judges.py`).
- **Protect True Positives:** Clean whole-cast fusions (`ROUND-014`, `ROUND-016`) must continue clearing `HF4` without spurious regression flags while surfacing structural next-milestone gaps honestly in Pass 2 (`N-Spike`).
