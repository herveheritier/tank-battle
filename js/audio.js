// Audio 100 % procédural : aucun fichier, aucune bibliothèque.
export class AudioEngine {
  constructor() {
    this.ctx = null; this.master = null; this.muted = false; this.volume = 0.7;
    this.engineGain = null; this.treadGain = null; this.ambientGain = null; this.repairOsc = null; this.repairGain = null;
    this.engineOsc1 = null; this.engineOsc2 = null; this.treadFilter = null; this.engineFilter = null;
    this.paused = false; this.lastEnemyShot = 0;
  }
  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      const ctx = new AC(); this.ctx = ctx;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16; comp.knee.value = 20; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.25;
      this.master = ctx.createGain(); this.master.gain.value = this.volume; this.master.connect(comp); comp.connect(ctx.destination);
      // Bruit blanc réutilisable
      const len = ctx.sampleRate * 2; this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this._buildLoops();
    } catch (e) { this.ctx = null; }
  }
  _buildLoops() {
    const ctx = this.ctx;
    // Ambiance : drone grave + souffle filtré
    const amb = ctx.createGain(); amb.gain.value = 0.0; amb.connect(this.master); this.ambientGain = amb;
    const o1 = ctx.createOscillator(); o1.type = 'sine'; o1.frequency.value = 46; const g1 = ctx.createGain(); g1.gain.value = 0.10;
    o1.connect(g1); g1.connect(amb); o1.start();
    const o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = 69; const g2 = ctx.createGain(); g2.gain.value = 0.035;
    o2.connect(g2); g2.connect(amb); o2.start();
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.11; const lg = ctx.createGain(); lg.gain.value = 0.03;
    lfo.connect(lg); lg.connect(g1.gain); lfo.start();
    const wind = ctx.createBufferSource(); wind.buffer = this.noiseBuf; wind.loop = true;
    const wf = ctx.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 320; wf.Q.value = 0.6;
    const wg = ctx.createGain(); wg.gain.value = 0.05; wind.connect(wf); wf.connect(wg); wg.connect(amb); wind.start();
    // Moteur
    const eg = ctx.createGain(); eg.gain.value = 0; eg.connect(this.master); this.engineGain = eg;
    const ef = ctx.createBiquadFilter(); ef.type = 'lowpass'; ef.frequency.value = 210; ef.Q.value = 1.2; ef.connect(eg); this.engineFilter = ef;
    const eo1 = ctx.createOscillator(); eo1.type = 'sawtooth'; eo1.frequency.value = 44; const eog1 = ctx.createGain(); eog1.gain.value = 0.42;
    eo1.connect(eog1); eog1.connect(ef); eo1.start(); this.engineOsc1 = eo1;
    const eo2 = ctx.createOscillator(); eo2.type = 'square'; eo2.frequency.value = 22; const eog2 = ctx.createGain(); eog2.gain.value = 0.22;
    eo2.connect(eog2); eog2.connect(ef); eo2.start(); this.engineOsc2 = eo2;
    // Chenilles
    const tsrc = ctx.createBufferSource(); tsrc.buffer = this.noiseBuf; tsrc.loop = true;
    const tf = ctx.createBiquadFilter(); tf.type = 'bandpass'; tf.frequency.value = 520; tf.Q.value = 0.9; this.treadFilter = tf;
    const tg = ctx.createGain(); tg.gain.value = 0; tsrc.connect(tf); tf.connect(tg); tg.connect(this.master); tsrc.start(); this.treadGain = tg;
    // Nanites
    const ro = ctx.createOscillator(); ro.type = 'sawtooth'; ro.frequency.value = 520;
    const rf = ctx.createBiquadFilter(); rf.type = 'bandpass'; rf.frequency.value = 900; rf.Q.value = 4;
    const rg = ctx.createGain(); rg.gain.value = 0; ro.connect(rf); rf.connect(rg); rg.connect(this.master); ro.start();
    this.repairOsc = ro; this.repairGain = rg;
  }
  get ready() { return !!this.ctx; }
  setVolume(v) { this.volume = Math.max(0, Math.min(1, v)); if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.03); }
  setMuted(m) { this.muted = !!m; if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.03); }
  setPaused(p) {
    this.paused = p; if (!this.ctx) return; const t = this.ctx.currentTime;
    if (this.ambientGain) this.ambientGain.gain.setTargetAtTime(p ? 0.015 : 0.11, t, 0.15);
    if (p) { this.engineGain.gain.setTargetAtTime(0, t, 0.05); this.treadGain.gain.setTargetAtTime(0, t, 0.05); if (this.repairGain) this.repairGain.gain.setTargetAtTime(0, t, 0.03); }
  }
  setIdle(active) {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    if (this.ambientGain) this.ambientGain.gain.setTargetAtTime(active ? 0.11 : 0.07, t, 0.3);
    if (!active) { this.engineGain.gain.setTargetAtTime(0, t, 0.08); this.treadGain.gain.setTargetAtTime(0, t, 0.08); if (this.repairGain) this.repairGain.gain.setTargetAtTime(0, t, 0.03); }
  }
  updateEngine(throttle, speedRatio, repairing, active) {
    if (!this.ctx || this.paused) return; const t = this.ctx.currentTime, absT = Math.min(1, Math.abs(throttle));
    const load = active ? Math.min(1, absT * 0.65 + speedRatio * 0.55) : 0;
    if (this.engineGain) this.engineGain.gain.setTargetAtTime(active ? 0.16 + load * 0.22 : 0, t, 0.09);
    if (this.engineOsc1) this.engineOsc1.frequency.setTargetAtTime(42 + load * 34 + Math.sin(t * 7.3) * 1.5, t, 0.08);
    if (this.engineOsc2) this.engineOsc2.frequency.setTargetAtTime(21 + load * 17, t, 0.08);
    if (this.engineFilter) this.engineFilter.frequency.setTargetAtTime(170 + load * 240, t, 0.1);
    if (this.treadGain) this.treadGain.gain.setTargetAtTime(active ? speedRatio * 0.085 + absT * 0.03 : 0, t, 0.08);
    if (this.treadFilter) this.treadFilter.frequency.setTargetAtTime(380 + speedRatio * 720, t, 0.1);
    if (this.repairGain) this.repairGain.gain.setTargetAtTime(active && repairing ? 0.055 : 0, t, 0.04);
    if (this.repairOsc && repairing) this.repairOsc.frequency.setTargetAtTime(450 + 250 * Math.abs(Math.sin(t * 9)), t, 0.02);
  }
  _env(gainNode, t0, peak, attack, decay) {
    const g = gainNode.gain; g.cancelScheduledValues(t0); g.setValueAtTime(0.0001, t0);
    g.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + attack);
    g.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);
  }
  _noiseShot(o = {}) {
    if (!this.ctx) return; const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = o.filter || 'lowpass'; f.frequency.setValueAtTime(o.freq || 1400, t);
    if (o.freqEnd) f.frequency.exponentialRampToValueAtTime(o.freqEnd, t + (o.dur || 0.3));
    f.Q.value = o.q || 0.8;
    const g = ctx.createGain(); src.connect(f); f.connect(g); g.connect(this.master);
    this._env(g, t, o.vol || 0.4, o.attack || 0.004, o.dur || 0.3);
    src.start(t, Math.random() * 1.2); src.stop(t + (o.dur || 0.3) + 0.15);
  }
  _tone(o = {}) {
    if (!this.ctx) return; const ctx = this.ctx, t = ctx.currentTime + (o.delay || 0);
    const osc = ctx.createOscillator(); osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.freq || 440, t);
    if (o.freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.freqEnd), t + (o.dur || 0.2));
    const g = ctx.createGain(); let node = g;
    if (o.lowpass) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lowpass; g.connect(f); node = f; }
    osc.connect(g); node.connect(this.master);
    this._env(g, t, o.vol || 0.2, o.attack || 0.01, o.dur || 0.2);
    osc.start(t); osc.stop(t + (o.delay || 0) + (o.dur || 0.2) + 0.1);
  }
  uiClick() { this.ensure(); this._tone({ type: 'triangle', freq: 880, freqEnd: 660, dur: 0.06, vol: 0.05 }); }
  cannon(vol = 1) {
    if (!this.ctx) return;
    this._noiseShot({ vol: 0.55 * vol, dur: 0.42, freq: 2200, freqEnd: 180, filter: 'lowpass' });
    this._tone({ type: 'triangle', freq: 135, freqEnd: 34, dur: 0.42, vol: 0.55 * vol });
    this._noiseShot({ vol: 0.12 * vol, dur: 0.16, freq: 1600, filter: 'bandpass', q: 1.2 });
    this._tone({ type: 'sine', freq: 58, freqEnd: 30, dur: 0.3, vol: 0.2 * vol, delay: 0.11 });
  }
  enemyFire(vol = 0.5) {
    if (!this.ctx) return; const now = this.ctx.currentTime * 1000;
    if (now - this.lastEnemyShot < 55) return; this.lastEnemyShot = now;
    this._noiseShot({ vol: 0.22 * vol, dur: 0.26, freq: 1300, freqEnd: 220 });
    this._tone({ type: 'square', freq: 150, freqEnd: 48, dur: 0.24, vol: 0.16 * vol, lowpass: 500 });
  }
  explosion(big = false, vol = 1) {
    if (!this.ctx) return;
    this._noiseShot({ vol: (big ? 0.8 : 0.5) * vol, dur: big ? 1.25 : 0.6, freq: big ? 1700 : 1200, freqEnd: 70, attack: 0.008 });
    this._tone({ type: 'sine', freq: big ? 90 : 75, freqEnd: 24, dur: big ? 1.1 : 0.5, vol: (big ? 0.8 : 0.45) * vol });
    this._noiseShot({ vol: 0.25 * vol, dur: 0.55, freq: 2600, filter: 'highpass', attack: 0.03 });
    if (big) this._tone({ type: 'sawtooth', freq: 52, freqEnd: 20, dur: 1.4, vol: 0.35 * vol, lowpass: 180, delay: 0.12 });
  }
  hitEnemy(vol = 0.6) {
    this._tone({ type: 'square', freq: 1150 + Math.random() * 500, freqEnd: 420, dur: 0.11, vol: 0.16 * vol, lowpass: 2600 });
    this._noiseShot({ vol: 0.16 * vol, dur: 0.12, freq: 2400, filter: 'bandpass', q: 2 });
  }
  playerHit() {
    this._noiseShot({ vol: 0.5, dur: 0.32, freq: 900, freqEnd: 120, filter: 'lowpass' });
    this._tone({ type: 'sawtooth', freq: 92, freqEnd: 38, dur: 0.32, vol: 0.45, lowpass: 380 });
    this._tone({ type: 'square', freq: 310, freqEnd: 190, dur: 0.2, vol: 0.12, delay: 0.05 });
  }
  shieldBlock() { this._tone({ type: 'sine', freq: 1250, freqEnd: 520, dur: 0.2, vol: 0.22 }); this._noiseShot({ vol: 0.2, dur: 0.18, freq: 2200, filter: 'bandpass', q: 3 }); }
  shieldBreak() { this._tone({ type: 'sawtooth', freq: 600, freqEnd: 70, dur: 0.9, vol: 0.35, lowpass: 1800 }); this.explosion(false, 0.7); }
  shieldOn() { this._tone({ type: 'sine', freq: 260, freqEnd: 880, dur: 0.3, vol: 0.22 }); this._tone({ type: 'triangle', freq: 520, freqEnd: 1320, dur: 0.35, vol: 0.12, delay: 0.06 }); }
  pickup() { [523, 659, 784, 1046].forEach((f, i) => this._tone({ type: 'triangle', freq: f, dur: 0.12, vol: 0.12, delay: i * 0.055 })); }
  repairStart() { this._tone({ type: 'sine', freq: 330, freqEnd: 660, dur: 0.22, vol: 0.12 }); }
  spawn() { this._tone({ type: 'sawtooth', freq: 82, freqEnd: 260, dur: 0.35, vol: 0.12, lowpass: 700 }); }
  relayHit() { this._tone({ type: 'square', freq: 190, freqEnd: 95, dur: 0.24, vol: 0.22, lowpass: 700 }); this._noiseShot({ vol: 0.25, dur: 0.25, freq: 700, freqEnd: 150 }); }
  victory() { [392, 523, 659, 784, 1046].forEach((f, i) => this._tone({ type: 'triangle', freq: f, dur: 0.34, vol: 0.18, delay: i * 0.12 })); }
  defeat() { [330, 262, 196, 131].forEach((f, i) => this._tone({ type: 'sawtooth', freq: f, freqEnd: f * 0.85, dur: 0.45, vol: 0.16, lowpass: 600, delay: i * 0.17 })); }
  alarm() { this._tone({ type: 'square', freq: 740, freqEnd: 620, dur: 0.12, vol: 0.08 }); this._tone({ type: 'square', freq: 740, freqEnd: 620, dur: 0.12, vol: 0.08, delay: 0.2 }); }
}
