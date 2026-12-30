# Standing Intent (Timeless Goals & Studio Ethos)

> **Budget:** Keep under 2,500 tokens. Express principles as **Goal / Signal / Non-Goal**—never as task checklists or premature tuning numbers. Provisional choices and open hypotheses live in `DECISION_LOG.md`, not here. Re-read `ROOT_ASK.md` every 3rd sprint to guard against drift.

---

## 1. North Star — The Game ("Direction 0" Heart)

- **Goal:** Build a sticky, commercially viable, 100% original-IP **Survivors-like with an Auto-Battler heart**—great solo (9/10) and genuinely fun in 1–4P online co-op—that friends share and strangers want to buy.
- **Core Loop Heart:** Kinetic survival action paired with ~5-option drafting, a sideboard/bench, TFT-style duplicate combining into unmistakable evolved forms, meaningful roll-down and interest economy ("roll down when you feel weak"), and open-ended, visibly behavioral synergies without rigid build rails.
- **Tie-Breaker:** When weighing any trade-off, ask: *does this move us toward a game people come back to, alone and with friends, built by a studio that doesn't need the Founder to steer it?*
- **Non-Goals:** Do not mutate Direction 0 into a spreadsheet, a dark Brotato reskin, or a 2-setup shake-off before testing it in playable form.

## 2. World, Maps, Progression & Aesthetic North Star

- **Maps & Pacing (League of Legends: Swarm Ethos):** Distinct, bounded handcrafted maps (not cramped wave boxes, not empty infinite voids), each with interactive map mechanics, reasonable run length (~12–15 min), readable edge-in wave pressure, and choreographed bosses.
- **Real Difficulty & Meta-Progression:** Early runs must feel genuinely tense and challenging—never a sleepy 10-minute cakewalk. Run 1 should let a player push partway, unlock rewarding progression/currency, and *earn* their first full map clear over multiple runs of experience and meta-powerups.
- **Aesthetic Direction:** **Neutral-to-vibrant heroic adventure** in the spirit of *League of Legends / League Swarm / Hearthstone*—inviting, crisp, expressive characters/companions, readable on sunlit/neutral terrain via value and saturation separation.
- **Hard Non-Goals:** Not dark or melancholy (*Vampire Survivors* / *Brotato* gloom); not cute-chibi or blocky mobile slop; **zero WoW / Blizzard names, lore, art, or data**.

## 3. Clean Co-op & Platform Priorities

- **Co-op Ethos:** Direct-invite online co-op where each player cleanly owns their own build and bench. Difficulty stays exciting across 1P–4P and across skill/meta-progression tiers.
- **Non-Goals:** No bench gifting/trading and no forced spatial tether/beam mechanics unless future playtesting explicitly calls for them.
- **Platform:** **Steam/PC (including Steam Deck)** is the primary commercial target; a **zero-install Web build** is the playtest and friend-invite channel; **Mobile** comes later as a port once the game earns traction (keep the sim portable, do not pay a mobile-UI depth tax on PC Day 1).
- **Budget Realism:** Assume **\$0 marketing budget** and **\$0 paid external art workers**. Pick appealing, lovable IPs for players first, then engineer a cohesive \$0 autonomous production pipeline.

## 4. How the Studio Works ("Engine + Lock", Not All Brake)

- **Goals Over Checklists:** Write intent and reasons, not brittle rule lists. Do not overcorrect to the opposite of the last critique—hold the whole picture.
- **Single Evolving Build:** Pick one direction and build it with real feel and audio from the first prototype. Test open design questions via temporary, expiring feature toggles inside one build—no parallel multi-variable shake-offs.
- **Evidence Over Assertion:** Separate `[VERIFIED FACT]`, `[HYPOTHESIS]`, and `[TASTE / JUDGMENT]`. Never invent fake precision before playtesting.
- **One Accountable Creative Owner + Evidence-Seeking Reviewer:** Taste lives with one accountable Creative Owner who holds vision and says yes/no. Replace any "contrarian persona" with an **Evidence-Seeking Skeptical Reviewer** that surfaces risks and prototype questions without inventing opposing laws.
- **Nobody Grades Their Own Work:** An independent judge verifies player-visible outcomes against the running game—not just code diffs. Nothing ships half-migrated in what players see.
- **Coherence Over Accretion:** Spend ~70–80% of effort deepening and polishing existing systems, protecting ~20–30% for genuinely bold bets. Measure progress by **player-facing change** (never spin verification on verification). Cutting is as normal as adding.
- **Direct Playtest Feedback (No F9 UI Mandate):** Do not require an in-game F9 feel-flag button; the Founder provides occasional notes directly. Keep lightweight deterministic replay capture silent under the hood.
- **Multi-Dimensional Quality + Blind Ratchet-Review:** Quality spans all 9 dimensions (`QUALITY_AND_RATCHETS.md`). Day-1 invariants and defect replays block immediately; everything else starts as diagnostics and earns blocking status only after validation. Implementing agents cannot modify ratchets and may escalate tripped ratchets *only* via bare factual packets (zero biasing rationale) to Product/Design.
- **Model Quota Policy:** Use Claude selectively via `<6k`-token strategic dossiers for high-leverage strategy/feature critiques and irreversible/identity approvals when quota allows. When Claude quota is unavailable, keep building reversible work on the strongest available Gemini, mark waves for batched Claude re-judgment upon refresh, and hold only irreversible/identity calls.

## 5. Authority & Priority Order

- **Founder Decides:** Core pillars & IP, any spend above \$0 (or setup budget), legal/store matters, anything public beyond invited playtesters.
- **Studio Authority:** Every reversible engineering, design-iteration, polish, and internal exploration decision proceeds autonomously without waiting to be steered.
- **Priority Order When Principles Collide:**
  1. Bright lines (no bypassing permissions/approvals; zero WoW IP; never move a quality bar in the same change that trips it).
  2. Repo continuity & kill-switch integrity (a fresh stranger can always pick up cleanly from git).
  3. Nothing half-landed in what players see.
  4. Player-facing progress.
  5. Internal process.
