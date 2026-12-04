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
  const callBonus = useTd((s) => s.callBonus);
  const kills = useTd((s) => s.kills);
  const left = useTd((s) => s.left);
  const speed = useTd((s) => s.speed);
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
        {phase === 'build' && (
          <button className="btn gold td-call" onClick={() => bus.emit('call')} title="Send the next wave now (Space)">
            Call wave {next}
            {callBonus > 0 && (
              <span className="menu-aside">
                +<span className="coin" />
                {callBonus}
              </span>
            )}
          </button>
        )}
        <button
          className={`hbtn speed ${speed > 1 ? 'on' : ''}`}
          onClick={() => (sfx.menu(true), useTd.getState().set({ speed: speed === 1 ? 2 : speed === 2 ? 3 : 1 }))}
          title="Game speed"
        >
          {speed}×
        </button>
        <button className="hbtn" onClick={() => bus.emit('pause')} title="Pause (Esc)">
          ❚❚
        </button>
      </div>
    </div>
  );
}

function BuildBar() {
  const gold = useTd((s) => s.gold);
  const build = useTd((s) => s.build);
  return (
    <div className="td-build" role="toolbar" aria-label="Build a hero tower">
      {TOWERS.map((t, i) => {
        const can = gold >= t.cost;
        return (
          <button
            key={t.id}
            className={`td-card ${build === t.id ? 'sel' : ''} ${can ? '' : 'poor'}`}
            onClick={() => {
              sfx.menu(true);
              bus.emit('deselect');
              useTd.getState().set({ build: build === t.id ? null : t.id });
            }}
            title={`${t.char.name} · ${t.spellName}: ${t.blurb} (${i < 9 ? i + 1 : ['0', '-', '='][i - 9]})`}
          >
            <Portrait sheet={t.char.sheet} scale={1} />
            <span className="td-spell">
              <Icon id={`spell:${t.spell}`} size={14} />
            </span>
            <span className="td-cost">
              <span className="coin" /> {t.cost}
            </span>
          </button>
        );
      })}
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
      <BuildBar />
    </div>
  );
}
