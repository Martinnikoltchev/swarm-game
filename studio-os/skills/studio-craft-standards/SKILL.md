---
name: studio-craft-standards
description: Timeless craft sensibilities separating a 9/10 commercial game from an AI prototype across feel, visual clarity in motion, sound, systems depth, and controller-first UX—without naming fast-changing game features. Read whenever directing or building anything a player meets.
---

# Studio Craft Standards

AI prototypes almost always fail in the same way: competent logic wrapped in floaty movement, muted feedback, unreadable crowds, clumsy menus, and half-replaced art. Current game specifics live in `project/spec/GAME_DESIGN.md`; apply these timeless craft principles in service of how the game actually feels in hands.

- **Feel is part of the mechanic:** Without crisp movement, anticipation, hit-stop, knockback, and punchy sound, great ideas test as boring. Tune timing, silhouette, camera impulse, particles, and sound together in one coherent pass.
- **Say it without text:** Every important state change should read directly on the entity or world that changed.
- **Judge visuals in motion, in a crowd, against shipped rivals:** Static stills and self-comparisons hide chaos and visual ceilings. Decide what the eye must find first, second, and last, and spend contrast, lighting, and silhouette clarity in that order. The player's own character comes first; danger is never ambiguous; framing must hold cleanly across 16:9 and 16:10 viewports with zero off-boundary VFX spills.
- **Choose a look and pipeline we can finish at `$0`:** Prefer a coherent lighting/shader + baked-asset or modular pipeline that scales cleanly across dozens of units over hand-typed drawing code that fractures when expanded. Invest visual craft where players fall in love: expressive portraits/faces, unmistakable big moments, and tactile sound.
- **Mix audio for the busiest moment:** Every meaningful event has a distinct voice with subtle variation, priority ducking keeps peak chaos exciting rather than harsh or clipped, and ambience/music anchor the mood.
- **Choices must show on screen:** Invisible small percentage tweaks are not real choices. Protect weird, skillful build-arounds instead of flattening everything into identical output curves.
- **Keep the opening alive—without Frame-0 ambushes:** Start on a clean front door so players engage intentionally, then make Minute 1 immediately gripping with rising and falling tension rather than a flat drone or early menu wall.
- **Controller and keyboard first, then mouse:** Real 2D focus navigation, zero dead ends, zero overlapping panels, modal-gated hotkeys (no accidental run-wipes), snappy menu cadence.
- **Done means the whole player surface:** Picture, motion, sound, copy, controls, and playable balance—never ship half-finished visible replacements. Keep asset generators in `game/content/recipes/`, shipped assets in `game/content/baked/`, scratch/AI tries strictly in gitignored `game/content/drafts/`, and log every new image, atlas, mesh, shader pack, sound, or font immediately in `game/content/ASSETS.md` with its source and terms (leaving commercial/AI-disclosure attestation to the Founder).
