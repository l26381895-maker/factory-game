// Audio: процедурная звуковая система на Web Audio API (без внешних файлов).

export interface Activity { motor: number; furnace: number; belt: number; press: number; robot: number }

export class AudioSystem {
  ctx: AudioContext | null = null;
  master!: GainNode; sfx!: GainNode; amb!: GainNode; music!: GainNode;
  vol = { master: 0.8, sfx: 0.9, ambient: 0.7, music: 0.4 };
  private noise!: AudioBuffer;
  private loops: Record<string, GainNode> = {};
  private musicTimer = 0;
  private musicOn = false;
  private lastStep = 0;

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
    } catch { return; }
    const c = this.ctx;
    this.master = c.createGain(); this.master.connect(c.destination);
    this.sfx = c.createGain(); this.sfx.connect(this.master);
    this.amb = c.createGain(); this.amb.connect(this.master);
    this.music = c.createGain(); this.music.connect(this.master);
    const len = c.sampleRate * 2;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = w * 0.5 + last * 6; }
    this.applyVolumes();
    this.buildAmbient();
  }

  setVolumes(v: Partial<typeof this.vol>) { Object.assign(this.vol, v); this.applyVolumes(); }
  private applyVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.vol.master, t, 0.05);
    this.sfx.gain.setTargetAtTime(this.vol.sfx, t, 0.05);
    this.amb.gain.setTargetAtTime(this.vol.ambient, t, 0.05);
    this.music.gain.setTargetAtTime(this.vol.music * 0.5, t, 0.05);
  }

  private noiseSrc(filterType: BiquadFilterType, freq: number, q: number, gain: number, name: string) {
    const c = this.ctx!;
    const src = c.createBufferSource(); src.buffer = this.noise; src.loop = true;
    const f = c.createBiquadFilter(); f.type = filterType; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); g.gain.value = gain;
    src.connect(f); f.connect(g); g.connect(this.amb); src.start();
    this.loops[name] = g;
    return { f, g };
  }

  private buildAmbient() {
    const c = this.ctx!;
    // Гул завода
    const hum = c.createGain(); hum.gain.value = 0.07; hum.connect(this.amb);
    [48, 96.5, 144].forEach((fr, i) => {
      const o = c.createOscillator(); o.type = i === 0 ? 'sawtooth' : 'sine'; o.frequency.value = fr;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260;
      const g = c.createGain(); g.gain.value = i === 0 ? 0.5 : 0.25;
      o.connect(f); f.connect(g); g.connect(hum); o.start();
    });
    // Вентиляция
    this.noiseSrc('bandpass', 520, 0.6, 0.05, 'vent');
    // Двигатели
    const mo = c.createOscillator(); mo.type = 'sawtooth'; mo.frequency.value = 88;
    const mf = c.createBiquadFilter(); mf.type = 'lowpass'; mf.frequency.value = 520;
    const mg = c.createGain(); mg.gain.value = 0;
    const lfo = c.createOscillator(); lfo.frequency.value = 6; const lg = c.createGain(); lg.gain.value = 6; lfo.connect(lg); lg.connect(mo.frequency); lfo.start();
    mo.connect(mf); mf.connect(mg); mg.connect(this.amb); mo.start(); this.loops.motor = mg;
    // Печь
    this.noiseSrc('lowpass', 340, 0.4, 0, 'furnace');
    // Конвейер: шум + модуляция
    const cv = this.noiseSrc('bandpass', 1100, 1.4, 0, 'belt');
    const cl = c.createOscillator(); cl.type = 'square'; cl.frequency.value = 9;
    const clg = c.createGain(); clg.gain.value = 300; cl.connect(clg); clg.connect(cv.f.frequency); cl.start();
    // Робот: высокий тембр
    const ro = c.createOscillator(); ro.type = 'triangle'; ro.frequency.value = 420;
    const rl = c.createOscillator(); rl.frequency.value = 3.1; const rlg = c.createGain(); rlg.gain.value = 90; rl.connect(rlg); rlg.connect(ro.frequency); rl.start();
    const rg = c.createGain(); rg.gain.value = 0; ro.connect(rg); rg.connect(this.amb); ro.start(); this.loops.robot = rg;
  }

  setActivity(a: Activity) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const set = (n: string, v: number) => this.loops[n]?.gain.setTargetAtTime(v, t, 0.25);
    set('motor', Math.min(1, a.motor) * 0.11);
    set('furnace', Math.min(1, a.furnace) * 0.35);
    set('belt', Math.min(1, a.belt) * 0.16);
    set('robot', Math.min(1, a.robot) * 0.012);
  }

  private tone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.2, slide = 0, delay = 0, dest?: AudioNode) {
    if (!this.ctx) return;
    const c = this.ctx; const t = c.currentTime + delay;
    const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest ?? this.sfx); o.start(t); o.stop(t + dur + 0.05);
  }
  private burst(dur: number, freq: number, q: number, vol: number, type: BiquadFilterType = 'bandpass', delay = 0) {
    if (!this.ctx) return;
    const c = this.ctx; const t = c.currentTime + delay;
    const s = c.createBufferSource(); s.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.sfx); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  click() { this.tone(900, 0.05, 'square', 0.07); this.tone(500, 0.07, 'sine', 0.1, -150, 0.02); }
  hover() { this.tone(1400, 0.03, 'sine', 0.025); }
  start() { this.tone(110, 0.5, 'sawtooth', 0.12, 220); this.tone(330, 0.2, 'sine', 0.1, 300, 0.25); this.burst(0.3, 900, 1, 0.08); }
  stop() { this.tone(300, 0.5, 'sawtooth', 0.1, -230); this.tone(180, 0.3, 'sine', 0.08, -100, 0.1); }
  thump(vol = 1) { this.tone(70, 0.22, 'sine', 0.35 * vol, -40); this.burst(0.12, 180, 0.7, 0.4 * vol, 'lowpass'); this.burst(0.08, 2400, 2, 0.12 * vol, 'highpass', 0.02); }
  clank(vol = 1) { this.tone(1700 + Math.random() * 900, 0.15, 'triangle', 0.07 * vol); this.tone(2600 + Math.random() * 500, 0.1, 'sine', 0.04 * vol, 0, 0.02); this.burst(0.06, 4000, 3, 0.07 * vol); }
  step(run = false) {
    const now = performance.now(); if (now - this.lastStep < 120) return; this.lastStep = now;
    this.burst(0.07, 200 + Math.random() * 120, 1, run ? 0.16 : 0.11, 'lowpass'); this.burst(0.03, 3000, 1, 0.03);
  }
  coin() { this.tone(1320, 0.1, 'square', 0.06); this.tone(1760, 0.22, 'square', 0.06, 0, 0.08); }
  warn() { this.tone(880, 0.14, 'square', 0.1); this.tone(660, 0.14, 'square', 0.1, 0, 0.18); }
  error() { this.tone(200, 0.2, 'sawtooth', 0.12, -60); this.tone(150, 0.25, 'sawtooth', 0.12, -40, 0.15); }
  build() { this.tone(260, 0.08, 'triangle', 0.12); this.tone(390, 0.12, 'triangle', 0.1, 0, 0.05); this.burst(0.08, 600, 1, 0.08); }
  remove() { this.tone(340, 0.15, 'triangle', 0.1, -180); this.burst(0.1, 500, 1, 0.1); }
  repair() { for (let i = 0; i < 4; i++) { this.burst(0.07, 3500, 2, 0.12, 'bandpass', i * 0.09); this.tone(2000 + i * 300, 0.05, 'square', 0.03, 0, i * 0.09); } }
  chime() { [660, 880, 1320].forEach((f, i) => this.tone(f, 0.5, 'sine', 0.12, 0, i * 0.1)); }
  door() { this.burst(0.5, 300, 0.8, 0.2, 'lowpass'); this.tone(90, 0.5, 'sawtooth', 0.06, 40); }
  pickup() { this.tone(520, 0.08, 'triangle', 0.1); this.tone(780, 0.1, 'triangle', 0.1, 0, 0.06); }
  servo(vol = 1) { this.tone(900, 0.18, 'sawtooth', 0.03 * vol, 500); }

  /** Мягкая фоновая музыка-пэд */
  startMusic() { this.musicOn = true; }
  updateMusic(dt: number) {
    if (!this.ctx || !this.musicOn) return;
    this.musicTimer -= dt;
    if (this.musicTimer > 0) return;
    this.musicTimer = 7;
    const chords = [[220, 277.2, 329.6], [196, 246.9, 329.6], [174.6, 220, 293.7], [196, 261.6, 329.6]];
    const ch = chords[Math.floor(Math.random() * chords.length)];
    const c = this.ctx;
    ch.forEach((f, i) => {
      const t = c.currentTime + i * 0.12;
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      const o2 = c.createOscillator(); o2.type = 'triangle'; o2.frequency.value = f * 2.005;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.16, t + 2.2); g.gain.linearRampToValueAtTime(0.0001, t + 7);
      o.connect(lp); o2.connect(lp); lp.connect(g); g.connect(this.music); o.start(t); o2.start(t); o.stop(t + 7.2); o2.stop(t + 7.2);
    });
  }
}
