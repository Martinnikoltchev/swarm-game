import type { SimEvent } from '@game/sim-core';

export const DEFAULT_SAMPLE_RATE = 22050;
export const MAX_CONCURRENT_VOICES = 12;

export type AudioPriorityTier = 1 | 2 | 3;

export type AudioCueKind =
  // Tier 3: Critical (never dropped by lower-tier spam)
  | 'hero_crack'
  | 'hero_down'
  | 'boss_arrive'
  | 'boss_break'
  | 'gild_fuse'
  | 'heavy_interrupt'
  | 'victory'
  // Tier 2: Combat & major milestones
  | 'chorus_strike'
  | 'guardian_shatter'
  | 'guardian_crack'
  | 'guardian_reform'
  | 'heavy_windup'
  | 'heavy_slam'
  | 'kiln_ring'
  | 'kiln_ready'
  | 'level_up'
  | 'combo_trigger'
  | 'ring_impact'
  | 'pillar_pulse'
  // Tier 1: Low-priority dense cues
  | 'pickup'
  | 'enemy_hit'
  | 'enemy_killed'
  | 'guardian_attack'
  | 'chorus_pip'
  | 'kiln_action'
  | 'seed_pop'
  | 'thrower_cast'
  | 'band_switch'
  | 'run_start';

export interface TimelineAudioEvent {
  timeSec: number;
  kind: AudioCueKind;
  priority: AudioPriorityTier;
  intensity: number;
  variationSeed: number;
  variant?: string;
}

export interface ScheduledAudioVoice {
  event: TimelineAudioEvent;
  startSec: number;
  endSec: number;
  naturalEndSec: number;
  preempted: boolean;
}

export interface VoiceScheduleResult {
  scheduled: ScheduledAudioVoice[];
  totalEvents: number;
  renderedEvents: number;
  droppedTotal: number;
  droppedHighPriority: number;
  droppedByType: Record<string, number>;
}

export interface AudioMixAnalysis {
  peakAbs: number;
  rawPeakAbs: number;
  clippingRatio: number;
  rawOverloadRatio: number;
  rmsDb: number;
  lufsApprox: number;
  sampleCount: number;
  totalEvents: number;
  renderedEvents: number;
  droppedTotal: number;
  droppedHighPriority: number;
  droppedByType: Record<string, number>;
}

export function getAudioCuePriority(kind: AudioCueKind): AudioPriorityTier {
  switch (kind) {
    case 'hero_crack':
    case 'hero_down':
    case 'boss_arrive':
    case 'boss_break':
    case 'gild_fuse':
    case 'heavy_interrupt':
    case 'victory':
      return 3;
    case 'chorus_strike':
    case 'guardian_shatter':
    case 'guardian_crack':
    case 'guardian_reform':
    case 'heavy_windup':
    case 'heavy_slam':
    case 'kiln_ring':
    case 'kiln_ready':
    case 'level_up':
    case 'combo_trigger':
    case 'ring_impact':
    case 'pillar_pulse':
      return 2;
    case 'pickup':
    case 'enemy_hit':
    case 'enemy_killed':
    case 'guardian_attack':
    case 'chorus_pip':
    case 'kiln_action':
    case 'seed_pop':
    case 'thrower_cast':
    case 'band_switch':
    case 'run_start':
      return 1;
  }
}

export function getCueDurationSec(kind: AudioCueKind, variant?: string): number {
  switch (kind) {
    case 'hero_down':
    case 'boss_arrive':
    case 'gild_fuse':
    case 'heavy_interrupt':
    case 'victory':
    case 'kiln_ring':
      return 0.56;
    case 'boss_break':
    case 'guardian_shatter':
    case 'heavy_windup':
    case 'heavy_slam':
    case 'level_up':
    case 'kiln_ready':
      return 0.42;
    case 'chorus_strike':
      return variant === 'full' ? 0.40 : 0.22;
    case 'hero_crack':
    case 'guardian_reform':
    case 'pillar_pulse':
      return 0.34;
    case 'guardian_crack':
    case 'combo_trigger':
    case 'ring_impact':
    case 'run_start':
      return 0.24;
    case 'chorus_pip':
      return variant === 'full' ? 0.46 : 0.20;
    case 'thrower_cast':
    case 'band_switch':
    case 'kiln_action':
    case 'seed_pop':
      return 0.16;
    case 'enemy_killed':
      return 0.13;
    case 'pickup':
      return variant === 'shard' ? 0.18 : 0.10;
    case 'guardian_attack':
      return 0.11;
    case 'enemy_hit':
      return 0.08;
  }
}

function detHash01(seed: number): number {
  let x = (seed | 0) ^ 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

export function getVariationMultipliers(
  kind: AudioCueKind,
  variationSeed: number,
): { pitchMult: number; gainMult: number } {
  const hPitch = detHash01(variationSeed * 37 + 11) - 0.5;
  const hGain = detHash01(variationSeed * 53 + 29) - 0.5;
  const tonalCue =
    kind === 'chorus_pip' ||
    kind === 'level_up' ||
    kind === 'gild_fuse' ||
    kind === 'victory' ||
    kind === 'kiln_ring';
  const pitchSpan = tonalCue ? 0.025 : 0.08;
  const gainSpan = tonalCue ? 0.06 : 0.12;
  return {
    pitchMult: 1 + hPitch * pitchSpan,
    gainMult: 1 + hGain * gainSpan,
  };
}

function seededNoise(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
}

function addTone(
  buf: Float32Array,
  sampleRate: number,
  startSec: number,
  durSec: number,
  freqStart: number,
  freqEnd: number,
  gain: number,
  shape: 'sine' | 'tri' | 'bell' | 'noise',
  seedBase = 1,
): void {
  const start = Math.max(0, Math.floor(startSec * sampleRate));
  const length = Math.max(1, Math.floor(durSec * sampleRate));
  const end = Math.min(buf.length, start + length);
  let phase = 0;

  for (let i = start; i < end; i += 1) {
    const t = (i - start) / length;
    const freq = freqStart + (freqEnd - freqStart) * t;
    phase += (2 * Math.PI * freq) / sampleRate;

    const attack = t < 0.014 ? t / 0.014 : 1;
    const env = attack * Math.exp(-t * 5.0);

    let sample = 0;
    if (shape === 'sine') {
      sample = Math.sin(phase);
    } else if (shape === 'tri') {
      sample = (2 / Math.PI) * Math.asin(Math.sin(phase));
    } else if (shape === 'bell') {
      sample =
        Math.sin(phase) * 0.62 +
        Math.sin(phase * 2.42) * 0.25 * Math.exp(-t * 4.0) +
        Math.sin(phase * 3.87) * 0.13 * Math.exp(-t * 7.5);
    } else {
      sample = seededNoise(seedBase + i * 0.17);
    }

    buf[i] = (buf[i] ?? 0) + sample * env * gain;
  }
}

export function synthesizeAudioCue(
  kind: AudioCueKind,
  intensity = 0.8,
  sampleRate = DEFAULT_SAMPLE_RATE,
  variationSeed = 0,
  variant?: string,
): Float32Array {
  const { pitchMult, gainMult } = getVariationMultipliers(kind, variationSeed);
  const vol = Math.max(0.08, Math.min(1, intensity)) * gainMult;
  const dur = getCueDurationSec(kind, variant);
  const buf = new Float32Array(Math.max(1, Math.floor(dur * sampleRate)));
  const p = (hz: number): number => hz * pitchMult;

  switch (kind) {
    case 'run_start':
      addTone(buf, sampleRate, 0, 0.22, p(440), p(587.33), 0.22 * vol, 'bell');
      break;
    case 'chorus_pip':
      if (variant === 'full') {
        addTone(buf, sampleRate, 0, 0.42, p(587.33), p(589), 0.20 * vol, 'bell');
        addTone(buf, sampleRate, 0.04, 0.42, p(739.99), p(742), 0.20 * vol, 'bell');
        addTone(buf, sampleRate, 0.08, 0.44, p(880), p(884), 0.24 * vol, 'bell');
      } else if (variant === '2') {
        addTone(buf, sampleRate, 0, 0.18, p(739.99), p(746), 0.22 * vol, 'bell');
      } else if (variant === '3') {
        addTone(buf, sampleRate, 0, 0.18, p(880), p(888), 0.24 * vol, 'bell');
      } else {
        addTone(buf, sampleRate, 0, 0.18, p(587.33), p(592), 0.20 * vol, 'bell');
      }
      break;
    case 'chorus_strike':
      if (variant === 'full') {
        addTone(buf, sampleRate, 0, 0.30, p(165), p(58), 0.34 * vol, 'sine');
        addTone(buf, sampleRate, 0, 0.36, p(440), p(659.25), 0.22 * vol, 'bell');
        addTone(buf, sampleRate, 0.02, 0.13, 1800, 700, 0.12 * vol, 'noise', 17 + variationSeed);
      } else if (variant === 'flat') {
        addTone(buf, sampleRate, 0, 0.18, p(210), p(88), 0.26 * vol, 'tri');
        addTone(buf, sampleRate, 0, 0.14, p(340), p(290), 0.14 * vol, 'sine');
        addTone(buf, sampleRate, 0, 0.07, 1400, 700, 0.08 * vol, 'noise', 23 + variationSeed);
      } else {
        addTone(buf, sampleRate, 0, 0.16, p(220), p(95), 0.26 * vol, 'tri');
        addTone(buf, sampleRate, 0, 0.08, 1200, 600, 0.09 * vol, 'noise', 11 + variationSeed);
      }
      break;
    case 'guardian_attack':
      if (variant === 'lance') {
        addTone(buf, sampleRate, 0, 0.09, p(780), p(420), 0.12 * vol, 'sine');
      } else if (variant === 'ram') {
        addTone(buf, sampleRate, 0, 0.11, p(160), p(72), 0.15 * vol, 'sine');
      } else if (variant === 'volley') {
        addTone(buf, sampleRate, 0, 0.08, p(920), p(620), 0.10 * vol, 'tri');
      } else if (variant === 'boomerang') {
        addTone(buf, sampleRate, 0, 0.11, p(520), p(780), 0.12 * vol, 'sine');
      } else if (variant === 'pulse') {
        addTone(buf, sampleRate, 0, 0.11, p(240), p(130), 0.13 * vol, 'bell');
      } else {
        addTone(buf, sampleRate, 0, 0.10, p(310), p(150), 0.13 * vol, 'tri');
      }
      break;
    case 'enemy_hit':
      addTone(buf, sampleRate, 0, 0.07, p(360), p(175), 0.12 * vol, 'tri');
      addTone(buf, sampleRate, 0, 0.04, 1600, 900, 0.06 * vol, 'noise', 31 + variationSeed);
      break;
    case 'enemy_killed':
      addTone(buf, sampleRate, 0, 0.10, p(290), p(110), 0.17 * vol, 'tri');
      addTone(buf, sampleRate, 0, 0.06, 1500, 800, 0.08 * vol, 'noise', 37 + variationSeed);
      break;
    case 'heavy_windup':
      addTone(buf, sampleRate, 0, 0.38, p(110), p(148), 0.28 * vol, 'tri');
      addTone(buf, sampleRate, 0.04, 0.34, p(220), p(196), 0.14 * vol, 'sine');
      break;
    case 'heavy_interrupt':
      addTone(buf, sampleRate, 0, 0.50, p(523.25), p(1046.5), 0.28 * vol, 'bell');
      addTone(buf, sampleRate, 0.05, 0.44, p(783.99), p(1174.66), 0.22 * vol, 'bell');
      addTone(buf, sampleRate, 0, 0.16, p(130), p(52), 0.30 * vol, 'sine');
      break;
    case 'heavy_slam':
      addTone(buf, sampleRate, 0, 0.36, p(120), p(38), 0.36 * vol, 'sine');
      addTone(buf, sampleRate, 0, 0.18, 900, 220, 0.19 * vol, 'noise', 43 + variationSeed);
      break;
    case 'thrower_cast':
      addTone(buf, sampleRate, 0, 0.15, p(380), p(740), 0.14 * vol, 'sine');
      break;
    case 'ring_impact':
      addTone(buf, sampleRate, 0, 0.18, p(180), p(62), 0.24 * vol, 'tri');
      addTone(buf, sampleRate, 0, 0.10, 1600, 600, 0.12 * vol, 'noise', 59 + variationSeed);
      break;
    case 'guardian_crack':
      addTone(buf, sampleRate, 0, 0.12, 1950, 920, 0.20 * vol, 'noise', 71 + variationSeed);
      addTone(buf, sampleRate, 0, 0.16, p(620), p(240), 0.20 * vol, 'bell');
      break;
    case 'hero_crack':
      addTone(buf, sampleRate, 0, 0.14, 2100, 760, 0.26 * vol, 'noise', 73 + variationSeed);
      addTone(buf, sampleRate, 0, 0.22, p(540), p(190), 0.28 * vol, 'bell');
      addTone(buf, sampleRate, 0, 0.26, p(145), p(64), 0.28 * vol, 'sine');
      break;
    case 'guardian_shatter':
      addTone(buf, sampleRate, 0, 0.24, 2200, 480, 0.26 * vol, 'noise', 83 + variationSeed);
      addTone(buf, sampleRate, 0.02, 0.32, p(960), p(410), 0.22 * vol, 'bell');
      addTone(buf, sampleRate, 0.08, 0.32, p(680), p(260), 0.18 * vol, 'bell');
      break;
    case 'hero_down':
      addTone(buf, sampleRate, 0, 0.28, 2200, 420, 0.28 * vol, 'noise', 89 + variationSeed);
      addTone(buf, sampleRate, 0.02, 0.38, p(880), p(310), 0.24 * vol, 'bell');
      addTone(buf, sampleRate, 0, 0.50, p(196), p(82), 0.34 * vol, 'sine');
      break;
    case 'guardian_reform':
      addTone(buf, sampleRate, 0, 0.30, p(440), p(659.25), 0.22 * vol, 'bell');
      addTone(buf, sampleRate, 0.06, 0.28, p(659.25), p(880), 0.18 * vol, 'bell');
      break;
    case 'band_switch':
      addTone(buf, sampleRate, 0, 0.12, p(440), p(440), 0.16 * vol, 'bell');
      addTone(buf, sampleRate, 0.05, 0.11, p(587.33), p(587.33), 0.16 * vol, 'bell');
      break;
    case 'pickup':
      if (variant === 'shard') {
        addTone(buf, sampleRate, 0, 0.16, p(1174), p(1568), 0.20 * vol, 'bell');
      } else if (variant === 'gold') {
        addTone(buf, sampleRate, 0, 0.10, p(980), p(1280), 0.14 * vol, 'bell');
      } else {
        addTone(buf, sampleRate, 0, 0.08, p(680), p(920), 0.10 * vol, 'sine');
      }
      break;
    case 'level_up':
      addTone(buf, sampleRate, 0, 0.24, p(440), p(440), 0.18 * vol, 'bell');
      addTone(buf, sampleRate, 0.07, 0.26, p(554.37), p(554.37), 0.20 * vol, 'bell');
      addTone(buf, sampleRate, 0.14, 0.28, p(659.25), p(880), 0.22 * vol, 'bell');
      break;
    case 'kiln_ready':
      addTone(buf, sampleRate, 0, 0.34, p(293.66), p(295), 0.24 * vol, 'bell');
      addTone(buf, sampleRate, 0.08, 0.30, p(440), p(442), 0.20 * vol, 'bell');
      break;
    case 'kiln_ring':
      addTone(buf, sampleRate, 0, 0.52, p(220), p(222), 0.30 * vol, 'bell');
      addTone(buf, sampleRate, 0.06, 0.44, p(329.63), p(440), 0.22 * vol, 'bell');
      addTone(buf, sampleRate, 0, 0.20, p(160), p(58), 0.24 * vol, 'sine');
      break;
    case 'kiln_action':
      if (variant === 'roll' || variant === 'shard_reroll') {
        addTone(buf, sampleRate, 0, 0.14, p(720), p(1080), 0.18 * vol, 'tri');
      } else if (variant === 'lock' || variant === 'unlock') {
        addTone(buf, sampleRate, 0, 0.08, p(420), p(310), 0.18 * vol, 'tri');
        addTone(buf, sampleRate, 0.04, 0.08, p(620), p(560), 0.14 * vol, 'bell');
      } else if (variant === 'sell') {
        addTone(buf, sampleRate, 0, 0.12, p(1046.5), p(1174.66), 0.18 * vol, 'bell');
        addTone(buf, sampleRate, 0.05, 0.11, p(1318.5), p(1396.9), 0.18 * vol, 'bell');
      } else {
        addTone(buf, sampleRate, 0, 0.11, p(440), p(440), 0.16 * vol, 'bell');
        addTone(buf, sampleRate, 0.05, 0.11, p(587.33), p(587.33), 0.16 * vol, 'bell');
      }
      break;
    case 'gild_fuse':
      addTone(buf, sampleRate, 0, 0.50, p(293.66), p(587.33), 0.28 * vol, 'bell');
      addTone(buf, sampleRate, 0.05, 0.48, p(440), p(880), 0.24 * vol, 'bell');
      addTone(buf, sampleRate, 0.10, 0.44, p(659.25), p(1174.66), 0.22 * vol, 'bell');
      break;
    case 'pillar_pulse':
      addTone(buf, sampleRate, 0, 0.32, p(523.25), p(392), 0.22 * vol, 'bell');
      break;
    case 'combo_trigger':
      if (variant === 'flash_kiln') {
        addTone(buf, sampleRate, 0, 0.20, p(260), p(80), 0.25 * vol, 'tri');
        addTone(buf, sampleRate, 0, 0.14, 1700, 620, 0.16 * vol, 'noise', 101 + variationSeed);
      } else if (variant === 'steam') {
        addTone(buf, sampleRate, 0, 0.22, 1400, 520, 0.18 * vol, 'noise', 113 + variationSeed);
        addTone(buf, sampleRate, 0, 0.20, p(420), p(260), 0.18 * vol, 'bell');
      } else {
        addTone(buf, sampleRate, 0, 0.18, p(980), p(1420), 0.18 * vol, 'bell');
      }
      break;
    case 'seed_pop':
      addTone(buf, sampleRate, 0, 0.14, p(920), p(1380), 0.15 * vol, 'bell');
      break;
    case 'boss_arrive':
    case 'boss_break':
      addTone(buf, sampleRate, 0, 0.48, p(98), p(46), 0.34 * vol, 'sine');
      addTone(buf, sampleRate, 0.06, 0.42, p(196), p(146.83), 0.24 * vol, 'bell');
      break;
    case 'victory':
      addTone(buf, sampleRate, 0, 0.44, p(523.25), p(523.25), 0.22 * vol, 'bell');
      addTone(buf, sampleRate, 0.10, 0.44, p(659.25), p(659.25), 0.22 * vol, 'bell');
      addTone(buf, sampleRate, 0.18, 0.38, p(783.99), p(1046.5), 0.26 * vol, 'bell');
      break;
  }

  for (let i = 0; i < buf.length; i += 1) {
    buf[i] = Math.tanh(buf[i] ?? 0);
  }
  return buf;
}

/**
 * Shared authoritative SimEvent -> TimelineAudioEvent mapper used by BOTH
 * live browser playback (main.ts / audio.ts) and offline Node.js DSP verification (verify-audio.mjs).
 */
export function mapSimEventsToAudioEvents(
  simEvents: readonly SimEvent[],
  timeSec: number,
): TimelineAudioEvent[] {
  const out: TimelineAudioEvent[] = [];
  const safeTime = Number.isFinite(timeSec) && timeSec >= 0 ? timeSec : 0;

  for (let idx = 0; idx < simEvents.length; idx += 1) {
    const ev = simEvents[idx];
    if (!ev) continue;
    const seed = ev.tick * 31 + idx * 7 + 1;

    const push = (kind: AudioCueKind, intensity: number, variant?: string): void => {
      const item: TimelineAudioEvent = {
        timeSec: safeTime,
        kind,
        priority: getAudioCuePriority(kind),
        intensity,
        variationSeed: seed,
      };
      if (variant !== undefined) item.variant = variant;
      out.push(item);
    };

    switch (ev.type) {
      case 'run_start':
        push('run_start', 0.72, ev.bandId);
        break;
      case 'chorus_pip':
        push('chorus_pip', ev.isFull ? 0.92 : 0.68, ev.isFull ? 'full' : String(ev.litCount));
        break;
      case 'chorus_strike':
        push(
          'chorus_strike',
          ev.isFull ? 0.96 : ev.isEcho ? 0.56 : 0.76,
          ev.isFull ? 'full' : ev.isFlat ? 'flat' : 'partial',
        );
        break;
      case 'guardian_attack':
        // Avoid doubling audio on Chorus sweeps; play light organic cue on auto-attacks & echoes
        if (ev.isAuto || ev.isEcho) {
          push('guardian_attack', ev.isEcho ? 0.55 : 0.42, ev.shape);
        }
        break;
      case 'enemy_hit':
        push('enemy_hit', ev.isCrit ? 0.64 : ev.isAuto ? 0.34 : 0.48);
        break;
      case 'enemy_killed':
        push('enemy_killed', ev.role === 'heavy' || ev.role === 'boss' ? 0.85 : 0.52);
        break;
      case 'combo_trigger':
        push('combo_trigger', 0.88, ev.combo);
        break;
      case 'seed_pop':
        push('seed_pop', 0.62);
        break;
      case 'guardian_crack':
        push('guardian_crack', 0.76);
        break;
      case 'guardian_shatter':
        push('guardian_shatter', ev.gilded ? 0.95 : 0.86);
        break;
      case 'guardian_reform':
        push('guardian_reform', 0.78);
        break;
      case 'hero_crack':
        push('hero_crack', 0.95);
        break;
      case 'hero_down':
        push('hero_down', 1.0);
        break;
      case 'heavy_windup':
        push('heavy_windup', ev.role === 'boss' ? 0.92 : 0.78);
        break;
      case 'heavy_slam':
        push('heavy_slam', ev.role === 'boss' ? 0.96 : 0.86);
        break;
      case 'heavy_interrupt':
        push('heavy_interrupt', 0.98);
        break;
      case 'thrower_cast':
        push('thrower_cast', ev.fromBoss ? 0.68 : 0.48);
        break;
      case 'ring_impact':
        push('ring_impact', ev.fromBoss ? 0.82 : 0.66);
        break;
      case 'pillar_pulse':
        push('pillar_pulse', 0.80);
        break;
      case 'kiln_ready':
        push('kiln_ready', 0.85);
        break;
      case 'kiln_ring':
        push('kiln_ring', 0.95);
        break;
      case 'kiln_action':
        push('kiln_action', 0.68, ev.action);
        break;
      case 'level_up':
        push('level_up', 0.90);
        break;
      case 'gild_fuse':
        push('gild_fuse', 0.98);
        break;
      case 'boss_arrive':
        push('boss_arrive', 1.0);
        break;
      case 'boss_break':
        push('boss_break', 0.98);
        break;
      case 'victory':
        push('victory', 1.0);
        break;
      case 'pickup':
        push('pickup', ev.kind === 'shard' ? 0.76 : ev.kind === 'gold' ? 0.56 : 0.40, ev.kind);
        break;
      case 'band_switch':
        push('band_switch', 0.68, ev.bandId);
        break;
    }
  }

  return out;
}

/**
 * Deterministic priority-tiered voice allocator (`MAX_CONCURRENT_VOICES = 12`).
 * Higher tiers strictly preempt the oldest lowest-tier active voice so Tier 3 Critical cues
 * are never dropped by pickup/hit spam.
 */
export function schedulePriorityVoices(
  events: readonly TimelineAudioEvent[],
  maxVoices = MAX_CONCURRENT_VOICES,
): VoiceScheduleResult {
  const cap = Math.max(1, Math.floor(maxVoices));
  const indexed = events.map((ev, order) => ({ ev, order }));
  indexed.sort((a, b) => {
    if (a.ev.timeSec !== b.ev.timeSec) return a.ev.timeSec - b.ev.timeSec;
    if (a.ev.priority !== b.ev.priority) return b.ev.priority - a.ev.priority;
    return a.order - b.order;
  });

  const active: ScheduledAudioVoice[] = [];
  const scheduled: ScheduledAudioVoice[] = [];
  const droppedByType: Record<string, number> = {};
  let droppedTotal = 0;
  let droppedHighPriority = 0;

  for (let i = 0; i < indexed.length; i += 1) {
    const entry = indexed[i];
    if (!entry) continue;
    const ev = entry.ev;
    const startSec = Math.max(0, Number.isFinite(ev.timeSec) ? ev.timeSec : 0);
    const durSec = getCueDurationSec(ev.kind, ev.variant);
    const naturalEndSec = startSec + durSec;

    // Expire completed voices
    for (let j = active.length - 1; j >= 0; j -= 1) {
      const v = active[j];
      if (v && v.endSec <= startSec) {
        active.splice(j, 1);
      }
    }

    if (active.length >= cap) {
      // Find lowest-priority voice strictly lower than incoming priority, tie-break oldest startSec
      let victimIdx = -1;
      for (let j = 0; j < active.length; j += 1) {
        const cand = active[j];
        if (!cand || cand.event.priority >= ev.priority) continue;
        if (victimIdx === -1) {
          victimIdx = j;
        } else {
          const prev = active[victimIdx];
          if (
            prev &&
            (cand.event.priority < prev.event.priority ||
              (cand.event.priority === prev.event.priority && cand.startSec < prev.startSec))
          ) {
            victimIdx = j;
          }
        }
      }

      if (victimIdx >= 0) {
        const victim = active[victimIdx];
        if (victim) {
          victim.endSec = Math.max(victim.startSec + 0.006, startSec);
          victim.preempted = true;
        }
        active.splice(victimIdx, 1);
      } else {
        droppedTotal += 1;
        if (ev.priority === 3) droppedHighPriority += 1;
        droppedByType[ev.kind] = (droppedByType[ev.kind] ?? 0) + 1;
        continue;
      }
    }

    const voice: ScheduledAudioVoice = {
      event: ev,
      startSec,
      endSec: naturalEndSec,
      naturalEndSec,
      preempted: false,
    };
    active.push(voice);
    scheduled.push(voice);
  }

  return {
    scheduled,
    totalEvents: events.length,
    renderedEvents: scheduled.length,
    droppedTotal,
    droppedHighPriority,
    droppedByType,
  };
}

function addCourtyardAmbientLayer(
  mix: Float32Array,
  sampleRate: number,
  bossStartSec: number | null,
): void {
  const totalSamples = mix.length;
  const fadeSamples = Math.min(Math.floor(0.25 * sampleRate), Math.floor(totalSamples * 0.2));
  const twoPi = 2 * Math.PI;
  const d3 = 146.83;
  const a3 = 220.0;
  const fSharp4 = 369.99;

  for (let i = 0; i < totalSamples; i += 1) {
    const t = i / sampleRate;
    const edgeIn = fadeSamples > 0 && i < fadeSamples ? i / fadeSamples : 1;
    const edgeOut =
      fadeSamples > 0 && i > totalSamples - fadeSamples ? (totalSamples - i) / fadeSamples : 1;
    const env = Math.max(0, Math.min(1, edgeIn * edgeOut));

    // Warm sunlit Mediterranean D-major fifth drone + gentle courtyard breeze modulation
    const breeze = 0.78 + 0.22 * Math.sin(twoPi * 0.19 * t);
    let pad =
      (Math.sin(twoPi * d3 * t) * 0.52 +
        Math.sin(twoPi * a3 * t + 0.4) * 0.30 +
        Math.sin(twoPi * fSharp4 * t + 1.1) * 0.14) *
      0.030 *
      breeze;

    // Subtle rhythmic kiln-furnace bass pulse once Boss arrives
    if (bossStartSec !== null && t >= bossStartSec) {
      const ramp = Math.min(1, (t - bossStartSec) / 1.5);
      const pulse = 0.55 + 0.45 * Math.sin(twoPi * 2.0 * (t - bossStartSec));
      pad += Math.sin(twoPi * 73.42 * t) * 0.026 * ramp * pulse;
    }

    mix[i] = (mix[i] ?? 0) + pad * env;
  }
}

function renderMixBuffer(
  events: readonly TimelineAudioEvent[],
  durationSec: number,
  sampleRate: number,
): {
  mix: Float32Array;
  schedule: VoiceScheduleResult;
  rawPeakAbs: number;
  rawOverloadRatio: number;
} {
  const safeDur = Math.max(0.1, Number.isFinite(durationSec) ? durationSec : 1);
  const totalSamples = Math.max(1, Math.ceil(safeDur * sampleRate));
  const mix = new Float32Array(totalSamples);
  const schedule = schedulePriorityVoices(events, MAX_CONCURRENT_VOICES);

  let bossStartSec: number | null = null;
  for (let i = 0; i < events.length; i += 1) {
    const ev = events[i];
    if (ev && (ev.kind === 'boss_arrive' || ev.kind === 'boss_break')) {
      if (bossStartSec === null || ev.timeSec < bossStartSec) {
        bossStartSec = Math.max(0, ev.timeSec);
      }
    }
  }

  addCourtyardAmbientLayer(mix, sampleRate, bossStartSec);

  const fadeOutSamples = Math.max(8, Math.floor(0.005 * sampleRate));
  for (let i = 0; i < schedule.scheduled.length; i += 1) {
    const voice = schedule.scheduled[i];
    if (!voice) continue;
    const ev = voice.event;
    const clip = synthesizeAudioCue(
      ev.kind,
      ev.intensity,
      sampleRate,
      ev.variationSeed,
      ev.variant,
    );
    const startSample = Math.max(0, Math.floor(voice.startSec * sampleRate));
    const allowedLen = voice.preempted
      ? Math.min(clip.length, Math.max(1, Math.floor((voice.endSec - voice.startSec) * sampleRate)))
      : clip.length;
    const endSample = Math.min(totalSamples, startSample + allowedLen);
    const gainScale = ev.priority === 3 ? 0.68 : ev.priority === 2 ? 0.56 : 0.42;

    for (let s = startSample; s < endSample; s += 1) {
      const ci = s - startSample;
      let fade = 1;
      if (voice.preempted) {
        const rem = endSample - s;
        if (rem < fadeOutSamples) fade = rem / fadeOutSamples;
      }
      mix[s] = (mix[s] ?? 0) + (clip[ci] ?? 0) * gainScale * fade;
    }
  }

  // Measure true pre-limiter peak & overload ratio BEFORE soft-limiting so DSP overload is falsifiable
  const ceiling = 0.86;
  let rawPeakAbs = 0;
  let rawOverloadCount = 0;
  for (let i = 0; i < totalSamples; i += 1) {
    const raw = mix[i] ?? 0;
    if (Number.isFinite(raw)) {
      const absRaw = Math.abs(raw);
      if (absRaw > rawPeakAbs) rawPeakAbs = absRaw;
      if (absRaw >= 0.985) rawOverloadCount += 1;
      mix[i] = ceiling * Math.tanh(raw / ceiling);
    } else {
      mix[i] = 0;
    }
  }

  return {
    mix,
    schedule,
    rawPeakAbs,
    rawOverloadRatio: rawOverloadCount / Math.max(1, totalSamples),
  };
}

export function analyzeTimelineAudio(
  events: readonly TimelineAudioEvent[],
  durationSec: number,
  sampleRate = DEFAULT_SAMPLE_RATE,
): AudioMixAnalysis {
  const { mix, schedule, rawPeakAbs, rawOverloadRatio } = renderMixBuffer(
    events,
    durationSec,
    sampleRate,
  );
  let peakAbs = 0;
  let clippedCount = 0;
  let sumSq = 0;

  for (let i = 0; i < mix.length; i += 1) {
    const s = mix[i] ?? 0;
    const abs = Math.abs(s);
    if (abs > peakAbs) peakAbs = abs;
    if (abs >= 0.985) clippedCount += 1;
    sumSq += s * s;
  }

  const rms = Math.sqrt(sumSq / Math.max(1, mix.length));
  const rmsDb = rms > 1e-9 ? 20 * Math.log10(rms) : -120;
  // Approximate integrated LUFS (mono K-weighted offset approximation)
  const lufsApprox = rmsDb - 0.691;

  return {
    peakAbs,
    rawPeakAbs,
    clippingRatio: clippedCount / Math.max(1, mix.length),
    rawOverloadRatio,
    rmsDb,
    lufsApprox,
    sampleCount: mix.length,
    totalEvents: schedule.totalEvents,
    renderedEvents: schedule.renderedEvents,
    droppedTotal: schedule.droppedTotal,
    droppedHighPriority: schedule.droppedHighPriority,
    droppedByType: schedule.droppedByType,
  };
}

export function renderTimelineToWavBytes(
  events: readonly TimelineAudioEvent[],
  durationSec: number,
  sampleRate = DEFAULT_SAMPLE_RATE,
): Uint8Array {
  const { mix } = renderMixBuffer(events, durationSec, sampleRate);
  const totalSamples = mix.length;
  const dataLen = totalSamples * 2;
  const out = new Uint8Array(44 + dataLen);
  const view = new DataView(out.buffer, out.byteOffset, out.byteLength);

  const writeAscii = (pos: number, text: string): void => {
    for (let i = 0; i < text.length; i += 1) {
      view.setUint8(pos + i, text.charCodeAt(i));
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataLen, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeAscii(36, 'data');
  view.setUint32(40, dataLen, true);

  for (let i = 0; i < totalSamples; i += 1) {
    const s = Math.max(-0.999, Math.min(0.999, mix[i] ?? 0));
    const int16 = Math.max(-32768, Math.min(32767, Math.round(s * 32767)));
    view.setInt16(44 + i * 2, int16, true);
  }

  return out;
}
