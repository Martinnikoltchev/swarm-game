---
name: studio-window
description: Single home for the anchored Bradley-Terry Window Ladder, archive/reels publishing, version graduation, and self-contained HTML release emails to the Founder.
---

# The Window Ladder, The Reel, Graduation & Release Emails

Keep publishing lightweight, automatic, and self-building (zero alpha recruiting, zero Founder micro-probes).

## 1. Workshop (`main`) vs. Anchored Bradley–Terry Window Ladder
- **`main`** stays green on `check.sh` and `ci-online.yml`.
- **The Window** is the top-ranked build on our anchored **Bradley–Terry Ladder** (`python3 studio-os/harness/stage-blind.py --bt-rank <matches.jsonl>`), built from sealed both-orders comparisons (`--both-orders`) across recent candidates, prior Window anchors, and older historical Reel tags.
- **Cadence & Gate:** Run at every **~5-round retro** and **version graduation** (plus major player-visible leaps). Advance ONLY when the candidate leads on the BT ladder AND holds up against `COMPETITOR_MAP.md`, `ANTI_SLOP.md`, and `references/`, with zero unresolved `HF4a`, `HF4b`, or `COHESION_SEAM` flags.

## 2. The Reel & `archive/reels`
- Capture fixed invariant situations (title, combat, dense pressure, 20 Hz strike burst, shop/draft, boss, loss/restart, optional `.mp4` macro flow) with zero burned-in headers.
- Because `uploads.github.com` is blocked in cloud VMs (never call `gh release upload`), publish via `publish-reel.py` onto clean-worktree orphan branch **`archive/reels`** (`0 node_modules`, `<2 MiB` files) or Actions artifacts, and link archived URLs from `gh release create`.

## 3. Version Graduation & 2-Strike `ELITE` Rethink
- A version graduates when fresh blind outsiders on unseen `holdout` evidence agree its `ROADMAP.md` question is answered to the autonomous commercial bar. Two consecutive `"not yet"` verdicts trigger a 2-branch `ELITE` spike (`explore/rNNN-{a,b}`) + Crossover.
- On graduation, `product-lead` collapses the version to 1 line stamped `"not confirmed by people"` and promotes the next milestone's GitHub Issues.

## 4. Major Release & Retro HTML Emails (Zero Micro-Probes)
Send strong, visual, **100% self-contained** inline-CSS HTML reports ONLY on **Window advances, graduations, and ~5-round retros**—never on routine commits, with **no 5-minute micro-probes and zero expectation of Founder reply**.

- **Recipient:** `RELEASE_EMAIL="$(jq -r '.release_email' project/project.json)"`.
- **Contents (2-min scan, inline-CSS HTML, no raw Markdown pipe tables):** (1) Header (version, SHA, `Not yet confirmed by people` badge, model + `AGY_UNATTENDED`, release/archive link), (2) Top 3–5 player-visible changes + attached showcase screenshot + Tried & Dropped, (3) Multi-dimensional HTML table (Hard Floors, BT rank + CI, bot pacing EKG, live `OfflineAudioContext`/DSP, Pass 1/Pass 2 blind takeaways, honest `"unjudged"` limits—never one scalar), (4) Roadmap position, `studio-metrics.mjs` health/on-loan settlements, and Founder-only items.
- **Dynamic `AGY_UNATTENDED` (`[ -n "${AGY_UNATTENDED:-}" ]`):**
  - **Unset:** `gh release create` + `gmail mutate send-with-attachment --to "$RELEASE_EMAIL" --subject "..." --body-file /tmp/release_notes.html --html --file /tmp/release_showcase.png` (`send` if text-only).
  - **Set:** `gmail mutate send*` is hard-blocked—use `gh release create` + `gmail mutate create-draft --to "$RELEASE_EMAIL" --subject "..." --body-file /tmp/release_notes.html --html --file /tmp/release_showcase.png`.
