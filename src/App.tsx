import { useEffect, useRef } from 'react';
import { createGame } from './game/main';
import { Title } from './components/Title';
import { TdHud } from './components/TdHud';
import { TdPause, TdGameOver } from './components/TdModals';

function PhaserGame() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const game = createGame(ref.current!);
    return () => game.destroy(true);
  }, []);
  return <div ref={ref} className="game-root" />;
}

export default function App() {
  return (
    <div className="app">
      <PhaserGame />
      <div className="vignette" />
      <TdHud />
      <TdPause />
      <TdGameOver />
      <Title />
    </div>
  );
}
