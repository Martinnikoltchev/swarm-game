import {
  DEFAULT_SAMPLE_RATE,
  MAX_CONCURRENT_VOICES,
  getVariationMultipliers,
  synthesizeAudioCue,
} from './audio-synth.js';
import type { AudioCueKind, AudioPriorityTier, TimelineAudioEvent } from './audio-synth.js';

interface LiveVoice {
  src: AudioBufferSourceNode;
  gain: GainNode;
  priority: AudioPriorityTier;
  startedAt: number;
}

/**
 * Muted-safe, priority-tiered WebAudio player caching procedural ceramic buffers ($0, zero external files).
 * - Never marks `unlocked = true` until `AudioContext.state === 'running'`.
 * - Enforces `MAX_CONCURRENT_VOICES = 12` with strict 3-tier preemption matching `audio-synth.ts`.
 * - Includes a warm, tasteful Mediterranean courtyard ambient drone & boss tension bed.
 */
export class CeramicAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private bossOscGain: GainNode | null = null;
  private readonly cache = new Map<string, AudioBuffer>();
  private readonly activeVoices: LiveVoice[] = [];
  private muted = false;
  private masterVolume = 0.75;
  private unlocked = false;
  private unlockInFlight = false;
  private ambientActive = false;
  private bossTension = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public isUnlocked(): boolean {
    return this.unlocked && this.ctx !== null && this.ctx.state === 'running';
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

  private syncMasterGain(): void {
    if (!this.masterGain || !this.ctx) return;
    const target = this.muted ? 0 : this.masterVolume * 0.68;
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
    try {
      this.ambientGain.gain.setTargetAtTime(padTarget, now, 0.25);
      this.bossOscGain.gain.setTargetAtTime(bossTarget, now, 0.35);
    } catch {
      this.ambientGain.gain.value = padTarget;
      this.bossOscGain.gain.value = bossTarget;
    }
  }

  private setupAmbientNodes(ctx: AudioContext, master: GainNode): void {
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
      osc1.start();
      osc2.start();

      const bossOsc = ctx.createOscillator();
      bossOsc.type = 'sine';
      bossOsc.frequency.value = 73.42; // D2 warm kiln furnace hum
      const bossGain = ctx.createGain();
      bossGain.gain.value = 0;
      bossOsc.connect(bossGain);
      bossGain.connect(master);
      bossOsc.start();

      this.ambientGain = padGain;
      this.bossOscGain = bossGain;
      this.syncAmbientGain();
    } catch {
      // Ambient bed is strictly cosmetic; never break SFX playback if unavailable
    }
  }

  public unlock(): void {
    if (this.ctx && this.ctx.state === 'running') {
      this.unlocked = true;
      this.syncMasterGain();
      return;
    }

    const AudioCtor = window.AudioContext;
    if (!AudioCtor) return;

    try {
      if (!this.ctx) {
        this.ctx = new AudioCtor();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : this.masterVolume * 0.68;
        if (typeof this.ctx.createDynamicsCompressor === 'function') {
          const limiter = this.ctx.createDynamicsCompressor();
          limiter.threshold.value = -4;
          limiter.knee.value = 10;
          limiter.ratio.value = 12;
          limiter.attack.value = 0.003;
          limiter.release.value = 0.12;
          this.masterGain.connect(limiter);
          limiter.connect(this.ctx.destination);
        } else {
          this.masterGain.connect(this.ctx.destination);
        }
        this.setupAmbientNodes(this.ctx, this.masterGain);
      }

      if (this.ctx.state === 'running') {
        this.unlocked = true;
        this.syncMasterGain();
        this.syncAmbientGain();
        return;
      }

      if (this.ctx.state === 'suspended' && !this.unlockInFlight) {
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

  private preemptLowerVoice(incomingPriority: AudioPriorityTier): boolean {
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
      const now = this.ctx.currentTime;
      try {
        victim.gain.gain.cancelScheduledValues(now);
        victim.gain.gain.setTargetAtTime(0.0001, now, 0.004);
        victim.src.stop(now + 0.015);
      } catch {
        // Ignore already-stopped nodes
      }
    }
    return true;
  }

  public playEvents(events: readonly TimelineAudioEvent[]): void {
    if (this.muted || !this.ctx || !this.masterGain || events.length === 0) return;
    if (this.ctx.state !== 'running') {
      this.unlocked = false;
      return;
    }

    // Play highest-priority cues first within the tick
    const ordered = [...events].sort((a, b) => b.priority - a.priority);

    for (let i = 0; i < ordered.length; i += 1) {
      const ev = ordered[i];
      if (!ev) continue;
      if (this.activeVoices.length >= MAX_CONCURRENT_VOICES) {
        if (!this.preemptLowerVoice(ev.priority)) {
          continue;
        }
      }

      const buf = this.getBuffer(ev.kind, ev.variant);
      if (!buf) continue;

      const src = this.ctx.createBufferSource();
      const gain = this.ctx.createGain();
      const { pitchMult, gainMult } = getVariationMultipliers(ev.kind, ev.variationSeed);
      const tierGain = ev.priority === 3 ? 0.95 : ev.priority === 2 ? 0.78 : 0.60;
      gain.gain.value = Math.max(0.08, Math.min(1, ev.intensity * gainMult * tierGain));
      src.buffer = buf;
      src.playbackRate.value = pitchMult;
      src.connect(gain);
      gain.connect(this.masterGain);

      const voice: LiveVoice = {
        src,
        gain,
        priority: ev.priority,
        startedAt: this.ctx.currentTime,
      };
      this.activeVoices.push(voice);
      src.onended = () => {
        const idx = this.activeVoices.indexOf(voice);
        if (idx >= 0) this.activeVoices.splice(idx, 1);
      };
      src.start();
    }
  }
}
