import type Phaser from 'phaser';
import { mulberry32 } from '../rng';
import { BIOMES, TILE } from '../core/Biomes';
import { outline, Pix } from './pixel';

/**
 * Biome art, all generated at boot:
 *  - FILLS: one seamless 256×256 ground texture per biome (packed RGBA, read while baking chunks)
 *  - EDGES: each biome's 9-slice edge set – the 8 border pieces and the centre of a 3×3 patch, the 4
 *    inner corners and the 2 diagonals, i.e. all 16 corner masks – in 16 variants so the wobble of
 *    a long border does not repeat every tile. A piece is a TILE×TILE grid of 0 = untouched,
 *    1 = shadow cast on the ground below, 2 = the biome's rim colour, 3 = the biome's own ground.
 *    The noise that shapes the edges is periodic over 4 tiles, so neighbouring pieces meet seamlessly.
 *  - props for every biome (16×16 or 16×24, the same pixel scale as the graveyard props)
 */
export const FILL = 256;
export const FILLS: Uint32Array[] = [];
/** EDGES[biome][variant * 16 + mask] */
export const EDGES: Uint8Array[][] = [];
export const RIMS: Uint32Array = new Uint32Array(BIOMES.length);
/** how much a biome's shadow darkens the ground below it (multiplier) */
export const SHADE: Float32Array = new Float32Array(BIOMES.length);

const pack = (r: number, g: number, b: number) =>
  ((255 << 24) | (Math.max(0, Math.min(255, b | 0)) << 16) | (Math.max(0, Math.min(255, g | 0)) << 8) | Math.max(0, Math.min(255, r | 0))) >>> 0;

/** tileable value noise over a square of `size` px with an n×n lattice */
function lattice(rnd: () => number, n: number, size: number) {
  const v = new Float32Array(n * n);
  for (let i = 0; i < v.length; i++) v[i] = rnd();
  return (x: number, y: number) => {
    const fx = (x / size) * n;
    const fy = (y / size) * n;
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const tx = fx - x0;
    const ty = fy - y0;
    const sx = tx * tx * (3 - 2 * tx);
    const sy = ty * ty * (3 - 2 * ty);
    const at = (i: number, j: number) => v[(((j % n) + n) % n) * n + (((i % n) + n) % n)];
    const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx;
    const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx;
    return a + (b - a) * sy;
  };
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** a 256×256 wrapping canvas of packed pixels */
class Ground {
  d = new Uint32Array(FILL * FILL);
  set(x: number, y: number, r: number, g: number, b: number) {
    this.d[(((y % FILL) + FILL) % FILL) * FILL + (((x % FILL) + FILL) % FILL)] = pack(r, g, b);
  }
  /** every pixel from a colour function */
  each(f: (x: number, y: number) => [number, number, number]) {
    for (let y = 0; y < FILL; y++)
      for (let x = 0; x < FILL; x++) {
        const [r, g, b] = f(x, y);
        this.d[y * FILL + x] = pack(r, g, b);
      }
  }
  /** a wandering 1px line (crack, ripple) */
  walk(rnd: () => number, x: number, y: number, len: number, col: (k: number) => [number, number, number], dir = 0.6) {
    for (let k = 0; k < len; k++) {
      const [r, g, b] = col(k);
      this.set(x, y, r, g, b);
      x += rnd() < 0.5 ? 1 : 0;
      y += rnd() < dir ? 1 : -1 + Math.floor(rnd() * 2);
    }
  }
}

// ------------------------------------------------------------------ ground fills

function fillGrave() {
  const rnd = mulberry32(1337);
  const g = new Ground();
  const n1 = lattice(rnd, 4, FILL);
  const n2 = lattice(rnd, 8, FILL);
  const n3 = lattice(rnd, 32, FILL);
  g.each((x, y) => {
    const n = n1(x, y) * 0.55 + n2(x, y) * 0.3 + n3(x, y) * 0.15;
    const moss = clamp01((n - 0.5) * 3);
    const j = (rnd() - 0.5) * 6;
    return [34 - 9 * moss + j, 28 + 6 * moss + j, 34 - 7 * moss + j];
  });
  for (let i = 0; i < 220; i++) {
    const x = Math.floor(rnd() * FILL);
    const y = Math.floor(rnd() * FILL);
    const w = 1 + Math.floor(rnd() * 3);
    const h = 1 + Math.floor(rnd() * 2);
    for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) g.set(x + xx, y + yy, 50, 46, 56);
    g.set(x, y, 66, 62, 72);
    g.set(x, y + h, 18, 15, 20);
  }
  for (let i = 0; i < 40; i++) g.walk(rnd, Math.floor(rnd() * FILL), Math.floor(rnd() * FILL), 5 + Math.floor(rnd() * 14), () => [16, 13, 18]);
  for (let i = 0; i < 90; i++) {
    const x = Math.floor(rnd() * FILL);
    const y = Math.floor(rnd() * FILL);
    const blades = 2 + Math.floor(rnd() * 3);
    for (let b = 0; b < blades; b++) {
      const h = 1 + Math.floor(rnd() * 3);
      for (let k = 0; k < h; k++) g.set(x + b - 1, y - k, 38, 54 + k * 6, 34);
    }
  }
  return g.d;
}

function fillPlain() {
  const rnd = mulberry32(2024);
  const g = new Ground();
  const n1 = lattice(rnd, 4, FILL);
  const n2 = lattice(rnd, 8, FILL);
  const n3 = lattice(rnd, 32, FILL);
  g.each((x, y) => {
    const n = n1(x, y) * 0.5 + n2(x, y) * 0.3 + n3(x, y) * 0.2;
    const lush = clamp01((n - 0.4) * 2.4);
    const j = (rnd() - 0.5) * 7;
    return [30 + 14 * lush + j, 48 + 26 * lush + j, 30 + 8 * lush + j];
  });
  // blades of grass, light and dark
  for (let i = 0; i < 1500; i++) {
    const x = Math.floor(rnd() * FILL);
    const y = Math.floor(rnd() * FILL);
    const h = 2 + Math.floor(rnd() * 3);
    const light = rnd() < 0.6;
    const lean = rnd() < 0.3 ? 1 : 0;
    for (let k = 0; k < h; k++) {
      const t = k / h;
      if (light) g.set(x + (k === h - 1 ? lean : 0), y - k, 46 + 26 * t, 74 + 34 * t, 38 + 10 * t);
      else g.set(x, y - k, 22, 38, 24);
    }
  }
  // wildflowers
  const petals: [number, number, number][] = [
    [206, 200, 150],
    [156, 116, 178],
    [214, 182, 76],
    [196, 120, 110],
  ];
  for (let i = 0; i < 34; i++) {
    const x = Math.floor(rnd() * FILL);
    const y = Math.floor(rnd() * FILL);
    const [r, gg, b] = petals[Math.floor(rnd() * petals.length)];
    if (rnd() < 0.5) {
      g.set(x, y, r, gg, b);
      g.set(x, y + 1, 40, 70, 34);
    } else {
      g.set(x - 1, y, r, gg, b);
      g.set(x + 1, y, r, gg, b);
      g.set(x, y - 1, r, gg, b);
      g.set(x, y + 1, r, gg, b);
      g.set(x, y, 200, 180, 96);
    }
  }
  for (let i = 0; i < 26; i++) {
    const x = Math.floor(rnd() * FILL);
    const y = Math.floor(rnd() * FILL);
    g.set(x, y, 78, 80, 84);
    g.set(x + 1, y, 64, 66, 70);
    g.set(x, y + 1, 22, 30, 22);
  }
  return g.d;
}

function fillWastes() {
  const rnd = mulberry32(777);
  const g = new Ground();
  const n1 = lattice(rnd, 4, FILL);
  const n2 = lattice(rnd, 8, FILL);
  const n3 = lattice(rnd, 32, FILL);
  g.each((x, y) => {
    const n = n1(x, y) * 0.55 + n2(x, y) * 0.3 + n3(x, y) * 0.15;
    // wind ripples: whole periods across the tile keep it seamless
    const rip = Math.sin(Math.PI * 2 * ((x * 3) / FILL + (y * 22) / FILL) + n2(x, y) * 7);
    const band = rip > 0.86 ? -6 : rip > 0.62 ? 4 : 0;
    const j = (rnd() - 0.5) * 5;
    const l = n * 28 + band + j;
    return [70 + l, 56 + l * 0.85, 38 + l * 0.6];
  });
  for (let i = 0; i < 110; i++) {
    const x = Math.floor(rnd() * FILL);
    const y = Math.floor(rnd() * FILL);
    g.set(x, y, 120, 100, 70);
    g.set(x, y + 1, 48, 36, 24);
    if (rnd() < 0.4) g.set(x + 1, y, 104, 86, 60);
  }
  for (let i = 0; i < 18; i++) g.walk(rnd, Math.floor(rnd() * FILL), Math.floor(rnd() * FILL), 4 + Math.floor(rnd() * 9), () => [52, 40, 28]);
  return g.d;
}

function fillMire() {
  const rnd = mulberry32(4242);
  const g = new Ground();
  const n1 = lattice(rnd, 4, FILL);
  const n2 = lattice(rnd, 8, FILL);
  const n3 = lattice(rnd, 32, FILL);
  const wet = lattice(rnd, 6, FILL);
  const wet2 = lattice(rnd, 16, FILL);
  g.each((x, y) => {
    const n = n1(x, y) * 0.5 + n2(x, y) * 0.3 + n3(x, y) * 0.2;
    const w = wet(x, y) * 0.8 + wet2(x, y) * 0.2;
    const j = (rnd() - 0.5) * 5;
    if (w > 0.66) {
      // murky water, a pale lip at the shore and the odd glint
      if (w < 0.675) return [56, 70, 62];
      const deep = clamp01((w - 0.66) * 8);
      if (rnd() < 0.006) return [96, 116, 116];
      return [24 - 6 * deep + j * 0.4, 34 - 6 * deep + j * 0.4, 38 - 2 * deep + j * 0.4];
    }
    const moss = clamp01((n - 0.55) * 4);
    return [36 + 4 * moss + j, 38 + 14 * moss + j, 26 + 2 * moss + j];
  });
  // reeds and roots
  for (let i = 0; i < 260; i++) {
    const x = Math.floor(rnd() * FILL);
    const y = Math.floor(rnd() * FILL);
    const h = 2 + Math.floor(rnd() * 3);
    for (let k = 0; k < h; k++) g.set(x, y - k, 52 + k * 6, 62 + k * 6, 30);
  }
  for (let i = 0; i < 30; i++) g.walk(rnd, Math.floor(rnd() * FILL), Math.floor(rnd() * FILL), 6 + Math.floor(rnd() * 10), () => [24, 22, 16], 0.5);
  return g.d;
}

function fillFrost() {
  const rnd = mulberry32(9001);
  const g = new Ground();
  const n1 = lattice(rnd, 4, FILL);
  const n2 = lattice(rnd, 8, FILL);
  const n3 = lattice(rnd, 32, FILL);
  const ice = lattice(rnd, 5, FILL);
  g.each((x, y) => {
    const n = n1(x, y) * 0.55 + n2(x, y) * 0.3 + n3(x, y) * 0.15;
    const j = (rnd() - 0.5) * 4;
    if (ice(x, y) > 0.72) {
      // a sheet of blue ice with long streaks
      const streak = ((x + y * 2) & 31) < 2 ? 14 : 0;
      return [78 + streak + j, 104 + streak + j, 134 + streak + j];
    }
    const drift = n2(x, y) < 0.34 ? -14 : 0;
    const l = n * 30 + drift + j;
    return [84 + l, 94 + l, 116 + l * 0.9];
  });
  for (let i = 0; i < 200; i++) g.set(Math.floor(rnd() * FILL), Math.floor(rnd() * FILL), 186, 198, 220);
  for (let i = 0; i < 40; i++) {
    const x = Math.floor(rnd() * FILL);
    const y = Math.floor(rnd() * FILL);
    g.set(x, y, 64, 72, 92);
    g.set(x + 1, y, 54, 62, 80);
    g.set(x, y - 1, 140, 152, 176);
  }
  return g.d;
}

function fillEmbers() {
  const rnd = mulberry32(6660);
  const g = new Ground();
  const n1 = lattice(rnd, 4, FILL);
  const n2 = lattice(rnd, 8, FILL);
  const n3 = lattice(rnd, 32, FILL);
  g.each((x, y) => {
    const n = n1(x, y) * 0.5 + n2(x, y) * 0.3 + n3(x, y) * 0.2;
    const j = (rnd() - 0.5) * 5;
    const l = n * 22 + j;
    return [26 + l, 20 + l * 0.85, 22 + l * 0.8];
  });
  // ash speckles
  for (let i = 0; i < 320; i++) {
    const x = Math.floor(rnd() * FILL);
    const y = Math.floor(rnd() * FILL);
    const v = 56 + Math.floor(rnd() * 20);
    g.set(x, y, v, v - 4, v - 4);
  }
  // glowing fissures with a dull halo
  for (let i = 0; i < 26; i++) {
    let x = Math.floor(rnd() * FILL);
    let y = Math.floor(rnd() * FILL);
    const len = 8 + Math.floor(rnd() * 18);
    for (let k = 0; k < len; k++) {
      const hot = k > 2 && k < len - 2;
      g.set(x - 1, y, 70, 30, 18);
      g.set(x + 1, y, 70, 30, 18);
      g.set(x, y, hot ? 226 : 160, hot ? 104 : 60, hot ? 34 : 22);
      x += rnd() < 0.5 ? 1 : 0;
      y += rnd() < 0.6 ? 1 : -1 + Math.floor(rnd() * 2);
    }
  }
  for (let i = 0; i < 10; i++) {
    const x = Math.floor(rnd() * FILL);
    const y = Math.floor(rnd() * FILL);
    for (let yy = -1; yy <= 1; yy++) for (let xx = -1; xx <= 1; xx++) g.set(x + xx, y + yy, 150, 56, 20);
    g.set(x, y, 255, 196, 110);
  }
  return g.d;
}

// ------------------------------------------------------------------ 9-slice edges

interface EdgeStyle {
  /** big wobble of the border (field units; 1 = a whole tile) */
  amp: number;
  /** lattice size of the big wobble, px (must divide 64) */
  ampCell: number;
  /** small jagged teeth (grass tufts, ash) */
  jag: number;
  jagCell: number;
  /** width of the rim band inside the edge, and of the shadow outside it (field units) */
  rim: number;
  shadow: number;
  rimCol: [number, number, number];
  /** shadow multiplier on the ground below */
  shade: number;
}

const STYLES: Record<string, EdgeStyle> = {
  mire: { amp: 0.34, ampCell: 32, jag: 0.06, jagCell: 4, rim: 0.05, shadow: 0.05, rimCol: [22, 24, 16], shade: 0.78 },
  grave: { amp: 0.3, ampCell: 32, jag: 0.08, jagCell: 4, rim: 0.05, shadow: 0.07, rimCol: [18, 14, 20], shade: 0.75 },
  wastes: { amp: 0.28, ampCell: 32, jag: 0.03, jagCell: 4, rim: 0.06, shadow: 0.07, rimCol: [132, 108, 74], shade: 0.72 },
  plain: { amp: 0.26, ampCell: 32, jag: 0.15, jagCell: 2, rim: 0.05, shadow: 0.08, rimCol: [24, 44, 24], shade: 0.7 },
  embers: { amp: 0.3, ampCell: 32, jag: 0.1, jagCell: 4, rim: 0.06, shadow: 0.09, rimCol: [178, 70, 22], shade: 0.6 },
  frost: { amp: 0.3, ampCell: 32, jag: 0.04, jagCell: 4, rim: 0.07, shadow: 0.1, rimCol: [178, 190, 212], shade: 0.7 },
};

/** period of the edge noise: 4 tiles, so a piece has 16 variants by its tile position mod 4 */
const P = TILE * 4;

function buildEdges(st: EdgeStyle, seed: number) {
  const rnd = mulberry32(seed);
  const big = lattice(rnd, P / st.ampCell, P);
  const small = lattice(rnd, P / st.jagCell, P);
  const out: Uint8Array[] = [];
  for (let v = 0; v < 16; v++) {
    const ox = (v & 3) * TILE;
    const oy = (v >> 2) * TILE;
    for (let m = 0; m < 16; m++) {
      // corners: bit 1 = top-left, 2 = top-right, 4 = bottom-left, 8 = bottom-right
      const c00 = m & 1 ? 1 : 0;
      const c10 = m & 2 ? 1 : 0;
      const c01 = m & 4 ? 1 : 0;
      const c11 = m & 8 ? 1 : 0;
      const a = new Uint8Array(TILE * TILE);
      for (let y = 0; y < TILE; y++)
        for (let x = 0; x < TILE; x++) {
          const u = (x + 0.5) / TILE;
          const w = (y + 0.5) / TILE;
          const f = (c00 * (1 - u) + c10 * u) * (1 - w) + (c01 * (1 - u) + c11 * u) * w;
          const s = f + (big(ox + x, oy + y) - 0.5) * 2 * st.amp + (small(ox + x, oy + y) - 0.5) * 2 * st.jag;
          a[y * TILE + x] = m === 15 ? 3 : m === 0 ? 0 : s >= 0.5 + st.rim ? 3 : s >= 0.5 ? 2 : s >= 0.5 - st.shadow ? 1 : 0;
        }
      out.push(a);
    }
  }
  return out;
}

// ------------------------------------------------------------------ props

function tex(scene: Phaser.Scene, key: string, w: number, h: number, draw: (p: Pix) => void, line = '#0c0a10') {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const t = scene.textures.createCanvas(key, w, h)!;
  const ctx = t.context;
  ctx.imageSmoothingEnabled = false;
  draw(new Pix(ctx));
  outline(ctx, 0, 0, w, h, line);
  t.refresh();
}

/** filled ellipse */
function ell(p: Pix, cx: number, cy: number, rx: number, ry: number, col: string) {
  for (let y = -ry; y <= ry; y++)
    for (let x = -rx; x <= rx; x++) if ((x * x) / (rx * rx + 0.5) + (y * y) / (ry * ry + 0.5) <= 1) p.px(cx + x, cy + y, col);
}

/** a boulder in four tones */
function boulder(p: Pix, dark: string, mid: string, light: string, hi: string) {
  ell(p, 8, 10, 6, 4, dark);
  ell(p, 8, 9, 6, 4, mid);
  ell(p, 7, 8, 4, 3, light);
  p.rect(5, 6, 3, 1, hi);
  p.px(4, 7, hi);
  p.rect(3, 13, 10, 1, dark);
}

function buildProps(scene: Phaser.Scene) {
  // ---------------- plain
  tex(scene, 'b:tree', 16, 24, (p) => {
    p.rect(7, 15, 3, 8, '#4a3424');
    p.px(7, 16, '#6a4a30');
    p.rect(9, 15, 1, 8, '#2e2016');
    p.rect(6, 22, 5, 1, '#3a281c');
    ell(p, 8, 9, 6, 6, '#1e3a1c');
    ell(p, 8, 8, 6, 5, '#2a4e26');
    ell(p, 6, 7, 4, 4, '#36622e');
    ell(p, 5, 5, 2, 2, '#4a7c38');
    p.px(4, 4, '#6a9a48');
    p.px(10, 6, '#4a7c38');
    p.px(11, 5, '#6a9a48');
    p.rect(4, 13, 9, 1, '#16301a');
  });
  tex(scene, 'b:bush', 16, 16, (p) => {
    ell(p, 8, 10, 6, 4, '#1e3a1c');
    ell(p, 5, 9, 3, 3, '#2a4e26');
    ell(p, 11, 9, 3, 3, '#2a4e26');
    ell(p, 8, 7, 3, 3, '#36622e');
    p.px(7, 5, '#5a8c40');
    p.px(4, 8, '#4a7c38');
    p.px(10, 10, '#b84a44');
    p.px(6, 11, '#b84a44');
    p.px(12, 8, '#d06a5a');
  });
  tex(scene, 'b:rock', 16, 16, (p) => {
    boulder(p, '#2e2c34', '#4a4850', '#62606a', '#8a8892');
    p.rect(6, 5, 4, 1, '#3e5a30');
    p.px(10, 6, '#3e5a30');
  });
  tex(scene, 'b:stump', 16, 16, (p) => {
    p.rect(4, 8, 8, 6, '#4a3424');
    p.rect(4, 8, 1, 6, '#6a4a30');
    p.rect(11, 8, 1, 6, '#2e2016');
    ell(p, 8, 8, 4, 2, '#8a6a44');
    ell(p, 8, 8, 2, 1, '#6a4a30');
    p.px(8, 8, '#a8845a');
    p.rect(2, 13, 3, 1, '#3a281c');
    p.rect(11, 13, 3, 1, '#3a281c');
  });
  tex(scene, 'b:flowers', 16, 16, (p) => {
    const cols = ['#d8d29a', '#a878be', '#e0c058', '#d08474'];
    const spots = [
      [4, 9],
      [8, 7],
      [11, 10],
      [6, 12],
    ];
    spots.forEach(([x, y], i) => {
      p.rect(x, y + 1, 1, 13 - y, '#2e5a26');
      p.px(x - 1, y, cols[i]);
      p.px(x + 1, y, cols[i]);
      p.px(x, y - 1, cols[i]);
      p.px(x, y + 1, cols[i]);
      p.px(x, y, '#f0e080');
    });
  });
  tex(scene, 'b:tallgrass', 16, 16, (p) => {
    const r = mulberry32(5);
    for (let i = 0; i < 9; i++) {
      const x = 2 + Math.floor(r() * 12);
      const h = 4 + Math.floor(r() * 7);
      const lean = r() < 0.5 ? -1 : 1;
      p.line(x, 14, x + lean, 14 - h, i % 3 ? '#3a6a2e' : '#5a8c40');
    }
  });
  tex(scene, 'b:pebbles', 16, 16, (p) => {
    ell(p, 5, 11, 2, 1, '#5a5860');
    p.px(4, 10, '#8a8892');
    ell(p, 10, 12, 1, 1, '#4a4850');
    ell(p, 12, 9, 1, 1, '#62606a');
  });

  // ---------------- wastes
  tex(scene, 'b:cactus', 16, 24, (p) => {
    const trunk = (x: number, y: number, w: number, h: number) => {
      p.rect(x, y, w, h, '#3e7432');
      p.rect(x, y, 1, h, '#5a9440');
      p.rect(x + w - 1, y, 1, h, '#264a20');
      for (let yy = y + 2; yy < y + h; yy += 3) p.px(x + Math.floor(w / 2), yy, '#c8d898');
    };
    trunk(6, 3, 4, 20);
    trunk(2, 9, 3, 7);
    p.rect(2, 15, 5, 2, '#3e7432');
    trunk(11, 6, 3, 8);
    p.rect(9, 13, 4, 2, '#3e7432');
    p.rect(7, 2, 2, 1, '#e07898');
  });
  tex(scene, 'b:sandrock', 16, 16, (p) => {
    boulder(p, '#4e3a24', '#7a5e3c', '#9a7a4e', '#c4a46c');
    p.rect(3, 9, 10, 1, '#5e4630');
    p.rect(4, 11, 8, 1, '#5e4630');
  });
  tex(scene, 'b:ribs', 16, 16, (p) => {
    p.rect(1, 12, 14, 1, '#a8a088');
    p.rect(1, 11, 14, 1, '#d8d0b8');
    for (let i = 0; i < 5; i++) {
      const x = 3 + i * 2.6;
      const h = 9 - Math.abs(i - 2) * 1.5;
      p.line(x, 11, x - 1, 11 - h, '#e8e0c8');
      p.line(x + 1, 11, x, 11 - h, '#a8a088');
    }
    p.rect(12, 9, 3, 3, '#d8d0b8');
    p.px(13, 10, '#4a4030');
  });
  tex(scene, 'b:urn', 16, 16, (p) => {
    p.rect(6, 2, 4, 2, '#a85a30');
    ell(p, 8, 8, 4, 5, '#b8643a');
    ell(p, 7, 7, 2, 2, '#d08050');
    p.rect(4, 8, 8, 1, '#e8c47c');
    p.rect(6, 13, 4, 1, '#7a3a20');
  });
  tex(scene, 'b:scrub', 16, 16, (p) => {
    const r = mulberry32(33);
    for (let i = 0; i < 9; i++) {
      const x0 = 8 + Math.round((r() - 0.5) * 4);
      p.line(x0, 14, Math.round(1 + r() * 14), Math.round(5 + r() * 5), r() > 0.5 ? '#8a6a40' : '#6a4e2e');
    }
  });

  // ---------------- mire
  tex(scene, 'b:deadtree', 16, 24, (p) => {
    p.rect(7, 8, 3, 15, '#2e2620');
    p.rect(7, 8, 1, 15, '#4a3e32');
    p.rect(5, 22, 7, 1, '#241e1a');
    p.line(8, 12, 3, 5, '#2e2620', 2);
    p.line(4, 6, 2, 2, '#2e2620');
    p.line(9, 9, 13, 3, '#2e2620', 2);
    p.line(12, 4, 14, 1, '#2e2620');
    p.line(8, 9, 8, 1, '#2e2620');
    // hanging moss
    p.rect(3, 6, 1, 4, '#3e5028');
    p.rect(12, 4, 1, 5, '#3e5028');
    p.rect(9, 3, 1, 3, '#4e6030');
  });
  tex(scene, 'b:mossrock', 16, 16, (p) => {
    boulder(p, '#24262a', '#3a3e3a', '#4e544a', '#6a7260');
    ell(p, 7, 6, 3, 1, '#3e5a28');
    p.px(11, 7, '#4e6a30');
    p.rect(4, 9, 1, 3, '#3e5a28');
  });
  tex(scene, 'b:reeds', 16, 16, (p) => {
    const xs = [3, 5, 8, 10, 12];
    xs.forEach((x, i) => {
      const h = 8 + ((i * 5) % 4);
      p.rect(x, 15 - h, 1, h, i % 2 ? '#4a5a2c' : '#6a7a3a');
      if (i % 2 === 0) p.rect(x, 14 - h, 1, 3, '#5a3a22');
    });
  });

  // ---------------- frost
  tex(scene, 'b:crystal', 16, 24, (p) => {
    const shard = (x: number, w: number, top: number, light: string, mid: string, dark: string) => {
      for (let y = top; y < 22; y++) {
        const ww = Math.min(w, Math.max(1, Math.round(((y - top) / 4) * w)));
        const x0 = x - Math.floor(ww / 2);
        p.rect(x0, y, ww, 1, mid);
        p.px(x0, y, light);
        if (ww > 2) p.px(x0 + ww - 1, y, dark);
      }
    };
    shard(4, 4, 10, '#c8e8ff', '#7ab0dc', '#3e6c9c');
    shard(12, 4, 8, '#c8e8ff', '#7ab0dc', '#3e6c9c');
    shard(8, 5, 1, '#e8f6ff', '#94c8ee', '#4a7cac');
    p.rect(2, 22, 12, 1, '#d0dcec');
  });
  tex(scene, 'b:pine', 16, 24, (p) => {
    p.rect(7, 19, 2, 4, '#3a281c');
    const tier = (y: number, w: number) => {
      for (let k = 0; k < 6; k++) {
        const ww = Math.round(((k + 1) / 6) * w);
        p.rect(8 - Math.ceil(ww / 2), y + k, ww, 1, '#1e3a34');
        p.px(8 - Math.ceil(ww / 2), y + k, '#2c4e44');
      }
      // snow on top of each tier
      p.rect(8 - Math.ceil(w / 4), y + 1, Math.ceil(w / 2), 1, '#d0dcec');
      p.px(8, y, '#eef4fc');
      p.rect(8 - Math.ceil(w / 2), y + 5, 2, 1, '#d0dcec');
    };
    tier(1, 8);
    tier(6, 11);
    tier(12, 14);
  });
  tex(scene, 'b:snowrock', 16, 16, (p) => {
    boulder(p, '#2e3440', '#4a5260', '#5e6878', '#7a8494');
    ell(p, 7, 6, 4, 2, '#d0dcec');
    p.rect(5, 5, 3, 1, '#eef4fc');
  });
  tex(scene, 'b:snowtuft', 16, 16, (p) => {
    ell(p, 8, 12, 5, 2, '#a8b4c8');
    ell(p, 7, 11, 3, 2, '#d0dcec');
    p.px(6, 10, '#eef4fc');
    p.line(11, 12, 12, 8, '#4a5a4a');
    p.line(4, 12, 3, 9, '#4a5a4a');
  });
  tex(scene, 'b:iceshard', 16, 16, (p) => {
    p.line(5, 13, 6, 7, '#94c8ee', 2);
    p.px(5, 7, '#e8f6ff');
    p.line(10, 13, 11, 9, '#7ab0dc', 2);
    p.rect(3, 14, 10, 1, '#a8b4c8');
  });

  // ---------------- embers
  tex(scene, 'b:obsidian', 16, 24, (p) => {
    const spike = (x: number, w: number, top: number) => {
      for (let y = top; y < 22; y++) {
        const ww = Math.max(1, Math.round(((y - top) / (22 - top)) * w) + 1);
        const x0 = x - Math.floor(ww / 2);
        p.rect(x0, y, ww, 1, '#1e1824');
        p.px(x0, y, '#4a4058');
      }
    };
    spike(5, 5, 9);
    spike(11, 5, 6);
    spike(8, 6, 1);
    p.line(8, 6, 7, 12, '#ff8a2a');
    p.line(7, 12, 9, 17, '#c84a14');
    p.px(11, 14, '#ff8a2a');
    p.rect(2, 22, 12, 1, '#3a2c2c');
  });
  tex(scene, 'b:brazier', 16, 16, (p) => {
    p.line(5, 15, 6, 10, '#2a262e');
    p.line(11, 15, 10, 10, '#2a262e');
    p.rect(3, 8, 10, 3, '#3a3640');
    p.rect(3, 8, 10, 1, '#5a5464');
    p.rect(4, 11, 8, 1, '#24202a');
    ell(p, 8, 5, 3, 3, '#e0501a');
    ell(p, 8, 6, 2, 2, '#ff9a2a');
    p.rect(7, 5, 2, 2, '#ffe08a');
    p.px(6, 1, '#ff9a2a');
    p.px(10, 2, '#e0501a');
  });
  tex(scene, 'b:basalt', 16, 16, (p) => {
    boulder(p, '#141014', '#262024', '#36302f', '#4e4646');
    p.line(5, 8, 8, 11, '#c84a14');
    p.px(8, 10, '#ff8a2a');
    p.px(10, 7, '#c84a14');
  });
  tex(scene, 'b:ashpile', 16, 16, (p) => {
    ell(p, 8, 12, 5, 2, '#3e3838');
    ell(p, 7, 11, 3, 2, '#5a5454');
    p.px(6, 10, '#7a7272');
    p.px(10, 12, '#c84a14');
  });
  tex(scene, 'b:vent', 16, 16, (p) => {
    ell(p, 8, 12, 4, 2, '#2a2024');
    ell(p, 8, 12, 2, 1, '#e0501a');
    p.px(8, 12, '#ffe08a');
    p.px(7, 9, '#5a5050');
    p.px(9, 7, '#4a4444');
  });
}

export function buildBiomeArt(scene: Phaser.Scene) {
  const fills: Record<string, () => Uint32Array> = {
    mire: fillMire,
    grave: fillGrave,
    wastes: fillWastes,
    plain: fillPlain,
    embers: fillEmbers,
    frost: fillFrost,
  };
  BIOMES.forEach((b, i) => {
    FILLS[i] = fills[b.id]();
    const st = STYLES[b.id];
    EDGES[i] = buildEdges(st, 900 + i * 31);
    RIMS[i] = pack(...st.rimCol);
    SHADE[i] = st.shade;
  });
  buildProps(scene);
}
