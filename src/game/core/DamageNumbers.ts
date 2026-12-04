import Phaser from 'phaser';
import { DEPTH } from '../constants';
/** a blitter bob whose frame can be swapped */
export type BobX = Omit<Phaser.GameObjects.Bob, 'frame'> & { frame: Phaser.Textures.Frame };

/**
 * Floating damage numbers – one Blitter quad per digit, in the spirit of an instanced digit shader:
 * a 3×5 bitfield font (lowest bits = top row, bit = y * 3 + x) baked once into a 5×7 cell per
 * digit with a 1px dark outline, every digit drawn as a Bob so thousands batch into a few draws.
 *
 * Two sizes: 1× for hits on the horde, 2× for bosses and the player. New numbers are budgeted per
 * frame and only spawned on screen, so a 400-kill explosion stays readable (and fast).
 */
export const GLYPHS = [31599, 29850, 29671, 31207, 18925, 31183, 31695, 18727, 31727, 31215];

const ink = (bits: number, x: number, y: number) => x >= 0 && y >= 0 && x < 3 && y < 5 && (bits & (1 << (y * 3 + x))) !== 0;

/** bake d0..d9 (5×7 cells, ×scale) into a canvas texture */
export function buildDigits(scene: Phaser.Scene, key: string, scale: number) {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const W = 5 * scale;
  const H = 7 * scale;
  const tex = scene.textures.createCanvas(key, W * 10, H)!;
  const c = tex.context;
  GLYPHS.forEach((bits, d) => {
    for (let cy = 0; cy < 7; cy++)
      for (let cx = 0; cx < 5; cx++) {
        const gx = cx - 1;
        const gy = cy - 1;
        let col: string | null = null;
        if (ink(bits, gx, gy)) col = '#ffffff';
        else if (ink(bits, gx + 1, gy) || ink(bits, gx - 1, gy) || ink(bits, gx, gy + 1) || ink(bits, gx, gy - 1)) col = 'rgba(6,5,4,0.9)';
        if (!col) continue;
        c.fillStyle = col;
        c.fillRect(d * W + cx * scale, cy * scale, scale, scale);
      }
    tex.add(`d${d}`, 0, d * W, 0, W, H);
  });
  tex.refresh();
}

const MAX_DIGITS = 7;

class Layer {
  private bl: Phaser.GameObjects.Blitter;
  private frames: Phaser.Textures.Frame[];
  private bobs: BobX[] = [];
  private x: Float32Array;
  private y: Float32Array;
  private t: Float32Array;
  private len: Uint8Array;
  private on: Uint8Array;
  private cursor = 0;
  readonly adv: number;

  constructor(
    scene: Phaser.Scene,
    key: string,
    private scale: number,
    private max: number,
    private life: number,
  ) {
    this.bl = scene.add.blitter(0, 0, key).setDepth(DEPTH.TOP - 1);
    const tex = scene.textures.get(key);
    this.frames = Array.from({ length: 10 }, (_, d) => tex.get(`d${d}`));
    for (let i = 0; i < max * MAX_DIGITS; i++) {
      const b = this.bl.create(0, 0, this.frames[0]) as unknown as BobX;
      b.setVisible(false);
      this.bobs.push(b);
    }
    this.x = new Float32Array(max);
    this.y = new Float32Array(max);
    this.t = new Float32Array(max);
    this.len = new Uint8Array(max);
    this.on = new Uint8Array(max);
    // glyph 3 wide + 1 gap; the outlines overlap, like the shader's cells
    this.adv = 4 * scale;
  }

  add(x: number, y: number, value: number, tint: number) {
    // take the next slot (overwriting the oldest when all are busy)
    let i = this.cursor;
    for (let n = 0; n < this.max; n++) {
      const k = (this.cursor + n) % this.max;
      if (!this.on[k]) {
        i = k;
        break;
      }
    }
    this.cursor = (i + 1) % this.max;
    const s = String(Math.min(9999999, Math.max(1, Math.round(value))));
    const base = i * MAX_DIGITS;
    for (let d = 0; d < MAX_DIGITS; d++) {
      const b = this.bobs[base + d];
      if (d < s.length) {
        b.frame = this.frames[s.charCodeAt(d) - 48];
        b.tint = tint;
        b.alpha = 1;
        if (!b.visible) b.setVisible(true);
      } else if (b.visible) b.setVisible(false);
    }
    this.x[i] = x;
    this.y[i] = y;
    this.t[i] = 0;
    this.len[i] = s.length;
    this.on[i] = 1;
  }

  update(dt: number) {
    const rise = 14 * this.scale;
    const h = 7 * this.scale;
    for (let i = 0; i < this.max; i++) {
      if (!this.on[i]) continue;
      this.t[i] += dt;
      const k = this.t[i] / this.life;
      const base = i * MAX_DIGITS;
      const n = this.len[i];
      if (k >= 1) {
        this.on[i] = 0;
        for (let d = 0; d < n; d++) this.bobs[base + d].setVisible(false);
        continue;
      }
      // pop up fast, drift, fade out over the last third
      const e = 1 - (1 - k) * (1 - k) * (1 - k);
      const a = k < 0.66 ? 1 : 1 - (k - 0.66) / 0.34;
      const x0 = Math.round(this.x[i] - (n * this.adv + this.scale) / 2);
      const y0 = Math.round(this.y[i] - rise * e - h / 2);
      for (let d = 0; d < n; d++) {
        const b = this.bobs[base + d];
        b.x = x0 + d * this.adv;
        b.y = y0;
        b.alpha = a;
      }
    }
  }

  clear() {
    for (let i = 0; i < this.max; i++) {
      if (!this.on[i]) continue;
      this.on[i] = 0;
      for (let d = 0; d < this.len[i]; d++) this.bobs[i * MAX_DIGITS + d].setVisible(false);
    }
  }
}

export class DamageNumbers {
  private small: Layer;
  private big: Layer;
  /** new horde numbers allowed this frame */
  private budget = 0;
  enabled = true;

  constructor(private scene: Phaser.Scene) {
    buildDigits(scene, 'digits', 1);
    buildDigits(scene, 'digits2', 2);
    this.small = new Layer(scene, 'digits', 1, 500, 0.6);
    this.big = new Layer(scene, 'digits2', 2, 40, 0.9);
  }

  private onScreen(x: number, y: number) {
    const v = this.scene.cameras.main.worldView;
    return x > v.x - 4 && x < v.right + 4 && y > v.y - 4 && y < v.bottom + 4;
  }

  /** a hit on a horde enemy; `ref` is a reference hit size that colours big hits gold */
  enemy(x: number, y: number, dmg: number, ref: number) {
    if (!this.enabled || this.budget <= 0 || dmg < 0.5) return;
    if (!this.onScreen(x, y)) return;
    this.budget--;
    const tint = dmg >= ref * 4 ? 0xffb040 : dmg >= ref * 1.6 ? 0xffe68a : 0xffffff;
    this.small.add(x + (Math.random() - 0.5) * 6, y, dmg, tint);
  }

  /** a big number above a boss */
  boss(x: number, y: number, dmg: number) {
    if (!this.enabled || dmg < 0.5) return;
    this.big.add(x + (Math.random() - 0.5) * 14, y, dmg, 0xffd070);
  }

  /** damage the player took (red) or healed (green) */
  player(x: number, y: number, n: number, heal = false) {
    if (!this.enabled || n < 0.5) return;
    this.big.add(x + (Math.random() - 0.5) * 6, y, n, heal ? 0x70ff80 : 0xff4048);
  }

  /** gold picked up from a kill (gold digits) */
  gold(x: number, y: number, n: number) {
    if (!this.enabled || n < 0.5 || !this.onScreen(x, y)) return;
    this.small.add(x, y, n, 0xffd25a);
  }

  clear() {
    this.small.clear();
    this.big.clear();
  }

  update(dt: number) {
    // ~45 new horde numbers per frame at most; unspent budget doesn't pile up
    this.budget = 45;
    this.small.update(dt);
    this.big.update(dt);
  }
}
