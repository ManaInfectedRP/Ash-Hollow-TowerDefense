import type Phaser from 'phaser';
import { mulberry32 } from '../rng';

/**
 * The Unblinking Eye, drawn in code as pixel art (the original sheets come from the platformer's
 * sprite tools, which this project doesn't carry).
 *
 * 'eyeboss'   80×80 frames: walk0..3 (tentacles writhing), idle0, wind (veins blazing, tentacles
 *             raised), strike (tentacles flared), hurt, dead (eyelid shut, tentacles limp).
 *             Eye centre at (40, 28) in the frame.
 * 'eye-iris'  16×16 frames: iris (slit pupil), wide (dilated, for wind-ups). Drawn separately so
 *             the eye can follow the player.
 * 'eye-tendril' 14×44: one tentacle bursting out of the ground.
 */
const FW = 80;
const FH = 80;
const CX = 40;
const CY = 28;

type Ctx = CanvasRenderingContext2D;

function dot(c: Ctx, x: number, y: number, col: string) {
  c.fillStyle = col;
  c.fillRect(Math.round(x), Math.round(y), 1, 1);
}

/** crisp filled circle */
function disc(c: Ctx, cx: number, cy: number, r: number, col: string) {
  c.fillStyle = col;
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++)
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r) c.fillRect(x, y, 1, 1);
}

interface Pose {
  /** writhing phase */
  phase: number;
  /** 0 = hanging, 1 = raised / spread out */
  spread: number;
  /** straight and taut (strike) */
  taut: boolean;
  limp: boolean;
}

const TENTACLES = 7;

function tentacle(c: Ctx, ox: number, i: number, pose: Pose, pass: 'outline' | 'fill') {
  // roots along the underside of the socket
  const k = i / (TENTACLES - 1); // 0..1 left to right
  const a = Math.PI * (0.18 + 0.64 * k); // underside arc
  const bx = ox + CX + Math.cos(a) * 15;
  const by = CY + Math.sin(a) * 11 + 6;
  // which way it leans: the same side its root sits on (left roots fan left)
  const side = Math.cos(a) * 0.6; // about -0.5 .. 0.5
  const len = (pose.limp ? 34 : 24) + (1 - Math.abs(side) * 2) * 10;
  const N = 26;
  for (let s = 0; s <= N; s++) {
    const t = s / N;
    let dx: number;
    let dy: number;
    if (pose.limp) {
      dx = side * 6 * t;
      dy = len * t;
    } else {
      const outward = side * (1 + pose.spread * 1.6) * len * t;
      const down = len * t * (1 - pose.spread * 0.55);
      const curl = pose.spread * Math.sin(t * 2.2) * side * 10;
      const wave = pose.taut ? 0 : Math.sin(pose.phase + t * 4 + i * 1.7) * 4.5 * t;
      dx = outward + curl + wave;
      dy = down - pose.spread * Math.sin(t * 3) * 6;
    }
    const x = bx + dx;
    const y = by + dy;
    const w = 2.3 * (1 - t) + 0.6;
    if (pass === 'outline') disc(c, x, y, w + 1, '#2a040c');
    else {
      disc(c, x, y, w, '#a81424');
      if (w > 1.1) dot(c, x - w * 0.4, y - w * 0.4, '#e8485a');
      // suckers on the inner side
      if (s % 4 === 2 && w > 1.2) dot(c, x + (side < 0 ? w * 0.6 : -w * 0.6), y + 0.5, '#ffb0b8');
    }
  }
}

function drawEye(c: Ctx, ox: number, pose: Pose, mood: 'calm' | 'angry' | 'closed') {
  // tentacles behind the body
  for (let i = 0; i < TENTACLES; i++) tentacle(c, ox, i, pose, 'outline');
  for (let i = 0; i < TENTACLES; i++) tentacle(c, ox, i, pose, 'fill');

  // the fleshy socket mass
  const rnd = mulberry32(99);
  disc(c, ox + CX, CY + 3, 21, '#1e040c');
  for (let i = 0; i < 9; i++) {
    const a = rnd() * Math.PI * 2;
    disc(c, ox + CX + Math.cos(a) * 15, CY + 3 + Math.sin(a) * 12, 5 + rnd() * 3, '#1e040c');
  }
  disc(c, ox + CX, CY + 3, 20, '#4a0e1e');
  for (let i = 0; i < 9; i++) {
    const a = rnd() * Math.PI * 2;
    disc(c, ox + CX + Math.cos(a) * 14, CY + 3 + Math.sin(a) * 11, 4 + rnd() * 3, i % 3 ? '#5a1426' : '#6e1c30');
  }

  // the eyeball
  const R = 15;
  disc(c, ox + CX, CY, R + 1, '#2a0a10');
  if (mood === 'closed') {
    // shut: a heavy lid with a seam
    disc(c, ox + CX, CY, R, '#6a1a2c');
    disc(c, ox + CX - 4, CY - 5, 6, '#7e2436');
    for (let x = -R + 2; x <= R - 2; x++) dot(c, ox + CX + x, CY + 2 + Math.round((x * x) / 40), '#1e040c');
    return;
  }
  for (let y = -R; y <= R; y++)
    for (let x = -R; x <= R; x++) {
      const d = Math.hypot(x + 0.5, y + 0.5);
      if (d > R) continue;
      // lit from the top-left
      const shade = (x + y) / (R * 2) + (d / R) * 0.5;
      const col = shade < 0 ? '#f4ebe0' : shade < 0.35 ? '#e2d2c2' : shade < 0.6 ? '#c8ae9c' : '#a0806e';
      dot(c, ox + CX + x, CY + y, col);
    }
  // veins crawling in from the rim
  const vr = mulberry32(7);
  const veins = mood === 'angry' ? 14 : 9;
  for (let v = 0; v < veins; v++) {
    const a = vr() * Math.PI * 2;
    let x = Math.cos(a) * (R - 1);
    let y = Math.sin(a) * (R - 1);
    const steps = 4 + Math.floor(vr() * (mood === 'angry' ? 7 : 4));
    for (let s = 0; s < steps; s++) {
      dot(c, ox + CX + x, CY + y, mood === 'angry' ? '#ff2a3a' : '#b0202c');
      x -= Math.cos(a) * 1.1 + (vr() - 0.5) * 1.6;
      y -= Math.sin(a) * 1.1 + (vr() - 0.5) * 1.6;
    }
  }
  // wet highlight
  disc(c, ox + CX - 6, CY - 7, 2.2, '#ffffff');
  dot(c, ox + CX - 3, CY - 9, '#ffffff');
}

function canvas(scene: Phaser.Scene, key: string, w: number, h: number, draw: (c: Ctx) => void) {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const tex = scene.textures.createCanvas(key, w, h)!;
  draw(tex.context);
  return tex;
}

export function buildEyeBoss(scene: Phaser.Scene) {
  const frames: [string, Pose, 'calm' | 'angry' | 'closed'][] = [
    ['walk0', { phase: 0, spread: 0, taut: false, limp: false }, 'calm'],
    ['walk1', { phase: Math.PI / 2, spread: 0.05, taut: false, limp: false }, 'calm'],
    ['walk2', { phase: Math.PI, spread: 0, taut: false, limp: false }, 'calm'],
    ['walk3', { phase: (Math.PI * 3) / 2, spread: 0.05, taut: false, limp: false }, 'calm'],
    ['idle0', { phase: 0, spread: 0, taut: false, limp: false }, 'calm'],
    ['wind', { phase: 0.6, spread: 0.85, taut: false, limp: false }, 'angry'],
    ['strike', { phase: 0, spread: 1, taut: true, limp: false }, 'angry'],
    ['hurt', { phase: 1, spread: 0.3, taut: false, limp: false }, 'angry'],
    ['dead', { phase: 0, spread: 0, taut: false, limp: true }, 'closed'],
  ];
  const tex = canvas(scene, 'eyeboss', FW * frames.length, FH, (c) => frames.forEach(([, pose, mood], i) => drawEye(c, i * FW, pose, mood)));
  frames.forEach(([name], i) => tex.add(name, 0, i * FW, 0, FW, FH));
  tex.refresh();

  // the iris: a slit pupil, and a dilated one for wind-ups
  const iris = canvas(scene, 'eye-iris', 32, 16, (c) => {
    for (const [ox, wide] of [
      [0, false],
      [16, true],
    ] as const) {
      disc(c, ox + 8, 8, 7, '#3a0408');
      disc(c, ox + 8, 8, 6, '#b81424');
      disc(c, ox + 8, 8, 4.2, '#e83a2a');
      disc(c, ox + 8, 8, 2.6, '#ffa040');
      if (wide) disc(c, ox + 8, 8, 3.6, '#0a0204');
      else for (let y = -5; y <= 5; y++) for (let x = -1; x <= 0; x++) if (Math.abs(y) < 5 || x === 0) dot(c, ox + 8 + x, 8 + y, '#0a0204');
      dot(c, ox + 5, 5, '#ffffff');
      dot(c, ox + 6, 5, '#ffe0d0');
    }
  });
  iris.add('iris', 0, 0, 0, 16, 16);
  iris.add('wide', 0, 16, 0, 16, 16);
  iris.refresh();

  // a tendril bursting up out of the ground
  const ten = canvas(scene, 'eye-tendril', 14, 44, (c) => {
    for (const pass of ['outline', 'fill'] as const)
      for (let s = 0; s <= 30; s++) {
        const t = s / 30; // 0 = ground, 1 = tip
        const x = 7 + Math.sin(t * 3.2) * 2.5 * t;
        const y = 42 - t * 40;
        const w = 3.2 * (1 - t) + 0.6;
        if (pass === 'outline') disc(c, x, y, w + 1, '#2a040c');
        else {
          disc(c, x, y, w, '#a81424');
          if (w > 1.1) dot(c, x - w * 0.4, y - w * 0.3, '#e8485a');
          if (s % 5 === 3 && w > 1.3) dot(c, x + w * 0.6, y, '#ffb0b8');
        }
      }
  });
  ten.refresh();
}
