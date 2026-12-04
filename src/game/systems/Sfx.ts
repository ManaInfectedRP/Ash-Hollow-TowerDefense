/**
 * Audio, adapted from Ash & Hollow: the same CC0 samples (public/assets/audio, see docs/AUDIO.md)
 * through WebAudio with pitch/volume variation and synth layers. With thousands of enemies dying
 * every sound is throttled, so a screen-clearing explosion is one big boom, not 400 small ones.
 * Music streams through <audio> elements and cross-fades.
 */

const SAMPLES: Record<string, string[]> = {
  swing: ['swing1', 'swing2'],
  heavy: ['heavy1', 'heavy2', 'heavy3'],
  hit: ['hit1'],
  clang: ['clang1', 'clang2', 'clang3'],
  pickup: ['pickup1', 'pickup2'],
  souls: ['souls1', 'souls2'],
  fire: ['fire1', 'fire2'],
  levelUp: ['levelup'],
  hurt: ['hurt1', 'hurt2'],
  die: ['die1'],
  roar: ['roar1', 'roar2'],
  monster: ['monster1', 'monster2'],
  stones: ['stones1', 'stones2', 'stones3'],
  wood: ['wood1', 'wood2'],
  menuOpen: ['menu_open'],
  menuClose: ['menu_close'],
  drink: ['drink'],
  door: ['door_open1', 'door_open2'],
};

export type MusicTrack = 'hollow' | 'crypt' | 'boss' | null;

const SETTINGS_KEY = 'ash-survivors-audio';

class Sfx {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private noise!: AudioBuffer;
  private buffers = new Map<string, AudioBuffer[]>();
  private loading = false;
  private music = new Map<string, HTMLAudioElement>();
  private currentTrack: MusicTrack = null;
  private wantedTrack: MusicTrack = null;
  private fades = new Map<HTMLAudioElement, number>();
  private last = new Map<string, number>();
  private gemCombo = 0;
  private gemLast = 0;
  muted = false;
  musicOn = true;
  /** settings sliders, 0..1 */
  sfxLevel = 1;
  musicLevel = 1;
  private get musicVolume() {
    return 0.42 * this.musicLevel;
  }

  constructor() {
    try {
      const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}');
      this.muted = !!s.muted;
      this.musicOn = s.musicOn ?? true;
      this.sfxLevel = typeof s.sfxLevel === 'number' ? s.sfxLevel : 1;
      this.musicLevel = typeof s.musicLevel === 'number' ? s.musicLevel : 1;
    } catch {
      /* defaults */
    }
  }

  private saveSettings() {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({ muted: this.muted, musicOn: this.musicOn, sfxLevel: this.sfxLevel, musicLevel: this.musicLevel }));
    } catch {
      /* ignore */
    }
  }

  setMuted(m: boolean) {
    this.muted = m;
    this.saveSettings();
  }

  setMusicOn(on: boolean) {
    this.musicOn = on;
    this.saveSettings();
    if (on) this.playMusic(this.wantedTrack, true);
    else this.stopAllMusic();
  }

  setSfxLevel(v: number) {
    this.sfxLevel = Math.max(0, Math.min(1, v));
    if (this.ctx) this.master.gain.value = 0.5 * this.sfxLevel;
    this.saveSettings();
  }

  setMusicLevel(v: number) {
    this.musicLevel = Math.max(0, Math.min(1, v));
    if (this.currentTrack) this.fade(this.track(this.currentTrack), this.musicVolume * (this.currentTrack === 'boss' ? 1 : 0.8), 120);
    this.saveSettings();
  }

  /** Must be called from a user gesture (browsers block audio before that). */
  resume() {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5 * this.sfxLevel;
      // a gentle limiter: dozens of booms at once must not clip
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 8;
      this.master.connect(comp).connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      void this.loadSamples();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    if (this.wantedTrack && !this.currentTrack) this.playMusic(this.wantedTrack, true);
  }

  private async loadSamples() {
    if (this.loading || !this.ctx) return;
    this.loading = true;
    const ctx = this.ctx;
    await Promise.all(
      Object.entries(SAMPLES).map(async ([name, files]) => {
        const list: AudioBuffer[] = [];
        for (const f of files) {
          try {
            const res = await fetch(`assets/audio/sfx/${f}.ogg`);
            list.push(await ctx.decodeAudioData(await res.arrayBuffer()));
          } catch {
            /* unsupported codec (old iOS) or missing file: the synth fallback covers it */
          }
        }
        if (list.length) this.buffers.set(name, list);
      }),
    );
  }

  private ok() {
    return this.ctx && this.ctx.state === 'running' && !this.muted;
  }

  /** true when `key` may play now (and marks it played) */
  private gate(key: string, ms: number) {
    const now = performance.now();
    if (now - (this.last.get(key) ?? -1e9) < ms) return false;
    this.last.set(key, now);
    return true;
  }

  private sample(name: string, vol = 0.6, rate = 1, delay = 0) {
    if (!this.ok()) return true;
    const list = this.buffers.get(name);
    if (!list) return false;
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = list[Math.floor(Math.random() * list.length)];
    src.playbackRate.value = rate * (0.94 + Math.random() * 0.12);
    const g = ctx.createGain();
    g.gain.value = vol * (0.85 + Math.random() * 0.15);
    src.connect(g).connect(this.master);
    src.start(ctx.currentTime + delay);
    return true;
  }

  private tone(f0: number, f1: number, dur: number, type: OscillatorType, vol: number, delay = 0, lp = 0) {
    if (!this.ok()) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node: AudioNode = o;
    if (lp) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = lp;
      o.connect(f);
      node = f;
    }
    node.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private burst(dur: number, type: BiquadFilterType, f0: number, f1: number, vol: number, q = 1, delay = 0) {
    if (!this.ok()) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime + delay;
    const s = ctx.createBufferSource();
    s.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.03, dur / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.master);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur + 0.05);
  }

  // ------------------------------------------------------------------ spells
  bolt() {
    if (!this.gate('bolt', 70)) return;
    this.tone(700, 1500, 0.12, 'sine', 0.05);
    this.burst(0.1, 'highpass', 3000, 6000, 0.04);
  }
  ember() {
    if (!this.gate('ember', 90)) return;
    if (!this.sample('fire', 0.22, 1.5)) this.burst(0.2, 'bandpass', 800, 300, 0.12, 1.5);
  }
  knife() {
    if (!this.gate('knife', 55)) return;
    if (!this.sample('swing', 0.16, 1.7)) this.burst(0.08, 'bandpass', 2400, 900, 0.1, 1.4);
  }
  axe() {
    if (!this.gate('axe', 110)) return;
    if (!this.sample('heavy', 0.25, 1.25)) this.burst(0.18, 'bandpass', 900, 250, 0.2, 1.4);
  }
  shieldBash() {
    if (!this.gate('shield', 90)) return;
    if (!this.sample('clang', 0.16, 1.25)) this.tone(520, 200, 0.12, 'triangle', 0.08);
  }
  blade() {
    if (!this.gate('blade', 120)) return;
    this.sample('swing', 0.12, 1.3);
  }
  explosion(big = false) {
    if (!this.gate(big ? 'boomB' : 'boom', big ? 90 : 70)) return;
    this.sample('stones', big ? 0.55 : 0.3, big ? 0.55 : 0.85);
    this.tone(big ? 110 : 150, 28, big ? 0.7 : 0.35, 'sine', big ? 0.75 : 0.4);
    this.burst(big ? 0.8 : 0.35, 'lowpass', big ? 1600 : 2200, 80, big ? 0.5 : 0.3);
    if (big) this.sample('fire', 0.3, 0.7, 0.05);
  }
  thunder() {
    if (!this.gate('thunder', 110)) return;
    this.burst(0.09, 'highpass', 2500, 7000, 0.35);
    this.burst(0.7, 'lowpass', 900, 60, 0.35, 1, 0.03);
    this.tone(90, 35, 0.6, 'sawtooth', 0.08, 0.02, 300);
  }
  frost() {
    if (!this.gate('frost', 180)) return;
    this.sample('clang', 0.18, 2);
    this.burst(0.5, 'highpass', 4000, 9000, 0.18);
    for (let i = 0; i < 5; i++) this.tone(1800 + i * 380, 900 + i * 200, 0.25, 'sine', 0.035, i * 0.04);
  }
  shock() {
    if (!this.gate('shock', 110)) return;
    this.burst(0.18, 'highpass', 2500, 7000, 0.2);
    this.tone(1600, 400, 0.22, 'sawtooth', 0.035, 0, 4500);
    this.tone(120, 60, 0.2, 'sine', 0.12);
  }
  zap() {
    if (!this.gate('zap', 90)) return;
    this.burst(0.12, 'highpass', 3000, 8000, 0.22);
    this.tone(1400, 300, 0.18, 'sawtooth', 0.04, 0, 4000);
    this.tone(2200, 700, 0.1, 'square', 0.02, 0.03, 5000);
  }
  sweep() {
    if (!this.gate('sweep', 120)) return;
    if (!this.sample('heavy', 0.35, 0.7)) this.burst(0.3, 'bandpass', 600, 200, 0.25, 1.2);
    this.burst(0.35, 'bandpass', 2200, 500, 0.12, 2);
  }
  poison() {
    if (!this.gate('poison', 200)) return;
    for (let i = 0; i < 4; i++) this.tone(260 + Math.random() * 180, 110, 0.14, 'sine', 0.06, i * 0.07);
    this.burst(0.4, 'bandpass', 600, 250, 0.08, 3);
  }
  lance() {
    if (!this.gate('lance', 120)) return;
    this.tone(1800, 600, 0.3, 'sawtooth', 0.04, 0, 3500);
    this.tone(900, 880, 0.35, 'sine', 0.06);
    this.burst(0.2, 'highpass', 4000, 9000, 0.12);
  }
  vortex() {
    if (!this.gate('vortex', 400)) return;
    this.tone(60, 220, 2.1, 'sawtooth', 0.05, 0, 500);
    this.tone(90, 330, 2.1, 'sine', 0.08);
    this.burst(2, 'bandpass', 200, 1400, 0.08, 4);
  }
  aura() {
    if (!this.gate('aura', 900)) return;
    this.tone(220, 230, 0.6, 'sine', 0.02);
  }

  crossbow() {
    if (!this.gate('crossbow', 90)) return;
    this.burst(0.07, 'bandpass', 1900, 600, 0.16, 2);
    this.tone(240, 90, 0.1, 'triangle', 0.09);
    this.sample('clang', 0.05, 2.4);
  }
  bow() {
    if (!this.gate('bow', 60)) return;
    this.tone(420, 170, 0.13, 'triangle', 0.05);
    this.burst(0.08, 'highpass', 2800, 6500, 0.05);
  }
  gale() {
    if (!this.gate('gale', 150)) return;
    this.tone(300, 120, 0.2, 'triangle', 0.07);
    this.burst(0.5, 'bandpass', 3000, 400, 0.16, 0.8);
  }
  snap() {
    if (!this.gate('snap', 70)) return;
    if (!this.sample('clang', 0.2, 1.6)) this.tone(700, 240, 0.1, 'square', 0.05);
    this.burst(0.08, 'bandpass', 2200, 700, 0.2, 2);
  }
  holy() {
    if (!this.gate('holy', 140)) return;
    this.tone(880, 1320, 0.3, 'sine', 0.05);
    this.tone(1320, 1760, 0.35, 'sine', 0.03, 0.05);
    this.burst(0.25, 'highpass', 5000, 9000, 0.06);
  }
  shatter() {
    if (!this.gate('shatter', 90)) return;
    this.burst(0.12, 'highpass', 4000, 9000, 0.14);
    for (let i = 0; i < 3; i++) this.tone(2400 + i * 500, 1600, 0.1, 'sine', 0.03, i * 0.03);
  }
  thorns() {
    if (!this.gate('thorns', 120)) return;
    this.burst(0.25, 'bandpass', 520, 180, 0.2, 1.5);
    this.sample('stones', 0.1, 1.5);
  }
  /** a low wet hiss, quiet: it ticks often */
  miasma() {
    if (!this.gate('miasma', 600)) return;
    this.burst(0.5, 'bandpass', 380, 220, 0.05, 2);
  }
  /** squeaks and the patter of many feet */
  rats() {
    if (!this.gate('rats', 250)) return;
    for (let i = 0; i < 4; i++) this.tone(2400 + Math.random() * 900, 1800 + Math.random() * 600, 0.06, 'square', 0.02, i * 0.06 + Math.random() * 0.03, 4000);
    this.burst(0.5, 'highpass', 3000, 5000, 0.06);
  }
  boneSpear() {
    if (!this.gate('bonespear', 90)) return;
    this.burst(0.09, 'bandpass', 1500, 500, 0.15, 2);
    this.sample('stones', 0.08, 2);
  }
  /** an eerie rising moan as the dead get up */
  raise() {
    if (!this.gate('raise', 300)) return;
    this.tone(110, 220, 0.6, 'sawtooth', 0.04, 0, 600);
    this.tone(165, 330, 0.6, 'sine', 0.05, 0.05);
    this.sample('stones', 0.1, 0.9, 0.1);
  }
  corpseBurst() {
    if (!this.gate('corpseburst', 80)) return;
    this.burst(0.3, 'lowpass', 1100, 140, 0.28);
    this.tone(160, 50, 0.25, 'sine', 0.2);
  }
  /** a chattering skull bursting against the horde */
  skull() {
    if (!this.gate('skull', 110)) return;
    this.burst(0.18, 'bandpass', 1400, 400, 0.14, 2);
    this.sample('stones', 0.08, 2.3);
  }
  /** a rattling whirlwind of bone */
  boneStorm() {
    if (!this.gate('bonestorm', 300)) return;
    this.burst(0.9, 'bandpass', 900, 2400, 0.1, 1.2);
    this.sample('stones', 0.18, 1.7);
    this.sample('stones', 0.12, 2.1, 0.15);
  }

  // ------------------------------------------------------------------ combat
  enemyHit() {
    if (!this.gate('ehit', 45)) return;
    this.sample('hit', 0.18, 1.2 + Math.random() * 0.3);
  }
  enemyDie() {
    if (!this.gate('edie', 55)) return;
    this.sample('die', 0.18, 1 + Math.random() * 0.4);
  }
  hurt() {
    if (!this.gate('hurt', 160)) return;
    this.sample('hurt', 0.55, 1);
    this.tone(200, 80, 0.2, 'square', 0.08, 0, 900);
  }
  shoot() {
    if (!this.gate('shoot', 120)) return;
    if (!this.sample('wood', 0.2, 1.5)) this.burst(0.1, 'highpass', 2000, 4000, 0.08);
  }
  slam() {
    this.sample('stones', 0.7, 0.6);
    this.tone(70, 25, 0.6, 'sine', 0.9);
  }
  charge() {
    this.tone(160, 420, 0.6, 'sawtooth', 0.06, 0, 1400);
    this.burst(0.5, 'bandpass', 300, 1800, 0.14, 2);
  }
  roar() {
    if (!this.sample('roar', 0.7, 0.7)) {
      this.tone(110, 50, 1.4, 'sawtooth', 0.4, 0, 500);
      this.burst(1.2, 'lowpass', 700, 90, 0.45);
    }
  }
  bones() {
    if (!this.gate('bones', 70)) return;
    this.sample('stones', 0.22, 1.5 + Math.random() * 0.3);
  }
  splat() {
    if (!this.gate('splat', 90)) return;
    this.burst(0.3, 'lowpass', 900, 120, 0.25);
    this.tone(180, 60, 0.25, 'sine', 0.2);
  }
  summon() {
    this.tone(98, 92, 1.0, 'sawtooth', 0.07, 0, 450);
    this.tone(147, 139, 1.0, 'sawtooth', 0.05, 0, 450);
    this.sample('monster', 0.4, 0.8);
  }

  // ------------------------------------------------------------------ pickups + ui
  /** XP gem: the pitch climbs while you keep vacuuming them up */
  gem() {
    const now = performance.now();
    if (now - this.gemLast < 40) return;
    this.gemCombo = now - this.gemLast < 400 ? Math.min(this.gemCombo + 1, 24) : 0;
    this.gemLast = now;
    if (!this.ok()) return;
    const f = 880 * Math.pow(2, this.gemCombo / 24);
    this.tone(f, f * 1.5, 0.07, 'triangle', 0.035);
  }
  coin() {
    if (!this.gate('coin', 60)) return;
    this.tone(1320, 1320, 0.06, 'square', 0.025, 0, 3000);
    this.tone(1980, 1980, 0.12, 'square', 0.02, 0.05, 3000);
  }
  pickup() {
    if (!this.sample('pickup', 0.5)) this.tone(660, 990, 0.2, 'sine', 0.08);
  }
  heal() {
    this.sample('drink', 0.45);
    this.tone(440, 880, 0.5, 'sine', 0.06);
  }
  chest() {
    this.sample('door', 0.5, 1.2);
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, f, 0.9, 'triangle', 0.06, 0.1 + i * 0.09, 2400));
  }
  levelUp() {
    if (!this.sample('levelUp', 0.5)) [523, 659, 784].forEach((f, i) => this.tone(f, f * 1.01, 0.5, 'sine', 0.08, i * 0.07));
  }
  menu(open: boolean) {
    this.sample(open ? 'menuOpen' : 'menuClose', 0.35);
  }
  death() {
    this.tone(70, 32, 2.4, 'sawtooth', 0.35, 0, 220);
    this.tone(55, 30, 2.6, 'sine', 0.6);
    this.burst(1.6, 'lowpass', 500, 50, 0.4);
  }
  /** a bright bell run, softer than the victory fanfare */
  achievement() {
    if (!this.gate('ach', 400)) return;
    [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, f, 0.7, 'triangle', 0.05, i * 0.08, 3200));
    this.tone(1568, 1568, 1.2, 'sine', 0.03, 0.32);
  }
  victory() {
    [392, 494, 587, 784].forEach((f, i) => this.tone(f, f, 2.2, 'triangle', 0.07, i * 0.12, 1800));
  }

  // ------------------------------------------------------------------ music
  private track(name: string) {
    let a = this.music.get(name);
    if (!a) {
      a = new Audio(`assets/audio/music/${name}.ogg`);
      a.loop = true;
      a.preload = 'auto';
      a.volume = 0;
      this.music.set(name, a);
    }
    return a;
  }

  private fade(a: HTMLAudioElement, to: number, ms: number, thenPause = false) {
    const prev = this.fades.get(a);
    if (prev) clearInterval(prev);
    const from = a.volume;
    const t0 = performance.now();
    const id = window.setInterval(() => {
      const k = Math.min(1, (performance.now() - t0) / ms);
      a.volume = Math.max(0, Math.min(1, from + (to - from) * k));
      if (k >= 1) {
        clearInterval(id);
        this.fades.delete(a);
        if (thenPause) a.pause();
      }
    }, 50);
    this.fades.set(a, id);
  }

  /** Cross-fade to a theme (null = silence). Safe to call every frame. */
  playMusic(name: MusicTrack, force = false) {
    this.wantedTrack = name;
    if (!force && name === this.currentTrack) return;
    if (!this.ctx || !this.musicOn) return;
    const old = this.currentTrack ? this.track(this.currentTrack) : null;
    if (old && this.currentTrack !== name) this.fade(old, 0, 1200, true);
    this.currentTrack = name;
    if (!name) return;
    const a = this.track(name);
    if (name === 'boss') a.currentTime = 0;
    void a.play().catch(() => {
      this.currentTrack = null;
    });
    this.fade(a, this.musicVolume * (name === 'boss' ? 1 : 0.8), 1500);
  }

  private stopAllMusic() {
    for (const a of this.music.values()) this.fade(a, 0, 400, true);
    this.currentTrack = null;
  }

  duck(on: boolean) {
    if (!this.currentTrack) return;
    const a = this.track(this.currentTrack);
    this.fade(a, on ? this.musicVolume * 0.3 : this.musicVolume * (this.currentTrack === 'boss' ? 1 : 0.8), 300);
  }
}

export const sfx = new Sfx();
