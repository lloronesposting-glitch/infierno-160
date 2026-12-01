import React, { useCallback, useEffect, useRef } from 'react';
import { Volume2, VolumeX, Map as MapIcon, Pause, RotateCcw } from 'lucide-react';
import { WEAPON_SPECS } from '../game/aimAssist';
import { DoomGameEngine } from '../game/engine';
import { HudSnapshot, WeaponId } from '../game/types';

interface HudOverlayProps {
  hud: HudSnapshot;
  engineRef: React.MutableRefObject<DoomGameEngine | null>;
}

const BASE_WEAPON_IDS: WeaponId[] = [0, 1, 2, 3, 4];

import { FACE_NORMAL_DATA_URL, FACE_PAIN_DATA_URL, FACE_DEBUG_DATA_URL } from '../game/faceData';

const FACE_NORMAL_SRC = FACE_NORMAL_DATA_URL;
const FACE_PAIN_SRC = FACE_PAIN_DATA_URL;
const FACE_DEBUG_SRC = FACE_DEBUG_DATA_URL;
const cleanedFaceCache = new Map<string, ImageData>();

export const HudOverlay: React.FC<HudOverlayProps> = ({ hud, engineRef }) => {
  const faceCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const faceImgRef = useRef<HTMLImageElement | null>(null);
  const automapCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const ghostHpRef = useRef<number>(hud.hp);
  const lastHpRef = useRef<number>(hud.hp);

  // Delayed trailing damage bar logic
  if (hud.hp < lastHpRef.current) {
    // Keep ghostHp where it was, it will catch up via CSS transition
    ghostHpRef.current = lastHpRef.current;
  } else if (hud.hp > ghostHpRef.current) {
    ghostHpRef.current = hud.hp;
  }
  lastHpRef.current = hud.hp;

  const faceSrc =
    hud.faceMood === 'pain' || hud.faceMood === 'dead'
      ? FACE_PAIN_SRC
      : hud.debugMode
      ? FACE_DEBUG_SRC
      : FACE_NORMAL_SRC;

  const drawCleanedFace = useCallback(() => {
    const c = faceCanvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    if (hud.jojoMode) {
      const w = c.width;
      const h = c.height;
      ctx.clearRect(0, 0, w, h);
      ctx.imageSmoothingEnabled = false;
      const sx = w / 24;
      const sy = h / 24;
      const px = (x: number, y: number, pw: number, ph: number, col: string) => {
        ctx.fillStyle = col;
        ctx.fillRect(Math.round(x * sx), Math.round(y * sy), Math.max(1, Math.round(pw * sx)), Math.max(1, Math.round(ph * sy)));
      };
      // Johnny-inspired knit cap with dark outline & gold horseshoe emblem
      px(3, 1, 18, 8, '#0b3b60');
      px(4, 2, 16, 6, '#0284c7');
      px(5, 2, 14, 2, '#38bdf8');
      px(10, 3, 4, 4, '#facc15');
      px(11, 4, 2, 2, '#0284c7');
      // Blonde bangs peeking under cap
      px(4, 7, 16, 2, '#eab308');
      px(5, 8, 3, 3, '#facc15');
      px(16, 8, 3, 3, '#facc15');
      // Face
      const skin = hud.faceMood === 'dead' ? '#9e7e72' : '#efc19b';
      px(5, 9, 14, 12, skin);
      px(6, 20, 12, 2, hud.faceMood === 'dead' ? '#7d625a' : '#d69e78');
      // Brows & Eyes (celeste oscuro / glowing aura on rage)
      px(6, 10, 4, 1.5, '#a16207');
      px(14, 10, 4, 1.5, '#a16207');
      if (hud.faceMood === 'dead') {
        px(7, 12, 3, 2, '#334155');
        px(14, 12, 3, 2, '#334155');
      } else if (hud.faceMood === 'rage') {
        px(6, 11.5, 4, 2.5, '#0369a1');
        px(14, 11.5, 4, 2.5, '#0369a1');
        px(7, 12, 2, 1.5, '#e0f2fe');
        px(15, 12, 2, 1.5, '#e0f2fe');
      } else {
        px(7, 12, 3, 2, '#f8fafc');
        px(14, 12, 3, 2, '#f8fafc');
        px(8, 12, 1.5, 2, '#0284c7');
        px(15, 12, 1.5, 2, '#0284c7');
      }
      // Mouth
      if (hud.faceMood === 'pain') {
        px(9, 17, 6, 3, '#7f1d1d');
      } else if (hud.faceMood === 'rage') {
        px(8, 17, 8, 2.5, '#1e293b');
        px(9, 17.5, 6, 1.5, '#f8fafc');
      } else {
        px(9, 17.5, 6, 1.5, '#9a5a44');
      }
      return;
    }

    const cached = cleanedFaceCache.get(faceSrc);
    if (cached) {
      ctx.putImageData(cached, 0, 0);
      return;
    }

    const img = faceImgRef.current;
    if (!img || !img.complete || img.naturalWidth === 0) return;

    const w = c.width;
    const h = c.height;
    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = false;
    // Fit with natural aspect ratio & 2px inset so all 4 edges connect around exterior background
    const maxW = w - 4;
    const maxH = h - 4;
    const aspect = img.naturalWidth / Math.max(1, img.naturalHeight);
    let drawW = maxW;
    let drawH = Math.round(maxW / aspect);
    if (drawH > maxH) {
      drawH = maxH;
      drawW = Math.round(maxH * aspect);
    }
    const drawX = Math.floor((w - drawW) / 2);
    const drawY = Math.floor((h - drawH) / 2);
    ctx.drawImage(img, drawX, drawY, drawW, drawH);

    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;
    const visited = new Uint8Array(w * h);
    const queue = new Int32Array(w * h);
    let head = 0;
    let tail = 0;

    // Sample corner inside drawn sprite bounds to strip any solid outer backdrop (e.g. light lilac/white)
    const sampleIdx = (drawY * w + drawX) * 4;
    const hasBgColor = data[sampleIdx + 3] >= 200;
    const bgR = data[sampleIdx];
    const bgG = data[sampleIdx + 1];
    const bgB = data[sampleIdx + 2];

    const isExteriorLight = (idx: number) => {
      const a = data[idx + 3];
      if (a < 36) return true;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      if (r > 224 && g > 224 && b > 224) return true;
      if (hasBgColor) {
        return Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB) <= 38;
      }
      return false;
    };

    const tryEnqueue = (x: number, y: number) => {
      if (x < 0 || y < 0 || x >= w || y >= h) return;
      const p = y * w + x;
      if (visited[p]) return;
      if (isExteriorLight(p * 4)) {
        visited[p] = 1;
        queue[tail++] = p;
      }
    };

    for (let x = 0; x < w; x++) {
      tryEnqueue(x, 0);
      tryEnqueue(x, h - 1);
    }
    for (let y = 0; y < h; y++) {
      tryEnqueue(0, y);
      tryEnqueue(w - 1, y);
    }

    while (head < tail) {
      const p = queue[head++];
      data[p * 4 + 3] = 0;
      const x = p % w;
      const y = (p / w) | 0;
      tryEnqueue(x + 1, y);
      tryEnqueue(x - 1, y);
      tryEnqueue(x, y + 1);
      tryEnqueue(x, y - 1);
    }

    cleanedFaceCache.set(faceSrc, imgData);
    ctx.putImageData(imgData, 0, 0);
  }, [faceSrc, hud.jojoMode, hud.faceMood]);

  useEffect(() => {
    if (hud.phase !== 'title') {
      drawCleanedFace();
    }
  }, [faceSrc, hud.phase, hud.jojoMode, hud.faceMood, drawCleanedFace]);

  // Register automap canvas directly with the 60fps engine loop
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;
    if (hud.phase === 'playing' && hud.showAutomap) {
      eng.setAutomapCanvas(automapCanvasRef.current);
    } else {
      eng.setAutomapCanvas(null);
    }
    return () => {
      eng.setAutomapCanvas(null);
    };
  }, [hud.phase, hud.showAutomap, engineRef]);

  if (hud.phase === 'title') {
    return (
      <div className="pointer-events-none fixed inset-0 z-40 flex items-start justify-end p-4">
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            tabIndex={-1}
            aria-label={hud.muted ? 'Activar sonido' : 'Silenciar sonido'}
            onClick={(e) => {
              e.currentTarget.blur();
              engineRef.current?.toggleMute();
            }}
            className="flex h-10 w-10 items-center justify-center border border-[#5c4841] bg-[#1b1514] text-[#f5ede6] transition-colors hover:border-[#f59e0b] hover:text-white"
          >
            {hud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>
      </div>
    );
  }

  const activeSpec = WEAPON_SPECS[hud.weapon];
  const activeAmmo = activeSpec.ammoType === 'melee' ? '∞' : hud.ammo[activeSpec.ammoType];
  const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const ghostPct = Math.max(hpPct, Math.min(100, (ghostHpRef.current / hud.maxHp) * 100));

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-4">
      {/* Top Perimeter Clusters */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left: Sector + Elevation + Compact Automap */}
        <div className="flex flex-col gap-2">
          <div className="border border-[#2e2623] bg-[#120f0e] px-3 py-2">
            <div className="flex items-center gap-3 text-xs font-semibold tracking-wider text-[#b5a79c]">
              <span>{hud.sectorName}</span>
              <span aria-hidden="true">·</span>
              {hud.dlcMode ? (
                <>
                  <span data-testid="hud-dlc-round" className="font-mono-num font-bold text-[#f472b6]">
                    RONDA {hud.dlcRound}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span data-testid="hud-dlc-enemies" className="font-mono-num text-[#fbbf24]">
                    {hud.dlcEnemiesLeft} ENEMIGOS
                  </span>
                  {hud.activeBoosters.length > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span data-testid="hud-dlc-boosters" className="font-mono-num text-[#38bdf8]">
                        {hud.activeBoosters.length} BOOST
                      </span>
                    </>
                  )}
                </>
              ) : (
                <span className="font-mono-num text-[#fbbf24]">
                  ALT {hud.elevation * 10}m
                </span>
              )}
              {hud.jojoMode && (
                <>
                  <span aria-hidden="true">·</span>
                  <span data-testid="hud-jojo-badge" className="text-[#38bdf8] font-bold">
                    JOJO · ∞
                  </span>
                </>
              )}
              {hud.debugMode && (
                <>
                  <span aria-hidden="true">·</span>
                  <span data-testid="hud-debug-badge" className="text-[#4ade80] font-bold">
                    DEBUG
                  </span>
                </>
              )}
            </div>
          </div>

          {hud.showAutomap && hud.phase === 'playing' && (
            <div className="hidden sm:block border border-[#3a2a24] bg-[#090807] p-1 w-fit">
              <canvas
                ref={automapCanvasRef}
                data-testid="fluid-automap"
                width={136}
                height={116}
                className="block pixelated-canvas"
              />
            </div>
          )}
        </div>

        {/* Top-Right: FPS & Utility Controls */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <span
            aria-label="Cuadros por segundo"
            className="mr-1.5 font-mono-num text-xs font-bold tracking-wider text-[#a89b91]"
          >
            {hud.fps} FPS
          </span>
          <button
            type="button"
            tabIndex={-1}
            title="Mapa [Tab]"
            aria-label="Alternar mapa"
            onClick={(e) => {
              e.currentTarget.blur();
              engineRef.current?.toggleAutomap();
            }}
            className={`flex h-9 w-9 items-center justify-center border transition-colors ${
              hud.showAutomap
                ? 'border-[#d9482b]/70 bg-[#211513] text-[#f3ece4]'
                : 'border-[#2e2623] bg-[#120f0e]/90 text-[#9c8e84] hover:text-white'
            }`}
          >
            <MapIcon className="h-4 w-4" />
          </button>
          <button
            type="button"
            tabIndex={-1}
            title="Sonido [M]"
            aria-label={hud.muted ? 'Activar sonido' : 'Silenciar'}
            onClick={(e) => {
              e.currentTarget.blur();
              engineRef.current?.toggleMute();
            }}
            className="flex h-9 w-9 items-center justify-center border border-[#2e2623] bg-[#120f0e]/90 text-[#e8dfd5] transition-colors hover:border-[#d9482b]"
          >
            {hud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            tabIndex={-1}
            title="Pausa [P]"
            aria-label="Pausar juego"
            onClick={(e) => {
              e.currentTarget.blur();
              engineRef.current?.pauseGame();
            }}
            className="flex h-9 w-9 items-center justify-center border border-[#2e2623] bg-[#120f0e]/90 text-[#e8dfd5] transition-colors hover:border-[#d9482b]"
          >
            <Pause className="h-4 w-4" />
          </button>
          <button
            type="button"
            tabIndex={-1}
            title="Reiniciar [R]"
            aria-label="Reiniciar partida"
            onClick={(e) => {
              e.currentTarget.blur();
              if (hud.dlcMode) {
                engineRef.current?.startClicheDlc(true);
              } else {
                engineRef.current?.startNewGame(0);
              }
            }}
            className="flex h-9 w-9 items-center justify-center border border-[#2e2623] bg-[#120f0e]/90 text-[#e8dfd5] transition-colors hover:border-[#d9482b]"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Center Deviating Aim-Bar Reticle + Multi-Boss Health Bars + Transient Sector Banner */}
      {hud.phase === 'playing' && (
        <>
          {hud.bosses.length > 0 && (
            <div
              data-testid="boss-health-bar"
              className="pointer-events-none fixed left-1/2 top-3 -translate-x-1/2 flex flex-col gap-1.5 w-[260px] sm:w-[340px]"
            >
              {hud.bosses.map((b) => {
                const isSuccubus = b.kind === 'succubus';
                const isHelllord = b.kind === 'helllord';
                const isV2 = b.kind === 'v2';
                return (
                  <div
                    key={b.id}
                    data-testid={`boss-health-bar-${b.kind}`}
                    className={`border px-3 py-1.5 ${
                      isV2
                        ? 'border-[#f59e0b] bg-[#1a0a0c]'
                        : isSuccubus
                        ? 'border-[#701a4b] bg-[#160a14]'
                        : isHelllord
                        ? 'border-[#7c2d12] bg-[#160a08]'
                        : 'border-[#5c1e1b] bg-[#140b0b]'
                    }`}
                  >
                    <div
                      className={`flex items-baseline justify-between gap-2 text-[10px] font-bold tracking-widest ${
                        isV2 ? 'text-[#fde68a]' : isSuccubus ? 'text-[#f9a8d4]' : 'text-[#fca5a5]'
                      }`}
                    >
                      <span className="truncate">{b.name}</span>
                      <span className="font-mono-num text-[#fef2f2] shrink-0">
                        {b.hp}/{b.maxHp}
                      </span>
                    </div>
                    <div className="mt-1 h-2 w-full bg-[#2a1212] overflow-hidden">
                      <div
                        className={`h-full ${
                          isV2
                            ? 'bg-gradient-to-r from-[#dc2626] via-[#ef4444] to-[#facc15]'
                            : isSuccubus
                            ? 'bg-gradient-to-r from-[#be185d] via-[#ec4899] to-[#f472b6]'
                            : isHelllord
                            ? 'bg-gradient-to-r from-[#b91c1c] via-[#ef4444] to-[#f59e0b]'
                            : 'bg-gradient-to-r from-[#dc2626] via-[#ef4444] to-[#f97316]'
                        }`}
                        style={{ width: `${Math.max(0, Math.min(100, (b.hp / b.maxHp) * 100))}%` }}
                      />
                    </div>
                    {b.shieldMaxHp > 0 && b.shieldHp > 0 && (
                      <div data-testid="boss-shield-bar" className="mt-1.5">
                        <div className="flex items-baseline justify-between gap-2 text-[9px] font-bold tracking-widest text-[#f9a8d4]">
                          <span>BARRERA ABISAL · {b.shieldTimer.toFixed(1)}s</span>
                          <span className="font-mono-num text-[#fdf2f8]">
                            {b.shieldHp}/{b.shieldMaxHp}
                          </span>
                        </div>
                        <div className="mt-0.5 h-1.5 w-full bg-[#2e1026] overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-[#db2777] via-[#ec4899] to-[#f472b6]"
                            style={{
                              width: `${Math.max(0, Math.min(100, (b.shieldHp / b.shieldMaxHp) * 100))}%`,
                            }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {hud.bannerText && (
            <div
              className={`pointer-events-none fixed left-1/2 -translate-x-1/2 text-center ${
                hud.bosses.length > 1
                  ? hud.bosses.some((b) => b.shieldHp > 0)
                    ? 'top-36'
                    : 'top-28'
                  : hud.bossShieldHp > 0
                  ? 'top-24'
                  : hud.bossMaxHp > 0
                  ? 'top-20'
                  : 'top-16'
              }`}
            >
              <div className="font-display text-xl sm:text-2xl font-extrabold tracking-widest text-[#f6d365] bg-[#0e0b0a] px-3 py-0.5 border border-[#f6d365]/30">
                {hud.bannerText}
              </div>
            </div>
          )}
        </>
      )}

      {/* Bottom Minimalist Doom Status Bar */}
      <div className="mx-auto w-full max-w-[740px] border border-[#342a26] bg-[#141110] px-3 py-2">
        <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 sm:gap-3">
          {/* Health & Armor */}
          <div className="flex items-center gap-3">
            <div className="min-w-[96px]">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[10px] font-bold tracking-widest text-[#a6988e]">SALUD</span>
                <span
                  data-testid="hud-hp"
                  className={`font-mono-num text-xl font-bold leading-none ${
                    hud.hp <= 25 ? 'text-[#ef4444]' : 'text-[#f5ede6]'
                  }`}
                >
                  {hud.hp}%
                </span>
              </div>
              <div className="relative mt-1.5 h-2 w-full bg-[#261f1d] overflow-hidden">
                <div
                  className="absolute inset-y-0 left-0 bg-[#f59e0b]/70"
                  style={{ width: `${ghostPct}%` }}
                />
                <div
                  className="absolute inset-y-0 left-0 bg-[#dc2626]"
                  style={{ width: `${hpPct}%` }}
                />
              </div>
            </div>

            {hud.superArmor ? (
              <div
                data-testid="hud-super-armor"
                className="min-w-[128px] border border-[#0ea5e9]/70 bg-[#0b1926] px-2 py-1"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[9px] font-bold tracking-widest text-[#38bdf8]">
                    SUPER ARMADURA
                  </span>
                  <span
                    data-testid="hud-armor-value"
                    className="font-mono-num text-base font-bold leading-none text-[#fde68a]"
                  >
                    {hud.armor}/{hud.maxArmor}
                  </span>
                </div>
                <div className="relative mt-1 h-2 w-full bg-[#132638] overflow-hidden">
                  <div
                    className="absolute inset-y-0 left-0 bg-gradient-to-r from-[#06b6d4] via-[#38bdf8] to-[#facc15]"
                    style={{ width: `${Math.max(0, Math.min(100, (hud.armor / Math.max(1, hud.maxArmor)) * 100))}%` }}
                  />
                </div>
                <div className="mt-0.5 flex items-center justify-between text-[8px] font-mono-num font-bold tracking-wider text-[#7dd3fc]">
                  <span>50/50 · MÁX 200</span>
                </div>
              </div>
            ) : (
              <div className="min-w-[78px]">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[10px] font-bold tracking-widest text-[#a6988e]">ARMADURA</span>
                  <span
                    data-testid="hud-armor-value"
                    className="font-mono-num text-xl font-bold leading-none text-[#60a5fa]"
                  >
                    {hud.armor}%
                  </span>
                </div>
                <div className="relative mt-1.5 h-2 w-full bg-[#261f1d] overflow-hidden">
                  <div
                    className="absolute inset-y-0 left-0 bg-[#3b82f6]"
                    style={{ width: `${Math.min(100, hud.armor)}%` }}
                  />
                </div>
              </div>
            )}

            <div className="hidden sm:block min-w-[66px]">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[10px] font-bold tracking-widest text-[#a6988e]">DASH</span>
                <span
                  data-testid="hud-dash-pct"
                  className={`font-mono-num text-xs font-bold leading-none ${
                    hud.dashCharge > 1 ? 'text-[#4ade80]' : 'text-[#facc15]'
                  }`}
                >
                  {Math.round(hud.dashCharge * 100)}%
                </span>
              </div>
              <div
                data-testid="hud-dash-bar"
                className="relative mt-2 h-2 w-full bg-[#261f1d] overflow-hidden"
              >
                <div
                  className="absolute inset-y-0 left-0 bg-[#eab308]"
                  style={{ width: `${Math.min(1, hud.dashCharge) * 100}%` }}
                />
                {hud.maxDash > 1 && (
                  <div
                    data-testid="hud-dash-green"
                    className="absolute inset-y-0 left-0 bg-[#22c55e]"
                    style={{ width: `${Math.max(0, Math.min(1, hud.dashCharge - 1)) * 100}%` }}
                  />
                )}
              </div>
            </div>
          </div>

          {/* Character Pixel Face (Normal / Damage / Debug Mode) */}
          <div className="flex items-center justify-center border border-[#3a2f2b] bg-[#0c0a0a] p-0.5">
            <img
              ref={faceImgRef}
              src={faceSrc}
              alt="Cara del personaje"
              data-testid="hud-face-img"
              onLoad={drawCleanedFace}
              className="hidden"
            />
            <canvas
              ref={faceCanvasRef}
              data-testid="hud-face-canvas"
              width={40}
              height={40}
              className="h-9 w-9 pixelated-canvas"
            />
          </div>

          {/* Active Ammo + Weapon Slots */}
          <div className="flex items-center gap-3">
            <div className="text-right min-w-[92px]">
              <div
                data-testid="hud-weapon-name"
                className={`text-[10px] font-bold tracking-widest ${
                  hud.jojoMode ? 'text-[#7dd3fc]' : 'text-[#a6988e]'
                }`}
              >
                {hud.jojoMode
                  ? 'FINGER GUNS'
                  : hud.weapon === 0
                  ? hud.debugMode
                    ? 'MINI PLASMA'
                    : hud.plasmaAxe
                    ? 'HACHA PLASMA'
                    : activeSpec.shortName
                  : activeSpec.shortName}
              </div>
              {hud.jojoMode ? (
                hud.jojoReloadTimer > 0 ? (
                  <div data-testid="hud-ammo" className="mt-0.5">
                    <div className="font-mono-num text-xs font-bold leading-none text-[#38bdf8]">
                      RECARGA {hud.jojoReloadTimer.toFixed(1)}s
                    </div>
                    <div className="mt-1 h-1.5 w-full bg-[#0b253a] overflow-hidden">
                      <div
                        className="h-full bg-[#0ea5e9]"
                        style={{
                          width: `${Math.max(0, Math.min(100, (1 - hud.jojoReloadTimer) * 100))}%`,
                        }}
                      />
                    </div>
                  </div>
                ) : (
                  <div data-testid="hud-ammo" className="flex flex-col items-end">
                    <div className="font-mono-num text-lg font-bold leading-none text-[#38bdf8]">
                      {hud.jojoShotsLeft}/5 · ∞
                    </div>
                    <div className="mt-1 flex items-center gap-0.5">
                      {[0, 1, 2, 3, 4].map((pip) => (
                        <span
                          key={pip}
                          className={`h-1.5 w-2.5 border ${
                            pip < hud.jojoShotsLeft
                              ? 'border-[#bae6fd] bg-[#0284c7]'
                              : 'border-[#16324a] bg-[#091826]'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                )
              ) : (
                <div
                  data-testid="hud-ammo"
                  className={`font-mono-num text-xl font-bold leading-none ${
                    hud.jojoMode ? 'text-[#38bdf8]' : 'text-[#fbbf24]'
                  }`}
                >
                  {hud.jojoMode ? '∞' : activeAmmo}
                </div>
              )}
            </div>

            <div className="pointer-events-auto flex items-center gap-1">
              {(hud.unlockedWeapons[5] ? [...BASE_WEAPON_IDS, 5 as WeaponId] : BASE_WEAPON_IDS).map((wid) => {
                const spec = WEAPON_SPECS[wid];
                const unlocked = hud.unlockedWeapons[wid];
                const active = hud.weapon === wid;
                const label = hud.jojoMode
                  ? wid === 1
                    ? 'Seleccionar Finger Guns'
                    : `Bloqueado en modo Jojo (${spec.name})`
                  : `Seleccionar ${spec.name}`;
                return (
                  <button
                    key={wid}
                    type="button"
                    tabIndex={-1}
                    disabled={!unlocked}
                    aria-label={label}
                    data-testid={wid === 5 ? 'weapon-slot-6' : `weapon-slot-${spec.key}`}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      engineRef.current?.selectWeapon(wid);
                    }}
                    className={`flex h-9 min-w-[28px] items-center justify-center border px-1.5 font-mono-num text-xs font-bold transition-colors ${
                      active
                        ? wid === 5
                          ? 'border-[#ef4444] bg-[#450a0a] text-[#fca5a5]'
                          : hud.jojoMode
                          ? 'border-[#38bdf8] bg-[#082f49] text-[#bae6fd]'
                          : 'border-[#d9482b] bg-[#3b1712] text-[#fbbf24]'
                        : unlocked
                        ? 'border-[#2e2623] bg-[#1a1514] text-[#cfc4ba] hover:border-[#6e5b54]'
                        : 'border-[#1f1a18] bg-[#110e0d] text-[#4e433e] cursor-not-allowed'
                    }`}
                  >
                    {spec.key}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
