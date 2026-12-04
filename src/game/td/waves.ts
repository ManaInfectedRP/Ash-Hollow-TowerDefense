import { BOSSES, type BossDef } from '../data/bosses';
import { ENEMIES, WAVES, type EnemyDef } from '../data/enemies';

/** A wave: who walks the road, how tough and how fast, and what it pays. */
export interface Spawn {
  enemy?: EnemyDef;
  boss?: BossDef;
  hp: number;
  speed: number;
  /** gold for the kill */
  gold: number;
  /** lives it takes if it reaches the bonfire */
  leak: number;
  /** seconds after the previous spawn */
  gap: number;
}

export const LIVES = 20;
export const START_GOLD = 160;
/** every 10th wave a great soul walks the road */
export const BOSS_EVERY = 10;
/** the Ashen King comes on this wave (the 6th boss) */
export const KING_WAVE = BOSS_EVERY * BOSSES.length;

export const isBossWave = (n: number) => n % BOSS_EVERY === 0;

/** enemy health multiplier on wave n */
export const hpMul = (n: number) => 5.5 * (1 + 0.055 * (n - 1) + 0.005 * (n - 1) ** 2);

/** seconds of building between wave n and the next */
export const breakAfter = (n: number) => (n === 0 ? 30 : isBossWave(n) ? 30 : Math.max(15, Math.round(30 - n * 0.6)));

/** gold for clearing wave n */
export const waveBonus = (n: number) => 20 + 7 * n + (isBossWave(n) ? 150 : 0);

/** the boss of wave n (after the Ashen King the great souls come round again, stronger) */
export function bossOf(n: number) {
  const k = n / BOSS_EVERY - 1;
  const def = BOSSES[k % BOSSES.length];
  const round = Math.floor(k / BOSSES.length);
  // a smooth curve over the waves (the Survivors bosses' own health jumps too far between them)
  return { def, hp: 2600 * Math.pow(n / BOSS_EVERY, 1.9) * (def.final ? 1.6 : 1) * Math.pow(2.5, round) };
}

function pick(pool: [string, number][]) {
  const total = pool.reduce((a, p) => a + p[1], 0);
  let t = Math.random() * total;
  for (const [id, w] of pool) {
    t -= w;
    if (t <= 0) return ENEMIES.find((e) => e.id === id)!;
  }
  return ENEMIES.find((e) => e.id === pool[0][0])!;
}

function grunt(def: EnemyDef, n: number, gap: number, hpX = 1): Spawn {
  return {
    enemy: def,
    hp: def.hp * hpMul(n) * hpX,
    speed: def.speed * (1 + Math.min(0.4, n * 0.006)),
    gold: Math.round(def.xp * 2 + n * 0.5),
    leak: def.xp >= 8 ? 3 : def.xp >= 3 ? 2 : 1,
    gap,
  };
}

/** Build wave n (1-based): more, tougher, faster, and a wider mix as the night goes on. */
export function makeWave(n: number): Spawn[] {
  const pool = WAVES[Math.min(WAVES.length - 1, Math.floor((n - 1) / 4))].pool;
  const gap = Math.max(0.28, 1.0 - n * 0.015);
  const out: Spawn[] = [];
  if (isBossWave(n)) {
    // an escort first, then the great soul with its own kind at its heels
    const { def, hp } = bossOf(n);
    const escort = Math.round(8 + n * 0.5);
    for (let i = 0; i < escort; i++) out.push(grunt(pick(pool), n, gap));
    out.push({ boss: def, hp, speed: def.speed * 0.6, gold: 100 + n * 10, leak: def.final ? LIVES : 8, gap: 2.5 });
    const minion = ENEMIES.find((e) => e.id === def.minion) ?? ENEMIES[1];
    for (let i = 0; i < 6 + n / 10; i++) out.push(grunt(minion, n, 0.6, 1.3));
    return out;
  }
  const count = Math.min(90, Math.round(8 + n * 1.8 + n * n * 0.02));
  for (let i = 0; i < count; i++) out.push(grunt(pick(pool), n, i === 0 ? 0 : gap));
  // every fifth wave a knot of elites closes it
  if (n % 5 === 0) {
    const heavy = ENEMIES.find((e) => e.id === (n < 10 ? 'mummy' : n < 20 ? 'knight' : n < 30 ? 'monk' : n < 40 ? 'faceless' : 'carrier'))!;
    for (let i = 0; i < 2 + n / 10; i++) out.push(grunt(heavy, n, 1.2, 0.7));
  }
  return out;
}
