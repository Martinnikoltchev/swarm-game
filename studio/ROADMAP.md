# Studio Roadmap & Idea Arbitration (Living Big Picture)

> Owned by **Product Lead**. Our single strategic map from bare prototype to Steam launch—defined by **player-facing exit truths**, never ticket checklists or fake dates. Keep concise (~600 words max) and prune shipped versions.

## 1. Release Arc (`v0.0` → `v1.0` Steam)

- **`v0.0` [Active] — Studio Boot (`ROUND-000`):** Fresh cloud VM boots on a strong model; blind judge isolation, 3-field ratchet firewall, 24h silence alarm, and release notes all proven live.
- **`v0.1` [Next] — Stage 0 (Deterministic Core):** Self-playing, self-recording TypeScript `sim-core` (`math-det`, bit-exact replays, headless clip capture) compiles and runs green.
- **`v0.2` [Planned] — Stage 1 (Combat Feel):** Plain shapes + rough audio prove **Charging Chorus Light**, **Hero Cracks** lose state + instant restart, and **Heavy shatter-swing interrupts** feel alive (Idle-Hero & No-Band canaries lose; Chorus Strike beats the game without it).
- **`v0.3` [Planned] — Stage 2A (Auto-Battler Loop):** Level-Up 5-card Payload Slotting (live preview), **Hot Kilns** (Crisis Reheat, Guardian Pieces, Gild-Fusing, compact sideboard shelf, Gold rolling), Map 1 device + Minute-0 Boss, and empirical economy proof (Kiln-Tier Scaling vs. Surge Interest; Single-Slot Shards).
- **`v0.4` [Planned] — Stage 2B (SUNGLAZE Motion Proof):** One 10-second real-engine clip (rigid-jointed glazed guardians, visible cores, dark terracotta contrast, crimson telegraphs, shattering, Gild-Fusing, ceramic audio, 4-squad readability) passes blind comparison against shipped rivals *before* scaling content.
- **`v0.5` [Planned] — Stage 3 (Complete Solo Map 1 / Friends Alpha):** Full SUNGLAZE art, portraits, 2–3 line-redefining Heroes, ~12–15 starter guardians, late/crisis meta-upgrades, difficulty tiers, controller/Steam Deck UI. *(First solo build for real human playtests.)*
- **`v0.6` [Planned] — Stage 4 (2P–4P Online Co-op):** Unified WebSocket lockstep netcode, shared Level-Up & Kiln pauses, slow-friend spectator countdown, Strike-to-Revive, friend dimming, newest-player upgrade parity, web playtest links.
- **`v0.7` [Planned] — Steam Demo / Next Fest:** Maps 2–3 + bosses, ~20–25 guardians via curated pools, 4–5 Heroes, cold-stranger onboarding, Steam Deck perf pass. *(Needs human playtests + Founder store signoff.)*
- **`v0.8–v0.9` [Planned] — Commercial Hardening & Packaging:** Map 4, full Boss roster, Electron + Steamworks, telemetry-backed balance, AI-disclosure & license audit, launch QA.
- **`v1.0` [Planned] — Steam Launch** (mobile evaluated after Steam traction).

## 2. Active Version Priority Stack (Top Bets Only)

Work inside this stack moves fast with zero extra signoff; off-stack ideas enter Section 3 first.

1. **Prove cloud loop (`v0.0` / `ROUND-000`):** Verify `AGENTS.md`/`.agents/` discovery, `scripts/setup-env.sh`, strong model tier, non-interactive `/teamwork` vs. `/swarm` fallback, blind isolation, 3-field ratchet firewall, silence alarm email, and release-note delivery.
2. **Open `v0.1` (`Stage 0`):** Stand up pure deterministic `packages/sim-core` + `math-det` lint bans + bit-exact replay & clip capture harness.

## 3. Idea Intake & Parking Lot

Any specialist, judge, or retro drops off-stack ideas here (1–2 lines) rather than hijacking the active round. **Product Lead** arbitrates as `ADOPT_NOW` (naming what is displaced/cut), `PARK_FOR_MILESTONE`, or `REJECT` (1-line lesson in `studio/ROUND_STATE.md`).

- **Pending Arbitration:** *(Empty)*
- **Parked (`v0.2` fallback):** Aim-rally band movement test—only if 360° autonomy feels detached in Stage 1 clips.
- **Parked (`v0.5`):** Diver / flanking enemy role once Swarmers, Throwers, and Heavies sing on Map 1.
- **Parked (`v0.7`):** Curated active run pools as roster passes ~16–20 guardians so unlocks never dilute Gild-Fusing odds.

## 4. Studio Capability Horizon (1–2 Versions Ahead)

Prepare tooling and general sensors just before a milestone needs them—never premature factories, never mid-sprint scrambling:

- **Ahead of `v0.2`:** Headless replay-to-clip renderer, rough WebAudio SFX harness, Idle-Hero & No-Band canary bots.
- **Ahead of `v0.4`:** Rigid-jointed 2.5D pipeline (`bpy`/Three.js), EU/UK commercial AI-tool license check, automated contrast & 4-squad overdraw checks.
- **Ahead of `v0.6`:** Multi-client lockstep soak harness (jitter, reconnect, shared-pause sync, relay bandwidth cost model).
