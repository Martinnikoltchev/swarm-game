import {
  DEFAULT_SAMPLE_RATE,
  MAX_CONCURRENT_VOICES,
  getCueDurationSec,
  getVariationMultipliers,
  synthesizeAudioCue,
} from './audio-synth.js';
import type { AudioCueKind, AudioPriorityTier, TimelineAudioEvent } from './audio-synth.js';

interface LiveVoice {
  src: AudioBufferSourceNode;
  gain: GainNode;
  priority: AudioPriorityTier;
  startedAt: number;
  endAt: number;
}

export interface OfflineAudioMixResult {
  sampleRate: number;
  sampleCount: number;
  peakAbs: number;
  clippingRatio: number;
  rmsDb: number;
  nonFiniteCount: number;
  renderedEvents: number;
  droppedTotal: number;
  droppedHighPriority: number;
  usedCompressor: boolean;
}

function isOfflineAudioContext(ctx: BaseAudioContext): boolean {
  return typeof OfflineAudioContext !== 'undefined' && ctx instanceof OfflineAudioContext;
}

function isRealtimeAudioContext(ctx: BaseAudioContext): ctx is AudioContext {
  return typeof AudioContext !== 'undefined' && ctx instanceof AudioContext;
}

/**
 * Muted-safe, priority-tiered WebAudio player caching procedural ceramic buffers ($0, zero external files).
 * - Never marks `unlocked = true` until `AudioContext.state === 'running'` (or attached to an OfflineAudioContext).
 * - Enforces `MAX_CONCURRENT_VOICES = 12` with strict 3-tier preemption matching `audio-synth.ts`.
 * - Includes a warm, tasteful Mediterranean courtyard ambient drone & boss tension bed.
 */
export class CeramicAudioEngine {
  private ctx: BaseAudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private bossOscGain: GainNode | null = null;
  private usedCompressor = false;
  private readonly cache = new Map<string, AudioBuffer>();
  private readonly activeVoices: LiveVoice[] = [];
  private muted = false;
  private masterVolume = 0.75;
  private unlocked = false;
  private unlockInFlight = false;
  private ambientActive = false;
  private bossTension = false;

  public constructor(externalCtx?: BaseAudioContext) {
    if (externalCtx) {
      this.attachContext(externalCtx);
      if (isOfflineAudioContext(externalCtx) || externalCtx.state === 'running') {
        this.unlocked = true;
      }
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public isUnlocked(): boolean {
    if (!this.unlocked || !this.ctx) return false;
    return isOfflineAudioContext(this.ctx) || this.ctx.state === 'running';
  }

  public hasCompressor(): boolean {
    return this.usedCompressor;
  }

  public getMasterVolume(): number {
    return this.masterVolume;
  }

  public setMuted(next: boolean): void {
    this.muted = next;
    this.syncMasterGain();
  }

  public setMasterVolume(volume01: number): void {
    const clamped = Number.isFinite(volume01) ? Math.max(0, Math.min(1, volume01)) : 0.75;
    this.masterVolume = clamped;
    this.syncMasterGain();
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public setAmbientState(active: boolean, bossActive: boolean): void {
    this.ambientActive = active;
    this.bossTension = bossActive;
    this.syncAmbientGain();
  }

  private attachContext(ctx: BaseAudioContext): void {
    this.ctx = ctx;
    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : this.masterVolume * 0.68;
    if (typeof ctx.createDynamicsCompressor === 'function') {
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -4;
      limiter.knee.value = 10;
      limiter.ratio.value = 12;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.12;
      this.masterGain.connect(limiter);
      limiter.connect(ctx.destination);
      this.usedCompressor = true;
    } else {
      this.masterGain.connect(ctx.destination);
      this.usedCompressor = false;
    }
    this.setupAmbientNodes(ctx, this.masterGain);
  }

  private syncMasterGain(): void {
    if (!this.masterGain || !this.ctx) return;
    const target = this.muted ? 0 : this.masterVolume * 0.68;
    if (isOfflineAudioContext(this.ctx)) {
      this.masterGain.gain.setValueAtTime(target, 0);
      return;
    }
    try {
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.02);
    } catch {
      this.masterGain.gain.value = target;
    }
  }

  private syncAmbientGain(): void {
    if (!this.ctx || !this.ambientGain || !this.bossOscGain) return;
    const now = this.ctx.currentTime;
    const padTarget = this.ambientActive ? 0.032 : 0.0;
    const bossTarget = this.ambientActive && this.bossTension ? 0.024 : 0.0;
    if (isOfflineAudioContext(this.ctx)) {
      this.ambientGain.gain.setValueAtTime(padTarget, 0);
      this.bossOscGain.gain.setValueAtTime(bossTarget, 0);
      return;
    }
    try {
      this.ambientGain.gain.setTargetAtTime(padTarget, now, 0.25);
      this.bossOscGain.gain.setTargetAtTime(bossTarget, now, 0.35);
    } catch {
      this.ambientGain.gain.value = padTarget;
      this.bossOscGain.gain.value = bossTarget;
    }
  }

  private setupAmbientNodes(ctx: BaseAudioContext, master: GainNode): void {
    try {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 620;

      const padGain = ctx.createGain();
      padGain.gain.value = 0;
      filter.connect(padGain);
      padGain.connect(master);

      const osc1 = ctx.createOscillator();
      osc1.type = 'sine';
      osc1.frequency.value = 146.83; // D3

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = 220.0; // A3
      const osc2Gain = ctx.createGain();
      osc2Gain.gain.value = 0.42;

      osc1.connect(filter);
      osc2.connect(osc2Gain);
      osc2Gain.connect(filter);
      osc1.start(0);
      osc2.start(0);

      const bossOsc = ctx.createOscillator();
      bossOsc.type = 'sine';
      bossOsc.frequency.value = 73.42; // D2 warm kiln furnace hum
      const bossGain = ctx.createGain();
      bossGain.gain.value = 0;
      bossOsc.connect(bossGain);
      bossGain.connect(master);
      bossOsc.start(0);

      this.ambientGain = padGain;
      this.bossOscGain = bossGain;
      this.syncAmbientGain();
    } catch {
      // Ambient bed is strictly cosmetic; never break SFX playback if unavailable
    }
  }

  public unlock(): void {
    if (this.ctx && (isOfflineAudioContext(this.ctx) || this.ctx.state === 'running')) {
      this.unlocked = true;
      this.syncMasterGain();
      return;
    }

    const AudioCtor = window.AudioContext;
    if (!AudioCtor) return;

    try {
      if (!this.ctx) {
        this.attachContext(new AudioCtor());
      }

      if (!this.ctx) return;
      if (isOfflineAudioContext(this.ctx) || this.ctx.state === 'running') {
        this.unlocked = true;
        this.syncMasterGain();
        this.syncAmbientGain();
        return;
      }

      if (isRealtimeAudioContext(this.ctx) && this.ctx.state === 'suspended' && !this.unlockInFlight) {
        this.unlockInFlight = true;
        void this.ctx
          .resume()
          .then(() => {
            this.unlockInFlight = false;
            if (this.ctx && this.ctx.state === 'running') {
              this.unlocked = true;
              this.syncMasterGain();
              this.syncAmbientGain();
            } else {
              this.unlocked = false;
            }
          })
          .catch(() => {
            this.unlockInFlight = false;
            this.unlocked = false;
          });
      }
    } catch {
      this.unlockInFlight = false;
      this.unlocked = false;
    }
  }

  private getBuffer(kind: AudioCueKind, variant?: string): AudioBuffer | null {
    if (!this.ctx) return null;
    const key = variant ? `${kind}:${variant}` : kind;
    const existing = this.cache.get(key);
    if (existing) return existing;
    const pcm = synthesizeAudioCue(kind, 0.9, DEFAULT_SAMPLE_RATE, 0, variant);
    const buffer = this.ctx.createBuffer(1, pcm.length, DEFAULT_SAMPLE_RATE);
    buffer.getChannelData(0).set(pcm);
    this.cache.set(key, buffer);
    return buffer;
  }

  private preemptLowerVoice(incomingPriority: AudioPriorityTier, atTime: number): boolean {
    let victimIdx = -1;
    for (let i = 0; i < this.activeVoices.length; i += 1) {
      const cand = this.activeVoices[i];
      if (!cand || cand.priority >= incomingPriority) continue;
      if (victimIdx === -1) {
        victimIdx = i;
      } else {
        const prev = this.activeVoices[victimIdx];
        if (
          prev &&
          (cand.priority < prev.priority ||
            (cand.priority === prev.priority && cand.startedAt < prev.startedAt))
        ) {
          victimIdx = i;
        }
      }
    }
    if (victimIdx < 0) return false;
    const victim = this.activeVoices[victimIdx];
    this.activeVoices.splice(victimIdx, 1);
    if (victim && this.ctx) {
      const stopBase = Math.max(victim.startedAt + 0.004, atTime);
      try {
        victim.gain.gain.cancelScheduledValues(stopBase);
        victim.gain.gain.setTargetAtTime(0.0001, stopBase, 0.004);
        victim.src.stop(stopBase + 0.015);
      } catch {
        // Ignore already-stopped nodes
      }
    }
    return true;
  }

  public playEvents(
    events: readonly TimelineAudioEvent[],
    useEventTimestamps = false,
  ): { renderedEvents: number; droppedTotal: number; droppedHighPriority: number } {
    if (this.muted || !this.ctx || !this.masterGain || events.length === 0) {
      return { renderedEvents: 0, droppedTotal: 0, droppedHighPriority: 0 };
    }
    const offline = isOfflineAudioContext(this.ctx);
    if (!offline && this.ctx.state !== 'running') {
      this.unlocked = false;
      return { renderedEvents: 0, droppedTotal: 0, droppedHighPriority: 0 };
    }

    const ordered = [...events].sort((a, b) => {
      if (useEventTimestamps && a.timeSec !== b.timeSec) {
        return a.timeSec - b.timeSec;
      }
      return b.priority - a.priority;
    });

    let renderedEvents = 0;
    let droppedTotal = 0;
    let droppedHighPriority = 0;

    for (let i = 0; i < ordered.length; i += 1) {
      const ev = ordered[i];
      if (!ev) continue;
      const startAt = useEventTimestamps
        ? Math.max(0, Number.isFinite(ev.timeSec) ? ev.timeSec : 0)
        : this.ctx.currentTime;

      // Expire completed voices deterministically against the scheduling clock
      for (let j = this.activeVoices.length - 1; j >= 0; j -= 1) {
        const v = this.activeVoices[j];
        if (v && v.endAt <= startAt) {
          this.activeVoices.splice(j, 1);
        }
      }

      if (this.activeVoices.length >= MAX_CONCURRENT_VOICES) {
        if (!this.preemptLowerVoice(ev.priority, startAt)) {
          droppedTotal += 1;
          if (ev.priority === 3) droppedHighPriority += 1;
          continue;
        }
      }

      const buf = this.getBuffer(ev.kind, ev.variant);
      if (!buf) continue;

      const src = this.ctx.createBufferSource();
      const gain = this.ctx.createGain();
      const { pitchMult, gainMult } = getVariationMultipliers(ev.kind, ev.variationSeed);
      const tierGain = ev.priority === 3 ? 0.95 : ev.priority === 2 ? 0.78 : 0.60;
      const cueGain = Math.max(0.08, Math.min(1, ev.intensity * gainMult * tierGain));
      if (useEventTimestamps) {
        gain.gain.setValueAtTime(cueGain, startAt);
      } else {
        gain.gain.value = cueGain;
      }
      src.buffer = buf;
      src.playbackRate.value = pitchMult;
      src.connect(gain);
      gain.connect(this.masterGain);

      const durSec = getCueDurationSec(ev.kind, ev.variant) / Math.max(0.5, pitchMult);
      const voice: LiveVoice = {
        src,
        gain,
        priority: ev.priority,
        startedAt: startAt,
        endAt: startAt + durSec,
      };
      this.activeVoices.push(voice);
      if (!offline) {
        src.onended = () => {
          const idx = this.activeVoices.indexOf(voice);
          if (idx >= 0) this.activeVoices.splice(idx, 1);
        };
      }
      src.start(startAt);
      renderedEvents += 1;
    }

    return { renderedEvents, droppedTotal, droppedHighPriority };
  }
}

/**
 * Renders an event timeline through the REAL browser WebAudio CeramicAudioEngine
 * (including DynamicsCompressorNode, ambient drone oscillators, and live voice allocation)
 * using OfflineAudioContext for truthful headless DSP verification.
 */
export async function renderOfflineTestMix(
  events: readonly TimelineAudioEvent[],
  durationSec: number,
  sampleRate = DEFAULT_SAMPLE_RATE,
): Promise<OfflineAudioMixResult> {
  if (typeof OfflineAudioContext === 'undefined') {
    throw new Error('OfflineAudioContext is unavailable in this browser runtime');
  }
  const safeDur = Math.max(0.25, Number.isFinite(durationSec) ? durationSec : 2.0);
  const safeRate = Math.max(8000, Math.floor(Number.isFinite(sampleRate) ? sampleRate : DEFAULT_SAMPLE_RATE));
  const totalSamples = Math.max(1, Math.ceil(safeDur * safeRate));

  const offlineCtx = new OfflineAudioContext(1, totalSamples, safeRate);
  const engine = new CeramicAudioEngine(offlineCtx);
  const hasBoss = events.some((ev) => ev.kind === 'boss_arrive' || ev.kind === 'boss_break');
  engine.setMuted(false);
  engine.setMasterVolume(0.75);
  engine.setAmbientState(true, hasBoss);

  const stats = engine.playEvents(events, true);
  const audioBuffer = await offlineCtx.startRendering();
  const samples = audioBuffer.getChannelData(0);

  let peakAbs = 0;
  let clippedCount = 0;
  let nonFiniteCount = 0;
  let sumSq = 0;

  for (let i = 0; i < samples.length; i += 1) {
    const s = samples[i] ?? 0;
    if (!Number.isFinite(s)) {
      nonFiniteCount += 1;
      continue;
    }
    const abs = Math.abs(s);
    if (abs > peakAbs) peakAbs = abs;
    if (abs >= 0.985) clippedCount += 1;
    sumSq += s * s;
  }

  const rms = Math.sqrt(sumSq / Math.max(1, samples.length));
  const rmsDb = rms > 1e-9 ? 20 * Math.log10(rms) : -120;

  return {
    sampleRate: audioBuffer.sampleRate,
    sampleCount: samples.length,
    peakAbs,
    clippingRatio: clippedCount / Math.max(1, samples.length),
    rmsDb,
    nonFiniteCount,
    renderedEvents: stats.renderedEvents,
    droppedTotal: stats.droppedTotal,
    droppedHighPriority: stats.droppedHighPriority,
    usedCompressor: engine.hasCompressor(),
  };
}
