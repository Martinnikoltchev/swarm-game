---
name: studio-window
description: Single home for the Window (best showcase build), the Reel (permanent invariant motion history and long-horizon comparisons), version graduation by fresh outsiders, and release-note emails to the Founder. Read when player-visible work lands or a version may be ready to graduate.
---

# The Window, The Reel, Version Graduation & Release Notes

Keep this lightweight and self-building (zero public stranger alpha recruiting). If studio retros show the Window creates busywork without sharpening visual and player appeal, simplify or retire it.

## 1. The Workshop (`main`) vs. The Window
- **`main` is the workshop:** It must always compile and run, even while rough.
- **The Window** (active once playable builds exist) is the last build we would proudly show a stranger to make them want the game: a tagged GitHub Release containing a runnable build, a short real-engine clip/trailer, key screenshots, and one honest sentence—all captured from the real game.
- **Creative Director** answers for the Window. It advances ONLY when fresh unlabelled outsiders pick the new candidate over the previous Window. Once visuals are being proved, also show our showcase beside real shipped rivals' store pages and ask which they would click.

## 2. The Reel & Long-Horizon Anti-Drift
- **The Reel** is a small fixed set of invariant situations filmed whenever player-visible changes land (e.g., *first ten seconds*, *peak crowd pressure*, *signature big moment*, *loss and restart*), saved permanently as GitHub Release attachments alongside what beat what and why.
- Periodically compare today's build **unlabelled** against our **best much older build** (e.g., 15–20 rounds earlier). If a long stretch of work hasn't clearly beaten the older build, change approach instead of polishing further.

## 3. Version Graduation
- A version graduates when **fresh outsiders** who didn't set the goal agree its player question in `studio/ROADMAP.md` is answered as well as an autonomous studio can answer it—playing from cold first launch once a build exists and judging that question only (plain shapes are fine while proving feel).
- Outsiders may say `"not yet"` and why, never dictate solutions; repeated `"not yet"` triggers a rethink.
- Upon graduation, **Product Lead + Creative Director** update `studio/ROADMAP.md` (marking the version `"not confirmed by people"`), prune the completed priority stack, and promote the next version's top bets.

## 4. Release-Note Emails to the Founder (`martin.nikoltchev@gmail.com`)
Send crisp release notes ONLY when the Window advances, a version graduates, or a standalone studio retro completes—never on routine internal micro-commits.

- **Format & Content (scannable in 2 minutes, styled inline-CSS HTML — never raw Markdown pipe tables in Gmail):**
  1. **Header:** Version (`vX.Y.Z`), commit SHA, explicit **`Not yet confirmed by people`** badge (until human playtest feedback exists), and link to the tagged release/playable artifact.
  2. **What Players Will Notice:** Top 3–5 concrete visible/audible/playable changes + attached showcase screenshot/collage when visual, plus brief **Tried & Dropped** notes.
  3. **Verified Quality & Blind Judge Snapshot:** Compact HTML table across independent dimensions (hard floors, performance, behavioral bots/canaries, blind judge takeaways, any `"unjudged"` sensory limits)—never one scalar score.
  4. **Roadmap Position & Studio Lessons:** Current position on `studio/ROADMAP.md`, what worked/what blindness surfaced, any studio upgrades on loan or retired, and any pending items in `Only the Founder Can Do`.
- **Delivery Path (Respecting Unattended Guards):**
  - Primary: `gmail mutate send-with-attachment --to "martin.nikoltchev@gmail.com" --subject "..." --body-file /tmp/release_notes.html --html --file /tmp/release_showcase.png` (or `gmail mutate send` when text-only; test `gmail mutate send-self` in `v0.0` if `send` is blocked by `AGY_UNATTENDED`).
  - Sanctioned unattended fallback (if `AGY_UNATTENDED` blocks direct send—never bypass): publish the tagged **GitHub Release** (`gh release create ...`) AND save the HTML email via `gmail mutate create-draft --to "martin.nikoltchev@gmail.com" ...`. Until the Founder confirms one unattended notification reached him, treat delivery as unverified.
