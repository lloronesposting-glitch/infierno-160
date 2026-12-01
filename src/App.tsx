import { useEffect, useRef, useState } from 'react';
import { GameModals } from './components/GameModals';
import { HudOverlay } from './components/HudOverlay';
import { DoomGameEngine } from './game/engine';
import { HudSnapshot } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  hp: 100,
  maxHp: 100,
  armor: 50,
  maxArmor: 100,
  superArmor: false,
  dashCharge: 1,
  maxDash: 1,
  elevation: 0,
  weapon: 2,
  unlockedWeapons: [true, true, true, false, false, false],
  ammo: { bullets: 60, shells: 24, cells: 0 },
  sectorIndex: 0,
  sectorCount: 5,
  sectorName: 'HANGAR ALPINO · BASE EXTERIOR',
  exitUnlocked: true,
  aimDeviationNorm: 0,
  aimLocked: false,
  faceMood: 'normal',
  hurtFlash: 0,
  fps: 60,
  muted: false,
  musicOn: false,
  showAutomap: true,
  bannerText: '',
  pointerLocked: false,
  bossName: '',
  bossHp: 0,
  bossMaxHp: 0,
  bossShieldHp: 0,
  bossShieldMaxHp: 0,
  bossShieldTimer: 0,
  bosses: [],
  lustyMode: false,
  v2EasterEgg: false,
  showCheatList: false,
  debugMode: false,
  debugUnlocked: false,
  loadingProgress: 100,
  loadingStage: '',
  dlcMode: false,
  dlcRound: 0,
  dlcEnemiesLeft: 0,
  plasmaAxe: false,
  jojoMode: false,
  jojoShotsLeft: 5,
  jojoReloadTimer: 0,
  boosterChoices: [],
  activeBoosters: [],
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<DoomGameEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new DoomGameEngine(canvas, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;
    engine.startLoop();

    const params = new URLSearchParams(window.location.search);
    const dlcParam = params.get('dlc');
    if (dlcParam === 'cliche' || dlcParam === 'chicle') {
      const reqRound = Number(params.get('round') || '1');
      const startRound = Number.isFinite(reqRound) ? Math.max(1, Math.min(50, Math.floor(reqRound))) : 1;
      engine.startClicheDlc(false, true, startRound);
    } else if (params.get('autostart') === '1') {
      const reqSector = Number(params.get('sector') || '1') - 1;
      const startIdx = Number.isFinite(reqSector) ? Math.max(0, Math.min(4, reqSector)) : 0;
      engine.startNewGame(startIdx, false);
    } else {
      document.body.dataset.state = 'title';
    }

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  return (
    <main className="relative flex h-screen w-screen items-center justify-center overflow-hidden bg-[#090808]">
      {/* Isolated pixel-buffer canvas mount (128x128 normal, 256x256 when Succubus boss is active) */}
      <div className="relative flex items-center justify-center h-full w-full p-2 pb-16 sm:p-4 sm:pb-20">
        <canvas
          ref={canvasRef}
          data-testid="doom-canvas"
          aria-label="Pantalla del juego"
          className="pixelated-canvas h-full max-h-[820px] w-auto max-w-full aspect-square border border-[#2a211e] bg-black"
        />
      </div>

      <HudOverlay hud={hud} engineRef={engineRef} />
      <GameModals hud={hud} engineRef={engineRef} />
    </main>
  );
}
