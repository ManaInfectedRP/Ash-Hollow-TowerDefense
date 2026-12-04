import Phaser from 'phaser';
import { bus } from '../bus';
import { TILE } from '../core/Biomes';
import { DamageNumbers } from '../core/DamageNumbers';
import { Fx } from '../core/Fx';
import type { BossDef } from '../data/bosses';
import type { EnemyDef } from '../data/enemies';
import { sfx } from '../systems/Sfx';
import { COLS, MAP_H, MAP_W, ROWS, T, TdMap } from '../td/map';
import { MAPS, mapDef } from '../td/maps';
import { MAX_RANK, MAX_STARS, SELL_BACK, TOWERS, towerDef, towerStats, upgradeCost, type Ranks, type TowerDef, type Track } from '../td/towers';
import { LIVES, START_GOLD, breakAfter, isBossWave, makeWave, waveBonus, type Spawn } from '../td/waves';
import { toLocal } from '../../fakeLandscape';
import { loadBest, saveBest, useTd, type TowerInfo } from '../../stores/td';

interface Bone {
  x: number;
  y: number;
  a: number;
  show: boolean;
}

interface Tower {
  uid: number;
  def: TowerDef;
  i: number;
  j: number;
  /** feet on the plinth */
  x: number;
  y: number;
  ranks: Ranks;
  /** prestige stars from merging */
  stars: number;
  cdT: number;
  kills: number;
  damage: number;
  spent: number;
  facing: number;
  sprite: Phaser.GameObjects.Sprite;
  weapon: Phaser.GameObjects.Image;
  /** the cast glow under the hero */
  aura: Phaser.GameObjects.Image;
  castT: number;
}

interface Enemy {
  uid: number;
  def?: EnemyDef;
  boss?: BossDef;
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Image;
  hp: number;
  max: number;
  speed: number;
  /** px along the path */
  d: number;
  /** fixed offset from the road's middle, so a crowd doesn't walk single file */
  ox: number;
  oy: number;
  x: number;
  y: number;
  hh: number;
  r: number;
  fly: boolean;
  slowT: number;
  slowF: number;
  flashT: number;
  anim: number;
  gold: number;
  leak: number;
  alive: boolean;
}

interface Shot {
  img: Phaser.GameObjects.Image;
  x: number;
  y: number;
  vx: number;
  vy: number;
  speed: number;
  target: Enemy | null;
  tower: Tower;
  dmg: number;
  life: number;
  /** a weapon sheet drawn at its flight angle */
  rotate: boolean;
  hit: Set<number> | null;
}

interface Meteor {
  img: Phaser.GameObjects.Image;
  x0: number;
  y0: number;
  x: number;
  y: number;
  t: number;
  tower: Tower;
  dmg: number;
  r: number;
}

interface Cloud {
  x: number;
  y: number;
  r: number;
  t: number;
  tick: number;
  tower: Tower;
  dmg: number;
}

export interface TowerConfig {
  /** the title screen's demo: preset towers, endless early waves, nothing can be lost */
  attract?: boolean;
  /** which map (maps.ts); the demo picks one at random */
  mapId?: string;
}

/** towers of the title screen's demo, each on the best open spot left for it */
const DEMO = ['regent', 'tempest', 'adept', 'ranger', 'warden', 'necro', 'hunter', 'knight'];

/** One wave's numbers, for balancing (the debug log and the playtest bot). */
export interface WaveLog {
  wave: number;
  spawned: number;
  /** total health that walked on */
  hpIn: number;
  killed: number;
  leaked: number;
  livesLost: number;
  lives: number;
  goldStart: number;
  goldKills: number;
  bonus: number;
  goldEnd: number;
  towers: number;
  /** gold sunk into towers so far (builds + upgrades) */
  invested: number;
  /** damage dealt per tower type */
  dmg: Record<string, number>;
  /** furthest any enemy got along the road (0..1) */
  maxProg: number;
  /** where along the road the kills happened on average (0..1) */
  killProg: number;
  /** seconds from the first spawn to the last enemy gone */
  secs: number;
}

/** a do-nothing stand-in for the effects while the bot plays at full speed */
const NOOP: any = new Proxy(function () {}, { get: () => NOOP, apply: () => NOOP }); // eslint-disable-line @typescript-eslint/no-explicit-any

const STEPS = 72;
const DEBUG = new URLSearchParams(location.search).has('debug');
const frameAt = (ang: number) => `r${(((Math.round((ang * 180) / Math.PI / 5) % STEPS) + STEPS) % STEPS) | 0}`;

/** One defence of the last bonfire (or the title screen's demo of one). */
export class TowerScene extends Phaser.Scene {
  attract = true;
  map!: TdMap;
  fx!: Fx;
  dmgNums!: DamageNumbers;
  private towers: Tower[] = [];
  private enemies: Enemy[] = [];
  private shots: Shot[] = [];
  private meteors: Meteor[] = [];
  private clouds: Cloud[] = [];
  private queue: Spawn[] = [];
  private spawnT = 0;
  private uid = 1;
  private bones!: Record<string, Bone>;
  private bars!: Phaser.GameObjects.Graphics;
  private plinths!: Phaser.GameObjects.Graphics;
  private overlay!: Phaser.GameObjects.Graphics;
  private ghost!: Phaser.GameObjects.Sprite;
  private flame!: Phaser.GameObjects.Image;
  private fireGlow!: Phaser.GameObjects.Image;
  private hover: { i: number; j: number } | null = null;
  private selUid = 0;
  /** the tower waiting to be merged into another (0 = none) */
  private mergeFrom = 0;
  private marks!: Phaser.GameObjects.Graphics;

  // run state
  private gold = 0;
  private lives = LIVES;
  private wave = 0;
  private phase: 'build' | 'wave' | 'over' = 'build';
  private countdown = 0;
  private kills = 0;
  private goldEarned = 0;
  private built = 0;
  private kingFell = false;
  private bossAlive: Enemy | null = null;
  private uiT = 0;
  private clock = 0;
  private tmp = { x: 0, y: 0, dx: 0, dy: 0 };
  private mapId = MAPS[0].id;
  /** the bot plays: no effects, no sounds, no UI */
  quiet = false;
  /** every finished wave of this defence */
  readonly log: WaveLog[] = [];
  private ws: WaveLog | null = null;
  private killProgSum = 0;
  private invested = 0;

  constructor() {
    super('Tower');
  }

  init(data: TowerConfig) {
    this.attract = data?.attract !== false;
    this.mapId = data?.mapId ?? (this.attract ? MAPS[Math.floor(Math.random() * MAPS.length)].id : MAPS[0].id);
    this.log.length = 0;
    this.ws = null;
    this.invested = 0;
    this.quiet = false;
    this.towers = [];
    this.enemies = [];
    this.shots = [];
    this.meteors = [];
    this.clouds = [];
    this.queue = [];
    this.spawnT = 0;
    this.gold = START_GOLD;
    this.lives = LIVES;
    this.wave = 0;
    this.phase = 'build';
    this.countdown = this.attract ? 2 : breakAfter(0);
    this.kills = 0;
    this.goldEarned = 0;
    this.built = 0;
    this.kingFell = false;
    this.bossAlive = null;
    this.selUid = 0;
    this.mergeFrom = 0;
    this.hover = null;
    this.uiT = 0;
    this.clock = 0;
  }

  create() {
    this.map = new TdMap(mapDef(this.mapId));
    this.map.build(this);
    this.fx = new Fx(this);
    this.dmgNums = new DamageNumbers(this);
    this.bones = this.cache.json.get('player-bones') as Record<string, Bone>;
    this.plinths = this.add.graphics().setDepth(-800);
    this.marks = this.add.graphics().setDepth(4900);
    this.overlay = this.add.graphics().setDepth(-700);
    this.bars = this.add.graphics().setDepth(5000);
    this.ghost = this.add.sprite(0, 0, TOWERS[0].char.sheet, 'idle0').setOrigin(0.5, 1).setAlpha(0.6).setVisible(false).setDepth(4000);
    this.buildBonfire();
    this.fit();
    this.scale.on('resize', this.fit, this);

    const st = useTd.getState();
    if (this.attract) {
      for (const id of DEMO) {
        const spot = this.bestSpot(towerDef(id).range);
        if (!spot) break;
        const t = this.placeTower(towerDef(id), spot.i, spot.j, true);
        t.ranks = { dmg: 2, range: 1, rate: 2 };
      }
      this.drawPlinths();
      sfx.playMusic('crypt');
      st.set({ screen: 'title', sel: null, build: null, boss: null, result: null });
    } else {
      sfx.playMusic('hollow');
      st.set({ screen: 'playing', merging: false, sel: null, build: null, boss: null, result: null, speed: 1, maxLives: LIVES, mapId: this.mapId });
      this.banner(mapDef(this.mapId).name);
      this.pushUi();
    }

    // ---- input: DOM pointer events on the canvas (the CSS-rotated fake landscape breaks Phaser's own)
    const canvas = this.game.canvas;
    const toWorld = (e: PointerEvent) => {
      const p = toLocal(e.clientX, e.clientY);
      const gx = ((p.x - canvas.offsetLeft) * this.scale.width) / canvas.offsetWidth;
      const gy = ((p.y - canvas.offsetTop) * this.scale.height) / canvas.offsetHeight;
      return this.cameras.main.getWorldPoint(gx, gy);
    };
    const onMove = (e: PointerEvent) => {
      if (this.attract || e.pointerType !== 'mouse') return;
      const w = toWorld(e);
      this.hover = { i: Math.floor(w.x / TILE), j: Math.floor(w.y / TILE) };
    };
    const onDown = (e: PointerEvent) => {
      if (this.attract) return;
      if (e.button === 2) {
        useTd.getState().set({ build: null });
        this.select(0);
        return;
      }
      const w = toWorld(e);
      this.tap(Math.floor(w.x / TILE), Math.floor(w.y / TILE));
    };
    const onLeave = () => (this.hover = null);
    const noMenu = (e: Event) => e.preventDefault();
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointerleave', onLeave);
    canvas.addEventListener('contextmenu', noMenu);

    const kb = this.input.keyboard;
    const onKey = (e: KeyboardEvent) => {
      if (this.attract) return;
      const s = useTd.getState();
      if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        if (s.screen === 'playing' && (s.build || s.sel || s.merging) && e.key === 'Escape') {
          s.set({ build: null });
          this.select(0);
        } else this.togglePause();
      } else if (s.screen !== 'playing') return;
      else if (e.key === ' ') {
        e.preventDefault();
        this.callWave();
      } else if (/^[1-9]$/.test(e.key) || e.key === '0' || e.key === '-' || e.key === '=') {
        const idx = e.key === '0' ? 9 : e.key === '-' ? 10 : e.key === '=' ? 11 : Number(e.key) - 1;
        const d = TOWERS[idx];
        if (d) {
          this.select(0);
          s.set({ build: s.build === d.id ? null : d.id });
        }
      } else if (s.sel && (e.key === 'q' || e.key === 'w' || e.key === 'e')) this.upgrade(({ q: 'dmg', w: 'range', e: 'rate' } as const)[e.key]);
      else if (s.sel && (e.key === 's' || e.key === 'Delete' || e.key === 'Backspace')) this.sell();
      else if (s.sel && (e.key === 'm' || e.key === 'M')) this.startMerge();
    };
    window.addEventListener('keydown', onKey);

    const onStart = (mapId?: string) => this.scene.restart({ attract: false, mapId: mapId ?? this.mapId });
    const onRetry = () => this.scene.restart({ attract: false, mapId: this.mapId });
    const onQuit = () => {
      useTd.getState().set({ screen: 'title', titleView: 'main', result: null });
      this.scene.restart({ attract: true });
    };
    const onPause = () => this.togglePause(true);
    const onResume = () => this.setScreen('playing');
    const onCall = () => this.callWave();
    const onUpgrade = (t: Track) => this.upgrade(t);
    const onSell = () => this.sell();
    const onDeselect = () => this.select(0);
    const onMerge = () => (this.mergeFrom ? this.cancelMerge() : this.startMerge());
    bus.on('start', onStart);
    bus.on('retry', onRetry);
    bus.on('quit', onQuit);
    bus.on('pause', onPause);
    bus.on('resume', onResume);
    bus.on('call', onCall);
    bus.on('upgrade', onUpgrade);
    bus.on('sell', onSell);
    bus.on('deselect', onDeselect);
    bus.on('merge', onMerge);
    const onHidden = () => document.hidden && this.togglePause(true);
    document.addEventListener('visibilitychange', onHidden);
    // ?debug: poke at the defence from the console
    if (new URLSearchParams(location.search).has('debug')) Object.assign(window, { __td: this });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      bus.off('start', onStart);
      bus.off('retry', onRetry);
      bus.off('quit', onQuit);
      bus.off('pause', onPause);
      bus.off('resume', onResume);
      bus.off('call', onCall);
      bus.off('upgrade', onUpgrade);
      bus.off('sell', onSell);
      bus.off('deselect', onDeselect);
      bus.off('merge', onMerge);
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('keydown', onKey);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointerleave', onLeave);
      canvas.removeEventListener('contextmenu', noMenu);
      this.scale.off('resize', this.fit, this);
      this.map.destroy();
    });
    kb?.addCapture('SPACE');
  }

  /** zoom so the whole map fits the screen, centred */
  private fit() {
    const cam = this.cameras.main;
    const w = this.scale.width;
    const h = this.scale.height;
    cam.setSize(w, h);
    cam.setZoom(Math.min(w / MAP_W, h / MAP_H));
    cam.centerOn(MAP_W / 2, MAP_H / 2);
  }

  private buildBonfire() {
    const x = this.map.baseX;
    const y = this.map.baseY;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const px = x + Math.cos(a) * 13;
      const py = y + Math.sin(a) * 8 + 6;
      this.add.image(px, py, i % 2 ? 'prop:skull' : 'prop:candle').setOrigin(0.5, 1).setDepth(py);
    }
    this.add.image(x, y + 6, 'prop:bone').setDepth(y);
    this.fireGlow = this.add.image(x, y - 4, 'glow').setTint(0xff9a40).setBlendMode(Phaser.BlendModes.ADD).setDepth(y + 1).setScale(2);
    this.flame = this.add.image(x, y - 4, 'fireball').setBlendMode(Phaser.BlendModes.ADD).setDepth(y + 2).setScale(1.4);
  }

  // ------------------------------------------------------------------ flow

  private setScreen(screen: 'playing' | 'paused' | 'over') {
    const st = useTd.getState();
    if (st.screen === screen) return;
    if (screen === 'paused') sfx.duck(true);
    else if (st.screen === 'paused') sfx.duck(false);
    st.set({ screen });
  }

  private togglePause(forceOn = false) {
    if (this.attract || this.phase === 'over') return;
    const s = useTd.getState().screen;
    if (s === 'playing') {
      this.setScreen('paused');
      sfx.menu(true);
    } else if (s === 'paused' && !forceOn) {
      this.setScreen('playing');
      sfx.menu(false);
    }
  }

  banner(text: string, boss = false) {
    if (this.attract) return;
    useTd.getState().set({ banner: { text, id: performance.now(), boss } });
  }

  private callBonus() {
    return this.phase === 'build' && this.wave > 0 ? Math.round(this.countdown * (1 + this.wave * 0.08)) : 0;
  }

  /** send the next wave now, for gold for the time left */
  private callWave() {
    if (this.attract || this.phase !== 'build' || useTd.getState().screen !== 'playing') return;
    const bonus = this.callBonus();
    if (bonus > 0) {
      this.addGold(bonus);
      sfx.coin();
    }
    this.startWave();
  }

  private startWave() {
    this.wave++;
    const n = this.attract ? 1 + ((this.wave - 1) % 8) : this.wave;
    this.queue = makeWave(n);
    this.spawnT = 0.3;
    this.phase = 'wave';
    this.ws = { wave: n, spawned: 0, hpIn: 0, killed: 0, leaked: 0, livesLost: 0, lives: this.lives, goldStart: this.gold, goldKills: 0, bonus: 0, goldEnd: 0, towers: this.towers.length, invested: this.invested, dmg: {}, maxProg: 0, killProg: 0, secs: this.clock };
    this.killProgSum = 0;
    if (isBossWave(n)) {
      const b = this.queue.find((s) => s.boss)!.boss!;
      this.banner(`Wave ${n} · ${b.name}`, true);
    } else this.banner(`Wave ${n}`);
    if (!this.attract) sfx.charge();
    this.pushUi();
  }

  private endWave() {
    this.phase = 'build';
    this.countdown = this.attract ? 4 : breakAfter(this.wave);
    if (this.attract) return;
    const bonus = waveBonus(this.wave);
    this.addGold(bonus);
    this.closeLog(bonus);
    sfx.chest();
    this.banner(`Wave ${this.wave} held · +${bonus} gold`);
    this.pushUi();
  }

  /** finish this wave's log line (and print it with ?debug) */
  private closeLog(bonus: number) {
    const w = this.ws;
    if (!w) return;
    w.bonus = bonus;
    w.goldEnd = this.gold;
    w.lives = this.lives;
    w.killProg = w.killed ? this.killProgSum / w.killed : 0;
    w.secs = Math.round(this.clock - w.secs);
    w.hpIn = Math.round(w.hpIn);
    for (const k in w.dmg) w.dmg[k] = Math.round(w.dmg[k]);
    this.log.push(w);
    this.ws = null;
    if (DEBUG && !this.quiet) {
      const top = Object.entries(w.dmg)
        .sort((a, b) => b[1] - a[1])
        .map(([k, v]) => `${k} ${v}`)
        .join(', ');
      console.log(
        `[td] wave ${w.wave}: ${w.killed}/${w.spawned} killed, ${w.leaked} leaked (-${w.livesLost} lives, ${w.lives} left) · hp in ${w.hpIn} · furthest ${Math.round(w.maxProg * 100)}%, kills at ${Math.round(w.killProg * 100)}% · gold ${w.goldStart} → ${w.goldEnd} (+${w.goldKills} kills, +${w.bonus} bonus) · ${w.towers} towers, ${w.invested} invested · ${w.secs}s · dmg: ${top}`,
      );
    }
  }

  private addGold(n: number) {
    this.gold += n;
    this.goldEarned += n;
  }

  private gameOver() {
    if (this.phase === 'over') return;
    this.phase = 'over';
    this.closeLog(0);
    if (this.quiet) return;
    const best = loadBest(this.mapId);
    const newBest = this.wave > best;
    if (newBest) saveBest(this.mapId, this.wave);
    sfx.death();
    sfx.playMusic(null);
    this.flame.setVisible(false);
    this.fireGlow.setAlpha(0.15);
    this.fx.explosion(this.map.baseX, this.map.baseY, 40, 'dark');
    useTd.getState().set({
      screen: 'over',
      sel: null,
      build: null,
      boss: null,
      lives: 0,
      result: { mapId: this.mapId, wave: this.wave, kills: this.kills, best: Math.max(best, this.wave), newBest, built: this.built, goldEarned: this.goldEarned, kingFell: this.kingFell },
    });
  }

  // ------------------------------------------------------------------ towers

  private canBuild(i: number, j: number) {
    return this.map.tileAt(i, j) === T.Grass && !this.towers.some((t) => t.i === i && t.j === j);
  }

  private tap(i: number, j: number) {
    const st = useTd.getState();
    if (st.screen !== 'playing') return;
    const t = this.towers.find((x) => x.i === i && x.j === j);
    if (this.mergeFrom) {
      const a = this.towers.find((x) => x.uid === this.mergeFrom);
      if (a && t && this.partners(a).includes(t)) {
        this.mergeFrom = 0;
        st.set({ merging: false });
        this.merge(a, t);
        this.select(t.uid);
        this.pushUi();
      } else this.select(t ? t.uid : 0);
      return;
    }
    if (st.build) {
      if (t) {
        st.set({ build: null });
        this.select(t.uid);
        return;
      }
      const def = towerDef(st.build);
      if (!this.canBuild(i, j)) {
        if (i >= 0 && j >= 0 && i < COLS && j < ROWS) this.fx.flash((i + 0.5) * TILE, (j + 0.5) * TILE, 6, 18, 0xff3030, 0.25, 0.6);
        return;
      }
      if (this.gold < def.cost) {
        sfx.menu(false);
        this.banner('Not enough gold');
        return;
      }
      this.buildAt(def, i, j);
      // keep building the same hero while it is affordable (mouse); a touch build picks once
      if (this.gold < def.cost) st.set({ build: null });
      this.pushUi();
      return;
    }
    this.select(t ? t.uid : 0);
  }

  /** pay for and raise a tower (no checks) */
  private buildAt(def: TowerDef, i: number, j: number) {
    this.gold -= def.cost;
    this.invested += def.cost;
    const nt = this.placeTower(def, i, j);
    this.built++;
    sfx.pickup();
    this.fx.ring(nt.x, nt.y - 10, 4, 30, def.color, 0.4, 0.9);
    this.fx.embers.explode(10, nt.x, nt.y - 4);
    return nt;
  }

  /** the open tile that sees the most road within `range` */
  bestSpot(range: number) {
    let best: { i: number; j: number; c: number } | null = null;
    for (let j = 0; j < ROWS; j++)
      for (let i = 0; i < COLS; i++) {
        if (!this.canBuild(i, j)) continue;
        const c = this.map.coverage(i, j, range);
        if (!best || c > best.c) best = { i, j, c };
      }
    return best;
  }

  private placeTower(def: TowerDef, i: number, j: number, demo = false): Tower {
    const x = (i + 0.5) * TILE;
    const y = (j + 0.5) * TILE + 9;
    const sprite = this.add.sprite(x, y, def.char.sheet, 'idle0').setOrigin(0.5, 1).setDepth(y);
    sprite.play({ key: `${def.char.sheet}-idle`, startFrame: Math.floor(Math.random() * 2) });
    const weapon = this.add.image(x, y, `weapon-${def.char.held}`, 'r0').setDepth(y + 0.5);
    const aura = this.add.image(x, y - 10, 'glow').setTint(def.color).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setDepth(y - 0.5);
    const t: Tower = { uid: this.uid++, def, i, j, x, y, ranks: { dmg: 0, range: 0, rate: 0 }, stars: 0, cdT: demo ? Math.random() : 0.3, kills: 0, damage: 0, spent: def.cost, facing: 1, sprite, weapon, aura, castT: 0 };
    this.towers.push(t);
    this.drawPlinths();
    return t;
  }

  private drawPlinths() {
    const g = this.plinths.clear();
    for (const t of this.towers) {
      g.fillStyle(0x000000, 0.35).fillEllipse(t.x, t.y + 1, 30, 13);
      g.fillStyle(0x2a2430, 1).fillEllipse(t.x, t.y - 1, 26, 11);
      g.fillStyle(0x4a4250, 1).fillEllipse(t.x, t.y - 2, 22, 8);
      // the rim shows how far the tower is upgraded: stone, bronze, silver, gold, and a glow when maxed
      const total = t.ranks.dmg + t.ranks.range + t.ranks.rate;
      const tier = total === 0 ? 0 : total <= 4 ? 1 : total <= 8 ? 2 : total < MAX_RANK * 3 ? 3 : 4;
      const rim = [t.def.color, 0xb07040, 0xd0d8e8, 0xffd25a, 0xffe9a8][tier];
      if (tier === 4) g.lineStyle(3, 0xffc040, 0.35).strokeEllipse(t.x, t.y - 2, 25, 10);
      g.lineStyle(tier ? 1.5 : 1, rim, tier ? 0.95 : 0.5).strokeEllipse(t.x, t.y - 2, 22, 8);
    }
    // prestige stars over the merged heroes
    const m = this.marks.clear();
    for (const t of this.towers) {
      t.sprite.setScale(1 + 0.08 * t.stars);
      for (let k = 0; k < t.stars; k++) this.star(m, t.x - ((t.stars - 1) * 7) / 2 + k * 7, t.y - 30 - t.stars * 2, 3.2);
    }
  }

  private star(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number) {
    const pts: Phaser.Types.Math.Vector2Like[] = [];
    for (let k = 0; k < 10; k++) {
      const a = -Math.PI / 2 + (k * Math.PI) / 5;
      const rr = k % 2 ? r * 0.45 : r;
      pts.push({ x: x + Math.cos(a) * rr, y: y + Math.sin(a) * rr });
    }
    g.fillStyle(0x000000, 0.7).fillCircle(x, y + 0.5, r + 0.5);
    g.fillStyle(0xffd25a, 1).fillPoints(pts, true);
  }

  /** towers that `t` could merge with */
  private partners(t: Tower) {
    return this.towers.filter((o) => o !== t && o.def.id === t.def.id && o.stars === t.stars && t.stars < MAX_STARS);
  }

  /** `a` steps into `b`: one tower, a star higher, keeping the better upgrades and all the gold paid */
  private merge(a: Tower, b: Tower) {
    b.stars++;
    for (const tr of ['dmg', 'range', 'rate'] as Track[]) b.ranks[tr] = Math.max(a.ranks[tr], b.ranks[tr]);
    b.spent += a.spent;
    b.kills += a.kills;
    b.damage += a.damage;
    this.fx.bolt(a.x, a.y - 12, b.x, b.y - 12, 0xffd25a, 2, 0.35);
    this.fx.ring(b.x, b.y - 12, 6, 44, 0xffd25a, 0.6, 1);
    this.fx.flash(b.x, b.y - 12, 8, 40, 0xfff0b0, 0.4, 0.9);
    this.fx.embers.explode(16, b.x, b.y - 12);
    sfx.levelUp();
    sfx.chest();
    a.sprite.destroy();
    a.weapon.destroy();
    a.aura.destroy();
    this.towers.splice(this.towers.indexOf(a), 1);
    this.drawPlinths();
    if (!this.quiet) this.banner(`${b.def.char.name} ${'★'.repeat(b.stars)}`);
  }

  private startMerge() {
    const t = this.towers.find((x) => x.uid === this.selUid);
    if (!t || this.phase === 'over' || !this.partners(t).length) return;
    this.mergeFrom = t.uid;
    sfx.menu(true);
    useTd.getState().set({ merging: true });
  }

  private cancelMerge() {
    if (!this.mergeFrom) return;
    this.mergeFrom = 0;
    useTd.getState().set({ merging: false });
  }

  private select(uid: number) {
    this.cancelMerge();
    this.selUid = uid;
    if (uid) sfx.menu(true);
    this.pushSel();
  }

  private info(t: Tower): TowerInfo {
    const s = towerStats(t.def, t.ranks, t.stars);
    return { uid: t.uid, defId: t.def.id, ranks: { ...t.ranks }, stars: t.stars, canMerge: this.partners(t).length > 0, kills: t.kills, damage: Math.round(t.damage), spent: t.spent, sell: Math.floor(t.spent * SELL_BACK), ...s };
  }

  private pushSel() {
    const t = this.towers.find((x) => x.uid === this.selUid);
    useTd.getState().set({ sel: t ? this.info(t) : null });
  }

  private upgrade(track: Track) {
    const t = this.towers.find((x) => x.uid === this.selUid);
    if (!t || this.phase === 'over') return;
    const r = t.ranks[track];
    if (r >= MAX_RANK) return;
    const cost = upgradeCost(t.def, r);
    if (this.gold < cost) {
      sfx.menu(false);
      return;
    }
    this.gold -= cost;
    this.invested += cost;
    t.spent += cost;
    t.ranks[track]++;
    sfx.levelUp();
    this.fx.ring(t.x, t.y - 10, 6, 34, 0xffe080, 0.5, 1);
    this.fx.embers.explode(8, t.x, t.y - 10);
    this.drawPlinths();
    this.pushSel();
    this.pushUi();
  }

  private sell() {
    const k = this.towers.findIndex((x) => x.uid === this.selUid);
    if (k < 0 || this.phase === 'over') return;
    const t = this.towers[k];
    this.gold += Math.floor(t.spent * SELL_BACK);
    sfx.coin();
    this.fx.flash(t.x, t.y - 10, 6, 26, 0xffd25a, 0.4, 0.9);
    t.sprite.destroy();
    t.weapon.destroy();
    t.aura.destroy();
    this.towers.splice(k, 1);
    this.drawPlinths();
    this.select(0);
    this.pushUi();
  }

  /** the held weapon on the hero's weapon bone (as in Survivors) */
  private placeWeapon(t: Tower) {
    const s = t.sprite;
    const b = this.bones[s.frame.name];
    if (!b?.show) {
      t.weapon.setVisible(false);
      return;
    }
    const ch = t.def.char;
    const lx = b.x + 0.5 - s.frame.width / 2 + (ch.holdForward ?? 0);
    const a = ch.holdAngle === undefined ? b.a : ch.holdAngle + (b.a - 70) * 0.15;
    const idx = (((Math.round(a / 5) % 72) + 72) % 72) | 0;
    t.weapon
      .setFrame(`r${idx}`)
      .setPosition(s.x + lx * t.facing, s.y - s.frame.height + b.y + 0.5)
      .setScale(t.facing, 1)
      .setVisible(true);
  }

  // ------------------------------------------------------------------ enemies

  private spawn(s: Spawn) {
    const boss = s.boss;
    const key = boss ? boss.key : s.enemy!.key;
    const sprite = this.add.sprite(-100, -100, key, 'walk0').setOrigin(0.5, 1);
    const shadow = this.add.image(-100, -100, 'shadow').setAlpha(0.6);
    const r = boss ? boss.r : s.enemy!.r;
    shadow.setScale((r / 7) * 1.1, (r / 7) * 0.9);
    const spread = boss ? 0 : 7;
    const e: Enemy = {
      uid: this.uid++,
      def: s.enemy,
      boss,
      sprite,
      shadow,
      hp: s.hp * this.map.hpScale,
      max: s.hp * this.map.hpScale,
      speed: s.speed,
      d: 0,
      ox: (Math.random() - 0.5) * 2 * spread,
      oy: (Math.random() - 0.5) * 2 * spread,
      x: 0,
      y: 0,
      hh: boss ? boss.hh : s.enemy!.hh,
      r,
      fly: !!s.enemy?.fly,
      slowT: 0,
      slowF: 1,
      flashT: -1,
      anim: Math.random() * 4,
      gold: s.gold,
      leak: s.leak,
      alive: true,
    };
    this.enemies.push(e);
    if (this.ws) {
      this.ws.spawned++;
      this.ws.hpIn += e.max;
    }
    if (boss) {
      this.bossAlive = e;
      sfx.roar();
      sfx.playMusic('boss');
      this.fx.shake(0.3);
    }
  }

  private damage(e: Enemy, amt: number, t: Tower) {
    if (!e.alive) return;
    if (e.boss && t.def.bossMul) amt *= t.def.bossMul;
    const dealt = Math.min(amt, e.hp);
    e.hp -= amt;
    t.damage += dealt;
    if (this.ws) this.ws.dmg[t.def.id] = (this.ws.dmg[t.def.id] ?? 0) + dealt;
    // a short blink, not a steady glow when a whole battery fires at one target
    if (e.flashT <= -0.08) e.flashT = 0.06;
    if (useTd.getState().showDmg) {
      if (e.boss) this.dmgNums.boss(e.x, e.y - e.hh - 6, amt);
      else this.dmgNums.enemy(e.x, e.y - e.hh - 2, amt, t.def.dmg);
    }
    if (e.hp <= 0) this.kill(e, t);
  }

  private kill(e: Enemy, t: Tower | null) {
    if (!e.alive) return;
    e.alive = false;
    if (t) t.kills++;
    this.kills++;
    if (this.ws) {
      this.ws.killed++;
      this.ws.goldKills += e.gold;
      this.killProgSum += e.d / this.map.length;
    }
    if (!this.attract) {
      this.addGold(e.gold);
      if (useTd.getState().showDmg) this.dmgNums.gold(e.x + 6, e.y - e.hh - 8, e.gold);
    }
    this.fx.death(e.x, e.y);
    sfx.enemyDie();
    if (e.boss) {
      this.fx.explosion(e.x, e.y, 60, 'fire');
      sfx.explosion(true);
      sfx.playMusic('hollow');
      this.bossAlive = null;
      useTd.getState().set({ boss: null });
      if (e.boss.final && !this.attract) {
        this.kingFell = true;
        sfx.victory();
        this.banner('The Ashen King has fallen!', true);
      } else this.banner(`${e.boss.name} is slain · +${e.gold} gold`, true);
    }
    e.sprite.destroy();
    e.shadow.destroy();
  }

  private leak(e: Enemy) {
    e.alive = false;
    e.sprite.destroy();
    e.shadow.destroy();
    if (e.boss) {
      this.bossAlive = null;
      useTd.getState().set({ boss: null });
      sfx.playMusic('hollow');
    }
    this.fx.flash(this.map.baseX, this.map.baseY - 6, 8, 40, 0xff3030, 0.35, 0.8);
    this.fx.embers.explode(12, this.map.baseX, this.map.baseY - 6);
    if (this.attract) return;
    this.lives = Math.max(0, this.lives - e.leak);
    if (this.ws) {
      this.ws.leaked++;
      this.ws.livesLost += e.leak;
    }
    sfx.hurt();
    this.fx.shake(e.boss ? 0.6 : 0.2);
    this.pushUi();
    if (this.lives <= 0) this.gameOver();
  }

  /** the enemy furthest along the road within range of (x, y) */
  private first(x: number, y: number, range: number, skip?: Set<number>) {
    let best: Enemy | null = null;
    const r2 = range * range;
    for (const e of this.enemies) {
      if (!e.alive || e.d < 8 || (skip && skip.has(e.uid))) continue;
      const dx = e.x - x;
      const dy = e.y - y;
      if (dx * dx + dy * dy > r2) continue;
      if (!best || e.d > best.d) best = e;
    }
    return best;
  }

  private inRange(x: number, y: number, r: number, f: (e: Enemy) => void) {
    const r2 = r * r;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const dx = e.x - x;
      const dy = e.y - y;
      if (dx * dx + dy * dy <= r2 + e.r * e.r) f(e);
    }
  }

  // ------------------------------------------------------------------ attacks

  private attack(t: Tower) {
    const def = t.def;
    const s = towerStats(def, t.ranks, t.stars);
    const ax = t.x;
    const ay = t.y - 10;
    const target = this.first(ax, ay, s.range);
    if (!target) return false;
    t.facing = target.x < t.x ? -1 : 1;
    t.castT = 0.25;
    (sfx as unknown as Record<string, (big?: boolean) => void>)[def.sfx]?.(false);
    switch (def.kind) {
      case 'shot': {
        const a = Math.atan2(target.y - target.hh * 0.5 - ay, target.x - ax);
        const sp = def.speed ?? 260;
        const rotate = !!def.tex?.startsWith('weapon-');
        const img = rotate ? this.add.image(ax, ay, def.tex!, frameAt(a)) : this.add.image(ax, ay, def.tex!).setBlendMode(Phaser.BlendModes.ADD);
        img.setDepth(4500);
        if (def.tex === 'orb') img.setTint(def.color);
        this.shots.push({
          img,
          x: ax,
          y: ay,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          speed: sp,
          target: def.pierce ? null : target,
          tower: t,
          dmg: s.dmg,
          life: def.pierce ? (s.range * 1.3) / sp : 2,
          rotate,
          hit: def.pierce ? new Set() : null,
        });
        break;
      }
      case 'spin': {
        // swords (or the scythe) sweep once round the plinth, cutting all in range
        const tex = def.id === 'reaper' ? 'weapon-bone_scythe' : 'weapon-longsword';
        const n = def.id === 'reaper' ? 1 : 3;
        const rad = s.range * 0.75;
        const imgs = this.quiet ? [] : Array.from({ length: n }, () => this.add.image(ax, ay, tex, 'r0').setDepth(4400));
        const a0 = Math.random() * Math.PI * 2;
        this.tweens.addCounter({
          from: 0,
          to: 1,
          duration: 320,
          onUpdate: (tw) => {
            const k = tw.getValue() ?? 0;
            imgs.forEach((img, i) => {
              const a = a0 + k * Math.PI * 2 + (i / n) * Math.PI * 2;
              img.setPosition(ax + Math.cos(a) * rad, ay + Math.sin(a) * rad * 0.7).setFrame(frameAt(a + Math.PI / 2)).setAlpha(1 - k * 0.6);
            });
          },
          onComplete: () => imgs.forEach((i) => i.destroy()),
        });
        this.fx.ring(ax, ay, rad * 0.4, s.range, def.color, 0.3, 0.55);
        this.inRange(ax, ay, s.range, (e) => this.damage(e, s.dmg, t));
        break;
      }
      case 'nova': {
        this.fx.ring(ax, ay, 6, s.range, def.color, 0.4, 0.9);
        this.fx.flash(ax, ay, 6, s.range * 0.8, def.color, 0.3, 0.5);
        this.fx.frostE.explode(14, ax, ay);
        const [f, sec] = def.slow!;
        this.inRange(ax, ay, s.range, (e) => {
          e.slowF = e.boss ? Math.max(f, 0.7) : f;
          e.slowT = sec;
          this.damage(e, s.dmg, t);
        });
        break;
      }
      case 'chain': {
        const hit = new Set<number>();
        let from = { x: ax, y: ay - 4 };
        let cur: Enemy | null = target;
        let dmg = s.dmg;
        for (let k = 0; k <= (def.jumps ?? 0) && cur; k++) {
          hit.add(cur.uid);
          const to = { x: cur.x, y: cur.y - cur.hh * 0.5 };
          this.fx.bolt(from.x, from.y, to.x, to.y, def.color, 2, 0.2);
          this.fx.sparks.explode(3, to.x, to.y);
          this.damage(cur, dmg, t);
          dmg *= 0.85;
          from = to;
          cur = this.nearest(to.x, to.y, 64, hit);
        }
        break;
      }
      case 'meteor': {
        const img = this.add.image(target.x + 50, target.y - 170, 'fireball').setBlendMode(Phaser.BlendModes.ADD).setScale(1.8).setDepth(4600);
        this.meteors.push({ img, x0: target.x + 50, y0: target.y - 170, x: target.x, y: target.y, t: 0, tower: t, dmg: s.dmg, r: def.splash ?? 36 });
        this.fx.decal(target.x, target.y, def.splash ?? 36, 0xff5020, 0.55, 0.35, 0.1);
        break;
      }
      case 'cloud': {
        this.clouds.push({ x: target.x, y: target.y, r: def.splash ?? 26, t: 0, tick: 0, tower: t, dmg: s.dmg });
        this.fx.decal(target.x, target.y, def.splash ?? 26, 0x60c040, 3, 0.4, 0);
        this.fx.venomE.explode(10, target.x, target.y);
        break;
      }
    }
    return true;
  }

  private nearest(x: number, y: number, r: number, skip: Set<number>) {
    let best: Enemy | null = null;
    let bd = r * r;
    for (const e of this.enemies) {
      if (!e.alive || skip.has(e.uid)) continue;
      const d = (e.x - x) ** 2 + (e.y - y) ** 2;
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    return best;
  }

  private splash(x: number, y: number, r: number, dmg: number, t: Tower) {
    this.inRange(x, y, r, (e) => this.damage(e, dmg, t));
  }

  // ------------------------------------------------------------------ update

  update(_time: number, deltaMs: number) {
    const st = useTd.getState();
    const dtReal = Math.min(0.05, deltaMs / 1000);
    this.fx.update(dtReal);
    this.dmgNums.update(dtReal);
    this.dmgNums.enabled = st.showDmg;
    const flick = 1 + Math.sin(this.time.now / 77) * 0.08 + Math.sin(this.time.now / 137) * 0.06;
    if (this.phase !== 'over') {
      this.flame.setScale(1.4 * flick, 1.6 * flick);
      this.fireGlow.setScale(2 * flick);
      if (Math.random() < 0.3) this.fx.embers.emitParticleAt(this.map.baseX + (Math.random() - 0.5) * 8, this.map.baseY - 10, 1);
    }
    const paused = !this.attract && st.screen !== 'playing';
    if (!paused) {
      const steps = this.attract ? 1 : st.speed;
      for (let k = 0; k < steps && this.phase !== 'over'; k++) this.step(dtReal);
    }
    this.draw();
    if (!this.attract) {
      this.uiT -= dtReal;
      if (this.uiT <= 0) {
        this.uiT = 0.1;
        this.pushUi();
        if (this.selUid) this.pushSel();
      }
    }
  }

  private step(dt: number) {
    this.clock += dt;
    // ---- waves
    if (this.phase === 'build') {
      this.countdown -= dt;
      if (this.countdown <= 0) this.startWave();
    } else if (this.phase === 'wave') {
      if (this.queue.length) {
        this.spawnT -= dt;
        while (this.queue.length && this.spawnT <= 0) {
          const s = this.queue.shift()!;
          this.spawn(s);
          this.spawnT += this.queue[0]?.gap ?? 0;
        }
      } else if (!this.enemies.length) this.endWave();
    }

    // ---- enemies walk the road
    const p = this.tmp;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (e.slowT > 0) e.slowT -= dt;
      const sp = e.speed * (e.slowT > 0 ? e.slowF : 1);
      e.d += sp * dt;
      if (this.ws && e.d / this.map.length > this.ws.maxProg) this.ws.maxProg = Math.min(1, e.d / this.map.length);
      if (e.d >= this.map.length) {
        this.leak(e);
        continue;
      }
      this.map.at(e.d, p);
      e.x = p.x + e.ox;
      e.y = p.y + e.oy + (e.fly ? Math.sin(this.clock * 4 + e.uid) * 2 - 4 : 0);
      e.anim += dt * (sp / 6);
      if (e.flashT > -1) e.flashT -= dt;
      const s = e.sprite;
      if (Math.abs(p.dx) > 0.2) s.setFlipX(p.dx < 0);
      const fr = e.flashT > 0 && !e.boss ? 'hurt' : `walk${(e.anim | 0) & 3}`;
      if (s.frame.name !== fr) s.setFrame(fr);
      s.setPosition(Math.round(e.x), Math.round(e.y + e.hh)).setDepth(e.y + e.hh);
      if (e.flashT > 0) s.setTint(0xffa8a0);
      else if (e.slowT > 0) s.setTint(0x9ad8ff);
      else s.clearTint();
      e.shadow.setPosition(e.x, e.y + e.hh - 1).setDepth(e.y + e.hh - 1);
    }
    if (this.enemies.some((e) => !e.alive)) this.enemies = this.enemies.filter((e) => e.alive);

    // ---- towers
    for (const t of this.towers) {
      t.cdT -= dt;
      if (t.cdT <= 0) {
        if (this.attack(t)) t.cdT = towerStats(t.def, t.ranks, t.stars).cd;
        else t.cdT = 0.1;
      }
      if (t.castT > 0) t.castT -= dt;
    }

    // ---- shots
    for (let k = this.shots.length - 1; k >= 0; k--) {
      const s = this.shots[k];
      s.life -= dt;
      const tg = s.target;
      if (tg && tg.alive) {
        // steer straight at the target (homing for every shot that has one: towers don't miss)
        const a = Math.atan2(tg.y - tg.hh * 0.5 - s.y, tg.x - s.x);
        s.vx = Math.cos(a) * s.speed;
        s.vy = Math.sin(a) * s.speed;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.img.setPosition(s.x, s.y);
      if (s.rotate) s.img.setFrame(frameAt(Math.atan2(s.vy, s.vx)));
      let done = s.life <= 0;
      const def = s.tower.def;
      if (s.hit) {
        // a piercing spear: everything it passes through
        this.inRange(s.x, s.y + 4, 6, (e) => {
          if (s.hit!.has(e.uid)) return;
          s.hit!.add(e.uid);
          this.damage(e, s.dmg, s.tower);
          this.fx.hitSpark(e.x, e.y);
        });
      } else if (tg && tg.alive) {
        if ((tg.x - s.x) ** 2 + (tg.y - tg.hh * 0.5 - s.y) ** 2 < (tg.r + 3) ** 2) {
          done = true;
          if (def.splash) {
            this.fx.explosion(s.x, s.y, def.splash, def.boom ?? 'fire', false);
            this.splash(s.x, s.y + 4, def.splash, s.dmg, s.tower);
          } else {
            this.damage(tg, s.dmg, s.tower);
            this.fx.hitSpark(s.x, s.y);
          }
        }
      } else if (!tg?.alive) {
        // the target died on the way: burst where it was (splash) or fizzle
        if (def.splash) {
          this.fx.explosion(s.x, s.y, def.splash * 0.8, def.boom ?? 'fire', false);
          this.splash(s.x, s.y, def.splash, s.dmg, s.tower);
        }
        done = true;
      }
      if (done) {
        s.img.destroy();
        this.shots.splice(k, 1);
      }
    }

    // ---- meteors
    for (let k = this.meteors.length - 1; k >= 0; k--) {
      const m = this.meteors[k];
      m.t += dt / 0.55;
      const q = Math.min(1, m.t);
      m.img.setPosition(m.x0 + (m.x - m.x0) * q, m.y0 + (m.y - m.y0) * q * q);
      if (Math.random() < 0.6) this.fx.embers.emitParticleAt(m.img.x, m.img.y, 1);
      if (m.t >= 1) {
        m.img.destroy();
        this.meteors.splice(k, 1);
        this.fx.explosion(m.x, m.y, m.r, 'fire');
        sfx.explosion(false);
        this.splash(m.x, m.y, m.r, m.dmg, m.tower);
      }
    }

    // ---- poison clouds
    for (let k = this.clouds.length - 1; k >= 0; k--) {
      const c = this.clouds[k];
      c.t += dt;
      c.tick -= dt;
      if (Math.random() < 0.5) this.fx.venomE.emitParticleAt(c.x + (Math.random() - 0.5) * c.r * 1.6, c.y + (Math.random() - 0.5) * c.r, 1);
      if (c.tick <= 0) {
        c.tick = 0.5;
        this.splash(c.x, c.y, c.r, c.dmg, c.tower);
      }
      if (c.t >= 3) this.clouds.splice(k, 1);
    }
  }

  private draw() {
    // heroes: face their last target, glow while casting, the weapon on the bone rig
    for (const t of this.towers) {
      t.sprite.setFlipX(t.facing < 0);
      t.aura.setAlpha(Math.max(0, t.castT) * 2.4);
      this.placeWeapon(t);
    }
    // health bars over hurt enemies
    const b = this.bars.clear();
    for (const e of this.enemies) {
      if (!e.alive || e.hp >= e.max || e.boss) continue;
      const w = Math.max(10, e.r * 2);
      const x = Math.round(e.x - w / 2);
      const y = Math.round(e.y - e.hh * 2 - 4);
      b.fillStyle(0x000000, 0.75).fillRect(x - 1, y - 1, w + 2, 4);
      b.fillStyle(0x5a0d14, 1).fillRect(x, y, w, 2);
      b.fillStyle(0xe02838, 1).fillRect(x, y, Math.max(1, Math.round((w * e.hp) / e.max)), 2);
    }

    // build overlay: free tiles, the hovered tile, the selected tower's range
    const g = this.overlay.clear();
    if (this.attract) return;
    const st = useTd.getState();
    this.ghost.setVisible(false);
    if (st.build && st.screen === 'playing') {
      const def = towerDef(st.build);
      for (let j = 0; j < ROWS; j++)
        for (let i = 0; i < COLS; i++)
          if (this.canBuild(i, j)) {
            g.fillStyle(0xffe9a8, 0.07).fillRect(i * TILE + 2, j * TILE + 2, TILE - 4, TILE - 4);
            g.lineStyle(1, 0xffe9a8, 0.18).strokeRect(i * TILE + 2.5, j * TILE + 2.5, TILE - 5, TILE - 5);
          }
      const h = this.hover;
      if (h && h.i >= 0 && h.j >= 0 && h.i < COLS && h.j < ROWS) {
        const ok = this.canBuild(h.i, h.j) && this.gold >= def.cost;
        const cx = (h.i + 0.5) * TILE;
        const cy = (h.j + 0.5) * TILE;
        g.fillStyle(ok ? 0x60ff80 : 0xff4040, 0.18).fillRect(h.i * TILE, h.j * TILE, TILE, TILE);
        g.lineStyle(1, ok ? 0x80ff90 : 0xff5050, 0.6).strokeCircle(cx, cy - 1, def.range);
        g.fillStyle(ok ? 0x80ff90 : 0xff5050, 0.06).fillCircle(cx, cy - 1, def.range);
        if (this.canBuild(h.i, h.j)) {
          this.ghost.setTexture(def.char.sheet, 'idle0').setPosition(cx, cy + 9).setVisible(true).setTint(ok ? 0xffffff : 0xff8080);
        }
      }
    }
    const t = this.towers.find((x) => x.uid === this.selUid);
    if (t && this.mergeFrom === t.uid) {
      const pulse = 0.55 + 0.35 * Math.sin(this.time.now / 120);
      for (const o of this.partners(t)) {
        g.fillStyle(0xffd25a, 0.16 * pulse).fillRect(o.i * TILE, o.j * TILE, TILE, TILE);
        g.lineStyle(1.5, 0xffd25a, pulse).strokeRect(o.i * TILE + 1, o.j * TILE + 1, TILE - 2, TILE - 2);
      }
    }
    if (t) {
      const s = towerStats(t.def, t.ranks, t.stars);
      g.lineStyle(1, 0xffe9a8, 0.75).strokeCircle(t.x, t.y - 10, s.range);
      g.fillStyle(0xffe9a8, 0.07).fillCircle(t.x, t.y - 10, s.range);
      g.lineStyle(1, 0xffd25a, 0.9).strokeRect(t.i * TILE + 1.5, t.j * TILE + 1.5, TILE - 3, TILE - 3);
    }
  }

  // ------------------------------------------------------------------ playtest bot

  /**
   * Balance playtest (?debug, from the console: `await __td.simulate({ waves: 40 })`). A bot plays this
   * defence at full speed, every wave to the end with no early calls, like a careful player: it keeps
   * raising towers from a mixed roster on the best open spots, and once it has enough of them it puts
   * the gold into upgrades. Returns the wave log.
   */
  async simulate(opt: { waves?: number; roster?: string[]; perTower?: number; maxTowers?: number } = {}) {
    const maxWave = opt.waves ?? 60;
    const roster = opt.roster ?? ['hunter', 'adept', 'warden', 'ranger', 'tempest', 'pilgrim', 'plague', 'witchhunter', 'reaper', 'necro', 'regent', 'knight'];
    const wasMuted = sfx.muted;
    sfx.setMuted(true);
    this.quiet = true;
    this.fx = NOOP;
    this.dmgNums = NOOP;
    let next = 0;
    let botT = 0;
    const dt = 1 / 30;
    const bot = () => {
      for (let guard = 0; guard < 40; guard++) {
        // more towers as the waves go on, then upgrades
        const want = Math.min(opt.maxTowers ?? 30, 3 + Math.floor(this.wave / (opt.perTower ?? 2)));
        const def = towerDef(roster[next % roster.length]);
        if (this.towers.length < want) {
          if (this.gold < def.cost) return;
          const spot = this.bestSpot(def.range);
          if (!spot) return;
          this.buildAt(def, spot.i, spot.j);
          next++;
          continue;
        }
        let pick: { t: Tower; tr: Track; c: number } | null = null;
        for (const t of this.towers)
          for (const tr of ['dmg', 'rate', 'range'] as Track[]) {
            if (t.ranks[tr] >= MAX_RANK) continue;
            const c = upgradeCost(t.def, t.ranks[tr]) * (tr === 'range' ? 1.6 : 1);
            if (!pick || c < pick.c) pick = { t, tr, c };
          }
        if (!pick) {
          const sp = this.bestSpot(def.range);
          if (sp) {
            if (this.gold < def.cost) return;
            this.buildAt(def, sp.i, sp.j);
            next++;
            continue;
          }
          // no room left: merge a pair of twins to free a tile
          const a = this.towers.find((t) => this.partners(t).length);
          if (!a) return;
          this.merge(a, this.partners(a)[0]);
          continue;
        }
        if (this.gold < upgradeCost(pick.t.def, pick.t.ranks[pick.tr])) return;
        this.selUid = pick.t.uid;
        this.upgrade(pick.tr);
        this.selUid = 0;
      }
    };
    const t0 = performance.now();
    const over = () => this.phase === 'over';
    while (!over() && !(this.phase === 'build' && this.wave >= maxWave)) {
      for (let k = 0; k < 3000 && !over(); k++) {
        botT -= dt;
        if (botT <= 0) {
          botT = 2;
          bot();
        }
        this.step(dt);
        if (this.phase === 'build' && this.wave >= maxWave) break;
      }
      await new Promise((r) => setTimeout(r, 0));
    }
    sfx.setMuted(wasMuted);
    useTd.getState().set({ sel: null });
    const L = [...this.log];
    console.log(`[td] bot on ${this.mapId}: reached wave ${this.wave}${this.phase === 'over' ? ' (fell)' : ''}, ${this.lives} lives left, ${Math.round((performance.now() - t0) / 1000)}s`);
    return L;
  }

  private pushUi() {
    if (this.quiet) return;
    if (this.attract || this.phase === 'over') return;
    const boss = this.bossAlive;
    useTd.getState().set({
      gold: this.gold,
      lives: this.lives,
      wave: this.wave,
      phase: this.phase === 'wave' ? 'wave' : 'build',
      countdown: this.countdown,
      callBonus: this.callBonus(),
      kills: this.kills,
      left: this.queue.length + this.enemies.length,
      boss: boss ? { name: boss.boss!.name, hp: Math.max(0, boss.hp), max: boss.max } : null,
    });
  }
}

