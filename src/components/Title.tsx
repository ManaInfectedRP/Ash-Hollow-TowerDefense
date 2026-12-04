import { useEffect, useState } from 'react';
import { bus } from '../game/bus';
import { sfx } from '../game/systems/Sfx';
import { TOWERS } from '../game/td/towers';
import { BOSS_EVERY, LIVES } from '../game/td/waves';
import { MAPS, BIOME_NAMES, mapDef, type MapDef } from '../game/td/maps';
import { loadBest, useTd, type TitleView } from '../stores/td';
import { Icon, fmtNum } from './common';
import { Settings } from './Settings';
import { Portrait } from './Portrait';

export function Title() {
  const screen = useTd((s) => s.screen);
  const view = useTd((s) => s.titleView);
  const setView = (v: TitleView) => useTd.getState().set({ titleView: v });
  const [exitNote, setExitNote] = useState(false);
  const mapId = useTd((s) => s.mapId);
  const lastMap = mapDef(mapId);
  const best = loadBest(lastMap.id);

  const go = (v: TitleView, forward = true) => {
    sfx.resume();
    sfx.menu(forward);
    setExitNote(false);
    setView(v);
  };

  useEffect(() => {
    if (screen !== 'title') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && view !== 'main') go('main', false);
      if (e.key === 'Enter' && view === 'maps') start(mapId);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (screen !== 'title') return null;
  if (view === 'settings') return <Settings onClose={() => go('main', false)} />;

  function start(id: string) {
    sfx.resume();
    sfx.menu(true);
    try {
      localStorage.setItem('ash-td-map', id);
    } catch {
      /* private mode */
    }
    useTd.getState().set({ mapId: id, titleView: 'main' });
    bus.emit('start', id);
  }

  const exit = () => {
    sfx.menu(false);
    window.close();
    window.setTimeout(() => setExitNote(true), 250);
  };

  if (view === 'maps') {
    const biomes = [...new Set(MAPS.map((m) => m.biome))];
    return (
      <div className="modal maps">
        <h2>Choose the road</h2>
        <div className="map-grid">
          {biomes.map((b) => (
            <section key={b} className={`map-biome biome-${b}`}>
              <h3>{BIOME_NAMES[b]}</h3>
              <div className="map-pair">
                {MAPS.filter((m) => m.biome === b).map((m) => (
                  <button
                    key={m.id}
                    className={`map-card ${m.id === mapId ? 'sel' : ''}`}
                    onClick={() => (sfx.menu(true), useTd.getState().set({ mapId: m.id }))}
                    onDoubleClick={() => start(m.id)}
                    title={m.blurb}
                  >
                    <MapPreview m={m} />
                    <span className="map-name">{m.name}</span>
                    <span className="map-meta">
                      <span className="danger">{'☠'.repeat(m.danger)}</span>
                      {loadBest(m.id) > 0 && <span>best wave {loadBest(m.id)}</span>}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
        <p className="map-blurb">
          <b>{lastMap.name}</b> · {lastMap.blurb}
        </p>
        <div className="actions">
          <button className="btn" onClick={() => go('main', false)}>
            Back
          </button>
          <button className="btn primary" onClick={() => start(lastMap.id)}>
            Defend {lastMap.name}
          </button>
        </div>
      </div>
    );
  }

  if (view === 'howto') {
    return (
      <div className="modal howto">
        <h2>How to hold the fire</h2>
        <ul className="howto-list">
          <li>Twelve roads, two in every land of Ash &amp; Hollow. The dead walk the road from the gate to the last bonfire. Every one that reaches it burns away lives ({LIVES} in all, more for the big ones).</li>
          <li>Pick a hero below the map and tap a grass tile to raise them as a tower. Each hero casts their own spell.</li>
          <li>Tap a tower to upgrade its damage, range or speed, or to sell it back for 70% of what it cost. The plinth's rim shows how far it is upgraded.</li>
          <li>Merge: tap a tower, press Merge, then tap a twin (the same hero with as many stars). They become one tower a star higher, with ×1.8 damage, faster attacks and the better upgrades of both. Up to four stars.</li>
          <li>Every kill pays gold, and every wave held pays a bonus. Between waves you have 15–30 seconds to build; call the next wave early for extra gold.</li>
          <li>Every {BOSS_EVERY}th wave a great soul walks the road. The Ashen King comes on wave {BOSS_EVERY * 6}.</li>
        </ul>
        <div className="howto-towers">
          {TOWERS.map((t) => (
            <div key={t.id} className="howto-tower" title={t.blurb}>
              <Portrait sheet={t.char.sheet} scale={1} />
              <span>
                <b>{t.char.name}</b>
                <span className="ht-spell">
                  <Icon id={`spell:${t.spell}`} size={14} /> {t.spellName}
                </span>
              </span>
            </div>
          ))}
        </div>
        <p className="hint">Mouse: 1–9, 0, -, = pick a hero · right click or Esc cancels · Space calls the wave · Q/W/E upgrade · M merges · S sells</p>
        <div className="actions">
          <button className="btn primary" onClick={() => go('main', false)}>
            Back
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="title-screen">
      <div className="title-card main">
        <h1 className="logo-title">
          <img className="logo" src="assets/ui/logo.webp" alt="Ash & Hollow" width={1400} height={154} draggable={false} />
          <span className="logo-sub">Tower Defense</span>
        </h1>
        <p className="tagline">The last bonfire burns at the end of the Ashen Road. Raise the heroes as towers and hold it, wave after wave.</p>
        <nav className="main-menu">
          <button className="btn primary menu-btn" autoFocus onClick={() => go('maps')}>
            Play
          </button>
          <button className="btn menu-btn" onClick={() => go('howto')}>
            How to play
          </button>
          <button className="btn menu-btn" onClick={() => go('settings')}>
            Settings
          </button>
          <button className="btn menu-btn" onClick={exit}>
            Exit
          </button>
        </nav>
        {best > 0 && (
          <p className="best-line">
            Best on {lastMap.name}: wave {fmtNum(best)}
          </p>
        )}
        {exitNote && <p className="exit-note">The browser won't let the game close this tab. Close it yourself to leave.</p>}
      </div>
    </div>
  );
}

const GROUND: Record<string, [string, string]> = {
  plain: ['#2c4a22', '#a08060'],
  grave: ['#2e3036', '#4a3a2a'],
  wastes: ['#a08458', '#4a4448'],
  mire: ['#2a3424', '#a89060'],
  embers: ['#3a2220', '#5a5050'],
  frost: ['#c8d8e8', '#5a6470'],
};

/** the map in miniature: the ground, the road and the bonfire */
function MapPreview({ m }: { m: MapDef }) {
  const [ground, road] = GROUND[m.biome];
  const pts = m.path.map(([x, y]) => `${x + 0.5},${y + 0.5}`).join(' ');
  const [bx, by] = m.path[m.path.length - 1];
  return (
    <svg className="map-preview" viewBox="0 0 20 11" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <rect width="20" height="11" fill={ground} />
      <polyline points={pts} fill="none" stroke={road} strokeWidth="1" strokeLinejoin="round" />
      <circle cx={bx + 0.5} cy={by + 0.5} r="0.75" fill="#ffb040" />
      <circle cx={bx + 0.5} cy={by + 0.5} r="1.5" fill="#ff9030" opacity="0.3" />
    </svg>
  );
}
