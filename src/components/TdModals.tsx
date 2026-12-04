import { useState } from 'react';
import { bus } from '../game/bus';
import { sfx } from '../game/systems/Sfx';
import { useTd } from '../stores/td';
import { fmtNum } from './common';
import { mapDef } from '../game/td/maps';

export function TdPause() {
  const screen = useTd((s) => s.screen);
  const wave = useTd((s) => s.wave);
  const showDmg = useTd((s) => s.showDmg);
  const setShowDmg = useTd((s) => s.setShowDmg);
  const [muted, setMuted] = useState(sfx.muted);
  const [music, setMusic] = useState(sfx.musicOn);
  const [giveUp, setGiveUp] = useState(false);
  if (screen !== 'paused') {
    if (giveUp) setGiveUp(false);
    return null;
  }
  return (
    <div className="modal pause">
      <h2>Paused</h2>
      <p className="sub">Wave {Math.max(1, wave)}</p>
      <div className="toggles">
        <label>
          <input type="checkbox" checked={!muted} onChange={(e) => (sfx.setMuted(!e.target.checked), setMuted(!e.target.checked))} /> Sound
        </label>
        <label>
          <input type="checkbox" checked={music} onChange={(e) => (sfx.setMusicOn(e.target.checked), setMusic(e.target.checked))} /> Music
        </label>
        <label>
          <input type="checkbox" checked={showDmg} onChange={(e) => setShowDmg(e.target.checked)} /> Damage numbers
        </label>
      </div>
      <div className="actions">
        <button className="btn primary" onClick={() => bus.emit('resume')}>
          Resume
        </button>
        {giveUp ? (
          <button className="btn danger" onClick={() => bus.emit('quit')}>
            Leave the fire to burn out?
          </button>
        ) : (
          <button className="btn" onClick={() => setGiveUp(true)}>
            Main menu
          </button>
        )}
      </div>
    </div>
  );
}

export function TdGameOver() {
  const screen = useTd((s) => s.screen);
  const r = useTd((s) => s.result);
  if (screen !== 'over' || !r) return null;
  return (
    <div className="modal over">
      <h2 className="lose">The bonfire is out</h2>
      <p className="sub">
        {mapDef(r.mapId).name} · {r.kingFell ? 'The Ashen King fell before the end. The dead kept coming.' : 'The dead reached the last flame.'}
      </p>
      <div className="summary">
        <div>
          <b>{r.wave}</b>wave reached
        </div>
        <div>
          <b>{fmtNum(r.kills)}</b>slain
        </div>
        <div>
          <b>{r.built}</b>towers raised
        </div>
        <div>
          <b>{fmtNum(r.goldEarned)}</b>gold earned
        </div>
        <div className="score">
          <b>{r.best}</b>
          {r.newBest ? 'new best wave!' : 'best wave'}
        </div>
      </div>
      <div className="actions">
        <button className="btn primary" onClick={() => bus.emit('retry')}>
          Again
        </button>
        <button className="btn" onClick={() => bus.emit('quit')}>
          Main menu
        </button>
      </div>
    </div>
  );
}
