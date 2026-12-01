import React from 'react';
import { SECRET_CHEAT_LIST } from '../game/aimAssist';
import { RARITY_META } from '../game/dlcChicle';
import { DoomGameEngine } from '../game/engine';
import { HudSnapshot } from '../game/types';

interface GameModalsProps {
  hud: HudSnapshot;
  engineRef: React.MutableRefObject<DoomGameEngine | null>;
}

export const GameModals: React.FC<GameModalsProps> = ({ hud, engineRef }) => {
  if (hud.showCheatList) {
    return (
      <div
        data-testid="cheat-list-modal"
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-4"
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cheat-list-title"
          className="w-full max-w-md border border-[#7c2d12] bg-[#120d0c] p-5 shadow-[0_0_45px_rgba(0,0,0,0.96)]"
        >
          <div className="flex items-center justify-between gap-2 border-b border-[#2e211d] pb-3">
            <div>
              <h2
                id="cheat-list-title"
                className="font-display text-2xl font-extrabold tracking-wider text-[#f59e0b]"
              >
                CÓDIGOS SECRETOS
              </h2>
              <p className="text-[11px] font-medium text-[#b5a79c]">
                Escribe cualquier código directamente con el teclado
              </p>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                engineRef.current?.closeCheatList();
              }}
              className="border border-[#443631] bg-[#1e1817] px-3 py-1 text-xs font-bold tracking-wider text-[#f5ede6] hover:border-[#f59e0b]"
            >
              CERRAR
            </button>
          </div>

          <ul className="mt-3 max-h-[60vh] space-y-2 overflow-y-auto pr-1">
            {SECRET_CHEAT_LIST.map((item) => (
              <li
                key={item.code}
                className="border border-[#2b201c] bg-[#191311] px-3 py-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-num text-xs font-bold uppercase tracking-wider text-[#fbbf24]">
                    {item.code}
                  </span>
                  <span className="text-xs font-bold text-[#f5ede6]">{item.title}</span>
                </div>
                <p className="mt-0.5 text-[11px] text-[#baa99c]">{item.description}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    );
  }

  if (hud.phase === 'playing') return null;

  if (hud.phase === 'loading') {
    const pct = Math.max(0, Math.min(100, Math.round(hud.loadingProgress)));
    return (
      <div
        data-testid="loading-screen"
        className="fixed inset-0 z-30 flex items-center justify-center bg-black/82 p-4"
      >
        <div
          role="status"
          aria-live="polite"
          aria-label="Cargando sector"
          className="w-full max-w-sm border border-[#523d34] bg-[#14100f] p-5 shadow-[0_0_40px_rgba(0,0,0,0.95)]"
        >
          <div className="flex items-center justify-between text-[11px] font-bold tracking-[0.2em] text-[#f59e0b]">
            <span>CARGANDO SECTOR {hud.sectorIndex + 1}/{hud.sectorCount}</span>
            <span className="font-mono-num text-[#fde68a]">{pct}%</span>
          </div>

          <h2 className="mt-1.5 font-display text-2xl font-extrabold tracking-wider text-[#f5ede6]">
            {hud.sectorName}
          </h2>

          <div className="mt-3.5 h-3 w-full overflow-hidden border border-[#3a2c26] bg-[#0a0808]">
            <div
              className="h-full bg-gradient-to-r from-[#b91c1c] via-[#ea580c] to-[#f59e0b] transition-[width] duration-75"
              style={{ width: `${pct}%` }}
            />
          </div>

          <p className="mt-2.5 font-mono-num text-[11px] font-semibold tracking-wider text-[#bbaea3]">
            {hud.loadingStage || 'PREPARANDO MOTOR 128×128...'}
          </p>
        </div>
      </div>
    );
  }

  if (hud.phase === 'booster') {
    const choiceCount = hud.boosterChoices.length;
    const keyHint = choiceCount > 3 ? '[1]..[5]' : '[1] [2] [3]';
    return (
      <div
        data-testid="booster-modal"
        className="fixed inset-0 z-40 flex items-center justify-center bg-black/82 p-4"
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="booster-title"
          className={`w-full ${choiceCount > 3 ? 'max-w-5xl' : 'max-w-2xl'} border border-[#701a45] bg-[#130c11] p-5 sm:p-6 shadow-[0_0_50px_rgba(0,0,0,0.95)]`}
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#381729] pb-3">
            <div>
              <p className="font-mono-num text-[11px] font-bold tracking-[0.22em] text-[#f472b6]">
                DLC CLICHE SURVIVOR · RONDA {hud.dlcRound} COMPLETADA
              </p>
              <h2
                id="booster-title"
                className="mt-0.5 font-display text-2xl sm:text-3xl font-extrabold tracking-wider text-[#fdf2f8]"
              >
                {choiceCount > 3 ? 'RECOMPENSA DE JEFE · ELIGE 1 DE 5 BOOSTERS' : 'ELIGE UN BOOSTER DE ARENA'}
              </h2>
            </div>
            <span className="font-mono-num text-xs font-bold tracking-wider text-[#c4b5fd]">
              {hud.activeBoosters.length > 0
                ? `${hud.activeBoosters.length} ACTIVOS · PULSA ${keyHint}`
                : `PULSA ${keyHint} O HAZ CLIC`}
            </span>
          </div>

          <div
            className={`mt-4 grid grid-cols-1 gap-3 ${
              choiceCount > 3 ? 'sm:grid-cols-2 lg:grid-cols-5' : 'sm:grid-cols-3'
            }`}
          >
            {hud.boosterChoices.map((opt, idx) => {
              const meta = RARITY_META[opt.rarity];
              return (
                <button
                  key={`${opt.id}_${idx}`}
                  type="button"
                  data-testid={`booster-card-${idx}`}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    engineRef.current?.pickBooster(idx);
                  }}
                  className={`flex flex-col justify-between border-2 ${meta.borderClass} bg-[#1a1117] p-3.5 text-left transition-transform duration-150 hover:scale-[1.02] hover:bg-[#241620] active:scale-[0.98]`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className={`px-1.5 py-0.5 font-mono-num text-[10px] font-bold tracking-widest ${meta.badgeClass}`}>
                        {meta.label}
                      </span>
                      <span className="font-mono-num text-xs font-bold text-[#a89b91]">
                        [{idx + 1}]
                      </span>
                    </div>

                    <div className={`mt-2.5 font-mono-num text-xs font-bold tracking-wider ${meta.textClass}`}>
                      {opt.statTag}
                    </div>
                    <h3 className="mt-1 font-display text-xl font-extrabold leading-tight tracking-wide text-[#f8fafc]">
                      {opt.title}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#cfc2c9]">
                      {opt.description}
                    </p>
                  </div>

                  <div className="mt-3 border-t border-[#34202b] pt-2 font-mono-num text-[11px] font-bold tracking-wider text-[#f9a8d4]">
                    EQUIPAR MEJORA →
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  if (hud.phase === 'title') {
    return (
      <div className="fixed inset-0 z-30 flex flex-col items-center justify-between px-6 py-10 bg-gradient-to-b from-black/50 via-black/25 to-black/75">
        <div className="h-8" />

        {/* Centered Bespoke Inline SVG Title Lockup + Primary CTA over calm negative space */}
        <div className="flex max-w-xl flex-col items-center text-center">
          <svg
            viewBox="0 0 420 118"
            className="w-[310px] sm:w-[400px] h-auto"
            aria-label="INFERNO 160"
          >
            <defs>
              <linearGradient id="doomSteel" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#fde68a" />
                <stop offset="48%" stopColor="#f97316" />
                <stop offset="100%" stopColor="#b91c1c" />
              </linearGradient>
            </defs>
            {/* Industrial emblem frame */}
            <path
              d="M24 18 L396 18 L408 32 L408 88 L392 104 L28 104 L12 88 L12 32 Z"
              fill="#120d0c"
              fillOpacity="0.88"
              stroke="#573a32"
              strokeWidth="2.5"
            />
            <path
              d="M32 24 L388 24 L398 35 L398 84 L386 96 L34 96 L22 84 L22 35 Z"
              fill="none"
              stroke="#d9482b"
              strokeOpacity="0.55"
              strokeWidth="1"
            />
            <text
              x="210"
              y="72"
              textAnchor="middle"
              fill="url(#doomSteel)"
              stroke="#1c0806"
              strokeWidth="4"
              paintOrder="stroke fill"
              style={{
                fontFamily: 'Barlow Condensed, sans-serif',
                fontWeight: 800,
                fontSize: '54px',
                letterSpacing: '0.09em',
              }}
            >
              INFERNO 160
            </text>
            <text
              x="210"
              y="91"
              textAnchor="middle"
              fill="#d6c7ba"
              style={{
                fontFamily: 'JetBrains Mono, monospace',
                fontWeight: 700,
                fontSize: '11px',
                letterSpacing: '0.22em',
              }}
            >
              DOOM 1993 · MOTOR 128×128
            </text>
          </svg>

          <p className="mt-5 max-w-md text-sm sm:text-base font-medium text-[#dfd4c9] text-balance">
            Asciende por los pasos nevados de los Alpes hasta el laboratorio en la cumbre a 128×128 píxeles con salto, dash, hacha melee y auto-apuntado.
          </p>

          <div className="mt-7 flex flex-col items-center gap-3">
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                data-start="true"
                onClick={(e) => {
                  e.currentTarget.blur();
                  engineRef.current?.startNewGame(0);
                }}
                className="font-display border-2 border-[#f59e0b] bg-[#b91c1c] px-8 py-3 text-2xl font-extrabold tracking-widest text-[#fff7ed] transition-transform duration-150 hover:scale-[1.03] hover:bg-[#dc2626] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fbbf24]"
              >
                JUGAR AHORA
              </button>

              <button
                type="button"
                data-testid="start-cliche-dlc"
                onClick={(e) => {
                  e.currentTarget.blur();
                  engineRef.current?.startClicheDlc(true);
                }}
                className="font-display border-2 border-[#ec4899] bg-[#500724] px-6 py-3 text-2xl font-extrabold tracking-widest text-[#fdf2f8] transition-transform duration-150 hover:scale-[1.03] hover:bg-[#831843] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f472b6]"
              >
                DLC · CLICHE SURVIVOR
              </button>
            </div>

            {hud.jojoMode && (
              <div
                data-testid="jojo-title-badge"
                className="border border-[#0ea5e9] bg-[#071f33]/95 px-4 py-1.5 text-xs font-bold tracking-widest text-[#bae6fd]"
              >
                PERSONAJE SECRETO · JOJO (FINGER GUNS)
              </div>
            )}

            {hud.debugUnlocked && (
              <button
                type="button"
                data-testid="debug-mode-toggle"
                onClick={(e) => {
                  e.currentTarget.blur();
                  engineRef.current?.toggleDebugMode();
                }}
                className={`border px-4 py-1.5 text-xs font-bold tracking-widest transition-colors ${
                  hud.debugMode
                    ? 'border-[#22c55e] bg-[#0f291a] text-[#4ade80]'
                    : 'border-[#4b3b5c] bg-[#16101c]/90 text-[#c4b5fd] hover:border-[#38bdf8] hover:text-white'
                }`}
              >
                {hud.debugMode ? 'MODO DEBUG · ACTIVO' : 'MODO DEBUG · INACTIVO'}
              </button>
            )}
          </div>
        </div>

        {/* Single flat borderless control-hint line */}
        <p className="text-center text-xs sm:text-sm font-medium tracking-wide text-[#c4b6aa]">
          WASD Mover · Espacio Saltar · Shift Dash · Clic / F Disparar · 1 / V Hacha · Esc Pausa
        </p>
      </div>
    );
  }

  if (hud.phase === 'paused') {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/72 p-4">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pause-title"
          className="w-full max-w-sm border border-[#443631] bg-[#14100f] p-6 shadow-2xl"
        >
          <h2 id="pause-title" className="font-display text-3xl font-extrabold tracking-wider text-[#f5ede6]">
            JUEGO EN PAUSA
          </h2>
          <p className="mt-1 text-xs font-medium text-[#a6988e]">
            {hud.sectorName}
          </p>

          <div className="mt-5 grid grid-cols-3 gap-2 border-y border-[#2b221f] py-3 text-center">
            <div>
              <div className="text-[10px] font-bold tracking-widest text-[#94867c]">
                {hud.dlcMode ? 'RONDA' : 'SECTOR'}
              </div>
              <div className="mt-0.5 font-mono-num text-lg font-bold text-[#f3ece4]">
                {hud.dlcMode ? hud.dlcRound : `${hud.sectorIndex + 1}/${hud.sectorCount}`}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-bold tracking-widest text-[#94867c]">SALUD</div>
              <div className="mt-0.5 font-mono-num text-lg font-bold text-[#fbbf24]">{hud.hp}%</div>
            </div>
            <div>
              <div className="text-[10px] font-bold tracking-widest text-[#94867c]">
                {hud.superArmor ? 'SUPER ARMADURA' : 'ARMADURA'}
              </div>
              <div
                className={`mt-0.5 font-mono-num text-lg font-bold ${
                  hud.superArmor ? 'text-[#38bdf8]' : 'text-[#60a5fa]'
                }`}
              >
                {hud.superArmor ? `${hud.armor}/${hud.maxArmor}` : `${hud.armor}%`}
              </div>
            </div>
          </div>

          {hud.dlcMode && hud.activeBoosters.length > 0 && (
            <div className="mt-3 max-h-24 overflow-y-auto border border-[#381729] bg-[#1a1016] px-2.5 py-2">
              <div className="text-[10px] font-bold tracking-widest text-[#f472b6]">
                BOOSTERS EQUIPADOS ({hud.activeBoosters.length})
              </div>
              <ul className="mt-1 space-y-0.5 font-mono-num text-[11px] text-[#e9d5ff]">
                {hud.activeBoosters.map((b, i) => (
                  <li key={`${b}_${i}`}>• {b}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-5 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                engineRef.current?.resumeGame();
              }}
              className="font-display w-full border border-[#f59e0b] bg-[#b91c1c] py-2.5 text-xl font-bold tracking-wider text-white transition-colors hover:bg-[#dc2626]"
            >
              REANUDAR
            </button>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  if (hud.dlcMode) {
                    engineRef.current?.startClicheDlc(true);
                  } else {
                    engineRef.current?.startNewGame(0);
                  }
                }}
                className="w-full border border-[#3a2f2b] bg-[#1e1817] py-2 text-sm font-semibold text-[#e5dbd1] transition-colors hover:border-[#78655e]"
              >
                Reiniciar
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  engineRef.current?.returnToTitle();
                }}
                className="w-full border border-[#3a2f2b] bg-[#1e1817] py-2 text-sm font-semibold text-[#e5dbd1] transition-colors hover:border-[#78655e]"
              >
                Menú
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const isVictory = hud.phase === 'victory';

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/78 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="end-title"
        className="w-full max-w-sm border border-[#4a3731] bg-[#14100f] p-6 shadow-2xl"
      >
        <h2
          id="end-title"
          className={`font-display text-3xl font-extrabold tracking-wider ${
            isVictory ? 'text-[#4ade80]' : 'text-[#ef4444]'
          }`}
        >
          {isVictory ? '¡INFIERNO CONQUISTADO!' : 'CAÍDO EN COMBATE'}
        </h2>
        <p className="mt-1 text-xs font-medium text-[#a6988e]">
          {isVictory
            ? hud.dlcMode
              ? '¡V2 destruido en la Ronda 25 de Cliche Survivor!'
              : 'Todos los sectores despejados con éxito.'
            : hud.dlcMode
            ? `Derrotado en CLICHE SURVIVOR · Ronda ${hud.dlcRound}`
            : `Derrotado en ${hud.sectorName}`}
        </p>

        <div className="mt-5 grid grid-cols-3 gap-2 border-y border-[#2b221f] py-3 text-center">
          <div>
            <div className="text-[10px] font-bold tracking-widest text-[#94867c]">
              {hud.dlcMode ? 'RONDA' : 'SECTOR'}
            </div>
            <div className="mt-0.5 font-mono-num text-lg font-bold text-[#f3ece4]">
              {hud.dlcMode ? hud.dlcRound : `${hud.sectorIndex + 1}/${hud.sectorCount}`}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-bold tracking-widest text-[#94867c]">SALUD</div>
            <div className="mt-0.5 font-mono-num text-lg font-bold text-[#fbbf24]">{hud.hp}%</div>
          </div>
          <div>
            <div className="text-[10px] font-bold tracking-widest text-[#94867c]">
              {hud.superArmor ? 'SUPER ARMADURA' : 'ARMADURA'}
            </div>
            <div
              className={`mt-0.5 font-mono-num text-lg font-bold ${
                hud.superArmor ? 'text-[#38bdf8]' : 'text-[#60a5fa]'
              }`}
            >
              {hud.superArmor ? `${hud.armor}/${hud.maxArmor}` : `${hud.armor}%`}
            </div>
          </div>
        </div>

        {isVictory && hud.v2EasterEgg && !hud.dlcMode && (
          <div
            data-testid="v2-lista-easter-egg"
            className="mt-4 border border-[#f59e0b]/70 bg-[#231409] px-3 py-2.5 text-center"
          >
            <div className="text-[10px] font-bold tracking-[0.2em] text-[#fbbf24]">
              EASTER EGG DESBLOQUEADO · SIN CHEATS
            </div>
            <p className="mt-1 text-xs font-semibold text-[#fef3c7]">
              Escribe <span className="font-mono-num font-extrabold text-[#fde68a]">lista</span> con el teclado para ver todos los cheats secretos.
            </p>
          </div>
        )}

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              if (hud.dlcMode) {
                engineRef.current?.startClicheDlc(true);
              } else {
                engineRef.current?.startNewGame(isVictory ? 0 : hud.sectorIndex);
              }
            }}
            className="font-display w-full border border-[#f59e0b] bg-[#b91c1c] py-2.5 text-xl font-bold tracking-wider text-white transition-colors hover:bg-[#dc2626]"
          >
            {isVictory ? 'JUGAR DE NUEVO' : hud.dlcMode ? 'REINTENTAR ARENA' : 'REINTENTAR SECTOR'}
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              engineRef.current?.returnToTitle();
            }}
            className="w-full border border-[#3a2f2b] bg-[#1e1817] py-2 text-sm font-semibold text-[#e5dbd1] transition-colors hover:border-[#78655e]"
          >
            Volver al Menú
          </button>
        </div>
      </div>
    </div>
  );
};
