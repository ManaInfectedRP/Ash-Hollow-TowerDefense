/** the idle frame of a player sheet (48×32 frames, 384×192 sheet), scaled crisp */
export function Portrait({ sheet, scale = 3 }: { sheet: string; scale?: number }) {
  return (
    <div
      className="portrait"
      style={{
        width: 48 * scale,
        height: 32 * scale,
        backgroundImage: `url(assets/sprites/${sheet}.png)`,
        backgroundSize: `${384 * scale}px ${192 * scale}px`,
      }}
    />
  );
}
