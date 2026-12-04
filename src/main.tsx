import { createRoot } from 'react-dom/client';
import App from './App';
import './td.css';
import { sfx } from './game/systems/Sfx';
import './index.css';
import './menus.css';
import { installZoomGuard } from './zoomGuard';
import { installFakeLandscape } from './fakeLandscape';

installZoomGuard();
installFakeLandscape(); // before the game boots, so Phaser's first size is already the sideways one

// Audio may only start after a user gesture. On touch devices the first tap also goes fullscreen and
// locks landscape where the browser allows it (Android); iOS keeps the CSS-rotated fake landscape.
const unlock = (e: Event) => {
  sfx.resume();
  if (e.type === 'pointerdown' && (e as PointerEvent).pointerType === 'touch' && !document.fullscreenElement) {
    document.documentElement
      .requestFullscreen?.()
      .then(() => (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape'))
      .catch(() => {});
  }
};
window.addEventListener('pointerdown', unlock);
window.addEventListener('keydown', unlock);

// No StrictMode: it double-mounts effects, which would boot Phaser twice in dev.
createRoot(document.getElementById('root')!).render(<App />);
