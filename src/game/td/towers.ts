import { CHARACTERS, type CharacterDef } from '../data/characters';
import type { BoomKind } from '../core/Fx';

/**
 * Hero towers. Every hero of Ash & Hollow stands on a stone plinth and casts a tower-sized take on the
 * spell they start with in Survivors.
 *
 *  shot    a projectile at the leading enemy in range (optionally homing, splashing or piercing)
 *  spin    hits every enemy in range at once (blades, scythe)
 *  nova    hits every enemy in range and slows them (frost)
 *  chain   lightning that leaps from enemy to enemy
 *  meteor  a burning star falls on the leading enemy after a short delay
 *  cloud   a lingering poison cloud that ticks on whatever walks through it
 */
export type TowerKind = 'shot' | 'spin' | 'nova' | 'chain' | 'meteor' | 'cloud';

export type Track = 'dmg' | 'range' | 'rate';
export const TRACKS: { id: Track; name: string; desc: string }[] = [
  { id: 'dmg', name: 'Damage', desc: '+45% damage' },
  { id: 'range', name: 'Range', desc: '+12% range' },
  { id: 'rate', name: 'Speed', desc: '+14% attack speed' },
];
/** upgrades per track */
export const MAX_RANK = 4;
/**
 * Merging: two towers of the same hero with the same stars become one, a star higher. Each star
 * multiplies damage by PRESTIGE_DMG, and adds attack speed and a little range; the merged tower keeps
 * the better upgrade of each track. Worth about two towers on one tile.
 */
export const MAX_STARS = 4;
export const PRESTIGE_DMG = 1.8;
/** share of the gold spent on a tower that selling it gives back */
export const SELL_BACK = 0.7;

export interface TowerDef {
  id: string;
  char: CharacterDef;
  /** the spell (weapon id in Survivors) whose icon the tower shows */
  spell: string;
  spellName: string;
  kind: TowerKind;
  cost: number;
  dmg: number;
  /** px */
  range: number;
  /** seconds between attacks */
  cd: number;
  /** splash radius (shot, meteor) or cloud radius */
  splash?: number;
  boom?: BoomKind;
  /** projectile: a texture, or a weapon sheet drawn rotated (`weapon-…`) */
  tex?: string;
  /** px per second */
  speed?: number;
  homing?: boolean;
  /** flies through everything in its line (bone spear) */
  pierce?: boolean;
  /** chain jumps */
  jumps?: number;
  /** slow factor and seconds (nova) */
  slow?: [number, number];
  /** extra damage multiplier against bosses */
  bossMul?: number;
  color: number;
  sfx: string;
  blurb: string;
}

const C = (id: string) => CHARACTERS.find((c) => c.id === id)!;

export const TOWERS: TowerDef[] = [
  { id: 'hunter', char: C('hunter'), spell: 'knives', spellName: 'Hunter Knives', kind: 'shot', cost: 50, dmg: 7, range: 84, cd: 0.42, tex: 'weapon-dagger', speed: 320, color: 0xd8d8e8, sfx: 'knife', blurb: 'Cheap and quick. A steady stream of knives.' },
  { id: 'knight', char: C('knight'), spell: 'blades', spellName: 'Spectral Blades', kind: 'spin', cost: 60, dmg: 13, range: 44, cd: 0.8, color: 0x9ad0ff, sfx: 'blade', blurb: 'Swords circle the plinth and cut everything close.' },
  { id: 'pilgrim', char: C('pilgrim'), spell: 'bolt', spellName: 'Soul Bolt', kind: 'shot', cost: 65, dmg: 12, range: 108, cd: 0.75, tex: 'orb', speed: 240, homing: true, color: 0x9ae0ff, sfx: 'bolt', blurb: 'Homing souls. Long reach, never miss.' },
  { id: 'warden', char: C('warden'), spell: 'frost', spellName: 'Frost Nova', kind: 'nova', cost: 75, dmg: 7, range: 54, cd: 1.6, slow: [0.5, 1.8], boom: 'frost', color: 0xa8e0ff, sfx: 'frost', blurb: 'Freezes the road around it: everything walks at half speed.' },
  { id: 'ranger', char: C('ranger'), spell: 'arrows', spellName: 'Elven Arrows', kind: 'shot', cost: 80, dmg: 11, range: 132, cd: 0.6, tex: 'weapon-arrow', speed: 380, color: 0xc8f0a0, sfx: 'bow', blurb: 'The longest bow in the wood.' },
  { id: 'adept', char: C('adept'), spell: 'ember', spellName: 'Ember Orb', kind: 'shot', cost: 85, dmg: 16, range: 92, cd: 1.3, tex: 'fireball', speed: 200, splash: 26, boom: 'fire', color: 0xff9a40, sfx: 'ember', blurb: 'Orbs of living flame that burst on the crowd.' },
  { id: 'plague', char: C('plague'), spell: 'miasma', spellName: 'Miasma', kind: 'cloud', cost: 90, dmg: 6, range: 82, cd: 2.4, splash: 28, color: 0x9ae060, sfx: 'miasma', blurb: 'A poison cloud on the road that eats at whatever walks in.' },
  { id: 'witchhunter', char: C('witchhunter'), spell: 'silver', spellName: 'Silver Bolts', kind: 'shot', cost: 95, dmg: 22, range: 104, cd: 1.0, tex: 'weapon-silver_bolt', speed: 420, bossMul: 1.75, color: 0xe8e8ff, sfx: 'crossbow', blurb: 'Silver for the great souls: +75% damage to bosses.' },
  { id: 'reaper', char: C('reaper'), spell: 'scythe', spellName: "Reaper's Sweep", kind: 'spin', cost: 110, dmg: 32, range: 52, cd: 1.7, color: 0xd0c0a0, sfx: 'sweep', blurb: 'Great slow sweeps that harvest the whole front rank.' },
  { id: 'tempest', char: C('tempest'), spell: 'chain', spellName: 'Chain Lightning', kind: 'chain', cost: 120, dmg: 15, range: 96, cd: 1.1, jumps: 4, color: 0xc8d8ff, sfx: 'zap', blurb: 'Lightning leaps through five of the dead.' },
  { id: 'necro', char: C('necro'), spell: 'bonespear', spellName: 'Bone Spear', kind: 'shot', cost: 130, dmg: 30, range: 112, cd: 1.6, tex: 'weapon-bone_spear', speed: 300, pierce: true, color: 0xe8dcc0, sfx: 'boneSpear', blurb: 'A spear of bone that runs through everything in its line.' },
  { id: 'regent', char: C('regent'), spell: 'meteor', spellName: 'Ashfall', kind: 'meteor', cost: 160, dmg: 58, range: 150, cd: 3.0, splash: 40, boom: 'fire', color: 0xff7a30, sfx: 'explosion', blurb: 'Calls burning stars down on the dead. Huge reach and blast.' },
];

export const towerDef = (id: string) => TOWERS.find((t) => t.id === id)!;

export type Ranks = Record<Track, number>;

/** a tower's numbers at the given upgrade ranks */
export function towerStats(def: TowerDef, r: Ranks, stars = 0) {
  const dmg = def.dmg * (1 + 0.45 * r.dmg) * Math.pow(PRESTIGE_DMG, stars);
  const range = def.range * (1 + 0.12 * r.range) * (1 + 0.05 * stars);
  const cd = def.cd / (1 + 0.14 * r.rate) / (1 + 0.1 * stars);
  // rough damage per second against one target (for the panel)
  const hits = def.kind === 'cloud' ? 6 : def.kind === 'chain' ? 1 + (def.jumps ?? 0) * 0.5 : 1;
  return { dmg, range, cd, dps: (dmg * hits) / cd };
}

export const upgradeCost = (def: TowerDef, rank: number) => Math.round((def.cost * (0.45 + 0.3 * rank)) / 5) * 5;
