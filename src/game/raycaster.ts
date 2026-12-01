import {
  LEFT_INDEX_TIP,
  LEFT_THUMB_TIP,
  RIGHT_INDEX_TIP,
  RIGHT_THUMB_TIP,
} from './fingerHands';
import {
  BOSS_SPRITE_SIZE,
  FLOOR_SIZE,
  GameAssets,
  HELLLORD_SPRITE_SIZE,
  IS_LITTLE_ENDIAN,
  JOJO_HAND_H,
  JOJO_HAND_W,
  packRgba,
  shadeColor,
  SPRITE_SIZE,
  SUCCUBUS_SPRITE_SIZE,
  TEX_SIZE,
  V2_SPRITE_SIZE,
  WEAPON_H,
  WEAPON_W,
} from './textures';
import { Enemy, HALF_FOV, HALF_H, Particle, Projectile, RENDER_H, RENDER_W, WeaponId, WorldBanner, WorldItem } from './types';

interface DrawableSprite {
  distSq: number;
  x: number;
  y: number;
  z: number;
  tex: Uint32Array;
  size: number;
  scale: number;
  zOffset: number;
  hitFlash: boolean;
  windupGlow: boolean;
  fullBright: boolean;
  shieldGlow: boolean;
}

const MAX_SPRITES = 48;
export const MAX_RENDER_DIST = 14;
export const MAX_ONSCREEN_ENEMIES = 4;
const BOSS_RENDER_DIST = 24;
const BOSS_RENDER_DIST_SQ = BOSS_RENDER_DIST * BOSS_RENDER_DIST;
const MIN_RAY_DIST = 0.14;
const MAX_COL_FASCIAS = 4;
const SKY_TEX_W = 512;

export class DoomRaycaster {
  private rw = RENDER_W;
  private rh = RENDER_H;
  private halfH = HALF_H;
  private imageData: ImageData;
  private pixels: Uint32Array;
  private depthBuf = new Float32Array(RENDER_W * RENDER_H);
  private wallDepth = new Float32Array(RENDER_W);
  private cameraXArr = new Float32Array(RENDER_W);
  private invDyLut = new Float32Array(RENDER_H);
  private skyHills = new Int16Array(SKY_TEX_W);
  private skyPanorama = new Uint32Array(SKY_TEX_W * RENDER_H);
  private cachedSkyTint = -1;
  private cachedIsHellSky = false;
  private sprites: DrawableSprite[] = [];
  private spriteCount = 0;
  private topEnemies: Array<Enemy | null> = [null, null, null, null];
  private topEnemyScores = new Float32Array(MAX_ONSCREEN_ENEMIES);
  private roofTierCache = new WeakMap<number[], Uint8Array>();
  private hasCeilingsCache = new WeakMap<number[], boolean>();
  private pentagramMaskCache = new WeakMap<ReadonlyArray<{ x: number; y: number }>, { key: string; mask: Int8Array<ArrayBuffer> }>();
  private pentagramMask: Int8Array<ArrayBuffer> = new Int8Array(0);
  private fogLut = new Float32Array(512);
  private cachedHellFloorRef: Uint32Array | null = null;
  private hellFloorGlowMask = new Uint8Array(FLOOR_SIZE * FLOOR_SIZE);

  // Pre-allocated per-column deferred awning fascia stack (zero GC)
  private fasciaStartArr = new Int16Array(MAX_COL_FASCIAS);
  private fasciaEndArr = new Int16Array(MAX_COL_FASCIAS);
  private fasciaTopHArr = new Float32Array(MAX_COL_FASCIAS);
  private fasciaBotHArr = new Float32Array(MAX_COL_FASCIAS);
  private fasciaDistArr = new Float32Array(MAX_COL_FASCIAS);
  private fasciaTexXArr = new Uint8Array(MAX_COL_FASCIAS);
  private fasciaLightArr = new Float32Array(MAX_COL_FASCIAS);

  constructor(ctx: CanvasRenderingContext2D) {
    this.imageData = ctx.createImageData(this.rw, this.rh);
    this.pixels = new Uint32Array(this.imageData.data.buffer);
    for (let i = 0; i < MAX_SPRITES; i++) {
      this.sprites.push({
        distSq: 0,
        x: 0,
        y: 0,
        z: 0,
        tex: new Uint32Array(0),
        size: SPRITE_SIZE,
        scale: 1,
        zOffset: 0,
        hitFlash: false,
        windupGlow: false,
        fullBright: false,
        shieldGlow: false,
      });
    }
    this.initResolutionLuts();
    for (let i = 0; i < 512; i++) {
      const d = i / 32;
      this.fogLut[i] = d > 9 ? Math.max(0.24, 1 - (d - 9) * 0.145) : 1;
    }
    for (let i = 0; i < SKY_TEX_W; i++) {
      const a = (i / SKY_TEX_W) * Math.PI * 2;
      this.skyHills[i] = Math.round(
        10 +
          Math.abs(Math.sin(a * 3)) * 13 +
          Math.abs(Math.cos(a * 7 + 0.7)) * 8 +
          Math.sin(a * 17) * 2
      );
    }
  }

  private initResolutionLuts() {
    for (let x = 0; x < this.rw; x++) {
      this.cameraXArr[x] = (2 * x) / this.rw - 1;
    }
    this.invDyLut[0] = 1;
    for (let dy = 1; dy < this.rh; dy++) {
      this.invDyLut[dy] = 1 / dy;
    }
  }

  public setResolution(ctx: CanvasRenderingContext2D, w: number, h: number) {
    if (this.rw === w && this.rh === h) return;
    this.rw = w;
    this.rh = h;
    this.halfH = h >> 1;
    this.imageData = ctx.createImageData(w, h);
    this.pixels = new Uint32Array(this.imageData.data.buffer);
    this.depthBuf = new Float32Array(w * h);
    this.wallDepth = new Float32Array(w);
    this.cameraXArr = new Float32Array(w);
    this.invDyLut = new Float32Array(h);
    this.skyPanorama = new Uint32Array(SKY_TEX_W * h);
    this.cachedSkyTint = -1;
    this.initResolutionLuts();
  }

  public prewarmSectorCaches(
    ceilingTint: number,
    ceilings: number[],
    grid: number[],
    mapW: number,
    mapH: number,
    floorTexId = 0
  ) {
    this.ensureSkyPanorama(ceilingTint, floorTexId === 3);
    this.getRoofTiers(ceilings, grid, mapW, mapH);
  }

  private ensureSkyPanorama(ceilingTint: number, isHellSky = false) {
    if (this.cachedSkyTint === ceilingTint && this.cachedIsHellSky === isHellSky) return;
    this.cachedSkyTint = ceilingTint;
    this.cachedIsHellSky = isHellSky;

    const skyR = ceilingTint & 255;
    const skyG = (ceilingTint >> 8) & 255;
    const skyB = (ceilingTint >> 16) & 255;
    const baseHorizon = this.halfH;
    const hillScale = this.rh / RENDER_H;
    const snowFarCol = isHellSky ? packRgba(235, 78, 22) : packRgba(214, 226, 242);
    const snowNearCol = isHellSky ? packRgba(255, 138, 38) : packRgba(188, 204, 224);

    for (let y = 0; y < this.rh; y++) {
      const t = Math.max(0, Math.min(1, y / Math.max(1, baseHorizon)));
      const cloudBand = ((y >> 2) + (y >> 3)) & 1;
      const gradR = isHellSky
        ? Math.min(255, (skyR * (0.42 + t * 0.95) + t * 88 + (cloudBand ? 10 : 0)) | 0)
        : Math.min(255, (skyR * (0.65 + t * 0.7) + t * 54 + (cloudBand ? 6 : 0)) | 0);
      const gradG = isHellSky
        ? Math.min(255, (skyG * (0.4 + t * 0.85) + t * 24 + (cloudBand ? 4 : 0)) | 0)
        : Math.min(255, (skyG * (0.68 + t * 0.72) + t * 56 + (cloudBand ? 6 : 0)) | 0);
      const gradB = isHellSky
        ? Math.min(255, (skyB * (0.35 + t * 0.65) + t * 14 + (cloudBand ? 3 : 0)) | 0)
        : Math.min(255, (skyB * (0.78 + t * 0.72) + t * 62 + (cloudBand ? 8 : 0)) | 0);
      const skyCol = packRgba(gradR, gradG, gradB);
      const farPeakCol = isHellSky
        ? packRgba(44, 14, 14)
        : packRgba((gradR * 0.56) | 0, (gradG * 0.6) | 0, (gradB * 0.68) | 0);
      const nearPeakCol = isHellSky
        ? packRgba(24, 8, 9)
        : packRgba((gradR * 0.36) | 0, (gradG * 0.4) | 0, (gradB * 0.48) | 0);
      const rowOff = y * SKY_TEX_W;

      for (let x = 0; x < SKY_TEX_W; x++) {
        const farH = (this.skyHills[x] * (isHellSky ? 1.32 : 1.18) * hillScale) | 0;
        const nearH = (this.skyHills[(x + 110) & 511] * (isHellSky ? 0.92 : 0.78) * hillScale) | 0;
        const farPeakTop = baseHorizon - farH - (3 * hillScale | 0);
        const nearPeakTop = baseHorizon - nearH;
        if (y >= nearPeakTop) {
          this.skyPanorama[rowOff + x] =
            y - nearPeakTop < Math.max(isHellSky ? 1 : 2, (nearH * (isHellSky ? 0.14 : 0.28)) | 0)
              ? snowNearCol
              : nearPeakCol;
        } else if (y >= farPeakTop) {
          this.skyPanorama[rowOff + x] =
            y - farPeakTop < Math.max(isHellSky ? 2 : 3, (farH * (isHellSky ? 0.18 : 0.34)) | 0)
              ? snowFarCol
              : farPeakCol;
        } else {
          this.skyPanorama[rowOff + x] = skyCol;
        }
      }
    }
  }

  private getRoofTiers(ceilings: number[], grid: number[], mapW: number, mapH: number): Uint8Array {
    let cached = this.roofTierCache.get(ceilings);
    if (cached && cached.length === mapW * mapH) return cached;
    cached = new Uint8Array(mapW * mapH);
    let anyCeiling = false;
    for (let y = 0; y < mapH; y++) {
      for (let x = 0; x < mapW; x++) {
        const idx = y * mapW + x;
        if (ceilings[idx] <= 0) continue;
        anyCeiling = true;
        const inner =
          x > 0 &&
          x < mapW - 1 &&
          y > 0 &&
          y < mapH - 1 &&
          ceilings[idx - 1] > 0 &&
          ceilings[idx + 1] > 0 &&
          ceilings[idx - mapW] > 0 &&
          ceilings[idx + mapW] > 0 &&
          grid[idx - 1] === 0 &&
          grid[idx + 1] === 0 &&
          grid[idx - mapW] === 0 &&
          grid[idx + mapW] === 0;
        cached[idx] = inner ? 2 : 1;
      }
    }
    this.roofTierCache.set(ceilings, cached);
    this.hasCeilingsCache.set(ceilings, anyCeiling);
    return cached;
  }

  private getHellGlowMask(hellFloorTex: Uint32Array): Uint8Array {
    if (this.cachedHellFloorRef !== hellFloorTex) {
      this.cachedHellFloorRef = hellFloorTex;
      const mask = this.hellFloorGlowMask;
      for (let i = 0; i < hellFloorTex.length; i++) {
        const col = hellFloorTex[i];
        mask[i] = (col & 255) > 190 && ((col >> 8) & 255) < 155 ? 1 : 0;
      }
    }
    return this.hellFloorGlowMask;
  }

  private getPentagramMask(
    pentagrams: ReadonlyArray<{ x: number; y: number }>,
    mapW: number,
    mapH: number
  ): Int8Array<ArrayBuffer> {
    const totalCells = mapW * mapH;
    const key = `${mapW}x${mapH}`;
    const entry = this.pentagramMaskCache.get(pentagrams);
    if (entry && entry.key === key && entry.mask.length === totalCells) {
      return entry.mask;
    }
    const mask = new Int8Array(totalCells);
    mask.fill(-1);
    for (let pi = 0; pi < pentagrams.length; pi++) {
      const px0 = Math.max(0, Math.floor(pentagrams[pi].x - 1.0));
      const px1 = Math.min(mapW - 1, Math.floor(pentagrams[pi].x + 1.0));
      const py0 = Math.max(0, Math.floor(pentagrams[pi].y - 1.0));
      const py1 = Math.min(mapH - 1, Math.floor(pentagrams[pi].y + 1.0));
      for (let ty = py0; ty <= py1; ty++) {
        const rowOff = ty * mapW;
        for (let tx = px0; tx <= px1; tx++) {
          mask[rowOff + tx] = pi;
        }
      }
    }
    this.pentagramMaskCache.set(pentagrams, { key, mask });
    return mask;
  }

  public renderFrame(
    ctx: CanvasRenderingContext2D,
    assets: GameAssets,
    grid: number[],
    elevations: number[],
    ceilings: number[],
    mapW: number,
    mapH: number,
    floorTexId: number,
    ceilingTint: number,
    camX: number,
    camY: number,
    camZ: number,
    camAngle: number,
    pitchOffsetPx: number,
    exitUnlocked: boolean,
    muzzleFlash: number,
    hurtFlash: number,
    pickupFlash: number,
    dashFlash: number,
    enemies: ReadonlyArray<Enemy>,
    items: ReadonlyArray<WorldItem>,
    projectiles: ReadonlyArray<Projectile>,
    particles: ReadonlyArray<Particle>,
    activeWeapon: WeaponId,
    weaponBobX: number,
    weaponBobY: number,
    weaponRecoilY: number,
    weaponFiring: boolean,
    showWeapon: boolean,
    timeSec: number,
    slashProgress = 0.45,
    debugMode = false,
    banners: ReadonlyArray<WorldBanner> = [],
    aimLocked = false,
    swordComboStep = 0,
    pentagrams: ReadonlyArray<{ x: number; y: number }> = [],
    swordChargeRatio = 0,
    plasmaAxe = false,
    jojoMode = false,
    jojoActiveHand = 0,
    jojoReloading = false,
    jojoReloadProgress = 0,
    jojoFireProgress = 0
  ) {
    const rw = this.rw;
    const rh = this.rh;
    const halfH = this.halfH;
    const resScale = rw / RENDER_W;

    const pxBuf = this.pixels;
    const depthBuf = this.depthBuf;
    const wallDepth = this.wallDepth;
    const invDyLut = this.invDyLut;
    const fogLut = this.fogLut;
    const roofTiers = this.getRoofTiers(ceilings, grid, mapW, mapH);
    const hasCeilings = this.hasCeilingsCache.get(ceilings) ?? true;
    const isHellArena = floorTexId === 3;
    const hellFloorTex = assets.hellFloor;
    const hellGlowMask = isHellArena ? this.getHellGlowMask(hellFloorTex) : null;
    this.ensureSkyPanorama(ceilingTint, isHellArena);
    const skyPanorama = this.skyPanorama;
    const pentagramActive = pentagrams.length > 0;
    if (pentagramActive) {
      this.pentagramMask = this.getPentagramMask(pentagrams, mapW, mapH);
    }

    const dirX = Math.cos(camAngle);
    const dirY = Math.sin(camAngle);
    const planeScale = Math.tan(HALF_FOV);
    const planeX = -dirY * planeScale;
    const planeY = dirX * planeScale;

    const eyeZ = camZ + 0.54;
    const scaledPitch = (pitchOffsetPx * resScale) | 0;
    const horizon = Math.max(16, Math.min(rh - 16, halfH + scaledPitch));
    const horizonShift = horizon - halfH;
    const skyAngleIdx = (((camAngle / (Math.PI * 2)) * SKY_TEX_W) | 0) & 511;

    const skyR = ceilingTint & 255;
    const skyG = (ceilingTint >> 8) & 255;
    const skyB = (ceilingTint >> 16) & 255;

    // Pre-clear depth and pixel buffers so HOM/slime trails can never occur
    depthBuf.fill(1e9);
    wallDepth.fill(1e9);
    const horizonSplitRow = Math.min(pxBuf.length, (horizon + 1) * rw);
    const skyFallbackCol = packRgba((skyR * 0.52) | 0, (skyG * 0.56) | 0, (skyB * 0.64) | 0);
    const hazeCol = packRgba((skyR * 0.28 + 20) | 0, (skyG * 0.3 + 22) | 0, (skyB * 0.34 + 28) | 0);
    pxBuf.fill(skyFallbackCol, 0, horizonSplitRow);
    if (horizonSplitRow < pxBuf.length) {
      pxBuf.fill(hazeCol, horizonSplitRow);
    }

    const outdoorFloorBaseCol =
      floorTexId === 3
        ? packRgba(46, 20, 18)
        : floorTexId === 0
        ? packRgba(74, 52, 46)
        : packRgba(126, 132, 144);
    const labFloorBaseCol = packRgba(60, 64, 72);
    const awningUnderTex = assets.awningUnder;
    const awningRoofTex = assets.awningRoof;
    const awningFasciaTex = assets.awningFascia;
    const flashBoost = muzzleFlash * 0.45;
    const maxRenderDistSq = MAX_RENDER_DIST * MAX_RENDER_DIST;
    const invDet = 1.0 / (planeX * dirY - dirX * planeY);
    const leFast = IS_LITTLE_ENDIAN;
    void particles;
    void hurtFlash;
    void pickupFlash;
    void dashFlash;

    // 1. Front-to-back 2.5D Heightmap + Awning Roof Structures + Wall Raycasting
    for (let x = 0; x < rw; x++) {
      const cameraX = this.cameraXArr[x];
      const rayDirX = dirX + planeX * cameraX;
      const rayDirY = dirY + planeY * cameraX;

      let mapX = Math.floor(camX);
      let mapY = Math.floor(camY);

      const deltaDistX = rayDirX === 0 ? 1e30 : Math.abs(1 / rayDirX);
      const deltaDistY = rayDirY === 0 ? 1e30 : Math.abs(1 / rayDirY);

      let stepX = 0;
      let stepY = 0;
      let sideDistX = 0;
      let sideDistY = 0;

      if (rayDirX < 0) {
        stepX = -1;
        sideDistX = (camX - mapX) * deltaDistX;
      } else {
        stepX = 1;
        sideDistX = (mapX + 1.0 - camX) * deltaDistX;
      }

      if (rayDirY < 0) {
        stepY = -1;
        sideDistY = (camY - mapY) * deltaDistY;
      } else {
        stepY = 1;
        sideDistY = (mapY + 1.0 - camY) * deltaDistY;
      }

      let yTop = 0;
      let portalTop = 0;
      let yBottom = rh - 1;

      const startOutOfBounds = mapX < 0 || mapY < 0 || mapX >= mapW || mapY >= mapH;
      let curCellIdx = startOutOfBounds ? -1 : mapY * mapW + mapX;
      let curWallType = startOutOfBounds ? 0 : grid[curCellIdx];
      let curFloorH = startOutOfBounds ? 0 : elevations[curCellIdx];
      let curCeilH = startOutOfBounds ? 0 : ceilings[curCellIdx];
      let curRoofTier = startOutOfBounds ? 0 : roofTiers[curCellIdx];
      let curWallTopH =
        curWallType > 0
          ? Math.max(
              curCeilH > 0 ? curCeilH + (curRoofTier === 2 ? 0.68 : 0.36) : 0,
              curFloorH + (curWallType === 1 || curWallType === 4 || curWallType === 9 ? 1.85 : 1.75)
            )
          : 0;
      let curDist = MIN_RAY_DIST;
      let side = 0;
      let fasciaCount = 0;
      let sawExterior = curCeilH === 0;
      const pentagramTex = assets.pentagramFloor;
      const pentagramPulse = 0.94 + Math.sin(timeSec * 4.2) * 0.14;

      for (let stepIter = 0; stepIter < 32 && curDist < MAX_RENDER_DIST && yTop <= yBottom; stepIter++) {
        let nextDist: number;
        if (sideDistX < sideDistY) {
          nextDist = sideDistX;
          sideDistX += deltaDistX;
          mapX += stepX;
          side = 0;
        } else {
          nextDist = sideDistY;
          sideDistY += deltaDistY;
          mapY += stepY;
          side = 1;
        }
        if (nextDist < MIN_RAY_DIST) nextDist = MIN_RAY_DIST;
        const clampedNextDist = nextDist > MAX_RENDER_DIST ? MAX_RENDER_DIST : nextDist;

        // Floor span for [curDist .. clampedNextDist] (open cells only, with DLC pentagram floor sampling)
        if (curWallType === 0 && eyeZ > curFloorH && curDist < MAX_RENDER_DIST) {
          const dz = (eyeZ - curFloorH) * rh;
          const yNear = horizon + dz / curDist;
          const yFar = horizon + dz / clampedNextDist;
          const spanStart = Math.max(yTop, horizon + 1, Math.ceil(yFar));
          const spanEnd = Math.min(yBottom, Math.floor(yNear));

          if (spanStart <= spanEnd) {
            const baseCol = curCeilH > 0 ? labFloorBaseCol : outdoorFloorBaseCol;
            const elevBoost = curFloorH * 0.12;
            const pgIdx = pentagramActive && curCellIdx >= 0 ? this.pentagramMask[curCellIdx] : -1;
            const pgCenter = pgIdx >= 0 ? pentagrams[pgIdx] : null;
            let idx = spanStart * rw + x;
            const pMask = this.pentagramMask;
            if (isHellArena && curCeilH === 0 && pgCenter === null && leFast && hellGlowMask !== null) {
              // Dedicated ultra-fast volcanic magma floor path for Round 20 Hell Arena
              const baseGlowQ = 243;
              const lightBase = 0.92 + elevBoost;
              for (let y = spanStart; y <= spanEnd; y++) {
                const rowDist = dz * invDyLut[y - horizon];
                if (rowDist < depthBuf[idx]) {
                  const fogIdx = (rowDist * 32) | 0;
                  const fog = fogIdx < 512 ? fogLut[fogIdx] : 0.24;
                  let rawL = lightBase - rowDist * 0.05;
                  if (rawL < 0.22) rawL = 0.22;
                  else if (rawL > 1.0) rawL = 1.0;
                  let q = ((rawL * fog) * 256) | 0;
                  const fx = camX + rayDirX * rowDist;
                  const fy = camY + rayDirY * rowDist;
                  const texIdx = ((((fy * FLOOR_SIZE) | 0) & 31) << 5) + (((fx * FLOOR_SIZE) | 0) & 31);
                  const sampleCol = hellFloorTex[texIdx];
                  if (hellGlowMask[texIdx] && q < baseGlowQ) q = baseGlowQ;
                  pxBuf[idx] =
                    0xff000000 |
                    (((((sampleCol >> 16) & 255) * q) >> 8) << 16) |
                    (((((sampleCol >> 8) & 255) * q) >> 8) << 8) |
                    (((sampleCol & 255) * q) >> 8);
                  depthBuf[idx] = rowDist;
                }
                idx += rw;
              }
            } else {
              void pMask;
              for (let y = spanStart; y <= spanEnd; y++) {
                const rowDist = dz * invDyLut[y - horizon];
                if (rowDist < depthBuf[idx]) {
                  const fogIdx = (rowDist * 32) | 0;
                  const fog = fogIdx < 512 ? fogLut[fogIdx] : 0.24;
                  const light = Math.max(0.22, Math.min(1.0, 0.92 + elevBoost - rowDist * 0.05)) * fog;
                  let sampleCol = baseCol;
                  let sampleLight = light;
                  if (pgCenter !== null) {
                    const fx = camX + rayDirX * rowDist;
                    const fy = camY + rayDirY * rowDist;
                    const pu = ((fx - pgCenter.x + 1.0) * 16) | 0;
                    const pv = ((fy - pgCenter.y + 1.0) * 16) | 0;
                    if (pu >= 0 && pu < FLOOR_SIZE && pv >= 0 && pv < FLOOR_SIZE) {
                      sampleCol = pentagramTex[(pv << 5) + pu];
                      sampleLight = Math.min(1.25, light * pentagramPulse);
                    }
                  } else if (isHellArena && curCeilH === 0) {
                    const fx = camX + rayDirX * rowDist;
                    const fy = camY + rayDirY * rowDist;
                    const texIdx = ((((fy * FLOOR_SIZE) | 0) & 31) << 5) + (((fx * FLOOR_SIZE) | 0) & 31);
                    sampleCol = hellFloorTex[texIdx];
                    if (hellGlowMask && hellGlowMask[texIdx]) {
                      sampleLight = Math.max(light, 0.95);
                    }
                  }
                  if (leFast && sampleLight <= 1.0) {
                    const q = (sampleLight * 256) | 0;
                    pxBuf[idx] =
                      0xff000000 |
                      (((((sampleCol >> 16) & 255) * q) >> 8) << 16) |
                      (((((sampleCol >> 8) & 255) * q) >> 8) << 8) |
                      (((sampleCol & 255) * q) >> 8);
                  } else {
                    pxBuf[idx] = shadeColor(sampleCol, sampleLight);
                  }
                  depthBuf[idx] = rowDist;
                }
                idx += rw;
              }
            }
            if (spanEnd >= yBottom - 1) {
              const newBot = spanStart - 1;
              if (newBot < yBottom) yBottom = newBot;
            }
          } else if (Math.ceil(yFar) <= yBottom && spanEnd >= yBottom - 1) {
            const newBot = spanStart - 1;
            if (newBot < yBottom) yBottom = newBot;
          }
        }

        // Solid Wall Top Cap when camera is above a wall tile (no hollow walls when jumping/flying)
        if (curWallType > 0 && eyeZ > curWallTopH && curDist < MAX_RENDER_DIST && yTop <= yBottom) {
          const dz = (eyeZ - curWallTopH) * rh;
          const wNear = horizon + dz / curDist;
          const wFar = horizon + dz / clampedNextDist;
          const rawStart = Math.ceil(wFar);
          const rawEnd = Math.floor(wNear);
          const straddlesHorizon = rawStart > rawEnd && wNear >= horizon && wFar < horizon + 1;
          const spanStart = straddlesHorizon ? Math.max(yTop, horizon) : Math.max(yTop, horizon + 1, rawStart);
          const spanEnd = straddlesHorizon ? Math.min(yBottom, horizon) : Math.min(yBottom, rawEnd);
          if (spanStart <= spanEnd) {
            const capTex = assets.walls[curWallType] || assets.walls[3];
            let idx = spanStart * rw + x;
            for (let y = spanStart; y <= spanEnd; y++) {
              const rowDist = y === horizon ? (curDist + clampedNextDist) * 0.5 : dz * invDyLut[y - horizon];
              if (rowDist < depthBuf[idx]) {
                const fx = camX + rayDirX * rowDist;
                const fy = camY + rayDirY * rowDist;
                const tx = ((fx * TEX_SIZE) | 0) & (TEX_SIZE - 1);
                const ty = ((fy * TEX_SIZE) | 0) & (TEX_SIZE - 1);
                const fogIdx = (rowDist * 32) | 0;
                const fog = fogIdx < 512 ? fogLut[fogIdx] : 0.24;
                const light = Math.max(0.28, Math.min(1.0, 0.9 - rowDist * 0.036)) * fog;
                const c = capTex[(ty << 6) + tx];
                if (leFast) {
                  const q = (light * 256) | 0;
                  pxBuf[idx] =
                    0xff000000 |
                    (((((c >> 16) & 255) * q) >> 8) << 16) |
                    (((((c >> 8) & 255) * q) >> 8) << 8) |
                    (((c & 255) * q) >> 8);
                } else {
                  pxBuf[idx] = shadeColor(c, light);
                }
                depthBuf[idx] = rowDist;
              }
              idx += rw;
            }
            if (spanEnd >= yBottom - 1) {
              const newBot = spanStart - 1;
              if (newBot < yBottom) yBottom = newBot;
            }
          }
        }

        // Skip ceiling canopy & soffit passes completely on open arenas (e.g. Round 20 Hell Arena)
        let curRoofTopH = 0;
        if (hasCeilings && curWallType === 0 && curCeilH > 0 && curDist < MAX_RENDER_DIST && yTop <= yBottom) {
          curRoofTopH = curCeilH + (curRoofTier === 2 ? 0.68 : 0.36);
          if (eyeZ > curRoofTopH) {
            const dz = (eyeZ - curRoofTopH) * rh;
            const rNear = horizon + dz / curDist;
            const rFar = horizon + dz / clampedNextDist;
            const rawStart = Math.ceil(rFar);
            const rawEnd = Math.floor(rNear);
            const straddlesHorizon = rawStart > rawEnd && rNear >= horizon && rFar < horizon + 1;
            const spanStart = straddlesHorizon ? Math.max(yTop, horizon) : Math.max(yTop, horizon + 1, rawStart);
            const spanEnd = straddlesHorizon ? Math.min(yBottom, horizon) : Math.min(yBottom, rawEnd);
            if (spanStart <= spanEnd) {
              const tierShade = curRoofTier === 2 ? 1.0 : 0.9;
              let idx = spanStart * rw + x;
              for (let y = spanStart; y <= spanEnd; y++) {
                const rowDist = y === horizon ? (curDist + clampedNextDist) * 0.5 : dz * invDyLut[y - horizon];
                if (rowDist < depthBuf[idx]) {
                  const fx = camX + rayDirX * rowDist;
                  const fy = camY + rayDirY * rowDist;
                  const tx = ((fx * FLOOR_SIZE) | 0) & (FLOOR_SIZE - 1);
                  const ty = ((fy * FLOOR_SIZE) | 0) & (FLOOR_SIZE - 1);
                  const fogIdx = (rowDist * 32) | 0;
                  const fog = fogIdx < 512 ? fogLut[fogIdx] : 0.24;
                  const light = Math.max(0.32, Math.min(1.0, (0.98 - rowDist * 0.036) * tierShade)) * fog;
                  const c = awningRoofTex[(ty << 5) + tx];
                  if (leFast) {
                    const q = (light * 256) | 0;
                    pxBuf[idx] =
                      0xff000000 |
                      (((((c >> 16) & 255) * q) >> 8) << 16) |
                      (((((c >> 8) & 255) * q) >> 8) << 8) |
                      (((c & 255) * q) >> 8);
                  } else {
                    pxBuf[idx] = shadeColor(c, light);
                  }
                  depthBuf[idx] = rowDist;
                }
                idx += rw;
              }
              if (spanEnd >= yBottom - 1) {
                const newBot = spanStart - 1;
                if (newBot < yBottom) yBottom = newBot;
              }
            }
          } else if (eyeZ < curCeilH) {
            const dz = (eyeZ - curCeilH) * rh;
            const cNear = horizon + dz / curDist;
            const cFar = horizon + dz / clampedNextDist;
            const ceilFloor = Math.max(yTop, portalTop);
            const spanStart = Math.max(ceilFloor, Math.ceil(cNear));
            const spanEnd = Math.min(yBottom, horizon - 1, Math.floor(cFar));

            if (spanStart <= spanEnd) {
              let idx = spanStart * rw + x;
              for (let y = spanStart; y <= spanEnd; y++) {
                const posDist = -dz * invDyLut[horizon - y];
                if (posDist < depthBuf[idx]) {
                  const fx = camX + rayDirX * posDist;
                  const fy = camY + rayDirY * posDist;
                  const tx = ((fx * FLOOR_SIZE) | 0) & (FLOOR_SIZE - 1);
                  const ty = ((fy * FLOOR_SIZE) | 0) & (FLOOR_SIZE - 1);
                  const fog = posDist > 9 ? Math.max(0.32, 1 - (posDist - 9) * 0.115) : 1;
                  const light = Math.max(0.42, Math.min(1.0, 0.98 - posDist * 0.03 + flashBoost * 0.4)) * fog;
                  const c = awningUnderTex[(ty << 5) + tx];
                  if (leFast) {
                    const q = (light * 256) | 0;
                    pxBuf[idx] =
                      0xff000000 |
                      (((((c >> 16) & 255) * q) >> 8) << 16) |
                      (((((c >> 8) & 255) * q) >> 8) << 8) |
                      (((c & 255) * q) >> 8);
                  } else {
                    pxBuf[idx] = shadeColor(c, light);
                  }
                  depthBuf[idx] = posDist;
                }
                idx += rw;
              }
              const newTop = spanEnd + 1;
              if (newTop > portalTop) portalTop = newTop;
              if (spanStart <= yTop + 1 && newTop > yTop) yTop = newTop;
            }
          }
        }

        if (yTop > yBottom || nextDist >= MAX_RENDER_DIST) break;

        const outOfBounds = mapX < 0 || mapY < 0 || mapX >= mapW || mapY >= mapH;
        const nextIdx = outOfBounds ? 0 : mapY * mapW + mapX;
        const hitWall = outOfBounds ? 3 : grid[nextIdx];
        const nextFloorH = outOfBounds ? curFloorH : elevations[nextIdx];
        const nextCeilH = outOfBounds ? 0 : ceilings[nextIdx];
        const nextRoofTier = outOfBounds ? 0 : roofTiers[nextIdx];
        const nextRoofTopH = nextCeilH > 0 ? nextCeilH + (nextRoofTier === 2 ? 0.68 : 0.36) : 0;

        let wallX = side === 0 ? camY + nextDist * rayDirY : camX + nextDist * rayDirX;
        wallX -= Math.floor(wallX);
        let texX = (wallX * TEX_SIZE) | 0;
        if (side === 0 && rayDirX > 0) texX = TEX_SIZE - texX - 1;
        if (side === 1 && rayDirY < 0) texX = TEX_SIZE - texX - 1;
        texX &= TEX_SIZE - 1;

        const fog = nextDist > 9 ? Math.max(0.24, 1 - (nextDist - 9) * 0.145) : 1;
        let light =
          Math.max(
            0.2,
            Math.min(1.38, 1.08 - nextDist * 0.048 + flashBoost * Math.max(0, 1 - nextDist * 0.14))
          ) * fog;
        if (side === 1) light *= 0.78;

        let nextWallTopH = 0;

        // Solid Wall / Mountain Cliff (occludes up to wallTopH, but lets rays continue above shorter walls so roofs behind remain visible)
        if (hitWall > 0) {
          if (nextDist < wallDepth[x]) wallDepth[x] = nextDist;
          nextWallTopH = nextFloorH + (hitWall === 1 || hitWall === 4 || hitWall === 9 ? 1.85 : 1.75);
          if (curCeilH > 0 && nextWallTopH < curCeilH) nextWallTopH = curCeilH;
          if (nextCeilH > 0 && nextWallTopH < nextRoofTopH) nextWallTopH = nextRoofTopH;

          const wallBottomH = curWallType > 0 ? curWallTopH : Math.min(curFloorH, nextFloorH);
          if (nextWallTopH > wallBottomH) {
            const wTopY = horizon + ((eyeZ - nextWallTopH) * rh) / nextDist;
            const wBotY = horizon + ((eyeZ - wallBottomH) * rh) / nextDist;

            const ceilClip = curCeilH > 0 && eyeZ < curCeilH ? Math.max(yTop, portalTop) : yTop;
            const rawStart = Math.ceil(wTopY);
            const rawEnd = Math.floor(wBotY);
            const sealCeil = curCeilH > 0 && eyeZ < curCeilH && nextWallTopH >= curCeilH && rawStart - ceilClip <= 2;
            const sealFloor = curWallType === 0 && eyeZ > curFloorH && wallBottomH <= curFloorH && yBottom - rawEnd <= 2;
            const drawStart = sealCeil ? ceilClip : Math.max(ceilClip, rawStart);
            const drawEnd = sealFloor ? yBottom : Math.min(yBottom, rawEnd);

            if (drawStart <= drawEnd) {
              const tex =
                hitWall === 9 && exitUnlocked
                  ? assets.wallsExitActive
                  : assets.walls[hitWall] || assets.walls[3];
              const texStep = (nextDist * TEX_SIZE) / rh;
              let texPos = (nextWallTopH - eyeZ + ((drawStart - horizon) * nextDist) / rh) * TEX_SIZE;
              let idx = drawStart * rw + x;
              const fastWall = leFast && light <= 1.0;
              const qWall = (light * 256) | 0;

              for (let y = drawStart; y <= drawEnd; y++) {
                if (nextDist < depthBuf[idx]) {
                  const texY = (texPos | 0) & (TEX_SIZE - 1);
                  const c = tex[(texY << 6) + texX];
                  pxBuf[idx] = fastWall
                    ? 0xff000000 |
                      (((((c >> 16) & 255) * qWall) >> 8) << 16) |
                      (((((c >> 8) & 255) * qWall) >> 8) << 8) |
                      (((c & 255) * qWall) >> 8)
                    : shadeColor(c, light);
                  depthBuf[idx] = nextDist;
                }
                texPos += texStep;
                idx += rw;
              }
            }
            if (drawEnd >= yBottom - 1) {
              yBottom = Math.min(yBottom, drawStart - 1);
            }
          }
          if (outOfBounds || yTop > yBottom) {
            break;
          }
        }

        // Mountain Step / Cliff Terrace Riser
        const riserBaseH = curWallType > 0 ? curWallTopH : curFloorH;
        if (hitWall === 0 && nextFloorH > riserBaseH) {
          const riserTopY = horizon + ((eyeZ - nextFloorH) * rh) / nextDist;
          const riserBotY = horizon + ((eyeZ - riserBaseH) * rh) / nextDist;
          const rawStart = Math.ceil(riserTopY);
          const rawEnd = Math.floor(riserBotY);
          const drawStart = Math.max(yTop, rawStart);
          const sealFloor = curWallType === 0 && eyeZ > curFloorH && yBottom - rawEnd <= 2;
          const drawEnd = sealFloor ? yBottom : Math.min(yBottom, rawEnd);

          const riserTex = isHellArena
            ? assets.walls[7] || assets.walls[5]
            : nextFloorH >= 2.05
            ? assets.walls[1]
            : assets.walls[3];
          if (drawStart <= drawEnd) {
            const riserLight = light * 0.94;
            const texStep = (nextDist * TEX_SIZE) / rh;
            let texPos = (nextFloorH - eyeZ + ((drawStart - horizon) * nextDist) / rh) * TEX_SIZE;
            let idx = drawStart * rw + x;
            const fastRiser = leFast && riserLight <= 1.0;
            const qRiser = (riserLight * 256) | 0;

            for (let y = drawStart; y <= drawEnd; y++) {
              if (nextDist < depthBuf[idx]) {
                const texY = (texPos | 0) & (TEX_SIZE - 1);
                const c = riserTex[(texY << 6) + texX];
                pxBuf[idx] = fastRiser
                  ? 0xff000000 |
                    (((((c >> 16) & 255) * qRiser) >> 8) << 16) |
                    (((((c >> 8) & 255) * qRiser) >> 8) << 8) |
                    (((c & 255) * qRiser) >> 8)
                  : shadeColor(c, riserLight);
                depthBuf[idx] = nextDist;
              }
              texPos += texStep;
              idx += rw;
            }
          }
          if (drawEnd >= yBottom - 1) {
            const clampedBot = drawStart - 1;
            if (clampedBot < yBottom) yBottom = clampedBot;
          }
        }

        // Interior Ceiling Step Down & Exterior Awning Fascias (skipped completely when sector has no ceilings)
        if (hasCeilings) {
          if (curCeilH > 0 && nextCeilH > 0 && nextCeilH < curCeilH && eyeZ < curCeilH) {
            const ceilClip = Math.max(yTop, portalTop);
            const cTopY = horizon + ((eyeZ - curCeilH) * rh) / nextDist;
            const cBotY = horizon + ((eyeZ - nextCeilH) * rh) / nextDist;
            const drawStart = Math.max(ceilClip, Math.ceil(cTopY));
            const drawEnd = Math.min(yBottom, Math.floor(cBotY));
            if (drawStart <= drawEnd) {
              const texStep = (nextDist * TEX_SIZE) / rh;
              let texPos = (curCeilH - eyeZ + ((drawStart - horizon) * nextDist) / rh) * TEX_SIZE;
              let idx = drawStart * rw + x;
              const fLight = light * 0.9;
              const fastCeilStep = leFast && fLight <= 1.0;
              const qCeilStep = (fLight * 256) | 0;
              for (let y = drawStart; y <= drawEnd; y++) {
                if (nextDist < depthBuf[idx]) {
                  const texY = (texPos | 0) & (TEX_SIZE - 1);
                  const c = awningFasciaTex[(texY << 6) + texX];
                  pxBuf[idx] = fastCeilStep
                    ? 0xff000000 |
                      (((((c >> 16) & 255) * qCeilStep) >> 8) << 16) |
                      (((((c >> 8) & 255) * qCeilStep) >> 8) << 8) |
                      (((c & 255) * qCeilStep) >> 8)
                    : shadeColor(c, fLight);
                  depthBuf[idx] = nextDist;
                }
                texPos += texStep;
                idx += rw;
              }
              portalTop = Math.max(portalTop, drawEnd + 1);
              if (drawStart <= yTop + 1) yTop = Math.max(yTop, drawEnd + 1);
            }
          }

          if (curCeilH === 0 && nextCeilH > 0 && fasciaCount < MAX_COL_FASCIAS) {
            const fTopH = nextRoofTopH;
            const fBotH = nextCeilH;
            const fTopY = horizon + ((eyeZ - fTopH) * rh) / nextDist;
            const fBotY = horizon + ((eyeZ - fBotH) * rh) / nextDist;
            const drawStart = Math.max(0, Math.ceil(fTopY));
            const drawEnd = Math.min(rh - 1, Math.floor(fBotY));
            if (drawStart <= drawEnd) {
              this.fasciaStartArr[fasciaCount] = drawStart;
              this.fasciaEndArr[fasciaCount] = drawEnd;
              this.fasciaTopHArr[fasciaCount] = fTopH;
              this.fasciaBotHArr[fasciaCount] = fBotH;
              this.fasciaDistArr[fasciaCount] = nextDist;
              this.fasciaTexXArr[fasciaCount] = texX;
              this.fasciaLightArr[fasciaCount] = light;
              fasciaCount++;
              if (eyeZ < fBotH) {
                portalTop = Math.max(portalTop, Math.min(yBottom, drawEnd) + 1);
              }
            }
          } else if (
            curCeilH > 0 &&
            nextRoofTopH > curRoofTopH &&
            (sawExterior || eyeZ >= curRoofTopH - 0.15) &&
            fasciaCount < MAX_COL_FASCIAS
          ) {
            const fTopH = nextRoofTopH;
            const fBotH = curRoofTopH;
            const fTopY = horizon + ((eyeZ - fTopH) * rh) / nextDist;
            const fBotY = horizon + ((eyeZ - fBotH) * rh) / nextDist;
            const drawStart = Math.max(0, Math.ceil(fTopY));
            const drawEnd = Math.min(rh - 1, Math.floor(fBotY));
            if (drawStart <= drawEnd) {
              this.fasciaStartArr[fasciaCount] = drawStart;
              this.fasciaEndArr[fasciaCount] = drawEnd;
              this.fasciaTopHArr[fasciaCount] = fTopH;
              this.fasciaBotHArr[fasciaCount] = fBotH;
              this.fasciaDistArr[fasciaCount] = nextDist;
              this.fasciaTexXArr[fasciaCount] = texX;
              this.fasciaLightArr[fasciaCount] = light * 0.96;
              fasciaCount++;
            }
          }

          if (nextCeilH === 0) {
            portalTop = yTop;
            sawExterior = true;
          }
          curCeilH = nextCeilH;
          curRoofTier = nextRoofTier;
        }
        curDist = nextDist;
        curCellIdx = outOfBounds ? -1 : nextIdx;
        curWallType = hitWall;
        curWallTopH = nextWallTopH;
        curFloorH = nextFloorH;
      }

      // Seal deep roofed interiors (so MAX_RENDER_DIST inside an open doorway never leaks outdoor sky)
      const interiorEndSeal = curCeilH > 0 && eyeZ < curCeilH;
      const interiorStartY = interiorEndSeal ? Math.max(yTop, portalTop) : rh;
      const interiorEndY = interiorEndSeal ? Math.min(horizon, yBottom) : -1;
      const interiorFogCol = interiorEndSeal ? packRgba(22, 21, 24) : 0;

      // Seal open sky rows [0 .. horizon] via pre-baked Alpine mountain panorama LUT
      const skyCol = (skyAngleIdx + (((x * 2) / resScale) | 0)) & 511;
      let sIdx = x;
      for (let y = 0; y <= horizon; y++) {
        if (depthBuf[sIdx] >= 1e8) {
          if (interiorEndSeal && y >= interiorStartY && y <= interiorEndY) {
            pxBuf[sIdx] = interiorFogCol;
            depthBuf[sIdx] = MAX_RENDER_DIST;
          } else {
            const skyRow = Math.max(0, Math.min(rh - 1, y - horizonShift));
            pxBuf[sIdx] = skyPanorama[(skyRow << 9) + skyCol];
            depthBuf[sIdx] = 1e9;
          }
        }
        sIdx += rw;
      }

      // Seal any remaining sub-horizon pixels beyond MAX_RENDER_DIST directly with horizon haze (zero distant texture math)
      let gIdx = (horizon + 1) * rw + x;
      for (let y = horizon + 1; y < rh; y++) {
        if (depthBuf[gIdx] >= 1e8) {
          pxBuf[gIdx] = hazeCol;
          depthBuf[gIdx] = 1e6;
        }
        gIdx += rw;
      }

      // Draw deferred exterior awning fascias cleanly in front of sky & behind closer geometry
      for (let fi = 0; fi < fasciaCount; fi++) {
        const fStart = this.fasciaStartArr[fi];
        const fEnd = this.fasciaEndArr[fi];
        const fTopH = this.fasciaTopHArr[fi];
        const fBotH = this.fasciaBotHArr[fi];
        const fDist = this.fasciaDistArr[fi];
        const fTexX = this.fasciaTexXArr[fi];
        const fLight = this.fasciaLightArr[fi];
        if (fStart > fEnd || fTopH <= fBotH) continue;

        const invSpanH = TEX_SIZE / (fTopH - fBotH);
        const stepY = (fDist * invSpanH) / rh;
        let texPos = (fTopH - eyeZ + ((fStart - horizon) * fDist) / rh) * invSpanH;
        let idx = fStart * rw + x;
        const fastFascia = leFast && fLight <= 1.0;
        const qFascia = (fLight * 256) | 0;

        for (let y = fStart; y <= fEnd; y++) {
          if (fDist < depthBuf[idx]) {
            const texY = texPos < 0 ? 0 : texPos >= TEX_SIZE ? TEX_SIZE - 1 : texPos | 0;
            const c = awningFasciaTex[(texY << 6) + fTexX];
            pxBuf[idx] = fastFascia
              ? 0xff000000 |
                (((((c >> 16) & 255) * qFascia) >> 8) << 16) |
                (((((c >> 8) & 255) * qFascia) >> 8) << 8) |
                (((c & 255) * qFascia) >> 8)
              : shadeColor(c, fLight);
            depthBuf[idx] = fDist;
          }
          texPos += stepY;
          idx += rw;
        }
      }
    }

    // 2. Collect & Sort Sprites (Capped Enemies, Items, Projectiles, Banners within MAX_RENDER_DIST)
    this.spriteCount = 0;
    const pushSprite = (
      x: number,
      y: number,
      z: number,
      tex: Uint32Array,
      size: number,
      scale: number,
      zOffset: number,
      hitFlash: boolean,
      windupGlow: boolean,
      fullBright: boolean,
      shieldGlow = false
    ) => {
      if (this.spriteCount >= MAX_SPRITES) return;
      const dx = x - camX;
      const dy = y - camY;
      const distSq = dx * dx + dy * dy;
      const limitSq = size >= BOSS_SPRITE_SIZE ? BOSS_RENDER_DIST_SQ : maxRenderDistSq;
      if (distSq > limitSq) return;
      const s = this.sprites[this.spriteCount++];
      s.distSq = distSq;
      s.x = x;
      s.y = y;
      s.z = z;
      s.tex = tex;
      s.size = size;
      s.scale = scale;
      s.zOffset = zOffset;
      s.hitFlash = hitFlash;
      s.windupGlow = windupGlow;
      s.fullBright = fullBright;
      s.shieldGlow = shieldGlow;
    };

    // Zero-GC top-K enemy selection (keeps Boss + closest 4 active enemies without allocating or sorting)
    let topCount = 0;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.active) continue;
      const dx = e.x - camX;
      const dy = e.y - camY;
      const distSq = dx * dx + dy * dy;
      const isBoss = e.kind === 'cyberdemon' || e.kind === 'succubus' || e.kind === 'helllord' || e.kind === 'v2';
      if (distSq > (isBoss ? BOSS_RENDER_DIST_SQ : maxRenderDistSq)) continue;

      const score = (isBoss ? 0 : e.corpse ? 20000 : 10000) + distSq;
      if (topCount < MAX_ONSCREEN_ENEMIES) {
        let pos = topCount++;
        while (pos > 0 && this.topEnemyScores[pos - 1] > score) {
          this.topEnemies[pos] = this.topEnemies[pos - 1];
          this.topEnemyScores[pos] = this.topEnemyScores[pos - 1];
          pos--;
        }
        this.topEnemies[pos] = e;
        this.topEnemyScores[pos] = score;
      } else if (score < this.topEnemyScores[MAX_ONSCREEN_ENEMIES - 1]) {
        let pos = MAX_ONSCREEN_ENEMIES - 1;
        while (pos > 0 && this.topEnemyScores[pos - 1] > score) {
          this.topEnemies[pos] = this.topEnemies[pos - 1];
          this.topEnemyScores[pos] = this.topEnemyScores[pos - 1];
          pos--;
        }
        this.topEnemies[pos] = e;
        this.topEnemyScores[pos] = score;
      }
    }

    for (let i = 0; i < topCount; i++) {
      const e = this.topEnemies[i];
      if (!e) continue;
      this.topEnemies[i] = null;
      const anim = assets.enemies[e.kind];
      let tex = anim.walk0;
      const sprSize =
        e.kind === 'v2'
          ? V2_SPRITE_SIZE
          : e.kind === 'helllord'
          ? HELLLORD_SPRITE_SIZE
          : e.kind === 'succubus'
          ? SUCCUBUS_SPRITE_SIZE
          : e.kind === 'cyberdemon'
          ? BOSS_SPRITE_SIZE
          : SPRITE_SIZE;
      let scale =
        e.kind === 'v2'
          ? 1.95
          : e.kind === 'helllord'
          ? 2.55
          : e.kind === 'succubus'
          ? 2.2
          : e.kind === 'cyberdemon'
          ? 2.4
          : e.kind === 'baron'
          ? 1.2
          : e.kind === 'pinky'
          ? 1.0
          : 0.94;

      if (e.corpse) {
        tex = anim.corpse;
      } else if (e.state === 'ko') {
        tex = anim.corpse;
        const t = Math.min(1, e.koTimer / 0.3);
        scale *= 1 - t * 0.12;
      } else if (e.kind === 'v2') {
        if ((e.dashTimer ?? 0) > 0) {
          tex = assets.v2States.attackDash;
        } else if (e.state === 'windup' || e.state === 'recover') {
          const p = e.attackPattern % 3;
          tex =
            p === 2
              ? assets.v2States.attackOrb
              : p === 1
              ? assets.v2States.attackDash
              : assets.v2States.attackShotgun;
        } else {
          const wingBeat = (e.animPhase | 0) & 3;
          tex =
            wingBeat === 0
              ? anim.walk0
              : wingBeat === 1
              ? assets.v2States.flapUp
              : wingBeat === 2
              ? anim.walk1
              : assets.v2States.flapDown;
        }
      } else if (e.kind === 'helllord') {
        if (e.state === 'windup' || e.state === 'recover') {
          const p = e.attackPattern % 3;
          tex =
            p === 1
              ? assets.helllordStates.attackClaw
              : p === 2
              ? assets.helllordStates.attackInfernal
              : assets.helllordStates.attackFireball;
        } else {
          tex = ((e.animPhase | 0) & 1) === 0 ? anim.walk0 : anim.walk1;
        }
      } else if (e.kind === 'succubus') {
        if (e.state === 'windup' || e.state === 'recover') {
          const p = e.attackPattern % 3;
          tex =
            p === 0
              ? assets.succubusStates.attackFan
              : p === 1
              ? assets.succubusStates.attackPincer
              : assets.succubusStates.attackRadial;
        } else if (e.shieldHp > 0) {
          tex = assets.succubusStates.shieldPose;
        } else {
          const wingBeat = (e.animPhase | 0) % 6;
          tex =
            wingBeat === 0
              ? anim.walk0
              : wingBeat === 1
              ? assets.succubusStates.flapMid
              : wingBeat === 2
              ? anim.walk1
              : wingBeat === 3
              ? assets.succubusStates.flapDown
              : wingBeat === 4
              ? assets.succubusStates.walk2
              : assets.succubusStates.flapUp;
        }
      } else if (e.state === 'windup' || e.state === 'recover') {
        tex = anim.attack;
      } else {
        tex = ((e.animPhase | 0) & 1) === 0 ? anim.walk0 : anim.walk1;
      }

      pushSprite(
        e.x,
        e.y,
        e.z,
        tex,
        sprSize,
        scale,
        0,
        e.hitFlashTimer > 0,
        e.state === 'windup',
        false,
        e.shieldHp > 0
      );
    }

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it.active) continue;
      const bob = it.kind === 'barrel' ? 0 : Math.sin(timeSec * 4.5 + it.bobOffset) * 0.05;
      pushSprite(
        it.x,
        it.y,
        it.z + bob,
        assets.pickups[it.kind],
        SPRITE_SIZE,
        it.kind === 'barrel' ? 0.78 : 0.68,
        0,
        it.hitFlash > 0,
        false,
        it.kind === 'cells' || it.kind === 'plasma'
      );
    }

    for (let i = 0; i < projectiles.length; i++) {
      const p = projectiles[i];
      if (!p.active) continue;
      pushSprite(
        p.x,
        p.y,
        p.z,
        assets.projectiles[p.kind],
        SPRITE_SIZE,
        p.kind === 'nail_ray'
          ? 0.86
          : p.kind === 'rocket'
          ? 0.74
          : p.kind === 'heart_orb'
          ? 0.66
          : 0.56,
        0,
        false,
        false,
        true
      );
    }

    const bannerFrame = ((timeSec * 3.8) | 0) & 1;
    for (let i = 0; i < banners.length; i++) {
      const b = banners[i];
      const tex = assets.banners[((i + bannerFrame) & 1) as 0 | 1];
      pushSprite(b.x, b.y, b.z, tex, SPRITE_SIZE, 1.48, 0, false, false, false);
    }

    for (let i = 1; i < this.spriteCount; i++) {
      const key = this.sprites[i];
      const keyDist = key.distSq;
      let j = i - 1;
      while (j >= 0 && this.sprites[j].distSq < keyDist) {
        this.sprites[j + 1] = this.sprites[j];
        j--;
      }
      this.sprites[j + 1] = key;
    }

    // 3. Project & Draw Sprites with Wall-Depth Stripe Culling & Fixed-Point Sampling
    const maxSprPx = (rh * 2.15) | 0;
    const whiteFlash = packRgba(255, 248, 232);
    const shieldPulse = ((timeSec * 8) | 0) & 1;
    const shieldAuraCol = shieldPulse ? packRgba(255, 118, 214) : packRgba(238, 64, 174);
    for (let i = 0; i < this.spriteCount; i++) {
      const sp = this.sprites[i];
      const sx = sp.x - camX;
      const sy = sp.y - camY;

      const transformX = invDet * (dirY * sx - dirX * sy);
      const transformY = invDet * (-planeY * sx + planeX * sy);
      const minNearY = sp.scale > 1.3 ? 0.42 : 0.28;
      const maxSprDist = sp.size >= BOSS_SPRITE_SIZE ? BOSS_RENDER_DIST : MAX_RENDER_DIST;
      if (transformY <= minNearY || transformY > maxSprDist) continue;

      const spriteScreenX = ((rw >> 1) * (1 + transformX / transformY)) | 0;
      const rawSpriteH = Math.abs(((rh / transformY) * sp.scale) | 0);
      if (rawSpriteH <= 0) continue;
      const spriteHeight = rawSpriteH > maxSprPx ? maxSprPx : rawSpriteH;
      const spriteWidth = spriteHeight;

      const spriteBottomY = (horizon + ((eyeZ - (sp.z + sp.zOffset)) * rh) / transformY) | 0;
      const origStartY = spriteBottomY - spriteHeight;
      const drawStartY = Math.max(0, origStartY);
      const drawEndY = Math.min(rh - 1, spriteBottomY);
      if (drawStartY > drawEndY) continue;

      const origStartX = ((-spriteWidth >> 1) + spriteScreenX) | 0;
      const drawStartX = Math.max(0, origStartX);
      const drawEndX = Math.min(rw - 1, ((spriteWidth >> 1) + spriteScreenX) | 0);
      if (drawStartX > drawEndX) continue;

      const fog = transformY > 9 ? Math.max(0.24, 1 - (transformY - 9) * 0.145) : 1;
      const light = sp.fullBright
        ? 1.25 * fog
        : Math.max(0.24, Math.min(1.3, 1.08 - transformY * 0.048 + flashBoost * 0.6)) * fog;

      const spSize = sp.size;
      const spTex = sp.tex;
      const tyStep = ((spSize << 16) / spriteHeight) | 0;
      const tyStart = (drawStartY - origStartY) * tyStep;
      const fastSpr = leFast && !sp.hitFlash && !sp.windupGlow && !sp.shieldGlow && light <= 1.0;
      const qSpr = (light * 256) | 0;

      if (fastSpr) {
        for (let stripe = drawStartX; stripe <= drawEndX; stripe++) {
          if (transformY >= wallDepth[stripe]) continue;
          const texX = (((stripe - origStartX) * spSize) / spriteWidth) | 0;
          if (texX < 0 || texX >= spSize) continue;

          let tyFixed = tyStart;
          let pIdx = drawStartY * rw + stripe;
          for (let y = drawStartY; y <= drawEndY; y++) {
            if (transformY < depthBuf[pIdx]) {
              const texY = tyFixed >> 16;
              if (texY >= 0 && texY < spSize) {
                const col = spTex[texY * spSize + texX];
                if (col !== 0) {
                  pxBuf[pIdx] =
                    0xff000000 |
                    (((((col >> 16) & 255) * qSpr) >> 8) << 16) |
                    (((((col >> 8) & 255) * qSpr) >> 8) << 8) |
                    (((col & 255) * qSpr) >> 8);
                }
              }
            }
            tyFixed += tyStep;
            pIdx += rw;
          }
        }
      } else {
        for (let stripe = drawStartX; stripe <= drawEndX; stripe++) {
          if (transformY >= wallDepth[stripe]) continue;

          const texX = (((stripe - origStartX) * spSize) / spriteWidth) | 0;
          if (texX < 0 || texX >= spSize) continue;

          let tyFixed = tyStart;
          let pIdx = drawStartY * rw + stripe;
          for (let y = drawStartY; y <= drawEndY; y++) {
            if (transformY < depthBuf[pIdx]) {
              const texY = tyFixed >> 16;
              if (texY >= 0 && texY < spSize) {
                const col = spTex[texY * spSize + texX];
                if (col !== 0) {
                  if (sp.hitFlash) {
                    pxBuf[pIdx] = whiteFlash;
                  } else if (sp.shieldGlow) {
                    pxBuf[pIdx] = (((stripe + y) & 3) === 0 ? shieldAuraCol : shadeColor(col, light * 1.12, 65, 14, 52));
                  } else if (sp.windupGlow) {
                    pxBuf[pIdx] = shadeColor(col, light * 1.2, 48, 22, 0);
                  } else {
                    pxBuf[pIdx] = shadeColor(col, light);
                  }
                } else if (sp.shieldGlow) {
                  const dxS = (texX - (spSize >> 1)) / (spSize * 0.44);
                  const dyS = (texY - (spSize >> 1)) / (spSize * 0.46);
                  const r2 = dxS * dxS + dyS * dyS;
                  const facet = Math.abs(dxS) + Math.abs(dyS);
                  if (((r2 >= 0.84 && r2 <= 1.0) || (facet >= 1.18 && facet <= 1.28)) && (((stripe ^ y) & 1) === 0)) {
                    pxBuf[pIdx] = shieldAuraCol;
                  }
                }
              }
            }
            tyFixed += tyStep;
            pIdx += rw;
          }
        }
      }
    }

    // 4. First-Person Pixel Weapon Viewmodel + Mid-Screen Diagonal Slash + Crisp Canvas Crosshair
    if (showWeapon) {
      if (jojoMode) {
        const handDstW = Math.round(JOJO_HAND_W * 0.9 * resScale);
        const handDstH = Math.round(JOJO_HAND_H * 0.9 * resScale);
        const fireCurve = weaponFiring ? Math.sin(Math.max(0, Math.min(1, jojoFireProgress)) * Math.PI) : 0;
        const reloadCurve = jojoReloading ? Math.sin(Math.max(0, Math.min(1, jojoReloadProgress)) * Math.PI) : 0;

        const drawHandWithAura = (
          tex: Uint32Array,
          baseX: number,
          baseY: number,
          indexTip: { x: number; y: number },
          thumbTip: { x: number; y: number },
          isFiringHand: boolean
        ) => {
          for (let wy = 0; wy < handDstH; wy++) {
            const sy = baseY + wy;
            if (sy < 0 || sy >= rh) continue;
            const srcY = Math.min(JOJO_HAND_H - 1, ((wy / handDstH) * JOJO_HAND_H) | 0);
            const rowOff = sy * rw;
            const texOff = srcY * JOJO_HAND_W;
            for (let wx = 0; wx < handDstW; wx++) {
              const sx = baseX + wx;
              if (sx < 0 || sx >= rw) continue;
              const srcX = Math.min(JOJO_HAND_W - 1, ((wx / handDstW) * JOJO_HAND_W) | 0);
              const c = tex[texOff + srcX];
              if (c !== 0) {
                pxBuf[rowOff + sx] = c;
              }
            }
          }

          // Live animated celeste oscuro nail aura shimmer around fingertip & thumb
          const pulse = 0.5 + 0.5 * Math.sin(timeSec * (isFiringHand ? 26 : 6.5));
          const tips = [
            { x: indexTip.x, y: indexTip.y - (isFiringHand ? 2 : 0), rad: isFiringHand ? 5.6 : 3.4 },
            { x: thumbTip.x, y: thumbTip.y - (isFiringHand ? 1 : 0), rad: isFiringHand ? 3.8 : 2.3 },
          ];
          for (const tip of tips) {
            const cx = baseX + Math.round((tip.x / JOJO_HAND_W) * handDstW);
            const cy = baseY + Math.round((tip.y / JOJO_HAND_H) * handDstH);
            const rOut = tip.rad * resScale * (jojoReloading ? 0.72 + pulse * 0.25 : 0.92 + pulse * 0.28);
            const rCore = Math.max(1.0, rOut * 0.34);
            const minY = Math.max(0, Math.floor(cy - rOut));
            const maxY = Math.min(rh - 1, Math.ceil(cy + rOut));
            const minX = Math.max(0, Math.floor(cx - rOut));
            const maxX = Math.min(rw - 1, Math.ceil(cx + rOut));
            for (let py = minY; py <= maxY; py++) {
              const rowOff = py * rw;
              const dy = py - cy;
              for (let px = minX; px <= maxX; px++) {
                const dx = px - cx;
                const d = Math.hypot(dx, dy);
                if (d > rOut) continue;
                const cur = pxBuf[rowOff + px];
                const cr = cur & 255;
                const cg = (cur >> 8) & 255;
                const cb = (cur >> 16) & 255;
                const falloff = 1 - d / rOut;
                const alpha = jojoReloading ? falloff * 0.38 : d <= rCore ? 0.86 : falloff * (isFiringHand ? 0.72 : 0.5);
                const tr = d <= rCore && !jojoReloading ? 186 : 16;
                const tg = d <= rCore && !jojoReloading ? 244 : 138;
                const tb = d <= rCore && !jojoReloading ? 255 : 214;
                const nr = Math.min(255, (cr * (1 - alpha) + tr * alpha) | 0);
                const ng = Math.min(255, (cg * (1 - alpha) + tg * alpha) | 0);
                const nb = Math.min(255, (cb * (1 - alpha) + tb * alpha) | 0);
                pxBuf[rowOff + px] = packRgba(nr, ng, nb);
              }
            }
          }
          if (jojoReloading) {
            const cx = baseX + Math.round((indexTip.x / JOJO_HAND_W) * handDstW);
            const cy = baseY + Math.round((indexTip.y / JOJO_HAND_H) * handDstH);
            const orbitAng = timeSec * 11 + (indexTip === LEFT_INDEX_TIP ? 0 : Math.PI);
            const ox = cx + Math.round(Math.cos(orbitAng) * 4.5 * resScale);
            const oy = cy + Math.round(Math.sin(orbitAng) * 4.5 * resScale);
            if (ox >= 0 && ox < rw && oy >= 0 && oy < rh) {
              pxBuf[oy * rw + ox] = packRgba(174, 240, 255);
            }
          }
        };

        const bobX = (weaponBobX * resScale * 0.75) | 0;
        const bobY = (weaponBobY * resScale * 0.75) | 0;
        const reloadDipY = Math.round(reloadCurve * 15 * resScale);
        const reloadTiltX = Math.round(reloadCurve * 5 * resScale);

        const leftFiring = weaponFiring && !jojoReloading && jojoActiveHand === 0;
        const rightFiring = weaponFiring && !jojoReloading && jojoActiveHand === 1;

        const leftFloatX = Math.round(Math.sin(timeSec * 3.1) * 1.4 * resScale);
        const leftFloatY = Math.round(Math.cos(timeSec * 2.4) * 1.6 * resScale);
        const rightFloatX = Math.round(Math.sin(timeSec * 3.1 + 1.8) * 1.4 * resScale);
        const rightFloatY = Math.round(Math.cos(timeSec * 2.4 + 1.4) * 1.6 * resScale);

        const leftKickX = leftFiring ? Math.round(-fireCurve * 4.2 * resScale) : 0;
        const leftKickY = leftFiring ? Math.round(-fireCurve * 7.5 * resScale) : 0;
        const rightKickX = rightFiring ? Math.round(fireCurve * 4.2 * resScale) : 0;
        const rightKickY = rightFiring ? Math.round(-fireCurve * 7.5 * resScale) : 0;

        const leftTex = jojoReloading
          ? assets.jojoHands.leftReload
          : leftFiring
          ? assets.jojoHands.leftFire
          : assets.jojoHands.leftIdle;
        const rightTex = jojoReloading
          ? assets.jojoHands.rightReload
          : rightFiring
          ? assets.jojoHands.rightFire
          : assets.jojoHands.rightIdle;

        const leftBaseX = Math.round(4 * resScale) + bobX + leftFloatX + leftKickX - reloadTiltX;
        const leftBaseY = rh - handDstH + Math.round(4 * resScale) + bobY + leftFloatY + leftKickY + reloadDipY;
        const rightBaseX = rw - handDstW - Math.round(4 * resScale) + bobX + rightFloatX + rightKickX + reloadTiltX;
        const rightBaseY = rh - handDstH + Math.round(4 * resScale) + bobY + rightFloatY + rightKickY + reloadDipY;

        drawHandWithAura(leftTex, leftBaseX, leftBaseY, LEFT_INDEX_TIP, LEFT_THUMB_TIP, leftFiring);
        drawHandWithAura(rightTex, rightBaseX, rightBaseY, RIGHT_INDEX_TIP, RIGHT_THUMB_TIP, rightFiring);
      } else {
        const hasPlasmaAxe = debugMode || plasmaAxe;
        const wTex =
          activeWeapon === 0 && hasPlasmaAxe
            ? weaponFiring
              ? assets.debugAxe.fire
              : assets.debugAxe.idle
            : weaponFiring
            ? assets.weapons[activeWeapon].fire
            : assets.weapons[activeWeapon].idle;
        const isSword = activeWeapon === 5;
        const dstW = (WEAPON_W * resScale * (isSword ? 1.22 : 1)) | 0;
        const dstH = (WEAPON_H * resScale * (isSword ? 1.5 : 1)) | 0;
        const baseX = ((rw - dstW) >> 1) + ((weaponBobX * resScale) | 0);
        const baseY = rh - dstH + ((weaponBobY * resScale) | 0) + ((weaponRecoilY * resScale) | 0);
        const swordChargeGlow = isSword && swordChargeRatio > 0 ? 1 + swordChargeRatio * 0.35 : 1;
        const swordTintR = isSword && swordChargeRatio > 0 ? (swordChargeRatio * 55) | 0 : 0;
        const swordTintG = isSword && swordChargeRatio > 0 ? (swordChargeRatio * 24) | 0 : 0;
        const swordTintB = isSword && swordChargeRatio > 0 ? (swordChargeRatio * 20) | 0 : 0;
        if (dstW === WEAPON_W && dstH === WEAPON_H) {
          for (let wy = 0; wy < WEAPON_H; wy++) {
            const sy = baseY + wy;
            if (sy < 0 || sy >= rh) continue;
            const rowOff = sy * rw;
            const texOff = wy * WEAPON_W;
            for (let wx = 0; wx < WEAPON_W; wx++) {
              const sx = baseX + wx;
              if (sx < 0 || sx >= rw) continue;
              const c = wTex[texOff + wx];
              if (c !== 0) {
                pxBuf[rowOff + sx] =
                  swordChargeRatio > 0 && isSword
                    ? shadeColor(c, swordChargeGlow, swordTintR, swordTintG, swordTintB)
                    : c;
              }
            }
          }
        } else {
          for (let wy = 0; wy < dstH; wy++) {
            const sy = baseY + wy;
            if (sy < 0 || sy >= rh) continue;
            const srcY = ((wy / dstH) * WEAPON_H) | 0;
            const rowOff = sy * rw;
            const texOff = srcY * WEAPON_W;
            for (let wx = 0; wx < dstW; wx++) {
              const sx = baseX + wx;
              if (sx < 0 || sx >= rw) continue;
              const srcX = ((wx / dstW) * WEAPON_W) | 0;
              const c = wTex[texOff + srcX];
              if (c !== 0) {
                pxBuf[rowOff + sx] =
                  swordChargeRatio > 0 && isSword
                    ? shadeColor(c, swordChargeGlow, swordTintR, swordTintG, swordTintB)
                    : c;
              }
            }
          }
        }
      }

      const isSword = !jojoMode && activeWeapon === 5;
      if (!jojoMode && (activeWeapon === 0 || isSword) && weaponFiring) {
        const cx = rw >> 1;
        const cy = halfH;
        const rad = (70 * Math.PI) / 180;
        const ux = -Math.cos(rad);
        const uy = Math.sin(rad);
        const nx = -uy;
        const ny = ux;
        const halfLen = (isSword ? 58 : 38) * resScale;
        const p = Math.max(0, Math.min(1, slashProgress));
        const headU = -0.05 + p * 2.1;
        const tailU = -1.05 + Math.max(0, p - 0.45) * 3.6;

        const boundY = (isSword ? 62 : 42) * resScale;
        const boundX = (isSword ? 44 : 26) * resScale;
        const minY = Math.max(0, (cy - boundY) | 0);
        const maxY = Math.min(rh - 1, (cy + boundY) | 0);
        const minX = Math.max(0, (cx - boundX) | 0);
        const maxX = Math.min(rw - 1, (cx + boundX) | 0);

        for (let py = minY; py <= maxY; py++) {
          const dy = py - cy;
          const rowOff = py * rw;
          for (let px = minX; px <= maxX; px++) {
            const dx = px - cx;
            const along = dx * ux + dy * uy;
            const uNorm = along / halfLen;
            if (uNorm < tailU || uNorm > headU || Math.abs(uNorm) > 1) continue;

            const perp = dx * nx + dy * ny;
            const arch = 1 - uNorm * uNorm;
            const bow = arch * (isSword ? 4.5 : 3.0) * resScale;
            const halfW = (isSword ? 10.5 : 4.6) * resScale * arch;
            const distFromCore = Math.abs(perp - bow);
            if (distFromCore > halfW) continue;

            const ratio = distFromCore / Math.max(0.5, halfW);
            const grain = ((px * 73 ^ py * 179) & 7) - 3;
            const streak = ((px * 3 + py) & 3) === 0 ? 18 : -10;
            const checker = ((px + py) & 1) === 0 ? 14 : -12;

            if ((debugMode || plasmaAxe) && activeWeapon === 0) {
              if (ratio > 0.78) {
                pxBuf[rowOff + px] = packRgba(14, 96, 178);
              } else if (ratio > 0.34) {
                const r = Math.max(12, Math.min(95, 36 + grain * 4));
                const g = Math.max(150, Math.min(255, 208 + grain * 5 + streak));
                pxBuf[rowOff + px] = packRgba(r, g, 255);
              } else {
                const r = Math.max(165, Math.min(255, 212 + grain * 5 + checker));
                const g = Math.max(230, Math.min(255, 248 + grain * 2));
                pxBuf[rowOff + px] = packRgba(r, g, 255);
              }
            } else if (ratio > 0.78) {
              pxBuf[rowOff + px] = packRgba(118, 12, 16);
            } else if (ratio > 0.34) {
              const r = Math.max(140, Math.min(255, 208 + grain * 5 + streak + checker));
              const g = Math.max(10, Math.min(72, 24 + grain * 2));
              const b = Math.max(10, Math.min(78, 28 + grain * 2));
              pxBuf[rowOff + px] = packRgba(r, g, b);
            } else {
              const g = Math.max(52, Math.min(210, 74 + grain * 5 + checker));
              const b = Math.max(44, Math.min(195, 62 + grain * 4));
              pxBuf[rowOff + px] = packRgba(255, g, b);
            }
          }
        }
      }

      // Crisp zero-DOM canvas crosshair (+ Red Sword 3s charge bar beneath reticle when charging)
      const chCol = aimLocked ? packRgba(251, 191, 36) : packRgba(244, 238, 230);
      const chDark = packRgba(18, 14, 14);
      const midX = rw >> 1;
      const midY = halfH;
      const chGap = (2 * resScale) | 0;
      const chEdge = (3 * resScale) | 0;
      pxBuf[midY * rw + midX] = aimLocked ? packRgba(239, 68, 68) : chCol;
      pxBuf[midY * rw + midX - chGap] = chCol;
      pxBuf[midY * rw + midX + chGap] = chCol;
      pxBuf[(midY - chGap) * rw + midX] = chCol;
      pxBuf[(midY + chGap) * rw + midX] = chCol;
      pxBuf[midY * rw + midX - chEdge] = chDark;
      pxBuf[midY * rw + midX + chEdge] = chDark;

      if (isSword && swordChargeRatio > 0) {
        const barW = Math.max(12, (14 * resScale) | 0);
        const barH = Math.max(2, (2 * resScale) | 0);
        const bx0 = midX - (barW >> 1);
        const by0 = Math.min(rh - barH - 2, midY + ((6 * resScale) | 0));
        const fillW = Math.max(1, Math.round(barW * Math.min(1, swordChargeRatio)));
        const bgBar = packRgba(20, 10, 12);
        const fillBar = swordChargeRatio > 0.85 ? packRgba(255, 224, 175) : packRgba(239, 52, 68);
        for (let yy = by0; yy < by0 + barH; yy++) {
          const rowOff = yy * rw;
          for (let xx = bx0; xx < bx0 + barW; xx++) {
            pxBuf[rowOff + xx] = xx - bx0 < fillW ? fillBar : bgBar;
          }
        }
      }
    }

    ctx.putImageData(this.imageData, 0, 0);
  }
}
