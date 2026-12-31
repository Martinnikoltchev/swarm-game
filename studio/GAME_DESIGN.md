# SUNGLAZE *(Working Title)* — Living Game Design Document

**Archetype:** *Vanguard Squad* (Survivors-like × Auto-Battler) · **Aesthetic:** *SUNGLAZE* (Sunlit Mediterranean Kiln-Craft; League/Hearthstone neutral-vibrant mood — NOT dark/melancholy, NOT cute/blocky, ZERO WoW) · **Platforms:** Steam/PC primary (controller-first + Steam Deck), zero-install Web playtests, Mobile later as a port · **Budget:** **$0 external art & $0 marketing** · **Status:** Living Baseline (2026-12-31 — *not confirmed by people*)

> Every choice below carries its *reason*. Where playtesting hasn't happened yet, we state shape and intent—never fake hard-coded numbers. If real play or testing disproves a reason, change the design and update this document in the same change.

---

## The Pitch

**SUNGLAZE** is a bright, kinetic **1–4P Survivors-like with an Auto-Battler heart** where **everything you draft shows up in your strike**. You pilot an expressive Hero across bounded sunlit citadels, leading a small band of living glazed-ceramic guardians against escalating edge-in swarms and a Boss you know from Minute 0.

As your band fights, a **charging light runs down your line**—strike early for a fast partial burst from your opener, or hold your nerve until the whole band lights up to shatter waves and break a Heavy's lethal swing. Between bursts of footwork, **Level-Ups** open a 5-card tray of composable payloads you slot directly *inside* your guardians (with a live strike preview), while **Hot Kilns** on the map ring the bell, mend broken ceramic, and let you spend Gold & combat-earned Single-Slot Shards to roll for Guardian Pieces, manage a compact sideboard shelf, reorder your line, and **Gild-Fuse** three pieces into gleaming golden form.

Solo stands completely on its own as a tense action-strategy game. Co-op has **no bench gifting** and **no forced spatial tether mechanics**—it shines because your friend's wild band fights beside yours, breaks Heavies, snaps you back up with a strike when you fall, and gives you wild builds to compare.

---

## 1. Core Combat: 360° Band Autonomy & The Charging Chorus Strike

### Why Hero and Band Couple Without Forced Target-Dogpiling
Steering a Hero while an unrelated pet pack auto-plays nearby splits the game in two. Conversely, forcing the whole band to charge onto whatever spot your Hero's strike hit breaks 360° swarm survival: when a Hero's high-AoE blow clears one pocket, dragging guardians onto empty ground wastes swings and leaves your rear flank open.

### The Core Loop in Combat
1. **Start With Two Guardians & 360° Perimeter Coverage:** Runs begin with **two guardians** (so one bad hit never leaves you helpless, and line order matters from Second 1). Guardians maintain 360° autonomous role coverage around your Hero's movement—no fiddly RTS unit micromanagement—while your Hero carries a crisp, lightweight tempo presence so moving and kiting always feels responsive (*your Band remains the overwhelming source of your damage*). *(Stage 1 can optionally test an aimed-rally variant if guardians ever feel too passive spatially.)*
2. **Wait for the Light — The Charging Chorus Strike (Replaces a Plain Cooldown):**
   - A visible **golden-white charge light runs down your band's line (`1 → 2 → 3…`)** as you fight, starting fully lit at the beginning of a run and restarting after each strike.
   - Pressing **Strike** fires your Hero's blow **plus every guardian the light has reached**, escalating everyone's impact the more guardians join in!
     * **Strike early (1–2 lit):** Fast emergency peel or crowd trim led by whoever you put in **Slot 1**.
     * **Wait for the full light:** Screen-shattering full-band crescendo—and **the only way to interrupt a Heavy's slow, guardian-shattering swing**!
   - **Zero Overkill on Cleared Ground:** Each lit guardian unleashes its Chorus payload **from its own perimeter lane toward its own threats** (focusing onto a winding-up Heavy/Boss in range when you strike to break it, then holding 360° defense).
   - **Line Order = Real TFT Positioning:** Slot 1 is your fast emergency responder; middle slots bridge combos; the final slot is your greedy finisher—and **each Hero changes what a position in the line is worth** (e.g., amplifying Slot 1's opener, echoing the last slot, or speeding up charge light).

### Open Composable Synergies (No Bolted-On Trait Checklists)
Instead of flat TFT trait ladders (`2/4/6`), synergies emerge directly from **Guardian Shape × Slotted Payloads × Chorus Line Order**:
- **Guardian = Strike Shape + Personality + Weakness:** Every guardian defines the physical geometry of its part of the strike, carries a distinct personality tied to its rule (e.g., the heavy closer at the end of the line wants the last word), and has **a clear weakness** so there is never one solved cookie-cutter squad.
- **Payloads = Composable Effects Slotted Inside Guardians:** Most payloads work broadly with *anything* (*"every later lit hit bursts planted seeds," "repeat the guardian before you," "double damage when breaking a Heavy's swing"*) alongside roughly **3 iconic elemental pairs** (like resin + fire) rather than bloated pair charts.
- **Zero-Puddle Floor Rule:** Friendly effects **never** leave persistent floor puddles that hide enemy crimson danger rings. States read cleanly on enemy bodies and crisp, fast-clearing bursts.

---

## 2. Movement, Aggro, Cracks & Losing

- **Aggro & Walk-to-Pickups:** The horde **wants your Hero**, colliding with and fighting guardians standing in its lane. **Drops (XP and Gold) must be walked to**—otherwise endless edge-kiting becomes too safe. In Co-op, **what one player picks up, everyone receives in full**, while each player spends their own Gold independently.
- **Two Structural Sanity Checks:**
  1. **Idle Hero + Strong Band MUST Lose** — standing still gets your Hero flanked and broken regardless of band strength.
  2. **Skilled Hero + No Band MUST Lose** — dodging alone cannot clear escalating Surges or Boss checks without building the band.
- **Guardian Shatter-and-Reform:** Rather than 20 noisy HP bars, guardians **visibly crack** under pressure and **shatter into glowing glazed shards** at zero durability—leaving an unmistakable hole in your perimeter. Broken guardians reform slowly on their own (~1 minute), or **all at once when a Kiln rings**. Merged guardians are never permanently lost.
- **How You Lose — Hero Ceramic Cracks (In Stage 1 From Day 1):**
  - Your Hero takes a **small, clear number of discrete hits shown as visible ceramic cracks**, mended **only at a hot Kiln**.
  - In Co-op, **landing a Chorus Strike where a downed friend fell snaps them back up** with a couple of hits left (once per Kiln cycle); the run ends when every Hero is down.
  - After a loss, show clearly **what broke and how close you came**, and restart within seconds.

---

## 3. Two-Beat Progression: Level-Up Payloads & Hot Kiln Rolling

Splitting **fast Level-Up Payload Slotting** from **big Hot Kiln Guardian Rolling** prevents both 60-minute menu drag and spammy 20-micro-pause runs—making every stop dramatic and consequential:

### Beat A — Shared Level-Ups (~10–12 per Run · Free Payload Slotting)
- XP is shared across the party; leveling up triggers a crisp shared pause with **5 Payloads** (no Gold, no full shop clutter).
- Pick **1 free payload** and choose **which Guardian (or your Hero) holds it** (if full, swap an older payload cleanly onto your Sideboard Shelf or replace it). New guardians arrive empty; the Hero has no separate filler upgrades.
- **Live Strike Preview:** The level-up screen **replays your Chorus Strike live with the hovered payload slotted in**, so you see and hear what your choice actually changes without reading paragraphs of tooltips!
- **Slow-Friend Co-op Flow:** Once most players finish picking, a short gentle countdown begins; while waiting, everyone can see the slow player's 5 cards (fun spectator banter!). If the timer expires, their pick waits safely for them at the next Kiln.

### Beat B — Hot Kilns (~3–4 Big Stops per Run · Rolling, Pieces, Line Order & Mending)
- Several **Kilns** stand across every bounded map (always one a short run away), sharing one team heat state: **all hot or all cold together**.
- **Opening a Hot Kiln:** Any teammate can ring a hot Kiln. **A bell chimes, every player and band gathers there, the horde is hurled back, and every shattered guardian and cracked Hero mends whole.** Then everyone spends Gold & Shards to roll for **Guardian Pieces**, manage their **compact 2–3 slot Sideboard Shelf** (for reserve guardians or unmounted payloads / Boss tech swaps), and rearrange their **Chorus Line** (newcomers auto-slot sensibly; keen players optimize order). Afterward, the Kilns go cold.
- **Pacing & Crisis Reheat:** Kilns first heat up at the first Surge, are **always hot before the Boss**, and have a base cooldown slightly longer than the gap between Surges so you must plan *when* to spend—**and whenever guardians shatter or heroes crack, the Kiln warms faster ("Crisis Reheat")** so a battered band can fight to the nearest Kiln for an emergency roll-down without 20 tiny mid-combat pauses!
- **Kiln Door Signifiers:** The Kiln door shows clearly who has broken guardians/cracks and who can afford pieces, and warns when your band looks underpowered for the next Surge.

### Guardian Pieces & Gild-Fusing (Three Become One)
- **Pieces of One Guardian (No Duplicate Bodies on Field):** A band never fields two identical copies of the same guardian. Buying a guardian you already own adds a **Piece**:
  - **1st Piece:** Summons the guardian (empty payload core).
  - **2nd Piece:** Immediately strengthens her and unlocks an extra **payload slot**.
  - **3rd Piece:** **Gild-Fuses her whole in molten gold**, visually ascending her outline/crest and transforming her signature behavior!
- **Zero-Friction Full-Band Pivots:** Kilns keep offering unowned guardians; replacing someone in a full band **refunds that guardian's Gold** and **transfers all her held payloads** cleanly onto the newcomer (even if temporarily over slot count!), or moves her to your compact Sideboard Shelf so pivoting never feels punishing.

### Currencies & Economy (Tested Honestly in Stage 2)
1. **Gold (In-Run Kiln Wallet):** Shared full pickup in co-op, spent individually at Hot Kilns to buy Guardian Pieces and roll the 5-card Kiln tray. Keep Gold tight enough that finishing your chase 3-piece golden guardian is thrilling, not guaranteed. *(Stage 2 tests whether **Kiln-Tier Scaling** alone creates strong save-vs-spend tension across ~3–4 Kilns, or whether **Surge/Kiln Interest** sharpens saving even further—keeping whichever creates richer decisions.)*
2. **Single-Slot Reroll Shard (Layered After Gold Sings):** Earned strictly from **combat risk** (Elites, dangerous map events). Rerolls **ONE specific card slot** at a Kiln (or Level-Up) while preserving the other 4 untouched—a surgical decision Gold cannot buy.
3. **Meta-Currency (Out-of-Run):** Permanent progression & unlocks between runs.

### Draft Pool Discipline
- Keep the active run pool compact (`~12–15` starter guardian types early; curated `~16–20` active pools as the full roster expands) so **unlocking more guardians never dilutes 3-piece Gild-Fusing odds**.

---

## 4. Enemies, Bounded Maps, Progression & Co-op Parity

- **Enemies That Shape Movement & Strike Timing:** Start with three razor-distinct core roles (expanding cleanly once they sing):
  1. **Swarmers** — fast 360° perimeter floods that force constant spacing and carving paths to drops.
  2. **Throwers** — stay out of reach firing crimson danger rings that punish standing still.
  3. **Heavies** — armored juggernauts with a **slow, heavily telegraphed swing that shatters the guardian it aims at**; **only a Chorus Strike joined by most of your standing guardians breaks that swing**!
  *(Add Divers / flanking specialists once the core 3 roles prove sharp.)* Limit stuns/CC that stop the horde from ever hitting back.
- **Bounded Maps, 1 Device Each & Known Boss From Minute 0:** Handcrafted *League Swarm*-style bounded citadels (~15 min combat → ~18 min solo / ~20 min 4P including pauses) with edge-in flowfield waves, 1 memorable map device each (*Tidal Restoration Basin*, *Aqueduct Flood-Sluices*, *Armor-Cracking Firing Hearths*, *Resonant Stone Pillars*), and a **Boss known from Minute 0** so you draft and save intentionally.
- **Alive Minute 1 & Smart Permanent Upgrades:**
  - Teach first: *drag the horde, strike, wait for the light, guardians break and return, walk to drops, slot something into a guardian*. Let Kiln rolling and the sideboard arrive right when they first matter (the first Kiln lets everyone buy something they immediately feel!).
  - **Permanent upgrades stay few and focus on late-run power, crisis resilience, or unlocks**—avoiding flat always-on early stat bloat that makes Run 20's opening sleepy. Higher difficulty tiers raise Minute 1's heat directly.
  - **Co-op Parity:** Parties can play any Map/Tier the Host has unlocked; **active permanent upgrades in a co-op room match the newest player's level** (so veterans don't trivialize a friend's early runs while everyone keeps full Meta-Currency and personal unlocks), and the curated run pool draws cleanly from combined unlocks without bloating pool size.

---

## 5. SUNGLAZE Visual & Audio Direction ($0 Pipeline)

- **Working Title:** *SUNGLAZE* (keep flexible—close to names in use).
- **Sunlit Mediterranean Light on Darker Terracotta Floors:** Bright, inviting daylight over **darker kiln-baked terracotta and weathered limestone** so bright units pop and enemy danger rings remain **crisp crimson** (never washed-out pink on white marble).
- **Rich Glaze Colors (White as Accent Only):** Saturated cobalt, celadon, vermilion, ochre, and plum glazes per guardian with white ceramic strictly as trim—avoiding *League*'s blue-white-gold Porcelain skin line.
- **Invented Kiln-Craft Culture:** Original sunlit cisterns, stepped kiln terraces, and wind-towers—**no generic Greek temple columns** and **avoid the overused word "kintsugi"** (in-world craft: *Gild-Fusing*).
- **Beasts & Heroic Figures FIRST, Vessels SECOND:** Weighty, dignified beasts (lions, cranes, boars, owls) mixed with humanoid wardens/artisans—never walking teapots. Every guardian exposes an **open or translucent glaze-core** visibly showing the payloads it holds (fire, bees, tide, gale, volt).
- **Rigid Jointed Ceramic Construction ($0 Motion Edge):** Ceramic doesn't bend organically. Articulated rigid jointed parts (procedural Blender `bpy` → Three.js Stylized 2.5D) avoid stretchy AI-animation uncanniness and shatter naturally into glazed shards.
- **Gold Reserved Strictly for Merges:** Zero mundane gold trim. Molten gold marks 3-piece **Gild-Fused** completion only, shown via **gilded outlines, posture, and crests**—not screen-blocking unit size.
- **Strict 5-Tier Co-op Visual Hierarchy:** **1. My Hero** (easiest thing on screen to find, with readable ceramic cracks) → **2. My Band** (with crisp charging Chorus light) → **3. Friends' Bands** (dialed-back opacity/brightness) → **4. Distinct Enemy Families** (matte dark silhouettes + top-layer crimson danger rings) → **5. Floor** (low-noise terracotta, zero friendly puddles).
- **Hearthstone Craft Priority:** Invest $0 polish in **crisp card portraits**, **punchy hit-stop, shatter bursts & Kiln bell shockwaves**, and **tactile ceramic sound** (ascending Chorus chimes as the light travels, ceramic crack/shatter cues, roaring Kiln chord on Gild-Fusing).
- **AI License & 10-Second Motion Clip Gate:** Check EU/UK and commercial terms for every AI art/audio tool used (and disclose honestly on Steam if AI assets ship). Before scaling content, build **one 10-second real-engine motion clip** (walking, charging light, striking, shattering, Gild-Fusing, sound, 4-squad fight) and judge it blind against shipped games—never judge art from static stills.

---

## 6. Phased Build Order (Finding Costliest Mistakes First)

> Live version status, active priority stack, idea arbitration, and look-ahead studio scaling live in `studio/ROADMAP.md`.

1. **Stage 0 — Bare Deterministic Core:** Self-playing, self-recording TypeScript `sim-core` (`math-det`, seeded PRNG, bit-exact replays, short clip capture) from commit one.
2. **Stage 1 — Is Leading a Band Fun?:** One Hero (with **Hero Cracks** lose state + instant restart!), two contrasting ready-made 2–3 guardian bands, Swarmers + Throwers + Heavies (with shatter-swing interrupt), plain shapes + rough sound and hit feedback. **No draft and no money yet.** Proves the **Charging Chorus Light** creates real timing tension, two bands feel genuinely different, Idle-Hero & No-Band checks both fail, and Chorus Strike beats the same game without it.
3. **Stage 2 — Does Building the Band Make It Better? + 10-Second Motion Clip:** Add **Level-Up 5-Card Payload Slotting** (with live strike preview), **Hot Kilns** (with Crisis Reheat, Guardian Pieces, Gild-Fusing, compact Sideboard Shelf, and Gold rolling), testing **Kiln-Tier Scaling vs. Surge Interest** and then layering **Single-Slot Reroll Shards** on one hard map with 1 device and 1 known boss. In parallel, build and blind-judge the **10-Second SUNGLAZE Motion Clip**.
4. **Stage 3 — Complete Solo Map 1:** Full SUNGLAZE art, portraits, ceramic audio, lean starter pool, line-redefining Heroes, late/crisis-focused Meta-Upgrades, and escalating difficulty tiers.
5. **Stage 4 — 2P–4P Online Co-op & Map Expansion:** Unified WebSocket lockstep netcode (Web + Steam), shared Level-Up & Hot Kiln pauses, slow-friend spectator countdown, Strike-to-Revive, friend dimming, newest-player Co-op upgrade parity, then Maps 2–4 & curated active pools.

*Explicitly open to empirical testing (never locked in spreadsheets upfront):* 360° perimeter Chorus vs. aimed-rally band movement; Kiln-Tier Scaling alone vs. Surge/Kiln Interest; exact Kiln heat/Crisis Reheat cadence; Sideboard Shelf size (2 vs 3 slots); Single-Slot Shard drop cadence; Hero light-auto presence vs. pure band-as-weapon.
