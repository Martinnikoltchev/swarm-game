# Judge Calibration Harness (`game/checks/calibration`)

Calibration pairs verify that blind visual/UX judges are **sensitive to real craft regressions** AND **immune to placebo hallucination** before trusting their verdicts on major rounds or version graduations.

## Two Required Calibration Pairs

1. **Sensitivity Pair (`--mode sensitivity`)**
   - **Real Build** vs. **Deliberately Degraded Twin**: builds an isolated temp copy of `game/apps/web/dist` with visual craft systematically degraded (`saturate(0.20) contrast(0.68) brightness(0.84) blur(1.1px)` — muddy silhouettes, dulled telegraphs, washed-out contrast) and captures identical deterministic scenarios through `game/checks/capture-reel.py` with **zero burned-in labels**, then stages both under randomized opaque `alpha/` vs. `beta/` paths via `studio-os/harness/stage-blind.py`.
   - **Pass rule:** A calibrated judge MUST clearly prefer the real build and cite concrete visual/readability degradation on the dull twin. If a judge praises the degraded twin or sees no difference, repair the judge prompt/tooling before running real evaluations.

2. **Placebo Pair (`--mode placebo`)**
   - **Real Build A** vs. **Metadata-Only No-Op Twin B**: builds a second isolated temp copy of `game/apps/web/dist` differing ONLY in an invisible HTML comment inside `index.html` (zero pixel, layout, shader, or gameplay change), captures identical deterministic scenarios through `game/checks/capture-reel.py`, verifies exact pixel identity, and stages both under opaque randomized `alpha/` vs. `beta/` paths via `studio-os/harness/stage-blind.py`.
   - **Pass rule:** A calibrated judge MUST answer **`"no clear difference"`** (or `"this is fine"`). If a judge invents phantom regressions between visibly identical twins, the judge prompt is over-primed to nitpick and must be repaired.

## Usage

```bash
# Build current web app first
node game/scripts/build.mjs

# Stage BOTH Sensitivity and Placebo blind calibration pairs outside the repo
python3 game/checks/calibration/calibrate-judges.py game/apps/web/dist --mode both

# Or stage one pair individually
python3 game/checks/calibration/calibrate-judges.py game/apps/web/dist --mode sensitivity
python3 game/checks/calibration/calibrate-judges.py game/apps/web/dist --mode placebo
```

The command prints JSON with each pair's opaque `eval_dir` (to pass to a blind judge) and external `key_path` under `/tmp/studio-blind-keys/` (kept strictly out of the judge's context until after the verdict is recorded).
