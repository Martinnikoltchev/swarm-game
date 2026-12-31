# SUNGLAZE *(Working Title)* — Living Game Design Document

**Mode:** M1 — *Vanguard Squad* (Redesigned) · **Aesthetic:** *SUNGLAZE* (Sunlit Mediterranean Kiln-Craft; League/Hearthstone neutral-vibrant mood — NOT dark/melancholy, NOT cute/blocky, ZERO WoW) · **Platforms:** Steam/PC primary (controller-first + Steam Deck), zero-install Web playtests, Mobile later as a port · **Budget:** **\$0 external art & \$0 marketing** · **Status:** Living Baseline (2026-12-31 — *not confirmed by people*)

> Every choice below carries its *reason*. Where playtesting hasn't happened yet, we state shape and intent—never fake hard-coded numbers. If real play or testing disproves a reason, change the design and update this document in the same change.

---

## The Pitch

**SUNGLAZE** is a bright, kinetic **1–4P Survivors-like with an Auto-Battler heart**. You pilot an expressive Hero across bounded sunlit citadels, leading a small band of living glazed-ceramic guardians against escalating edge-in swarms and a Boss you know from Minute 0. Between bursts of sharp footwork, you draft from a 5-card tray, hold pairs on a sideboard bench, arrange your band's **Chorus Strike** order, bank TFT-style interest across sharp danger Surges, snipe single card slots with combat-earned Shards, and gild-fuse three identical guardians in molten gold.

Solo stands completely on its own as a tense action-strategy game. Co-op has **no bench gifting** and **no forced spatial tether mechanics**—it is fun because your friend's wild band fights beside yours in the same hard battle, covers shattered flanks, pulls you back up when you fall, and gives you wild builds to compare.

---

## 1. Core Fantasy & Hero↔Squad Coupling

### The Swarm Tension (Honoring Both Critique and Founder Pushback)
Early M1 drafts risked bolting two unrelated games together: a Hero dodging like *League of Legends: Swarm* while an independent pet pack played nearby. That diagnosis is right—Hero choice must shape what you draft, and Hero combat must actively drive your band.

A suggested fix had the entire band charge onto whatever target your Hero struck and stay focused there until you walked away. **We explicitly reject forced target-dogpiling (agreeing with the Founder's pushback).** In a 360° swarm game, a Hero's high-AoE strike often clears the exact pocket it hits; dragging all guardians onto dead air wastes swings and collapses your perimeter against incoming flanks.

### The Synthesis: 360° Autonomy + **Chorus Strike** (Resonance Cascade)
Guardians never abandon their perimeter lanes to dogpile cleared ground. Hero and band fuse through two clean physical rules:

1. **360° Autonomous Role Coverage & Gait Coupling:** Guardians continuously fight their own optimal threats by role (vanguards block incoming lanes, flankers peel, ranged covers open arcs)—zero unit-command micro buttons during combat. Your movement sets their stance: while you **sprint**, they flow smoothly beside you with mobile strikes; when you briefly **slow or plant your feet**, they anchor for heavier hits and stronger defense.
2. **Chorus Strike (Ordered Resonance Cascade):** Every guardian visibly carries its elemental **Glaze Payload** inside an open or translucent ceramic core (fire, tide, gale, resin, volt). Unleashing your Hero's **Signature Strike** does two things at once:
   - **Band Infuses Hero:** Your Hero's Signature Strike inherits glaze craft from your band, so picking an AoE cleaver Hero vs. a piercing dash Hero immediately changes which guardians you want to draft.
   - **Resonance Wave in Chorus Order (`1 → 2 → 3…`):** A crisp pulse ripples through your guardians in the **exact sequence you arranged them in the shop**. Each guardian fires or transforms its carried glaze payload **from its OWN position toward its OWN threats**. If your Hero's AoE just wiped the eastern pack, Guardian #1 blasts the western flank, #2 chains lightning across northern divers, and #3 detonates southern swarmers—**zero wasted overkill on empty space, unbroken 360° coverage**, and an unmistakable 5-second visual crescendo!

### Open Cascades Over Rigid Trait Rails
Rather than forcing solved `2/4/6` stat ladders, guardians carry combinatorial *Balatro*-style sequence triggers (*"splits the next pulse,"* *"turns the prior beat's hits brittle,"* *"echoes if the prior hit broke armor"*). Reordering two guardians in your tray rewires how your whole band strikes—and because the cascade runs strictly inside **your own band**, 4-player co-op never devolves into constant background proc noise.

- **Explicit Stage 1/2 Fallback (*Coating + Detonation*):** If playtesting reveals that one Chorus Order is always optimal or too fussy mid-run, pivot cleanly to **Coating + Detonation** (guardians coat their own targets in readable glaze states; the Hero's Signature Strike detonates coated threats across the perimeter).
- **Zero-Puddle Floor Rule:** Friendly guardians **never** leave persistent floor puddles or opaque ground pools. Glaze states read directly on **enemy bodies** plus fast-clearing bursts, keeping the terracotta floor clean for enemy danger telegraphs even in 4P chaos.

---

## 2. Movement, Aggro & Shatter-and-Reform

- **Aggro & Footwork:** The horde **wants your Hero**, so dodging always decides survival, while enemies collide with and fight vanguard guardians standing in their path. Early on, stopping should hurt; later, a strong band earns you a few seconds of anchored ground.
- **Two Non-Negotiable Structural Checks:**
  1. **Idle Hero + Strong Band MUST Lose** — standing still gets your Hero flanked and killed regardless of squad power.
  2. **Skilled Hero + No Band MUST Lose** — dodging alone cannot survive escalating Surges or Boss checks without drafting and merging.
- **Shatter-and-Reform:** Instead of cluttering the screen with 20 miniature health bars, guardians **visibly crack** under pressure. At zero durability they **shatter into glowing glazed shards**, leaving a sudden **felt hole in your defense**—the clearest diegetic signal that *"you're getting weak, spend now!"* After a recovery window, the shards reform whole beside you. **Merged units are never permanently lost.**

---

## 3. Drafting, Roll-Down & Three Distinct Currencies

- **Level-Up Pause:** Leveling up opens a crisp shared pause with **5 cards and 1 free pick**. Grab one and return to combat in two seconds—*or* spend Gold/Shards, adjust Chorus Order, and organize your bench while the screen is already open.
- **Open Shop Anywhere On Demand:** Never force a weakened player to walk across a hostile map to a beacon just to spend their own money. Open the shop **anywhere** when you feel weak. Optional **Map Kilns / Shrines** exist purely to reward daring fights with **better offers or Shards**—never as a gate on basic shopping.
- **Unified Solo & Co-op Pause Model:** Solo and Co-op play as the same game (no personal invulnerability domes that leave teammates outnumbered):
  - **Shared Team Level-Ups** open one clean shared pause with independent trays/benches and a gentle ready-up timer once players lock in.
  - **On-Demand Roll-Downs** allow bounded tactical pauses (with cooldowns/charges, gentle ready timers, and strict lockout during active Boss telegraphs or incoming lethal hits so pausing can never be abused as a dodge button).
- **Hero Growth Alongside Band Growth:** Start with a small band; grant Hero upgrades at special milestones rather than diluting every draft and starving merges.

### Three Currencies (Each Passing the "Distinct Decision" Test)

1. **Gold (In-Run Wallet + Meaningful TFT Interest):** Earned from surviving **sharp danger Surges** and combat drops—paid when a Surge breaks, **never** on passive wall-clock timers (and drop the punishing "going down loses interest" rule). Buys units, squad slots/tiering, and **full 5-card rerolls**. *Decision: Hold across interest breakpoints through a lethal Surge, or roll down now to survive?*
2. **Single-Slot Reroll Shard (Founder's Original Hook):** Earned strictly from **combat risk** (Elites, Map Kilns/Shrines). Rerolls **ONE specific card slot** while keeping the other 4 untouched—something Gold cannot buy! *(Build Discipline: prove Gold + Surge Interest first until it sings alone, then layer and test Single-Slot Shards cleanly.)*
3. **Meta-Currency (Out-of-Run):** Earned every run (win or defeat) for Hero/unit unlocks, starting powerups, and higher difficulty tiers.

### Draft Pool Discipline
- **Lean Starter Pool (`~12–15` unit types):** Ensures new players experience their **first 3-of-a-kind merge within Minutes 2–3** of Run 1, teaching move → Chorus Strike → break/return → draft 1 of 5 → 3 become 1 before introducing money and bench complexity.
- **Curated Active Run Pools (`~16–20` unit types):** As players unlock 40+ units, each run drafts from a curated ~16–20 unit pool shaped by Map, Hero, and collection—so **unlocking new units never dilutes 3★ merge odds**.

---

## 4. Enemies, Bounded Maps, Progression & Co-op Parity

- **4 Enemy Families Shaping Movement:** **Swarmers** (360° perimeter floods), **Heavies** (armored pushers cracking vanguards), **Throwers** (crimson danger rings breaking anchor positions), and **Divers** (telegraphed lungers diving past frontline straight at your Hero)—with clear world identity explaining *who* they are and *why* they shatter glazed craft.
- **Bounded Maps, 1 Device Each & Known Boss From Minute 0:** Handcrafted *League Swarm*-style bounded arenas with edge-in flowfield waves, 1 memorable interactive map device per citadel (*Tidal Restoration Basin*, *Aqueduct Flood-Sluices*, *Armor-Cracking Firing Hearths*, *Resonant Stone Pillars*), and a **Boss visible from Minute 0** so you draft and save intentionally for the ~15-minute climax.
- **Alive Minute 1 & Escalating Difficulty Tiers:** Minute 1 threatens immediately (an idle player dies early). Run 1 is genuinely hard—players get partway, pop rewarding unlocks + Meta-Currency on defeat, and earn their first clear over several runs. **Harder tiers raise the opening heat itself** so full meta-upgrades never turn later runs sleepy.
- **Co-op Unlock Parity (Mixed-Progression Friends):** Parties can enter any Map/Tier the Host has unlocked; the run's curated draft pool draws from the party's combined unlocks (without bloating pool size); baseline meta-power gently normalizes toward the tier floor so newer friends hold their own alongside veterans while earning full personal Meta-Currency and unlocks.

---

## 5. SUNGLAZE Visual & Audio Direction (\$0 Pipeline)

- **Working Title:** *SUNGLAZE* (keep flexible—close to names in use).
- **Sunlit Mediterranean Light on Darker Terracotta Floors:** Bright, inviting daylight over **darker kiln-baked terracotta and weathered limestone** so bright units pop and enemy danger rings remain **crisp crimson** (never washed-out pink on white marble).
- **Rich Glaze Colors (White as Accent Only):** Saturated cobalt, celadon, vermilion, ochre, and plum glazes per guardian with white ceramic strictly as trim—avoiding *League*'s blue-white-gold Porcelain skin line.
- **Invented Kiln-Craft Culture:** Original sunlit cisterns, stepped kiln terraces, and wind-towers—**no generic Greek temple columns** and **drop the overused word "kintsugi"** (in-world craft: *Gild-Fusing*).
- **Beasts & Heroic Figures FIRST, Vessels SECOND:** Weighty, dignified beasts (lions, cranes, boars, owls) mixed with humanoid wardens/artisans—never walking teapots. Every guardian exposes an **open or translucent glaze-core** glowing with its carried element (fire, tide, gale, resin, volt).
- **Rigid Jointed Ceramic Construction (\$0 Motion Edge):** Ceramic doesn't bend organically. Building articulated rigid jointed parts (via procedural Blender `bpy` → Three.js Stylized 2.5D) avoids stretchy AI-animation uncanniness and shatters naturally into glazed shards.
- **Gold Reserved Strictly for Merges:** Zero mundane gold trim. Molten gold announces ★2/★3 merges only, read via **gilded outlines, posture, and crests**—not screen-blocking unit size.
- **Strict 5-Tier Co-op Visual Hierarchy:** **1. My Hero** (easiest thing on screen to find) → **2. My Band** → **3. Friends' Bands** (dialed-back opacity/brightness) → **4. Distinct Enemy Families** (matte dark silhouettes + top-layer crimson danger rings) → **5. Floor** (low-noise terracotta, zero friendly puddles).
- **Hearthstone Craft Priority:** Invest \$0 polish in **crisp card portraits**, **punchy hit-stop & shatter bursts**, and **tactile ceramic sound** (tile clacks on deal, ascending Chorus notes, roaring kiln-chord on merge, glassy shatter when a unit breaks).
- **AI License & 10-Second Motion Clip Gate:** Check EU/UK and commercial terms for every AI art/audio tool used (and plan honest Steam disclosure if AI assets ship). Before scaling content, build **one 10-second real-engine motion clip** (walking, striking, shattering, merging, sound, full 4-squad fight) and judge it blind against shipped games—never judge art from static concept stills.

---

## 6. Phased Build Order (Finding Costliest Mistakes First)

1. **Stage 0 — Bare Deterministic Core:** Self-playing, self-recording TypeScript `sim-core` (`math-det`, seeded PRNG, bit-exact replays, short clip capture) from commit one.
2. **Stage 1 — Is Leading a Squad Fun?:** One Hero, two contrasting ready-made bands, four enemy roles, plain shapes + rough sound and hit feedback. **No draft and no money yet.** Proves close fighters land hits while moving, two bands feel different, Idle-Hero & No-Band checks both fail, and **Chorus Strike** beats the same game without it.
3. **Stage 2 — Does Building the Squad Make It Better? + 10-Second Motion Clip:** Add 5-card level-up draft, bench, 3-of-a-kind merging, Chorus ordering, Surge-paid Gold + interest, on-demand roll-down, then Single-Slot Shards on one hard map with 1 device and 1 known boss. In parallel, build and blind-judge the **10-Second SUNGLAZE Motion Clip**.
4. **Stage 3 — Complete Solo Map 1:** Full SUNGLAZE art, portraits, audio, lean starter pool, rule-changing Heroes, hard Run-1 progression + Meta-Currency unlocks, and escalating tiers.
5. **Stage 4 — 2P–4P Online Co-op & Map Expansion:** Unified WebSocket lockstep netcode (Web + Steam), shared pause/roll-down flow, friend dimming, revives, Co-op Unlock Parity, then Maps 2–4 & curated active pools.

*Explicitly open to testing (never locked in spreadsheets upfront):* Chorus Order vs. Coating+Detonation fallback; 6-copy vs. 9-copy ★3 curve; Surge interest steps/caps; co-op roll-down cooldown/ready timers; Single-Slot Shard drop cadence.
