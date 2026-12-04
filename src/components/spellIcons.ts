/**
 * Spell icons: 16×16 pixel art drawn in code, each showing what the spell does (the item atlas only
 * has weapons and gear). Rendered once to data URLs and used by <Icon id="spell:<id>">.
 */
type C = CanvasRenderingContext2D;
const N = 16;

function px(c: C, x: number, y: number, col: string) {
  x = Math.round(x);
  y = Math.round(y);
  if (x < 0 || y < 0 || x >= N || y >= N) return;
  c.fillStyle = col;
  c.fillRect(x, y, 1, 1);
}
function line(c: C, x0: number, y0: number, x1: number, y1: number, col: string) {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= steps; i++) px(c, x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps, col);
}
function disc(c: C, cx: number, cy: number, r: number, col: string) {
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r) px(c, x, y, col);
}
/** a circle outline, optionally drawn only every `dash` steps around */
function ring(c: C, cx: number, cy: number, r: number, col: string, from = 0, to = Math.PI * 2, dash = 0) {
  const steps = Math.ceil(r * 8);
  for (let i = 0; i <= steps; i++) {
    if (dash && Math.floor(i / dash) % 2) continue;
    const a = from + ((to - from) * i) / steps;
    px(c, cx - 0.5 + Math.cos(a) * r, cy - 0.5 + Math.sin(a) * r, col);
  }
}
function erase(c: C, cx: number, cy: number, r: number) {
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r) c.clearRect(x, y, 1, 1);
}
/** a 1px dark outline around everything drawn, so icons read on any background */
function outline(c: C, col = '#0b0810') {
  const img = c.getImageData(0, 0, N, N);
  const a = (x: number, y: number) => (x < 0 || y < 0 || x >= N || y >= N ? 0 : img.data[(y * N + x) * 4 + 3]);
  const marks: [number, number][] = [];
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) if (a(x, y) === 0 && (a(x + 1, y) || a(x - 1, y) || a(x, y + 1) || a(x, y - 1))) marks.push([x, y]);
  for (const [x, y] of marks) px(c, x, y, col);
}

const DRAW: Record<string, (c: C) => void> = {
  // a homing soul: blue orb with a comet tail
  bolt(c) {
    for (let i = 0; i < 7; i++) {
      px(c, 2 + i, 13 - i, i < 3 ? '#2a5aa8' : '#4a90e0');
      px(c, 3 + i, 13 - i, i < 3 ? '#1e3e78' : '#2a5aa8');
    }
    disc(c, 10.5, 5.5, 3.4, '#4aa8ff');
    disc(c, 10.5, 5.5, 2.2, '#bfe8ff');
    px(c, 9, 4, '#ffffff');
    px(c, 14, 10, '#bfe8ff');
    px(c, 4, 4, '#9ad0ff');
  },
  // a fireball
  ember(c) {
    px(c, 3, 12, '#b02810');
    px(c, 4, 11, '#ff6a1a');
    px(c, 3, 11, '#ff6a1a');
    px(c, 5, 11, '#b02810');
    px(c, 4, 12, '#b02810');
    px(c, 5, 10, '#ffa030');
    disc(c, 9.5, 6.5, 4.6, '#b02810');
    disc(c, 9.5, 6.5, 3.7, '#ff6a1a');
    disc(c, 10, 6, 2.4, '#ffc040');
    disc(c, 10.3, 5.7, 1.2, '#fff3c0');
    px(c, 2, 7, '#ffa030');
    px(c, 13, 13, '#ff6a1a');
  },
  // swords circling a centre
  blades(c) {
    ring(c, 8, 8, 6.2, '#4a8ad0', 0, Math.PI * 2, 2);
    disc(c, 8, 8, 1.4, '#9ad0ff');
    for (const deg of [-60, 60, 180]) {
      const a = (deg * Math.PI) / 180;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      for (let t = 3; t <= 7; t++) px(c, 7.5 + ca * t, 7.5 + sa * t, t === 7 ? '#ffffff' : '#dfeefc');
      px(c, 7.5 + ca * 3 - sa, 7.5 + sa * 3 + ca, '#c0a050');
      px(c, 7.5 + ca * 3 + sa, 7.5 + sa * 3 - ca, '#c0a050');
    }
  },
  // a spinning axe with its return arc
  axes(c) {
    ring(c, 8, 8, 6.8, '#ffa060', Math.PI * 0.55, Math.PI * 1.25, 1);
    px(c, 2, 11, '#ffa060');
    px(c, 1, 10, '#ffa060');
    line(c, 4, 12, 10, 6, '#7a4a20');
    disc(c, 11, 5, 3.4, '#c8d0d8');
    disc(c, 11.5, 4.5, 2, '#e8eef4');
    erase(c, 8.6, 7.6, 1.8);
    line(c, 4, 12, 10, 6, '#7a4a20');
  },
  // three thrown knives with speed lines
  knives(c) {
    const knife = (x: number, y: number) => {
      px(c, x, y, '#6a4020');
      px(c, x + 1, y, '#6a4020');
      for (let i = 2; i < 6; i++) px(c, x + i, y, '#dfe8f0');
      px(c, x + 6, y, '#ffffff');
      px(c, x - 2, y, '#5a6a80');
      px(c, x - 4, y, '#3a4a60');
    };
    knife(6, 4);
    knife(8, 8);
    knife(5, 12);
  },
  // a snowflake
  frost(c) {
    line(c, 8, 1, 8, 14, '#bfe8ff');
    line(c, 2, 4, 14, 11, '#bfe8ff');
    line(c, 2, 11, 14, 4, '#bfe8ff');
    for (const [x, y] of [
      [7, 2],
      [9, 2],
      [7, 13],
      [9, 13],
      [3, 3],
      [13, 12],
      [3, 12],
      [13, 3],
    ])
      px(c, x, y, '#7ac8ff');
    disc(c, 8.5, 7.5, 1.6, '#ffffff');
  },
  // a storm cloud and its bolt
  storm(c) {
    disc(c, 5, 6, 3.2, '#4a5068');
    disc(c, 9.5, 4.8, 3.8, '#4a5068');
    disc(c, 12.5, 6.5, 2.7, '#4a5068');
    disc(c, 9, 4, 2, '#7a8098');
    disc(c, 5, 5.3, 1.6, '#6a7088');
    const bolt: [number, number][] = [
      [9, 8],
      [7, 11],
      [10, 11],
      [7, 15],
    ];
    for (let i = 0; i < bolt.length - 1; i++) {
      line(c, bolt[i][0], bolt[i][1], bolt[i + 1][0], bolt[i + 1][1], '#ffe860');
      line(c, bolt[i][0] + 1, bolt[i][1], bolt[i + 1][0] + 1, bolt[i + 1][1], '#fff8c0');
    }
  },
  // a burning star coming down: a thick fiery trail into a glowing rock
  meteor(c) {
    for (let i = 0; i < 9; i++) {
      const col = i < 3 ? '#8a1a0a' : i < 6 ? '#e04a10' : '#ff9a20';
      for (let w = -1; w <= 1; w++) px(c, i + 1 + w, i + 1 - w, w === 0 && i > 4 ? '#ffd060' : col);
    }
    disc(c, 11, 11, 3.9, '#ff7a1a');
    disc(c, 11, 11, 2.9, '#ffd060');
    disc(c, 11.4, 11.4, 1.7, '#fff6d0');
    px(c, 15, 9, '#ffa030');
    px(c, 9, 15, '#ffa030');
    px(c, 15, 14, '#ff6a1a');
  },
  // a holy circle on the ground with pillars of light rising from it
  aura(c) {
    for (const [x, top] of [
      [3, 5],
      [6, 2],
      [9, 2],
      [12, 5],
    ] as const)
      for (let y = top; y < 11; y++) px(c, x, y, y < top + 2 ? '#fff9d8' : '#ffe890');
    for (let x = 1; x < 15; x++) {
      const t = (x - 7.5) / 6.5;
      const h = Math.sqrt(Math.max(0, 1 - t * t)) * 2.6;
      for (let y = Math.ceil(11 - h); y <= Math.floor(11 + h); y++) px(c, x, y, '#b08a20');
      px(c, x, 11 - h, '#ffd060');
      px(c, x, 11 + h, '#ffd060');
    }
    disc(c, 8, 11.5, 1.6, '#fff6c0');
  },
  // a bolt jumping between three bodies
  chain(c) {
    const nodes: [number, number][] = [
      [2, 12],
      [8, 3],
      [14, 11],
    ];
    const zig = (a: [number, number], b: [number, number]) => {
      const m: [number, number] = [(a[0] + b[0]) / 2 + 1.5, (a[1] + b[1]) / 2 + 1];
      line(c, a[0], a[1], m[0], m[1], '#7ac8ff');
      line(c, m[0], m[1], b[0], b[1], '#e0f6ff');
    };
    zig(nodes[0], nodes[1]);
    zig(nodes[1], nodes[2]);
    for (const [x, y] of nodes) {
      disc(c, x + 0.5, y + 0.5, 1.8, '#9ad8ff');
      px(c, x, y, '#ffffff');
    }
  },
  // a scythe and its sweep
  scythe(c) {
    ring(c, 8, 9, 6.5, '#c0a8ff', Math.PI * 0.95, Math.PI * 1.85, 1);
    line(c, 3, 14, 10, 3, '#6a4a2a');
    const blade: [number, number][] = [
      [10, 3],
      [9, 2],
      [8, 2],
      [7, 2],
      [6, 2],
      [5, 3],
      [4, 4],
      [3, 5],
    ];
    for (const [x, y] of blade) px(c, x, y, '#e4e8f0');
    for (const [x, y] of blade.slice(1, 6)) px(c, x, y + 1, '#8a90a8');
  },
  // a poison pool with bubbles
  venom(c) {
    for (let x = 1; x < 15; x++) {
      const t = (x - 7.5) / 6.5;
      const h = Math.sqrt(Math.max(0, 1 - t * t)) * 2.4;
      for (let y = Math.round(12 - h); y <= Math.round(12 + h); y++) px(c, x, y, '#3a8a20');
    }
    for (let x = 4; x < 12; x++) px(c, x, 11, '#6ad040');
    px(c, 5, 11, '#b6ff80');
    ring(c, 6, 7, 1.6, '#9aff5a');
    ring(c, 10.5, 5, 2, '#9aff5a');
    px(c, 8, 2, '#9aff5a');
    px(c, 10, 5, '#d0ffa0');
  },
  // a beam of light from a bright flare
  lance(c) {
    for (let x = 4; x < 16; x++) {
      px(c, x, 6, '#ff9a30');
      px(c, x, 10, '#ff9a30');
      px(c, x, 7, '#ffd070');
      px(c, x, 9, '#ffd070');
      px(c, x, 8, '#ffffff');
    }
    line(c, 3, 3, 3, 13, '#fff3c0');
    line(c, 0, 8, 6, 8, '#ffffff');
    px(c, 1, 5, '#ffe7a0');
    px(c, 5, 11, '#ffe7a0');
    px(c, 1, 11, '#ffe7a0');
    px(c, 5, 5, '#ffe7a0');
    disc(c, 3.5, 8.5, 1.6, '#ffffff');
  },
  // a purple spiral
  vortex(c) {
    ring(c, 8, 8, 7, '#4a2aa0', 0, Math.PI * 2, 2);
    for (let th = 0; th < Math.PI * 4.2; th += 0.12) {
      const r = 0.45 * th;
      const col = r > 4.5 ? '#8a4aff' : r > 2.5 ? '#c08aff' : '#f0e0ff';
      px(c, 7.5 + Math.cos(th) * r, 7.5 + Math.sin(th) * r, col);
    }
    px(c, 8, 8, '#ffffff');
  },
  // a shield with orbit arcs
  aegis(c) {
    ring(c, 8, 8, 7.3, '#80c0ff', -0.9, 0.2, 0);
    ring(c, 8, 8, 7.3, '#80c0ff', 2.2, 3.3, 0);
    const rows: [number, number, number][] = [
      [3, 5, 10],
      [4, 4, 11],
      [5, 4, 11],
      [6, 4, 11],
      [7, 4, 11],
      [8, 4, 11],
      [9, 5, 10],
      [10, 5, 10],
      [11, 6, 9],
      [12, 7, 8],
    ];
    for (const [y, x0, x1] of rows)
      for (let x = x0; x <= x1; x++) px(c, x, y, x === x0 || x === x1 || y === 3 || y === 12 ? '#7a5a20' : '#c8a040');
    line(c, 7, 4, 7, 10, '#fff0b0');
    line(c, 8, 4, 8, 10, '#fff0b0');
    line(c, 5, 6, 10, 6, '#fff0b0');
  },
  // rings of lightning pulsing out
  shock(c) {
    ring(c, 8, 8, 6.6, '#3a8ae0', 0, Math.PI * 2, 3);
    ring(c, 8, 8, 4, '#9ad8ff');
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      px(c, 7.5 + Math.cos(a) * 6.6, 7.5 + Math.sin(a) * 6.6, '#e0f6ff');
    }
    disc(c, 8, 8, 1.8, '#e0f6ff');
    px(c, 7, 7, '#ffffff');
    line(c, 8, 1, 9, 3, '#e0f6ff');
    line(c, 14, 9, 12, 10, '#e0f6ff');
    line(c, 3, 13, 4, 11, '#e0f6ff');
  },

  // ---- Witch Hunter
  // a heavy silver crossbow bolt with a glint
  silver(c) {
    line(c, 2, 13, 11, 4, '#6a4226');
    line(c, 3, 13, 12, 4, '#9a6a3c');
    px(c, 2, 11, '#9a2a30');
    px(c, 4, 13, '#9a2a30');
    px(c, 1, 12, '#6a1a20');
    px(c, 3, 14, '#6a1a20');
    line(c, 11, 3, 13, 3, '#a8aebc');
    line(c, 12, 2, 12, 5, '#a8aebc');
    px(c, 12, 4, '#d0d6e4');
    px(c, 13, 2, '#f4f6ff');
    px(c, 14, 1, '#ffffff');
    px(c, 9, 2, '#f4f6ff');
    px(c, 14, 6, '#d0d6e4');
  },
  // a flask of holy water marked with a cross
  holywater(c) {
    disc(c, 8, 10, 4.6, '#2a5aa8');
    disc(c, 8, 10.4, 3.8, '#5a9ae0');
    disc(c, 7, 9, 1.6, '#bfe8ff');
    for (let y = 2; y <= 5; y++) line(c, 7, y, 9, y, '#d8ecff');
    line(c, 6, 1, 10, 1, '#7a4a20');
    line(c, 7, 2, 9, 2, '#9a6228');
    line(c, 8, 8, 8, 13, '#fff0b0');
    line(c, 6, 10, 10, 10, '#fff0b0');
    px(c, 2, 4, '#fff0b0');
    px(c, 13, 3, '#fff0b0');
    px(c, 14, 8, '#ffd060');
  },
  // a sprung iron snare: two rows of teeth
  snare(c) {
    ring(c, 8, 8, 6.4, '#6a7080', Math.PI * 1.05, Math.PI * 1.95);
    ring(c, 8, 8, 6.4, '#6a7080', Math.PI * 0.05, Math.PI * 0.95);
    ring(c, 8, 8, 5.4, '#a8aebc', Math.PI * 1.1, Math.PI * 1.9);
    ring(c, 8, 8, 5.4, '#a8aebc', Math.PI * 0.1, Math.PI * 0.9);
    for (let x = 4; x <= 12; x += 2) {
      px(c, x, 6, '#e8ecf4');
      px(c, x - 1, 9, '#e8ecf4');
    }
    line(c, 3, 7, 13, 7, '#3a3e4a');
    line(c, 3, 8, 13, 8, '#3a3e4a');
    disc(c, 8, 8, 1.2, '#5a3a22');
    px(c, 1, 8, '#6a7080');
    px(c, 14, 8, '#6a7080');
  },
  // a burning holy sigil: ring and five-pointed star
  sigil(c) {
    ring(c, 8, 8, 7.2, '#c89030');
    ring(c, 8, 8, 6.3, '#ffd060');
    const pts: [number, number][] = [];
    for (let v = 0; v < 5; v++) {
      const a = -Math.PI / 2 + (v * Math.PI * 2) / 5;
      pts.push([7.5 + Math.cos(a) * 5.4, 7.6 + Math.sin(a) * 5.4]);
    }
    for (let v = 0; v < 5; v++) {
      const [x0, y0] = pts[v];
      const [x1, y1] = pts[(v + 2) % 5];
      line(c, x0, y0, x1, y1, '#fff0b0');
    }
    px(c, 7, 7, '#ffffff');
    px(c, 8, 8, '#ffffff');
  },
  // ---- Elf Ranger
  // three arrows fanning out
  arrows(c) {
    const arrow = (x0: number, y0: number, x1: number, y1: number) => {
      line(c, x0, y0, x1, y1, '#c8a868');
      px(c, x1, y1, '#e4e8f6');
      px(c, x0, y0, '#5a8a52');
      px(c, x0 - 1, y0, '#3c6842');
      px(c, x0, y0 + 1, '#3c6842');
    };
    arrow(2, 13, 9, 2);
    arrow(2, 13, 14, 8);
    arrow(2, 13, 13, 3);
    px(c, 14, 2, '#ffffff');
    px(c, 10, 1, '#ffffff');
    px(c, 15, 8, '#ffffff');
  },
  // arrows falling onto the ground
  rain(c) {
    for (const [x, y] of [
      [3, 1],
      [8, 3],
      [12, 0],
    ]) {
      line(c, x, y, x + 1, y + 7, '#c8a868');
      px(c, x + 1, y + 8, '#e4e8f6');
      px(c, x - 1, y, '#5a8a52');
      px(c, x + 1, y, '#5a8a52');
    }
    line(c, 1, 14, 14, 14, '#4a3a2a');
    line(c, 2, 15, 13, 15, '#2a2018');
    line(c, 5, 11, 5, 13, '#c8a868');
    px(c, 4, 11, '#5a8a52');
    px(c, 6, 11, '#5a8a52');
    line(c, 11, 11, 11, 13, '#c8a868');
    px(c, 10, 11, '#5a8a52');
    px(c, 12, 11, '#5a8a52');
  },
  // brambles bursting from the ground
  thorns(c) {
    const spike = (x: number, h: number, lean: number) => {
      for (let i = 0; i < h; i++) {
        const xx = x + lean * (i / h) * 2;
        px(c, xx, 14 - i, i < h / 2 ? '#2a4a1a' : '#5a7a32');
        if (i < h * 0.4) px(c, xx + 1, 14 - i, '#2a4a1a');
      }
      px(c, x + lean * 2, 14 - h, '#c8d890');
    };
    spike(2, 7, 1);
    spike(6, 11, 0.5);
    spike(9, 9, -0.5);
    spike(12, 6, -1);
    px(c, 7, 8, '#c8d890');
    px(c, 5, 10, '#c8d890');
    px(c, 10, 9, '#c8d890');
    line(c, 1, 15, 14, 15, '#3a2a18');
  },
  // an arrow riding a gust of wind
  gale(c) {
    line(c, 1, 8, 13, 8, '#c8a868');
    line(c, 12, 6, 14, 8, '#e4e8f6');
    line(c, 12, 10, 14, 8, '#e4e8f6');
    px(c, 15, 8, '#ffffff');
    px(c, 1, 7, '#5a8a52');
    px(c, 2, 7, '#5a8a52');
    px(c, 1, 9, '#3c6842');
    px(c, 2, 9, '#3c6842');
    ring(c, 6, 4, 2.6, '#bfe8ff', Math.PI * 0.6, Math.PI * 1.9);
    line(c, 7, 2, 12, 2, '#bfe8ff');
    ring(c, 8, 12, 2.4, '#9ad0ff', Math.PI * 0.1, Math.PI * 1.4);
    line(c, 9, 14, 13, 14, '#9ad0ff');
  },
  // ---- Plague Doctor
  // a rolling cloud of sickly green smoke
  miasma(c) {
    disc(c, 5, 10, 3.6, '#3a5a1a');
    disc(c, 11, 10, 3.8, '#3a5a1a');
    disc(c, 8, 6.5, 4.2, '#4a7a22');
    disc(c, 5, 9.5, 2.6, '#6a9a30');
    disc(c, 11, 9.5, 2.8, '#6a9a30');
    disc(c, 8, 6, 3, '#8aba40');
    disc(c, 7, 5, 1.4, '#c8f080');
    line(c, 2, 13, 14, 13, '#3a5a1a');
    px(c, 3, 3, '#8aba40');
    px(c, 13, 3, '#6a9a30');
    px(c, 14, 6, '#8aba40');
  },
  // a spiked plague cell, and a speck leaping off to the next victim
  contagion(c) {
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      line(c, 7 + Math.cos(a) * 3, 9 + Math.sin(a) * 3, 7 + Math.cos(a) * 5.4, 9 + Math.sin(a) * 5.4, '#4a7a22');
      px(c, 7 + Math.cos(a) * 5.6, 9 + Math.sin(a) * 5.6, '#b8f070');
    }
    disc(c, 7.5, 9.5, 3.6, '#4a7a22');
    disc(c, 7.5, 9.5, 2.6, '#7ab03a');
    px(c, 6, 8, '#d8ff9a');
    px(c, 8, 10, '#2a4a12');
    disc(c, 13, 3, 1.8, '#7ab03a');
    px(c, 12, 2, '#d8ff9a');
    px(c, 11, 5, '#b8f070');
  },
  // a flask of bubbling green blight
  blight(c) {
    disc(c, 8, 10, 4.6, '#2a4a12');
    disc(c, 8, 10.4, 3.8, '#5aa830');
    disc(c, 7, 9, 1.6, '#c8f080');
    for (let y = 2; y <= 5; y++) line(c, 7, y, 9, y, '#d8e8c8');
    line(c, 6, 1, 10, 1, '#7a4a20');
    line(c, 7, 2, 9, 2, '#9a6228');
    px(c, 9, 12, '#b8f070');
    px(c, 6, 12, '#b8f070');
    px(c, 10, 9, '#d8ff9a');
    px(c, 3, 4, '#8aba40');
    px(c, 13, 5, '#b8f070');
    px(c, 12, 2, '#8aba40');
  },
  // a plague rat on the run
  rats(c) {
    disc(c, 8, 9.5, 3.8, '#3a2e2c');
    disc(c, 8.5, 9, 3, '#5e4c46');
    disc(c, 11.5, 8.5, 2.4, '#5e4c46');
    px(c, 14, 9, '#c88a8a');
    px(c, 13, 9, '#5e4c46');
    px(c, 12, 7, '#ff3a30');
    disc(c, 10.5, 5.6, 1.2, '#c88a8a');
    line(c, 4, 10, 1, 8, '#c88a8a');
    px(c, 1, 7, '#c88a8a');
    px(c, 6, 13, '#3a2e2c');
    px(c, 10, 13, '#3a2e2c');
    px(c, 8, 7, '#7a6660');
  },
  // ---- Necromancer
  // a spear of bone, a ghost-green fletch
  bonespear(c) {
    line(c, 2, 14, 11, 5, '#a89e86');
    line(c, 3, 14, 12, 5, '#d8d0b8');
    line(c, 11, 3, 14, 1, '#f2eedc');
    line(c, 12, 5, 14, 2, '#d8d0b8');
    px(c, 11, 4, '#f2eedc');
    px(c, 15, 0, '#ffffff');
    px(c, 1, 13, '#7dff9a');
    px(c, 2, 15, '#4ac86a');
    px(c, 6, 10, '#a89e86');
    px(c, 9, 7, '#a89e86');
  },
  // a skeletal hand clawing up out of a grave, a green glow behind
  raise(c) {
    disc(c, 8, 8, 6, '#1a4a2a');
    disc(c, 8, 8, 4.2, '#2a7a44');
    disc(c, 8, 15.5, 6.5, '#4a3a2a');
    disc(c, 8, 15.8, 5.5, '#6a5236');
    line(c, 7, 13, 7, 8, '#d8d0b8');
    line(c, 8, 13, 8, 8, '#a89e86');
    line(c, 5, 8, 5, 4, '#e8e0c8');
    line(c, 7, 7, 7, 2, '#e8e0c8');
    line(c, 9, 7, 9, 3, '#e8e0c8');
    line(c, 11, 8, 11, 5, '#e8e0c8');
    line(c, 5, 8, 11, 8, '#d8d0b8');
    px(c, 3, 9, '#d8d0b8');
    px(c, 4, 9, '#d8d0b8');
    px(c, 2, 3, '#7dff9a');
    px(c, 13, 3, '#7dff9a');
  },
  // a corpse bursting: dark green blast, flying bones
  burst(c) {
    disc(c, 8, 9, 5.6, '#1e3a1a');
    disc(c, 8, 9, 4.2, '#3a7a2a');
    disc(c, 8, 9, 2.6, '#8aff8a');
    disc(c, 8, 9, 1.2, '#e8ffe0');
    line(c, 1, 3, 3, 5, '#e8e0c8');
    px(c, 1, 2, '#e8e0c8');
    px(c, 0, 3, '#e8e0c8');
    line(c, 13, 2, 15, 4, '#d8d0b8');
    line(c, 13, 14, 15, 12, '#e8e0c8');
    px(c, 2, 13, '#d8d0b8');
    px(c, 3, 14, '#d8d0b8');
    px(c, 8, 1, '#8aff8a');
  },
  // two skulls wheeling round, one diving with a green trail
  skulls(c) {
    const skull = (x: number, y: number) => {
      disc(c, x, y, 2.9, '#e8e0c8');
      px(c, x - 1.5, y - 0.5, '#120e14');
      px(c, x + 0.5, y - 0.5, '#7dff9a');
      px(c, x - 0.5, y + 1.5, '#a89e86');
      px(c, x + 0.5, y + 2, '#120e14');
    };
    ring(c, 8, 8, 6.4, '#3a7a4a', Math.PI * 0.9, Math.PI * 1.9, 2);
    line(c, 6, 9, 10, 12, '#4ac86a');
    line(c, 7, 9, 11, 12, '#8affb0');
    skull(4.5, 5);
    skull(12, 12);
  },
  // a whirlwind of bone shards around a ghost-green eye
  bonestorm(c) {
    for (let i = 0; i < 26; i++) {
      const a = i * 0.55;
      const r = 1.6 + i * 0.24;
      px(c, 8 + Math.cos(a) * r, 8 + Math.sin(a) * r * 0.8, i % 3 === 0 ? '#a89e86' : '#e8e0c8');
    }
    line(c, 1, 3, 3, 2, '#d8d0b8');
    line(c, 12, 14, 14, 13, '#d8d0b8');
    line(c, 13, 3, 14, 5, '#a89e86');
    disc(c, 8, 8, 1.6, '#4ac86a');
    px(c, 8, 8, '#c8ffd8');
  },
};

const cache = new Map<string, string>();

/** data URL of a spell's icon ('' when unknown or there is no DOM) */
export function spellIcon(id: string) {
  const hit = cache.get(id);
  if (hit !== undefined) return hit;
  let url = '';
  const draw = DRAW[id];
  if (draw && typeof document !== 'undefined') {
    const cv = document.createElement('canvas');
    cv.width = N;
    cv.height = N;
    const c = cv.getContext('2d')!;
    draw(c);
    outline(c);
    url = cv.toDataURL();
  }
  cache.set(id, url);
  return url;
}

export const SPELL_ICON_IDS = Object.keys(DRAW);
