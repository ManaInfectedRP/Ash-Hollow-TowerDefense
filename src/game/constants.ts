/** The shorter side of the game canvas in game pixels (the longer side follows the screen's aspect). */
export const BASE = 360;
/** Flow-field / obstacle grid cell size in px. */
export const CELL = 16;
/** World chunk size in cells (chunks are generated on demand, the world is endless). */
export const CHUNK = 32;
export const CHUNK_PX = CELL * CHUNK;

/** Run length: the Ashen King arrives at the end of it. */
export const RUN_SECONDS = 15 * 60;

export const DEPTH = {
  GROUND: -100,
  SCORCH: -90,
  DECOR: -80,
  PROPS: -60,
  TELEGRAPH: -40,
  GEMS: -20,
  PICKUPS: -15,
  ENEMY: 0,
  SHOTS: 4,
  BOSS: 6,
  PLAYER: 10,
  PROJ: 20,
  FX: 30,
  TOP: 40,
} as const;
