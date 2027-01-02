# SUNGLAZE *(Working Title)* — Living Game Design Document

**Archetype:** *Vanguard Squad* (Survivors-like × Auto-Battler) · **Aesthetic:** *SUNGLAZE* (Sunlit Mediterranean Kiln-Craft; League/Hearthstone neutral-vibrant mood — NOT dark/melancholy, NOT cute/blocky, ZERO WoW) · **Platforms:** Steam/PC primary (controller-first + Steam Deck), zero-install Web playtests, Mobile later as a port · **Budget:** **$0 external art & $0 marketing** · **Status:** `v0.5` (`Making`) active (*"not confirmed by people"*)

> Every choice below carries its *reason*. Where playtesting hasn't happened yet, we state shape and intent—never fake hard-coded numbers. If real play or testing disproves a reason, change the design and update this document in the same change. Live telemetry snapshots and current tasks live in `project/state/rounds.jsonl` and GitHub Issues, not here.

---

## The Pitch

**SUNGLAZE** is a bright, kinetic **1–4P Survivors-like with an Auto-Battler heart** where **everything you draft shows up in your strike**. You pilot an expressive Hero across bounded sunlit citadels, leading a small band of living glazed-ceramic guardians against escalating edge-in swarms and a Boss you know from Minute 0.

As your band fights, a **charging light runs down your line**—strike early for a fast partial burst from your opener, or hold your nerve until the whole band lights up to shatter waves and break a Heavy's lethal swing. Between bursts of footwork, **Level-Ups** open a 5-card tray of composable payloads you slot directly *inside* your guardians (with a live strike preview), while **Hot Kilns** on the map ring the bell, mend broken ceramic, and let you spend Gold & combat-earned Single-Slot Shards to roll for Guardian Pieces, manage a compact sideboard shelf, reorder your line, and **Gild-Fuse** three pieces into gleaming golden form.

Solo stands completely on its own as a tense action-strategy game. Co-op has **no bench gifting** and **no forced spatial tether mechanics**—it shines because your friend's wild band fights beside yours, breaks Heavies, snaps you back up with a strike when you fall, and gives you wild builds to compare.

---

## Directorial Spine (Identity Invariants, Playground & Market Wedge)

### Band A — Identity Invariants & The Anti-Sanding Rule *(Protect Fiercely)*
1. **Sunlit Invented Kiln-Craft:** Neutral-to-vibrant Mediterranean daylight and rich varied glazes over darker terracotta/limestone floors—never dark/melancholy void slop, never cute-chibi/blocky, never generic Greek marble temples, and gold strictly reserved for 3-piece Gild-Fusing.
2. **Everything Drafted Shows Up in Your Chorus Strike:** Hero footwork and band line order fuse through the Charging Chorus Light; slotted payloads visibly transform attacks and break telegraphed Heavy swings.
3. **Two-Beat Pacing:** Fast, kinetic Level-Up Payload Slotting separated cleanly from consequential Hot Kiln rolling, mending, and Gild-Fusing—preventing 60-minute shop drag.
4. **Independent 1–4P Co-op:** Solo stands complete; co-op has zero bench gifting and zero forced spatial tethers.
5. **The Anti-Sanding Rule:** **Never dilute edge-in swarm chaos, build-breaking synergies, or bold visual hooks just to tidy a static screenshot.** Solve visual crowding through value contrast, 5-tier silhouette hierarchy, and clean VFX layering—never by shrinking the horde or flattening weird builds into polite symmetry.

### Band B — Creative Playground *(Push Boldly Here)*
- **Line-Redefining Non-Hoplite Heroes:** Original kiln-craft artisans, bell-ringers, and glaze-smiths whose passives warp Chorus line order (amplifying openers, echoing closers, rewiring charge cadence).
- **Build-Breaking Payloads & Quirks:** High-variance composable payloads, elemental pair bursts, and risk-reward quirks that visibly reshape how a band plays.
- **Bounded Citadel Devices & Choreographed Bosses:** Escalating Maps 2–4 (*Tidal Restoration Basin*, *Aqueduct Flood-Sluices*, *Armor-Cracking Firing Hearths*) with Bosses known from Minute 0 so players draft counter-tech ahead of time.

### Our Wedge (Against Verified Genre Rivals)
- **vs. *AutoBeast Survivors*:** True 1–4P online co-op, Hero↔Band Charging Chorus Light, bounded interactive citadel maps, two-beat progression (zero 60-minute shop drag), and dignified sunlit ceramic craft.
- **vs. *Blood of Rome* & *Centuria Arena*:** Deep Level-Up Payload Slotting, Hot Kiln Gild-Fusing, Sideboard & Single-Slot Shards, punchy ~15-minute runs with real League-Swarm tension, and engineered zero-puddle 5-tier readability.
- **vs. *Undead Night Crew* & *League of Legends: Swarm*:** Full auto-battler drafting/merging/interest economy paired with choreographed known Bosses and open composable synergies rather than rigid weapon+passive rails.

---

## 1. Core Combat: 360° Band Autonomy & The Charging Chorus Strike

### Why Hero and Band Couple Without Forced Target-Dogpiling
Steering a Hero while an unrelated pet pack auto-plays nearby splits the game in two. Conversely, forcing the whole band to charge onto whatever spot your Hero's strike hit breaks 360° swarm survival: when a Hero's high-AoE blow clears one pocket, dragging guardians onto empty ground wastes swings and leaves your rear flank open.

### The Core Loop in Combat
1. **Start With Two Guardians & True 360° Role-Based Perimeter Autonomy:** Runs begin with **two guardians** (so one bad hit never leaves you helpless, and line order matters from Second 1). Guardians maintain genuine **role-based 360° perimeter spacing** around your Hero's movement—Vanguards step forward toward lane threats while ranged/support units hold flanking arcs with mutual separation (no fiddly RTS micromanagement, and no glued center-circle pileup)—while your Hero carries a crisp, lightweight tempo presence so moving and kiting always feels responsive (*your Band remains the overwhelming source of your damage*).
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
- **Payloads = Composable Effects Slotted Inside Guardians (or Hero):** Every payload has real effect on both Guardians and the Hero, and **double-slotting a payload on a 2-slot Guardian genuinely stacks**. Most payloads work broadly with *anything* (*"every later lit hit bursts planted seeds," "repeat the guardian before you," "double damage when breaking a Heavy's swing"*) alongside **3 iconic elemental pairs** (`Resin + Ember = Flash-Kiln`, `Ember + Tide = Steam`, `Resin + Tide = Brittle`) rather than bloated pair charts.
- **Zero-Puddle Floor Rule:** Friendly effects **never** leave persistent floor puddles that hide enemy crimson danger rings. States read cleanly on enemy bodies and crisp, fast-clearing bursts.

---

## 2. Movement, Aggro, Cracks & Losing

- **Aggro & Walk-to-Pickups:** The horde **wants your Hero**, colliding with and fighting guardians standing in its lane. **Drops (XP and Gold) must be walked to**—otherwise endless edge-kiting becomes too safe. In Co-op, **what one player picks up, everyone receives in full**, while each player spends their own Gold independently.
- **Two Structural Sanity Checks + Positive Winnability:**
  1. **Idle Hero + Strong Band MUST Lose** — standing still gets your Hero flanked and broken regardless of band strength.
  2. **Skilled Hero + No Band MUST Lose** — dodging alone cannot clear escalating Surges or Boss checks without building the band.
  3. **Skilled Hero + Synergistic Band MUST Win** — strong play and intentional drafting must beat the Boss at a healthy non-zero rate.
- **Guardian Shatter-and-Reform:** Rather than 20 noisy HP bars, guardians **visibly crack** under pressure and **shatter into glowing glazed shards** at zero durability—leaving an unmistakable hole in your perimeter. Broken guardians reform slowly on their own (~1 minute), or **all at once when a Kiln rings**. Merged guardians are never permanently lost.
- **How You Lose — Hero Ceramic Cracks:**
  - Your Hero takes a **small, clear number of discrete hits shown as visible ceramic cracks**, mended **only at a hot Kiln**.
  - In Co-op, **landing a Chorus Strike where a downed friend fell snaps them back up** with a couple of hits left (once per Kiln cycle); the run ends when every Hero is down.
  - Runs open cleanly on a **Title Screen** (never Frame-0 AFK death). After a loss, show clearly **what broke and how close you came**, and restart within seconds.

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
- **Opening a Hot Kiln:** Any teammate can ring a hot Kiln. **A bell chimes, every player and band gathers there, the horde is hurled back, and every shattered guardian and cracked Hero mends whole.** Then everyone spends Gold & Shards to roll for **Guardian Pieces**, manage their **unified 3-slot Sideboard Shelf** (for reserve guardians or unmounted payloads / Boss tech swaps), and rearrange their **Chorus Line** (newcomers auto-slot sensibly; keen players optimize order). Afterward, the Kilns go cold.
- **Pacing & Crisis Reheat:** Kilns first heat up at the first Surge, are **always hot before the Boss**, and have a base cooldown slightly longer than the gap between Surges so you must plan *when* to spend—**and whenever guardians shatter or heroes crack, the Kiln warms faster ("Crisis Reheat")** so a battered band can fight to the nearest Kiln for an emergency roll-down without 20 tiny mid-combat pauses!
- **Kiln Door Signifiers:** The Kiln door shows clearly who has broken guardians/cracks and who can afford pieces, and warns when your band looks underpowered for the next Surge.

### Guardian Pieces & Gild-Fusing (Three Become One)
- **Pieces of One Guardian (No Duplicate Bodies on Field):** A band never fields two identical copies of the same guardian. Buying a guardian you already own adds a **Piece**:
  - **1st Piece:** Summons the guardian (empty payload core).
  - **2nd Piece:** Immediately strengthens her and unlocks an extra **payload slot**.
  - **3rd Piece:** **Gild-Fuses her whole in molten gold**, visually ascending her outline/crest and transforming her signature behavior!
- **Zero-Friction Full-Band Pivots:** Kilns keep offering unowned guardians; replacing someone in a full band **refunds that guardian's Gold** and **transfers all her held payloads** cleanly onto the newcomer (even if temporarily over slot count!), or moves her to your 3-slot Sideboard Shelf so pivoting never feels punishing.

### Currencies & Economy (`surge_interest` Spatially Validated `KEEP` in `ROUND-011`, *"not confirmed by people"*)
1. **Gold (In-Run Kiln Wallet):** Active bands cap at **`4` guardians** (`maxActiveBandSize: 4`) with **`1` Hero payload slot** and **`1→2` Guardian payload slots** (2nd slot unlocked at Piece 2). Gold is shared on pickup in target co-op (`v0.6`; collector-only in current `v6`), spent individually at Hot Kilns to buy Tier 1 Guardian Pieces (`6g`), Tier 2+ **`10g` 2-piece Forged Bundles**, roll the 5-card Kiln tray (`2g` at Tiers 1–2; **`1g` at Tier 3+** via `getKilnRollCost`), or **Lock/Freeze** unbought offers for the next Kiln visit (`L`; lock auto-clears on arrival and stamps only preserved cards, while unlocked purchases mark only the bought slot sold). Selling active (last-guardian blocked) or reserve guardians refunds full Gold and transfers all payloads losslessly. Interest pays `+1g` per `5g` held (capped `+4g`, 4 diamond pips) alongside `Tier` stipends. **40-seed spatial A/B (`ROUND-011`):** `surge_interest` beat `kiln_tier` on Draft-Impact Swap (`+22.5%` / `+119.1s` vs. `+17.5%` / `+80.7s`) and produced genuine spend-vs-save risk-reward (`saver` `+10.0%` peak win vs. `greedy` `+77.9s` mid-game survival).
2. **Single-Slot Reroll Shard (Layered After Gold Sings):** Earned strictly from **combat risk** (Elites, dangerous map events). Rerolls **ONE specific card slot** at a Kiln (or Level-Up) while preserving the other 4 untouched—a surgical decision Gold cannot buy.
3. **Meta-Currency (Out-of-Run):** Permanent progression & unlocks between runs, persisted inside our versioned `SaveEnvelope`.

### Draft Pool Discipline
- Keep the active run pool compact (`~12–15` starter guardian types early; curated `~16–20` active pools as the full roster expands) so **unlocking more guardians never dilutes 3-piece Gild-Fusing odds**.

---

## 4. Enemies, Bounded Maps, Progression & Co-op Parity

- **Enemies That Shape Movement & Strike Timing:** Start with three razor-distinct core roles (expanding cleanly once they sing):
  1. **Swarmers** — fast 360° perimeter floods that force constant spacing and carving paths to drops.
  2. **Throwers** — stay out of reach firing crimson danger rings that punish standing still.
  3. **Heavies** — armored juggernauts with a **slow, heavily telegraphed, range-checked swing that shatters the guardian it hits**; **only a full-band Chorus Strike breaks that swing**!
  *(Add Divers / flanking specialists once the core 3 roles prove sharp.)* Limit stuns/CC that stop the horde from ever hitting back.
- **Bounded Maps, 1 Device Each & Known Boss From Minute 0:** Handcrafted *League Swarm*-style **scrolling bounded citadels** (~10–15 min combat → ~15–20 min including pauses) with edge-in flowfield waves, 1 memorable map device each (*Resonant Stone Pillars* on Map 1, plus *Tidal Restoration Basin*, *Aqueduct Flood-Sluices*, *Armor-Cracking Firing Hearths*), and a **Boss known from Minute 0** so you draft and save intentionally.
- **Alive Minute 1 & Smart Permanent Upgrades:**
  - **Hard from the start, worth coming back to:** Run 1 gets roughly halfway and unlocks meaningful progression; beating a map takes several runs through both player skill and permanent power—never ten easy, sleepy opening minutes.
  - Teach first: *drag the horde, strike, wait for the light, guardians break and return, walk to drops, slot something into a guardian*. Let Kiln rolling and the sideboard arrive right when they first matter (the first Kiln lets everyone buy something they immediately feel!).
  - **Permanent upgrades stay few and focus on late-run power, crisis resilience, or unlocks**—avoiding flat always-on early stat bloat that makes Run 20's opening sleepy. Higher difficulty tiers raise Minute 1's heat directly.
  - **Co-op Parity:** Parties can play any Map/Tier the Host has unlocked; **active permanent upgrades in a co-op room match the newest player's level** (so veterans don't trivialize a friend's early runs while everyone keeps full Meta-Currency and personal unlocks), and the curated run pool draws cleanly from combined unlocks without bloating pool size.

---

## 5. SUNGLAZE Visual & Audio Direction ($0 Pipeline)

- **Working Title:** *SUNGLAZE* (keep flexible—close to names in use).
- **Sunlit Mediterranean Light on Darker Terracotta Floors:** Bright, inviting diagonal daylight and cast shadows over **darker kiln-baked terracotta and weathered limestone** so bright units pop and enemy danger rings remain **crisp crimson** (never washed-out pink on white marble) across 16:9 and 16:10 viewports with zero side-bar artifacts.
- **Rich Glaze Colors (White as Accent Only):** Saturated cobalt, celadon, vermilion, ochre, and plum glazes per guardian with white ceramic strictly as trim—avoiding *League*'s blue-white-gold Porcelain skin line.
- **Invented Kiln-Craft Culture:** Original sunlit cisterns, stepped kiln terraces, and wind-towers—**no generic Greek temple columns** and **avoid the overused word "kintsugi"** (in-world craft: *Gild-Fusing*).
- **Beasts & Heroic Figures FIRST, Vessels SECOND:** Weighty, dignified beasts (lions, cranes, boars, owls) mixed with humanoid wardens/artisans—never walking teapots or chibi blobs. Every guardian exposes an **open or translucent glaze-core** visibly showing the payloads it holds (fire, bees, tide, gale, volt).
- **WebGL2 2.5D Stylized Shaders + `$0` Baked Sprite/Portrait Atlases (Retiring Pure Canvas 2D Beziers & Offline Blender-in-VM):**
  - Hand-typed Canvas 2D Bezier paths (`art-entities.ts`) cannot scale to 25+ guardians, 4 scrolling maps, and *Hearthstone*-caliber portraits without a visual cohesion wall and CPU overdraw collapse; meanwhile offline cloud VMs lack `blender` and npm `Three.js` while supporting **WebGL2 (`webgl2: true`)**.
  - Render behind clean **`ArenaRenderer` + `PortraitProvider`** interfaces using **zero-dep WebGL2 2.5D stylized cel/glaze/lighting shaders** (directional sunlight, normal/rim specular glaze, soft ground shadows, water caustics, bloom/heat-glow, GPU-instanced swarms & VFX) paired with **baked `$0` sprite & portrait atlases** (authored offline via `$0` AI-generated/processed sheets or online via GitHub Actions Blender `bpy` renders, with rigid articulated ceramic parts that shatter cleanly into shards).
  - **Whole-Cast Cohesion Only (`Hard Floor #4`):** Upgrade the entire visible cast, enemies, props, portraits, and lighting together—never merge partial-cast art swaps into `main`.
- **Gold Reserved Strictly for Merges:** Zero mundane gold trim. Molten gold marks 3-piece **Gild-Fused** completion only, shown via **gilded outlines, posture, and crests**—not screen-blocking unit size.
- **Strict 5-Tier Co-op Visual Hierarchy:** **1. My Hero** (easiest thing on screen to find, with readable ceramic cracks + low-HP screen danger cue) → **2. My Band** (with crisp charging Chorus light) → **3. Friends' Bands** (dialed-back opacity/brightness) → **4. Distinct Enemy Families** (matte dark silhouettes + top-layer crimson danger rings) → **5. Floor** (low-noise terracotta, zero friendly puddles).
- **Hearthstone Craft Priority & Priority-Mixed Ceramic Audio:** Invest $0 polish in **crisp card portraits**, **punchy hit-stop, shatter bursts & Kiln bell shockwaves**, and **tactile priority-mixed ceramic sound** (ascending Chorus chimes, ceramic crack/shatter cues, roaring Kiln chord on Gild-Fusing, pitch/velocity variation, stereo panning, and adaptive ambience/music stems, verified objectively by acoustic DSP telemetry while keeping subjective mix feel `"unjudged"` until truly heard).
- **Asset Provenance & External Benchmark Gate:** Log every baked atlas, portrait, shader pack, audio stem, or reference in `game/content/ASSETS.md` immediately; commercial rights and Steam AI disclosure belong strictly to the Founder. Before scaling content, judge real-engine captures blind against **`project/benchmarks/COMPETITOR_MAP.md` + `project/benchmarks/ANTI_SLOP.md` + checked-in `project/benchmarks/references/` + general commercial storefront standards**—never judge visual readiness from internal self-A/B alone.

---

## 6. Still Open (Empirical Questions)

> Build order, studio modes (`Finding` / `Making` / `Finishing`), version exit questions, and idea arbitration live in `project/state/ROADMAP.md`. *(Settled in `ROUND-006`: unified 3-slot Sideboard Shelf and Map 1 Resonant Stone Pillars.)*

*Explicitly open to empirical testing (never locked in spreadsheets upfront):*
- **Role-based 360° perimeter autonomy vs. aimed-rally band movement** on larger scrolling maps (`v0.5` 10–12m run pacing). *(Settled in `ROUND-011`: `surge_interest` spatially validated `KEEP`, see `project/state/DECISIONS.md`.)*
- **Exact Kiln heat / Crisis Reheat cadence** and **Single-Slot Shard drop cadence** (balancing combat-to-pause ratio so early minutes feel kinetic, not menu-heavy).
- **Hero lightweight auto-presence vs. pure band-as-weapon** feel once scrolling combat and Boss pacing are online.

---

## 7. Behavioral Regression Invariants (Survive Any Code Rebuild)

*Timeless, engine-agnostic gameplay, UX, and determinism invariants earned through prior rounds and audits. Any subsystem rewrite or clean-slate rebuild of `game/` MUST preserve every invariant below (without locking narrow tactical tuning constants):*

1. **Clean Title Front Door (Zero Frame-0 Ambush):** Runs always open on a Title Screen with zero active enemy damage until the player starts—never Frame-0 AFK losses.
2. **Simultaneous Failure Canaries & Positive Winnability:** Standing still with a strong band MUST lose, dodging without building a band MUST lose, and an active synergistic build MUST beat the Boss at a healthy non-trivial rate—verified strictly in full spatial simulation, never hardcoded abstract shortcuts.
3. **Non-Mutating Deterministic Core & Lossless Snapshots:** Stepping the simulation never mutates input state, excludes cosmetic FX from authoritative state hashes, derives protocol hashes automatically from live rules/catalogs, and round-trips save/state snapshots losslessly across JS engines.
4. **Every Player Command Must Observably Mutate State:** All draft, shop/Kiln, sideboard, reorder, lock, sell, and reroll commands must execute real state changes (zero silent no-ops), block selling the final active guardian, and transfer held upgrades losslessly on sell or swap.
5. **Honest Shop & Economy Semantics:** Purchases, sells, locks, and rolls must mutate offers and gold accurately (buying marks only the purchased slot sold, locked offers persist faithfully as displayed), and every currency, cost, and bonus readout shown in the UI must match the simulation's real payout math.
6. **True 360° Role-Based Band Spacing & Interruptible Heavy Swings:** Guardians hold role-based perimeter arcs around the Hero (no target-dogpiling onto empty ground, no glued center pileup), while Heavy swings are slow, range-checked, unmistakably telegraphed in crimson, and interruptible ONLY by a full-band Charging Chorus Strike.
7. **Composable Stacking Payloads & Zero Friendly Floor Puddles:** Every payload works meaningfully wherever it can be slotted (Guardians or Hero), stacking duplicate payloads genuinely compounds their effect, and friendly effects leave zero persistent floor puddles that hide crimson enemy danger rings.
8. **Controller-First 2D Focus & Modal-Gated Hotkeys:** Title, Level-Up, Hot Kiln, Pause, and End overlays share a real 2D focus state machine across gamepad, keyboard, and mouse with zero dead ends, zero overlapping or clipped controls across supported 16:9 and 16:10 viewports, and strictly modal-gated restart/wipe hotkeys.
9. **Whole-Surface Visual Cohesion & External Benchmark Honesty (`Hard Floor #4`):** Enforce mechanical catalog-to-manifest cohort parity (`HF4a`) and differential surface-scoped cohesion (`HF4b`), never mixing upgraded and legacy art bars on screen, and never treating internal self-A/B wins as visual readiness without blind evaluation against `COMPETITOR_MAP.md`, `ANTI_SLOP.md`, checked-in external references, and commercial storefront standards.
10. **Clean Arena Framing & Bounded Priority-Mixed Audio:** Combat arenas hold clean 16:9/16:10 framing with zero wall-clipped VFX/telegraphs or Boss-bar overlaps, and live audio runs through one voice-capped priority mixer producing finite, non-silent, non-clipped output with zero dropped critical Tier-3 cues.
