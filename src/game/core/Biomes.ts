import { hash2 } from '../rng';

/**
 * Biomes. The ground is a lattice of vertices every TILE px; each vertex has a biome. A ground tile
 * sits between four vertices and is drawn from the 9-slice edge pieces (plus inner corners) of every
 * biome on its corners, low priority first, so a higher biome always laps over a lower one with its
 * own edge (grass tufts over sand, snow drifts over everything).
 *
 * The map: you start in an open grass plain; past it the world is a domain-warped Voronoi patchwork of
 * biomes picked at random from the seed, so every run is laid out differently.
 */
export const TILE = 32;

export type BiomeId = 'mire' | 'grave' | 'wastes' | 'plain' | 'embers' | 'frost';

export interface BiomeDef {
  id: BiomeId;
  /** shown when you walk in */
  name: string;
  /** how often a Voronoi region becomes this biome */
  weight: number;
}

/** in draw order: a later biome laps over an earlier one */
export const BIOMES: BiomeDef[] = [
  { id: 'mire', name: 'The Rotting Mire', weight: 1.4 },
  { id: 'grave', name: 'The Hollow Graveyard', weight: 1.8 },
  { id: 'wastes', name: 'The Ashen Wastes', weight: 1.4 },
  { id: 'plain', name: 'The Open Plain', weight: 1.2 },
  { id: 'embers', name: 'The Ember Fields', weight: 1.1 },
  { id: 'frost', name: 'The Frozen Reach', weight: 1.1 },
];
export const B = Object.fromEntries(BIOMES.map((b, i) => [b.id, i])) as Record<BiomeId, number>;

/** size of one Voronoi region (px) */
const REGION = 1350;
/** radius of the starting plain (px) */
const PLAIN_R = 820;

const WSUM = BIOMES.reduce((a, b) => a + b.weight, 0);

export class BiomeMap {
  constructor(
    private seed: number,
    private spawnX: number,
    private spawnY: number,
  ) {}

  /** smooth value noise in [0, 1] with lattice size `s` px */
  private noise(x: number, y: number, s: number, salt: number) {
    const fx = x / s;
    const fy = y / s;
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    let tx = fx - x0;
    let ty = fy - y0;
    tx = tx * tx * (3 - 2 * tx);
    ty = ty * ty * (3 - 2 * ty);
    const sd = this.seed + salt;
    const h = (i: number, j: number) => hash2(i, j, sd) / 4294967296;
    const a = h(x0, y0) + (h(x0 + 1, y0) - h(x0, y0)) * tx;
    const b = h(x0, y0 + 1) + (h(x0 + 1, y0 + 1) - h(x0, y0 + 1)) * tx;
    return a + (b - a) * ty;
  }

  /** biome index at world px (x, y) */
  at(x: number, y: number): number {
    // warp the plane so region borders wander instead of running straight
    const wx = x + (this.noise(x, y, 520, 11) - 0.5) * 620 + (this.noise(x, y, 170, 13) - 0.5) * 180;
    const wy = y + (this.noise(x, y, 520, 17) - 0.5) * 620 + (this.noise(x, y, 170, 19) - 0.5) * 180;
    if (Math.hypot(wx - this.spawnX, wy - this.spawnY) < PLAIN_R) return B.plain;
    const gx = Math.floor(wx / REGION);
    const gy = Math.floor(wy / REGION);
    let best = Infinity;
    let bx = 0;
    let by = 0;
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++) {
        const cx = gx + i;
        const cy = gy + j;
        const px = (cx + 0.1 + 0.8 * (hash2(cx, cy, this.seed + 101) / 4294967296)) * REGION;
        const py = (cy + 0.1 + 0.8 * (hash2(cx, cy, this.seed + 103) / 4294967296)) * REGION;
        const d = (px - wx) * (px - wx) + (py - wy) * (py - wy);
        if (d < best) {
          best = d;
          bx = cx;
          by = cy;
        }
      }
    let t = (hash2(bx, by, this.seed + 107) / 4294967296) * WSUM;
    for (let k = 0; k < BIOMES.length; k++) {
      t -= BIOMES[k].weight;
      if (t <= 0) return k;
    }
    return 0;
  }

  /** biome of ground-lattice vertex (vx, vy) */
  atVertex(vx: number, vy: number) {
    return this.at(vx * TILE, vy * TILE);
  }
}
