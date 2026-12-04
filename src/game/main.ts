import Phaser from 'phaser';
import { BASE } from './constants';
import { BootScene } from './scenes/BootScene';
import { TowerScene } from './scenes/TowerScene';
import { useTd } from '../stores/td';
import { sfx } from './systems/Sfx';
import { bus } from './bus';

// Phaser sizes and centres the canvas from getBoundingClientRect(), which is the on-screen box – rotated
// when the app fakes landscape (see fakeLandscape.ts). Use the elements' own layout sizes instead.
type ScaleInternals = {
  parent?: HTMLElement;
  parentSize: Phaser.Structs.Size;
  canvas: HTMLCanvasElement;
  autoCenter: number;
};
const scaleProto = Phaser.Scale.ScaleManager.prototype as unknown as {
  getParentBounds: () => boolean;
  updateCenter: () => void;
};
scaleProto.getParentBounds = function (this: ScaleInternals) {
  if (!this.parent) return false;
  const w = this.parent.clientWidth;
  const h = this.parent.clientHeight;
  if (this.parentSize.width === w && this.parentSize.height === h) return false;
  this.parentSize.setSize(w, h);
  return true;
};
scaleProto.updateCenter = function (this: ScaleInternals) {
  if (this.autoCenter !== Phaser.Scale.CENTER_BOTH) return; // the only mode this game uses
  const { style, offsetWidth, offsetHeight } = this.canvas;
  style.marginLeft = `${Math.floor((this.parentSize.width - offsetWidth) / 2)}px`;
  style.marginTop = `${Math.floor((this.parentSize.height - offsetHeight) / 2)}px`;
};

/**
 * The shorter screen side is always BASE game pixels; the longer one follows the aspect, so the game
 * fills landscape monitors and phones held either way.
 */
function gameSize(parent: HTMLElement): [number, number] {
  const w = parent.clientWidth || window.innerWidth;
  const h = parent.clientHeight || window.innerHeight;
  const even = (n: number) => Math.round(n / 2) * 2;
  if (w >= h) return [even(Phaser.Math.Clamp((BASE * w) / h, BASE, 900)), BASE];
  return [BASE, even(Phaser.Math.Clamp((BASE * h) / w, BASE, 820))];
}

export function createGame(parent: HTMLElement) {
  const [w, h] = gameSize(parent);
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    width: w,
    height: h,
    pixelArt: true,
    roundPixels: true,
    backgroundColor: '#0b090d',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    fps: { smoothStep: true },
    scene: [BootScene, TowerScene],
  });
  let settle = 0;
  const onResize = () => {
    const fit = () => game.scale.setGameSize(...gameSize(parent));
    fit();
    clearTimeout(settle);
    settle = window.setTimeout(() => {
      fit();
      game.scale.refresh();
    }, 300);
  };
  window.addEventListener('resize', onResize);
  // a page that boots hidden (screen off, background tab) can end up with a 0×0 canvas – re-fit on show
  const onVisible = () => {
    if (!document.hidden) {
      onResize();
      game.scale.refresh();
    }
  };
  document.addEventListener('visibilitychange', onVisible);
  game.events.once(Phaser.Core.Events.DESTROY, () => {
    window.removeEventListener('resize', onResize);
    document.removeEventListener('visibilitychange', onVisible);
    clearTimeout(settle);
  });
  // ?debug exposes hooks for poking at the game from the browser console
  if (new URLSearchParams(location.search).has('debug')) Object.assign(window, { __tdgame: { game, store: useTd, sfx, bus } });
  return game;
}
