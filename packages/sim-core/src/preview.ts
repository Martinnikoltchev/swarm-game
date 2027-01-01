import { createIdleInputFrame, createInitialState, getRenderState, stepSim } from './engine.js';
import type { DraftTargetRef, PayloadId, RenderState, SimState } from './types.js';

/**
 * Pure deterministic Chorus preview simulator for the Level-Up 5-Card Payload tray.
 * Clones only the band roster into a tiny sandboxed state (never mutates live SimState)
 * and fires a full Chorus Strike into dummy targets so players SEE hovered choices fire.
 */
export function buildChorusPreviewState(
  source: SimState,
  hoveredPayloadId: PayloadId,
  target: DraftTargetRef,
  previewTick: number,
): RenderState {
  const base = createInitialState(source.seed, {
    bandId: source.bandId,
    chorusMode: 'chorus',
    economyMode: source.economyMode,
    startingGuardians: 2,
    bossArrivalSec: 600,
  });

  // Position player's actual guardians along a horizontal showcase row facing 3 dummy swarmers + 1 winding heavy.
  const count = source.guardians.length > 0 ? source.guardians.length : 1;
  const line = source.guardians.length > 0
    ? source.guardians.map((g, idx) => {
        const ySpread = count === 1 ? 0 : (idx / (count - 1) - 0.5) * 92;
        const payloads = [...g.payloads];
        if (target.kind === 'guardian' && target.slotIndex === idx) {
          if (payloads.length < g.maxPayloadSlots) payloads.push(hoveredPayloadId);
          else payloads[0] = hoveredPayloadId;
        }
        return {
          ...g,
          slotIndex: idx,
          x: -110 + (idx % 2) * 18,
          y: ySpread,
          facingX: 1,
          facingY: 0,
          cracks: 0,
          shattered: false,
          lit: true,
          chargeFraction: 1,
          payloads,
        };
      })
    : base.guardians;

  const heroPayloads = [...source.hero.payloads];
  if (target.kind === 'hero') {
    heroPayloads[0] = hoveredPayloadId;
  }

  let sim: SimState = {
    ...base,
    tick: 100,
    elapsedTicks: 100,
    kilnHot: false,
    kilnHeat01: 0,
    swarmerSpawnTimerTicks: 99999,
    throwerSpawnTimerTicks: 99999,
    heavySpawnTimerTicks: 99999,
    hero: {
      ...base.hero,
      x: -175,
      y: 0,
      vx: 0,
      vy: 0,
      facingX: 1,
      facingY: 0,
      crackCount: 0,
      invulnTicks: 999,
      payloads: heroPayloads,
    },
    guardians: line,
    chorusCharge: line.length,
    chorusLitCount: line.length,
    enemies: [
      {
        ...base.enemies[0]!,
        id: 501,
        role: 'swarmer',
        x: 68,
        y: -48,
        vx: 0,
        vy: 0,
        hp: 100,
        maxHp: 100,
        intent: 'move',
      },
      {
        ...base.enemies[0]!,
        id: 502,
        role: 'swarmer',
        x: 86,
        y: 8,
        vx: 0,
        vy: 0,
        hp: 100,
        maxHp: 100,
        intent: 'move',
      },
      {
        ...base.enemies[0]!,
        id: 503,
        role: 'heavy',
        x: 118,
        y: 44,
        vx: 0,
        vy: 0,
        radius: 25,
        hp: 100,
        maxHp: 100,
        intent: 'windup',
        windupTicks: 60,
        windupMaxTicks: 144,
        targetGuardianId: line[0]?.id ?? null,
        targetX: line[0]?.x ?? -90,
        targetY: line[0]?.y ?? 0,
      },
    ],
    hazards: [],
    bursts: [],
    drops: [],
    pillars: [],
    kilns: [],
  };

  // Loop a 44-tick demonstration: charge glow (0..7) -> full Chorus Strike (8) -> hold VFX (9..43).
  const cycle = previewTick % 44;
  const idle = createIdleInputFrame();
  for (let i = 0; i <= cycle; i += 1) {
    // Keep guardians visually fanned along showcase front arc so shapes & payloads never stack.
    sim = stepSim(
      {
        ...sim,
        guardians: sim.guardians.map((g, idx) => {
          const n = sim.guardians.length;
          const spread = n <= 1 ? 0 : (idx / (n - 1) - 0.5) * 1.15;
          return { ...g, baseAngle: spread, autoCooldownTicks: 999 };
        }),
        swarmerSpawnTimerTicks: 99999,
        throwerSpawnTimerTicks: 99999,
        heavySpawnTimerTicks: 99999,
      },
      i === 8
        ? {
            players: [
              {
                moveX: 0,
                moveY: 0,
                strike: true,
                togglePause: false,
                restart: false,
                bandSelect: 0,
                interact: false,
                draftCmd: null,
              },
            ],
          }
        : idle,
    );
  }
  return getRenderState(sim);
}
