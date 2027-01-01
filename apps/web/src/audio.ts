import type { SoundEvent, SoundEventKind } from '@game/sim-core';
import { DEFAULT_SAMPLE_RATE, synthesizeSoundEvent } from './audio-synth.js';

/**
 * Muted-safe WebAudio player caching procedural ceramic buffers (zero external files, $0).
 */
export class CeramicAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private readonly cache = new Map<SoundEventKind, AudioBuffer>();
  private muted = false;
  private unlocked = false;
  private activeVoices = 0;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(next: boolean): void {
    this.muted = next;
    if (this.masterGain) {
      this.masterGain.gain.value = next ? 0 : 0.62;
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public unlock(): void {
    if (this.unlocked) return;
    const AudioCtor = window.AudioContext;
    if (!AudioCtor) return;
    try {
      this.ctx = new AudioCtor();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.62;
      this.masterGain.connect(this.ctx.destination);
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      this.unlocked = true;
    } catch {
      this.ctx = null;
    }
  }

  private getBuffer(kind: SoundEventKind): AudioBuffer | null {
    if (!this.ctx) return null;
    const existing = this.cache.get(kind);
    if (existing) return existing;
    const pcm = synthesizeSoundEvent(kind, 0.9, DEFAULT_SAMPLE_RATE);
    const buffer = this.ctx.createBuffer(1, pcm.length, DEFAULT_SAMPLE_RATE);
    buffer.copyToChannel(pcm, 0);
    this.cache.set(kind, buffer);
    return buffer;
  }

  public playEvents(events: readonly SoundEvent[]): void {
    if (this.muted || !this.ctx || !this.masterGain || events.length === 0) return;
    if (this.ctx.state === 'suspended') return;
    for (const ev of events) {
      if (this.activeVoices >= 12) break;
      const buf = this.getBuffer(ev.kind);
      if (!buf) continue;
      const src = this.ctx.createBufferSource();
      const gain = this.ctx.createGain();
      gain.gain.value = Math.max(0.12, Math.min(1, ev.intensity));
      src.buffer = buf;
      src.connect(gain);
      gain.connect(this.masterGain);
      this.activeVoices += 1;
      src.onended = () => {
        this.activeVoices = Math.max(0, this.activeVoices - 1);
      };
      src.start();
    }
  }
}
