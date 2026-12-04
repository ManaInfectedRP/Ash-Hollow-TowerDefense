import { useEffect, useState } from 'react';
import { bus } from '../game/bus';
import { sfx } from '../game/systems/Sfx';
import { MAX_RANK, MAX_STARS, PRESTIGE_DMG, TOWERS, TRACKS, towerDef, upgradeCost } from '../game/td/towers';
import { BOSS_EVERY, isBossWave } from '../game/td/waves';
import { useTd } from '../stores/td';
import { Icon, Pips, fmtNum } from './common';
import { Portrait } from './Portrait';

function Banner() {
  const banner = useTd((s) => s.banner);
  const [shown, setShown] = useState<typeof banner>(null);
  useEffect(() => {
    if (!banner) return;
    setShown(banner);
    const t = window.setTimeout(() => setShown(null), 3200);
    return () => clearTimeout(t);
  }, [banner]);
  if (!shown) return null;
  return (
    <div className={`banner ${shown.boss ? 'boss' : ''}`} key={shown.id}>
      {shown.text}
    </div>
  );
}

function TopBar() {
  const gold = useTd((s) => s.gold);
  const lives = useTd((s) => s.lives);
  const maxLives = useTd((s) => s.maxLives);
  const wave = useTd((s) => s.wave);
  const phase = useTd((s) => s.phase);
  const countdown = useTd((s) => s.countdown);
  const kills = useTd((s) => s.kills);
  const left = useTd((s) => s.left);
  const next = wave + 1;
  return (
    <div className="td-top">
      <div className="td-stats">
        <div className={`td-lives ${lives <= maxLives * 0.25 ? 'low' : ''}`} title="Lives: the dead that reach the bonfire burn them away">
          <span className="heart">♥</span> {lives}
        </div>
        <div className="td-gold" title="Gold: from every kill and every wave held">
          <span className="coin" /> {fmtNum(gold)}
        </div>
        <div className="td-kills" title="Slain">
          <span className="skull">☠</span> {fmtNum(kills)}
        </div>
      </div>
      <div className="td-wave">
        <div className="td-wave-n">
          Wave {Math.max(1, wave)}
          {isBossWave(Math.max(1, wave)) && phase === 'wave' && <span className="boss-tag">BOSS</span>}
        </div>
        {phase === 'build' ? (
          <div className="td-count">
            {wave === 0 ? 'First wave' : `Wave ${next}${isBossWave(next) ? ' (boss)' : ''}`} in <b>{Math.ceil(countdown)}</b>s
          </div>
        ) : (
          <div className="td-count">
            {left} dead on the road · boss every {BOSS_EVERY}
          </div>
        )}
      </div>
      <div className="td-buttons">
        <button className="hbtn" onClick={() => bus.emit('pause')} title="Pause (Esc)">
          ❚❚
        </button>
      </div>
    </div>
  );
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='];
const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

function SwordsIcon() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <path d="M5 4l3 0 13 13-3 3L5 7z M24 4l3 0 0 3-13 13-3-3z" fill="#e8e4dc" stroke="#2a2018" strokeWidth="1.2" />
      <path d="M17 20l-3 3 2 2 3-3 3 3 2-2-3-3M15 20l3 3-2 2-3-3-3 3-2-2 3-3" fill="#b07040" stroke="#2a2018" strokeWidth="1.2" />
      <path d="M7 24l-2 2 1 1 2-2M25 24l2 2-1 1-2-2" stroke="#2a2018" strokeWidth="2" />
    </svg>
  );
}

function SpeedIcon() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <path d="M5 8l10 8-10 8z M16 8l10 8-10 8z" fill="#e8e4dc" stroke="#2a2018" strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  );
}

/** the bottom dock: framed hero tiles to build, then game speed and the call-wave button */
function Dock() {
  const gold = useTd((s) => s.gold);
  const build = useTd((s) => s.build);
  const phase = useTd((s) => s.phase);
  const wave = useTd((s) => s.wave);
  const callBonus = useTd((s) => s.callBonus);
  const speed = useTd((s) => s.speed);
  const canCall = phase === 'build';
  return (
    <div className="td-dock">
      <div className="td-build" role="toolbar" aria-label="Build a hero tower">
        {TOWERS.map((t, i) => {
          const can = gold >= t.cost;
          return (
            <button
              key={t.id}
              className={`td-card ${build === t.id ? 'sel' : ''} ${can ? '' : 'poor'}`}
              style={{ ['--el' as string]: hex(t.color) }}
              onClick={() => {
                sfx.menu(true);
                bus.emit('deselect');
                useTd.getState().set({ build: build === t.id ? null : t.id });
              }}
              title={`${t.char.name} · ${t.spellName}: ${t.blurb} (${KEYS[i]})`}
            >
              <span className="td-face">
                <Portrait sheet={t.char.sheet} scale={2} />
              </span>
              <span className="td-key">{KEYS[i]}</span>
              <span className="td-spell">
                <Icon id={`spell:${t.spell}`} size={14} />
              </span>
              <span className="td-cost">
                <span className="coin" />
                {t.cost}
              </span>
            </button>
          );
        })}
      </div>
      <div className="td-actions">
        <button
          className={`td-act speed ${speed > 1 ? 'on' : ''}`}
          onClick={() => (sfx.menu(true), useTd.getState().set({ speed: speed === 1 ? 2 : speed === 2 ? 3 : 1 }))}
          title="Game speed"
        >
          <SpeedIcon />
          <span className="td-act-label">{speed}×</span>
        </button>
        <button
          className={`td-act call ${canCall ? 'ready' : ''}`}
          disabled={!canCall}
          onClick={() => bus.emit('call')}
          title={canCall ? `Send wave ${wave + 1} now (Space)` : 'The wave is on the road'}
        >
          <SwordsIcon />
          <span className="td-act-label">
            {canCall && callBonus > 0 ? (
              <>
                +<span className="coin" />
                {callBonus}
              </>
            ) : canCall ? (
              wave === 0 ? 'Start' : 'Call'
            ) : (
              `W${wave}`
            )}
          </span>
        </button>
      </div>
    </div>
  );
}

function BuildHint() {
  const build = useTd((s) => s.build);
  const merging = useTd((s) => s.merging);
  const sel = useTd((s) => s.sel);
  if (merging && sel) {
    const d = towerDef(sel.defId);
    return (
      <div className="td-hint merge">
        <b>Merge</b> · tap another {d.char.name}
        {sel.stars > 0 ? ` ${'★'.repeat(sel.stars)}` : ' (no stars)'} to join them into one tower {'★'.repeat(sel.stars + 1)}
        <button className="hbtn" onClick={() => bus.emit('merge')} aria-label="Cancel">
          ✕
        </button>
      </div>
    );
  }
  if (!build) return null;
  const t = towerDef(build);
  return (
    <div className="td-hint">
      <b>{t.char.name}</b> · {t.spellName} — {t.blurb} <span className="muted">Tap a grass tile to build.</span>
      <button className="hbtn" onClick={() => useTd.getState().set({ build: null })} aria-label="Cancel">
        ✕
      </button>
    </div>
  );
}

function TowerPanel() {
  const sel = useTd((s) => s.sel);
  const gold = useTd((s) => s.gold);
  const merging = useTd((s) => s.merging);
  if (!sel) return null;
  const def = towerDef(sel.defId);
  return (
    <div className="td-panel">
      <button className="td-close" onClick={() => bus.emit('deselect')} aria-label="Close">
        ✕
      </button>
      <div className="td-panel-head">
        <Portrait sheet={def.char.sheet} scale={2} />
        <div>
          <h3>
            {def.char.name} {sel.stars > 0 && <span className="stars">{'★'.repeat(sel.stars)}</span>}
          </h3>
          <div className="td-panel-spell">
            <Icon id={`spell:${def.spell}`} size={16} /> {def.spellName}
          </div>
          <div className="td-panel-stats">
            <span>
              Dmg <b>{fmtNum(sel.dmg)}</b>
            </span>
            <span>
              Range <b>{fmtNum(sel.range)}</b>
            </span>
            <span>
              Every <b>{sel.cd.toFixed(2)}</b>s
            </span>
          </div>
          <div className="td-panel-stats muted">
            <span>{fmtNum(sel.kills)} kills</span>
            <span>{fmtNum(sel.damage)} dmg dealt</span>
          </div>
        </div>
      </div>
      <div className="td-ups">
        {TRACKS.map((tr, k) => {
          const r = sel.ranks[tr.id];
          const max = r >= MAX_RANK;
          const cost = max ? 0 : upgradeCost(def, r);
          return (
            <button key={tr.id} className={`td-up ${!max && gold >= cost ? 'can' : ''}`} disabled={max || gold < cost} onClick={() => bus.emit('upgrade', tr.id)} title={`${tr.desc} (${'QWE'[k]})`}>
              <span className="td-up-name">{tr.name}</span>
              <Pips level={r} max={MAX_RANK} />
              <span className="td-up-cost">
                {max ? (
                  'MAX'
                ) : (
                  <>
                    <span className="coin" /> {cost}
                  </>
                )}
              </span>
            </button>
          );
        })}
      </div>
      <div className="td-panel-actions">
        <button
          className={`btn gold td-merge ${merging ? 'on' : ''}`}
          disabled={!sel.canMerge && !merging}
          onClick={() => bus.emit('merge')}
          title={
            sel.stars >= MAX_STARS
              ? 'Fully prestiged'
              : `Merge with another ${def.char.name}${sel.stars ? ` ${'★'.repeat(sel.stars)}` : ''}: one tower, a star higher (×${PRESTIGE_DMG} damage, +10% speed), the better upgrades of both (M)`
          }
        >
          {merging ? 'Cancel merge' : sel.stars >= MAX_STARS ? 'Max ★' : `Merge ★${sel.stars + 1}`}
        </button>
        <button className="btn danger td-sell" onClick={() => bus.emit('sell')} title="Sell (S)">
          Sell · <span className="coin" /> {sel.sell}
        </button>
      </div>
    </div>
  );
}

function BossBar() {
  const boss = useTd((s) => s.boss);
  if (!boss) return null;
  return (
    <div className="bossbar td-bossbar">
      <div className="name">{boss.name}</div>
      <div className="bar">
        <div className="fill" style={{ width: `${(boss.hp / boss.max) * 100}%` }} />
      </div>
    </div>
  );
}

export function TdHud() {
  const screen = useTd((s) => s.screen);
  if (screen === 'title') return null;
  return (
    <div className="hud td-hud">
      <TopBar />
      <BossBar />
      <Banner />
      <TowerPanel />
      <BuildHint />
      <Dock />
    </div>
  );
}
