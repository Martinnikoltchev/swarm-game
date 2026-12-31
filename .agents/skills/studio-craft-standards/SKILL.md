---
name: studio-craft-standards
description: What separates a mature, shipped studio-grade game from an AI dev prototype across Game Feel, Art & Motion Readability, Audio & Impact, Systems Depth, and Controller-First UX—without restricting worker creativity or boundaries.
---

# Studio Craft Standards (Game Studio vs. Solo Prototype)

AI prototypes almost always fail in the same way: competent underlying logic wrapped in floaty movement, muted feedback, unreadable chaos, clumsy menus, and half-updated visuals. Use these broad craft sensibilities—never as rigid checklists, always in service of how the game actually **feels** in hands.

## 1. Feel & Game Juice Are Core Mechanics, Not Late Polish
- A prototype without crisp movement, hit-stop, anticipation, knockback, and punchy audio gives **false negatives**—good mechanics feel boring when hits feel weightless.
- Craft specialists are explicitly empowered to cross layer boundaries: if a **Chorus Strike** or **Gild-Fused merge** feels weak, tune the timing curve, silhouette flash, camera micro-impulse, shatter particles, and ceramic audio chord **together** in one coherent pass.
- Make every major state change legible without reading text: Hero ceramic cracks, guardians cracking before shattering, open glaze-cores glowing with held payloads, molten gold flashing exclusively on Gild-Fusing, and the **charging light traveling visibly down your band's line**.

## 2. Daylight Visual Clarity & Motion First (SUNGLAZE Ethos)
- Never judge art by static stills—judge by **motion in a crowded fight** (10-second motion clips and live 4-squad stress scenes).
- Hold the **5-Tier Co-op Hierarchy** relentlessly: **My Hero** (easiest thing on screen to find) → **My Band** (rich distinct glazes, white strictly as trim) → **Friends' Bands** (dialed-back VFX/brightness) → **Enemy Families** (distinct dark silhouettes + top-layer crimson danger rings) → **Floor** (darker kiln-baked terracotta/limestone; zero murky friendly puddles).
- Lean into **rigid jointed ceramic construction** for `$0` motion quality—crisp articulated weight and glassy shatter bursts beat uncanny stretchy animation every time. Reserve gold strictly for merges, showing star rank via outline, crest, and posture rather than screen-blocking scale.

## 3. Hearthstone-Caliber Impact, Portraits & Audio
- At `$0` external art spend, players fall in love through three high-leverage surfaces: **expressive studio-lit portraits on draft cards**, **unmistakable impact & merge spectacle**, and **tactile ceramic audio** (tile clacks on deal, ascending harmonic Chorus chimes, roaring kiln-chord on merge, crisp ceramic crack/shatter cues, proper mix ducking so 4P chaos stays exciting instead of harsh).

## 4. Deep, Non-Rail Systems & Alive Pacing
- Minute 1 must threaten immediately—standing still should hurt. Build tension in **Surges** so deciding when to trigger your Chorus Strike and when to crack open a Hot Kiln creates genuine heart-rate spikes.
- Keep draft choices visibly behavioral on the battlefield (never invisible `+8%` stat clutter) and protect weird, high-skill build-arounds rather than homogenizing every unit into safe identical DPS curves.
- Respect the **One-Way Technical Doors** in `studio/TECH_DEFAULTS.md` (strict JS determinism, clean `RenderState` boundary, single WebSocket lockstep model, versioned saves).

## 5. Controller-First Ergonomics & Zero Half-Landed Surfaces
- The Level-Up payload tray (with live strike preview) and Hot Kiln rolling/sideboard/line-order screen are half the game. Design focus flow for **gamepad (Steam Deck) and keyboard FIRST**, layering mouse cleanly on top—zero dead ends, zero overlapping HUD, snappy level-up picks.
- **"Done" Means the Whole Player Surface:** Never ship a new guardian, enemy, map device, or art pass with missing sound hooks, stale tooltips, unwired controls, placeholder primitives, or mixed old/new visual epochs.
