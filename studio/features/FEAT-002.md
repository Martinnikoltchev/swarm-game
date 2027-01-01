# FEAT-002 — `v0.2` Core Playable Contrast & Chorus Finding Slice

**Round:** `ROUND-004` · **Version & Mode:** `v0.2` (`Finding`) · **Owner:** Product Lead (pre-implementation brief) · **Status:** Ready to build (*"not confirmed by people"*; no external spend, `$0`, original IP only)

---

## 1. Player Question & Goal

> *"Is leading a band and waiting for the Charging Chorus Light genuinely exciting in plain shapes + rough audio—beating the same game without it?"*

Before investing in `v0.3`'s drafting/economy loop or `v0.4`'s 2.5D art pass, a cold player must feel genuine push-pull tension from moving across an unobstructed sunlit floor, keeping a two-guardian perimeter alive against distinct enemy roles, and deciding **when** to cash in the traveling Chorus Light—and must prefer it over a plain fixed-cooldown strike.

## 2. Player-Visible & Simulation Scope (`studio/ROADMAP.md` §2.1)

- **Clean Player-Only HUD & Cold-Launch Tabletop:** Port PR #3's player-facing wins onto PR #1's sunlit kiln-craft tabletop (warm terracotta floor, thin gridlines, corner-peg rail, Hero caret, `CHORUS (1) (2)` medallions, and Pause overlay). Show timer, concise controller/key pills, and **4 discrete cracking/askew Hero `INTEGRITY` squares** leading to a clear lose state (what broke + how close you came) with instant restart. **Hide/omit any `SHARDS` HUD** (deferred to `v0.3`). Move dev replay/hash controls behind `?dev=1` or a subtle collapsed drawer so cold-launch frames read as a game, keeping `window.__SUNGLAZE_RUNNER__` intact for trusted verification.
- **Unobstructed Arena & 360° Autonomous Perimeter Combat:** Remove the 2 permanent interior telegraph dummy braziers; all waves enter from arena edges with alive Minute-1 pressure. Honor Entry 3 (zero forced Hero-strike AoE dogpiling): guardians autonomously strike threats in their own perimeter lane on cadence and unleash stronger Chorus bursts **from their lane** (redirecting onto a winding-up Heavy in range when breaking its swing, never collapsing onto Hero-cleared ground). Carry over PR #3's readability wins: jagged white-outlined silhouettes, dual-shape strike VFX + dashed recharge tether, and crisp crimson proximity/danger rings.
- **Three Razor-Distinct Enemy Roles:**
  - **Swarmers:** Fast 360° edge-in flood forcing continuous kiting and lane carving.
  - **Throwers:** Ranged threats firing crisp crimson danger rings that punish standing still.
  - **Heavies:** Armored juggernauts with a slow, heavily telegraphed shatter-swing that breaks the targeted guardian's durability unless interrupted by a **full/majority Chorus Strike**.
- **Guardian Shatter-and-Reform:** No noisy pet HP bars—guardians visibly crack under pressure, shatter into glazed shards leaving an unmistakable perimeter gap, and slowly reform on their own within a short `v0.2` slice cadence (shape and risk matter; exact reform/wave pacing stays tunable).
- **Two Contrasting Playable Bands (Selectable Pre-Start / On Restart / Key or Gamepad):** Distinct strike geometry, cadence, and silhouette—never stat-cloned twins, white strictly as trim, zero mundane gold:
  - **`Vanguard`:** **Lion** (cobalt wide front-arc cleave) + **Crane** (celadon long narrow piercing lance).
  - **`Bastion`:** **Boar** (deep kiln-ochre heavy ram-shock with knockback, value-separated from ivory-amber Chorus light) + **Owl** (plum feathered spread volley).
- **Unlabelled Experimental A/B Mode (`chorusMode: 'chorus' | 'flat_cooldown'`):** Default `'chorus'`, exposed only via URL `?mode=` / runner API (zero HUD label) and carried cleanly inside `SimState`, optional replay metadata, and serialization/hashing so replays stay self-contained. `'flat_cooldown'` fires a plain fixed-cooldown strike without the traveling Chorus light sweep or majority-Chorus Heavy-interrupt bonus—keeping Heavies fairly beatable through spacing and DPS—so blind `Build Alpha` vs. `Build Beta` judges compare honestly.
- **Procedural WebAudio Ceramic Soundscape (`$0`, muted-safe):** Zero external samples (log procedural synth in `studio/ASSETS.md`). Unlock cleanly on first input and voice ascending Chorus chimes as light travels, ceramic crack/shatter cues, Heavy windup horn/drum + interrupt chime, and crisp strike bursts. Expose an offline PCM/WAV render hook (`OfflineAudioContext` or pure PCM synth buffer) so Instrument Keeper can probe whether perceptual audio judging can leave `"unjudged"`.

**Attention Cost & What We Cut / Simplify:** Retiring the 2 permanent interior braziers and hiding the dev replay/hash bar removes visual clutter at zero attention cost. The two bands, 3 enemy roles, and guardian cracks add spatial decisions without introducing menus, currency, or text tutorials—`SHARDS`, Level-Ups, and Kilns remain out of `v0.2` until Chorus earns its keep.

## 3. Upfront Expected Check Shifts (Write Firewall)

- **Intentional Protocol Break (`SIM_PROTOCOL_VERSION: 1 -> 2`):** `SIM_PROTOCOL_HASH` changes intentionally due to new enemy roles, Hero-crack lose state, guardian shatter/reform, autonomous perimeter combat, `bandId`, and `chorusMode`. Existing `packages/verify/holdouts/v01-replay-vault.json` is intentionally superseded.
- **Strict Separation & Two-Step Protected Landing:** Builders never edit `packages/verify/*`, `scripts/check.sh`, `scripts/land.sh`, or `studio/ratchets.json`. Instrument Keeper lands separately in two standalone branches:
  1. `round/r004-v02-instruments` (non-breaking, keeping `v01` gate green on `origin/main`): fixes `capture-reel.py` monotonic tick order (`rAF` freeze so ticks never drift backward), adds **Idle-Hero + Strong Band** and **Skilled-Hero + No Band** canary runners (both must lose), and adds the WebAudio `.wav` capture probe.
  2. `round/r004-v02-vault` (after Product Lead approves the final `v0.2` protocol hash): adds `holdouts/v02-replay-vault.json` and swaps `scripts/check.sh` cleanly from `v01` to `v02` **without loosening any mismatch, deep-freeze, fuzz, or parity check** (accepting `{v01, v02}` during atomic two-PR handoff if needed so `origin/main` stays green at every commit, then retiring `v01` afterward).
- **Purity & Browser Constraints Remain Strictly Blocking:** `lint-sim-core.mjs` continues banning `**`, unsafe `Math.*` (only `Math.imul`, `Math.sqrt`, `Math.floor` permitted), wall-clock/DOM APIs, and `.sort`/`.toSorted`. `verify-browser.py` continues requiring zero console/page/HTTP errors, zero external requests, and alive canvas pixels.

## 4. Hard Floors & Non-Negotiables

- **Zero crashes or soft-locks** (including empty-band survival, instant restart mid-shatter/mid-windup, and lose-state recovery).
- **Lossless `serializeState` / `deserializeState`** across every new entity, crack count, `bandId`, and `chorusMode`.
- **Bit-exact determinism & sync** (Node V8 ↔ Chrome V8 parity across both bands and both `chorusMode` values).
- **Zero half-migrated player surfaces** (no `SHARDS` HUD, no dev bar in cold-launch frames, no in-game feel-flag buttons).
- **Readability & IP hygiene:** Zero persistent friendly floor puddles hiding crimson rings; luminous **ivory-amber** for Chorus light (**molten gold** reserved strictly for future `v0.3` Gild-Fusing); zero WoW/third-party IP; zero human alpha-test gates.

## 5. Falsification & Pivot Trigger

Do **not** graduate `v0.2` into `v0.3` on vibes or checklists. After fresh blind evaluation (randomized `Build Alpha` vs. `Build Beta` comparing `'chorus'` against `'flat_cooldown'`, plus both bands, and leaving audio `"unjudged"` unless the `.wav` probe proves reliable perceptual judging):

- **Hold / Rethink trigger:** If blind judges return **`"no clear difference"`** or prefer `flat_cooldown` over `chorus`—or if either canary (**Idle-Hero + Strong Band** or **Skilled-Hero + No Band**) fails to lose—stop before `v0.3`, diagnose Chorus cadence/telegraph/Heavy-interrupt payoff, or run the parked `v0.2` aim-rally escape test, recording the ruling and reopen trigger in `studio/DECISIONS.md`.
