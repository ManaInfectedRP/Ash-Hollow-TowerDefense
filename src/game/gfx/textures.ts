import type Phaser from 'phaser';
import { mulberry32 } from '../rng';

/** Procedural textures: glows, rings, orbs and gems (the ground lives in biomeArt.ts). */
function canvas(scene: Phaser.Scene, key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const tex = scene.textures.createCanvas(key, w, h)!;
  draw(tex.context);
  tex.refresh();
  return tex;
}

function radial(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, stops: [number, string][]) {
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  for (const [o, c] of stops) g.addColorStop(o, c);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
}

export function buildTextures(scene: Phaser.Scene) {
  canvas(scene, 'px', 2, 2, (c) => {
    c.fillStyle = '#fff';
    c.fillRect(0, 0, 2, 2);
  });
  canvas(scene, 'glow', 64, 64, (c) =>
    radial(c, 32, 32, 32, [
      [0, 'rgba(255,255,255,1)'],
      [0.25, 'rgba(255,255,255,0.55)'],
      [0.6, 'rgba(255,255,255,0.14)'],
      [1, 'rgba(255,255,255,0)'],
    ]),
  );
  canvas(scene, 'ring', 128, 128, (c) =>
    radial(c, 64, 64, 64, [
      [0, 'rgba(255,255,255,0)'],
      [0.7, 'rgba(255,255,255,0.05)'],
      [0.88, 'rgba(255,255,255,0.9)'],
      [0.93, 'rgba(255,255,255,1)'],
      [1, 'rgba(255,255,255,0)'],
    ]),
  );
  canvas(scene, 'disc', 128, 128, (c) =>
    radial(c, 64, 64, 64, [
      [0, 'rgba(255,255,255,0.35)'],
      [0.85, 'rgba(255,255,255,0.5)'],
      [0.95, 'rgba(255,255,255,1)'],
      [1, 'rgba(255,255,255,0)'],
    ]),
  );
  canvas(scene, 'smoke', 32, 32, (c) =>
    radial(c, 16, 16, 16, [
      [0, 'rgba(255,255,255,0.8)'],
      [0.6, 'rgba(255,255,255,0.35)'],
      [1, 'rgba(255,255,255,0)'],
    ]),
  );
  canvas(scene, 'scorch', 64, 64, (c) => {
    const rnd = mulberry32(7);
    radial(c, 32, 32, 32, [
      [0, 'rgba(8,4,4,0.85)'],
      [0.55, 'rgba(14,8,6,0.55)'],
      [1, 'rgba(0,0,0,0)'],
    ]);
    c.fillStyle = 'rgba(4,2,2,0.6)';
    for (let i = 0; i < 40; i++) {
      const a = rnd() * Math.PI * 2;
      const d = 10 + rnd() * 18;
      c.fillRect(32 + Math.cos(a) * d, 32 + Math.sin(a) * d, 2, 2);
    }
  });
  canvas(scene, 'shadow', 16, 6, (c) => {
    c.fillStyle = 'rgba(0,0,0,0.55)';
    c.beginPath();
    c.ellipse(8, 3, 8, 3, 0, 0, Math.PI * 2);
    c.fill();
  });
  canvas(scene, 'spark', 7, 7, (c) => {
    c.fillStyle = '#fff';
    c.fillRect(3, 0, 1, 7);
    c.fillRect(0, 3, 7, 1);
    c.fillRect(2, 2, 3, 3);
  });
  canvas(scene, 'orb', 14, 14, (c) => {
    radial(c, 7, 7, 7, [
      [0, '#ffffff'],
      [0.35, '#d8f6ff'],
      [0.6, 'rgba(90,200,255,0.8)'],
      [1, 'rgba(40,90,255,0)'],
    ]);
  });
  canvas(scene, 'fireball', 18, 18, (c) => {
    radial(c, 9, 9, 9, [
      [0, '#fffbe0'],
      [0.3, '#ffd060'],
      [0.6, 'rgba(255,110,20,0.85)'],
      [1, 'rgba(200,30,0,0)'],
    ]);
  });
  canvas(scene, 'eshot', 10, 10, (c) => {
    radial(c, 5, 5, 5, [
      [0, '#ffe6ff'],
      [0.4, '#ff5aa0'],
      [1, 'rgba(120,0,60,0)'],
    ]);
  });
  canvas(scene, 'shard', 4, 6, (c) => {
    c.fillStyle = '#dff6ff';
    c.fillRect(1, 0, 2, 6);
    c.fillRect(0, 2, 4, 2);
  });

  // XP gems: small blue, green, big red (merged)
  const gems = canvas(scene, 'gems', 40, 12, (c) => {
    const gem = (ox: number, w: number, h: number, dark: string, mid: string, light: string) => {
      const cx = ox + 5;
      const top = 6 - h / 2;
      for (let y = 0; y < h; y++) {
        const half = Math.round((y < h / 2 ? y / (h / 2) : (h - 1 - y) / (h / 2)) * (w / 2));
        for (let x = -half; x <= half; x++) {
          c.fillStyle = x < 0 && y < h / 2 ? light : x > 0 || y > h / 2 ? dark : mid;
          c.fillRect(cx + x, top + y, 1, 1);
        }
      }
      c.fillStyle = '#ffffff';
      c.fillRect(cx - 1, top + 2, 1, 1);
    };
    gem(0, 6, 8, '#1d4fb8', '#3c8cff', '#a8dcff');
    gem(10, 6, 9, '#1b8a3c', '#3ed46a', '#b6ffc8');
    gem(20, 8, 11, '#a0142a', '#ff3a52', '#ffc0c8');
    // gold coin
    const rows = ['..xxxx..', '.xyyyyx.', 'xyywwyyx', 'xyywyyyx', 'xyyyyyzx', 'xyyyyzzx', '.xyzzzx.', '..xxxx..'];
    const col: Record<string, string> = { x: '#6a4410', y: '#f0c040', w: '#fff6c0', z: '#c08a20' };
    rows.forEach((r, y) => [...r].forEach((ch, x) => ch !== '.' && ((c.fillStyle = col[ch]), c.fillRect(31 + x, 2 + y, 1, 1))));
  });
  gems.add('g0', 0, 0, 0, 10, 12);
  gems.add('g1', 0, 10, 0, 10, 12);
  gems.add('g2', 0, 20, 0, 10, 12);
  gems.add('coin', 0, 30, 0, 10, 12);

  canvas(scene, 'chest', 16, 14, (c) => {
    c.fillStyle = '#3a210f';
    c.fillRect(1, 3, 14, 10);
    c.fillStyle = '#7a4a1c';
    c.fillRect(2, 4, 12, 8);
    c.fillStyle = '#9a6228';
    c.fillRect(2, 4, 12, 3);
    c.fillStyle = '#e8c050';
    c.fillRect(1, 7, 14, 1);
    c.fillRect(7, 6, 2, 4);
    c.fillRect(1, 3, 1, 10);
    c.fillRect(14, 3, 1, 10);
    c.fillStyle = '#fff3a0';
    c.fillRect(7, 7, 1, 1);
  });

  // the Witch Hunter's iron snare, open and sprung, and a flask of holy water
  const PAL: Record<string, string> = { o: '#110d16', d: '#3a3e4a', m: '#6a7080', l: '#a8aebc', w: '#e8ecf4', c: '#5a3a22', g: '#fff0b0', b: '#9ad0ff', B: '#d8f0ff', v: '#5aa830', V: '#b8f070', r: '#3a2e2c', R: '#5e4c46', p: '#c88a8a', e: '#ff3a30', G: '#7dff9a', s: '#c8c0a8' };
  const grid = (key: string, rows: string[]) =>
    canvas(scene, key, rows[0].length, rows.length, (c) => {
      rows.forEach((row, y) =>
        [...row].forEach((ch, x) => {
          if (ch === '.') return;
          c.fillStyle = PAL[ch];
          c.fillRect(x, y, 1, 1);
        }),
      );
    });
  grid('trap', [
    '..o.o.o.o.o..',
    '.olololololo.',
    'oldddddddddlo',
    'old.......dlo',
    'om..ooooo..mo',
    'om..ocmco..mo',
    'om..ooooo..mo',
    'old.......dlo',
    'oldddddddddlo',
    '.olololololo.',
    '..o.o.o.o.o..',
  ]);
  grid('trap_shut', [
    '.............',
    '.............',
    '..ooooooooo..',
    '.olmlmlmlmlo.',
    'oldddddddddlo',
    'omwlwlwlwlwmo',
    'oldddddddddlo',
    '.olmlmlmlmlo.',
    '..ooooooooo..',
    '.............',
    '.............',
  ]);
  grid('flask', [
    '..ooo..',
    '..oco..',
    '.oolo..',
    'oBwbbo.',
    'obBbbbo',
    'obbbBbo',
    'obbbbbo',
    '.obbbo.',
    '..ooo..',
  ]);
  // the Plague Doctor's flask of blight, and a plague rat (two scurrying frames, facing right)
  grid('blight_flask', [
    '..ooo..',
    '..oco..',
    '.oolo..',
    'oVwvvo.',
    'ovVvvvo',
    'ovvvVvo',
    'ovvvvvo',
    '.ovvvo.',
    '..ooo..',
  ]);
  // the Necromancer's burning skull, facing right
  grid('skull_minion', [
    '..ooooo..',
    '.owwwwwo.',
    'owwwwwwso',
    'owwoGwoGo',
    'owwwwwowo',
    '.owswsoo.',
    '..owowo..',
    '...ooo...',
  ]);
  grid('rat0', [
    '.......oo...',
    '..oooooRpo..',
    '.oRRRRRRReo.',
    'proRRRRRRRRo',
    'p.orrrrrroo.',
    '...oo...oo..',
  ]);
  grid('rat1', [
    '.......oo...',
    '..oooooRpo..',
    '.oRRRRRRReo.',
    '.poRRRRRRRRo',
    'p..orrrrroo.',
    '....oo.oo...',
  ]);
}
