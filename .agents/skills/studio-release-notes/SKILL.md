---
name: studio-release-notes
description: How and when the autonomous studio sends crisp, Azeroth-Swarm-caliber release-note emails (covering new playable features, verified quality highlights, and honest studio lessons/upgrades) to martin.nikoltchev@gmail.com.
---

# Studio Release-Note Emails

Load this skill ONLY when shipping a meaningful playable patch/milestone or concluding a Major-Round Studio Retro—never on routine internal or infra-only micro-commits.

## 1. Recipient & Delivery Path (Respecting Unattended Limits)
- **Recipient:** `martin.nikoltchev@gmail.com`
- **Primary Channel (Gmail CLI):** Format as clean, styled HTML (inline CSS—never raw Markdown pipe tables in Gmail!) and send via:
  - With screenshot collage attached (preferred whenever a playable build exists):
    `gmail mutate send-with-attachment --to "martin.nikoltchev@gmail.com" --subject "SUNGLAZE vX.Y.Z — <Headline>" --body-file /tmp/release_notes.html --html --file /tmp/release_showcase.png`
  - Text/HTML only (e.g., pre-playable milestone or retro):
    `gmail mutate send --to "martin.nikoltchev@gmail.com" --subject "SUNGLAZE vX.Y.Z — <Headline>" --body-file /tmp/release_notes.html --html`
- **Sanctioned Fallback in Unattended Mode:** If `AGY_UNATTENDED` blocks direct `gmail mutate send` (or Gmail lacks send scope), NEVER try to bypass the guard:
  1. Publish a versioned **GitHub Release** (`gh release create vX.Y.Z --title "SUNGLAZE vX.Y.Z — <Headline>" --notes-file /tmp/release_notes.md`) so GitHub delivers the formatted release notification natively and preserves the changelog archive.
  2. Save the HTML email cleanly as a Gmail draft (`gmail mutate create-draft --to "martin.nikoltchev@gmail.com" ...`).

## 2. What Makes a Great Studio Release Note (Content Standard)
Aim for the punchy, scannable executive polish of our prior *Azeroth Swarm* release notes—readable in 2 minutes on phone or desktop:

1. **Header & Play Link:** Version (`vX.Y.Z`), commit SHA, live preview URL (if hosted), and an explicit honesty badge (**`Not yet confirmed by people`** until human playtest feedback exists for this build).
2. **What's New for Players (Concrete, Visible/Audible/Playable):**
   - Lead with the 3–5 highest-impact changes a player will actually feel, see, or hear (plus a live 2×2 screenshot or motion-frame showcase attached whenever the build renders).
   - Brief **Tried & Dropped** note if an experiment was cut cleanly so the Founder sees disciplined editing.
3. **Verified Quality & Telemetry Snapshot (Compact HTML Table — No Single Scalar Score):**
   - Frame rate / overdraw, deterministic replay & hard-floor status, behavioral bot highlights (Idle-Hero & No-Band canaries, Run-1 tension, draft impact), and concise takeaways from the 3 blind reviewers.
4. **Studio Evolution & Lessons Learned (Major Checkpoints / Retros):**
   - *What worked well* in our process/testing over the recent rounds.
   - *What general blindness or insufficiency* surfaced across multiple signals (not one-off symptom patches).
   - *Any studio or testing upgrade added—or retired/deleted*—along with its trial hypothesis so the Founder sees the studio getting sharper without growing heavier.
5. **Controls / Quick-Start & Roadmap Position:**
   - Short up-to-date controls block once playable, plus where this build sits on `studio/ROADMAP.md` (`v0.0` → `v1.0`), what is weakest right now, and the next active priority bet.
