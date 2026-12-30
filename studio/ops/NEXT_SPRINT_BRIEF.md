# Next Sprint Brief — Sprint 0 (Ready Upon Founder Mode + IP Pick)

> **Cold-Boot Target:** Read `studio/STANDING_INTENT.md` + this file (`< 3,000` tokens total), check `studio/STUDIO_STATE.json` and absence of `studio/HALT`.

## Trigger to Start
Founder selects **1 of the 3 Modes** (`M1 Vanguard Squad`, `M2 Arsenal Forge`, or `M3 Banner & Captain`) and **1 of the 4 Neutral-Vibrant IPs** (`BRIARCREST`, `SUNDRIFT`, `SOLSTRIDE`, or `SUNGLAZE`) — plus confirms the one-time setup choices (GitHub repo, starting continuity mode).

## Sprint 0 Goal (1–2 Weeks Equivalent in 3–4 Bounded Waves)
Ship a **playable Solo + 2-Player Web build** of **Map 1** with **real movement feel, sound effects, daylight/neutral visual style slice, and the full core auto-battler loop** (5-card draft, bench, 3-of-a-kind merge, TFT interest + on-demand roll-down, edge-in waves + Map 1 landmark mechanic + Mini-Boss/Boss) so the Founder's very first 15–20 minute playtest answers the single highest-leverage question:

> **Playtest 1 Question:** Does *fight → greed interest vs. emergency roll-down → draft/bench/merge → fight* feel genuinely thrilling, hard, and clear in Solo and 2P Co-op?

## Wave Plan
1. **Wave 1 (One-Way Doors & Core Sim):** Scaffold strict TypeScript monorepo (`packages/sim-core` w/ `math-det` + ESLint determinism ban + `serializeState/deserializeState`, `packages/net-relay` WebSocket lockstep, `packages/content`).
2. **Wave 2 (Playable Direction 0 Loop + Chosen Mode + Audio/Feel):** Implement Map 1 bounded arena + edge-in flowfield waves + landmark mechanic + 5-card shop/bench/merge/interest + controller-first draft UI + synthesized punchy SFX/hitstop + 1 time-boxed Playtest-1 toggle.
3. **Wave 3 (Neutral-Vibrant Visual Slice & Co-op Verification):** Wire chosen renderer (`Three.js` 2.5D or `PixiJS v8` graphic-cel) behind `RenderState` with Daylight Readability Layering + 2P WebSocket co-op + Tier 0 Day-1 Blockers (cross-engine determinism, 0 crashes, silent replay capture) + initial 3×3 Difficulty Diagnostic.
4. **Wave 4 (Independent Judge & Playtest Handoff):** Author-isolated Evidence-Seeking Reviewer inspects live running build + replays; deploy unlisted playtest preview URL; write compact Playtest 1 brief for the Founder.
