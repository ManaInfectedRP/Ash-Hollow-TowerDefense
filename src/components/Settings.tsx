import { useState } from 'react';
import { sfx } from '../game/systems/Sfx';
import { useTd } from '../stores/td';

/** Settings page from the main menu: audio and display options (all saved on this device). */
export function Settings({ onClose }: { onClose: () => void }) {
  const [sound, setSound] = useState(!sfx.muted);
  const [music, setMusic] = useState(sfx.musicOn);
  const [sfxLevel, setSfxLevel] = useState(sfx.sfxLevel);
  const [musicLevel, setMusicLevel] = useState(sfx.musicLevel);
  const showDmg = useTd((s) => s.showDmg);
  const setShowDmg = useTd((s) => s.setShowDmg);

  return (
    <div className="modal settings">
      <h2>Settings</h2>
      <div className="settings-list">
        <h3 className="shop-head">Audio</h3>
        <div className="set-row">
          <label className="set-toggle">
            <input type="checkbox" checked={sound} onChange={(e) => (sfx.setMuted(!e.target.checked), setSound(e.target.checked))} /> Sound effects
          </label>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(sfxLevel * 100)}
            disabled={!sound}
            aria-label="Sound effects volume"
            onChange={(e) => (sfx.setSfxLevel(+e.target.value / 100), setSfxLevel(+e.target.value / 100))}
            onPointerUp={() => sfx.menu(true)}
          />
          <span className="set-val">{Math.round(sfxLevel * 100)}%</span>
        </div>
        <div className="set-row">
          <label className="set-toggle">
            <input type="checkbox" checked={music} onChange={(e) => (sfx.resume(), sfx.setMusicOn(e.target.checked), setMusic(e.target.checked))} /> Music
          </label>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(musicLevel * 100)}
            disabled={!music}
            aria-label="Music volume"
            onChange={(e) => (sfx.setMusicLevel(+e.target.value / 100), setMusicLevel(+e.target.value / 100))}
          />
          <span className="set-val">{Math.round(musicLevel * 100)}%</span>
        </div>

        <h3 className="shop-head">Display</h3>
        <label className="set-row set-toggle">
          <input type="checkbox" checked={showDmg} onChange={(e) => setShowDmg(e.target.checked)} /> Floating damage and gold numbers
        </label>
      </div>
      <div className="actions">
        <button className="btn primary" onClick={onClose}>
          Back
        </button>
      </div>
    </div>
  );
}
