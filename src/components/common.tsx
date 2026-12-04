import { spellIcon } from './spellIcons';

export const fmtTime = (t: number) => {
  const s = Math.max(0, Math.floor(t));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

export const fmtNum = (n: number) => Math.round(n).toLocaleString('en-US');

/** a 16px icon scaled up crisp: an Ash & Hollow atlas item, or 'spell:<id>' for a drawn spell icon */
export function Icon({ id, size = 32 }: { id: string; size?: number }) {
  const src = id.startsWith('spell:') ? spellIcon(id.slice(6)) : `assets/atlas/items/${id}.png`;
  return <img className="icon" src={src} width={size} height={size} alt="" draggable={false} />;
}

/** prestige stars */
export function Stars({ n }: { n?: number }) {
  if (!n) return null;
  return <span className="stars">{n > 3 ? `★${n}` : '★'.repeat(n)}</span>;
}

export function Pips({ level, max }: { level: number; max: number }) {
  return (
    <span className="pips">
      {Array.from({ length: max }, (_, i) => (
        <i key={i} className={i < level ? 'on' : ''} />
      ))}
    </span>
  );
}
