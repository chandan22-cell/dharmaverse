import type { AstraId, RealmId } from './types';

function createReverbImpulse(ctx: AudioContext, duration = 1.65, decay = 2.8): AudioBuffer {
  const rate = ctx.sampleRate;
  const len = Math.floor(rate * duration);
  const buf = ctx.createBuffer(2, len, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      const env = Math.pow(1 - i / len, decay);
      data[i] = (Math.random() * 2 - 1) * env * 0.65;
    }
  }
  return buf;
}

function createNoiseBuffer(ctx: AudioContext, duration = 0.8): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * duration);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buf;
}

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private wetBus: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private reverb: ConvolverNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private droneOsc: OscillatorNode | null = null;
  private droneFifth: OscillatorNode | null = null;
  private droneGain: GainNode | null = null;
  private muted = false;
  private chariotOsc: OscillatorNode | null = null;
  private chariotGain: GainNode | null = null;
  private chariotPanner: StereoPannerNode | null = null;

  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.noiseBuf = createNoiseBuffer(this.ctx, 1.0);

    // Master bus: compressor prevents clipping when multiple astras/impacts overlap
    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -14;
    this.compressor.knee.value = 18;
    this.compressor.ratio.value = 4;
    this.compressor.attack.value = 0.005;
    this.compressor.release.value = 0.16;

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.42;

    // Shared procedural temple hall reverb send
    this.reverb = this.ctx.createConvolver();
    this.reverb.buffer = createReverbImpulse(this.ctx, 1.65, 2.8);
    this.wetBus = this.ctx.createGain();
    this.wetBus.gain.value = 0.24;

    this.masterGain.connect(this.compressor);
    this.wetBus.connect(this.reverb);
    this.reverb.connect(this.compressor);
    this.compressor.connect(this.ctx.destination);

    // Richer tanpura-inspired warm drone (root + fifth + gentle filter)
    this.droneOsc = this.ctx.createOscillator();
    this.droneFifth = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    this.droneGain = this.ctx.createGain();

    this.droneOsc.type = 'sawtooth';
    this.droneOsc.frequency.value = 110;
    this.droneFifth.type = 'triangle';
    this.droneFifth.frequency.value = 165;

    filter.type = 'lowpass';
    filter.frequency.value = 240;
    filter.Q.value = 1.4;
    this.droneGain.gain.value = 0.05;

    this.droneOsc.connect(filter);
    this.droneFifth.connect(filter);
    filter.connect(this.droneGain);
    this.droneGain.connect(this.masterGain);
    this.droneGain.connect(this.wetBus);

    this.droneOsc.start();
    this.droneFifth.start();

    // Chariot mechanical motion loop oscillator and panner setup
    if (typeof this.ctx.createStereoPanner === 'function') {
      this.chariotPanner = this.ctx.createStereoPanner();
      this.chariotPanner.pan.value = 0.0;
    }
    this.chariotOsc = this.ctx.createOscillator();
    this.chariotOsc.type = 'triangle';
    this.chariotOsc.frequency.value = 45;
    const chariotFilter = this.ctx.createBiquadFilter();
    chariotFilter.type = 'lowpass';
    chariotFilter.frequency.value = 120;
    this.chariotGain = this.ctx.createGain();
    this.chariotGain.gain.value = 0.0;

    this.chariotOsc.connect(chariotFilter);
    chariotFilter.connect(this.chariotGain);
    if (this.chariotPanner && this.masterGain) {
      this.chariotGain.connect(this.chariotPanner);
      this.chariotPanner.connect(this.masterGain);
    } else if (this.masterGain) {
      this.chariotGain.connect(this.masterGain);
    }
    this.chariotOsc.start();
  }

  private route(node: AudioNode, sendAmount = 0.25, pan = 0.0): void {
    if (!this.masterGain || !this.wetBus) return;
    let targetNode: AudioNode = node;
    if (this.ctx && typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      node.connect(panner);
      targetNode = panner;
    }
    targetNode.connect(this.masterGain);
    if (sendAmount > 0 && this.ctx) {
      const send = this.ctx.createGain();
      send.gain.value = sendAmount;
      targetNode.connect(send);
      send.connect(this.wetBus);
    }
  }

  private playNoiseBurst(
    now: number,
    duration: number,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    gainPeak: number,
    sendAmount = 0.2,
  ): void {
    if (!this.ctx || !this.noiseBuf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freqStart, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + Math.min(0.02, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    this.route(gain, sendAmount);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  setRealm(realm: RealmId): void {
    if (!this.ctx || !this.droneOsc || !this.droneFifth) return;
    const root = realm === 'ramayan' ? 110 : 98;
    this.droneOsc.frequency.setTargetAtTime(root, this.ctx.currentTime, 0.45);
    this.droneFifth.frequency.setTargetAtTime(root * 1.5, this.ctx.currentTime, 0.45);
  }

  isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.42, this.ctx.currentTime, 0.05);
    }
    return this.muted;
  }

  playShankha(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc2.type = 'triangle';
    osc.frequency.setValueAtTime(192, now);
    osc.frequency.exponentialRampToValueAtTime(248, now + 0.22);
    osc.frequency.setValueAtTime(245, now + 0.85);
    osc.frequency.exponentialRampToValueAtTime(206, now + 1.35);

    osc2.frequency.setValueAtTime(384, now);
    osc2.frequency.exponentialRampToValueAtTime(496, now + 0.24);
    osc2.frequency.exponentialRampToValueAtTime(412, now + 1.35);

    filter.type = 'bandpass';
    filter.frequency.value = 520;
    filter.Q.value = 2.8;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.32, now + 0.18);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.45);

    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    this.route(gain, 0.65);

    // Subtle conch breath air layer
    this.playNoiseBurst(now, 1.1, 'bandpass', 620, 480, 0.055, 0.5);

    osc.start(now);
    osc2.start(now);
    osc.stop(now + 1.5);
    osc2.stop(now + 1.5);
  }

  playAstra(astra: AstraId): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const sub = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const subGain = this.ctx.createGain();

    sub.type = 'sine';
    if (astra === 'agni') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(310, now);
      osc.frequency.exponentialRampToValueAtTime(76, now + 0.28);
      sub.frequency.setValueAtTime(55, now);
      sub.frequency.exponentialRampToValueAtTime(24, now + 0.26);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      subGain.gain.setValueAtTime(0.24, now);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      this.playNoiseBurst(now, 0.28, 'bandpass', 1400, 320, 0.16, 0.3);
    } else if (astra === 'vayu') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(210, now + 0.24);
      sub.frequency.setValueAtTime(75, now);
      sub.frequency.exponentialRampToValueAtTime(36, now + 0.22);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      subGain.gain.setValueAtTime(0.12, now);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      this.playNoiseBurst(now, 0.3, 'highpass', 2200, 680, 0.14, 0.45);
    } else if (astra === 'brahmastra') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(680, now + 0.16);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.72);
      sub.frequency.setValueAtTime(46, now);
      sub.frequency.exponentialRampToValueAtTime(18, now + 0.7);
      gain.gain.setValueAtTime(0.3, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.76);
      subGain.gain.setValueAtTime(0.48, now);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
      this.playNoiseBurst(now, 0.65, 'lowpass', 2400, 75, 0.22, 0.6);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(720, now);
      osc.frequency.exponentialRampToValueAtTime(1060, now + 0.11);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.38);
      sub.frequency.setValueAtTime(95, now);
      sub.frequency.exponentialRampToValueAtTime(45, now + 0.32);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      subGain.gain.setValueAtTime(0.14, now);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      this.playNoiseBurst(now, 0.25, 'bandpass', 3200, 1100, 0.08, 0.55);
    }

    osc.connect(gain);
    sub.connect(subGain);
    this.route(gain, 0.35);
    this.route(subGain, 0.1);
    osc.start(now);
    sub.start(now);
    osc.stop(now + 0.8);
    sub.stop(now + 0.78);
  }

  playImpact(heavy = false): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = heavy ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(heavy ? 60 : 120, now);
    osc.frequency.exponentialRampToValueAtTime(heavy ? 22 : 38, now + (heavy ? 0.4 : 0.18));
    gain.gain.setValueAtTime(heavy ? 0.52 : 0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.42 : 0.2));
    osc.connect(gain);
    this.route(gain, heavy ? 0.55 : 0.22);
    osc.start(now);
    osc.stop(now + 0.45);

    // Crisp transient crack
    this.playNoiseBurst(
      now,
      heavy ? 0.22 : 0.08,
      'lowpass',
      heavy ? 1800 : 1200,
      70,
      heavy ? 0.24 : 0.12,
      heavy ? 0.42 : 0.15,
    );
  }

  playBlock(place: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(place ? 240 : 170, now);
    osc.frequency.exponentialRampToValueAtTime(place ? 390 : 88, now + 0.08);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    this.route(gain, 0.12);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  updateChariotMotion(velocity: number, pan = 0.0): void {
    if (!this.ctx || !this.chariotGain || !this.chariotOsc || this.muted) return;
    const now = this.ctx.currentTime;
    const targetGain = Math.min(0.25, Math.abs(velocity) * 0.15);
    const targetFreq = 35 + Math.abs(velocity) * 32;
    this.chariotGain.gain.setTargetAtTime(targetGain, now, 0.08);
    this.chariotOsc.frequency.setTargetAtTime(targetFreq, now, 0.08);
    if (this.chariotPanner) {
      this.chariotPanner.pan.setTargetAtTime(Math.max(-1, Math.min(1, pan)), now, 0.08);
    }
  }

  playVictory(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const notes = [261.63, 329.63, 392.0, 523.25];
    const now = this.ctx.currentTime;
    notes.forEach((freq, i) => {
      if (!this.ctx) return;
      const t = now + i * 0.16;
      // Bell fundamental + harmonic overtone
      const osc = this.ctx.createOscillator();
      const harm = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      harm.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      harm.frequency.setValueAtTime(freq * 2.01, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.24, t + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 1.15);
      osc.connect(gain);
      const hGain = this.ctx.createGain();
      hGain.gain.value = 0.28;
      harm.connect(hGain);
      hGain.connect(gain);
      this.route(gain, 0.72);
      osc.start(t);
      harm.start(t);
      osc.stop(t + 1.2);
      harm.stop(t + 1.2);
    });
  }

  dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}