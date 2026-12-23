// VELOX — all sound is synthesized live with WebAudio: no files, no network.
// The deck unlocks on the first user gesture (browser policy), stays silent
// until then, and M toggles the master gain.

export class SoundDeck {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
  }

  unlock() {
    if (this.ctx || typeof AudioContext === 'undefined') return;
    this.ctx = new AudioContext();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.5;
  }

  blip(freq, dur, type = 'square', vol = 0.25, slideTo = null) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise(dur, vol = 0.3, filterFrom = 3000, filterTo = 300) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFrom, t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, filterTo), t0 + dur);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(t0);
  }

  // --- game events ---
  countdownStep(n) {
    // n = 3, 2, 1: short amber blips; n = 0: the GO chord
    if (n > 0) this.blip(440, 0.18, 'square', 0.3);
    else {
      this.blip(880, 0.5, 'square', 0.3);
      this.blip(1320, 0.5, 'triangle', 0.2);
    }
  }

  pickup() {
    this.blip(660, 0.09, 'square', 0.22);
    setTimeout(() => this.blip(990, 0.12, 'square', 0.18), 70);
  }

  boost() {
    this.noise(0.5, 0.35, 5000, 400);
    this.blip(220, 0.4, 'sawtooth', 0.15, 660);
  }

  thud() {
    this.noise(0.18, 0.4, 900, 120);
  }

  spin() {
    this.blip(300, 0.5, 'sawtooth', 0.2, 90);
  }

  lap() {
    this.blip(523, 0.12, 'triangle', 0.3);
    setTimeout(() => this.blip(784, 0.2, 'triangle', 0.3), 110);
  }

  shield() {
    this.blip(392, 0.25, 'triangle', 0.22, 784);
  }

  plip() {
    this.blip(180, 0.15, 'sine', 0.3, 90);
  }

  finishFanfare() {
    [523, 659, 784, 1046].forEach((f, i) => {
      setTimeout(() => this.blip(f, 0.25, 'triangle', 0.3), i * 120);
    });
  }

  uiStart() {
    this.blip(330, 0.12, 'triangle', 0.25, 660);
  }

  // --- continuous engine hum, pitch follows speed ---
  startEngine() {
    if (!this.ctx || this.engineOsc) return;
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 70;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc.start();
  }

  updateEngine(speed, throttle, boosting) {
    if (!this.engineOsc || !this.ctx) return;
    const t = this.ctx.currentTime;
    const freq = 60 + speed * 0.22 + (boosting ? 40 : 0);
    this.engineOsc.frequency.setTargetAtTime(freq, t, 0.05);
    const vol = this.muted ? 0 : 0.04 + throttle * 0.05 + speed * 0.00006;
    this.engineGain.gain.setTargetAtTime(vol, t, 0.08);
  }
}