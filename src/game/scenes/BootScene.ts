import Phaser from 'phaser';
import { buildBiomeArt } from '../gfx/biomeArt';
import { BOSSES } from '../data/bosses';
import { HELD_WEAPONS, PLAYER_SHEETS } from '../data/characters';
import { ENEMIES } from '../data/enemies';
import { buildTextures } from '../gfx/textures';
import { buildEyeBoss } from '../gfx/eyeboss';

/** Ash & Hollow assets used here (all from public/assets, shared with Survivors and the platformer). */
const PROPS = ['pillar', 'tombstone', 'tombstone_cracked', 'gargoyle', 'coffin', 'bone', 'skull', 'candle', 'torch', 'glow_mushroom'] as const;
/** weapon sheets flown or swung by the towers */
const TOWER_WEAPONS = ['longsword', 'dagger', 'bone_scythe', 'silver_bolt', 'arrow', 'bone_spear'];

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload() {
    const L = this.load;
    const bar = this.add.graphics();
    L.on('progress', (v: number) => {
      const w = this.scale.width;
      const h = this.scale.height;
      bar.clear().fillStyle(0x2a2030).fillRect(w * 0.2, h / 2, w * 0.6, 3).fillStyle(0xe8b860).fillRect(w * 0.2, h / 2, w * 0.6 * v, 3);
    });
    for (const s of PLAYER_SHEETS) L.atlas(s, `assets/sprites/${s}.png`, `assets/sprites/${s}.json`);
    L.json('player-bones', 'assets/sprites/player.bones.json');
    for (const w of new Set([...HELD_WEAPONS, ...TOWER_WEAPONS])) L.atlas(`weapon-${w}`, `assets/sprites/weapon-${w}.png`, `assets/sprites/weapon-${w}.json`);
    for (const k of new Set([...ENEMIES.map((e) => e.key), ...BOSSES.filter((b) => !b.generated).map((b) => b.key)])) L.atlas(k, `assets/sprites/${k}.png`, `assets/sprites/${k}.json`);
    for (const p of PROPS) L.image(`prop:${p}`, `assets/atlas/props/${p}.png`);
  }

  create() {
    buildTextures(this);
    buildBiomeArt(this);
    buildEyeBoss(this);
    for (const s of PLAYER_SHEETS) {
      this.anims.create({ key: `${s}-idle`, frames: this.anims.generateFrameNames(s, { prefix: 'idle', start: 0, end: 1 }), frameRate: 2.5, repeat: -1 });
    }
    this.scene.start('Tower', { attract: true });
  }
}
