/**
 * Horde enemies. `key` is the baked Ash & Hollow sprite sheet (walk0..3, hurt, dead frames);
 * `hh` is half the body height in px (the logical position is the body centre, the sheet is drawn
 * feet-down below it); `r` is the collision radius.
 */
export interface EnemyDef {
  id: string;
  key: string;
  hp: number;
  speed: number;
  dmg: number;
  xp: number;
  r: number;
  hh: number;
  /** flies over obstacles straight at the player (ignores the flow field) */
  fly?: boolean;
  /** keeps its distance and shoots */
  ranged?: boolean;
  /** 0..1, how much knockback it ignores */
  heavy?: number;
}

export const ENEMIES: EnemyDef[] = [
  { id: 'slime', key: 'slime', hp: 5, speed: 30, dmg: 4, xp: 1, r: 7, hh: 6 },
  { id: 'hollow', key: 'hollow', hp: 9, speed: 37, dmg: 5, xp: 1, r: 6, hh: 12 },
  { id: 'leech', key: 'leech', hp: 7, speed: 44, dmg: 4, xp: 1, r: 7, hh: 4 },
  { id: 'hair', key: 'hair', hp: 6, speed: 56, dmg: 4, xp: 1, r: 6, hh: 3 },
  { id: 'ghoul', key: 'ghoul', hp: 16, speed: 48, dmg: 7, xp: 2, r: 7, hh: 9 },
  { id: 'wraith', key: 'wraith', hp: 12, speed: 62, dmg: 6, xp: 2, r: 7, hh: 14, fly: true },
  { id: 'skywisp', key: 'skywisp', hp: 10, speed: 70, dmg: 5, xp: 1, r: 7, hh: 13, fly: true },
  { id: 'mummy', key: 'mummy', hp: 34, speed: 31, dmg: 9, xp: 3, r: 7, hh: 13, heavy: 0.3 },
  { id: 'legionary', key: 'legionary', hp: 45, speed: 40, dmg: 10, xp: 3, r: 7, hh: 12, heavy: 0.3 },
  { id: 'archer', key: 'archer', hp: 20, speed: 38, dmg: 6, xp: 3, r: 6, hh: 12, ranged: true },
  { id: 'lantern', key: 'lantern', hp: 28, speed: 46, dmg: 8, xp: 3, r: 7, hh: 12, fly: true },
  { id: 'maiden', key: 'maiden', hp: 30, speed: 52, dmg: 9, xp: 3, r: 6, hh: 12 },
  { id: 'cloudslime', key: 'cloudslime', hp: 40, speed: 34, dmg: 9, xp: 3, r: 9, hh: 8 },
  { id: 'knight', key: 'knight', hp: 120, speed: 35, dmg: 14, xp: 8, r: 10, hh: 16, heavy: 0.6 },
  { id: 'monk', key: 'monk', hp: 90, speed: 56, dmg: 12, xp: 6, r: 9, hh: 15, heavy: 0.4 },
  { id: 'faceless', key: 'faceless', hp: 150, speed: 46, dmg: 14, xp: 8, r: 9, hh: 17, heavy: 0.5 },
  { id: 'carrier', key: 'carrier', hp: 220, speed: 27, dmg: 16, xp: 10, r: 12, hh: 14, heavy: 0.8 },
  // never in a wave: every 10,000th spawned enemy becomes one (Horde.spawn); its hp is multiplied there
  { id: 'bearer', key: 'bearer', hp: 20, speed: 42, dmg: 6, xp: 3, r: 7, hh: 12 },
];

export const enemyIndex = (id: string) => {
  const i = ENEMIES.findIndex((e) => e.id === id);
  if (i < 0) throw new Error(`unknown enemy ${id}`);
  return i;
};

/**
 * The run's pacing, one row per minute. `target` is how many enemies the director keeps alive
 * (it climbs past 5000 by minute 6), `hp` multiplies their health.
 */
export interface Wave {
  pool: [string, number][];
  target: number;
  hp: number;
}
export const WAVES: Wave[] = [
  /* 0 */ { pool: [['slime', 3], ['hollow', 2]], target: 160, hp: 1 },
  /* 1 */ { pool: [['hollow', 3], ['leech', 2], ['slime', 2]], target: 700, hp: 1.1 },
  /* 2 */ { pool: [['hollow', 2], ['ghoul', 3], ['hair', 2], ['wraith', 1]], target: 1500, hp: 1.25 },
  /* 3 */ { pool: [['ghoul', 3], ['mummy', 2], ['skywisp', 2], ['leech', 2]], target: 2400, hp: 1.45 },
  /* 4 */ { pool: [['mummy', 3], ['legionary', 2], ['archer', 1], ['wraith', 2], ['hollow', 2]], target: 3300, hp: 1.7 },
  /* 5 */ { pool: [['legionary', 3], ['maiden', 2], ['archer', 1], ['ghoul', 3], ['knight', 1]], target: 4200, hp: 2 },
  /* 6 */ { pool: [['maiden', 3], ['lantern', 2], ['cloudslime', 2], ['knight', 1], ['hair', 3]], target: 5000, hp: 2.4 },
  /* 7 */ { pool: [['cloudslime', 3], ['monk', 1], ['legionary', 3], ['skywisp', 3], ['archer', 1]], target: 5500, hp: 2.8 },
  /* 8 */ { pool: [['monk', 2], ['knight', 2], ['mummy', 3], ['wraith', 3], ['lantern', 2]], target: 6000, hp: 3.3 },
  /* 9 */ { pool: [['faceless', 1], ['monk', 2], ['maiden', 3], ['cloudslime', 3], ['archer', 1]], target: 6300, hp: 3.9 },
  /* 10 */ { pool: [['faceless', 2], ['knight', 2], ['legionary', 3], ['hair', 3], ['skywisp', 2]], target: 6600, hp: 4.6 },
  /* 11 */ { pool: [['carrier', 1], ['faceless', 2], ['monk', 2], ['ghoul', 4], ['lantern', 2]], target: 6900, hp: 5.4 },
  /* 12 */ { pool: [['carrier', 2], ['faceless', 2], ['knight', 3], ['wraith', 3], ['archer', 1]], target: 7200, hp: 6.3 },
  /* 13 */ { pool: [['carrier', 2], ['faceless', 3], ['monk', 3], ['maiden', 3]], target: 7500, hp: 7.3 },
  /* 14 */ { pool: [['carrier', 3], ['faceless', 3], ['knight', 3], ['cloudslime', 3], ['lantern', 2]], target: 7800, hp: 8.5 },
];
