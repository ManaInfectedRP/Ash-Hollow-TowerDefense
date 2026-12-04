/** Great souls that walk into the horde on a schedule. Frames come from the original boss sheets. */
export interface BossDef {
  id: string;
  key: string;
  name: string;
  /** spawn time in seconds */
  at: number;
  hp: number;
  speed: number;
  dmg: number;
  r: number;
  hh: number;
  windF: string;
  strikeF: string;
  /** radius of the telegraphed slam */
  slamR: number;
  /** minion summoned in its summon attack */
  minion: string;
  final?: boolean;
  /** sprite drawn in code at boot (gfx/eyeboss.ts) instead of loaded */
  generated?: boolean;
  /** a boss with its own behaviour class */
  kind?: 'eye';
  /** signature attack, in rotation with slam / dash / summon */
  sig?: BossSig;
}

export type BossSig = 'leap' | 'bonerain' | 'spit' | 'frostnova' | 'meteors';

export const BOSSES: BossDef[] = [
  { id: 'warden', key: 'warden', name: 'The Hollow Warden', at: 180, hp: 2200, speed: 36, dmg: 18, r: 16, hh: 24, windF: 'slamW', strikeF: 'slamS', slamR: 70, minion: 'hollow', sig: 'leap' },
  { id: 'shepherd', key: 'shepherd', name: 'The Bone Shepherd', at: 360, hp: 6500, speed: 40, dmg: 22, r: 14, hh: 24, windF: 'sweepW', strikeF: 'sweepS', slamR: 80, minion: 'mummy', sig: 'bonerain' },
  { id: 'eye', key: 'eyeboss', name: 'The Unblinking Eye', at: 450, hp: 9000, speed: 40, dmg: 24, r: 17, hh: 52, windF: 'wind', strikeF: 'strike', slamR: 0, minion: 'skywisp', generated: true, kind: 'eye' },
  { id: 'colossus', key: 'colossus', name: 'The Mire Colossus', at: 540, hp: 14000, speed: 30, dmg: 28, r: 18, hh: 28, windF: 'waveW', strikeF: 'waveS', slamR: 96, minion: 'cloudslime', sig: 'spit' },
  { id: 'matriarch', key: 'matriarch', name: 'The Frost Matriarch', at: 720, hp: 24000, speed: 44, dmg: 30, r: 15, hh: 32, windF: 'thrustW', strikeF: 'thrustS', slamR: 90, minion: 'maiden', sig: 'frostnova' },
  { id: 'king', key: 'king', name: 'The Ashen King', at: 900, hp: 60000, speed: 42, dmg: 36, r: 16, hh: 26, windF: 'slamW', strikeF: 'slamS', slamR: 110, minion: 'knight', final: true, sig: 'meteors' },
];
