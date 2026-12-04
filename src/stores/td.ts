import { create } from 'zustand';
import type { Ranks } from '../game/td/towers';

export type Screen = 'title' | 'playing' | 'paused' | 'over';
export type TitleView = 'main' | 'maps' | 'howto' | 'settings';

/** the tower the player tapped (the upgrade / sell panel) */
export interface TowerInfo {
  uid: number;
  defId: string;
  ranks: Ranks;
  /** prestige stars from merging */
  stars: number;
  /** another tower of this hero with the same stars stands somewhere (a merge is possible) */
  canMerge: boolean;
  kills: number;
  damage: number;
  spent: number;
  sell: number;
  dmg: number;
  range: number;
  cd: number;
  dps: number;
}

export interface Result {
  mapId: string;
  wave: number;
  kills: number;
  best: number;
  newBest: boolean;
  built: number;
  goldEarned: number;
  /** the Ashen King fell on this defence */
  kingFell: boolean;
}

interface TdState {
  screen: Screen;
  /** the map being defended (or last picked) */
  mapId: string;
  titleView: TitleView;
  gold: number;
  lives: number;
  maxLives: number;
  /** the last wave sent (0 before the first) */
  wave: number;
  /** 'build': the break between waves, 'wave': the dead are on the road */
  phase: 'build' | 'wave';
  /** seconds until the next wave (in the build phase) */
  countdown: number;
  /** gold for calling the next wave now */
  callBonus: number;
  kills: number;
  /** enemies still to come or on the road this wave */
  left: number;
  speed: 1 | 2 | 3;
  /** the hero tower picked in the build bar */
  build: string | null;
  sel: TowerInfo | null;
  /** waiting for the second tower of a merge */
  merging: boolean;
  boss: { name: string; hp: number; max: number } | null;
  banner: { text: string; id: number; boss?: boolean } | null;
  result: Result | null;
  showDmg: boolean;
  setShowDmg: (on: boolean) => void;
  set: (p: Partial<TdState>) => void;
}

const DMG_KEY = 'ash-td-dmgnums';
const BEST_KEY = 'ash-td-best-';

/** the best wave reached on a map */
export const loadBest = (mapId: string) => {
  try {
    return Number(localStorage.getItem(BEST_KEY + mapId)) || 0;
  } catch {
    return 0;
  }
};
export const saveBest = (mapId: string, n: number) => {
  try {
    localStorage.setItem(BEST_KEY + mapId, String(n));
  } catch {
    /* private mode */
  }
};

export const useTd = create<TdState>((set) => ({
  screen: 'title',
  titleView: 'main',
  mapId: (() => {
    try {
      return localStorage.getItem('ash-td-map') ?? 'ashen-road';
    } catch {
      return 'ashen-road';
    }
  })(),
  gold: 0,
  lives: 20,
  maxLives: 20,
  wave: 0,
  phase: 'build',
  countdown: 0,
  callBonus: 0,
  kills: 0,
  left: 0,
  speed: 1,
  build: null,
  sel: null,
  merging: false,
  boss: null,
  banner: null,
  result: null,
  showDmg: (() => {
    try {
      return localStorage.getItem(DMG_KEY) !== '0';
    } catch {
      return true;
    }
  })(),
  setShowDmg: (on) => {
    try {
      localStorage.setItem(DMG_KEY, on ? '1' : '0');
    } catch {
      /* private mode */
    }
    set({ showDmg: on });
  },
  set: (p) => set(p),
}));
