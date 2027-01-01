import { COMBAT_CONSTANTS } from './catalog.js';
import { createIdleInputFrame, createInitialState, getRenderState, stepSim } from './engine.js';
import { detFloor } from './math-det.js';
import type {
  ChorusPreviewState,
  DraftTargetRef,
  EnemyState,
  PayloadId,
  PreviewTimelineEvent,
  RenderState,
  SimEvent,
  SimState,
} from './types.js';

const PREVIEW_CYCLE_TICKS = 44;
const PREVIEW_STRIKE_TICK = 8;
const MAX_CACHE_ENTRIES = 8;

interface PreviewCacheEntry {
  key: string;
  states: SimState[];
  renders: RenderState[];
  eventsByTick: SimEvent[][];
}

const previewCache: PreviewCacheEntry[] = [];

function createDummyPreviewEnemy(
  id: number,
  role: 'swarmer' | 'heavy',
  x: number,
  y: number,
  targetGuardianId: number | null,
  targetX: number,
  targetY: number,
): EnemyState {
  const isHeavy = role === 'heavy';
  return {
    id,
    role,
    x,
    y,
    vx: 0,
    vy: 0,
    radius: isHeavy ? COMBAT_CONSTANTS.heavyRadius : COMBAT_CONSTANTS.swarmerRadius,
    hp: 100,
    maxHp: 100,
    facingX: -1,
    facingY: 0,
    intent: isHeavy ? 'windup' : 'move',
    actionCooldownTicks: 0,
    windupTicks: isHeavy ? 60 : 0,
    windupMaxTicks: isHeavy ? COMBAT_CONSTANTS.heavyWindupTicks : 0,
    recoverTicks: 0,
    targetPlayerId: 0,
    targetGuardianId: isHeavy ? targetGuardianId : null,
    targetX,
    targetY,
    attackPattern: 0,
    shardInterruptDropped: false,
    bossBreakPhase: 0,
    resinTicks: 0,
    emberTicks: 0,
    tideTicks: 0,
    brittleTicks: 0,
    seedCount: 0,
    seedTickCooldown: 0,
  };
}

function buildPreviewKey(
  source: SimState,
  hoveredPayloadId: PayloadId,
  target: DraftTargetRef,
): string {
  const local = source.players[source.localPlayerId] ?? source.players[0]!;
  const targetKey =
    target.kind === 'guardian'
      ? `g:${target.slotIndex}`
      : target.kind === 'sideboard'
        ? `s:${target.sideboardIndex}`
        : 'h';
  const gSig = local.guardians
    .map((g) => `${g.kind}:${g.pieces}:${g.maxPayloadSlots}:${g.payloads.join(',')}`)
    .join(';');
  return [
    source.seed,
    local.bandId,
    source.economyMode,
    hoveredPayloadId,
    targetKey,
    local.hero.payloads.join(','),
    gSig,
  ].join('|');
}

function buildInitialPreviewSim(
  source: SimState,
  hoveredPayloadId: PayloadId,
  target: DraftTargetRef,
): SimState {
  const local = source.players[source.localPlayerId] ?? source.players[0]!;
  const base = createInitialState(source.seed, {
    bandId: local.bandId,
    chorusMode: 'chorus',
    economyMode: source.economyMode,
    startingGuardians: 2,
    bossArrivalSec: 600,
    playerCount: 1,
    skipTitle: true,
  });
  const basePlayer = base.players[0]!;

  // Position player's actual guardians along a horizontal showcase row facing 2 swarmers + 1 winding heavy.
  const count = local.guardians.length > 0 ? local.guardians.length : 1;
  const line =
    local.guardians.length > 0
      ? local.guardians.map((g, idx) => {
          const ySpread = count === 1 ? 0 : (idx / (count - 1) - 0.5) * 92;
          const payloads = [...g.payloads];
          if (target.kind === 'guardian' && target.slotIndex === idx) {
            if (payloads.length < g.maxPayloadSlots) payloads.push(hoveredPayloadId);
            else payloads[0] = hoveredPayloadId;
          }
          return {
            ...g,
            ownerPlayerId: 0,
            slotIndex: idx,
            x: -110 + (idx % 2) * 18,
            y: ySpread,
            facingX: 1,
            facingY: 0,
            cracks: 0,
            invulnTicks: 0,
            shattered: false,
            lit: true,
            chargeFraction: 1,
            autoCooldownTicks: 999,
            payloads,
          };
        })
      : basePlayer.guardians.map((g, idx) => {
          const ySpread = (idx - 0.5) * 80;
          return {
            ...g,
            x: -110 + (idx % 2) * 18,
            y: ySpread,
            facingX: 1,
            facingY: 0,
            lit: true,
            chargeFraction: 1,
            autoCooldownTicks: 999,
          };
        });

  const heroPayloads = [...local.hero.payloads];
  if (target.kind === 'hero') {
    heroPayloads[0] = hoveredPayloadId;
  }

  const leadGuardian = line[0];
  const dummyEnemies: EnemyState[] = [
    createDummyPreviewEnemy(501, 'swarmer', 68, -48, null, -175, 0),
    createDummyPreviewEnemy(502, 'swarmer', 86, 8, null, -175, 0),
    createDummyPreviewEnemy(
      503,
      'heavy',
      118,
      44,
      leadGuardian ? leadGuardian.id : null,
      leadGuardian ? leadGuardian.x : -90,
      leadGuardian ? leadGuardian.y : 0,
    ),
  ];

  return {
    ...base,
    tick: 100,
    elapsedTicks: 100,
    kilnHot: false,
    kilnHeat01: 0,
    swarmerSpawnTimerTicks: 99999,
    throwerSpawnTimerTicks: 99999,
    heavySpawnTimerTicks: 99999,
    players: [
      {
        ...basePlayer,
        hero: {
          ...basePlayer.hero,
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
      },
    ],
    enemies: dummyEnemies,
    hazards: [],
    drops: [],
    pillars: [],
    kilns: [],
    simEvents: [],
  };
}

function pinShowcaseRow(sim: SimState): SimState {
  const p0 = sim.players[0]!;
  const n = p0.guardians.length;
  return {
    ...sim,
    swarmerSpawnTimerTicks: 99999,
    throwerSpawnTimerTicks: 99999,
    heavySpawnTimerTicks: 99999,
    players: [
      {
        ...p0,
        guardians: p0.guardians.map((g, idx) => {
          const ySpread = n <= 1 ? 0 : (idx / (n - 1) - 0.5) * 92;
          const spread = n <= 1 ? 0 : (idx / (n - 1) - 0.5) * 1.15;
          return {
            ...g,
            x: -110 + (idx % 2) * 18,
            y: ySpread,
            baseAngle: spread,
            autoCooldownTicks: 999,
          };
        }),
      },
    ],
  };
}

function getOrCreateCacheEntry(
  source: SimState,
  hoveredPayloadId: PayloadId,
  target: DraftTargetRef,
): PreviewCacheEntry {
  const key = buildPreviewKey(source, hoveredPayloadId, target);
  for (let i = 0; i < previewCache.length; i += 1) {
    if (previewCache[i]!.key === key) {
      return previewCache[i]!;
    }
  }
  const initialSim = buildInitialPreviewSim(source, hoveredPayloadId, target);
  const entry: PreviewCacheEntry = {
    key,
    states: [initialSim],
    renders: [],
    eventsByTick: [],
  };
  if (previewCache.length >= MAX_CACHE_ENTRIES) {
    previewCache.shift();
  }
  previewCache.push(entry);
  return entry;
}

export function clearChorusPreviewCache(): void {
  previewCache.length = 0;
}

/**
 * Pure deterministic cached/incremental Chorus preview simulator for the Level-Up Payload tray.
 * - Never mutates `source: SimState`.
 * - Never indexes `base.enemies[0]` (100% safe with 0 opening enemies).
 * - Advances incrementally 1 tick per frame and caches the 44-tick cycle so 60Hz rendering
 *   performs O(1) work instead of re-simulating 44 full ticks from 0 every frame.
 */
export function buildChorusPreviewState(
  source: SimState,
  hoveredPayloadId: PayloadId,
  target: DraftTargetRef,
  previewTick: number,
): ChorusPreviewState {
  const safeTick = Number.isFinite(previewTick) ? detFloor(previewTick) : 0;
  const cycle = ((safeTick % PREVIEW_CYCLE_TICKS) + PREVIEW_CYCLE_TICKS) % PREVIEW_CYCLE_TICKS;
  const entry = getOrCreateCacheEntry(source, hoveredPayloadId, target);
  const idle = createIdleInputFrame(1);

  while (entry.renders.length <= cycle) {
    const stepIdx = entry.renders.length;
    const prevState = entry.states[stepIdx]!;
    const pinned = pinShowcaseRow(prevState);
    const frame =
      stepIdx === PREVIEW_STRIKE_TICK
        ? {
            players: [
              {
                moveX: 0,
                moveY: 0,
                strike: true,
                togglePause: false,
                restart: false,
                bandSelect: 0 as const,
                interact: false,
                startRun: false,
                draftCmd: null,
              },
            ],
          }
        : idle;
    const nextState = stepSim(pinned, frame);
    entry.states.push(nextState);
    entry.renders.push(getRenderState(nextState));
    entry.eventsByTick.push(nextState.simEvents.map((ev) => ({ ...ev })));
  }

  const render = entry.renders[cycle]!;
  const timelineEvents: PreviewTimelineEvent[] = [];
  for (let t = 0; t <= cycle; t += 1) {
    const evList = entry.eventsByTick[t]!;
    const ageTicks = cycle - t;
    for (let j = 0; j < evList.length; j += 1) {
      timelineEvents.push({
        emittedAtCycleTick: t,
        ageTicks,
        event: { ...evList[j]! },
      });
    }
  }

  return {
    ...render,
    previewCycleTick: cycle,
    previewTimelineEvents: timelineEvents,
  };
}
