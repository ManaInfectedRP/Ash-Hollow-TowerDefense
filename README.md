# Ash & Hollow: Tower Defense

Hold the last bonfire on twelve roads, two in each land of Ash & Hollow. The heroes of Ash & Hollow stand on stone plinths as
towers, each casting a tower-sized take on their spell from Ash & Hollow: Survivors, while the dead walk
the road in waves. Every 10th wave a great soul comes; the Ashen King walks on wave 60.

Built with Vite + React + Phaser 3 + zustand (TypeScript), with the same art, sounds and music as
Ash & Hollow: Survivors (`public/assets`).

```
npm install
npm run dev      # http://localhost:5173
npm run build    # typecheck + build into dist/
```

- `src/game/scenes/TowerScene.ts` – the defence: towers, the dead on the road, waves, gold, input
- `src/game/td/` – the maps (`maps.ts`: twelve roads, `map.ts`: ground and scenery), hero towers and
  merging (`towers.ts`) and waves (`waves.ts`)
- `src/components/` – title menu, HUD, build bar, tower panel, pause and game over
- `src/stores/td.ts` – the state React and Phaser share (`src/game/bus.ts` carries React → Phaser commands)

## Balancing

Open the game with `?debug` and every finished wave prints a line to the console (kills, leaks, lives,
health that walked on, how far the dead got, gold in and out, damage per tower). A playtest bot plays a
whole defence at full speed, every wave to the end:

```js
__tdgame.bus.emit('start', 'ashen-road')   // then, once it has started:
const log = await __td.simulate({ waves: 60 })
```
