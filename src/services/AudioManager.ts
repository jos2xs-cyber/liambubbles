/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { EXCLAMATION_WORDS, EPIC_EXCLAMATION_WORDS } from '../game';

enum HapticType {
  SELECTION = 'selection',
  HEAVY = 'heavy',
}

class AudioManager {
  private muted = false;

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain) this.masterGain.gain.value = muted ? 0 : 0.4;
    if (muted) this.stopVoice();
  }

  private effects: GainNode | null = null;
  private speaker: AudioBufferSourceNode | null = null;
  private voices = new Map<string, Promise<AudioBuffer | null>>();
  private request = 0;
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private buffers: Map<string, AudioBuffer> = new Map();
  private loadPromise: Promise<void> | null = null;

  // Major Scale: C, D, E, F, G, A, B, C
  private readonly scaleIndices = [0, 2, 4, 5, 7, 9, 11, 12];
  private readonly baseFreq = 261.63; // C4

  constructor() {
    // Context is initialized on first user interaction
  }

  private init(): boolean {
    if (this.ctx) return true;

    const AudioContextClass = (window.AudioContext || (window as any).webkitAudioContext);
    // Some embedded browsers disable Web Audio. A silent board still needs to work.
    if (!AudioContextClass) return false;
    try {
      this.ctx = new AudioContextClass();
    } catch {
      return false;
    }
    this.compressor = this.ctx.createDynamicsCompressor();
    this.masterGain = this.ctx.createGain();

    this.masterGain.connect(this.ctx.destination);
    this.effects = this.ctx.createGain();
    this.compressor.connect(this.effects);
    this.effects.connect(this.masterGain);

    this.masterGain.gain.value = this.muted ? 0 : 0.4;

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.ctx?.state !== 'running') {
        void this.resume();
      }
    });
    return true;
  }

  private async loadBuffers() {
    if (!this.ctx) return;

    const sfx = ['pop', 'connect', 'power_up', 'epic_pop', 'legendary_pop', 'refill', 'clapping'];
    for (const word of [...EXCLAMATION_WORDS, ...EPIC_EXCLAMATION_WORDS]) {
      this.loadVoice(word);
    }

    await Promise.allSettled([
      ...sfx.map(async (name) => {
        try {
          const res = await fetch(`/sounds/${name}.wav`);
          if (!res.ok) return;
          this.buffers.set(name, await this.ctx!.decodeAudioData(await res.arrayBuffer()));
        } catch { /* fall back to procedural */ }
      }),
      ...['fart1', 'fart2'].map(async (name) => {
        try {
          const res = await fetch(`/sounds/${name}.mp3`);
          if (!res.ok) return;
          this.buffers.set(name, await this.ctx!.decodeAudioData(await res.arrayBuffer()));
        } catch { /* fall back to procedural */ }
      }),
    ]);
  }

  public async resume() {
    if (!this.init()) return;
    if (this.ctx && this.ctx.state !== 'running') {
      await this.ctx.resume().catch(() => {});
    }
    if (!this.loadPromise) {
      this.loadPromise = this.loadBuffers();
    }
    await this.loadPromise;
  }

  private playBuffer(name: string, volume = 1.0): boolean {
    const buf = this.buffers.get(name);
    if (!buf || !this.ctx) return false;
    const src = this.ctx.createBufferSource();
    const gain = this.ctx.createGain();
    src.buffer = buf;
    gain.gain.value = volume;
    src.connect(gain);
    gain.connect(this.compressor!);
    src.start();
    return true;
  }

  /**
   * Calculates the frequency based on chain length
   */
  public getFrequency(index: number): number {
    const scaleLen = this.scaleIndices.length;
    const octave = Math.floor(index / scaleLen);
    const noteInScale = index % scaleLen;
    const semitones = this.scaleIndices[noteInScale] + (octave * 12);
    return this.baseFreq * Math.pow(2, semitones / 12);
  }

  /**
   * Plays a "Connect" chime
   */
  public playConnect(index: number) {
    if (!this.init()) return;
    if (this.playBuffer('connect', 0.7)) {
      this.triggerHaptic(HapticType.SELECTION);
      return;
    }
    const freq = this.getFrequency(index);
    this.playTone(freq, 0.1, 'sine', 0.1);
    this.triggerHaptic(HapticType.SELECTION);
  }

  /**
   * Plays a "Pop" sound
   */
  public playPop(index: number) {
    if (!this.init()) return;
    if (this.playBuffer('pop', 0.8)) {
      if (index === 0) this.triggerHaptic(HapticType.HEAVY);
      return;
    }
    const freq = this.getFrequency(index);

    const now = this.ctx!.currentTime;
    const osc = this.ctx!.createOscillator();
    const gain = this.ctx!.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 1.5, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.1, now + 0.05);

    gain.gain.setValueAtTime(0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    osc.connect(gain);
    gain.connect(this.compressor!);

    osc.start(now);
    osc.stop(now + 0.1);

    if (index === 0) this.triggerHaptic(HapticType.HEAVY);
  }

  /**
   * Plays a "Power Up" chime for long chains (during drag)
   */
  public playPowerUp() {
    if (!this.init()) return;
    if (this.playBuffer('power_up', 0.9)) return;
    const now = this.ctx!.currentTime;
    const freqs = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6
    freqs.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + (i * 0.02));

      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(0.05, now + 0.05 + (i * 0.02));
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);

      osc.connect(gain);
      gain.connect(this.compressor!);

      osc.start(now);
      osc.stop(now + 0.5);
    });
  }

  /**
   * Plays an "Epic Pop" sound for 5–7 bubble chains
   */
  public playEpicPop() {
    if (!this.init()) return;
    if (this.playBuffer('epic_pop', 1.0)) return;
    const now = this.ctx!.currentTime;
    const freqs = [523.25, 587.33, 659.25, 783.99, 1046.50];
    freqs.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + (i * 0.04));

      gain.gain.setValueAtTime(0, now + (i * 0.04));
      gain.gain.linearRampToValueAtTime(0.08, now + 0.05 + (i * 0.04));
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6 + (i * 0.04));

      osc.connect(gain);
      gain.connect(this.compressor!);

      osc.start(now + (i * 0.04));
      osc.stop(now + 0.7 + (i * 0.04));
    });
  }

  private loadVoice(word: string) {
    const key = word.toLowerCase().replace(/!/g, '').trim().replace(/\s+/g, '_');
    const cached = this.voices.get(key);
    if (cached) return cached;
    const clip = fetch(`/sounds/announcer/${key}.mp3`)
      .then(response => {
        if (!response.ok) throw new Error('Voice unavailable');
        return response.arrayBuffer();
      })
      .then(data => this.ctx!.decodeAudioData(data))
      .catch(() => {
        // Retry on the next match if the initial preload was interrupted.
        this.voices.delete(key);
        return null;
      });
    this.voices.set(key, clip);
    return clip;
  }

  public stopVoice() {
    this.request++;
    this.speaker?.stop();
    this.speaker = null;
    if (this.effects && this.ctx) {
      const now = this.ctx.currentTime;
      this.effects.gain.cancelScheduledValues(now);
      this.effects.gain.setTargetAtTime(1, now, 0.08);
    }
  }

  public async speakExclamation(word: string) {
    if (this.muted) return;
    if (!this.init()) return;
    const request = ++this.request;
    const clip = await this.loadVoice(word);
    if (request !== this.request || this.muted || !clip || !this.ctx) return;
    this.speaker?.stop();
    const src = this.ctx.createBufferSource();
    src.buffer = clip;
    const voice = this.ctx.createGain();
    voice.gain.value = 1.55;
    src.connect(voice);
    voice.connect(this.masterGain!);

    // Leave the first pop audible, then ease the effects down under the call.
    const now = this.ctx.currentTime;
    const gain = this.effects!.gain;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(0.26, now, 0.045);
    gain.setTargetAtTime(1, now + clip.duration, 0.1);
    this.speaker = src;
    src.onended = () => { if (this.speaker === src) this.speaker = null; };
    src.start(now + 0.09);
  }

  /**
   * Plays a "Legendary Pop" fanfare for 7+ bubble chains
   */
  public playLegendaryPop() {
    if (!this.init()) return;
    if (this.playBuffer('legendary_pop', 1.0)) return;
    const now = this.ctx!.currentTime;

    // Bass hit
    const bassOsc = this.ctx!.createOscillator();
    const bassGain = this.ctx!.createGain();
    bassOsc.type = 'sine';
    bassOsc.frequency.setValueAtTime(65.41, now);
    bassOsc.frequency.exponentialRampToValueAtTime(32.7, now + 0.3);
    bassGain.gain.setValueAtTime(0.3, now);
    bassGain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    bassOsc.connect(bassGain);
    bassGain.connect(this.compressor!);
    bassOsc.start(now);
    bassOsc.stop(now + 0.5);

    // Fanfare chord (staggered)
    const fanfareFreqs = [523.25, 659.25, 783.99, 1046.50, 1318.51];
    fanfareFreqs.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = i < 2 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq, now + (i * 0.03));
      gain.gain.setValueAtTime(0, now + (i * 0.03));
      gain.gain.linearRampToValueAtTime(0.06, now + 0.05 + (i * 0.03));
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
      osc.connect(gain);
      gain.connect(this.compressor!);
      osc.start(now + (i * 0.03));
      osc.stop(now + 0.9);
    });

    // Sweeping whoosh
    const sweepOsc = this.ctx!.createOscillator();
    const sweepGain = this.ctx!.createGain();
    sweepOsc.type = 'sine';
    sweepOsc.frequency.setValueAtTime(200, now);
    sweepOsc.frequency.exponentialRampToValueAtTime(2000, now + 0.4);
    sweepGain.gain.setValueAtTime(0.05, now);
    sweepGain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    sweepOsc.connect(sweepGain);
    sweepGain.connect(this.compressor!);
    sweepOsc.start(now);
    sweepOsc.stop(now + 0.5);
  }

  /**
   * Plays the secret fart sound for the long-press Easter egg
   */
  public playFart() {
    if (!this.init()) return;
    const key = this.buffers.has('fart1') || this.buffers.has('fart2')
      ? (Math.random() < 0.5 ? 'fart1' : 'fart2')
      : 'fart_missing';
    if (this.playBuffer(key, 2.5)) return;

    // Procedural fallback
    const now = this.ctx!.currentTime;
    const sr = this.ctx!.sampleRate;
    const N = Math.floor(sr * 0.75);
    const buf = this.ctx!.createBuffer(1, N, sr);
    const data = buf.getChannelData(0);
    let phase = 0;
    for (let i = 0; i < N; i++) {
      const t = i / sr;
      const freq = 110 * Math.exp(-t / 0.18) + 40;
      phase += (2 * Math.PI * freq) / sr;
      const env = Math.exp(-t / 0.22) * Math.min(t / 0.008, 1.0);
      data[i] = (Math.sin(phase) * 0.6 + (Math.random() * 2 - 1) * 0.35) * env;
    }
    const src = this.ctx!.createBufferSource();
    const gain = this.ctx!.createGain();
    src.buffer = buf;
    gain.gain.value = 2.0;
    src.connect(gain);
    gain.connect(this.compressor!);
    src.start(now);
  }

  /**
   * Plays a soft cascade of bloop tones as new bubbles rain down
   */
  public playBubbleRain(count: number) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 587.33, 659.25, 783.99, 880.00];
    const num = Math.min(count, 5);
    for (let i = 0; i < num; i++) {
      const t = now + i * 0.09;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(notes[i] * 1.4, t);
      osc.frequency.exponentialRampToValueAtTime(notes[i], t + 0.05);
      gain.gain.setValueAtTime(0.07, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(gain);
      gain.connect(this.compressor!);
      osc.start(t);
      osc.stop(t + 0.15);
    }
  }

  /**
   * Plays crowd clapping for 7+ chains
   */
  public playClapping() {
    if (!this.init()) return;
    if (this.playBuffer('clapping', 1.0)) return;

    // Procedural fallback: 7 sharp noise bursts
    const now = this.ctx!.currentTime;
    for (let i = 0; i < 7; i++) {
      const t = now + i * 0.18;
      const buf = this.ctx!.createBuffer(1, Math.floor(this.ctx!.sampleRate * 0.065), this.ctx!.sampleRate);
      const data = buf.getChannelData(0);
      for (let j = 0; j < data.length; j++) {
        data[j] = (Math.random() * 2 - 1) * Math.exp(-j / (data.length * 0.25));
      }
      const src = this.ctx!.createBufferSource();
      const gain = this.ctx!.createGain();
      src.buffer = buf;
      gain.gain.setValueAtTime(0.5, t);
      src.connect(gain);
      gain.connect(this.compressor!);
      src.start(t);
    }
  }

  /**
   * Plays a "Refill" slide
   */
  public playRefill() {
    if (!this.init()) return;
    if (this.playBuffer('refill', 0.7)) return;
    const now = this.ctx!.currentTime;
    const osc = this.ctx!.createOscillator();
    const gain = this.ctx!.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(100, now);
    osc.frequency.exponentialRampToValueAtTime(200, now + 0.15);

    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

    osc.connect(gain);
    gain.connect(this.compressor!);

    osc.start(now);
    osc.stop(now + 0.2);
  }

  private playTone(freq: number, duration: number, type: OscillatorType, volume: number) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.compressor!);

    osc.start(now);
    osc.stop(now + duration);
  }

  private triggerHaptic(type: HapticType) {
    if (!('vibrate' in navigator)) return;

    if (type === HapticType.SELECTION) {
      navigator.vibrate(10);
    } else if (type === HapticType.HEAVY) {
      navigator.vibrate([20, 10, 20]);
    }
  }
}

export const audioManager = new AudioManager();
export default audioManager;
