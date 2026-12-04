import type { BiomeId } from '../core/Biomes';

/**
 * The maps: two per biome of Ash & Hollow. Each is a 20×11-tile field with its own road.
 *
 * `path` is the road in tiles: the first point is where the dead step on (just off the map, on the
 * side they come from), every next point a corner, the last one the bonfire. Roads only run straight
 * (horizontal or vertical) between corners.
 */
export interface MapDef {
  id: string;
  name: string;
  biome: BiomeId;
  /** the ground the road is laid in, and the bonfire's yard */
  road: BiomeId;
  yard: BiomeId;
  path: [number, number][];
  /** rough difficulty for the map list: 1 = long road, 3 = short */
  danger: 1 | 2 | 3;
  blurb: string;
}

export const BIOME_NAMES: Record<BiomeId, string> = {
  plain: 'The Open Plain',
  grave: 'The Hollow Graveyard',
  wastes: 'The Ashen Wastes',
  mire: 'The Rotting Mire',
  embers: 'The Ember Fields',
  frost: 'The Frozen Reach',
};

export const MAPS: MapDef[] = [
  // ---------------------------------------------------------------- plain
  {
    id: 'ashen-road',
    name: 'The Ashen Road',
    biome: 'plain',
    road: 'wastes',
    yard: 'grave',
    path: [[-1.5, 2], [3, 2], [3, 8], [7, 8], [7, 2], [11, 2], [11, 8], [15, 8], [15, 4], [18, 4]],
    danger: 3,
    blurb: 'A dirt road winds through the plain to the last bonfire.',
  },
  {
    id: 'meadow-hook',
    name: 'Meadow Hook',
    biome: 'plain',
    road: 'wastes',
    yard: 'grave',
    path: [[2, -1.5], [2, 7], [6, 7], [6, 3], [10, 3], [10, 8], [14, 8], [14, 2], [17, 2], [17, 6]],
    danger: 2,
    blurb: 'Down from the northern hills and round the meadows.',
  },
  // ---------------------------------------------------------------- graveyard
  {
    id: 'crypt-rows',
    name: 'Crypt Rows',
    biome: 'grave',
    road: 'mire',
    yard: 'wastes',
    path: [[-1.5, 5], [4, 5], [4, 1], [9, 1], [9, 9], [13, 9], [13, 3], [17, 3], [17, 7]],
    danger: 3,
    blurb: 'A muddy track between the rows of the old crypts.',
  },
  {
    id: 'gravediggers-spiral',
    name: "Gravedigger's Spiral",
    biome: 'grave',
    road: 'mire',
    yard: 'wastes',
    path: [[-1.5, 1], [17, 1], [17, 9], [2, 9], [2, 4], [13, 4], [13, 6], [8, 6]],
    danger: 3,
    blurb: 'The path spirals in to a fire in the heart of the graveyard.',
  },
  // ---------------------------------------------------------------- wastes
  {
    id: 'dune-switchbacks',
    name: 'Dune Switchbacks',
    biome: 'wastes',
    road: 'grave',
    yard: 'grave',
    path: [[-1.5, 8], [5, 8], [5, 2], [10, 2], [10, 7], [14, 7], [14, 3], [18, 3]],
    danger: 1,
    blurb: 'A stone trail zigzags over the dunes.',
  },
  {
    id: 'bone-canyon',
    name: 'Bone Canyon',
    biome: 'wastes',
    road: 'grave',
    yard: 'grave',
    path: [[3, 11.5], [3, 3], [8, 3], [8, 8], [12, 8], [12, 2], [16, 2], [16, 8], [18, 8]],
    danger: 2,
    blurb: 'Up out of the south through a canyon of old bones.',
  },
  // ---------------------------------------------------------------- mire
  {
    id: 'sunken-causeway',
    name: 'Sunken Causeway',
    biome: 'mire',
    road: 'wastes',
    yard: 'grave',
    path: [[-1.5, 4], [6, 4], [6, 8], [11, 8], [11, 5], [14, 5], [14, 2], [18, 2], [18, 6]],
    danger: 2,
    blurb: 'A sand causeway half sunk in the rotting mire.',
  },
  {
    id: 'leech-fen',
    name: 'Leech Fen',
    biome: 'mire',
    road: 'wastes',
    yard: 'grave',
    path: [[-1.5, 7], [2, 7], [2, 2], [6, 2], [6, 7], [10, 7], [10, 2], [14, 2], [14, 7], [17, 7], [17, 4]],
    danger: 3,
    blurb: 'Tight bends through the fen: every tower sees the road twice.',
  },
  // ---------------------------------------------------------------- embers
  {
    id: 'cinder-pass',
    name: 'Cinder Pass',
    biome: 'embers',
    road: 'grave',
    yard: 'wastes',
    path: [[9, -1.5], [9, 3], [3, 3], [3, 8], [15, 8], [15, 3], [12, 3], [12, 5]],
    danger: 2,
    blurb: 'Down from the burning north and back up to a fire in the middle.',
  },
  {
    id: 'obsidian-steps',
    name: 'Obsidian Steps',
    biome: 'embers',
    road: 'grave',
    yard: 'wastes',
    path: [[-1.5, 9], [4, 9], [4, 6], [8, 6], [8, 3], [12, 3], [12, 7], [16, 7], [16, 2], [18, 2]],
    danger: 1,
    blurb: 'Steps of black glass climb over the ember fields.',
  },
  // ---------------------------------------------------------------- frost
  {
    id: 'frozen-reach',
    name: 'The Frozen Reach',
    biome: 'frost',
    road: 'grave',
    yard: 'wastes',
    path: [[-1.5, 3], [5, 3], [5, 7], [9, 7], [9, 4], [13, 4], [13, 8], [17, 8], [17, 3]],
    danger: 2,
    blurb: 'A frozen trail over the snowfields.',
  },
  {
    id: 'glacier-steps',
    name: 'Glacier Steps',
    biome: 'frost',
    road: 'grave',
    yard: 'wastes',
    path: [[16, 11.5], [16, 6], [12, 6], [12, 2], [7, 2], [7, 8], [3, 8], [3, 4]],
    danger: 1,
    blurb: 'Up from the south, the fire burns on the western glacier.',
  },
];

export const mapDef = (id: string | undefined) => MAPS.find((m) => m.id === id) ?? MAPS[0];
