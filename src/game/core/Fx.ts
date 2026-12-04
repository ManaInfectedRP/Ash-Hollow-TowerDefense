import Phaser from 'phaser';
import { DEPTH } from '../constants';
import { rand } from '../rng';

/**
 * Visual effects: pooled additive flashes / shockwave rings / scorch marks driven by one update loop
 * (no tweens), particle emitters, lightning drawn into a single Graphics, and a trauma-based screen
 * shake. Death bursts are budgeted per second so a 400-kill explosion stays fast.
 */
interface Eff {
  img: Phaser.GameObjects.Image;
  on: boolean;
  t: number;
  dur: number;
  s0: number;
  s1: number;
  a0: number;
  a1: number;
  vx: number;
  vy: number;
}
interface Bolt {
  pts: number[];
  life: number;
  dur: number;
  color: number;
  w: number;
}

export type BoomKind = 'fire' | 'frost' | 'soul' | 'holy' | 'storm' | 'dark';
const KIND_TINT: Record<BoomKind, [number, number]> = {
  fire: [0xffc060, 0xff5a1a],
  frost: [0xd8f4ff, 0x5ab8ff],
  soul: [0xd8f6ff, 0x5a9cff],
  holy: [0xfff6c8, 0xffd060],
  storm: [0xe8f0ff, 0x9ab0ff],
  dark: [0xff8ac0, 0x9a2050],
};

export class Fx {
  private add: Eff[] = [];
  private norm: Eff[] = [];
  private scorches: Phaser.GameObjects.Image[] = [];
  private scorchI = 0;
  private bolts: Bolt[] = [];
  private gfx: Phaser.GameObjects.Graphics;
  embers: Phaser.GameObjects.Particles.ParticleEmitter;
  sparks: Phaser.GameObjects.Particles.ParticleEmitter;
  gore: Phaser.GameObjects.Particles.ParticleEmitter;
  motes: Phaser.GameObjects.Particles.ParticleEmitter;
  frostE: Phaser.GameObjects.Particles.ParticleEmitter;
  smoke: Phaser.GameObjects.Particles.ParticleEmitter;
  venomE: Phaser.GameObjects.Particles.ParticleEmitter;
  private trauma = 0;
  private deathBudget = 0;
  /** 0..1 – fewer particles when the frame rate drops */
  quality = 1;

  constructor(private scene: Phaser.Scene) {
    const mk = (blend: boolean, depth: number) => {
      const img = scene.add.image(0, 0, 'glow').setVisible(false).setDepth(depth);
      if (blend) img.setBlendMode(Phaser.BlendModes.ADD);
      return { img, on: false, t: 0, dur: 1, s0: 1, s1: 1, a0: 1, a1: 0, vx: 0, vy: 0 };
    };
    for (let i = 0; i < 260; i++) this.add.push(mk(true, DEPTH.FX));
    for (let i = 0; i < 80; i++) this.norm.push(mk(false, DEPTH.TELEGRAPH));
    for (let i = 0; i < 48; i++) this.scorches.push(scene.add.image(0, 0, 'scorch').setVisible(false).setDepth(DEPTH.SCORCH));
    this.gfx = scene.add.graphics().setDepth(DEPTH.FX + 1).setBlendMode(Phaser.BlendModes.ADD);

    this.embers = scene.add
      .particles(0, 0, 'px', {
        lifespan: { min: 300, max: 800 },
        speed: { min: 40, max: 200 },
        angle: { min: 0, max: 360 },
        scale: { start: 1.4, end: 0 },
        alpha: { start: 1, end: 0 },
        tint: [0xffffff, 0xffe08a, 0xffa030, 0xff6020],
        blendMode: 'ADD',
        emitting: false,
      })
      .setDepth(DEPTH.FX);
    this.sparks = scene.add
      .particles(0, 0, 'spark', {
        lifespan: { min: 120, max: 320 },
        speed: { min: 60, max: 220 },
        angle: { min: 0, max: 360 },
        scale: { start: 0.9, end: 0 },
        tint: [0xffffff, 0xd0e4ff],
        blendMode: 'ADD',
        emitting: false,
      })
      .setDepth(DEPTH.FX);
    this.gore = scene.add
      .particles(0, 0, 'px', {
        lifespan: { min: 250, max: 520 },
        speed: { min: 20, max: 90 },
        angle: { min: 0, max: 360 },
        scale: { start: 1.1, end: 0.3 },
        alpha: { start: 0.9, end: 0 },
        tint: [0x6a0d12, 0x3a0a10, 0x2a2430, 0x4a4250],
        emitting: false,
      })
      .setDepth(DEPTH.ENEMY + 1);
    this.motes = scene.add
      .particles(0, 0, 'px', {
        lifespan: { min: 250, max: 500 },
        speed: { min: 5, max: 30 },
        angle: { min: 0, max: 360 },
        scale: { start: 1, end: 0 },
        alpha: { start: 0.9, end: 0 },
        tint: [0xd8f6ff, 0x6ac8ff],
        blendMode: 'ADD',
        emitting: false,
      })
      .setDepth(DEPTH.PROJ - 1);
    this.frostE = scene.add
      .particles(0, 0, 'shard', {
        lifespan: { min: 350, max: 750 },
        speed: { min: 50, max: 170 },
        angle: { min: 0, max: 360 },
        rotate: { min: 0, max: 360 },
        scale: { start: 1, end: 0.2 },
        alpha: { start: 1, end: 0 },
        tint: [0xffffff, 0xbfe8ff, 0x7ac8ff],
        blendMode: 'ADD',
        emitting: false,
      })
      .setDepth(DEPTH.FX);
    this.venomE = scene.add
      .particles(0, 0, 'px', {
        lifespan: { min: 400, max: 900 },
        speedX: { min: -12, max: 12 },
        speedY: { min: -40, max: -12 },
        scale: { start: 1.3, end: 0 },
        alpha: { start: 0.9, end: 0 },
        tint: [0x9aff5a, 0x5ad030, 0xd0ff90],
        blendMode: 'ADD',
        emitting: false,
      })
      .setDepth(DEPTH.FX - 1);
    this.smoke = scene.add
      .particles(0, 0, 'smoke', {
        lifespan: { min: 500, max: 1100 },
        speed: { min: 8, max: 45 },
        angle: { min: 0, max: 360 },
        scale: { start: 0.6, end: 1.6 },
        alpha: { start: 0.35, end: 0 },
        tint: [0x2a2228, 0x3a3034, 0x1a1418],
        emitting: false,
      })
      .setDepth(DEPTH.FX - 1);
  }

  private take(pool: Eff[]) {
    for (const e of pool) if (!e.on) return e;
    // all busy: recycle the oldest-looking one
    let best = pool[0];
    for (const e of pool) if (e.t / e.dur > best.t / best.dur) best = e;
    return best;
  }

  /** an additive glow that scales from s0 to s1 and fades out */
  flash(x: number, y: number, r0: number, r1: number, tint: number, dur: number, alpha = 1, tex = 'glow') {
    const e = this.take(this.add);
    const base = tex === 'ring' ? 58 : tex === 'disc' ? 62 : 30;
    e.on = true;
    e.t = 0;
    e.dur = dur;
    e.s0 = r0 / base;
    e.s1 = r1 / base;
    e.a0 = alpha;
    e.a1 = 0;
    e.vx = e.vy = 0;
    e.img.setTexture(tex).setPosition(x, y).setTint(tint).setScale(e.s0).setAlpha(alpha).setVisible(true).setRotation(0);
    return e;
  }

  ring(x: number, y: number, r0: number, r1: number, tint: number, dur: number, alpha = 1) {
    return this.flash(x, y, r0, r1, tint, dur, alpha, 'ring');
  }

  /** a non-additive decal under the fight (telegraphs) */
  decal(x: number, y: number, r: number, tint: number, dur: number, a0: number, a1: number, tex = 'disc') {
    const e = this.take(this.norm);
    e.on = true;
    e.t = 0;
    e.dur = dur;
    e.s0 = e.s1 = r / 62;
    e.a0 = a0;
    e.a1 = a1;
    e.vx = e.vy = 0;
    e.img.setTexture(tex).setPosition(x, y).setTint(tint).setScale(e.s0).setAlpha(a0).setVisible(true);
    return e;
  }

  scorch(x: number, y: number, r: number) {
    const s = this.scorches[this.scorchI++ % this.scorches.length];
    s.setPosition(x, y)
      .setScale((r / 30) * rand(0.85, 1.1))
      .setRotation(rand(0, 6.28))
      .setAlpha(0.8)
      .setVisible(true);
    s.setData('t', 0);
  }

  /** a jagged electric arc */
  bolt(x0: number, y0: number, x1: number, y1: number, color = 0xc8d8ff, w = 2, dur = 0.18) {
    const pts: number[] = [x0, y0];
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    const segs = Math.max(3, Math.round(len / 14));
    const nx = -dy / (len || 1);
    const ny = dx / (len || 1);
    for (let i = 1; i < segs; i++) {
      const t = i / segs;
      const off = (Math.random() - 0.5) * Math.min(22, len * 0.18);
      pts.push(x0 + dx * t + nx * off, y0 + dy * t + ny * off);
    }
    pts.push(x1, y1);
    this.bolts.push({ pts, life: dur, dur, color, w });
  }

  /** a composite explosion: core flash, shockwave, embers, smoke, scorch and shake */
  explosion(x: number, y: number, r: number, kind: BoomKind = 'fire', scorch = true) {
    const [c0, c1] = KIND_TINT[kind];
    const q = this.quality;
    this.flash(x, y, r * 0.4, r * 1.25, c0, 0.22, 1);
    this.flash(x, y, r * 0.6, r * 1.7, c1, 0.38, 0.7);
    this.ring(x, y, r * 0.3, r * 1.15, c0, 0.3, 0.9);
    const n = Math.round(Math.min(40, 6 + r * 0.35) * q);
    if (kind === 'frost') this.frostE.explode(n, x, y);
    else if (kind === 'fire' || kind === 'dark') {
      this.embers.explode(n, x, y);
      this.smoke.explode(Math.round(n / 4), x, y);
    } else this.sparks.explode(n, x, y);
    if (scorch && kind !== 'frost') this.scorch(x, y, r * 0.75);
    this.shake(Math.min(0.6, r / 220));
  }

  /** small burst where an enemy dies (budgeted) */
  death(x: number, y: number) {
    if (this.deathBudget <= 0) return;
    this.deathBudget--;
    this.gore.explode(Math.round(5 * this.quality) + 1, x, y);
  }

  hitSpark(x: number, y: number) {
    if (this.deathBudget <= 0) return;
    this.sparks.explode(2, x, y);
  }

  shake(amount: number) {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  update(dt: number) {
    // ~90 death bursts per second at full quality
    this.deathBudget = Math.min(30, this.deathBudget + dt * 90 * this.quality);
    for (const pool of [this.add, this.norm])
      for (const e of pool) {
        if (!e.on) continue;
        e.t += dt;
        const k = e.t / e.dur;
        if (k >= 1) {
          e.on = false;
          e.img.setVisible(false);
          continue;
        }
        const ease = 1 - (1 - k) * (1 - k);
        e.img.setScale(e.s0 + (e.s1 - e.s0) * ease);
        e.img.setAlpha(e.a0 + (e.a1 - e.a0) * k);
        if (e.vx || e.vy) e.img.setPosition(e.img.x + e.vx * dt, e.img.y + e.vy * dt);
      }
    for (const s of this.scorches) {
      if (!s.visible) continue;
      const t = (s.getData('t') as number) + dt;
      s.setData('t', t);
      if (t > 6) s.setVisible(false);
      else if (t > 4) s.setAlpha(0.8 * (1 - (t - 4) / 2));
    }
    const g = this.gfx;
    g.clear();
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.bolts.splice(i, 1);
        continue;
      }
      const a = b.life / b.dur;
      g.lineStyle(b.w * 3, b.color, 0.25 * a);
      g.strokePoints(this.toPts(b.pts), false);
      g.lineStyle(b.w, 0xffffff, a);
      g.strokePoints(this.toPts(b.pts), false);
    }
    // trauma shake: squared falloff feels punchy without being nauseating
    const cam = this.scene.cameras.main;
    if (this.trauma > 0.02) {
      const s = this.trauma * this.trauma * 7;
      cam.setFollowOffset(rand(-s, s), rand(-s, s));
    } else cam.setFollowOffset(0, 0);
    this.trauma = Math.max(0, this.trauma - dt * 1.8);
  }

  private tmp: Phaser.Math.Vector2[] = [];
  private toPts(p: number[]) {
    const n = p.length / 2;
    while (this.tmp.length < n) this.tmp.push(new Phaser.Math.Vector2());
    const out = this.tmp.slice(0, n);
    for (let i = 0; i < n; i++) out[i].set(p[i * 2], p[i * 2 + 1]);
    return out;
  }
}
