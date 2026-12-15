/**
 * Procedural cockpit audio with Web Audio: engine, gun, explosions, launches, lock tone and missile warning.
 * No sample files. Starts on the first user gesture (browser autoplay rules).
 */
export class FlightAudio {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private noise!: AudioBuffer;
  private engineOsc!: OscillatorNode;
  private engineOsc2!: OscillatorNode;
  private engineGain!: GainNode;
  private rumbleGain!: GainNode;
  private rumbleFilter!: BiquadFilterNode;
  private windGain!: GainNode;
  private gunGain!: GainNode;
  private toneOsc!: OscillatorNode;
  private toneGain!: GainNode;
  private warnOsc!: OscillatorNode;
  private warnGain!: GainNode;
  private prop: boolean;
  muted = false;
  private time = 0;

  constructor(prop: boolean) {
    this.prop = prop;
  }

  /** Create the audio graph. Call from a user gesture. */
  start() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.55;
    this.master.connect(ctx.destination);

    // White noise buffer shared by all noisy sounds
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const loopNoise = () => {
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      src.start();
      return src;
    };

    // Engine tone (turbine whine or piston drone)
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = this.prop ? 'sawtooth' : 'triangle';
    this.engineOsc2 = ctx.createOscillator();
    this.engineOsc2.type = 'sawtooth';
    const engFilter = ctx.createBiquadFilter();
    engFilter.type = 'lowpass';
    engFilter.frequency.value = this.prop ? 600 : 2400;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(engFilter);
    this.engineOsc2.connect(engFilter);
    engFilter.connect(this.engineGain).connect(this.master);
    this.engineOsc.start();
    this.engineOsc2.start();

    // Jet roar / afterburner rumble
    this.rumbleFilter = ctx.createBiquadFilter();
    this.rumbleFilter.type = 'lowpass';
    this.rumbleFilter.frequency.value = 400;
    this.rumbleGain = ctx.createGain();
    this.rumbleGain.gain.value = 0;
    loopNoise().connect(this.rumbleFilter).connect(this.rumbleGain).connect(this.master);

    // Wind noise with speed
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 900;
    windFilter.Q.value = 0.6;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    loopNoise().connect(windFilter).connect(this.windGain).connect(this.master);

    // Gun: amplitude-modulated noise
    const gunFilter = ctx.createBiquadFilter();
    gunFilter.type = 'bandpass';
    gunFilter.frequency.value = this.prop ? 700 : 300;
    gunFilter.Q.value = 0.8;
    this.gunGain = ctx.createGain();
    this.gunGain.gain.value = 0;
    const gunMod = ctx.createGain();
    gunMod.gain.value = 0.5;
    const lfo = ctx.createOscillator();
    lfo.type = 'square';
    lfo.frequency.value = this.prop ? 14 : 45;
    lfo.connect(gunMod.gain);
    lfo.start();
    loopNoise().connect(gunFilter).connect(gunMod).connect(this.gunGain).connect(this.master);

    // Lock tone
    this.toneOsc = ctx.createOscillator();
    this.toneOsc.type = 'sine';
    this.toneOsc.frequency.value = 900;
    this.toneGain = ctx.createGain();
    this.toneGain.gain.value = 0;
    this.toneOsc.connect(this.toneGain).connect(this.master);
    this.toneOsc.start();

    // Missile warning
    this.warnOsc = ctx.createOscillator();
    this.warnOsc.type = 'square';
    this.warnGain = ctx.createGain();
    this.warnGain.gain.value = 0;
    this.warnOsc.connect(this.warnGain).connect(this.master);
    this.warnOsc.start();
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.55, this.ctx.currentTime, 0.05);
  }

  /** Per-frame update of continuous sounds. */
  update(dt: number, p: { throttle: number; ab: number; speed: number; gun: boolean; lock: number; hasLock: boolean; warning: boolean; running: boolean }) {
    const ctx = this.ctx;
    if (!ctx) return;
    this.time += dt;
    const t = ctx.currentTime;
    const on = p.running ? 1 : 0;
    const thr = p.throttle;
    if (this.prop) {
      this.engineOsc.frequency.setTargetAtTime(38 + thr * 70, t, 0.1);
      this.engineOsc2.frequency.setTargetAtTime(76 + thr * 140, t, 0.1);
      this.engineGain.gain.setTargetAtTime(on * (0.05 + thr * 0.09), t, 0.1);
      this.rumbleGain.gain.setTargetAtTime(on * thr * 0.12, t, 0.1);
    } else {
      this.engineOsc.frequency.setTargetAtTime(380 + thr * 900, t, 0.3);
      this.engineOsc2.frequency.setTargetAtTime(60 + thr * 90, t, 0.3);
      this.engineGain.gain.setTargetAtTime(on * (0.012 + thr * 0.03), t, 0.2);
      this.rumbleFilter.frequency.setTargetAtTime(250 + thr * 300 + p.ab * 500, t, 0.2);
      this.rumbleGain.gain.setTargetAtTime(on * (0.05 + thr * 0.16 + p.ab * 0.3), t, 0.2);
    }
    this.windGain.gain.setTargetAtTime(on * Math.min(0.2, (p.speed / 350) * 0.2), t, 0.2);
    this.gunGain.gain.setTargetAtTime(on && p.gun ? 0.5 : 0, t, 0.015);

    // Lock: slow growl while acquiring, steady high tone when locked
    if (on && p.hasLock && p.lock >= 1) {
      this.toneOsc.frequency.setTargetAtTime(1500, t, 0.02);
      this.toneGain.gain.setTargetAtTime(0.06, t, 0.02);
    } else if (on && p.hasLock && p.lock > 0) {
      this.toneOsc.frequency.setTargetAtTime(700, t, 0.02);
      this.toneGain.gain.setTargetAtTime(Math.sin(this.time * 30) > 0 ? 0.05 : 0, t, 0.01);
    } else this.toneGain.gain.setTargetAtTime(0, t, 0.02);

    if (on && p.warning) {
      const phase = Math.floor(this.time * 6) % 2;
      this.warnOsc.frequency.setTargetAtTime(phase ? 1250 : 850, t, 0.005);
      this.warnGain.gain.setTargetAtTime(0.05, t, 0.01);
    } else this.warnGain.gain.setTargetAtTime(0, t, 0.02);
  }

  /** One-shot noise burst (explosions, launches, impacts). */
  burst(opts: { volume: number; duration: number; freq: number; sweep?: number }) {
    const ctx = this.ctx;
    if (!ctx || opts.volume < 0.005) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(opts.freq, t);
    if (opts.sweep) f.frequency.exponentialRampToValueAtTime(opts.sweep, t + opts.duration);
    const g = ctx.createGain();
    g.gain.setValueAtTime(opts.volume, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + opts.duration);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random());
    src.stop(t + opts.duration + 0.05);
  }

  dispose() {
    void this.ctx?.close();
    this.ctx = null;
  }
}
