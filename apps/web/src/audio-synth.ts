import type { SoundEvent, SoundEventKind } from '@game/sim-core';

export const DEFAULT_SAMPLE_RATE = 22050;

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

    // Fast ceramic attack + crisp exponential decay
    const attack = t < 0.015 ? t / 0.015 : 1;
    const env = attack * Math.exp(-t * 5.2);

    let sample = 0;
    if (shape === 'sine') {
      sample = Math.sin(phase);
    } else if (shape === 'tri') {
      sample = (2 / Math.PI) * Math.asin(Math.sin(phase));
    } else if (shape === 'bell') {
      // Resonant pottery/kiln-bell overtone ratios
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

export function synthesizeSoundEvent(
  kind: SoundEventKind,
  intensity = 0.8,
  sampleRate = DEFAULT_SAMPLE_RATE,
): Float32Array {
  const vol = Math.max(0.08, Math.min(1, intensity));
  let dur = 0.24;
  if (kind === 'chorus_full' || kind === 'heavy_interrupt' || kind === 'hero_shattered') dur = 0.56;
  else if (kind === 'heavy_windup' || kind === 'guardian_shatter' || kind === 'heavy_slam') dur = 0.44;
  else if (kind === 'guardian_reform' || kind === 'strike_full') dur = 0.42;
  else if (kind.startsWith('auto_')) dur = 0.12;
  else if (kind === 'enemy_pop') dur = 0.14;

  const buf = new Float32Array(Math.floor(dur * sampleRate));

  switch (kind) {
    case 'chorus_pip_1':
      addTone(buf, sampleRate, 0, 0.2, 587.33, 592, 0.26 * vol, 'bell');
      break;
    case 'chorus_pip_2':
      addTone(buf, sampleRate, 0, 0.22, 880, 886, 0.28 * vol, 'bell');
      break;
    case 'chorus_full':
      addTone(buf, sampleRate, 0, 0.48, 587.33, 587.33, 0.22 * vol, 'bell');
      addTone(buf, sampleRate, 0.04, 0.48, 739.99, 742, 0.22 * vol, 'bell');
      addTone(buf, sampleRate, 0.08, 0.5, 880, 884, 0.26 * vol, 'bell');
      break;
    case 'strike_partial':
      addTone(buf, sampleRate, 0, 0.16, 220, 95, 0.30 * vol, 'tri');
      addTone(buf, sampleRate, 0, 0.08, 1200, 600, 0.10 * vol, 'noise', 11);
      break;
    case 'strike_full':
      addTone(buf, sampleRate, 0, 0.32, 165, 58, 0.38 * vol, 'sine');
      addTone(buf, sampleRate, 0, 0.38, 440, 659.25, 0.24 * vol, 'bell');
      addTone(buf, sampleRate, 0.02, 0.14, 1800, 700, 0.14 * vol, 'noise', 17);
      break;
    case 'strike_flat':
      addTone(buf, sampleRate, 0, 0.18, 210, 88, 0.30 * vol, 'tri');
      addTone(buf, sampleRate, 0, 0.14, 340, 290, 0.16 * vol, 'sine');
      addTone(buf, sampleRate, 0, 0.07, 1400, 700, 0.09 * vol, 'noise', 23);
      break;
    case 'auto_cleave':
      addTone(buf, sampleRate, 0, 0.1, 310, 150, 0.14 * vol, 'tri');
      break;
    case 'auto_lance':
      addTone(buf, sampleRate, 0, 0.09, 780, 420, 0.12 * vol, 'sine');
      break;
    case 'auto_ram':
      addTone(buf, sampleRate, 0, 0.12, 160, 72, 0.16 * vol, 'sine');
      break;
    case 'auto_volley':
      addTone(buf, sampleRate, 0, 0.08, 920, 620, 0.1 * vol, 'tri');
      break;
    case 'enemy_pop':
      addTone(buf, sampleRate, 0, 0.1, 290, 110, 0.18 * vol, 'tri');
      addTone(buf, sampleRate, 0, 0.06, 1500, 800, 0.09 * vol, 'noise', 31);
      break;
    case 'heavy_windup':
      addTone(buf, sampleRate, 0, 0.42, 110, 148, 0.32 * vol, 'tri');
      addTone(buf, sampleRate, 0.04, 0.36, 220, 196, 0.16 * vol, 'sine');
      break;
    case 'heavy_interrupt':
      addTone(buf, sampleRate, 0, 0.52, 523.25, 1046.5, 0.30 * vol, 'bell');
      addTone(buf, sampleRate, 0.05, 0.46, 783.99, 1174.66, 0.24 * vol, 'bell');
      addTone(buf, sampleRate, 0, 0.16, 130, 52, 0.34 * vol, 'sine');
      break;
    case 'heavy_slam':
      addTone(buf, sampleRate, 0, 0.36, 120, 38, 0.42 * vol, 'sine');
      addTone(buf, sampleRate, 0, 0.18, 900, 220, 0.22 * vol, 'noise', 43);
      break;
    case 'thrower_cast':
      addTone(buf, sampleRate, 0, 0.18, 380, 740, 0.16 * vol, 'sine');
      break;
    case 'ring_impact':
      addTone(buf, sampleRate, 0, 0.18, 180, 62, 0.28 * vol, 'tri');
      addTone(buf, sampleRate, 0, 0.1, 1600, 600, 0.14 * vol, 'noise', 59);
      break;
    case 'guardian_crack':
    case 'hero_crack':
      addTone(buf, sampleRate, 0, 0.12, 1950, 920, 0.24 * vol, 'noise', 71);
      addTone(buf, sampleRate, 0, 0.16, 620, 240, 0.24 * vol, 'bell');
      break;
    case 'guardian_shatter':
    case 'hero_shattered':
      addTone(buf, sampleRate, 0, 0.26, 2200, 480, 0.30 * vol, 'noise', 83);
      addTone(buf, sampleRate, 0.02, 0.34, 960, 410, 0.24 * vol, 'bell');
      addTone(buf, sampleRate, 0.08, 0.34, 680, 260, 0.22 * vol, 'bell');
      if (kind === 'hero_shattered') {
        addTone(buf, sampleRate, 0, 0.5, 196, 98, 0.34 * vol, 'sine');
      }
      break;
    case 'guardian_reform':
      addTone(buf, sampleRate, 0, 0.34, 440, 659.25, 0.24 * vol, 'bell');
      addTone(buf, sampleRate, 0.07, 0.32, 659.25, 880, 0.20 * vol, 'bell');
      break;
    case 'band_switch':
      addTone(buf, sampleRate, 0, 0.12, 440, 440, 0.18 * vol, 'bell');
      addTone(buf, sampleRate, 0.07, 0.15, 587.33, 587.33, 0.18 * vol, 'bell');
      break;
  }

  // Soft clip to guarantee zero harsh digital clipping in busy 4-event peaks.
  for (let i = 0; i < buf.length; i += 1) {
    buf[i] = Math.tanh(buf[i] ?? 0);
  }
  return buf;
}

export interface TimelineAudioEvent {
  timeSec: number;
  event: SoundEvent;
}

/**
 * Pure PCM WAV (16-bit mono) encoder usable in browser or Node offline audio probes.
 */
export function renderTimelineToWavBytes(
  timeline: readonly TimelineAudioEvent[],
  durationSec: number,
  sampleRate = DEFAULT_SAMPLE_RATE,
): Uint8Array {
  const totalSamples = Math.max(1, Math.ceil(durationSec * sampleRate));
  const mix = new Float32Array(totalSamples);
  const cache = new Map<string, Float32Array>();

  for (const item of timeline) {
    const key = `${item.event.kind}:${Math.round(item.event.intensity * 10)}`;
    let clip = cache.get(key);
    if (!clip) {
      clip = synthesizeSoundEvent(item.event.kind, item.event.intensity, sampleRate);
      cache.set(key, clip);
    }
    const offset = Math.max(0, Math.floor(item.timeSec * sampleRate));
    for (let i = 0; i < clip.length && offset + i < totalSamples; i += 1) {
      mix[offset + i] = (mix[offset + i] ?? 0) + (clip[i] ?? 0) * 0.72;
    }
  }

  const dataLen = totalSamples * 2;
  const out = new Uint8Array(44 + dataLen);
  const view = new DataView(out.buffer);
  const writeAscii = (pos: number, text: string): void => {
    for (let i = 0; i < text.length; i += 1) {
      view.setUint8(pos + i, text.charCodeAt(i));
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataLen, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk
  view.setUint16(20, 1, true); // Linear PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeAscii(36, 'data');
  view.setUint32(40, dataLen, true);

  for (let i = 0; i < totalSamples; i += 1) {
    const s = Math.tanh((mix[i] ?? 0) * 1.1);
    const int16 = Math.max(-32768, Math.min(32767, Math.round(s * 32767)));
    view.setInt16(44 + i * 2, int16, true);
  }
  return out;
}
