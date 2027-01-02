---
name: studio-craft-standards
description: Timeless craft sensibilities separating a 9/10 commercial game from an AI prototype across feel, the Anti-Sanding Rule, target-GPU visuals, audio, build depth, controller-first UX, and modular hygiene.
---

# Studio Craft Standards

AI prototypes fail predictably: solid logic wrapped in floaty movement, sliding 1-frame cutouts, timid crowds, muted audio, clumsy menus, and half-replaced art. Game specifics live in `project/spec/GAME_DESIGN.md`; apply these timeless craft principles everywhere a player looks or clicks.

- **Feel is part of the mechanic:** Co-tune movement, anticipation, multi-pose strike silhouettes, hit-stop, knockback, camera impulse, particles, and sound in one coherent pass.
- **The Anti-Sanding Rule:** Never dilute swarm chaos, bold core hooks, weird build-breaking synergies, or spectacle just to make a static still look tidier. Solve readability through value contrast, silhouette hierarchy, and crisp VFX layering.
- **Say it without text & judge in motion against rivals:** State changes must read directly on entities or the world. Spend contrast in strict order: player → allies → distinct dark/high-contrast threats & danger telegraphs → low-noise floor, clean across 16:9 and 16:10 with zero clipping.
- **Target PC GPU craft at `$0`:** Design lighting, shaders, and baked modular pipelines for real target GPUs—never downgrade real visual craft to appease headless software rendering. Invest craft where players fall in love: expressive faces/portraits, big moments, and kinetic motion.
- **Mix audio for peak chaos:** Distinct event voices with pitch/velocity variation, clean priority ducking/compression, and adaptive music/ambience layers.
- **Choices must show on screen:** Protect bold, visible build-arounds over invisible `%` tweaks.
- **Alive Minute 1 without Frame-0 ambushes; controller & keyboard first:** Clean Title front door, immediate rising-and-falling Minute 1 tension, true 2D focus navigation, modal-gated hotkeys, zero overlapping plaques.
- **Modular code & patchable asset-recipe hygiene:** Decompose large files via behavior-preserving refactors before monoliths calcify (`MONOLITH` alarm). Keep deterministic asset recipes in `game/content/recipes/`, shipped outputs in `game/content/baked/`, scratch in gitignored `game/content/drafts/`, and log every shipped asset in `game/content/ASSETS.md` (Founder attests commercial/AI disclosures).
