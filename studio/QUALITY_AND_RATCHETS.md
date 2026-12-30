# Multi-Dimensional Quality & Unbiased Ratchet Governance

> **Core Principle:** Quality has an **Engine** (`hypothesis → prototype → play/sim → keep or kill`) and a **Lock** (ratchets so once the studio learns to see a quality dimension, it never goes blind again). Never invent arbitrary numeric blocking laws before the game has been played.

---

## 1. Three-Tier Graduation Lifecycle

1. **Tier 0 — Day-1 Blockers (Design-Independent Invariants + Defect Vault):**
   - Block merges from Sprint 0: cross-engine determinism, zero crashes/desyncs, frame-time/overdraw budget, **cross-cutting completeness** (nothing half-landed in what players see), readable hazard telegraphs, and every reproduced sim defect frozen forever in the **Regression Replay Vault**.
2. **Tier 1 — Rich Diagnostics (Advisory, Non-Blocking):**
   - Cover all 9 quality dimensions from the first playable build. Inform Creative Owner judgment without creating Goodharted optimization traps.
3. **Tier 2 — Earned Blocking Ratchets:**
   - A Tier 1 diagnostic earns blocking status **only** after passing two gates: **(a) Planted-Fault Calibration** (catches an injected regression with zero false positives on good builds) AND **(b) Human / Creative-Owner Alignment** (matches real playtest judgment).
   - Every blocking ratchet MUST declare `why_it_exists` (in player terms) and `what_makes_it_obsolete`, and audit against **holdout seeds** unseen by builders.

---

## 2. All 9 Quality Dimensions

| # | Dimension | Day-1 Blocker (Tier 0) | Diagnostic → Earned Ratchet (Tier 1 → Tier 2) |
| :-: | :--- | :--- | :--- |
| **1** | **Determinism & Netcode** | Cross-engine tick hash equality; 0 desyncs/crashes in soak & reconnect; `sim_protocol_hash` version gate; lossless serialize/deserialize. | Input-delay p95 feel budget; cosmetic self-prediction snap distance under 80–150ms RTT. |
| **2** | **Performance & Overdraw** | Frame-time p99 budget at target horde density; draw-call / overdraw & heap-stability ceilings. | Steam Deck & integrated-GPU shader timings; web bundle load time. |
| **3** | **Cross-Cutting Completeness** | Any player-visible unit/enemy/map/mechanic is wired across *all* active surfaces: art (`art_epoch`), audio hook, UI/copy, controller/KB/mouse binding, tooltip/codex, and bot awareness. `0` missing textures or fallback draws. | Full-roster contact-sheet visual cohesion review; orphan asset / dead-code scan. |
| **4** | **Combat Pacing & Multi-Skill Difficulty** | Zero un-telegraphed 1-tick unfair deaths; zero wave-spawner stalls. | **3×3 Skill × Meta-Progression Matrix** (*Run-1 Fresh / Run-3 Mid-Meta / Full Meta* × *Novice / Intermediate / Veteran* at 1P–4P): ensures Map 1 stays genuinely tense and multi-run rewarding like *League Swarm*, never a boring 10-min cakewalk. |
| **5** | **Visual Readability & Telegraphs** | Dual-contrast daylight telegraph contrast check (dark-ink outer rim + crimson halo + white core) on neutral-vibrant terrain; hitbox↔silhouette alignment. | Cold-reviewer `<1s` threat/player/hazard identification on frozen peak-chaos 4P frames. |
| **6** | **Economy, Interest & Synergy Health** | Zero negative/NaN/infinite-gold exploits; lossless bench/merge state invariants. | Interest hold-vs-roll-down tension; build-power variance tail (high-roll excitement vs gray-slop flatness); ★3 merge inflection; behavioral distinctiveness (flagging stat clones); synergy diversity. |
| **7** | **Co-op Flow & Independent-Bench Parity** | 1P–4P lobby stability; zero shop/ready deadlocks; strict independent bench isolation. | 1P vs 2P/3P/4P difficulty scaling parity; roll-down downtime ratio; teammate wait friction. |
| **8** | **Onboarding, Learnability & Controls** | Full gamepad + KB + mouse focus reachability across draft/bench/menus; zero overlapping HUD rects. | Cold-reviewer first-run comprehension from live UI alone; tooltip conciseness. |
| **9** | **Meta-Progression & Unlock Feel** | Lossless save schema migration (`vN → vN+1`); zero lost currency/unlocks on death or disconnect. | Run-1 defeat reward momentum (meaningful meta-currency + unlocks even on early loss); runs-to-first-clear progression feel. |

---

## 3. Strict Separation of Powers: The Unbiased Blind Ratchet-Review Protocol

To prevent both **implementers loosening tests to make their job easier** AND **slick rationales biasing product decisions**, we enforce a hard structural firewall:

1. **Write-Authority Lock:** Only **Product / Design** (the Creative Owner who designed the feature intent) may edit `studio/ratchets.json` or revise/retire a ratchet. A CI git-diff check blocks any implementation wave from touching ratchet thresholds or verifier expectations.
2. **The Blind Request Firewall (ZERO Biasing Rationale):**
   - When an implementing agent hits a ratchet it suspects is outdated due to a new feature, it **CANNOT** send a persuasive message, rationale, explanation, or proposed new number to Product/Design.
   - It may submit **ONLY** a schema-validated bare JSON packet (`additionalProperties: false` — any prose or rationale field is rejected before delivery):
     ```json
     {
       "request_id": "RRR-001",
       "feature_id": "FEAT-012",
       "tripped_ratchet_ids": ["difficulty.map1_run1_novice_pressure"],
       "factual_metric_observation": [
         {
           "ratchet_id": "difficulty.map1_run1_novice_pressure",
           "current_bound": "...",
           "observed_value": 0.0,
           "sample_size": 200,
           "seed_range": "4000..4199",
           "commit_sha": "abc1234"
         }
       ]
     }
     ```
3. **Unbiased Product/Design Ruling:**
   - Product/Design receives **only** the bare JSON packet (never the implementer's chat thread), reads its own original `FEAT-*` spec and replays the failing seeds, and issues a binding ruling:
     - `KEEP_RATCHET` — Implementation drifted; fix the code.
     - `REVISE_RATCHET` — Feature intent legitimately moves this bar; Product/Design updates the ratchet in its **own** reviewed commit citing why the old check is obsolete, *before* the feature lands.
     - `RETIRE_RATCHET` — Obsolete condition met; delete cleanly.
4. **Clean Split for Verifier Code Bugs (`INFRA_BUG`):** If a verifier script crashes (exception/parser bug) rather than cleanly evaluating a metric, the implementer files a stack-trace-only `INFRA_BUG` to QA, who fixes the script without altering any threshold.
