import Phaser from 'phaser';
import { B, TILE, type BiomeId } from '../core/Biomes';
import { EDGES, FILL, FILLS, RIMS, SHADE } from '../gfx/biomeArt';
import { mulberry32 } from '../rng';
import type { MapDef } from './maps';

/**
 * One map (see maps.ts): a road from the edge to the last bonfire through one of the biomes. Every open
 * tile the road does not touch can hold a tower; the top and bottom rows and the right column are the
 * biome's woods (the HUD and the build bar sit over them). Off the map the woods go on, so a screen
 * wider or taller than the map never shows an edge.
 *
 * Tiles are TILE (32) px. The ground is baked from the same biome fills and 9-slice edges as Survivors,
 * on a lattice shifted half a tile so that each lattice vertex sits in the middle of a map tile: a road
 * tile is a road vertex, and the edge between road and ground runs between tiles, one tile wide.
 */
export const COLS = 20;
export const ROWS = 11;
export const MAP_W = COLS * TILE;
export const MAP_H = ROWS * TILE;

/** what a tile is: 0 = open (buildable), 1 = road, 2 = woods / rock, 3 = the bonfire's yard */
export const enum T {
  Grass = 0,
  Road = 1,
  Blocked = 2,
  Yard = 3,
}

/** ground area around the map, in tiles (scenery) */
const PAD_X = 9;
const PAD_Y = 7;

/** a biome's look: [texture, scale, share] for the woods, ground detail, and rocks inside the map */
interface Scenery {
  woods: [string, number, number][];
  decor: string[];
  rocks: [string, number][];
  /** how thick the woods are off the map (0..1) */
  density: number;
}
const SCENERY: Record<BiomeId, Scenery> = {
  plain: {
    woods: [['b:tree', 2, 0.62], ['b:bush', 1.5, 0.23], ['b:rock', 1.5, 0.08], ['b:stump', 1.5, 0.07]],
    decor: ['b:tallgrass', 'b:flowers', 'b:flowers', 'b:pebbles'],
    rocks: [['b:rock', 1.5], ['b:mossrock', 1.5], ['b:stump', 1.5]],
    density: 0.7,
  },
  grave: {
    woods: [['b:deadtree', 2, 0.35], ['prop:tombstone', 1.6, 0.22], ['prop:tombstone_cracked', 1.6, 0.15], ['prop:pillar', 1.6, 0.1], ['prop:gargoyle', 1.4, 0.05], ['b:bush', 1.5, 0.13]],
    decor: ['prop:skull', 'prop:bone', 'prop:candle', 'b:pebbles'],
    rocks: [['prop:tombstone', 1.6], ['prop:tombstone_cracked', 1.6], ['prop:coffin', 1.4]],
    density: 0.6,
  },
  wastes: {
    woods: [['b:cactus', 2, 0.42], ['b:sandrock', 1.6, 0.3], ['b:ribs', 1.6, 0.1], ['b:urn', 1.4, 0.08], ['b:scrub', 1.4, 0.1]],
    decor: ['b:scrub', 'b:pebbles', 'prop:bone'],
    rocks: [['b:sandrock', 1.6], ['b:cactus', 1.8], ['b:ribs', 1.6]],
    density: 0.5,
  },
  mire: {
    woods: [['b:deadtree', 2, 0.5], ['b:mossrock', 1.6, 0.22], ['b:reeds', 1.5, 0.28]],
    decor: ['b:reeds', 'b:reeds', 'prop:glow_mushroom'],
    rocks: [['b:mossrock', 1.6], ['b:deadtree', 1.8]],
    density: 0.65,
  },
  embers: {
    woods: [['b:obsidian', 2, 0.45], ['b:basalt', 1.6, 0.33], ['b:brazier', 1.4, 0.06], ['b:ashpile', 1.4, 0.16]],
    decor: ['b:ashpile', 'b:vent', 'prop:skull'],
    rocks: [['b:obsidian', 1.8], ['b:basalt', 1.6]],
    density: 0.55,
  },
  frost: {
    woods: [['b:pine', 2, 0.55], ['b:snowrock', 1.6, 0.2], ['b:crystal', 1.8, 0.15], ['b:iceshard', 1.5, 0.1]],
    decor: ['b:snowtuft', 'b:snowtuft', 'b:iceshard'],
    rocks: [['b:snowrock', 1.6], ['b:crystal', 1.8]],
    density: 0.65,
  },
};
const GLOWS: Record<string, number> = { 'b:brazier': 0xff8a30, 'b:vent': 0xff6a20, 'prop:glow_mushroom': 0x60ffc0, 'prop:candle': 0xffb050, 'prop:torch': 0xff9a40 };

const key = (i: number, j: number) => `${i},${j}`;

export class TdMap {
  /** COLS×ROWS tile kinds */
  readonly tiles = new Uint8Array(COLS * ROWS);
  /** the path the dead walk, in world px (tile centres) */
  readonly path: { x: number; y: number }[] = [];
  /** cumulative length at each path point */
  readonly cum: number[] = [];
  readonly length: number;
  /** enemy health multiplier for this road's length (1 at 1250 px) */
  readonly hpScale: number;
  readonly baseI: number;
  readonly baseJ: number;
  readonly baseX: number;
  readonly baseY: number;
  private road = new Set<string>();
  private yard = new Set<string>();
  private rocks: { i: number; j: number; tex: string; s: number }[] = [];
  private objs: Phaser.GameObjects.GameObject[] = [];
  private seed: number;

  constructor(readonly def: MapDef) {
    const P = def.path;
    this.seed = [...def.id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7);
    [this.baseI, this.baseJ] = P[P.length - 1];
    this.baseX = (this.baseI + 0.5) * TILE;
    this.baseY = (this.baseJ + 0.5) * TILE;
    // the road: on from far outside the map, then every segment to the bonfire
    const [sx, sy] = P[1];
    const dx = Math.sign(P[0][0] - sx);
    const dy = Math.sign(P[0][1] - sy);
    const corners: [number, number][] = [[sx + dx * 16, sy + dy * 16], ...P.slice(1)];
    for (let k = 0; k < corners.length - 1; k++) {
      const [x0, y0] = corners[k];
      const [x1, y1] = corners[k + 1];
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      for (let s = 0; s <= n; s++) this.road.add(key(x0 + Math.sign(x1 - x0) * s, y0 + Math.sign(y1 - y0) * s));
    }
    for (let j = this.baseJ - 1; j <= this.baseJ + 1; j++) for (let i = this.baseI - 1; i <= this.baseI + 1; i++) if (!this.road.has(key(i, j))) this.yard.add(key(i, j));
    for (let j = 0; j < ROWS; j++)
      for (let i = 0; i < COLS; i++) {
        let t = T.Grass;
        if (this.road.has(key(i, j))) t = T.Road;
        else if (this.yard.has(key(i, j))) t = T.Yard;
        else if (j === 0 || j === ROWS - 1 || i === COLS - 1) t = T.Blocked;
        this.tiles[j * COLS + i] = t;
      }
    // a few rocks on open tiles (never right beside the road's mouth)
    const rnd = mulberry32(this.seed);
    const sc = SCENERY[def.biome];
    for (let n = 0, tries = 0; n < 5 && tries < 200; tries++) {
      const i = 1 + Math.floor(rnd() * (COLS - 3));
      const j = 1 + Math.floor(rnd() * (ROWS - 2));
      if (this.tileAt(i, j) !== T.Grass) continue;
      const [tex, s] = sc.rocks[Math.floor(rnd() * sc.rocks.length)];
      this.tiles[j * COLS + i] = T.Blocked;
      this.rocks.push({ i, j, tex, s });
      n++;
    }

    // the walking path: from the spawn point through every corner to the bonfire
    let total = 0;
    for (let k = 0; k < P.length; k++) {
      const p = { x: (P[k][0] + 0.5) * TILE, y: (P[k][1] + 0.5) * TILE };
      if (k > 0) total += Math.hypot(p.x - this.path[k - 1].x, p.y - this.path[k - 1].y);
      this.path.push(p);
      this.cum.push(total);
    }
    this.length = total;
    // a longer road gives the towers more time: the dead are tougher in step with it
    this.hpScale = Math.pow(total / 1250, 0.65);
  }

  tileAt(i: number, j: number) {
    if (i < 0 || j < 0 || i >= COLS || j >= ROWS) return T.Blocked;
    return this.tiles[j * COLS + i] as T;
  }

  /** how many road px lie within `r` of tile (i, j)'s centre (to rate tower spots) */
  coverage(i: number, j: number, r: number) {
    const cx = (i + 0.5) * TILE;
    const cy = (j + 0.5) * TILE;
    let n = 0;
    const p = { x: 0, y: 0, dx: 0, dy: 0 };
    for (let d = 0; d < this.length; d += 8) {
      this.at(d, p);
      if ((p.x - cx) ** 2 + (p.y - cy) ** 2 <= r * r) n += 8;
    }
    return n;
  }

  /** a point `d` px along the path (and the direction it is heading) */
  at(d: number, out: { x: number; y: number; dx: number; dy: number }) {
    const c = this.cum;
    let k = 1;
    while (k < c.length - 1 && c[k] < d) k++;
    const a = this.path[k - 1];
    const b = this.path[k];
    const seg = c[k] - c[k - 1] || 1;
    const t = Phaser.Math.Clamp((d - c[k - 1]) / seg, 0, 1);
    out.x = a.x + (b.x - a.x) * t;
    out.y = a.y + (b.y - a.y) * t;
    out.dx = (b.x - a.x) / seg;
    out.dy = (b.y - a.y) / seg;
    return out;
  }

  /** biome of the lattice vertex in the middle of tile (i, j) */
  private biomeAt(i: number, j: number) {
    if (this.road.has(key(i, j))) return B[this.def.road];
    if (this.yard.has(key(i, j))) return B[this.def.yard];
    return B[this.def.biome];
  }

  /** Bake the ground and place the scenery. */
  build(scene: Phaser.Scene) {
    const vx0 = -PAD_X;
    const vy0 = -PAD_Y;
    const VW = COLS + PAD_X * 2;
    const VH = ROWS + PAD_Y * 2;
    const W = (VW - 1) * TILE;
    const H = (VH - 1) * TILE;
    const verts = new Uint8Array(VW * VH);
    for (let j = 0; j < VH; j++) for (let i = 0; i < VW; i++) verts[j * VW + i] = this.biomeAt(vx0 + i, vy0 + j);
    const img = new ImageData(W, H);
    const out = new Uint32Array(img.data.buffer);
    const M = FILL - 1;
    // world px of the ground's top-left corner (the middle of the first vertex's tile)
    const ox = (vx0 + 0.5) * TILE;
    const oy = (vy0 + 0.5) * TILE;
    for (let tj = 0; tj < VH - 1; tj++)
      for (let ti = 0; ti < VW - 1; ti++) {
        const a = verts[tj * VW + ti];
        const b = verts[tj * VW + ti + 1];
        const cc = verts[(tj + 1) * VW + ti];
        const d = verts[(tj + 1) * VW + ti + 1];
        const low = Math.min(a, b, cc, d);
        const high = Math.max(a, b, cc, d);
        const wx = (ox + ti * TILE) & M;
        const wy = (oy + tj * TILE) & M;
        const dx = ti * TILE;
        const dy = tj * TILE;
        const base = FILLS[low];
        for (let py = 0; py < TILE; py++) {
          const src = ((wy + py) & M) * FILL;
          for (let px = 0; px < TILE; px++) out[(dy + py) * W + dx + px] = base[src + ((wx + px) & M)];
        }
        if (low === high) continue;
        const variant = (ti & 3) | ((tj & 3) << 2);
        for (let L = low + 1; L <= high; L++) {
          if (a !== L && b !== L && cc !== L && d !== L) continue;
          const m = (a >= L ? 1 : 0) | (b >= L ? 2 : 0) | (cc >= L ? 4 : 0) | (d >= L ? 8 : 0);
          const e = EDGES[L][variant * 16 + m];
          const fill = FILLS[L];
          const rim = RIMS[L];
          const k = Math.round(SHADE[L] * 256);
          for (let py = 0; py < TILE; py++) {
            const src = ((wy + py) & M) * FILL;
            const row = (dy + py) * W + dx;
            const er = py * TILE;
            for (let px = 0; px < TILE; px++) {
              const v = e[er + px];
              if (v === 0) continue;
              const di = row + px;
              if (v === 3) out[di] = fill[src + ((wx + px) & M)];
              else if (v === 2) out[di] = rim;
              else {
                const p = out[di];
                const r = ((p & 255) * k) >> 8;
                const gg = (((p >>> 8) & 255) * k) >> 8;
                const bb = (((p >>> 16) & 255) * k) >> 8;
                out[di] = (0xff000000 | (bb << 16) | (gg << 8) | r) >>> 0;
              }
            }
          }
        }
      }
    if (scene.textures.exists('td-ground')) scene.textures.remove('td-ground');
    const tex = scene.textures.createCanvas('td-ground', W, H)!;
    tex.context.putImageData(img, 0, 0);
    tex.refresh();
    this.objs.push(scene.add.image(ox, oy, 'td-ground').setOrigin(0).setDepth(-1000));
    this.scenery(scene);
  }

  private prop(scene: Phaser.Scene, tex: string, x: number, y: number, scale: number) {
    const sh = scene.add.image(x, y - 2, 'shadow').setScale(scale * 0.9, scale * 0.7).setAlpha(0.55).setDepth(y - 1);
    const img = scene.add.image(x, y, tex).setOrigin(0.5, 1).setScale(scale).setDepth(y);
    this.objs.push(sh, img);
    if (GLOWS[tex]) this.glow(scene, x, y - 8 * scale, GLOWS[tex], 1);
  }

  private decor(scene: Phaser.Scene, tex: string, x: number, y: number) {
    this.objs.push(scene.add.image(x, y, tex).setOrigin(0.5, 1).setAlpha(0.9).setDepth(-900));
    if (GLOWS[tex]) this.glow(scene, x, y - 6, GLOWS[tex], 0.6);
  }

  private glow(scene: Phaser.Scene, x: number, y: number, tint: number, scale = 1.2) {
    this.objs.push(scene.add.image(x, y, 'glow').setTint(tint).setBlendMode(Phaser.BlendModes.ADD).setScale(scale).setAlpha(0.4).setDepth(y + 1));
  }

  private scenery(scene: Phaser.Scene) {
    const sc = SCENERY[this.def.biome];
    const rnd = mulberry32(this.seed ^ 0x7d2a11);
    const R = (n: number) => Math.floor(rnd() * n);
    const woods = () => {
      let t = rnd();
      for (const w of sc.woods) {
        t -= w[2];
        if (t <= 0) return w;
      }
      return sc.woods[0];
    };
    // woods: every tile off the map and the blocked rim (never on the road, the yard or a rock)
    for (let j = -PAD_Y; j < ROWS + PAD_Y - 1; j++)
      for (let i = -PAD_X; i < COLS + PAD_X - 1; i++) {
        const inside = i >= 0 && j >= 0 && i < COLS && j < ROWS;
        if (this.road.has(key(i, j)) || this.road.has(key(i, j + 1)) || this.yard.has(key(i, j))) continue;
        if (inside && this.tileAt(i, j) !== T.Blocked) continue;
        if (inside && this.rocks.some((r) => r.i === i && r.j === j)) continue;
        if (rnd() > (inside ? 0.85 : sc.density)) continue;
        const [tex, s] = woods();
        this.prop(scene, tex, i * TILE + 6 + R(20), j * TILE + 20 + R(10), s);
      }
    for (const r of this.rocks) this.prop(scene, r.tex, (r.i + 0.5) * TILE, (r.j + 0.5) * TILE + 12, r.s);
    // ground detail on open tiles (under everything)
    for (let n = 0; n < 70; n++) {
      const i = R(COLS);
      const j = 1 + R(ROWS - 2);
      if (this.tileAt(i, j) !== T.Grass) continue;
      this.decor(scene, sc.decor[R(sc.decor.length)], i * TILE + 4 + R(24), j * TILE + 8 + R(22));
    }
    // the gate the dead come through: two pillars and torches either side of the road's mouth
    const P = this.def.path;
    const horiz = P[0][1] === P[1][1];
    const ei = horiz ? (P[0][0] < 0 ? 0 : COLS - 1) : P[1][0];
    const ej = horiz ? P[1][1] : P[0][1] < 0 ? 0 : ROWS - 1;
    const gx = (ei + 0.5) * TILE;
    const gy = (ej + 0.5) * TILE;
    for (const s of [-1, 1]) {
      const px = horiz ? gx : gx + s * 24;
      const py = horiz ? gy + (s < 0 ? -18 : 30) : gy + 14;
      this.prop(scene, 'prop:pillar', px, py, 1.4);
      this.prop(scene, 'prop:torch', px + (horiz ? 10 : -s * 9), py + 2, 1);
    }
    // the bonfire's yard: stones at its corners
    const grave = this.def.biome === 'grave' || this.def.biome === 'mire';
    for (const [dx, dy] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ]) {
      if (!this.yard.has(key(this.baseI + dx, this.baseJ + dy))) continue;
      this.prop(scene, grave ? 'prop:candle' : dx < 0 ? 'prop:tombstone' : 'prop:tombstone_cracked', this.baseX + dx * 26, this.baseY + dy * 26 + 6, 1);
    }
  }

  destroy() {
    for (const o of this.objs) o.destroy();
    this.objs = [];
  }
}
