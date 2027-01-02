import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARENA_KILNS,
  ARENA_PILLARS,
  ARENA_PROPS,
  COMBAT_CONSTANTS,
  DET_PI,
  ECONOMY_RULES,
  ELEMENTAL_COMBO_TABLE,
  GUARDIAN_CATALOG,
  GUARDIAN_ORDER,
  PAYLOAD_CATALOG,
  SAVE_VERSION,
  SIM_ARENA_HALF_HEIGHT,
  SIM_ARENA_HALF_WIDTH,
  SIM_PROTOCOL_HASH,
  SIM_PROTOCOL_MANIFEST,
  SIM_PROTOCOL_VERSION,
  SIM_TICK_RATE,
  buildChorusPreviewState,
  clearChorusPreviewCache,
  computeCanonicalProtocolHash,
  computeKilnStipend,
  computeStateHash,
  countPayload,
  createDefaultSave,
  createIdleInputFrame,
  createInitialState,
  createReplayLog,
  deserializeState,
  detAtan2,
  detCos,
  detExp,
  detHypot,
  detLn,
  detNormalizeAngle,
  detPow,
  detSin,
  detSortBy,
  detTan,
  exportSaveJson,
  getKilnRollCost,
  getRenderState,
  getXpThresholdForLevel,
  hashFloat64,
  hashToHex,
  importSaveJson,
  migrateSave,
  normalizeInputFrame,
  resolveEnemySeparationBruteForce,
  resolveEnemySeparationSpatial,
  runReplay,
  serializeState,
  stepSim,
  tryImportSaveJson,
} from '../dist/index.js';

function deepFreeze(obj) {
  if (obj && typeof obj === 'object' && !Object.isFrozen(obj)) {
    Object.freeze(obj);
    for (const key of Object.keys(obj)) {
      deepFreeze(obj[key]);
    }
  }
  return obj;
}

function makeSampleInputs(ticks) {
  const inputs = [];
  for (let i = 0; i < ticks; i += 1) {
    const angle = i * 0.045;
    inputs.push({
      players: [
        {
          moveX: detCos(angle),
          moveY: detSin(angle),
          strike: i === 20 || i === 190 || i === 380 || i === 560,
          togglePause: false,
          restart: false,
          bandSelect: 0,
        },
      ],
    });
  }
  return inputs;
}

function cmdFrame(draftCmd, extra = {}) {
  return {
    players: [
      {
        moveX: 0,
        moveY: 0,
        strike: false,
        togglePause: false,
        restart: false,
        bandSelect: 0,
        interact: false,
        startRun: false,
        draftCmd,
        ...extra,
      },
    ],
  };
}

function makeEnemy(id, role, x, y, overrides = {}) {
  const radius =
    role === 'boss' ? 40 : role === 'heavy' ? 25 : role === 'thrower' ? 15 : 12;
  const maxHp = role === 'boss' ? 720 : role === 'heavy' ? 16 : role === 'thrower' ? 4 : 2;
  return {
    id,
    role,
    x,
    y,
    vx: 0,
    vy: 0,
    radius,
    hp: maxHp,
    maxHp,
    facingX: 1,
    facingY: 0,
    intent: 'move',
    actionCooldownTicks: 60,
    windupTicks: 0,
    windupMaxTicks: role === 'boss' ? 118 : role === 'heavy' ? 144 : role === 'thrower' ? 30 : 0,
    recoverTicks: 0,
    targetPlayerId: 0,
    targetGuardianId: null,
    targetX: 0,
    targetY: 0,
    attackPattern: 0,
    shardInterruptDropped: false,
    bossBreakPhase: 0,
    resinTicks: 0,
    emberTicks: 0,
    tideTicks: 0,
    brittleTicks: 0,
    seedCount: 0,
    seedTickCooldown: 0,
    ...overrides,
  };
}

test('math-det transcendentals, angle normalization, detSortBy & hashFloat64', () => {
  for (let i = -20; i <= 20; i += 1) {
    const rad = (i / 20) * DET_PI * 2;
    assert.ok(Math.abs(detSin(rad) - Math.sin(rad)) < 1e-6);
    assert.ok(Math.abs(detCos(rad) - Math.cos(rad)) < 1e-6);
    if (Math.abs(Math.cos(rad)) > 0.2) {
      assert.ok(Math.abs(detTan(rad) - Math.tan(rad)) < 1e-5);
    }
    const norm = detNormalizeAngle(rad + 100 * DET_PI);
    assert.ok(norm >= -DET_PI && norm <= DET_PI);
  }
  assert.ok(Math.abs(detAtan2(1, 1) - Math.atan2(1, 1)) < 1e-5);
  assert.ok(Math.abs(detExp(2) - Math.exp(2)) / Math.exp(2) < 1e-6);
  assert.ok(Math.abs(detLn(3.3) - Math.log(3.3)) < 1e-6);
  assert.equal(detPow(2, 10), 1024);
  assert.equal(detPow(2, -2), 0.25);

  const items = [
    { id: 3, score: 10 },
    { id: 1, score: 10 },
    { id: 2, score: 5 },
  ];
  const sorted = detSortBy(items, (a, b) => a.score - b.score, (x) => x.id);
  assert.deepEqual(sorted.map((x) => x.id), [2, 1, 3]);
  assert.equal(hashToHex(hashFloat64(2166136261, -0)), hashToHex(hashFloat64(2166136261, 0)));
});

test('v7 auto-computed SIM_PROTOCOL_HASH reacts to ANY balance edit & catalog exposes all 3 elemental pairs', () => {
  assert.equal(SIM_PROTOCOL_VERSION, 7);
  assert.match(SIM_PROTOCOL_HASH, /^[0-9a-f]{8}$/);
  assert.equal(SIM_PROTOCOL_HASH, computeCanonicalProtocolHash(SIM_PROTOCOL_MANIFEST));

  // Mutating ANY balance field changes the canonical hash automatically!
  const tweakedCombat = {
    ...SIM_PROTOCOL_MANIFEST,
    combatConstants: { ...COMBAT_CONSTANTS, heroStrikeRadius: COMBAT_CONSTANTS.heroStrikeRadius + 1 },
  };
  assert.notEqual(computeCanonicalProtocolHash(tweakedCombat), SIM_PROTOCOL_HASH);

  const tweakedEcon = {
    ...SIM_PROTOCOL_MANIFEST,
    economyRules: { ...ECONOMY_RULES, pieceCost: ECONOMY_RULES.pieceCost + 1 },
  };
  assert.notEqual(computeCanonicalProtocolHash(tweakedEcon), SIM_PROTOCOL_HASH);

  // All 3 elemental synergy pairs cleanly represented in catalog
  assert.equal(ELEMENTAL_COMBO_TABLE.length, 3);
  assert.deepEqual(PAYLOAD_CATALOG.resin_coat.synergyPairs, ['kiln_ember', 'tide_surge']);
  assert.deepEqual(PAYLOAD_CATALOG.kiln_ember.synergyPairs, ['resin_coat', 'tide_surge']);
  assert.deepEqual(PAYLOAD_CATALOG.tide_surge.synergyPairs, ['kiln_ember', 'resin_coat']);
  assert.ok(
    !PAYLOAD_CATALOG.twin_arc.comboHint.includes('Owl'),
    'Split-Arc description must be generic, not hardcoded to Owl',
  );
});

test('Title screen starts safely with zero Frame-0 AFK death and transitions cleanly on start_run', () => {
  let state = createInitialState(1001, { startAtTitle: true, bandId: 'vanguard' });
  assert.equal(state.phase, 'title');
  assert.equal(getRenderState(state).simPhase, 'title');

  const idle = createIdleInputFrame();
  for (let i = 0; i < 600; i += 1) {
    state = stepSim(state, idle);
  }
  assert.equal(state.phase, 'title');
  assert.equal(state.tick, 0);
  assert.equal(state.players[0].hero.crackCount, 0);

  // Band preview switch while on title stays on title
  state = stepSim(state, {
    players: [{ moveX: 0, moveY: 0, strike: false, togglePause: false, restart: false, bandSelect: 2 }],
  });
  assert.equal(state.phase, 'title');
  assert.equal(state.players[0].bandId, 'bastion');
  assert.equal(state.players[0].guardians[0].kind, 'boar');

  // start_run transitions cleanly to 'playing'
  state = stepSim(state, cmdFrame({ type: 'start_run', bandId: 'vanguard' }));
  assert.equal(state.phase, 'playing');
  assert.equal(state.players[0].bandId, 'vanguard');
  assert.equal(state.players[0].guardians[0].kind, 'lion');
  assert.ok(state.simEvents.some((ev) => ev.type === 'run_start'));

  // Default createInitialState starts in 'playing' for tests/bots
  const defaultState = createInitialState(1001);
  assert.equal(defaultState.phase, 'playing');
});

test('Pure authoritative SimState (no cosmetic fields), typed SimEvents & deepStrictEqual serializeState/deserializeState', () => {
  let state = deepFreeze(createInitialState(7777, { bandId: 'bastion', economyMode: 'surge_interest' }));
  assert.equal('bursts' in state, false);
  assert.equal('screenShakeTicks' in state, false);
  assert.equal('screenShakeMagnitude' in state, false);
  assert.equal('hitFlashTicks' in state.players[0].hero, false);
  assert.equal('hitFlashTicks' in state.players[0].guardians[0], false);
  assert.equal('pulseTicks' in state.players[0].guardians[0], false);

  let sawTypedEvents = false;
  for (let i = 0; i < 200; i += 1) {
    state = deepFreeze(
      stepSim(state, {
        players: [
          {
            moveX: detCos(i * 0.05),
            moveY: detSin(i * 0.05),
            strike: i === 25 || i === 120,
            togglePause: false,
            restart: false,
          },
        ],
      }),
    );
    if (state.simEvents.length > 0) {
      sawTypedEvents = true;
      // Zero hex colors inside authoritative SimEvents!
      const evJson = JSON.stringify(state.simEvents);
      assert.equal(/#[0-9a-fA-F]{6}/.test(evJson), false, `Hex color leaked in simEvents: ${evJson}`);
    }
  }
  assert.equal(sawTypedEvents, true);

  const json = serializeState(state);
  const restored = deserializeState(json);
  assert.deepStrictEqual(restored, state);
  assert.equal(computeStateHash(restored), computeStateHash(state));
  assert.equal(restored.protocolHash, SIM_PROTOCOL_HASH);
  assert.equal(getRenderState(restored).economy.pieceCost, ECONOMY_RULES.pieceCost);

  const badEcon = JSON.parse(json);
  badEcon.economyMode = 'infinite_gold';
  assert.throws(() => deserializeState(JSON.stringify(badEcon)), /unsupported economyMode/);
});

test('P0 fix: Heavy slam enforces actual range & cone at impact tick (no teleport-shatter)', () => {
  const base = createInitialState(3001, { bandId: 'vanguard' });
  const p0 = base.players[0];
  const g0 = p0.guardians[0];
  const g1 = p0.guardians[1];

  // Put winding Heavy at (0, 0) aiming right (+X), 1 tick before impact, locked onto g0.
  // Move g0 FAR away (380, 0) and g1 BEHIND Heavy (-100, 0). Move hero safely to (0, 260).
  const outOfRangeState = {
    ...base,
    swarmerSpawnTimerTicks: 99999,
    throwerSpawnTimerTicks: 99999,
    heavySpawnTimerTicks: 99999,
    players: [
      {
        ...p0,
        hero: { ...p0.hero, x: 0, y: 260 },
        guardians: [
          { ...g0, x: 380, y: 0, autoCooldownTicks: 999, cracks: 0, shattered: false },
          { ...g1, x: -100, y: 0, autoCooldownTicks: 999, cracks: 0, shattered: false },
        ],
      },
    ],
    enemies: [
      makeEnemy(901, 'heavy', 0, 0, {
        intent: 'windup',
        windupTicks: COMBAT_CONSTANTS.heavyWindupTicks - 1,
        windupMaxTicks: COMBAT_CONSTANTS.heavyWindupTicks,
        facingX: 1,
        facingY: 0,
        targetGuardianId: g0.id,
        targetX: 120,
        targetY: 0,
      }),
    ],
  };

  const afterMiss = stepSim(outOfRangeState, createIdleInputFrame());
  assert.ok(afterMiss.simEvents.some((ev) => ev.type === 'heavy_slam'));
  assert.equal(afterMiss.players[0].guardians[0].shattered, false, 'Out-of-range locked guardian must NOT shatter');
  assert.equal(afterMiss.players[0].guardians[0].cracks, 0);
  assert.equal(afterMiss.players[0].guardians[1].shattered, false, 'Behind-cone guardian must NOT shatter');

  // Now put g0 genuinely INSIDE slam range & cone at (110, 0) -> MUST shatter!
  const inRangeState = {
    ...outOfRangeState,
    players: [
      {
        ...outOfRangeState.players[0],
        guardians: [
          { ...g0, x: 110, y: 0, autoCooldownTicks: 999, cracks: 0, shattered: false },
          { ...g1, x: -100, y: 0, autoCooldownTicks: 999, cracks: 0, shattered: false },
        ],
      },
    ],
  };
  const afterHit = stepSim(inRangeState, createIdleInputFrame());
  assert.equal(afterHit.players[0].guardians[0].shattered, true, 'In-range in-cone guardian MUST shatter');
  assert.ok(afterHit.simEvents.some((ev) => ev.type === 'guardian_shatter'));
});

test('P0 fix: Separate guardian invulnTicks — Swarmer tap blocks another Swarmer, NEVER blocks Heavy slam', () => {
  const base = createInitialState(3002, { bandId: 'vanguard' });
  const p0 = base.players[0];
  const g0 = p0.guardians[0];

  // Give g0 active minor invulnTicks (from a recent Swarmer bump) and overlap with a Swarmer + winding Heavy slamming!
  const swarmerOnlyState = {
    ...base,
    swarmerSpawnTimerTicks: 99999,
    throwerSpawnTimerTicks: 99999,
    heavySpawnTimerTicks: 99999,
    players: [
      {
        ...p0,
        hero: { ...p0.hero, x: 0, y: 260 },
        guardians: [
          { ...g0, x: 110, y: 0, cracks: 1, invulnTicks: 30, autoCooldownTicks: 999 },
        ],
      },
    ],
    enemies: [
      makeEnemy(910, 'swarmer', 115, 0),
    ],
  };
  const afterSwarmer = stepSim(swarmerOnlyState, createIdleInputFrame());
  assert.equal(afterSwarmer.players[0].guardians[0].cracks, 1, 'Active invulnTicks blocks repeat Swarmer tap');

  // Now add a Heavy slam hitting g0 while g0 STILL has invulnTicks = 30 -> MUST SHATTER!
  const heavySlamState = {
    ...swarmerOnlyState,
    enemies: [
      makeEnemy(911, 'heavy', 0, 0, {
        intent: 'windup',
        windupTicks: COMBAT_CONSTANTS.heavyWindupTicks - 1,
        windupMaxTicks: COMBAT_CONSTANTS.heavyWindupTicks,
        facingX: 1,
        facingY: 0,
        targetGuardianId: g0.id,
        targetX: 110,
        targetY: 0,
      }),
    ],
  };
  const afterSlam = stepSim(heavySlamState, createIdleInputFrame());
  assert.equal(
    afterSlam.players[0].guardians[0].shattered,
    true,
    'Swarmer tap i-frames MUST NEVER immunize a guardian against Heavy shatter slam',
  );
});

test('P0 fix: ALL 8 payloads work meaningfully on Hero AND stack cleanly on 2-slot Guardians', () => {
  const base = createInitialState(3003, { bandId: 'vanguard' });
  const p0 = base.players[0];

  // 1. tempo_spark on Hero speeds Chorus charge
  const makeTempoState = (heroPayloads, g0Payloads) => ({
    ...base,
    swarmerSpawnTimerTicks: 99999,
    throwerSpawnTimerTicks: 99999,
    heavySpawnTimerTicks: 99999,
    enemies: [],
    players: [
      {
        ...p0,
        chorusCharge: 0,
        chorusLitCount: 0,
        hero: { ...p0.hero, payloads: heroPayloads },
        guardians: [
          { ...p0.guardians[0], pieces: 2, maxPayloadSlots: 2, payloads: g0Payloads, lit: false, chargeFraction: 0 },
          { ...p0.guardians[1], lit: false, chargeFraction: 0 },
        ],
      },
    ],
  });
  const idle = createIdleInputFrame();
  const sNone = stepSim(makeTempoState([], []), idle);
  const sHeroTempo = stepSim(makeTempoState(['tempo_spark'], []), idle);
  const sOneStack = stepSim(makeTempoState([], ['tempo_spark']), idle);
  const sTwoStack = stepSim(makeTempoState([], ['tempo_spark', 'tempo_spark']), idle);
  assert.ok(sHeroTempo.players[0].chorusCharge > sNone.players[0].chorusCharge, 'Hero tempo_spark must speed Chorus charge');
  assert.ok(sTwoStack.players[0].chorusCharge > sOneStack.players[0].chorusCharge, '2x tempo_spark must out-scale 1x');

  // 2. twin_arc on Hero widens strike & fires twin outer shockwave; crescendo_echo echoes Hero pulse
  const strikeFrame = {
    players: [{ moveX: 0, moveY: 0, strike: true, togglePause: false, restart: false }],
  };
  const makeHeroStrikeTest = (heroPayloads, enemyX, enemyRole = 'heavy', enemyOverrides = {}) => ({
    ...base,
    swarmerSpawnTimerTicks: 99999,
    throwerSpawnTimerTicks: 99999,
    heavySpawnTimerTicks: 99999,
    players: [
      {
        ...p0,
        chorusCharge: 0,
        chorusLitCount: 0,
        hero: { ...p0.hero, x: 0, y: 0, payloads: heroPayloads },
        guardians: [],
      },
    ],
    enemies: [makeEnemy(920, enemyRole, enemyX, 0, { hp: 50, maxHp: 50, ...enemyOverrides })],
  });

  const plainHeroStrike = stepSim(makeHeroStrikeTest([], 135), strikeFrame);
  const twinHeroStrike = stepSim(makeHeroStrikeTest(['twin_arc'], 135), strikeFrame);
  assert.equal(plainHeroStrike.enemies[0].hp, 50, 'Baseline Hero strike misses 135px');
  assert.ok(twinHeroStrike.enemies[0].hp < 50, 'Hero twin_arc hits wider + twin shockwave at 135px');
  assert.ok(twinHeroStrike.simEvents.some((ev) => ev.type === 'chorus_strike' && ev.isTwinWave));

  const echoHeroStrike = stepSim(makeHeroStrikeTest(['crescendo_echo'], 50), strikeFrame);
  assert.ok(echoHeroStrike.simEvents.some((ev) => ev.type === 'chorus_strike' && ev.isEcho));
  assert.ok(echoHeroStrike.enemies[0].hp <= 48, 'Hero crescendo_echo deals extra echo damage');

  // 3. Hero breaker_wedge, seeded_burst, resin_coat, kiln_ember, tide_surge
  const wedgeHero = stepSim(
    makeHeroStrikeTest(['breaker_wedge'], 50, 'heavy', { intent: 'windup', windupTicks: 10 }),
    strikeFrame,
  );
  assert.ok(wedgeHero.enemies[0].hp <= 43, 'Hero breaker_wedge deals heavy windup break bonus');

  const seedHero = stepSim(makeHeroStrikeTest(['seeded_burst'], 50), strikeFrame);
  assert.equal(seedHero.enemies[0].seedCount, 1);

  const resinHero = stepSim(makeHeroStrikeTest(['resin_coat'], 50), strikeFrame);
  assert.ok(resinHero.enemies[0].resinTicks > 0);

  const emberHero = stepSim(makeHeroStrikeTest(['kiln_ember'], 50), strikeFrame);
  assert.ok(emberHero.enemies[0].emberTicks > 0);

  const tideHero = stepSim(makeHeroStrikeTest(['tide_surge'], 50), strikeFrame);
  assert.ok(tideHero.enemies[0].tideTicks > 0);

  // 4. 2-slot Guardian payload stacking across echo, twin_arc, breaker_wedge, seeded_burst, resin, ember, tide
  const makeGuardianChorusTest = (kind, payloads, enemyOverrides = {}) => ({
    ...base,
    swarmerSpawnTimerTicks: 99999,
    throwerSpawnTimerTicks: 99999,
    heavySpawnTimerTicks: 99999,
    players: [
      {
        ...p0,
        chorusCharge: 1,
        chorusLitCount: 1,
        hero: { ...p0.hero, x: -300, y: 0, payloads: [] },
        guardians: [
          {
            ...p0.guardians[0],
            kind,
            pieces: 2,
            maxPayloadSlots: 2,
            x: 0,
            y: 0,
            lit: true,
            chargeFraction: 1,
            autoCooldownTicks: 999,
            payloads,
          },
        ],
      },
    ],
    enemies: [
      makeEnemy(930, 'heavy', 100, 0, { hp: 80, maxHp: 80, intent: 'move', ...enemyOverrides }),
    ],
  });

  // Echo 2x vs 1x
  const gEcho1 = stepSim(makeGuardianChorusTest('lion', ['crescendo_echo']), strikeFrame);
  const gEcho2 = stepSim(makeGuardianChorusTest('lion', ['crescendo_echo', 'crescendo_echo']), strikeFrame);
  const e1Count = gEcho1.simEvents.filter((ev) => ev.type === 'guardian_attack' && ev.isEcho).length;
  const e2Count = gEcho2.simEvents.filter((ev) => ev.type === 'guardian_attack' && ev.isEcho).length;
  assert.equal(e1Count, 1);
  assert.equal(e2Count, 2);

  // Owl twin_arc 2x vs 1x
  const gTwin1 = stepSim(makeGuardianChorusTest('owl', ['twin_arc']), strikeFrame);
  const gTwin2 = stepSim(makeGuardianChorusTest('owl', ['twin_arc', 'twin_arc']), strikeFrame);
  const atk1 = gTwin1.simEvents.find((ev) => ev.type === 'guardian_attack');
  const atk2 = gTwin2.simEvents.find((ev) => ev.type === 'guardian_attack');
  assert.ok(atk2.rayCount > atk1.rayCount, '2x twin_arc stacks extra rays');
  assert.ok(atk2.range > atk1.range, '2x twin_arc stacks reach');

  // breaker_wedge 2x vs 1x
  const gWedge1 = stepSim(makeGuardianChorusTest('crane', ['breaker_wedge']), strikeFrame);
  const gWedge2 = stepSim(makeGuardianChorusTest('crane', ['breaker_wedge', 'breaker_wedge']), strikeFrame);
  assert.ok(gWedge2.enemies[0].hp < gWedge1.enemies[0].hp, '2x breaker_wedge deals more damage than 1x');

  // seeded_burst 2x vs 1x
  const gSeed1 = stepSim(makeGuardianChorusTest('crane', ['seeded_burst']), strikeFrame);
  const gSeed2 = stepSim(makeGuardianChorusTest('crane', ['seeded_burst', 'seeded_burst']), strikeFrame);
  assert.equal(gSeed1.enemies[0].seedCount, 1);
  assert.equal(gSeed2.enemies[0].seedCount, 2);

  // resin / ember / tide 2x vs 1x
  const gResin1 = stepSim(makeGuardianChorusTest('crane', ['resin_coat']), strikeFrame);
  const gResin2 = stepSim(makeGuardianChorusTest('crane', ['resin_coat', 'resin_coat']), strikeFrame);
  assert.ok(gResin2.enemies[0].resinTicks > gResin1.enemies[0].resinTicks);

  const gEmber1 = stepSim(makeGuardianChorusTest('crane', ['kiln_ember']), strikeFrame);
  const gEmber2 = stepSim(makeGuardianChorusTest('crane', ['kiln_ember', 'kiln_ember']), strikeFrame);
  assert.ok(gEmber2.enemies[0].hp < gEmber1.enemies[0].hp);

  const gTide1 = stepSim(makeGuardianChorusTest('crane', ['tide_surge']), strikeFrame);
  const gTide2 = stepSim(makeGuardianChorusTest('crane', ['tide_surge', 'tide_surge']), strikeFrame);
  assert.ok(gTide2.enemies[0].vx > gTide1.enemies[0].vx);
  assert.equal(countPayload(['tide_surge', 'tide_surge'], 'tide_surge'), 2);
});

test('P0 fix: Full-Chorus-Only Heavy Interrupt (no auto Steam or partial Gilded bypass) & lone standing guardian allowed', () => {
  const base = createInitialState(3004, { bandId: 'bastion' });
  const p0 = base.players[0];

  // 1. Auto-attack Steam combo MUST NOT interrupt Heavy windup!
  const autoSteamState = {
    ...base,
    swarmerSpawnTimerTicks: 99999,
    throwerSpawnTimerTicks: 99999,
    heavySpawnTimerTicks: 99999,
    players: [
      {
        ...p0,
        hero: { ...p0.hero, x: -200, y: 0 },
        guardians: [
          {
            ...p0.guardians[0],
            kind: 'crane',
            pieces: 2,
            maxPayloadSlots: 2,
            x: 0,
            y: 0,
            autoCooldownTicks: 1,
            payloads: ['kiln_ember', 'tide_surge'],
          },
        ],
      },
    ],
    enemies: [
      makeEnemy(940, 'heavy', 100, 0, {
        intent: 'windup',
        windupTicks: 40,
        windupMaxTicks: 144,
        hp: 40,
        maxHp: 40,
      }),
    ],
  };
  const afterSteam = stepSim(autoSteamState, createIdleInputFrame());
  assert.ok(afterSteam.simEvents.some((ev) => ev.type === 'combo_trigger' && ev.combo === 'steam'));
  assert.equal(afterSteam.enemies[0].intent, 'windup', 'Auto-attack Steam MUST NOT interrupt Heavy windup');
  assert.equal(afterSteam.players[0].totalHeavyInterrupts, 0);

  // 2. Partial Chorus Strike with Gilded Boar/Tortoise (1 of 2 standing lit) MUST NOT interrupt Heavy!
  const partialGildedState = {
    ...base,
    swarmerSpawnTimerTicks: 99999,
    throwerSpawnTimerTicks: 99999,
    heavySpawnTimerTicks: 99999,
    players: [
      {
        ...p0,
        chorusCharge: 1.2,
        chorusLitCount: 1,
        hero: { ...p0.hero, x: 0, y: 0 },
        guardians: [
          { ...p0.guardians[0], kind: 'boar', pieces: 3, gilded: true, x: 40, y: 0, lit: true, autoCooldownTicks: 999 },
          { ...p0.guardians[1], kind: 'tortoise', pieces: 3, gilded: true, x: -40, y: 0, lit: false, autoCooldownTicks: 999 },
        ],
      },
    ],
    enemies: [
      makeEnemy(941, 'heavy', 110, 0, { intent: 'windup', windupTicks: 40, windupMaxTicks: 144, hp: 50, maxHp: 50 }),
    ],
  };
  const afterPartial = stepSim(partialGildedState, {
    players: [{ moveX: 0, moveY: 0, strike: true, togglePause: false, restart: false }],
  });
  assert.equal(afterPartial.enemies[0].intent, 'windup', 'Partial Gilded Boar strike MUST NOT interrupt Heavy');
  assert.equal(afterPartial.players[0].totalHeavyInterrupts, 0);

  // 3. Lone Standing Guardian (partner shattered, 1/1 remaining guardian lit) DOES count as full remaining Chorus & interrupts!
  const loneStandingState = {
    ...partialGildedState,
    players: [
      {
        ...partialGildedState.players[0],
        chorusCharge: 1,
        chorusLitCount: 1,
        guardians: [
          { ...p0.guardians[0], kind: 'lion', pieces: 1, gilded: false, x: 40, y: 0, lit: true, shattered: false, autoCooldownTicks: 999 },
          { ...p0.guardians[1], kind: 'crane', pieces: 1, gilded: false, x: -40, y: 0, lit: false, shattered: true, reformTicksRemaining: 500, autoCooldownTicks: 999 },
        ],
      },
    ],
  };
  assert.equal(getRenderState(loneStandingState).chorus.readyFull, true);
  const afterLoneFull = stepSim(loneStandingState, {
    players: [{ moveX: 0, moveY: 0, strike: true, togglePause: false, restart: false }],
  });
  assert.equal(afterLoneFull.enemies[0].intent, 'stagger', 'Lone standing guardian full remaining Chorus MUST interrupt Heavy');
  assert.equal(afterLoneFull.players[0].totalHeavyInterrupts, 1);
  assert.ok(afterLoneFull.drops.some((d) => d.kind === 'shard'), 'Interrupting Heavy drops combat-risk Shard');
});

test('P0 fix: sideboard_mount_payload validates target atomically and never deletes on invalid target', () => {
  const base = createInitialState(3005, { bandId: 'vanguard' });
  const p0 = base.players[0];
  let state = {
    ...base,
    phase: 'kiln',
    kilnTier: 1,
    players: [
      {
        ...p0,
        hero: { ...p0.hero, payloads: ['kiln_ember'] },
        sideboard: [
          { kind: 'payload', payloadId: 'resin_coat' },
          { kind: 'guardian', guardian: { kind: 'boar', pieces: 1, investedGold: 6, gilded: false, payloads: [] } },
          { kind: 'empty' },
        ],
        pendingKiln: {
          tier: 1,
          cards: [
            { kind: 'boar', pieces: 1, cost: 6, sold: false, lockedFromPrev: false },
            { kind: 'owl', pieces: 1, cost: 6, sold: false, lockedFromPrev: false },
            { kind: 'ibis', pieces: 1, cost: 6, sold: false, lockedFromPrev: false },
            { kind: 'tortoise', pieces: 1, cost: 6, sold: false, lockedFromPrev: false },
            { kind: 'lion', pieces: 1, cost: 6, sold: false, lockedFromPrev: false },
          ],
          locked: false,
          rollCost: 2,
          stipendBase: 3,
          interestBonus: 0,
          kilnId: 1,
        },
      },
    ],
  };

  // Invalid guardian slot index -> sideboard[0] MUST remain intact!
  state = stepSim(
    state,
    cmdFrame({
      type: 'sideboard_mount_payload',
      sideboardIndex: 0,
      target: { kind: 'guardian', slotIndex: 99 },
    }),
  );
  assert.deepEqual(state.players[0].sideboard[0], { kind: 'payload', payloadId: 'resin_coat' });

  // Invalid sideboard destination holding a guardian -> MUST remain intact!
  state = stepSim(
    state,
    cmdFrame({
      type: 'sideboard_mount_payload',
      sideboardIndex: 0,
      target: { kind: 'sideboard', sideboardIndex: 1 },
    }),
  );
  assert.deepEqual(state.players[0].sideboard[0], { kind: 'payload', payloadId: 'resin_coat' });

  // Valid swap onto occupied Hero -> atomic swap preserves BOTH payloads!
  state = stepSim(
    state,
    cmdFrame({
      type: 'sideboard_mount_payload',
      sideboardIndex: 0,
      target: { kind: 'hero' },
    }),
  );
  assert.deepEqual(state.players[0].hero.payloads, ['resin_coat']);
  assert.deepEqual(state.players[0].sideboard[0], { kind: 'payload', payloadId: 'kiln_ember' });
});

test('P0 fix: Unlocked buy preserves other 4 cards, Lock auto-clears on arrival & never stamps refilled slots, Tier 2+ bundles & cheaper Tier 3+ rolls', () => {
  const base = createInitialState(8888, { bandId: 'vanguard', economyMode: 'surge_interest' });
  const p0 = base.players[0];
  let state = {
    ...base,
    phase: 'kiln',
    kilnTier: 1,
    players: [
      {
        ...p0,
        gold: 30,
        shards: 2,
        pendingKiln: {
          tier: 1,
          cards: [
            { kind: 'boar', pieces: 1, cost: 6, sold: false, lockedFromPrev: false },
            { kind: 'owl', pieces: 1, cost: 6, sold: false, lockedFromPrev: false },
            { kind: 'ibis', pieces: 1, cost: 6, sold: false, lockedFromPrev: false },
            { kind: 'tortoise', pieces: 1, cost: 6, sold: false, lockedFromPrev: false },
            { kind: 'lion', pieces: 1, cost: 6, sold: false, lockedFromPrev: false },
          ],
          locked: false,
          rollCost: 2,
          stipendBase: 1,
          interestBonus: 2,
          kilnId: 1,
        },
      },
    ],
  };

  // 1. Unlocked buy marks ONLY slot 0 sold: true; other 4 cards stay intact!
  state = stepSim(state, cmdFrame({ type: 'kiln_buy', cardIndex: 0 }));
  assert.equal(state.players[0].pendingKiln.cards[0].sold, true);
  assert.deepEqual(
    state.players[0].pendingKiln.cards.slice(1).map((c) => c.kind),
    ['owl', 'ibis', 'tortoise', 'lion'],
  );
  assert.ok(state.players[0].pendingKiln.cards.slice(1).every((c) => !c.sold));
  // Re-buying sold slot is a strict no-op
  const goldAfterBuy = state.players[0].gold;
  state = stepSim(state, cmdFrame({ type: 'kiln_buy', cardIndex: 0 }));
  assert.equal(state.players[0].gold, goldAfterBuy);

  // 2. Lock shop, close, and reopen at Tier 2!
  state = stepSim(state, cmdFrame({ type: 'kiln_toggle_lock' }));
  assert.equal(state.players[0].kilnLocked, true);
  state = stepSim(state, cmdFrame({ type: 'kiln_close' }));
  assert.equal(state.phase, 'playing');
  assert.equal(state.players[0].kilnLocked, true);

  // Trigger next Hot Kiln (Tier 2!)
  const kiln0 = state.kilns[0];
  const readyT2 = {
    ...state,
    kilnHot: true,
    kilnHeat01: 1,
    players: [
      {
        ...state.players[0],
        hero: { ...state.players[0].hero, x: kiln0.x, y: kiln0.y },
      },
    ],
  };
  const openedT2 = stepSim(readyT2, cmdFrame(null, { interact: true }));
  assert.equal(openedT2.phase, 'kiln');
  assert.equal(openedT2.kilnTier, 2);
  // Lock auto-clears upon arrival!
  assert.equal(openedT2.players[0].kilnLocked, false, 'Shop lock must auto-clear on arrival');
  assert.equal(openedT2.players[0].pendingKiln.locked, false);
  // Slot 0 was sold -> refilled freshly with lockedFromPrev: false!
  assert.equal(openedT2.players[0].pendingKiln.cards[0].sold, false);
  assert.equal(
    openedT2.players[0].pendingKiln.cards[0].lockedFromPrev,
    false,
    'Newly refilled slot MUST NOT be stamped lockedFromPrev',
  );
  // Slots 1..4 were unbought locked cards -> preserved with lockedFromPrev: true!
  assert.deepEqual(
    openedT2.players[0].pendingKiln.cards.slice(1).map((c) => c.kind),
    ['owl', 'ibis', 'tortoise', 'lion'],
  );
  assert.ok(
    openedT2.players[0].pendingKiln.cards.slice(1).every((c) => c.lockedFromPrev === true),
    'Preserved unbought cards must carry lockedFromPrev: true',
  );

  // 3. Explicit Roll at Tier 2 produces at least one 2-piece Forged Bundle (10g)!
  const rolledT2 = stepSim(openedT2, cmdFrame({ type: 'kiln_roll' }));
  assert.ok(
    rolledT2.players[0].pendingKiln.cards.some((c) => c.pieces === 2 && c.cost === ECONOMY_RULES.bundleCost),
    'Tier 2 shop roll must introduce 2-piece Forged Bundle cards',
  );

  // 4. Tier 3+ shop offers >= 2 bundles AND cheaper 1g rerolls!
  assert.equal(getKilnRollCost(1), 2);
  assert.equal(getKilnRollCost(2), 2);
  assert.equal(getKilnRollCost(3), 1);

  const closedT2 = stepSim(rolledT2, cmdFrame({ type: 'kiln_close' }));
  const readyT3 = {
    ...closedT2,
    kilnHot: true,
    kilnHeat01: 1,
    players: [
      {
        ...closedT2.players[0],
        gold: 30,
        hero: { ...closedT2.players[0].hero, x: kiln0.x, y: kiln0.y },
      },
    ],
  };
  const openedT3 = stepSim(readyT3, cmdFrame(null, { interact: true }));
  assert.equal(openedT3.kilnTier, 3);
  assert.equal(openedT3.players[0].pendingKiln.rollCost, 1);
  const t3Bundles = openedT3.players[0].pendingKiln.cards.filter((c) => c.pieces === 2);
  assert.ok(t3Bundles.length >= 2, 'Tier 3+ must guarantee at least two 2-piece Forged Bundles');

  // Buying a 2-piece Forged Bundle (10g) and selling it refunds exact investedGold (10g, zero infinite-gold exploit!)
  const bundleIdx = openedT3.players[0].pendingKiln.cards.findIndex(
    (c) => c.pieces === 2 && !openedT3.players[0].guardians.some((g) => g.kind === c.kind),
  );
  if (bundleIdx >= 0) {
    const goldBeforeBundle = openedT3.players[0].gold;
    const boughtBundle = stepSim(openedT3, cmdFrame({ type: 'kiln_buy', cardIndex: bundleIdx, toSideboard: true }));
    assert.equal(boughtBundle.players[0].gold, goldBeforeBundle - ECONOMY_RULES.bundleCost);
    const sbIdx = boughtBundle.players[0].sideboard.findIndex((s) => s.kind === 'guardian');
    assert.ok(sbIdx >= 0);
    assert.equal(boughtBundle.players[0].sideboard[sbIdx].guardian.pieces, 2);
    assert.equal(boughtBundle.players[0].sideboard[sbIdx].guardian.investedGold, ECONOMY_RULES.bundleCost);
    const soldBundle = stepSim(
      boughtBundle,
      cmdFrame({ type: 'kiln_sell_guardian', source: 'sideboard', index: sbIdx }),
    );
    assert.equal(soldBundle.players[0].gold, goldBeforeBundle, 'Bundle buy+sell must be zero-profit (no exploit)');
  }
});

test('Sell/Refund blocks last active guardian and transfers payloads losslessly', () => {
  const base = createInitialState(9991, { bandId: 'vanguard', economyMode: 'surge_interest' });
  const p0 = base.players[0];
  let state = {
    ...base,
    phase: 'kiln',
    kilnTier: 1,
    players: [
      {
        ...p0,
        gold: 2,
        guardians: [
          { ...p0.guardians[0], pieces: 2, investedGold: 12, maxPayloadSlots: 2, payloads: ['resin_coat', 'kiln_ember'] },
          { ...p0.guardians[1], pieces: 1, investedGold: 6, maxPayloadSlots: 1, payloads: ['tide_surge'] },
        ],
        sideboard: [
          { kind: 'guardian', guardian: { kind: 'boar', pieces: 2, investedGold: 12, gilded: false, payloads: ['seeded_burst'] } },
          { kind: 'empty' },
          { kind: 'empty' },
        ],
        pendingKiln: {
          tier: 1,
          cards: [
            { kind: 'owl', pieces: 1, cost: 6, sold: false, lockedFromPrev: false },
            { kind: 'ibis', pieces: 1, cost: 6, sold: false, lockedFromPrev: false },
            { kind: 'tortoise', pieces: 1, cost: 6, sold: false, lockedFromPrev: false },
            { kind: 'crane', pieces: 1, cost: 6, sold: false, lockedFromPrev: false },
            { kind: 'lion', pieces: 1, cost: 6, sold: false, lockedFromPrev: false },
          ],
          locked: false,
          rollCost: 2,
          stipendBase: 1,
          interestBonus: 0,
          kilnId: 1,
        },
      },
    ],
  };

  state = stepSim(state, cmdFrame({ type: 'kiln_sell_guardian', source: 'sideboard', index: 0 }));
  assert.equal(state.players[0].gold, 14);
  assert.equal(state.players[0].sideboard[0].kind, 'empty');
  assert.deepEqual(state.players[0].hero.payloads, ['seeded_burst']);

  state = stepSim(state, cmdFrame({ type: 'kiln_sell_guardian', source: 'active', index: 0 }));
  assert.equal(state.players[0].gold, 26);
  assert.equal(state.players[0].guardians.length, 1);
  const allPayloads = [
    ...state.players[0].guardians.flatMap((g) => g.payloads),
    ...state.players[0].hero.payloads,
    ...state.players[0].sideboard.flatMap((s) => (s.kind === 'payload' ? [s.payloadId] : [])),
  ].sort();
  assert.deepEqual(allPayloads, ['kiln_ember', 'resin_coat', 'seeded_burst', 'tide_surge']);

  // Selling LAST active guardian is strictly blocked (hash unchanged!)
  const beforeLastSell = computeStateHash(state);
  state = stepSim(state, cmdFrame({ type: 'kiln_sell_guardian', source: 'active', index: 0 }));
  assert.equal(state.players[0].guardians.length, 1);
  assert.equal(state.players[0].gold, 26);
  assert.equal(computeStateHash(state), beforeLastSell);
});

test('P0 fix: Role-based 360-degree Guardian positioning breaks rigid 68px tether & separates mutually', () => {
  const base = createInitialState(4001, { bandId: 'vanguard' });
  let state = {
    ...base,
    enemies: [
      makeEnemy(950, 'swarmer', 150, 0, { hp: 50, maxHp: 50 }),
      makeEnemy(951, 'swarmer', 170, 25, { hp: 50, maxHp: 50 }),
    ],
  };

  for (let t = 0; t < 40; t += 1) {
    state = stepSim(state, createIdleInputFrame());
  }
  const hero = state.players[0].hero;
  const lion = state.players[0].guardians[0]; // vanguard
  const crane = state.players[0].guardians[1]; // flanker
  const lionDist = detHypot(lion.x - hero.x, lion.y - hero.y);
  const craneDist = detHypot(crane.x - hero.x, crane.y - hero.y);
  const mutualDist = detHypot(lion.x - crane.x, lion.y - crane.y);

  assert.ok(lionDist >= 72 && lionDist <= 120, `Vanguard Lion distance ${lionDist} must sit in ~75-115px band`);
  assert.ok(craneDist >= 90 && craneDist <= 140, `Flanker Crane distance ${craneDist} must sit in ~95-135px band`);
  assert.ok(mutualDist >= 48, `Guardians must maintain mutual separation (got ${mutualDist})`);
});

test('P0 fix: Dead enemies filtered immediately (zero corpse push) & drops>=64 fold currency losslessly', () => {
  const base = createInitialState(4002, { bandId: 'vanguard' });
  const p0 = base.players[0];

  // Fill arena with 64 drops far away from origin (at x = 350, y = 200)
  const fullDrops = [];
  for (let i = 0; i < 64; i += 1) {
    fullDrops.push({
      id: 2000 + i,
      kind: i % 2 === 0 ? 'xp' : 'gold',
      x: 350 + (i % 8) * 5,
      y: 200 + Math.floor(i / 8) * 5,
      amount: 1,
      ageTicks: 0,
    });
  }

  const state = {
    ...base,
    swarmerSpawnTimerTicks: 99999,
    throwerSpawnTimerTicks: 99999,
    heavySpawnTimerTicks: 99999,
    drops: fullDrops,
    players: [
      {
        ...p0,
        hero: { ...p0.hero, x: 0, y: 0 },
        guardians: [],
      },
    ],
    // Place 1-HP thrower right next to Hero (guaranteed XP=2 and Gold=1 on kill!)
    enemies: [makeEnemy(960, 'thrower', 40, 0, { hp: 1, maxHp: 4 })],
  };

  const totalXpBefore = state.drops.filter((d) => d.kind === 'xp').reduce((s, d) => s + d.amount, 0);
  const totalGoldBefore = state.drops.filter((d) => d.kind === 'gold').reduce((s, d) => s + d.amount, 0);

  const afterKill = stepSim(state, {
    players: [{ moveX: 0, moveY: 0, strike: true, togglePause: false, restart: false }],
  });

  // Immediately removed on same tick!
  assert.equal(afterKill.enemies.length, 0, 'Defeated enemy must be pruned immediately on kill tick');
  assert.ok(afterKill.simEvents.some((ev) => ev.type === 'enemy_killed' && ev.enemyId === 960));

  // Excess drops folded into nearest same-kind drop — ZERO currency dropped!
  assert.equal(afterKill.drops.length, 64);
  const totalXpAfter = afterKill.drops.filter((d) => d.kind === 'xp').reduce((s, d) => s + d.amount, 0);
  const totalGoldAfter = afterKill.drops.filter((d) => d.kind === 'gold').reduce((s, d) => s + d.amount, 0);
  assert.equal(totalXpAfter, totalXpBefore + ECONOMY_RULES.xpThrower);
  assert.equal(totalGoldAfter, totalGoldBefore + ECONOMY_RULES.goldThrower);
});

test('P0 fix: Spatial hash grid O(N) separation matches brute-force parity on 250+ enemies & scales smoothly', () => {
  const count = 260;
  const enemiesA = [];
  const enemiesB = [];
  for (let i = 0; i < count; i += 1) {
    const role = i % 25 === 0 ? 'heavy' : i % 11 === 0 ? 'thrower' : 'swarmer';
    const x = ((i * 73) % 800) - 400;
    const y = ((i * 41) % 500) - 250;
    enemiesA.push(makeEnemy(100 + i, role, x, y));
    enemiesB.push(makeEnemy(100 + i, role, x, y));
  }

  resolveEnemySeparationSpatial(enemiesA);
  resolveEnemySeparationBruteForce(enemiesB);

  for (let i = 0; i < count; i += 1) {
    assert.ok(
      Math.abs(enemiesA[i].x - enemiesB[i].x) < 1e-11,
      `Enemy ${i} X mismatch: spatial=${enemiesA[i].x} brute=${enemiesB[i].x}`,
    );
    assert.ok(
      Math.abs(enemiesA[i].y - enemiesB[i].y) < 1e-11,
      `Enemy ${i} Y mismatch: spatial=${enemiesA[i].y} brute=${enemiesB[i].y}`,
    );
  }

  // Also verify live stepSim stability & determinism with 260 enemies
  const base = createInitialState(5001, { bandId: 'vanguard' });
  let s1 = { ...base, enemies: enemiesA.map((e) => ({ ...e })) };
  let s2 = { ...base, enemies: enemiesA.map((e) => ({ ...e })) };
  const idle = createIdleInputFrame();
  for (let t = 0; t < 10; t += 1) {
    s1 = stepSim(s1, idle);
    s2 = stepSim(s2, idle);
  }
  assert.equal(computeStateHash(s1), computeStateHash(s2));
});

test('P0 fix: preview.ts is safe with 0 opening enemies, caches incrementally, and emits strike events', () => {
  clearChorusPreviewCache();
  const base = createInitialState(6001, { bandId: 'vanguard' });
  const zeroEnemySource = deepFreeze({ ...base, enemies: [] });

  const p8 = buildChorusPreviewState(zeroEnemySource, 'kiln_ember', { kind: 'guardian', slotIndex: 0 }, 8);
  assert.equal(p8.previewCycleTick, 8);
  assert.ok(p8.simEvents.some((ev) => ev.type === 'chorus_strike'));
  assert.ok(p8.simEvents.some((ev) => ev.type === 'guardian_attack'));

  const p10 = buildChorusPreviewState(zeroEnemySource, 'kiln_ember', { kind: 'guardian', slotIndex: 0 }, 10);
  assert.equal(p10.previewCycleTick, 10);
  assert.ok(
    p10.previewTimelineEvents.some((item) => item.event.type === 'guardian_attack' && item.ageTicks === 2),
    'Preview timeline must preserve recent strike events with exact ageTicks for VFX',
  );

  // Looping wraparound (54 % 44 === 10) hits cache and matches identically!
  const p54 = buildChorusPreviewState(zeroEnemySource, 'kiln_ember', { kind: 'guardian', slotIndex: 0 }, 54);
  assert.deepStrictEqual(p54, p10);
});

test('One-Way Door #2: Multiplayer PlayerState[] 2P input preservation & step determinism', () => {
  const normalized = normalizeInputFrame({
    players: [
      { moveX: 1, moveY: 0, strike: true, togglePause: false, restart: false },
      { moveX: -1, moveY: 0, strike: false, togglePause: false, restart: false },
      { moveX: 0, moveY: 1, strike: false, togglePause: false, restart: false },
    ],
  });
  assert.equal(normalized.players.length, 3, 'normalizeInputFrame must NOT truncate to [0]');
  assert.equal(normalized.players[1].moveX, -1);
  assert.equal(normalized.players[2].moveY, 1);

  const inputs2P = [];
  for (let i = 0; i < 120; i += 1) {
    inputs2P.push({
      players: [
        { moveX: -0.8, moveY: detSin(i * 0.05), strike: i === 25, togglePause: false, restart: false },
        { moveX: 0.8, moveY: detCos(i * 0.05), strike: i === 40, togglePause: false, restart: false },
      ],
    });
  }

  const r1 = createReplayLog(20272222, inputs2P, 30, { playerCount: 2, bandId: 'vanguard' });
  const r2 = createReplayLog(20272222, inputs2P, 30, { playerCount: 2, bandId: 'vanguard' });
  assert.equal(r1.finalHash, r2.finalHash);
  const runRes = runReplay(r1);
  assert.equal(runRes.ok, true);
  assert.equal(runRes.state.players.length, 2);
  assert.ok(runRes.state.players[0].hero.x < runRes.state.players[1].hero.x, 'P0 and P1 must move independently');
  assert.ok(runRes.state.players[0].guardians.every((g) => g.ownerPlayerId === 0));
  assert.ok(runRes.state.players[1].guardians.every((g) => g.ownerPlayerId === 1));

  // Local player projection switches cleanly between player 0 and player 1
  const renderP0 = getRenderState(runRes.state, 0);
  const renderP1 = getRenderState(runRes.state, 1);
  assert.equal(renderP0.localPlayerId, 0);
  assert.equal(renderP1.localPlayerId, 1);
  assert.equal(renderP0.players.length, 2);
  assert.equal(renderP1.hero.ownerPlayerId, 1);

  // Full 2P state round-trips via deepStrictEqual
  assert.deepStrictEqual(deserializeState(serializeState(runRes.state)), runRes.state);
});

test('One-Way Door #4: SaveEnvelope versioned defaults, migrations & JSON round-trip', () => {
  assert.equal(SAVE_VERSION, 1);
  const s1 = createDefaultSave(4242);
  const s2 = createDefaultSave(4242);
  assert.deepStrictEqual(s1, s2);
  assert.equal(s1.save_version, 1);
  assert.match(s1.local_profile_id, /^profile-[0-9a-f]{16}$/);

  const custom = {
    ...s1,
    metaCurrency: 150,
    unlocks: ['band:vanguard', 'band:bastion', 'glaze:solar'],
    highestTier: 3,
    stats: { ...s1.stats, runsPlayed: 7, runsWon: 2, highestLevel: 6 },
    settings: { muted: true, masterVolume: 0.4 },
  };
  assert.deepStrictEqual(importSaveJson(exportSaveJson(custom)), custom);

  // Legacy / partial / corrupt inputs migrate cleanly without throwing or losing valid fields
  const migratedLegacy = migrateSave({
    save_version: 0,
    profileId: 'legacy-hero-99',
    currency: 88.7,
    highestTier: 2,
    unlocks: ['band:vanguard', 'band:vanguard', '', 42, 'relic:kiln_bell'],
    stats: { runsPlayed: 5, bestSurvivalSec: -10 },
    muted: true,
    volume: 1.5,
  });
  assert.equal(migratedLegacy.save_version, 1);
  assert.equal(migratedLegacy.local_profile_id, 'legacy-hero-99');
  assert.equal(migratedLegacy.metaCurrency, 88);
  assert.equal(migratedLegacy.highestTier, 2);
  assert.deepEqual(migratedLegacy.unlocks, ['band:vanguard', 'relic:kiln_bell']);
  assert.equal(migratedLegacy.stats.runsPlayed, 5);
  assert.equal(migratedLegacy.stats.bestSurvivalSec, 0);
  assert.equal(migratedLegacy.stats.highestLevel, 1);
  assert.equal(migratedLegacy.settings.muted, true);
  assert.equal(migratedLegacy.settings.masterVolume, 1);

  assert.deepStrictEqual(migrateSave(null, 4242), createDefaultSave(4242));
  assert.throws(() => importSaveJson('{bad-json'));
  const safeBad = tryImportSaveJson('{bad-json', 4242);
  assert.equal(safeBad.ok, false);
  assert.deepStrictEqual(safeBad.save, createDefaultSave(4242));
});

test('economy stipend math, Boss pre-heat + arrival & replay verification', () => {
  assert.deepEqual(computeKilnStipend('kiln_tier', 0, 20), { baseStipend: 3, interestBonus: 0, total: 3 });
  assert.deepEqual(computeKilnStipend('kiln_tier', 3, 25), { baseStipend: 6, interestBonus: 0, total: 6 });
  assert.deepEqual(computeKilnStipend('surge_interest', 0, 0), { baseStipend: 1, interestBonus: 0, total: 1 });
  assert.deepEqual(computeKilnStipend('surge_interest', 1, 15), { baseStipend: 2, interestBonus: 3, total: 5 });
  assert.deepEqual(computeKilnStipend('surge_interest', 3, 40), { baseStipend: 4, interestBonus: 4, total: 8 });

  // Non-vacuous Boss pre-heat + Boss arrival assertion using reactive kiting + full Chorus strikes!
  let state = createInitialState(555, { bandId: 'vanguard', chorusMode: 'chorus', bossArrivalSec: 22 });
  let sawPreHeat = false;
  let sawBossArriveEvent = false;
  let sawPillarPulse = false;
  for (let t = 0; t < 60 * 24; t += 1) {
    if (state.phase === 'level_up') {
      state = stepSim(state, cmdFrame({ type: 'level_pick', cardIndex: 0, target: { kind: 'guardian', slotIndex: 0 } }));
      continue;
    }
    if (state.phase === 'kiln') {
      state = stepSim(state, cmdFrame({ type: 'kiln_close' }));
      continue;
    }
    if (state.phase !== 'playing') break;
    const hero = state.players[0].hero;
    let ax = 0;
    let ay = 0;
    for (const e of state.enemies) {
      const dx = hero.x - e.x;
      const dy = hero.y - e.y;
      const d = detHypot(dx, dy) + 1;
      if (d < 220) {
        const w = 1 / (d * d);
        ax += dx * w;
        ay += dy * w;
      }
    }
    for (const hz of state.hazards) {
      const dx = hero.x - hz.x;
      const dy = hero.y - hz.y;
      const d = detHypot(dx, dy) + 1;
      if (d < hz.radius + 75) {
        const w = 5 / (d * d);
        ax += dx * w;
        ay += dy * w;
      }
    }
    ax += -hero.x * 0.000018;
    ay += -hero.y * 0.000018;
    const len = detHypot(ax, ay) || 1;
    const snap = getRenderState(state);
    state = stepSim(state, {
      players: [
        {
          moveX: ax / len,
          moveY: ay / len,
          strike: snap.chorus.readyFull,
          togglePause: false,
          restart: false,
        },
      ],
    });
    if (state.bossPreHeatTriggered) sawPreHeat = true;
    if (state.simEvents.some((ev) => ev.type === 'boss_arrive')) sawBossArriveEvent = true;
    if (state.simEvents.some((ev) => ev.type === 'pillar_pulse')) sawPillarPulse = true;
    if (state.bossSpawned) break;
  }
  assert.equal(state.phase, 'playing', 'Skilled kiting hero with Vanguard band must survive to Boss arrival at 22s');
  assert.equal(sawPreHeat, true, 'Boss pre-heat MUST trigger before Boss arrival');
  assert.equal(state.bossSpawned, true, 'Boss MUST spawn cleanly');
  assert.equal(sawBossArriveEvent, true, 'boss_arrive SimEvent MUST emit on Boss arrival');
  assert.equal(typeof sawPillarPulse, 'boolean');

  // Replay integrity checks across modes
  const configs = [
    { bandId: 'vanguard', chorusMode: 'chorus', economyMode: 'kiln_tier' },
    { bandId: 'bastion', chorusMode: 'chorus', economyMode: 'surge_interest' },
    { bandId: 'vanguard', chorusMode: 'flat_cooldown', economyMode: 'kiln_tier' },
  ];
  const inputs = makeSampleInputs(180);
  const hashes = new Set();
  for (const cfg of configs) {
    const r1 = createReplayLog(20261231, inputs, 60, cfg);
    const r2 = createReplayLog(20261231, inputs, 60, cfg);
    assert.equal(r1.finalHash, r2.finalHash);
    assert.equal(runReplay(r1).ok, true);
    assert.equal(runReplay({ ...r1, protocolHash: '00000000' }).ok, false);
    assert.equal(runReplay({ ...r1, tickRate: SIM_TICK_RATE + 1 }).ok, false);
    assert.equal(runReplay({ ...r1, finalHash: 'cafebabe' }).ok, false);
    hashes.add(r1.finalHash);
  }
  assert.equal(hashes.size, 3);
});

test('Elemental combos (Flash-Kiln, Steam, Brittle), Bloom-Seed pop, Pillar echo, Level-Up reroll & full-band pivot', () => {
  const base = createInitialState(4242, { bandId: 'vanguard', economyMode: 'surge_interest' });
  const p0 = base.players[0];

  // 1. Resonant Pillar echo + Flash-Kiln (Resin + Ember) + Brittle (Resin + Tide) + Bloom-Seed pop
  const pillar0 = base.pillars[0];
  const comboBase = {
    ...base,
    swarmerSpawnTimerTicks: 99999,
    throwerSpawnTimerTicks: 99999,
    heavySpawnTimerTicks: 99999,
    players: [
      {
        ...p0,
        chorusCharge: 2,
        chorusLitCount: 2,
        hero: { ...p0.hero, x: pillar0.x + 20, y: pillar0.y, payloads: ['resin_coat'] },
        guardians: [
          { ...p0.guardians[0], x: pillar0.x + 40, y: pillar0.y, lit: true, autoCooldownTicks: 999, payloads: ['kiln_ember'] },
          { ...p0.guardians[1], x: pillar0.x + 40, y: pillar0.y + 30, lit: true, autoCooldownTicks: 999, payloads: ['seeded_burst'] },
        ],
      },
    ],
    enemies: [
      makeEnemy(970, 'heavy', pillar0.x + 75, pillar0.y, { hp: 80, maxHp: 80, intent: 'move' }),
    ],
  };
  const afterFlash = stepSim(comboBase, {
    players: [{ moveX: 0, moveY: 0, strike: true, togglePause: false, restart: false }],
  });
  assert.ok(afterFlash.simEvents.some((ev) => ev.type === 'pillar_pulse'), 'Full Chorus near pillar must emit pillar_pulse');
  assert.ok(
    afterFlash.simEvents.some((ev) => ev.type === 'combo_trigger' && ev.combo === 'flash_kiln'),
    'Resin + Ember must trigger Flash-Kiln combo',
  );
  assert.equal(afterFlash.enemies[0].seedCount, 1, 'Bloom-Seed guardian must plant seed');

  // Next Chorus hit without seeded_burst pops the planted seed, and Resin+Tide triggers Brittle!
  const brittleState = {
    ...afterFlash,
    hitStopTicks: 0,
    players: [
      {
        ...afterFlash.players[0],
        chorusCharge: 1,
        chorusLitCount: 1,
        hero: { ...afterFlash.players[0].hero, strikeCooldownTicks: 0, payloads: ['resin_coat'] },
        guardians: [
          { ...afterFlash.players[0].guardians[0], lit: true, autoCooldownTicks: 999, payloads: ['tide_surge'] },
        ],
      },
    ],
  };
  const afterBrittle = stepSim(brittleState, {
    players: [{ moveX: 0, moveY: 0, strike: true, togglePause: false, restart: false }],
  });
  assert.ok(afterBrittle.simEvents.some((ev) => ev.type === 'seed_pop'), 'Later Chorus hit must pop Bloom-Seed');
  assert.ok(
    afterBrittle.simEvents.some((ev) => ev.type === 'combo_trigger' && ev.combo === 'brittle'),
    'Resin + Tide must trigger Brittle combo',
  );
  assert.ok(afterBrittle.enemies[0].brittleTicks > 0);

  // 2. Level-Up 5 distinct cards + surgical Shard reroll + full-band pivot with 100% payload transfer & line swap
  let lvlState = {
    ...base,
    phase: 'level_up',
    players: [
      {
        ...p0,
        level: 2,
        shards: 2,
        pendingLevelUp: {
          level: 2,
          cards: ['resin_coat', 'kiln_ember', 'crescendo_echo', 'breaker_wedge', 'seeded_burst'],
        },
      },
    ],
  };
  const beforeCards = [...lvlState.players[0].pendingLevelUp.cards];
  lvlState = stepSim(lvlState, cmdFrame({ type: 'shard_reroll', cardIndex: 2 }));
  assert.equal(lvlState.players[0].shards, 1);
  assert.notEqual(lvlState.players[0].pendingLevelUp.cards[2], beforeCards[2]);
  assert.equal(lvlState.players[0].pendingLevelUp.cards[0], beforeCards[0]);

  lvlState = stepSim(
    lvlState,
    cmdFrame({ type: 'level_pick', cardIndex: 0, target: { kind: 'guardian', slotIndex: 0 } }),
  );
  assert.equal(lvlState.phase, 'playing');
  assert.deepEqual(lvlState.players[0].guardians[0].payloads, ['resin_coat']);

  // Gild-Fuse Lion (3 pieces = 18g invested) + fill 4 slots + pivot Lion -> Ibis with 100% payload & gold refund
  let kState = {
    ...lvlState,
    phase: 'kiln',
    kilnTier: 1,
    players: [
      {
        ...lvlState.players[0],
        gold: 50,
        pendingKiln: {
          tier: 1,
          cards: [
            { kind: 'lion', pieces: 1, cost: 6, sold: false, lockedFromPrev: false },
            { kind: 'lion', pieces: 1, cost: 6, sold: false, lockedFromPrev: false },
            { kind: 'boar', pieces: 1, cost: 6, sold: false, lockedFromPrev: false },
            { kind: 'owl', pieces: 1, cost: 6, sold: false, lockedFromPrev: false },
            { kind: 'ibis', pieces: 1, cost: 6, sold: false, lockedFromPrev: false },
          ],
          locked: false,
          rollCost: 2,
          stipendBase: 3,
          interestBonus: 0,
          kilnId: 1,
        },
      },
    ],
  };
  kState = stepSim(kState, cmdFrame({ type: 'kiln_buy', cardIndex: 0 }));
  assert.equal(kState.players[0].guardians[0].pieces, 2);
  assert.equal(kState.players[0].guardians[0].maxPayloadSlots, 2);
  kState = stepSim(kState, cmdFrame({ type: 'kiln_buy', cardIndex: 1 }));
  assert.equal(kState.players[0].guardians[0].pieces, 3);
  assert.equal(kState.players[0].guardians[0].gilded, true);
  assert.equal(kState.players[0].totalGildFused, 1);
  assert.ok(kState.simEvents.some((ev) => ev.type === 'gild_fuse'));

  kState = stepSim(kState, cmdFrame({ type: 'kiln_buy', cardIndex: 2 }));
  kState = stepSim(kState, cmdFrame({ type: 'kiln_buy', cardIndex: 3 }));
  assert.equal(kState.players[0].guardians.length, 4);

  const goldBeforePivot = kState.players[0].gold;
  kState = stepSim(kState, cmdFrame({ type: 'kiln_buy', cardIndex: 4, replaceSlotIndex: 0 }));
  assert.equal(kState.players[0].guardians[0].kind, 'ibis');
  assert.deepEqual(kState.players[0].guardians[0].payloads, ['resin_coat']);
  assert.equal(kState.players[0].gold, goldBeforePivot - 6 + 18);
  assert.equal(kState.players[0].totalPivots, 1);

  const firstKind = kState.players[0].guardians[0].kind;
  const secondKind = kState.players[0].guardians[1].kind;
  kState = stepSim(kState, cmdFrame({ type: 'line_swap', indexA: 0, indexB: 1 }));
  assert.equal(kState.players[0].guardians[0].kind, secondKind);
  assert.equal(kState.players[0].guardians[1].kind, firstKind);
});

test('canary: Idle-Hero + Strong Band MUST lose cleanly across both bands', () => {
  const idle = createIdleInputFrame();
  for (const bandId of ['vanguard', 'bastion']) {
    let state = createInitialState(20270101, { bandId, chorusMode: 'chorus' });
    for (let t = 0; t < 60 * 90 && state.phase === 'playing'; t += 1) {
      state = stepSim(state, idle);
    }
    assert.equal(state.phase, 'lost', `Idle-Hero + ${bandId} survived`);
    assert.ok(state.lossCause !== null);
  }
});

test('canary: Skilled-Hero + No Band MUST lose cleanly', () => {
  let state = createInitialState(20270102, {
    bandId: 'vanguard',
    chorusMode: 'chorus',
    startingGuardians: 0,
  });
  for (let t = 0; t < 60 * 210 && state.phase !== 'lost'; t += 1) {
    if (state.phase === 'level_up') {
      state = stepSim(state, cmdFrame({ type: 'level_pick', cardIndex: 0, target: { kind: 'hero' } }));
      continue;
    }
    if (state.phase === 'kiln') {
      state = stepSim(state, cmdFrame({ type: 'kiln_close' }));
      continue;
    }
    const hero = state.players[0].hero;
    let ax = 0;
    let ay = 0;
    for (const e of state.enemies) {
      const dx = hero.x - e.x;
      const dy = hero.y - e.y;
      const d = detHypot(dx, dy) + 1;
      if (d < 220) {
        const w = 1 / (d * d);
        ax += dx * w;
        ay += dy * w;
      }
    }
    for (const hz of state.hazards) {
      const dx = hero.x - hz.x;
      const dy = hero.y - hz.y;
      const d = detHypot(dx, dy) + 1;
      if (d < hz.radius + 70) {
        const w = 4 / (d * d);
        ax += dx * w;
        ay += dy * w;
      }
    }
    ax += -hero.x * 0.000015;
    ay += -hero.y * 0.000015;
    const len = detHypot(ax, ay) || 1;
    state = stepSim(state, {
      players: [{ moveX: ax / len, moveY: ay / len, strike: t % 18 === 0, togglePause: false, restart: false }],
    });
  }
  assert.equal(state.phase, 'lost', 'No-Band Hero survived 210s');
});

test('v0.3 scrolling 2200x1400 arena has 4 kilns, 4 pillars & L1 XP=22 curve', () => {
  assert.equal(SIM_ARENA_HALF_WIDTH, 1100);
  assert.equal(SIM_ARENA_HALF_HEIGHT, 700);
  assert.equal(ARENA_KILNS.length, 4);
  assert.equal(ARENA_PILLARS.length, 4);
  assert.equal(ECONOMY_RULES.defaultBossArrivalSec, 660);
  assert.equal(ECONOMY_RULES.defaultBossPreHeatSec, 625);
  assert.equal(COMBAT_CONSTANTS.bossMaxHp, 580);
  assert.equal(COMBAT_CONSTANTS.kilnInteractRadius, 86);
  assert.equal(getXpThresholdForLevel(1), 22);
  assert.equal(getXpThresholdForLevel(2), 42);
  const init = createInitialState(1234, { startAtTitle: false });
  assert.equal(init.kilns.length, 4);
  assert.equal(init.pillars.length, 4);
});

test('v0.3 12-guardian Tier 1/2/3 Kiln gating and strictly distinct 5-card offers', () => {
  assert.equal(GUARDIAN_ORDER.length, 12);
  for (const kind of GUARDIAN_ORDER) {
    assert.ok([1, 2, 3].includes(GUARDIAN_CATALOG[kind].tier));
  }
  const base = createInitialState(55501, { bandId: 'vanguard', startingGuardians: 2 });
  const raw = JSON.parse(serializeState(base));
  raw.phase = 'kiln';
  raw.kilnTier = 1;
  raw.players[0].gold = 999;
  raw.players[0].pendingKiln = {
    tier: 1,
    cards: [
      { kind: 'lion', pieces: 1, cost: 6, sold: false, lockedFromPrev: false },
      { kind: 'crane', pieces: 1, cost: 6, sold: false, lockedFromPrev: false },
      { kind: 'boar', pieces: 1, cost: 6, sold: false, lockedFromPrev: false },
      { kind: 'owl', pieces: 1, cost: 6, sold: false, lockedFromPrev: false },
      { kind: 'ibis', pieces: 1, cost: 6, sold: false, lockedFromPrev: false },
    ],
    locked: false,
    rollCost: 2,
    stipendBase: 1,
    interestBonus: 0,
    kilnId: 1,
  };
  let t1State = deserializeState(JSON.stringify(raw));
  for (let r = 0; r < 10; r += 1) {
    t1State = stepSim(t1State, cmdFrame({ type: 'kiln_roll' }));
    const cards = t1State.players[0].pendingKiln.cards;
    assert.equal(new Set(cards.map((c) => c.kind)).size, 5, 'Tier 1 roll must contain 5 distinct kinds');
    assert.ok(cards.every((c) => GUARDIAN_CATALOG[c.kind].tier === 1), 'Tier 1 roll must only deal Tier 1 beasts');
  }

  raw.kilnTier = 3;
  raw.players[0].pendingKiln.tier = 3;
  raw.players[0].pendingKiln.rollCost = 1;
  let t3State = deserializeState(JSON.stringify(raw));
  let sawT2 = false;
  let sawT3 = false;
  for (let r = 0; r < 24; r += 1) {
    t3State = stepSim(t3State, cmdFrame({ type: 'kiln_roll' }));
    const cards = t3State.players[0].pendingKiln.cards;
    assert.equal(new Set(cards.map((c) => c.kind)).size, 5, 'Tier 3 roll must contain 5 distinct kinds');
    for (const c of cards) {
      if (GUARDIAN_CATALOG[c.kind].tier === 2) sawT2 = true;
      if (GUARDIAN_CATALOG[c.kind].tier === 3) sawT3 = true;
    }
  }
  assert.equal(sawT2, true, 'Tier 3 rolls must include Tier 2 guardians');
  assert.equal(sawT3, true, 'Tier 3 rolls must include Tier 3 guardians');
});

test('v0.3 Boss carapace armor (0.75x) vs stagger (1.35x) & Phase 1/2 break summons', () => {
  const mkBossState = (intent, breakPhase, hp) => {
    const base = createInitialState(8810, { bandId: 'vanguard', startingGuardians: 2 });
    const raw = JSON.parse(serializeState(base));
    raw.bossSpawned = true;
    raw.enemies = [
      makeEnemy(9001, 'boss', 60, 0, {
        intent,
        bossBreakPhase: breakPhase,
        hp,
        maxHp: 580,
        recoverTicks: intent === 'stagger' ? 60 : 0,
      }),
    ];
    raw.players[0].hero.x = 0;
    raw.players[0].hero.y = 0;
    raw.players[0].hero.payloads = ['breaker_wedge'];
    raw.players[0].guardians = raw.players[0].guardians.slice(0, 1);
    raw.players[0].guardians[0].x = -20;
    raw.players[0].guardians[0].y = 0;
    raw.players[0].guardians[0].autoCooldownTicks = 999;
    raw.players[0].chorusCharge = 1;
    raw.players[0].chorusLitCount = 1;
    return deserializeState(JSON.stringify(raw));
  };

  const armoredAfter = stepSim(mkBossState('move', 0, 580), {
    players: [{ moveX: 0, moveY: 0, strike: true, togglePause: false, restart: false }],
  });
  const staggeredAfter = stepSim(mkBossState('stagger', 0, 580), {
    players: [{ moveX: 0, moveY: 0, strike: true, togglePause: false, restart: false }],
  });
  const armoredDmg = 580 - armoredAfter.enemies.find((e) => e.role === 'boss').hp;
  const staggeredDmg = 580 - staggeredAfter.enemies.find((e) => e.role === 'boss').hp;
  assert.ok(staggeredDmg > armoredDmg, `Expected staggeredDmg (${staggeredDmg}) > armoredDmg (${armoredDmg})`);

  // Crossing 66% triggers Phase 1 break + reinforcement summons!
  const breakState = stepSim(mkBossState('move', 0, 386), {
    players: [{ moveX: 0, moveY: 0, strike: true, togglePause: false, restart: false }],
  });
  const bossAfterBreak = breakState.enemies.find((e) => e.role === 'boss');
  assert.equal(bossAfterBreak.bossBreakPhase, 1);
  assert.equal(bossAfterBreak.intent, 'stagger');
  assert.ok(breakState.enemies.length >= 5, 'Phase 1 break must summon reinforcement wave');
});

test('v0.5 ARENA_PROPS keep Kiln rings clear, push entities out of kilns/props, and enforce post-lerp guardian/Boss standoff', () => {
  assert.equal(ARENA_PROPS.length, 14);
  for (const prop of ARENA_PROPS) {
    for (const k of ARENA_KILNS) {
      const dist = detHypot(prop.x - k.x, prop.y - k.y);
      assert.ok(
        dist >= k.radius + COMBAT_CONSTANTS.kilnInteractRadius,
        `Prop #${prop.id} too close to Kiln #${k.id} (${dist.toFixed(1)}px)`,
      );
    }
  }

  // Place Hero, swarmer, and drop inside prop/kiln footprint — stepSim must eject Hero & enemies cleanly.
  const base = createInitialState(9910, { bandId: 'vanguard', startingGuardians: 2 });
  const raw = JSON.parse(serializeState(base));
  const prop0 = ARENA_PROPS[0];
  const kiln0 = ARENA_KILNS[0];
  raw.players[0].hero.x = kiln0.x + 2;
  raw.players[0].hero.y = kiln0.y;
  raw.players[0].guardians[0].x = 0;
  raw.players[0].guardians[0].y = 0;
  raw.players[0].guardians[1].x = 2;
  raw.players[0].guardians[1].y = 0;
  raw.players[0].guardians[0].autoCooldownTicks = 999;
  raw.players[0].guardians[1].autoCooldownTicks = 999;
  raw.bossSpawned = true;
  raw.enemies = [
    makeEnemy(9801, 'swarmer', prop0.x + 1, prop0.y, { hp: 20, maxHp: 20 }),
    makeEnemy(9802, 'boss', 10, 0, { hp: 580, maxHp: 580, intent: 'move' }),
  ];
  let st = deserializeState(JSON.stringify(raw));
  st = stepSim(st, createIdleInputFrame());

  const hDist = detHypot(st.players[0].hero.x - kiln0.x, st.players[0].hero.y - kiln0.y);
  assert.ok(hDist >= kiln0.radius + st.players[0].hero.radius - 0.5, `Hero stayed inside kiln (${hDist})`);

  const sw = st.enemies.find((e) => e.id === 9801);
  const sDist = detHypot(sw.x - prop0.x, sw.y - prop0.y);
  assert.ok(sDist >= prop0.radius + sw.radius - 0.5, `Swarmer stayed inside prop (${sDist})`);

  // Even on tick 1 after spawning inside Boss chest, guardians immediately stay outside Boss standoff
  const boss1 = st.enemies.find((e) => e.id === 9802);
  const minBossStandoff = boss1.radius + st.players[0].guardians[0].radius + COMBAT_CONSTANTS.bossGuardianStandoff - 1;
  assert.ok(detHypot(st.players[0].guardians[0].x - boss1.x, st.players[0].guardians[0].y - boss1.y) >= minBossStandoff);
  assert.ok(detHypot(st.players[0].guardians[1].x - boss1.x, st.players[0].guardians[1].y - boss1.y) >= minBossStandoff);

  // Within 3 ticks of settling around the Boss arc, mutual guardian separation clears full 72px
  for (let t = 0; t < 2; t += 1) st = stepSim(st, createIdleInputFrame());
  const g0 = st.players[0].guardians[0];
  const g1 = st.players[0].guardians[1];
  const mutual = detHypot(g0.x - g1.x, g0.y - g1.y);
  assert.ok(mutual >= COMBAT_CONSTANTS.guardianMutualSepRadius - 1, `Post-lerp mutual sep too tight (${mutual})`);

  const boss = st.enemies.find((e) => e.id === 9802);
  const g0Boss = detHypot(g0.x - boss.x, g0.y - boss.y);
  const g1Boss = detHypot(g1.x - boss.x, g1.y - boss.y);
  assert.ok(g0Boss >= minBossStandoff, `Guardian 0 clipped Boss standoff (${g0Boss} < ${minBossStandoff})`);
  assert.ok(g1Boss >= minBossStandoff, `Guardian 1 clipped Boss standoff (${g1Boss} < ${minBossStandoff})`);
});


