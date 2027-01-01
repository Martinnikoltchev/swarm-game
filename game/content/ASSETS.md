# Asset Provenance & Licensing Ledger

> Log every image, atlas, 3D mesh, shader pack, sound, music track, or font the moment it enters the repository. **Only the Founder** may attest to full commercial rights (including EU/UK coverage) and complete final Steam AI-generated content disclosure before any store release—never record self-certified "no AI disclosure needed" claims here.

| Asset | Source / Tool | License / Terms | Ships in Game? |
| :--- | :--- | :--- | :--- |
| `project/benchmarks/references/concept_sunglaze_mood.jpg` | AI image generation tool (model/session not recorded; 3 earlier exploratory mood JPEGs were deleted from workspace and never shipped) | Not audited for commercial use — reference only | No — lighting/mood benchmark only |
| `game/apps/web/index.html` (inline SVG favicon) | Original studio inline SVG ceramic-medallion favicon | Original studio code (`$0`, zero third-party IP; Founder attests final store disclosures) | Yes — browser tab icon |
| `game/apps/web/src/audio-synth.ts` | Original procedural TypeScript WebAudio/PCM waveform synthesis (zero third-party samples) | Original studio code (`$0`, zero third-party IP; Founder attests final store disclosures) | Yes — procedural ceramic SFX |
| `game/apps/web/src/art-textures.ts` | Original procedural TypeScript courtyard/terracotta surface generator (zero external images; scheduled to retire under WebGL2 2.5D pipeline) | Original studio code (`$0`, zero third-party IP; Founder attests final store disclosures) | Yes — current prototype surfaces |
| `game/apps/web/src/art-entities.ts` | Original procedural TypeScript Canvas 2D entity/portrait/glyph renderer (zero external images; scheduled to retire under WebGL2 2.5D + baked atlas pipeline) | Original studio code (`$0`, zero third-party IP; Founder attests final store disclosures) | Yes — current prototype units/portraits |
| `game/apps/web/src/vfx-system.ts` & `game/apps/web/src/renderer.ts` | Original procedural TypeScript combat VFX and arena/HUD rendering code (zero external images) | Original studio code (`$0`, zero third-party IP; Founder attests final store disclosures) | Yes — current prototype VFX/scene |

> **Upcoming (`ROUND-011+`):** Every WebGL2 shader pack, baked `$0` sprite/portrait atlas (whether offline-generated or rendered via online Actions Blender `bpy`), audio stem, or bundled font MUST be appended above with exact generator/tool version, generation parameters/license, and shipping status on the commit that adds it.
