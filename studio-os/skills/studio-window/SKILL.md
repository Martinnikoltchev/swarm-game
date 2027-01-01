---
name: studio-window
description: Single home for the Window (best showcase build), the Reel (permanent invariant motion history and long-horizon comparisons), version graduation by fresh outsiders, and release-note emails to the Founder. Read when player-visible work lands or a version may be ready to graduate.
---

# The Window, The Reel, Version Graduation & Release Notes

Keep this lightweight and self-building (zero public stranger alpha recruiting). If studio retros show the Window creates busywork without sharpening visual and player appeal, simplify or retire it.

## 1. The Workshop (`main`) vs. The Window
- **`main` is the workshop:** It must always compile, pass `studio-os/scripts/check.sh`, and run cleanly, even while iterating.
- **The Window** (active once playable builds exist) is the last build we would proudly show a stranger to make them want the game: a tagged GitHub Release referencing a runnable build, key un-cherry-picked captures, and one honest summary—all produced from the real game.
- **Creative Director** answers for the Window. Advance the Window ONLY when fresh blind outsiders pick the new candidate over the previous Window **AND** evaluate it beside **external mood targets (`project/benchmarks/references/`) and real shipped rivals (`project/benchmarks/COMPETITOR_MAP.md`)**—never advance on internal self-A/B wins alone, and never advance with an unresolved Hard Floor #4 partial-surface flag.

## 2. The Reel, Artifact Storage & Long-Horizon Anti-Drift
- **The Reel** is a small fixed set of invariant gameplay situations captured whenever player-visible changes land (e.g., cold launch/title, opening combat, peak crowd pressure, signature core moment, drafting/shop, loss and restart), archived permanently alongside what beat what and why.
- **Platform Reality — `uploads.github.com` Is Blocked in Cloud VMs:** Never run `gh release upload` from cloud VMs (outbound `uploads.github.com` returns DNS/HTTP 401 and leaves releases with empty `assets: []`). Store Window/Reel PNGs and runnable showcase bundles via **GitHub Actions workflow artifacts** or a **clean-worktree orphan archive branch** that strictly verifies zero `node_modules` or untracked build junk before pushing, and link directly to those archived artifacts from the tagged GitHub Release body (`gh release create`).
- **Long-Horizon Anti-Drift:** Periodically compare today's build **unlabelled** against our best much older build (e.g., 15–20 rounds earlier) and against external mood/rival references. If a stretch of work isn't clearly closing the commercial gap, rethink the architecture instead of polishing further.

## 3. Version Graduation & 2-Strike Rethink Rule
- A version graduates when **fresh outsiders** who didn't set the goal agree its player question in `project/state/ROADMAP.md` is answered as well as an autonomous studio can answer it—judging that single question honestly against external commercial standards (plain shapes are fine only while proving non-visual feel).
- Outsiders may say `"not yet"` and why, never dictate solutions. **Two consecutive `"not yet"` verdicts** on the same version question trigger the **2-strike rethink rule**: pause linear tweaks and run a contrasting architectural spike.
- Upon graduation, **Product Lead + Creative Director** update `project/state/ROADMAP.md` (collapsing the graduated version to a crisp 1-line summary marked `"not confirmed by people"`), prune the completed priority stack, and promote the next version's top bets.

## 4. Release-Note Emails to the Founder (`release_email` from `project/project.json`)
Send crisp release notes ONLY when the Window advances, a version graduates, or a standalone studio retro completes—never on routine internal commits. Read the recipient dynamically from `project/project.json` (`RELEASE_EMAIL="$(jq -r '.release_email' project/project.json)"`).

- **Format & Content (scannable in 2 minutes, styled inline-CSS HTML — never raw Markdown pipe tables in Gmail):**
  1. **Header:** Version (`vX.Y.Z`), commit SHA, explicit **`Not yet confirmed by people`** badge (until human playtest feedback exists), active model + `AGY_UNATTENDED` state, and link to the tagged release/archived showcase.
  2. **What Players Will Notice:** Top 3–5 concrete visible/audible/playable changes + attached showcase screenshot when visual, plus brief **Tried & Dropped** notes.
  3. **Verified Quality & Blind Judge Snapshot:** Compact HTML table across independent dimensions (hard floors, real-input E2E/layout, playable bot matrix, acoustic DSP telemetry, blind judge takeaways vs. external benchmarks, any `"unjudged"` sensory limits)—never one scalar score.
  4. **Roadmap Position & Studio Lessons:** Current position on `project/state/ROADMAP.md`, what worked/what blindness surfaced, any studio upgrades on loan or retired, and any pending items in `Only the Founder Can Do`.
- **Delivery Path (Respecting Empirically Verified `AGY_UNATTENDED` Guards):**
  - Read recipient dynamically: `RELEASE_EMAIL="$(jq -r '.release_email' project/project.json)"`.
  - **When `AGY_UNATTENDED` is set (`[ -n "${AGY_UNATTENDED:-}" ]`):** ALL `gmail mutate send*` subcommands (including `send`, `send-with-attachment`, `send-self`, and `send-draft`) are hard-blocked—never attempt or bypass them. Go directly to the sanctioned unattended path: publish the tagged **GitHub Release** (`gh release create ...`, never `gh release upload`) AND create the HTML Gmail Draft via `gmail mutate create-draft --to "$RELEASE_EMAIL" --subject "..." --body-file /tmp/release_notes.html --html --file /tmp/release_showcase.png` (omit `--file` when text-only).
  - **When `AGY_UNATTENDED` is unset (interactive session):** Send directly via `gmail mutate send-with-attachment --to "$RELEASE_EMAIL" --subject "..." --body-file /tmp/release_notes.html --html --file /tmp/release_showcase.png` (or `gmail mutate send` when text-only) alongside the tagged GitHub Release.
  - Until the Founder confirms receipt of a post-v3.0 unattended GitHub Release + Gmail Draft, treat unattended notification delivery as unverified.
